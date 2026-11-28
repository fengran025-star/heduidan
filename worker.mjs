import {portableDraft} from './app/public/field-review.js';
import {batchRecord} from './app/public/batch-record.js';
import {craftQuery} from './app/public/craft-context.js';
import {analyse, readArtwork,reviewException, searchTopic, draftReference, ServiceError, approvedModel, deepSeekBase} from './app/lib/providers.mjs';
import {checkedArtworkRead} from './app/public/artwork.js';
import {safeProposal, safeModelCheck} from './app/public/reconcile.js';
import {recordedEmail} from './app/public/recorded-case.js';
import {topics} from './app/public/catalog.js';
import {limits, identity, sign, acceptIp, maxCharge, reserve, finish, recordOpen} from './budget.mjs';
import artwork from './fixtures/artwork.json';
import sources from './fixtures/references.json';

const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{
  'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
  'x-content-type-options':'nosniff','referrer-policy':'no-referrer'
}});
const fail=(status,text,code)=>new ServiceError(status,text,code);
const encoder=new TextEncoder();
const offline='实时服务暂不可用，原信、图稿比对和交接单均可继续使用。';
const throttled='实时通道暂时达到次数、并发或预算限制。已保留这笔订单，可以继续核对和导出。';
const ipBusy='这个网络近期的实时请求较多，请稍后重试。订单仍可核对和导出。';
const config=env=>({cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:env.DEEPSEEK_API_KEY||'',zhihu:env.ZHIHU_ACCESS_SECRET||''});

async function readBody(req){
  if(!/^application\/json\b/i.test(req.headers.get('content-type')||''))throw fail(415,'请使用 JSON 请求。');
  const max=100_000;
  if(Number(req.headers.get('content-length'))>max)throw fail(413,'来信过长，可分封核对。');
  const reader=req.body?.getReader();if(!reader)throw fail(400,'缺少来信。');
  const parts=[];let bytes=0;
  for(;;){
    const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;if(bytes>max){await reader.cancel();throw fail(413,'来信过长，可分封核对。');}
    parts.push(value);
  }
  try{return JSON.parse(await new Blob(parts).text());}catch{throw fail(400,'请求格式无效。');}
}
function modelFallback(whole,mails,message){
  if(whole&&mails.length===batchRecord.mails.length&&mails.every((m,i)=>m===batchRecord.mails[i]))return {...batchRecord,state:'archived',recordedAt:batchRecord.capturedAt};
  if(whole&&mails.length===artwork.mails.length&&mails.every((m,i)=>m===artwork.mails[i])){
    return {state:'archived',recordedAt:artwork.capturedAt,model:artwork.model,lines:artwork.lines,notice:'已载入真实示例留档，可逐款回查原句。'};
  }
  if(!whole&&mails[0]===recordedEmail.text){
    const r=recordedEmail.record;
    return {state:'archived',recordedAt:r.at,mode:'remote',model:r.model,durationMs:r.durationMs,
      proposals:r.facts.map(f=>safeProposal(mails[0],f)).filter(Boolean),
      checks:r.checks.map(f=>safeModelCheck(mails[0],f)).filter(Boolean),rejected:r.rejected,contextMails:0};
  }
  return {state:'rules',notice:message||offline};
}
function archivedTopic(key,cached=null){
  if(cached?.items?.length)return {...cached,state:'archived',cached:true};
  return sources[key]?.items?.length?sources[key]:{state:'unavailable',items:[],query:topics[key].query};
}
// Read the provider body before freeing either concurrency slot; headers alone do not close the request.
async function meteredFetch({db,visit,kind,fingerprint,micros,url,init}) {
  const id=await reserve(db,{kind,actor:visit.actor,fingerprint,micros});
  if(!id)throw fail(429,throttled,'demo_quota');
  let ok=false,usage=null;
  try{
    // Workers implements manual/follow, not Fetch's "error" mode. Never forward provider credentials to a redirect.
    const reply=await fetch(url,{...init,redirect:'manual'});
    if(reply.status>=300&&reply.status<400){
      await reply.body?.cancel();
      throw fail(502,offline,'provider_redirect');
    }
    const text=await reply.text();
    if(reply.ok){
      try{
        const data=JSON.parse(text);
        ok=kind==='model'?data.model===approvedModel&&Array.isArray(data.choices):Number(data.Code)===0;
        if(kind==='model'&&ok)usage=data.usage??null;
      }catch{ /* An unparseable response keeps the full cost reservation. */ }
    }
    return new Response(text,{status:reply.status,headers:{'content-type':'application/json'}});
  }finally{
    // Ambiguous upstream failures keep their reservation. A lost process's lease expires on its own.
    await finish(db,id,ok,usage).catch(()=>console.warn('heduidan_settlement_deferred'));
  }
}
function budgetedModel(env,visit){
  return async(url,init)=>{
      if(url!==deepSeekBase+'/chat/completions'||init.method!=='POST')throw Error('Unexpected model destination');
      const bytes=encoder.encode(init.body).length, payload=JSON.parse(init.body);
      if(bytes>limits.inputBodyBytes)throw fail(413,'本次实时联读内容较长，可分封补读。现有规格仍可核对。');
      if(payload.model!==approvedModel)throw Error('Unexpected model');
      const micros=maxCharge(bytes,payload.max_tokens);
      const fingerprint=await sign(visit.key,'model:'+visit.actor+':'+init.body);
      return meteredFetch({db:env.DB,visit,kind:'model',fingerprint,micros,url,init});
    };
}
async function model(req,env,visit,path){
  const data=await readBody(req),whole=path==='/api/artwork';
  const mails=whole?data?.mails:[data?.text];
  if(!Array.isArray(mails)||!mails.length||mails.length>12||!mails.every(t=>typeof t==='string'&&t.trim()&&t.length<=6000))
    throw fail(400,'请提供有效来信，每封最多 6000 字。');
  if(data.consentRemote!==true||(whole&&data.consentScope!=='this-order'))throw fail(409,'请先确认本次脱敏来信的发送范围。');
  try{
    if(!visit||!await acceptIp(env.DB,visit.ipTag))return modelFallback(whole,mails,visit?ipBusy:offline);
    const cfg=config(env);if(!cfg.cloudKey)return modelFallback(whole,mails,offline);
    const request=budgetedModel(env,visit);
    if(!whole)return {state:'live',...await analyse(mails[0],{config:cfg,request,signal:req.signal})};
    if(data.exception)return {state:'live',...await reviewException(mails,data.exception,{config:cfg,request,signal:req.signal})};
    const raw=await readArtwork(mails,{config:cfg,request,signal:req.signal});
    const checked=checkedArtworkRead(mails.map((text,i)=>({id:String(i+1),label:'邮件 '+(i+1),text})),raw);
    if(!checked.lines.length&&!checked.pending?.length&&!checked.sampleInstructions?.length&&!checked.semanticRows?.length&&!checked.reviewDraft)return modelFallback(true,mails,'此次联读未获得能回查买家原信的图稿或分款样品指令。请核对本机工作稿。');
    return {state:raw.state||'live',notice:raw.notice,readingRecovery:raw.readingRecovery,lines:checked.lines,...(checked.reviewDraft?{reviewDraft:portableDraft(checked.reviewDraft)}:{}),...(checked.semanticRows?.length?{semanticRows:checked.semanticRows}:{}),...(checked.sampleInstructions?.length?{sampleInstructions:checked.sampleInstructions}:{}),...(checked.pending?.length?{pending:checked.pending}:{}),model:raw.model,durationMs:raw.durationMs,rejected:raw.lines.length-checked.lines.length};
  }catch(e){return modelFallback(whole,mails,e instanceof ServiceError&&[413,429].includes(e.status)?e.message:offline);}
}
async function references(env,visit,key,focus=''){
  const search=craftQuery(key,focus);
  if(!search)throw fail(400,'未知工艺主题。');
  let old;
  try{
    if(!visit)return archivedTopic(key);
    const row=await env.DB.prepare('SELECT value,at FROM topic_cache WHERE topic=?').bind(search.key).first();
    if(row)old=JSON.parse(row.value);
    if(!await acceptIp(env.DB,visit.ipTag))return archivedTopic(key,old);
    if(row&&Date.now()-Date.parse(row.at)<86_400_000)return {...old,cached:true};
    const cfg=config(env);if(!cfg.zhihu)return archivedTopic(key,old);
    const result=await searchTopic(key,{config:cfg,focus,request:async(url,init)=>{
      if(new URL(url).origin!=='https://developer.zhihu.com')throw Error('Unexpected search destination');
      return meteredFetch({db:env.DB,visit,kind:'search',fingerprint:'topic:'+search.key,micros:0,url,init});
    }});
    if(result.state==='live'||result.state==='empty'){
      await env.DB.prepare(`INSERT INTO topic_cache(topic,value,at) VALUES(?,?,?)
        ON CONFLICT(topic) DO UPDATE SET value=excluded.value,at=excluded.at`).bind(search.key,JSON.stringify(result),result.at).run();
    }
    return result;
  }catch{return archivedTopic(key,old);}
}
async function sourceDraft(req,env,visit){
  const d=await readBody(req),focus=d?.focus||'';
  if(d?.consentSource!==true)throw fail(409,'请确认使用公开摘要起草。');
  const search=craftQuery(d.topic,focus);if(!search||typeof d.url!=='string'||d.url.length>800)throw fail(400,'未知资料。');
  if(!visit||!await acceptIp(env.DB,visit.ipTag))throw fail(429,'实时起草暂不可用，仍可手动填写。');
  const saved=await env.DB.prepare('SELECT value,at FROM topic_cache WHERE topic=?').bind(search.key).first();
  const item=(saved&&Date.now()-Date.parse(saved.at)<86_400_000?JSON.parse(saved.value).items:[]).find(i=>i.url===d.url);
  if(!item)throw fail(422,'请重新检索并选择本次返回的知乎文章。');
  return draftReference(item,d.topic,focus,{config:config(env),request:budgetedModel(env,visit),signal:req.signal});
}
export default {
  async fetch(req,env,ctx){
    const u=new URL(req.url), path=u.pathname;
    if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
    try{
      if(req.headers.has('origin')&&req.headers.get('origin')!==u.origin)throw fail(403,'请从盒对单工作台打开。');
      if(path==='/api/health'&&req.method==='GET')return json({ok:true});
      if(!['/api/status','/api/references','/api/analyse','/api/artwork','/api/source-draft'].includes(path))throw fail(404,'接口不存在。');
      const visit=await identity(req,env.DB).catch(()=>null);
      let data;
      if(path==='/api/status'&&req.method==='GET'){
        const cfg=config(env),ready=Boolean(visit&&cfg.cloudKey);
        data={ai:{available:ready,mode:ready?'remote':'offline',model:ready?approvedModel:''},searchConfigured:Boolean(visit&&cfg.zhihu),hosted:true};
        if(visit)ctx.waitUntil(recordOpen(env.DB).catch(()=>{}));
      }else if(path==='/api/references'&&req.method==='GET')data=await references(env,visit,u.searchParams.get('topic'),u.searchParams.get('focus')||'');
      else if(path==='/api/source-draft'&&req.method==='POST')data=await sourceDraft(req,env,visit);
      else if(['/api/artwork','/api/analyse'].includes(path)&&req.method==='POST')data=await model(req,env,visit,path);
      else throw fail(405,'请求方法不适用。');
      const response=json(data);
      if(visit?.cookie)response.headers.set('Set-Cookie',visit.cookie);
      return response;
    }catch(e){
      return json({error:e instanceof ServiceError?e.message:'此请求暂时无法处理。工作稿仍可继续使用。'},e instanceof ServiceError?e.status:503);
    }
  }
};
