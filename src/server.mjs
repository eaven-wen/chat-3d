import http from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,mkdtemp,writeFile,rename,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {deform} from './engine.mjs';
import {readPreview} from './link.mjs';

let meshSource;
async function rockAssets(){
  if(!meshSource){
    const {registerHooks}=await import('node:module');
    registerHooks({resolve:(name,ctx,next)=>next(name==='three'?new URL('./legacy/vendor/three.module.min.js',import.meta.url).href:name,ctx)});
    const {asset,obj}=await import('./assets.mjs');
    meshSource={rock:asset('rock'),obj};
  }
  return meshSource;
}

async function writeAdopted(directory,payload){
  const {name,obj,measurement}=payload;
  if(typeof name!=='string'||!name.toLowerCase().endsWith('.obj')||typeof obj!=='string'||
    !Number.isInteger(measurement?.version)||measurement.version<1||
    !/^v [^\n]+$/m.test(obj)||!/^f [^\n]+$/m.test(obj))throw Error('无效的采用版。');
  const stem=name.slice(0,-4).replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,80).trim()||'模型';
  const base='模型-'+stem, filename=base+'.obj';
  const hash=createHash('sha256').update(obj).digest('hex');
  await mkdir(directory,{recursive:true});
  const temporary=await mkdtemp(resolve(directory,'.saving-'));
  const folder=resolve(directory,base+'-'+randomUUID().slice(0,8));
  try {
    await writeFile(resolve(temporary,filename),obj,'utf8');
    await writeFile(resolve(temporary,'测量.json'),JSON.stringify({...measurement,objFile:filename,sha256:hash},null,2),'utf8');
    await rename(temporary,folder);
  }catch(error){await rm(temporary,{recursive:true,force:true});throw error;}
  return {folder,file:resolve(folder,filename),name:filename,sha256:hash};
}

export function serve({key=process.env.DIFY_API_KEY,base=process.env.DIFY_API_BASE||'https://api.dify.ai/v1',
  exportDirectory=process.env.WORKBENCH_EXPORT_DIR||fileURLToPath(new URL('导出的模型/',import.meta.url))}={}){
  const jobs=new Map();
  async function callDify(query,user,conversation_id){
    const upstream=await fetch(base.replace(/\/$/,'')+'/chat-messages',{method:'POST',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({inputs:{},query,user,conversation_id,response_mode:'blocking'}),
      redirect:'error',signal:AbortSignal.timeout(100000)});
    if(!upstream.ok){
      const problem=await upstream.json().catch(()=>({}));
      const quota=/quota|insufficient.?credit|额度/i.test(String(problem.message)+' '+String(problem.code));
      const message=quota?'Dify 模型额度已用尽，这条意见尚未执行。':
        upstream.status===429?'Dify 请求过于频繁。请稍后重发输入框里的原话。':
        upstream.status===404&&conversation_id?'Dify 无法找到会话或应用。请核对应用配置，或刷新后开始新会话。':
        upstream.status===401?'Dify 无法验证应用密钥，请检查启动时配置的密钥。':
        `Dify 返回 HTTP ${upstream.status}，请检查工作流和模型权限。`;
      return {code:502,value:{error:message}};
    }
    const {answer,conversation_id:id,message_id}=await upstream.json();
    if(typeof answer!=='string'||!id)return {code:502,value:{error:'Dify 没有返回可用的会话或回复。'}};
    return {code:200,value:{answer,conversation_id:id,message_id:typeof message_id==='string'?message_id:undefined}};
  }
  return http.createServer(async(req,res)=>{
    const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    const host='127.0.0.1:'+req.socket.localPort;
    if(req.headers.host!==host)return json(403,{error:'请从本机入口打开。'});
    const path=req.url.split('?')[0];
    if(req.method==='GET'&&['/','/preview'].includes(path)){res.writeHead(200,{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store'});res.end(readFileSync(new URL('三维返修试验台.html',import.meta.url)));return;}
    if(req.method==='GET'&&path==='/obj'){
      try{
        const version=new URL(req.url,'http://'+host).searchParams.get('version');
        const item=readPreview('#dify='+encodeURIComponent(version??''));
        if(item?.mode!=='adopted')return json(400,{error:'请打开已采用版的下载链接。'});
        const {rock,obj}=await rockAssets();
        const name='Cloud-Rock-V'+item.revision;
        const body=obj(rock,deform(rock.positions,rock.area,item.current),name);
        res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+name+'.obj"'});
        res.end(body);
      }catch{return json(400,{error:'无法读取模型版本。'});}
      return;
    }
    if(req.method==='GET'&&req.url==='/api/status'){
      let connected=false,difyLocation=null;
      if(key){
        try{
          difyLocation=['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname)?'local':'remote';
          const check=await fetch(base.replace(/\/$/,'')+'/parameters',{
            headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(3500)});
          connected=check.ok&&Array.isArray((await check.json())?.user_input_form);
          if(!check.ok)await check.body?.cancel();
        }catch{connected=false;}
      }
      return json(200,{application:'local-obj-workbench',release:20,configured:!!key,connected,localSave:true,difyLocation});
    }
    if(req.method!=='POST'||!['/api/chat','/api/save'].includes(req.url))return json(404,{error:'无此入口。'});
    if(req.headers.origin!=='http://'+host||!req.headers['content-type']?.startsWith('application/json'))
      return json(403,{error:'请在本机工作台发送。'});
    const saving=req.url==='/api/save';
    if(!saving&&!key)return json(503,{error:'启动器尚未配置应用密钥。'});
    try{
      let body='';
      req.setEncoding('utf8');
      const limit=saving?64*1024*1024:64000;
      for await(const chunk of req){body+=chunk;if(body.length>limit)return json(413,{error:'请求太长。'});}
      let payload;try{payload=JSON.parse(body);}catch{return json(400,{error:'无法读取提交的数据。'});}
      if(saving){
        try{return json(201,await writeAdopted(exportDirectory,payload));}
        catch{return json(400,{error:'保存失败。请检查采用版及本机文件夹写入权限，也可以使用“导出 OBJ”。'});}
      }
      const {query,user,conversation_id}=payload;
      if(typeof query!=='string'||!query.startsWith('WORKBENCH14 ')||typeof user!=='string'||
          typeof conversation_id!=='string')return json(400,{error:'消息格式无效。'});
      let id;
      try{id=JSON.parse(query.slice(12)).requestId;}catch{}
      if(typeof id!=='string'||!id||id.length>150)return json(400,{error:'请求编号无效。'});
      const cacheKey=JSON.stringify([user,id]);
      const fingerprint=createHash('sha256').update(JSON.stringify([conversation_id,query])).digest('hex');
      const now=Date.now();
      for(const [k,job] of jobs)if(job.expires<=now)jobs.delete(k);
      let job=jobs.get(cacheKey);
      const reused=!!job;
      if(job&&job.fingerprint!==fingerprint)return json(409,{error:'请求编号已用于另一轮修改。'});
      if(!job){
        if(jobs.size>=256)return json(429,{error:'工作台暂时繁忙，请稍后重试。'});
        job={fingerprint,expires:Infinity};
        jobs.set(cacheKey,job);
        job.promise=callDify(query,user,conversation_id).then(result=>{
          job.expires=Date.now()+300000;
          if(result.code!==200)jobs.delete(cacheKey);
          return result;
        },error=>{jobs.delete(cacheKey);throw error;});
      }
      const result=await job.promise;
      res.setHeader('X-Workbench-Reused',String(reused));
      res.setHeader('Server-Timing','upstream;dur='+(Date.now()-now));
      json(result.code,result.value);
    }catch(error){
      if(error.name==='TimeoutError')return json(504,{error:'等待 Dify 回复超时。当前预览已保留，可重新发送。'});
      json(502,{error:'请求未完成。请检查本地服务与 Dify 之间的连接。'});
    }
  });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.env.WORKBENCH_PORT||31820);
  serve().listen(port,'127.0.0.1',()=>console.log('打开 http://127.0.0.1:'+port));
}
