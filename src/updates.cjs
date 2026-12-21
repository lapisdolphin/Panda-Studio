const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const run = require('node:util').promisify(
  require('node:child_process').execFile,
)
const { Readable, Transform } = require('node:stream'),
  { pipeline } = require('node:stream/promises')
const valid = (v) =>
  typeof v === 'string' &&
  /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v)
function compare(a, b) {
  if (!valid(a) || !valid(b))
    throw Error('Expected a stable release number like 8.2.0.')
  const n = b.split('.')
  for (const [i, x] of a.split('.').entries()) {
    if (+x !== +n[i]) return x - n[i]
  }
  return 0
}
function secure(text) {
  const u = new URL(text)
  if (u.protocol !== 'https:' || u.username || u.password || u.hash || u.search)
    throw Error(
      'Use a public HTTPS feed URL without credentials or query parameters.',
    )
  return u
}
function manifest(m, url) {
  if (
    m.id !== 'studio.panda.animation' ||
    m.platform !== 'darwin-arm64' ||
    !valid(m.version) ||
    !/^[0-9a-f]{64}$/.test(m.sha256)
  )
    throw Error('Invalid Mac release manifest.')
  const asset = new URL('Panda-Studio-' + m.version + '-Mac.zip', secure(url))
  return {
    version: m.version,
    url: asset.href,
    hash: m.sha256,
    source: asset.origin,
  }
}
const repo = 'lapisdolphin/Panda-Studio'
const api = 'https://api.github.com/repos/' + repo + '/releases/latest'
function release(data) {
  const tag = data.tag_name
  if (
    data.draft ||
    data.prerelease ||
    typeof tag !== 'string' ||
    !tag.startsWith('v') ||
    !valid(tag.slice(1))
  )
    throw Error('Expected a stable vX.Y.Z release.')
  const version = tag.slice(1),
    name = 'Panda-Studio-' + version + '-Mac.zip'
  const url =
    'https://github.com/' + repo + '/releases/download/' + tag + '/' + name
  const asset = data.assets?.find(
    (a) => a.name === name && a.state === 'uploaded',
  )
  if (
    !asset ||
    asset.browser_download_url !== url ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest)
  )
    throw Error('Missing or unverified release asset ' + name)
  return {
    version,
    url,
    hash: asset.digest.slice(7),
    source: 'GitHub · ' + repo,
    github: true,
  }
}
async function download(item) {
  const signal = AbortSignal.timeout(600000)
  const r = await fetch(secure(item.url), {
    redirect: item.github ? 'manual' : 'error',
    signal,
  })
  if (!item.github || ![301, 302, 303, 307, 308].includes(r.status)) return r
  const target = new URL(r.headers.get('location'))
  if (
    ![
      'https://release-assets.githubusercontent.com',
      'https://objects.githubusercontent.com',
    ].includes(target.origin) ||
    target.username ||
    target.password
  )
    throw Error('Untrusted GitHub download redirect.')
  return fetch(target, { redirect: 'error', signal })
}
async function remote(url) {
  if (url === api) {
    const response = await fetch(api, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Panda-Studio-Update-Checker',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    })
    if (response.status === 404) return null
    if (!response.ok) throw Error('GitHub returned ' + response.status)
    return release(await response.json())
  }
  const res = await fetch(secure(url), {
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  })
  if (!res.ok) throw Error('Release server returned ' + res.status)
  let size = 0,
    chunks = []
  for await (const c of res.body) {
    if ((size += c.length) > 16384) throw Error('Manifest too large.')
    chunks.push(c)
  }
  return manifest(JSON.parse(Buffer.concat(chunks)), url)
}
// Only consider updater-owned filenames beside the live app or inside its inbox.
function candidates(live, inbox, current) {
  const list = []
  if (path.basename(live) !== 'Panda Studio.app') return list
  for (const dir of [path.dirname(live), inbox]) {
    if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) continue
    for (const d of fs.readdirSync(dir, {withFileTypes:true})) {
      const file = path.join(dir, d.name)
      if (dir === inbox && d.isFile()) {
        const m = /^Panda-Studio-([0-9.]+)-Mac(?:-Lite)?\.zip$/.exec(d.name)
        if (!m || !valid(m[1]) || compare(m[1],current)>0) continue
      } else if (dir !== inbox && d.isDirectory()) {
        const m = /^Panda Studio ([0-9.]+) Backup (\d{13})\.app$/.exec(d.name)
        if (!m || !valid(m[1]) || compare(m[1],current)>=0) continue
        try {
          const pkg = JSON.parse(fs.readFileSync(path.join(file,'Contents/Resources/app/package.json'),'utf8'))
          if (pkg.name !== 'panda-studio' || pkg.version !== m[1]) continue
        } catch {continue}
      } else continue
      const stat = fs.lstatSync(file)
      list.push({file,dev:stat.dev,ino:stat.ino,mtime:stat.mtimeMs})
    }
  }
  return list
}
async function reviewStorage(live,inbox,current,prompt,shell,manual) {
  const rows = candidates(live,inbox,current)
  if (!rows.length) {
    if (manual) await prompt('No old updates found','Old installers in Downloads can be reviewed separately in Finder.')
    return
  }
  const items = rows.slice(0,8)
  const a = await prompt('Remove old Panda Studio files?',items.map(x=>x.file).join('\n')+
    '\n\nCheck that this version works first. Moving these backups and installers to Trash removes your local rollback copies. Space is freed when you empty Trash. Projects and AI models stay in place.',
    ['Move listed files to Trash','Keep files'])
  if (a.response!==0) return
  const fresh=candidates(live,inbox,current)
  const skipped=[]
  for (const r of items) {
    if (!fresh.some(f=>f.file===r.file && f.dev===r.dev && f.ino===r.ino && f.mtime===r.mtime)) {
      skipped.push(r.file)
      continue
    }
    try { await shell.trashItem(r.file) } catch { skipped.push(r.file) }
  }
  if(skipped.length) await prompt('Some files were kept',skipped.join('\n'))
}

function local(dir) {
  const choices = []
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const m = /^Panda-Studio-([0-9.]+)-Mac(-Lite)?\.zip$/.exec(f.name)
    if (f.isFile() && m && valid(m[1]))
      choices.push({ lite: !!m[2], version: m[1], file: path.join(dir, f.name), source: dir })
  }
  return choices.sort((a, b) => compare(b.version, a.version))[0]
}
async function transfer(item, dest) {
  let input
  if (item.url) {
    const r = await download(item)
    if (!r.ok) throw Error('Download failed (' + r.status + ')')
    input = Readable.fromWeb(r.body)
  } else
    input = fs.createReadStream(item.file, {
      flags: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
    })
  const hash = crypto.createHash('sha256')
  let count = 0
  await pipeline(
    input,
    new Transform({
      transform(buf, enc, cb) {
        count += buf.length
        if (count > 536870912) return cb(Error('Update exceeds 512 MB.'))
        hash.update(buf)
        cb(null, buf)
      },
    }),
    fs.createWriteStream(dest, { flags: 'wx', mode: 0o600 }),
  )
  if (item.hash && item.hash !== hash.digest('hex'))
    throw Error('Download checksum mismatch.')
}
function swap(live, staged, backup) {
  if (fs.existsSync(backup)) throw Error('Backup already exists.')
  fs.renameSync(live, backup)
  try {
    fs.renameSync(staged, live)
  } catch (e) {
    fs.renameSync(backup, live)
    throw e
  }
}
async function prepare(item, live) {
  const dir = fs.mkdtempSync(path.join(path.dirname(live), '.panda-install-'))
  try {
    const zip = path.join(dir, 'release.zip'),
      out = path.join(dir, 'unpacked'),
      next = path.join(out, 'Panda Studio.app')
    if (item.file) {
      try { fs.copyFileSync(item.file, zip, fs.constants.COPYFILE_FICLONE_FORCE) }
      catch { await transfer(item,zip) }
    } else await transfer(item, zip)
    await run('/usr/bin/ditto', ['-x', '-k', zip, out], { timeout: 180000 })
    if (
      fs.realpathSync(next) !==
      path.join(fs.realpathSync(dir), 'unpacked', 'Panda Studio.app')
    )
      throw Error('Unexpected application path.')
    if (item.lite && item.file) {
      const contents = path.join(next,'Contents')
      if (fs.realpathSync(contents)!==contents || fs.readdirSync(contents).includes('Frameworks')) throw Error('Invalid compact update.')
      await run('/bin/cp',['-cR',path.join(live,'Contents','Frameworks'),path.join(contents,'Frameworks')],{timeout:180000})
    }
    const plist = path.join(next, 'Contents', 'Info.plist')
    for (const [key, value] of Object.entries({
      CFBundleIdentifier: 'studio.panda.animation',
      CFBundleShortVersionString: item.version,
      CFBundleExecutable: 'Panda Studio',
    })) {
      const v = await run('/usr/bin/plutil', [
        '-extract',
        key,
        'raw',
        '-o',
        '-',
        plist,
      ])
      if (v.stdout.trim() !== value) throw Error('Unexpected ' + key)
    }
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', next], {
      timeout: 90000,
    })
    const team = async (bundle) => {
      const status = await run('/usr/bin/codesign', [
        '-dv',
        '--verbose=4',
        bundle,
      ])
      return status.stderr.match(/^TeamIdentifier=([A-Z0-9]{10})$/m)?.[1]
    }
    const publisher = await team(live)
    if (publisher && (await team(next)) !== publisher)
      throw Error('Publisher does not match the installed application.')
    if (item.url)
      await run('/usr/sbin/spctl', ['--assess', '--type', 'execute', next], {
        timeout: 90000,
      })
    return { dir, next, live }
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true })
    throw e
  }
}
function make(
  { app, dialog, shell, clipboard },
  store,
  window,
  readyToInstall,
) {
  const inbox = path.join(store, 'Updates'),
    config = path.join(store, 'release-feed.txt'),
    live = path.resolve(process.execPath, '../../..')
  fs.mkdirSync(inbox, { recursive: true, mode: 0o700 })
  const current = app.getVersion()
  let busy = false,
    pending = null,
    later = '',
    feed = fs.existsSync(config) ? fs.readFileSync(config, 'utf8').trim() : api
  const prompt = (message, detail, buttons = ['OK']) =>
    dialog.showMessageBox(window(), {
      message,
      detail,
      buttons,
      cancelId: buttons.length - 1,
      defaultId: buttons.length - 1,
    })
  async function cleanup(manual) {
    if (busy || pending || !window()) return
    busy=true
    try {
      const marker = path.join(store,'storage-reviewed-'+current)
      if (!manual && fs.existsSync(marker)) return
      await reviewStorage(live,inbox,current,prompt,shell,manual)
      if (!fs.existsSync(marker)) fs.writeFileSync(marker,'1',{flag:'wx'})
    } catch(e) { if(manual) await prompt('Could not inspect storage',e.message) }
    finally {busy=false}
  }
  async function settings() {
    if (busy || pending) return
    const a = await prompt(
      'Update source',
      feed ||
        'Local folder only. Copy the HTTPS address of your trusted release manifest before connecting.',
      ['GitHub Releases', 'Local only', 'Custom HTTPS', 'Cancel'],
    )
    if (a.response === 3) return
    try {
      let next = a.response === 0 ? api : ''
      if (a.response === 2) {
        next = secure(clipboard.readText().trim()).href
        if (
          (
            await prompt(
              'Trust this publisher?',
              next +
                '\nThis server can offer executable app updates. Connect only to a source you control or trust.',
              ['Connect', 'Cancel'],
            )
          ).response !== 0
        )
          return
        await remote(next)
      }
      fs.writeFileSync(config, next, { mode: 0o600 })
      feed = next
      later = ''
      check(true)
    } catch (e) {
      prompt('Could not change source', e.message)
    }
  }
  async function check(manual = false) {
    if (!window()) return
    if (busy || pending) {
      if (manual)
        prompt(
          'Update in progress',
          'Please wait until the current check or installation finishes.',
        )
      return
    }
    busy = true
    try {
      let item = local(inbox),
        warning = ''
      if (feed)
        try {
          let online = await remote(feed)
          if (online && (!item || compare(online.version, item.version) >= 0))
            item = online
          else if (!online)
            warning =
              'No public release found. The repository may be empty or unavailable.'
        } catch (e) {
          warning = 'Online check failed. ' + e.message
        }
      if (!item || compare(item.version, current) <= 0) {
        if (manual)
          await prompt(
            'Panda Studio ' + current,
            warning ||
              (feed
                ? 'No newer release found.'
                : 'No newer ZIP in the updates folder. Online checks are off. Use Update Source to connect a release server.'),
          )
        return
      }
      if (!manual && later === item.version) return
      const a = await prompt(
        'Update Panda Studio to ' + item.version + '?',
        'Installed version ' +
          current +
          '\n' +
          item.source +
          '\n\n' +
          (item.file ? 'Local package. Only install files you trust. ' : '') +
          'Panda Studio will save a recovery copy of edited work and restart. The previous app will be kept for rollback.',
        ['Update & Restart', 'Later'],
      )
      if (a.response !== 0) {
        later = item.version
        return
      }
      if (
        process.platform !== 'darwin' ||
        process.arch !== 'arm64' ||
        path.basename(live) !== 'Panda Studio.app' ||
        live.includes('/AppTranslocation/')
      )
        throw Error(
          'Run Panda Studio.app from a writable Applications folder on Apple Silicon.',
        )
      window().setProgressBar(2)
      pending = await prepare(item, live)
      readyToInstall()
    } catch (e) {
      if (window()) await prompt('Update stopped', e.message.slice(0, 500))
    } finally {
      busy = false
      window()?.setProgressBar(-1)
    }
  }
  function cancel() {
    if (pending) {
      const d = pending.dir
      pending = null
      fs.rmSync(d, { force: true, recursive: true })
    }
  }
  function install() {
    const backup = path.join(
      path.dirname(live),
      'Panda Studio ' + current + ' Backup ' + Date.now() + '.app',
    )
    swap(live, pending.next, backup)
    try {
      app.relaunch({ execPath: process.execPath, args: [] })
    } catch (e) {
      fs.renameSync(live, pending.next)
      fs.renameSync(backup, live)
      throw e
    }
    try {
      cancel()
    } catch {}
  }
  return {
    check,
    install,
    cancel,
    has: () => !!pending,
    start() {
      setTimeout(() => check(), 3500)
      setTimeout(()=>cleanup(false), 30000)
      setInterval(() => check(), 4 * 3600000)
    },
    menu: [
      {label:'Review Update Storage…',click:()=>cleanup(true)},
      { label: 'Check for Updates…', click: () => check(true) },
      { label: 'Open Updates Folder', click: () => shell.openPath(inbox) },
      { label: 'Update Source…', click: settings },
    ],
  }
}
module.exports = {
  candidates, reviewStorage,
  api,
  release,
  remote,
  make,
  compare,
  local,
  transfer,
  manifest,
  swap,
  secure,
}
