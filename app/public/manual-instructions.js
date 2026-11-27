import {fieldName} from './catalog.js';
import {keyForVariant,sourceParts,clauseRole} from './extract.js';
import {explicitSupplier} from './artwork-language.js';

export const MAX_INSTRUCTIONS=48;
export const INSTRUCTION_QUOTE_LIMIT=1200;
export const instructionActions=[
  {kind:'production',action:'hold',label:'暂停整单印刷'},
  {kind:'production',action:'resume',label:'恢复整单印刷'},
  {kind:'lineInstruction',action:'hold',label:'暂停单款印刷'},
  {kind:'lineInstruction',action:'resume',label:'恢复单款印刷'},
  {kind:'dispatchInstruction',action:'hold',label:'暂停发运'},
  {kind:'dispatchInstruction',action:'resume',label:'放行发运'},
  {kind:'samplePermission',action:'allow',label:'允许制作样品'},
  {kind:'slotReservation',action:'keep',label:'保留机位'},
  {kind:'slotReservation',action:'withdraw',label:'撤销机位'}
];
const actionInfo=entry=>instructionActions.find(item=>item.kind===entry?.kind&&item.action===entry?.action);
const validKey=key=>typeof key==='string'&&key.startsWith('v:')&&keyForVariant(key.slice(2))===key;
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const validTime=v=>typeof v==='string'&&v.length<=30&&Number.isFinite(Date.parse(v));
const reference=/^\s*[>"“«]|\b(?:wrote|quoted|forwarded|said|as (?:you|they) mentioned)\s*[:,“"]|\b(?:wrote|said|reported|stated)\s+that\b|\b(?:they|he|she|your team|(?:our|the|your) (?:supplier|vendor|broker|printer|factory))\s+(?:wrote|said|asked|suggested|told us)\b|\b(?:old|previous|forwarded|quoted)\s+(?:e-?mail|message|correspondence)\b/i;
const greeting=/^(?:(?:hi|hello|dear|hey)(?:\s+[\p{L} .'-]{1,35})?[,!.]?|(?:best(?: regards)?|regards|kind regards|thanks|thank you|many thanks|cheers)[,.!]?)$/iu;
const partsCache=new WeakMap();

export function instructionLabel(entry){
  const action=actionInfo(entry);return action? action.label+(entry.key?' · '+fieldName(entry.key):['samplePermission','slotReservation'].includes(entry.kind)?' · 整单':''):'';
}
export function instructionParts(mail){
  const text=mail?.text;if(typeof text!=='string'||text.length>6000||explicitSupplier(mail))return [];
  const cached=partsCache.get(mail);if(cached?.text===text)return cached.parts;
  let end=text.length;
  for(const m of text.matchAll(/^(?:[ \t]*(?:forwarded message|quoted message|quoted reply|original message|forwarded correspondence)\s*[:：-]?\s*$|[^\r\n]{1,70}\b(?:wrote|said|forwarded|quoted)\s*:\s*$|[ \t]*from:[^\r\n]*\r?\n(?:sent|date):)/gim)){
    if(/^\s*from:/i.test(m[0])&&!text.slice(0,m.index).replace(/^(?:from|to|cc|bcc|subject|sent|date):[^\r\n]*/gim,'').trim())continue;
    end=m.index;break;
  }
  const sentences=[];
  for(const part of sourceParts(text.slice(0,end))){
    const last=sentences.at(-1);
    if(last&&!/[.!?;。；！？]["”']?$/.test(last.quote)&&!/[\r\n]/.test(text.slice(last.end,part.start))){
      last.end=part.end;last.quote=text.slice(last.start,part.end);
    }else sentences.push({...part});
  }
  const candidates=sentences.filter(p=>p.quote.length<=INSTRUCTION_QUOTE_LIMIT&&/[A-Za-z]{2}/.test(p.quote)&&!greeting.test(p.quote)&&
    !reference.test(p.quote)&&clauseRole(p.quote)!=='history'&&text.indexOf(p.quote)===text.lastIndexOf(p.quote));
  partsCache.set(mail,{text,parts:candidates});return candidates;
}

export function instructionVariants(c,mailId){
  const index=c?.mails?.findIndex(m=>m.id===mailId);if(!(index>=0))return [];
  const keys=new Set(),mails=c.mails.slice(0,index+1);
  const add=key=>{if(validKey(key))keys.add(key);};
  for(const m of mails){
    for(const fact of [...(m.facts||[]),...(m.proposals||[]).filter(f=>m.accepted?.includes(f.id))])add(fact.key);
    for(const f of m.flags||[])if(f.kind==='variantRename'){add(f.from);add(f.to);}else if(f.kind==='lineInstruction')add(f.key);
  }
  const future=c.mails.slice(index+1);
  for(const d of c.decisions||[])if(typeof d.stamp==='string'&&!future.some(m=>d.stamp.split('/').some(s=>s.startsWith(m.id+':'))))add(d.key);
  return [...keys];
}

function validScope(entry){
  if(!actionInfo(entry)||(entry.key!==undefined&&typeof entry.key!=='string'))return false;
  if(entry.kind==='lineInstruction')return validKey(entry.key);
  if(entry.kind==='samplePermission'||entry.kind==='slotReservation')return !entry.key||validKey(entry.key);
  return !entry.key;
}
export function readInstruction(raw){
  if(!raw||!validScope(raw)||raw.origin!=='operator'||!validText(raw.id,80)||!validText(raw.mailId,80)||!validText(raw.mailLabel,55)||
     !validText(raw.quote,INSTRUCTION_QUOTE_LIMIT)||!validText(raw.note,280)||!validTime(raw.at)||
     !Number.isInteger(raw.start)||raw.start<0||raw.end!==raw.start+raw.quote.length||raw.end>6000||
     (raw.revokedAt!==undefined&&!validTime(raw.revokedAt))||(raw.invalidatedAt!==undefined&&!validTime(raw.invalidatedAt)))return null;
  const {id,mailId,mailLabel,kind,action,key,quote,start,end,note,at,revokedAt,invalidatedAt}=raw;
  return {id,mailId,mailLabel,kind,action,...(key?{key}:{}),quote,start,end,origin:'operator',note,at,
    ...(revokedAt?{revokedAt}:{}),...(invalidatedAt?{invalidatedAt}:{})};
}
export function validatedInstruction(entry,mail,c){
  if(!entry||entry.mailId!==mail?.id||entry.revokedAt||entry.invalidatedAt||!readInstruction(entry))return null;
  if(c&&entry.key&&!instructionVariants(c,mail.id).includes(entry.key))return null;
  const part=instructionParts(mail).find(p=>p.quote===entry.quote&&p.start===entry.start&&p.end===entry.end);
  if(!part)return null;
  return {...part,kind:entry.kind,action:entry.action,...(entry.key?{key:entry.key}:{}),
    groups:[entry.kind==='dispatchInstruction'||entry.kind==='slotReservation'?'timing':'qty'],origin:'operator',note:entry.note,instructionId:entry.id};
}
export function recordInstruction(c,mailId,input){
  const mail=c.mails.find(m=>m.id===mailId);if(!mail)throw Error('请选择本单中要核阅的来信。');
  if(!validScope(input))throw Error('请选择买家动作及其适用范围。');
  if(input.key&&!instructionVariants(c,mailId).includes(input.key))throw Error('这封来信收件时尚无此款的订单依据。');
  const note=typeof input.note==='string'?input.note.trim():'',quote=typeof input.quote==='string'?input.quote.trim():'';
  if(!validText(note,280))throw Error('请用 1 至 280 字说明核阅依据和执行边界。');
  const part=instructionParts(mail).find(p=>p.quote===quote);
  if(!part)throw Error('请选择本封中可唯一定位的完整原句。重复句、转引和历史内容不能登记。');
  const list=c.instructions||[];
  if(list.length>=MAX_INSTRUCTIONS)throw Error('本单已保留 48 条人工执行记录，请导出换班档案后另建跟单记录。');
  if(list.some(e=>!e.revokedAt&&!e.invalidatedAt&&e.mailId===mailId&&e.quote===quote&&e.kind===input.kind&&e.key===(input.key||undefined)))throw Error('同一句、同一范围已有核阅记录。要改判请先撤回原记录。');
  const entry={id:crypto.randomUUID(),mailId,mailLabel:mail.label,kind:input.kind,action:input.action,...(input.key?{key:input.key}:{}),...part,origin:'operator',note,at:new Date().toISOString()};
  (c.instructions??=[]).push(entry);return entry;
}
export function revokeInstruction(c,id){
  const item=c.instructions?.find(e=>e.id===id);if(!item||item.revokedAt||item.invalidatedAt)return null;
  item.revokedAt=new Date().toISOString();return item;
}
export function reanchorInstructions(c,previous,replacement){
  for(const entry of c.instructions||[]){
    if(entry.mailId===previous.id){
      entry.mailId=replacement.id;
      const part=instructionParts(replacement).find(p=>p.quote===entry.quote);
      if(part&&!entry.invalidatedAt){entry.start=part.start;entry.end=part.end;}
    }
  }
  return invalidateUnanchored(c);
}
export function invalidateUnanchored(c){
  let lost=0;
  for(const entry of c.instructions||[]){
    if(entry.revokedAt||entry.invalidatedAt)continue;
    const mail=c.mails.find(m=>m.id===entry.mailId);
    if(!validatedInstruction(entry,mail,c)){entry.invalidatedAt=new Date().toISOString();lost++;}
  }
  return lost;
}
