import {portableDraft} from './public/field-review.js';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {modelStatus,settings,analyse,readArtwork,reviewException,searchTopic,cachedReference,draftReference,ServiceError} from './lib/providers.mjs';
import {checkedArtworkRead} from './public/artwork.js';
import {LIMITS} from './public/reconcile.js';
const root=fileURLToPath(new URL('./public/',import.meta.url));
const mime={'.mjs':'text/javascript; charset=utf-8','.bcmap':'application/octet-stream','.ttf':'font/ttf','.pfb':'application/octet-stream','.icc':'application/octet-stream','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.webp':'image/webp','.pdf':'application/pdf'};
function json(res,status,object){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(object));}
async function readJson(req,maxBytes=35000){
  if(!/^application\/json\b/i.test(req.headers['content-type']||''))throw new ServiceError(415,'请使用 JSON 请求。');
  let size=0;const parts=[];
  for await(const chunk of req){size+=chunk.length;if(size>maxBytes)throw new ServiceError(413,'邮件超过长度限制。');parts.push(chunk);}
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new ServiceError(400,'请求格式无效。');}
}
export function createApp(){
  let active=0;const buckets=new Map();
  function rate(key,limit){
    const now=Date.now(),slot=buckets.get(key);
    if(!slot||slot.end<=now){if(buckets.size>600){for(const [k,s] of buckets)if(s.end<=now)buckets.delete(k);if(buckets.size>600)throw new ServiceError(429,'请求较多，请稍后重试。');}buckets.set(key,{n:1,end:now+60000});return;}
    if(slot.n>=limit)throw new ServiceError(429,'请求较频繁，请稍候再试。');slot.n++;
  }
  return http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; font-src 'self' blob: data:; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    try{
      const u=new URL(req.url,'http://local.invalid');const path=u.pathname;
      if(path.startsWith('/api/')){
        const origin=req.headers.origin;
        if(origin&&new URL(origin).host!==req.headers.host)throw new ServiceError(403,'请从盒对单工作台使用此接口。');
        const addr=req.socket.remoteAddress||'local';
        if(path==='/api/health'&&req.method==='GET')return json(res,200,{ok:true});
        if(path==='/api/status'&&req.method==='GET'){const cfg=settings();return json(res,200,{ai:await modelStatus(cfg),searchConfigured:Boolean(cfg.zhihu)});}
        if((path==='/api/analyse'||path==='/api/artwork')&&req.method==='POST'){
          const whole=path==='/api/artwork',data=await readJson(req,whole?320000:35000);
          const validMail=t=>typeof t==='string'&&Boolean(t.trim())&&t.length<=LIMITS.text;
          if(whole?(!Array.isArray(data?.mails)||!data.mails.length||data.mails.length>LIMITS.mails||!data.mails.every(validMail)):!validMail(data?.text))throw new ServiceError(400,'请提供有效的本单来信，每封最多 '+LIMITS.text+' 字。');
          const cfg=settings();
          if(!modelStatus(cfg).available)throw new ServiceError(503,'DeepSeek 官方补读尚未就绪，请填写 DEEPSEEK_API_KEY。','cloud_not_ready');
          if(data.consentRemote!==true||(whole&&data.consentScope!=='this-order'))throw new ServiceError(409,whole?'请确认将本单列出的脱敏来信用于图稿联读。':'请先确认本封脱敏邮件可发送给 DeepSeek 官方接口。');
          if(active>=2)throw new ServiceError(429,'模型正在处理其他邮件，请稍后重试。');
          rate('a'+addr,12);active++;
          const controller=new AbortController();
          const disconnected=()=>{if(!res.writableEnded)controller.abort();};
          res.on('close',disconnected);
          try{
            let result;
            if(whole&&data.exception)result=await reviewException(data.mails,data.exception,{config:cfg,signal:controller.signal});
            else if(whole){
              const raw=await readArtwork(data.mails,{config:cfg,signal:controller.signal});
              const valid=checkedArtworkRead(data.mails.map((text,i)=>({text,id:String(i+1),label:'邮件 '+(i+1)})),raw);
              result={state:raw.state||'live',notice:raw.notice,readingRecovery:raw.readingRecovery,lines:valid.lines,...(valid.reviewDraft?{reviewDraft:portableDraft(valid.reviewDraft)}:{}),...(valid.semanticRows?.length?{semanticRows:valid.semanticRows}:{}),...(valid.sampleInstructions?.length?{sampleInstructions:valid.sampleInstructions}:{}),...(valid.pending?.length?{pending:valid.pending}:{}),model:raw.model,durationMs:raw.durationMs,rejected:raw.lines.length-valid.lines.length};
            }else result=await analyse(data.text,{config:cfg,signal:controller.signal});
            if(!res.destroyed)json(res,200,result);
            return;
          }finally{active--;res.off('close',disconnected);}
        }
        if(path==='/api/source-draft'&&req.method==='POST'){
          const data=await readJson(req,2500);if(data?.consentSource!==true)throw new ServiceError(409,'请确认使用公开摘要起草。');
          const src=cachedReference(data.topic,data.focus||'',data.url);if(!src)throw new ServiceError(422,'请重新检索并选择本次返回的知乎文章。');
          if(active>=2)throw new ServiceError(429,'模型正在处理其他请求。');
          rate('a'+addr,12);active++;try{return json(res,200,await draftReference(src,data.topic,data.focus||''));}finally{active--;}
        }
        if(path==='/api/references'&&req.method==='GET'){rate('r'+addr,24);return json(res,200,await searchTopic(u.searchParams.get('topic'),{focus:u.searchParams.get('focus')||''}));}
        throw new ServiceError(404,'接口不存在。');
      }
      if(!['GET','HEAD'].includes(req.method))throw new ServiceError(405,'请求方法不适用。');
      let local;try{local=decodeURIComponent(path);}catch{throw new ServiceError(400,'地址无效。');}
      const file=resolve(root,'.'+(local==='/'?'/index.html':local));
      if(!file.startsWith(resolve(root)+sep)||!mime[extname(file)])throw new ServiceError(404,'文件不存在。');
      let body;try{body=await readFile(file);}catch{throw new ServiceError(404,'文件不存在。');}
      res.writeHead(200,{'content-type':mime[extname(file)],'cache-control':'no-cache'});res.end(req.method==='HEAD'?undefined:body);
    }catch(e){if(res.destroyed)return;if(!res.headersSent)json(res,e instanceof ServiceError?e.status:500,{error:e instanceof ServiceError?e.message:'此请求未完成，请重试。',serviceCode:e instanceof ServiceError?e.serviceCode:undefined});else res.end();}
  });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.env.PORT||41863),host=process.env.HOST||'127.0.0.1';
  const server=createApp();server.on('error',e=>{console.error('启动失败 · '+e.message);process.exitCode=1;});
  server.listen(port,host,()=>console.log('盒对单  http://'+host+':'+server.address().port));
}
