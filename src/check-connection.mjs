import {serve} from './server.mjs';
import http from 'node:http';
import assert from 'node:assert/strict';
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+s.address().port)));
const stop=s=>new Promise(r=>s.close(r));
let behavior='ok',requested=0;
const backend=http.createServer((req,res)=>{
  requested++;
  assert.equal(req.url,'/v1/parameters');
  assert.equal(req.headers.authorization,'Bearer dummy');
  if(behavior==='reject')res.writeHead(401);
  if(behavior==='redirect')res.writeHead(302,{Location:'/other'});
  res.end(behavior==='bad-data'?'not a parameter list':JSON.stringify({user_input_form:[]}));
});
const base=await listen(backend)+'/v1';
const app=serve({base,key:'dummy'}),url=await listen(app);
async function probe(kind,ok){
  behavior=kind;
  const val=await (await fetch(url+'/api/status')).json();
  assert.equal(val.configured,true);assert.equal(val.connected,ok);assert.ok(!JSON.stringify(val).includes('dummy'));
  console.log(kind, val.connected);
}
try{
  await probe('ok',true);await probe('reject',false);await probe('bad-data',false);await probe('redirect',false);await probe('recovered',true);
  assert.equal(requested,5);
  await stop(backend);await probe('offline',false);
}finally{if(backend.listening)await stop(backend);await stop(app);}
const local=serve({base,key:''}),localUrl=await listen(local);
try{
  const value=await (await fetch(localUrl+'/api/status')).json();
  assert.ok(!value.connected&&!value.configured);console.log('no key: offline rules');
}finally{await stop(local);}
