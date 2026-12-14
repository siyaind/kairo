import {mkdir,copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'

// Keep the Expo app and backend source out of the public web directory.
const dest=resolve('dist')
await mkdir(dest,{recursive:true})
for(const file of ['index.html','KAIRO-symbol.png','KAIRO-wordmark.png','exit.png','radar.png','widget.png']){
  const folder=file==='index.html'?'./':file.startsWith('KAIRO-')?'../../docs/build-package/branding/':'../../docs/screenshots/'
  await copyFile(new URL(folder+file,import.meta.url),resolve(dest,file))
}
