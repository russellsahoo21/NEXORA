import {build} from 'esbuild'
import {mkdir,copyFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
for (const file of ['index.html','logo.svg','office.webp']) await copyFile('web/'+file,'dist/'+file)
await build({entryPoints:['web/app.tsx'],bundle:true,minify:true,target:'es2022',outdir:'dist',loader:{'.woff2':'file'},jsx:'automatic',legalComments:'external'})
