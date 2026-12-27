import {build} from 'esbuild'
import './build.mjs'
import {mkdir} from 'node:fs/promises'
await mkdir('runtime',{recursive:true})
await build({entryPoints:['server/index.mjs','server/backup.mjs'],outdir:'runtime',outExtension:{'.js':'.mjs'},platform:'node',format:'esm',bundle:true,target:'node24',legalComments:'external',minify:true,banner:{js:"import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"}})
