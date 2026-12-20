const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const files = ['Editor.html','main.cjs','preload.cjs','engine.py','requirements.txt','setup.sh','studio.py']
function validate(version,html,ref) {
  if (!/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(version)) throw Error('Invalid stable version')
  if (ref?.startsWith('refs/tags/') && ref !== 'refs/tags/v'+version) throw Error('Version and tag differ')
  if (!html.includes('id=script') || /data:audio\/|const voiceTrack=/.test(html) || (html.match(/<textarea id=script[^>]*>([\s\S]*?)<\/textarea>/)?.[1] || '').split('\n').length > 10) throw Error('Remove private demo and audio before release')
}
if (process.argv[2] === '--test') {
  validate('8.3.0','id=script','refs/tags/v8.3.0')
  assert.throws(()=>validate('8.3.0','id=script','refs/tags/v9.0.0'))
  assert.throws(()=>validate('8.3.0','id=script data:audio/mpeg'))
  assert.throws(()=>validate('8.3.0','<textarea id=script>'+('dialogue\n'.repeat(12))+'</textarea>'))
  console.log('Release safety tests passed')
  process.exit(0)
}
function read(f) {
  if (!fs.existsSync(f)||!fs.lstatSync(f).isFile()) throw Error('Missing reviewed release file: '+f)
  return fs.readFileSync(f)
}
const version = read('app/VERSION').toString().trim()
validate(version,read('app/Editor.html').toString(),process.env.GITHUB_REF)
fs.mkdirSync('stage')
for(const name of files) fs.writeFileSync(path.join('stage',name),read('app/'+name))
fs.writeFileSync('stage/updates.cjs',read('src/updates.cjs'))
fs.writeFileSync('stage/package.json',JSON.stringify({name:'panda-studio',productName:'Panda Studio',version,main:'main.cjs',description:'Local chapter animation editor'}))
fs.writeFileSync('ci/Panda.icns', read('app/Panda.icns'))
const sign = ['draft','publish'].includes(process.env.MODE)
fs.writeFileSync('ci/build.json',JSON.stringify({
  appId:'studio.panda.animation',electronVersion:'45.8.2',asar:false,npmRebuild:false,
  directories:{output:'../out'},mac:{icon:'../ci/Panda.icns',hardenedRuntime:true,notarize:sign,...(sign?{}:{identity:null})},
  forceCodeSigning:sign
}))
