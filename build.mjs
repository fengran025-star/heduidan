import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const output='dist/client';
await fs.mkdir(output,{recursive:true});
await fs.cp('app/public',output,{recursive:true,force:true});
const headers=`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; font-src 'self' blob: data:; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  X-Robots-Tag: noindex, nofollow
/*.js
  Cache-Control: public, max-age=300
/*.css
  Cache-Control: public, max-age=300
/proofs/*
  Cache-Control: public, max-age=86400
`;
await fs.writeFile(path.join(output,'_headers'),headers);
await fs.cp(output,'dist/pages',{recursive:true,force:true});
await fs.copyFile('pages/entry.js','dist/pages/_worker.js');
await fs.copyFile('pages/_routes.json','dist/pages/_routes.json');
await fs.mkdir('dist/server',{recursive:true});
await build({
  entryPoints:['worker.mjs'],outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',
  plugins:[{name:'worker-provider-config',setup(build){
    build.onLoad({filter:/[\\/]lib[\\/]providers\.mjs$/},async({path:source})=>{
      const raw=await fs.readFile(source,'utf8');
      const code=raw.replace(/^import .* from 'node:(?:fs|util)';\r?\n/gm,'')
        .replace(/export function settings\(\)\{[^]*?\r?\n\}/,"export function settings(){throw Error('Pass Worker bindings explicitly.');}");
      if(code.includes('readFileSync')||code.includes('process.env'))throw Error('The local .env reader is still present in the Worker build');
      return {contents:code,loader:'js',resolveDir:path.dirname(source)};
    });
  }}]
});
console.log('Built public frontend and server-side Worker.');
