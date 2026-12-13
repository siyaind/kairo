// Stage only the public gateway and the existing read-only RPC implementation.
import {mkdir,copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const dest=resolve(process.argv[2])
await mkdir(dest,{recursive:true})
for(const file of ['KAIRO-symbol.png','KAIRO-wordmark.png','exit.png','radar.png','widget.png']){
  const dir=file.startsWith('KAIRO-')?'build-package/branding':'screenshots'
  await copyFile(new URL('../../docs/'+dir+'/'+file,import.meta.url),resolve(dest,file))
}
for(const file of ['api/kairo.mjs','lib/market.mjs','lib/routes.mjs','index.html','lib/assetlinks.json','vercel.json','package.json']){
  await mkdir(resolve(dest,file,'..'),{recursive:true})
  await copyFile(new URL(file==='lib/routes.mjs'?'../../packages/solana-read/routes.mjs':file,import.meta.url),resolve(dest,file))
}
