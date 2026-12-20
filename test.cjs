const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  u = require('./src/updates.cjs')
;(async () => {
  const dir = fs.mkdtempSync('/tmp/panda-'),
    file = (n) => path.join(dir, n),
    touch = (n) => fs.writeFileSync(file(n), 'abc')
  for (const v of ['8.0.1', '8.10.1', '8.2.9', '9.0', '9.10.01'])
    touch('Panda-Studio-' + v + '-Mac.zip')
  assert.equal(u.local(dir).version, '8.10.1')
  assert(u.compare('10.0.0', '9.99.1') > 0)
  assert.throws(() => u.secure('http://example.com'))
  let m = {
    id: 'studio.panda.animation',
    platform: 'darwin-arm64',
    version: '8.2.0',
    sha256: require('crypto').createHash('sha256').update('abc').digest('hex'),
  }
  let item = u.manifest(m, 'https://example.com/mac/latest.json')
  assert.equal(item.url, 'https://example.com/mac/Panda-Studio-8.2.0-Mac.zip')
  assert.throws(() => u.manifest({ ...m, id: 'other' }, item.url))
  global.fetch = async () => new Response('abc')
  await u.transfer(item, file('good'))
  await assert.rejects(
    u.transfer({ ...item, hash: '0'.repeat(64) }, file('bad')),
    /checksum/,
  )
  touch('live')
  assert.throws(() => u.swap(file('live'), file('missing'), file('old')))
  assert(fs.existsSync(file('live')))
  fs.writeFileSync(file('next'), 'new')
  u.swap(file('live'), file('next'), file('old'))
  assert.equal(fs.readFileSync(file('live'), 'utf8'), 'new')
  assert.equal(fs.readFileSync(file('old'), 'utf8'), 'abc')
  let prompts = []
  global.fetch = async () => new Response(null, { status: 404 })
  const controller = u.make(
    {
      app: { getVersion: () => '8.1.0' },
      dialog: {
        showMessageBox: async (w, opts) => {
          prompts.push(opts)
          return { response: 1 }
        },
      },
    },
    dir,
    () => ({ setProgressBar() {} }),
    () => assert.fail(),
  )
  await controller.check()
  assert.equal(prompts.length, 0)
  touch('Updates/Panda-Studio-8.2.0-Mac.zip')
  await controller.check()
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].buttons[0], 'Update & Restart')
  await controller.check()
  assert.equal(prompts.length, 1)
  await controller.check(true)
  assert.equal(prompts.length, 2)
  fs.rmSync(dir, { recursive: true })
  console.log('passed')
})()
