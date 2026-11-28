import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {identity,acceptIp,reserve,finish,maxCharge,reportedCharge} from './budget.mjs';
import worker from './dist/server/index.js';
import pages from './pages/entry.js';

const schema=readFileSync('migrations/0001_public_demo.sql','utf8');
const demo=JSON.parse(readFileSync('fixtures/artwork.json','utf8'));
const fixed=new Date('2026-12-05T23:59:00+08:00').getTime();
function database(){
  const sql=new DatabaseSync(':memory:');sql.exec(schema);
  const wrap=(query,args=[])=>{
    const rows=()=>sql.prepare(query).all(...args);
    return {bind:(...v)=>wrap(query,v),rows,first:async()=>rows()[0]||null,
      all:async()=>({results:rows()}),run:async()=>sql.prepare(query).run(...args)};
  };
  return {sql,prepare:wrap,async batch(stmts){
    sql.exec('BEGIN IMMEDIATE');
    try{const out=stmts.map(s=>({results:s.rows()}));sql.exec('COMMIT');return out;}
    catch(e){sql.exec('ROLLBACK');throw e;}
  }};
}
const call=(db,actor,n,now=fixed,micros=1000)=>reserve(db,{kind:'model',actor,fingerprint:'per-test-'+n,micros,now});
test('30 model calls use a rolling 24-hour window, including across midnight',async()=>{
  const db=database();
  for(let i=0;i<30;i++){
    const id=await call(db,'a',i,fixed+i);assert.ok(id);await finish(db,id,true,{prompt_tokens:30,completion_tokens:8},fixed+i+1);
  }
  assert.equal(await call(db,'a',42,fixed+2*60000),null);
  assert.equal(await call(db,'a',43,fixed+86_400_000-1),null);
  assert.ok(await call(db,'a',44,fixed+86_400_000));
  assert.ok(await call(db,'b',45,fixed));
});

test('the batch walkthrough works as an explicitly archived reading without a live provider',async()=>{
  const {batchRecord}=await import('./app/public/batch-record.js');
  const request=new Request('https://demo.test/api/artwork',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mails:batchRecord.mails,consentRemote:true,consentScope:'this-order'})});
  const res=await worker.fetch(request,{}, {waitUntil(){}});
  const data=await res.json();assert.equal(data.state,'archived');assert.equal(data.recordedAt,batchRecord.capturedAt);
  assert.ok(data.lines.find(r=>r.sku==='LW-4X'));
});
test('source drafting requires explicit consent, an available visitor and a matching cached official result',async()=>{
  const ask=async body=>(await worker.fetch(new Request('https://demo.test/api/source-draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),{}, {waitUntil(){}})).status;
  assert.equal(await ask({topic:'size',url:'https://example.org'}),409);
  assert.equal(await ask({topic:'size',focus:'some private mail',url:'https://example.org',consentSource:true}),400);
  assert.equal(await ask({topic:'size',focus:'fit',url:'https://example.org',consentSource:true}),429);
});
test('one primary write grants two simultaneous slots, rejects in-flight duplicates, and recovers leases',async()=>{
  const db=database();
  const [one,second,third]=await Promise.all([1,2,3].map(i=>call(db,'a',i)));
  assert.ok(one&&second);assert.equal(third,null);assert.ok(await call(db,'b',3));
  await finish(db,one,true,{prompt_tokens:12,completion_tokens:6},fixed+20);
  assert.equal(await call(db,'a',2,fixed+30),null);
  assert.equal(await call(db,'a',1,fixed+40),null);
  assert.ok(await call(db,'a',4,fixed+40));
  assert.ok(await call(db,'a',5,fixed+180_041));
});
test('a browser shares concurrency slots across search and model; search does not consume its 30 AI calls',async()=>{
  const db=database();
  const a=await reserve(db,{kind:'search',actor:'a',fingerprint:'topic:size',now:fixed});
  assert.ok(a);assert.equal(await reserve(db,{kind:'search',actor:'b',fingerprint:'topic:size',now:fixed}),null);
  assert.ok(await call(db,'a',2));assert.equal(await call(db,'a',3),null);
  await finish(db,a,true,null,fixed+1);assert.ok(await call(db,'a',4));
  assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM calls WHERE kind='model'").get().n,2);
});
test('60 admissions per IP over rolling ten minutes independent of browser and clock bucket',async()=>{
  const db=database();
  for(let i=0;i<60;i++)assert.ok(await acceptIp(db,'one-ip',fixed+i));
  assert.equal(await acceptIp(db,'one-ip',fixed+599999),false);
  assert.ok(await acceptIp(db,'different-ip',fixed+599999));
  assert.ok(await acceptIp(db,'one-ip',fixed+600000));
  assert.equal(await acceptIp(db,'one-ip',fixed+600000),false);
});
test('signed first-party cookie and keyed edge IP; arbitrary forwarded header never sets identity',async()=>{
  const db=database();
  function req(ip,cookie,xff){return new Request('https://example.test/api/status',{headers:{'cf-connecting-ip':ip,'cookie':cookie||'','x-forwarded-for':xff||''}});}
  const a=await identity(req('192.0.2.1'),db),cookie=a.cookie.split(';')[0];
  assert.match(a.cookie,/Secure; HttpOnly; SameSite=Lax/);
  const b=await identity(req('192.0.2.1',cookie,'192.0.2.99'),db);
  const c=await identity(req('192.0.2.2',cookie),db);
  assert.equal(a.ipTag,b.ipTag);assert.notEqual(b.ipTag,c.ipTag);
  assert.equal(b.actor,c.actor);assert.ok(!b.cookie);
  const bad=cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a');
  assert.ok((await identity(req('192.0.2.1',bad),db)).cookie);
  assert.equal(await acceptIp(db,b.ipTag,fixed),true);
  assert.ok(!JSON.stringify(db.sql.prepare('SELECT * FROM api_hits').all()).includes('192.0.2.'));
});
test('CNY reservations, warning, budget stop, settlement and ambiguous charges persist',async()=>{
  const db=database();db.sql.exec('UPDATE guard_config SET cap_micro=10000,warn_micro=8000');
  const a=await call(db,'a',1,fixed,5000);const b=await call(db,'b',2,fixed,3200);
  assert.ok(a&&b);assert.equal(await call(db,'c',3,fixed,2000),null);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM budget_notices').get().n,2);
  await finish(db,a,true,{prompt_tokens:200,completion_tokens:100},fixed+1);
  await finish(db,a,true,{prompt_tokens:1,completion_tokens:0},fixed+2);
  await finish(db,b,false,null,fixed+2);
  assert.equal(db.sql.prepare('SELECT spent_micro n FROM guard_config').get().n,4400);
  assert.ok(await call(db,'c',4,fixed+3,5600));assert.equal(await call(db,'d',5,fixed+4,1),null);
  assert.equal(db.sql.prepare('SELECT conservative_yuan n FROM demo_budget_status').get().n,.01);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM budget_notices').get().n,2);
  assert.equal(maxCharge(16384,4000),68864);assert.throws(()=>maxCharge(16385,4000));assert.equal(reportedCharge({}),null);
});
const envFor=db=>({DB:db,ASSETS:{fetch:async()=>new Response('<html>盒对单</html>')}});
const ctx={waitUntil:p=>p.catch(()=>{})};
function request(url,body,cookie=''){
  return new Request('https://example.test'+url,{method:body?'POST':'GET',headers:{
    'content-type':'application/json','cf-connecting-ip':'192.0.2.55',cookie},body:body?JSON.stringify(body):undefined});
}
const artBody={mails:demo.mails,consentRemote:true,consentScope:'this-order'};
test('static views never require D1, never mint a visit or charge a provider; no secret enters HTTP',async()=>{
  const db=database(),env=envFor(db);
  for(let n=0;n<65;n++){const res=await worker.fetch(request('/?demo=proof'),env,ctx);assert.equal(res.status,200);assert.ok(!res.headers.has('set-cookie'));}
  const status=await (await worker.fetch(request('/api/status'),{...env,ZHIHU_ACCESS_SECRET:'example-search-only'},ctx)).json();
  assert.equal(status.ai.available,false);assert.equal(status.searchConfigured,true);assert.ok(!JSON.stringify(status).includes('example-search-only'));
  assert.equal(db.sql.prepare('SELECT count(*) n FROM api_hits').get().n,0);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM calls').get().n,0);
  assert.equal((await worker.fetch(request('/'),{ASSETS:env.ASSETS},ctx)).status,200);
});
test('default and custom work remain usable without providers, without DB, or at IP limit',async()=>{
  const db=database(),env=envFor(db);
  const get=(body,e=env)=>worker.fetch(request('/api/artwork',body),e,ctx);
  assert.equal((await get({...artBody,consentRemote:false})).status,409);
  const archived=await (await get(artBody)).json();
  assert.equal(archived.state,'archived');assert.equal(archived.lines.length,2);assert.ok(archived.recordedAt);
  assert.equal((await (await get({...artBody,mails:['New fictional order']},{ASSETS:env.ASSETS})).json()).state,'rules');
  assert.equal((await (await worker.fetch(request('/api/references?topic=size'),env,ctx)).json()).state,'archived');
  assert.equal(db.sql.prepare('SELECT count(*) n FROM calls').get().n,0);
});
test('the live path meters exactly one in-memory provider response, settles usage and preserves source evidence',async t=>{
  const db=database(),env={...envFor(db),DEEPSEEK_API_KEY:'unit-test-value',ZHIHU_ACCESS_SECRET:'unit-search-value'};
  const cookie=(await worker.fetch(request('/api/status'),env,ctx)).headers.get('set-cookie').split(';')[0];
  let modelRequests=0,searchRequests=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(init.redirect,'manual');
    if(String(url).startsWith('https://developer.zhihu.com/')){
      searchRequests++;return Response.json({Code:0,Data:{Items:[{Title:'纸盒尺寸与打样',ContentText:'如何核对纸盒内径和外径',AuthorName:'测试作者',Url:'https://www.zhihu.com/question/1/answer/2'}]}});
    }
    assert.equal(String(url),'https://api.deepseek.com/chat/completions');assert.equal(JSON.parse(init.body).model,'deepseek-flash');
    modelRequests++;return Response.json({model:'deepseek-flash',usage:{prompt_tokens:450,completion_tokens:76},
      choices:[{finish_reason:'stop',message:{content:JSON.stringify({lines:demo.lines})}}]});
  });
  const first=await (await worker.fetch(request('/api/artwork',artBody,cookie),env,ctx)).json();
  assert.equal(first.state,'live');assert.equal(first.lines.length,2);assert.equal(modelRequests,1);
  const second=await (await worker.fetch(request('/api/artwork',artBody,cookie),env,ctx)).json();
  assert.equal(second.state,'archived');assert.equal(modelRequests,1);
  for(let n=0;n<2;n++){
    const result=await (await worker.fetch(request('/api/references?topic=size',null,cookie),env,ctx)).json();
    assert.equal(result.state,'live');if(n)assert.equal(result.cached,true);
  }
  assert.equal(searchRequests,1);
  const row=db.sql.prepare("SELECT * FROM calls WHERE kind='model'").get();
  assert.equal(row.held_micro,1508);assert.equal(row.lease_until,0);assert.equal(row.reported,1);
  assert.ok(!JSON.stringify(row).includes(demo.mails[0].slice(0,20)));
});
test('a provider timeout does not retry, leaves a conservative debit, and releases the browser slot',async t=>{
  const db=database(),env={...envFor(db),DEEPSEEK_API_KEY:'unit-test-value'};let tries=0;
  t.mock.method(globalThis,'fetch',async()=>{tries++;throw Error('unavailable');});
  const r=await worker.fetch(request('/api/analyse',{text:'Please quote 200 cartons.',consentRemote:true}),env,ctx);
  assert.equal(r.status,200);assert.equal((await r.json()).state,'rules');assert.equal(tries,1);
  const row=db.sql.prepare('SELECT * FROM calls').get();
  assert.ok(row.held_micro>0);assert.equal(row.lease_until,0);assert.equal(row.reported,0);
});
test('an upstream redirect returns a labelled fallback after exactly one request',async t=>{
  const db=database(),env={...envFor(db),DEEPSEEK_API_KEY:'unit-test-value'};let count=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(String(url),'https://api.deepseek.com/chat/completions');
    assert.equal(init.redirect,'manual');count++;
    return new Response(null,{status:307,headers:{Location:'https://redirect.invalid/'}});
  });
  const r=await worker.fetch(request('/api/artwork',artBody),env,ctx);
  assert.equal((await r.json()).state,'archived');assert.equal(count,1);
});

test('one official model call can return separate buyer sample instructions without any production PDF',async t=>{
  const env={...envFor(database()),DEEPSEEK_API_KEY:'unit-test-value'};
  const first='For Cedar Tray, please courier two folded samples to our office.';
  const second='For Ash Tray, do not send any physical samples.';
  const sampleInstructions=[[first,'Cedar Tray'],[second,'Ash Tray']].map(([quote,sku])=>({
    sku,ownerEvidence:{mail:1,quote},evidence:{mail:1,quote}
  }));
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    assert.equal(String(url),'https://api.deepseek.com/chat/completions');
    assert.equal(JSON.parse(init.body).model,'deepseek-flash');
    return Response.json({model:'deepseek-flash',usage:{prompt_tokens:65,completion_tokens:35},
      choices:[{finish_reason:'stop',message:{content:JSON.stringify({lines:[],sampleInstructions})}}]});
  });
  const result=await (await worker.fetch(request('/api/artwork',{...artBody,mails:[first+'\n\n'+second]}),env,ctx)).json();
  assert.equal(calls,1);
  assert.equal(result.state,'live');
  assert.deepEqual(result.lines,[]);
  assert.deepEqual(result.sampleInstructions,sampleInstructions);
});

test('malformed replies use at most two metered provider calls and keep a source-linked manual cap question',async t=>{
  const db=database(),env={...envFor(db),DEEPSEEK_API_KEY:'unit-test-value'};let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;return Response.json({model:'deepseek-flash',usage:{prompt_tokens:80,completion_tokens:3},
      choices:[{finish_reason:'stop',message:{content:'{unfinished'}}]});
  });
  const input='From: Buyer\n\nPlease ask for the initial batch quantity before printing.';
  const body=await (await worker.fetch(request('/api/artwork',{...artBody,mails:[input]}),env,ctx)).json();
  assert.equal(calls,2);assert.equal(db.sql.prepare("SELECT count(*) AS n FROM calls WHERE kind='model'").get().n,2);
  assert.equal(body.state,'review');assert.equal(body.model,undefined);
  assert.equal(body.reviewDraft.input[0].events[0].field,'bulkQuestion');assert.deepEqual(body.lines,[]);
});
test('an empty model reading keeps the verified sample or source review and does not claim live evidence',async t=>{
  const db=database(),env={...envFor(db),DEEPSEEK_API_KEY:'unit-test-value'};
  t.mock.method(globalThis,'fetch',async()=>Response.json({model:'deepseek-flash',usage:{prompt_tokens:70,completion_tokens:5},
    choices:[{finish_reason:'stop',message:{content:'{"lines":[]}'}}]}));
  const sample=await (await worker.fetch(request('/api/artwork',artBody),env,ctx)).json();
  assert.equal(sample.state,'archived');assert.ok(sample.recordedAt);assert.equal(sample.lines.length,2);
  const custom=await (await worker.fetch(request('/api/artwork',{...artBody,mails:['Please review Box.pdf.']}),env,ctx)).json();
  assert.equal(custom.state,'rules');assert.match(custom.notice,/原信/);
});

test('Pages forwards the original API request, origin, IP and visit cookie through the private binding',async()=>{
  const req=new Request('https://heduidan-s3.pages.dev/api/status',{headers:{'CF-Connecting-IP':'192.0.2.55',origin:'https://heduidan-s3.pages.dev'}});
  const db=database(),env={ORDER_API:{fetch(value){assert.equal(value,req);return worker.fetch(value,envFor(db),ctx);}},
    ASSETS:{fetch(){return new Response('asset');}}};
  const response=await pages.fetch(req,env);
  assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/__Host-box_visit=/);
  assert.equal((await response.json()).hosted,true);
  assert.equal(await (await pages.fetch(new Request('https://heduidan-s3.pages.dev/proofs/changed/Final.pdf'),env)).text(),'asset');
});
