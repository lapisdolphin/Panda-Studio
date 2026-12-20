const assert = require('node:assert/strict'),
  u = require('./src/updates.cjs'),
  fs = require('fs'),
  crypto = require('crypto')
;(async () => {
  const data = {
    tag_name: 'v8.3.0',
    assets: [
      {
        name: 'Panda-Studio-8.3.0-Mac.zip',
        browser_download_url:
          'https://github.com/lapisdolphin/Panda-Studio/releases/download/v8.3.0/Panda-Studio-8.3.0-Mac.zip',
        state: 'uploaded',
        digest:
          'sha256:' + crypto.createHash('sha256').update('abc').digest('hex'),
      },
    ],
  }
  global.fetch = async () => new Response(null, { status: 404 })
  assert.equal(await u.remote(u.api), null)
  global.fetch = async () => Response.json(data)
  const item = await u.remote(u.api)
  assert.equal(item.version, '8.3.0')
  for (const a of [
    { prerelease: true },
    { draft: true },
    { assets: [] },
    { assets: [{ ...data.assets[0], digest: null }] },
    { tag_name: 'v8.x.1' },
  ])
    assert.throws(() => u.release({ ...data, ...a }))
  const dir = fs.mkdtempSync('/tmp/github-')
  let host = 'example.org'
  global.fetch = async (url) =>
    url.hostname === 'github.com'
      ? Response.redirect('https://' + host + '/asset?x=1')
      : new Response('abc')
  await assert.rejects(u.transfer(item, dir + '/bad'), /Untrusted/)
  host = 'release-assets.githubusercontent.com'
  await u.transfer(item, dir + '/ok')
  assert.equal(fs.readFileSync(dir + '/ok', 'utf8'), 'abc')
  fs.rmSync(dir, { recursive: true })
  console.log('GitHub fixture tests passed')
})()
