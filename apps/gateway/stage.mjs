// Stage only the public gateway and the existing read-only RPC implementation.
import {mkdir,copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const dest=resolve(process.argv[2])
for(const file of ['api/kairo.mjs','lib/market.mjs','lib/routes.mjs','vercel.json','package.json']){
  await mkdir(resolve(dest,file,'..'),{recursive:true})
  await copyFile(new URL(file==='lib/routes.mjs'?'../../packages/solana-read/routes.mjs':file,import.meta.url),resolve(dest,file))
}
