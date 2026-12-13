import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const here = p=>new URL(p,import.meta.url);
const files={};
const imports=/((?:\bfrom\s*|\bimport\s*(?:\(\s*)?))(['"])((?:\.\.?\/[^'"\n]+\.(?:m?js))|three)\2/g;
function visit(id){
  if(files[id])return;
  files[id]=readFileSync(here('./'+id),'utf8');
  for(const [, , , target] of files[id].matchAll(imports))visit(target==='three'?'legacy/vendor/three.module.min.js':new URL(target,'https://local.invalid/'+id).pathname.slice(1));
}
if (!process.argv.includes('--assets-only')) {
  visit('app.mjs');
  const stl=readFileSync(here('./tee.stl')).toString('base64');
  const boot=`<script type="module">\nconst files=${JSON.stringify(files).replace(/</g,'\\u003c')};\nconst urls=new Map();\nfunction link(id){if(urls.has(id))return urls.get(id);const source=files[id].replace(${imports},(all,p,q,v)=>p+q+link(v==='three'?'legacy/vendor/three.module.min.js':new URL(v,'https://local.invalid/'+id).pathname.slice(1))+q);const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}));urls.set(id,url);return url;}\nimport(link('app.mjs')).then(m=>m.mount(Uint8Array.from(atob(${JSON.stringify(stl)}),c=>c.charCodeAt(0)))).catch(e=>{document.getElementById('feedback').textContent='加载失败：'+e.message;console.error(e);});\n</script>`;
  const page=readFileSync(here('./page.html'),'utf8').replace('<!--BOOT-->',()=>boot);
  if(process.env.BUILD_SERVER==='1')writeFileSync(here('./三维返修试验台.html'),page);
  mkdirSync(here('../editor/'),{recursive:true});
  const prefix=process.env.WORKBENCH_API_PREFIX;
  if(prefix && !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(prefix))throw Error('WORKBENCH_API_PREFIX must be a same-origin path such as /api');
  const config=prefix?`<meta name="workbench-api" content="${prefix}">`:'<meta name="workbench-mode" content="static">';
  writeFileSync(here('../editor/index.html'),page.replace('<head>','<head>'+config));
  console.log(`Bundled ${Object.keys(files).length} original and new modules.`);
}
