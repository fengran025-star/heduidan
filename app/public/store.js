import {validateReviewData,portableDraft} from './field-review.js';
import {examples,fieldInfo} from './catalog.js';
import {LIMITS,createCase,safeProposal,referenceRecord,normalizedValue,decisionScope,stamp,safeModelCheck} from './reconcile.js';
import {extractMail,keyForVariant} from './extract.js';
import {readHandoff,MAX_HANDOFFS} from './handoffs.js';
import {readInstruction,validatedInstruction,MAX_INSTRUCTIONS} from './manual-instructions.js';
import {checkedArtworkRead,sameRead,validFileRecord,validConfirmation} from './artwork.js';
const key='heduidan.workspace.v1';
function priorEvidence(text,item){
  if(!item||typeof item.id!=='string'||item.id.length>650||typeof item.key!=='string'||typeof item.value!=='string'||typeof item.quote!=='string'||!item.quote||item.quote.length>450)return null;
  if(!Object.hasOwn(fieldInfo,item.key)&&(!item.key.startsWith('v:')||keyForVariant(item.key.slice(2))!==item.key))return null;
  if(!Number.isInteger(item.start)||item.start<0||text.slice(item.start,item.start+item.quote.length)!==item.quote||!normalizedValue(item.key,item.value))return null;
  return {id:item.id,key:item.key,value:item.value,quote:item.quote,start:item.start,end:item.start+item.quote.length};
}
function cleanCase(s){
  if(!s||typeof s.name!=='string'||typeof s.id!=='string'||!Array.isArray(s.mails))return null;
  const c=createCase(s.name,[],String(s.example||''));
  if(!validateReviewData(s))return null;
  c.reviewWorkflow=Boolean(s.reviewWorkflow||s.artworkRead?.reviewDraft);c.fieldReviews=s.fieldReviews||[];c.productLinks=s.productLinks||[];c.reviewAdvice=Array.isArray(s.reviewAdvice)?s.reviewAdvice.slice(-48).filter(v=>v&&['product','field','text','stamp','candidate'].every(k=>typeof v[k]==='string'&&v[k].length<=24000)):[];
  c.id=s.id.slice(0,80);c.updated=Number(s.updated)||Date.now();
  const ids=new Set();
  c.mails=s.mails.slice(0,LIMITS.mails).filter(m=>m&&typeof m.text==='string'&&m.text.trim()&&m.text.length<=LIMITS.text&&typeof m.id==='string'&&!ids.has(m.id)&&ids.add(m.id)).map((m,i)=>{
    const row=extractMail(m.text,String(m.label||'邮件 '+(i+1)).slice(0,55),m.id);
    const accepted=new Set(Array.isArray(m.accepted)?m.accepted:[]);
    const invalidated=new Map((Array.isArray(m.invalidated)?m.invalidated:[]).map(f=>priorEvidence(row.text,f)).filter(Boolean).map(f=>[f.id,f]));
    const verified=new Map(),kept=new Set();
    for(const previous of Array.isArray(m.proposals)?m.proposals:[]){
      const f=safeProposal(row.text,previous);
      if(f){verified.set(f.id,f);if(accepted.has(previous.id)||accepted.has(f.id))kept.add(f.id);}
      else if(previous&&accepted.has(previous.id)){
        const old=priorEvidence(row.text,previous);if(old)invalidated.set(old.id,old);
      }
    }
    row.proposals=[...verified.values()];row.accepted=[...kept];if(invalidated.size)row.invalidated=[...invalidated.values()];
    row.checks=(Array.isArray(m.checks)?m.checks:[]).map(f=>safeModelCheck(row.text,f)).filter(Boolean);
    if(m.ai?.state==='done')row.ai={state:'done',mode:m.ai.mode==='remote'?'remote':'local',model:String(m.ai.model||''),durationMs:Number(m.ai.durationMs)||0,rejected:Number(m.ai.rejected)||0,...(Number.isInteger(m.ai.contextMails)&&m.ai.contextMails>=0&&m.ai.contextMails<=2?{contextMails:m.ai.contextMails}:{}),recordedAt:typeof m.ai.recordedAt==='string'?m.ai.recordedAt:undefined};
    return row;
  });
  if(sameRead(c.mails,s.artworkRead))c.artworkRead=checkedArtworkRead(c.mails,s.artworkRead);
  c.artworkFiles=(Array.isArray(s.artworkFiles)?s.artworkFiles:[]).filter(validFileRecord).slice(0,24);
  c.artworkConfirmations=(Array.isArray(s.artworkConfirmations)?s.artworkConfirmations:[]).slice(0,24).filter(v=>validConfirmation(c.mails,v));
  c.decisions=(Array.isArray(s.decisions)?s.decisions:[]).filter(d=>d&&['key','value','note','stamp'].every(k=>typeof d[k]==='string')&&
    (Object.hasOwn(fieldInfo,d.key)||(d.key.startsWith('v:')&&keyForVariant(d.key.slice(2))===d.key))&&normalizedValue(d.key,d.value));
  for(const d of c.decisions)if(d.scope===undefined&&d.stamp===stamp(c))d.scope=decisionScope(c,d.key);
  c.references=(Array.isArray(s.references)?s.references:[]).map(referenceRecord).filter(Boolean).slice(0,8);
  c.handled=(Array.isArray(s.handled)?s.handled:[]).filter(d=>d&&typeof d.id==='string'&&typeof d.stamp==='string'&&typeof d.note==='string');
  c.handoffs=(Array.isArray(s.handoffs)?s.handoffs:[]).slice(0,MAX_HANDOFFS).map(readHandoff).filter(Boolean);
  c.instructions=[];
  const instructionIds=new Set(),activeScopes=new Set();
  for(const raw of (Array.isArray(s.instructions)?s.instructions:[]).slice(0,MAX_INSTRUCTIONS)){
    const entry=readInstruction(raw),mail=entry&&c.mails.find(m=>m.id===entry.mailId);
    if(!entry||!mail||instructionIds.has(entry.id))continue;
    const active=!entry.revokedAt&&!entry.invalidatedAt,scope=JSON.stringify([entry.mailId,entry.quote,entry.kind,entry.key||'']);
    if(active&&(!validatedInstruction(entry,mail,c)||activeScopes.has(scope)))continue;
    instructionIds.add(entry.id);if(active)activeScopes.add(scope);c.instructions.push(entry);
  }
  return c;
}
function portable(c){
  const mails=c.mails.map(({id,label,text,proposals,accepted,ai,checks,invalidated})=>({id,label,text,proposals,accepted,ai,checks:checks||[],...(invalidated?.length?{invalidated}:{})}));
  return {reviewWorkflow:!!c.reviewWorkflow,fieldReviews:c.fieldReviews||[],productLinks:c.productLinks||[],reviewAdvice:c.reviewAdvice||[],id:c.id,name:c.name,example:c.example,updated:c.updated,mails,decisions:c.decisions,handled:c.handled,references:c.references,handoffs:c.handoffs||[],instructions:c.instructions||[],artworkRead:sameRead(c.mails,c.artworkRead)?{...c.artworkRead,...(c.artworkRead.reviewDraft?{reviewDraft:portableDraft(c.artworkRead.reviewDraft)}:{})}:null,artworkFiles:c.artworkFiles||[],artworkConfirmations:(c.artworkConfirmations||[]).filter(v=>validConfirmation(c.mails,v))};
}
export const MAX_ARCHIVE_BYTES=9*1024*1024;
export function exportArchive(c){
  const document=JSON.stringify({format:'heduidan.inquiry',version:1,order:portable(c)},null,2);
  if(new Blob([document]).size>MAX_ARCHIVE_BYTES)throw Error('询盘档案超过导入上限，请先分别下载各版交接文件。');
  return document;
}
export function readArchive(text){
  if(typeof text!=='string'||new Blob([text]).size>MAX_ARCHIVE_BYTES)throw Error('请选取 9 MB 以内的盒对单询盘档案。');
  let doc;try{doc=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('无法读取这份 JSON 询盘档案。');}
  if(doc?.format!=='heduidan.inquiry'||doc?.version!==1||!doc.order)throw Error('档案格式或版本不受支持。');
  const order=doc.order;
  for(const name of ['mails','decisions','handled','references','handoffs'])if(!Array.isArray(order[name]))throw Error('档案缺少完整的订单记录。');
  if(order.instructions!==undefined&&(!Array.isArray(order.instructions)||order.instructions.length>MAX_INSTRUCTIONS))throw Error('档案中的人工执行指令超出可恢复范围。');
  if(order.mails.length>LIMITS.mails||order.handoffs.length>MAX_HANDOFFS||order.references.length>8||!order.mails.every(m=>m&&typeof m.id==='string'&&m.id.length<=80&&typeof m.text==='string'&&m.text.length<=LIMITS.text&&Array.isArray(m.proposals)&&Array.isArray(m.accepted)))throw Error('档案内容超出可恢复范围。');
  if(!validateReviewData(order))throw Error('人工签核或款式映射记录无效。');
  const c=cleanCase(order);
  if(order.artworkRead?.semanticRows!==undefined){
    const saved=order.artworkRead.semanticRows,replayed=c?.artworkRead?.semanticRows||[];
    if(!Array.isArray(saved)||saved.length!==replayed.length||saved.some((row,i)=>
      row?.sku!==replayed[i].sku||JSON.stringify(row.fields)!==JSON.stringify(replayed[i].fields)||
      JSON.stringify(row.review)!==JSON.stringify(replayed[i].review)))throw Error('档案中的分款业务结论无法按原信重现。');
  }
  if(order.artworkRead?.sampleInstructions!==undefined&&(!Array.isArray(order.artworkRead.sampleInstructions)||
      (c?.artworkRead?.sampleInstructions?.length||0)!==order.artworkRead.sampleInstructions.length))throw Error('分款样品指令无法回查买家原句。');
  if(order.artworkConfirmations!==undefined&&(!Array.isArray(order.artworkConfirmations)||c?.artworkConfirmations.length!==order.artworkConfirmations.length))throw Error('人工图稿核定缺少有效的买家原句。');
  if(!c||(order.artworkFiles!==undefined&&(!Array.isArray(order.artworkFiles)||c.artworkFiles.length!==order.artworkFiles.length))||
     (order.artworkRead&&(!c.artworkRead||!Array.isArray(order.artworkRead.lines)||c.artworkRead.lines.length!==order.artworkRead.lines.length)))throw Error('图稿记录或原句无法核验，请保留原询盘。');
  if(!c||['mails','decisions','handled','references','handoffs'].some(k=>c[k].length!==order[k].length)||
     c.handoffs.some((h,i)=>h.version!==i+1)||c.instructions.length!==(order.instructions?.length||0))throw Error('档案中有无法验证的记录，当前询盘已保留。');
  if(c.mails.some((m,i)=>(m.checks||[]).length!==(order.mails[i].checks||[]).length||
    (order.mails[i].invalidated||[]).some(f=>!m.invalidated?.some(saved=>saved.id===f.id))))throw Error('档案包含无法回到原文的待核记录。');
  if(c.mails.some((m,i)=>order.mails[i].accepted.some(id=>{
    const original=order.mails[i].proposals.find(p=>p&&p.id===id),verified=original&&safeProposal(m.text,original);
    return !m.accepted.includes(verified?.id)&&!m.invalidated?.some(f=>f.id===id);
  })))throw Error('此前采纳的引文不能在原信中复核。');
  c.id=crypto.randomUUID();c.example='';c.updated=Date.now();return c;
}
export function initial(){
  try{
    const data=JSON.parse(sessionStorage.getItem(key));
    if(data?.version===1&&Array.isArray(data.cases)){
      const cases=data.cases.slice(0,LIMITS.cases).map(cleanCase).filter(Boolean);
      if(cases.length)return {cases,selected:cases.some(c=>c.id===data.selected)?data.selected:cases[0].id};
    }
  }catch{}
  const cases=examples.map(e=>createCase(e.name,e.mails,e.id));return {cases,selected:cases.find(c=>c.example==='batch').id};
}
export function persist(store){try{sessionStorage.setItem(key,JSON.stringify({version:1,selected:store.selected,cases:store.cases.map(portable)}));return true;}catch{return false;}}
