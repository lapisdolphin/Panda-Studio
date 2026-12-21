const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),u=require('./src/updates.cjs')
;(async()=>{
 const dir=fs.mkdtempSync('/tmp/panda-storage-'),live=path.join(dir,'Panda Studio.app'),inbox=path.join(dir,'Updates')
 fs.mkdirSync(inbox)
 const old=path.join(dir,'Panda Studio 8.2.0 Backup 1797000000000.app')
 for(const name of [live,old]){
   const app=path.join(name,'Contents/Resources/app')
   fs.mkdirSync(app,{recursive:true})
   fs.writeFileSync(path.join(app,'package.json'),JSON.stringify({name:'panda-studio',version:name===old?'8.2.0':'8.4.0'}))
 }
 for(const file of ['project.json','Panda-Studio-8.4.0-Mac.zip','Panda-Studio-8.5.0-Mac-Lite.zip','other.zip'])fs.writeFileSync(path.join(inbox,file),'test')
 fs.symlinkSync(old,path.join(dir,'Panda Studio 8.2.0 Backup 1797000000001.app'))
 fs.mkdirSync(path.join(dir,'Panda Studio 8.2.0 Backup 1797000000002.app'))
 const target=path.join(inbox,'Panda-Studio-8.4.0-Mac.zip')
 assert.deepEqual(u.candidates(live,inbox,'8.4.0').map(x=>x.file),[old,target])
 assert.equal(u.local(inbox).lite,true)
 const trash=[],shell={trashItem:f=>trash.push(f)}
 await u.reviewStorage(live,inbox,'8.4.0',async()=>({response:1}),shell,true)
 assert.equal(trash.length,0)
 await u.reviewStorage(live,inbox,'8.4.0',async()=>({response:0}),shell,true)
 assert.deepEqual(trash,[old,target])
 fs.rmSync(dir,{recursive:true})
 console.log('Storage checks passed')
})()
