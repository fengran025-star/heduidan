import {previewText} from './pdf-summary.js';
import { fieldInfo, fieldName, displayValue, topics } from './catalog.js';
import { extractMail, extractRules, evidenceId, intValue, isOrderIdentifier, keyForVariant, sizeBasis, sourceParts, clauseRole } from './extract.js';
import {unreadCoverage,checkSpan,checkImpact} from './coverage.js';
import {orderPermissions,scopeArtworkInstructions} from './artwork-permissions.js';
import {reconcileSamples,samplePrintHold} from './sample-permissions.js';
import {sampleSummary,sampleRestriction} from './sample-work.js';
import {unfiledSampleLines,sampleBulkStatus} from './sample-line.js';
import {reviewActive,reviewedText} from './field-review.js';
import {otherLineWork,semanticCovers,semanticFileDetails,semanticIssueCovered,semanticLabel,semanticLineParts,semanticLineText,semanticLinesFor,semanticOrderQuantities,semanticProofs} from './semantic-output.js';
import {allWorkHeld,artworkPath,artworkRows,artworkStatus,artworkText,currentPrintQuote,digitalProofOnly,fullOrderQuantity,instructionOwner,sameRead} from './artwork.js';
import {balanceOnly,buyerScope,declaredIdentities,explicitSupplier} from './artwork-language.js';
import {fitContext} from './source-fit.js';
import {sourceAdvice} from './catalog.js';
import {instructionParts,validatedInstruction} from './manual-instructions.js';

export const LIMITS={text:6000,mails:12,cases:12};
export const newId=()=>crypto.randomUUID();
export function createCase(name,entries=[],example='') {
  const mails=entries.map((m,i)=>{
    const mail=extractMail(m.text,m.label||'邮件 '+(i+1),newId());
    if(m.record&&m.record.text===m.text){
      mail.proposals=m.record.facts.map(f=>safeProposal(m.text,f)).filter(Boolean);
      mail.checks=(m.record.checks||[]).map(check=>safeModelCheck(m.text,check)).filter(Boolean);
      mail.ai={state:'done',mode:m.record.mode,model:m.record.model,durationMs:m.record.durationMs,rejected:m.record.rejected,recordedAt:m.record.at};
    }
    return mail;
  });
  return {id:newId(),name:name.trim().slice(0,60)||'新询盘',example,updated:Date.now(),decisions:[],handled:[],references:[],handoffs:[],instructions:[],mails};
}
export function referenceRecord(source){
  if(!source||!Object.hasOwn(topics,source.topic)||typeof source.title!=='string'||typeof source.note!=='string'||!source.note.trim())return null;
  let url;try{url=new URL(source.url);}catch{return null;}
  const curated=topics[source.topic].links.some(l=>l.url===url.href);
  if(url.protocol!=='https:'||(!curated&&url.hostname!=='zhihu.com'&&!url.hostname.endsWith('.zhihu.com')))return null;
  return {topic:source.topic,...(source.focus==='fit'?{focus:'fit'}:{}),url:url.href,title:source.title.slice(0,140),author:String(source.author||'').slice(0,70),note:source.note.trim().slice(0,240),issue:String(source.issue||'').slice(0,95),captured:/^\d{4}-\d{2}-\d{2}$/.test(source.captured||'')?source.captured:'',
    issueId:String(source.issueId||'').slice(0,220),question:String(source.question||'').trim().slice(0,420),context:String(source.context||''),basis:String(source.basis||'').trim().slice(0,200)};
}
export function questionContext(issue,a){
  return JSON.stringify([issue.id,issue.detail,issue.keys.map(key=>[key,a.byKey[key]?.value||'',a.byKey[key]?.history.at(-1)?.ref||''])]);
}
export function selectedQuestion(c,a,issue){
  const context=questionContext(issue,a);
  return c.references?.findLast(ref=>ref.question&&ref.issueId===issue.id&&ref.context===context&&!((sourceAdvice(ref)?.type==='fit'||ref.focus==='fit')&&a.fit?.excluded));
}
export function sourceQuestion(a,i,advice){
  if(!advice||advice.topic!==i.topic)return '';
  if(i.topic==='size'){
    const size=a.measure?.value||a.byKey.productSize?.value;
    const leading=size?'For the dimensions '+size+', ':'For this carton, ';
    if(advice.type==='fit'){
      if(a.fit?.excluded)return '';
      const names={bag:'bag',insert:'inserts',protection:'protective packing'},items=a.fit?.included.map(k=>names[k]).join(' and ');
      return leading+'does the measurement include the '+(items||'actual bag, inserts or protective packing')+' in their final orientation? What clearance should the sample allow?';
    }
    return leading+'are these the product measurements, usable inside dimensions, dimensions on the manufacturing drawing, or finished outside dimensions? Please confirm the unit.';
  }
  if(i.topic==='timing'){
    const date=a.byKey.date?.value||a.byKey.delivery?.value||a.byKey.dispatch?.value;
    return (date?'When you say '+date+', do you mean dispatch or arrival? ':'When should the cartons arrive? ')+
      'Which drawing or sample sign-off starts the production lead time, and when is that approval expected?';
  }
  if(i.topic==='split'){
    const list=a.variants.filter(r=>r.value!=='0').map(r=>r.key.slice(2)+' '+Number(r.value).toLocaleString('en-US')).join(', ');
    return 'Could you mark the approved quantity next to each artwork file'+(list?' (our current breakdown: '+list+')':'')+' and confirm the total for production?';
  }
  return 'Which board and surface treatment should the factory use for the approved sample, and which still need sign-off before the full run?';
}
export function stamp(c) {return c.mails.map(m=>m.id+':'+m.accepted.join(',')).join('/');}
function affectsDecision(flag,key){
  if(flag.kind==='production')return flag.action==='cancel'&&groupFor(key)==='qty';
  if(flag.kind==='quantityDelta')return flag.key===key;
  if(flag.kind==='variantRename')return flag.from===key||flag.to===key;
  if(flag.kind==='lineInstruction')return flag.key===key;
  if(flag.kind==='confirmExisting')return flag.keys?.includes(key);
  if(!['openChange','unparsed','uncertain'].includes(flag.kind))return false;
  if(flag.keys?.length)return flag.keys.includes(key);
  if(key.startsWith('v:')&&flag.quote.toLowerCase().includes(key.slice(2)))return true;
  return flag.groups.includes(groupFor(key))&&!/\b(?:unchanged|stay(?:s)? the same|as booked|as agreed)\b/i.test(flag.quote);
}
export function decisionScope(c,key){
  const inputs=[];
  for(const mail of c.mails){
    const accepted=mail.proposals.filter(p=>p.key===key&&mail.accepted.includes(p.id)).map(p=>p.id);
    const checks=(mail.checks||[]).filter(check=>check.impact!=='note'&&(check.scope==='order'||check.key===key||check.scope===({qty:'quantity',finish:'finish',size:'size',timing:'timing'}[groupFor(key)]))).map(check=>check.id);
    if(accepted.length||checks.length||mail.facts.some(f=>f.key===key)||mail.flags.some(f=>affectsDecision(f,key)))inputs.push(checks.length?[mail.id,accepted,checks]:[mail.id,accepted]);
  }
  return JSON.stringify(inputs);
}
export function decisionCurrent(c,d){
  return d.scope===undefined?d.stamp===stamp(c):d.scope===decisionScope(c,d.key);
}
export function normalizedValue(key,value){
  const v=String(value??'').replace(/\s+/g,' ').trim();
  if(!v||v.length>105)return null;
  if(key==='total'||key.startsWith('v:')||key==='count'){
    if(v==='0'&&key.startsWith('v:'))return '0';
    const n=intValue(v);return n&&(key!=='count'||Number(n)<=100)?n:null;
  }
  if(key==='basis')return ['inner','outer','product'].includes(v)?v:null;
  if(['size','sizeInner','sizeOuter','productSize'].includes(key)){
    const match=v.match(/^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*(mm|cm|in|inches|inch))?$/i);
    if(!match||match.slice(1,4).some(z=>Number(z)<=0))return null;
    return match.slice(1,4).join(' × ')+(match[4]?' '+(/^(in|inch)/i.test(match[4])?'in':match[4].toLowerCase()):'');
  }
  return Object.hasOwn(fieldInfo,key)?v:null;
}
export function manualDecision(c,key,value,note,ref='') {
  if(!Object.hasOwn(fieldInfo,key)&&(!key.startsWith('v:')||keyForVariant(key.slice(2))!==key))throw Error('请选择有效的规格字段。');
  const clean=normalizedValue(key,value);
  if(!clean||!String(note).trim())throw Error('请填写有效的规格值和确认依据。');
  c.decisions.push({key,value:clean,note:String(note).trim().slice(0,280),ref,stamp:stamp(c),scope:decisionScope(c,key),at:Date.now()});
}
function groupFor(key){
  if(key==='count'||key==='total'||key.startsWith('v:'))return 'qty';
  if(['size','sizeInner','sizeOuter','productSize','basis'].includes(key))return 'size';
  if(['date','delivery','dispatch','artworkDate','sampleDate'].includes(key))return 'timing';
  return 'finish';
}
export function valueKey(key,value) {
  if(['size','sizeInner','sizeOuter','productSize'].includes(key)){
    const dims=String(value).match(/\d+(?:\.\d+)?/g),unit=String(value).match(/\b(mm|cm|in)\b/i)?.[1]?.toLowerCase();
    if(dims?.length===3&&unit)return dims.map(n=>Math.round(Number(n)*({mm:1,cm:10,in:25.4})[unit]*1000)/1000).join('x')+'mm';
  }
  if(['dispatch','delivery','date','artworkDate','sampleDate'].includes(key)){
    const s=String(value).trim();
    const parsed=calendarDate(s);
    if(parsed?.valid)return (parsed.dated?'dated:':'annual:')+new Date(parsed.time).toISOString().slice(parsed.dated?0:5,10);
    if(/^[A-Za-z]/.test(s)||/^\d{1,2}\s+[A-Za-z]/.test(s)){
      const hasYear=/\b\d{4}\b/.test(s), input=(hasYear?s:s+' 2000').replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1');
      const n=Date.parse(input+' UTC');if(Number.isFinite(n))return (hasYear?'dated:':'annual:')+new Date(n).toISOString().slice(hasYear?0:5,10);
    }
  }
  return String(value??'').toLowerCase();
}
function calendarDate(raw){
  const value=String(raw).toLowerCase().replace(/(\d)(?:st|nd|rd|th)\b/g,'$1').replace(/[,.]/g,'').trim();
  const iso=value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const words=value.match(/^(?:(\d{1,2})\s+(?:of\s+)?([a-z]+)|([a-z]+)\s+(\d{1,2}))(?:\s+(\d{4}))?$/);
  if(!iso&&!words)return null;
  const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const year=iso?Number(iso[1]):Number(words[5]||2000),month=iso?Number(iso[2]):months.indexOf((words[2]||words[3]).slice(0,3))+1;
  const day=Number(iso?iso[3]:(words[1]||words[4])),date=new Date(Date.UTC(year,month-1,day));
  return {valid:day>0&&date.getUTCDate()===day&&date.getUTCMonth()===month-1,dated:Boolean(iso||words[5]),time:date.getTime()};
}
function artworkAccountsFor(rows,clause,index,mail){
  const accounted=rows.some(row=>{
    const ref=row.decision;
    if(!ref||ref.index!==index||ref.start>clause.start||ref.end<clause.end)return false;
    // A broad proof for a released file cannot settle another restriction in that passage.
    return row.scope!=='bulk'||checkImpact(clause.quote)!=='review'||Boolean(row.releaseLimit&&balanceOnly(clause.quote)&&clause.end<=ref.start+row.releaseLimit.quote.length);
  });
  if(accounted||!rows.length||!mail||! /\b(?:bulk|print(?:ing)?|press|production run)\b/i.test(clause.quote)||
     /\b(?:entire|whole|all|both|either|neither|certificates?|dispatch|shipment)\b/i.test(clause.quote))return accounted;
  const owner=instructionOwner(mail,rows,{...clause,index});
  return Boolean(owner?.permit&&owner.decision?.index>index);
}
const forecastQuantity=row=>!row?.manual&&/\b(?:the |our )?forecast (?:for|is|shows?|lists?|stands at|quantities)\b/i.test(row?.history.at(-1)?.quote||'');
function applyLineQuantities(c,artwork,byKey){
  for(const row of artwork){
    if(!row.permit||!row.decision)continue;
    const field=byKey[row.key],basis=field?.history.at(-1);
    const stable=field?.status==='clear'&&basis?.index<=row.decision.index;
    if(row.releaseLimit){
      const limit=row.releaseLimit;
      if(stable&&limit.quantity&&!limit.remaining&&balanceOnly(limit.quote)){
        const remaining=Number(field.value)-Number(limit.quantity.replaceAll(',',''));
        if(remaining>0){limit.remaining=remaining.toLocaleString('en-US');limit.forecastBalance=forecastQuantity(field);}
      }
      continue;
    }
    const names=[row.sku,...(row.aliases||[])].map(n=>n.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|');
    const quantityIn=q=>{
      const amounts=[...q.matchAll(new RegExp('\\b(\\d[\\d,]*)\\s+(?:'+names+')(?=\\W|$)','gi'))].map(m=>intValue(m[1])).filter(Boolean);
      return new Set(amounts).size===1?amounts[0]:null;
    };
    const decision=row.confirmedRelease||row.decision;
    let amount=quantityIn(decision.quote);
    if(!amount&&stable&&/\bfull quantit(?:y|ies) on (?:the |your )?(?:job card|work ticket)\b/i.test(decision.quote)){
      const prior=c.mails[decision.index-1];
      const card=prior&&sourceParts(prior.text).filter(p=>/\b(?:my|our|the) (?:job card|work ticket)\b/i.test(p.quote));
      if(card?.length===1&&quantityIn(card[0].quote)===field.value)amount=field.value;
    }
    if(amount)row.approvedQuantity=Number(amount).toLocaleString('en-US');
  }
}
// Resolve a complete buyer-authored quantity list only against explicitly paired SKU names.
function namedAmendments(c,index,grouped,facts){
  const mail=c.mails[index],edits=/^we (?:have )?(?:amended|revised|updated) (?:our|the) order to (.+?)[.!]?$/i;
  if(!mail.flags.some(f=>f.kind==='unparsed'&&edits.test(f.quote)))return mail.flags;
  const parts=instructionParts(mail),prior=c.mails.slice(0,index).flatMap(instructionParts);
  const existing=new Set([...grouped.keys(),...facts.map(f=>f.key),...c.decisions.map(d=>d.key)]);
  let resolved=null;
  return mail.flags.flatMap(flag=>{
    if(flag.kind!=='unparsed')return [flag];
    const proof=parts.find(p=>p.start===flag.start&&p.end===flag.end);
    if(proof&&resolved&&/^(?:you (?:may|can) |please )?proceed with the full print run on both lines at (?:those|the) (?:amended|revised) quantities[.!]?$/i.test(proof.quote)&&
       !facts.some(f=>f.start>=resolved.end&&f.start<flag.start&&groupFor(f.key)==='qty')&&
       !mail.flags.some(f=>f.start>=resolved.end&&f.start<flag.start&&['openChange','quantityDelta','variantRename','uncertain'].includes(f.kind)))return [];
    resolved=null;
    const list=proof&&edits.exec(proof.quote)?.[1];
    if(!list)return [flag];
    const identities=declaredIdentities([...prior,...parts.filter(p=>p.end<=proof.start)]);
    const quantities=[];
    for(const term of list.split(/\s+and\s+/i)){
      const pair=term.match(/^(\d{1,3}(?:,\d{3})+|\d+)\s+([a-z\d][a-z\d '-]{0,35})\s+(?:boxes|cartons)\b$/i);
      if(!pair||!intValue(pair[1]))return [flag];
      const owners=identities.filter(row=>[row.primary,...row.aliases].some(n=>keyForVariant(n)===keyForVariant(pair[2])));
      if(owners.length!==1)return [flag];
      const owner=owners[0],key=keyForVariant(owner.primary);
      if(!key||quantities.some(q=>q.key===key)||owner.aliases.some(n=>keyForVariant(n)!==key&&existing.has(keyForVariant(n))))return [flag];
      const fact={...proof,key,value:intValue(pair[1]),origin:'rule',confirmed:true};
      quantities.push({...fact,id:evidenceId(fact)});
    }
    if(quantities.length!==2)return [flag];
    if(identities.length===2)resolved=proof;
    return quantities;
  });
}
export function reviewCase(c) {
  const grouped=new Map(), extractedFlags=[];
  for(const [index,mail] of c.mails.entries()){
    const facts=[...mail.facts,...mail.proposals.filter(f=>mail.accepted.includes(f.id))];
    const scope=f=>({...f,mailId:mail.id,index,label:mail.label});
    const append=f=>{
      if(!grouped.has(f.key))grouped.set(f.key,[]);
      grouped.get(f.key).push({...scope(f),ref:mail.id+'#'+f.id});
    };
    const previousQuantity=key=>{
      const records=grouped.get(key)||[],last=records.at(-1);
      if(!last?.value||last.cancelled||last.withdrawn)return null;
      const same=records.filter(r=>r.index===last.index);
      return new Set(same.map(r=>r.value)).size===1?last:null;
    };
    const operator=(c.instructions||[]).filter(row=>row.mailId===mail.id).map(row=>validatedInstruction(row,mail,c)).filter(Boolean);
    const replaced=f=>operator.some(record=>record.kind===f.kind&&record.key===f.key&&record.start<f.end&&f.start<record.end);
    const events=[...facts,...namedAmendments(c,index,grouped,facts).filter(f=>!replaced(f)),...operator].sort((a,b)=>a.start-b.start||Number(a.origin==='operator')-Number(b.origin==='operator'));
    for(const event of events){
      if(!event.kind){
        if(event.withdrawn&&event.key.startsWith('v:')&&/^(?:i|we) (?:hereby |now )?(?:withdraw|revoke|rescind) (?:my|our|the) (?:bulk[- ]|production |print(?:ing)? )+(?:approval|permission|release) for\b/i.test(event.quote))continue;
        append(event);continue;
      }
      if(event.requiresKnown&&!previousQuantity(event.key)){
        extractedFlags.push(scope({...event,kind:'openChange',groups:['qty'],keys:[],unknownOperand:event.key}));continue;
      }
      extractedFlags.push(scope(event));
      const derived=(key,value,extra={})=>{
        const item={key,value,origin:'rule',quote:event.quote,start:event.start,end:event.end,...extra};
        append({...item,id:evidenceId(item)});
      };
      if(event.kind==='quantityDelta'){
        const before=previousQuantity(event.key),value=before&&Number(before.value)+event.delta;
        if(before&&Number.isSafeInteger(value)&&value>=0&&value<=100000000){
          derived(event.key,String(value),{calculation:before.value+' '+(event.delta<0?'−':'+')+' '+Math.abs(event.delta)+' = '+value});
        }else extractedFlags.push(scope({...event,kind:'openChange',keys:[event.key]}));
      }
      if(event.kind==='variantRename'){
        const before=previousQuantity(event.from),occupied=previousQuantity(event.to);
        if(before&&!occupied){
          derived(event.from,'0',{cancelled:true,renamedTo:event.to});
          derived(event.to,before.value,{renamedFrom:event.from,confirmed:true});
        }else extractedFlags.push(scope({...event,kind:'openChange',keys:[event.from,event.to]}));
      }
      if(event.kind==='confirmExisting'){
        for(const key of event.keys){
          const old=(grouped.get(key)||[]).at(-1);
          if(old?.value&&!old.withdrawn&&!old.cancelled&&(!event.match||old.value.toLowerCase().includes(event.match.toLowerCase()))){
            derived(key,old.value,{confirmed:true,previousLabel:old.label});
          }else extractedFlags.push(scope({...event,kind:'openChange',keys:[key]}));
        }
      }
    }
  }
  for(const fact of semanticOrderQuantities(c)){
    const history=grouped.get(fact.key)||[];
    if(!history.some(h=>h.index>fact.index))grouped.set(fact.key,[...history,fact]);
  }
  const hasScoped=grouped.has('sizeInner')||grouped.has('sizeOuter');
  const namedKeys=new Set([...grouped.keys(),...c.decisions.map(d=>d.key)]);
  const artwork=artworkRows(c,[...namedKeys].filter(k=>k.startsWith('v:')).map(key=>({key})));
  const flags=scopeArtworkInstructions(c,extractedFlags,artwork);
  const allKeys=new Set(['total','count',...[...grouped.keys()].filter(k=>k.startsWith('v:')),
    ...['size','sizeInner','sizeOuter','productSize','basis'].filter(k=>grouped.has(k)||(!hasScoped&&['size','basis'].includes(k))),
    ...['delivery','dispatch','date'].filter(k=>grouped.has(k)), 'material','finish',...grouped.keys(),...c.decisions.map(d=>d.key),
    ...flags.filter(f=>f.kind==='lineInstruction').map(f=>f.key),...flags.filter(f=>f.kind==='openChange').flatMap(f=>f.keys||[]),...c.mails.flatMap(m=>(m.invalidated||[]).map(f=>f.key)),...(flags.some(f=>f.kind==='dispatchInstruction')?['dispatch']:[])]);
  if(![...allKeys].some(k=>['date','delivery','dispatch'].includes(k)))allKeys.add('date');
  const rows=[],byKey={},currentStamp=stamp(c);
  for(const key of allKeys){
    const history=grouped.get(key)||[];
    const last=history.at(-1);
    const recent=last?.origin==='semantic'?[last]:history.filter(h=>h.index===last?.index);
    const old=[...history].reverse().find(h=>h.index<last?.index&&valueKey(key,h.value)!==valueKey(key,last?.value));
    const distinct=new Set(recent.map(h=>valueKey(key,h.value)));
    const sameDecisions=c.decisions.filter(d=>d.key===key);
    const manual=sameDecisions.filter(d=>decisionCurrent(c,d)).at(-1);
    const stale=!manual&&sameDecisions.length>0;
    let value=manual?.value??last?.value??'';
    const confirmed=recent.some(f=>f.confirmed&&!f.withdrawn&&f.value===last?.value);
    let status=manual?'manual':distinct.size>1?'conflict':(old||stale)&&!confirmed?'revision':last?'clear':'missing';
    if(!value)status=last?.withdrawn?'withdrawn':'missing';
    if(!manual&&last?.cancelled)status='cancelled';
    const row={key,title:fieldName(key),value,status,history,old,manual,stale,group:groupFor(key),optional:['material','finish','foil','lidFoil','print','sampleDate','artworkDate'].includes(key)};
    rows.push(row);byKey[key]=row;
  }
  const issues=[];
  function issue(id,title,detail,ask,topic,keys,kind='missing',extra={}){
    const a={id,title,detail,ask,topic,keys,kind,...extra};issues.push(a);return a;
  }
  const total=byKey.total, count=byKey.count, variants=rows.filter(r=>r.key.startsWith('v:')&&r.value);
  const sum=variants.reduce((n,r)=>n+Number(r.value),0);
  const breakdown=variants.map(r=>r.key.slice(2)+' '+Number(r.value).toLocaleString('en-US')).join(', ');
  const num=v=>Number(v).toLocaleString('en-US');
  const quantityKeys=['total','count',...variants.map(r=>r.key)];
  applyLineQuantities(c,artwork,byKey);
  const permissions=orderPermissions(flags,total,count,variants,artwork);
  reconcileSamples(c,artwork,variants,permissions);
  for(const row of artwork){
    if(row.permit&&row.decision&&!currentPrintQuote(row.decision,artwork))row.mixedRelease=true;
    if(row.current&&buyerScope(row.current.quote)==='bulk'&&!currentPrintQuote(row.current,artwork))row.mixedDesignation=true;
  }
  const {production,lineHolds,residualHold,dispatchHold}=permissions;
  for(const row of permissions.artworks.filter(row=>!row.canHandOff&&!production)){
    const file=artworkPath(row)||'the current artwork',mismatch=['different','renamed'].includes(row.fileStatus);
    issue('artwork-'+row.key,'图稿签认 · '+row.sku,artworkStatus(row)+' · '+file,
      mismatch?'Which copy of '+file+' should we use for '+row.sku+', and is that replacement itself approved for '+(row.releaseLimit?(row.releaseLimit.quantity?'the first '+row.releaseLimit.quantity+' cartons':'the specified batch'):'bulk printing')+'?':
      'Could you confirm the bulk-print release for '+file+' on the '+row.sku+' line?',
      'split',[row.key],['sample','hold'].includes(row.scope)?'stop':'review',{locked:true,artwork:true,acknowledgeOnly:['sample','hold'].includes(row.scope),flag:row.decision||row.current});
  }
  for(const [key,f] of lineHolds){
    if(permissions.artworks.some(r=>r.key===key))continue;
    const limit=f.samplesOnly?'该款目前仅有样品批准，大货仍待买家签发。':'保留该款订数，须等买家明确解除本款限制。';
    issue('hold-'+key,fieldName(key)+'暂停生产',limit,'Please confirm when '+key.slice(2)+' is released for bulk production.','split',[key],'stop',{flag:f,locked:true});
  }
  if(residualHold)issue('hold-remainder','仍有未逐款放行的工作','当前只按买家明确的款别确认放行，其他工作仍须核实。',
    'Which other artwork versions, if any, have been released for printing?','split',['total','count'],'stop',{flag:residualHold,locked:true});
  if(dispatchHold)issue('dispatch-hold','发运暂缓',dispatchHold.condition==='labels'?'发货须等买家提供或核准收货标签。':'发货需要单独解除限制，印刷权限见本单的生产指令。',
    dispatchHold.condition==='labels'?'When will the receiving labels be ready so dispatch can proceed?':'What confirmation or shipping documents should we wait for before dispatch?','timing',['dispatch'],'logistics',{flag:dispatchHold,locked:true});
  if(production){
    const title={cancel:'整单已取消，停止打样',hold:'买家要求暂停生产',verifyStop:'买家提及停产或撤单，须确认放行',reauthorize:'恢复生产前需重新确认数量'}[production.action];
    issue('production',title,'已有规格仅作历史记录，等待买家明确的后续指令。',
      production.action==='cancel'?'We have recorded your cancellation request and will check the current production status with the factory.':'We have noted the production restriction. Could you confirm the release conditions and approved quantities?','split',rows.map(r=>r.key),'stop',{flag:production,locked:true});
  }
  for(const f of flags.filter(f=>f.kind==='openChange')){
    if(!f.keys?.length&&f.groups.length===1&&f.groups[0]==='qty'&&!/\d/.test(f.quote)&&
      /\b(?:press|bulk|printing)\b/i.test(f.quote)&&artworkAccountsFor(artwork,f,f.index))continue;
    const keys=f.keys?.length?f.keys:rows.filter(r=>f.groups.includes(r.group)).map(r=>r.key);
    const id='open-'+f.mailId+'-'+f.start;
    const superseded=keys.length&&keys.every(k=>byKey[k]?.manual||byKey[k]?.history.some(h=>h.confirmed&&h.index>f.index));
    if(superseded||c.handled.some(h=>h.id===id&&h.stamp===currentStamp))continue;
    issue(id,'这条买家指令仍待核准','保留原要求及本次原句，待确认后再更新。','Could you confirm which specification is approved for the production order?',f.groups.includes('qty')?'split':f.groups[0]||'finish',keys,'review',{flag:f});
  }
  for(const f of flags.filter(f=>f.kind==='unparsed')){
    const id='unparsed-'+f.mailId+'-'+f.start, keys=/\b(?:total|entire (?:order|run)|now (?:need|require))\b/i.test(f.quote)?['total']:quantityKeys;
    if(keys.some(k=>byKey[k]?.history.some(h=>h.index>f.index))||c.handled.some(h=>h.id===id&&h.stamp===currentStamp))continue;
    issue(id,'新数量指令待人工核对','原句提到了数量修改，当前记录仍需与买家重新确认。','Could you confirm the revised production quantity in individual cartons?','split',keys,'review',{flag:f});
  }
  if(!total.value){
    const forecast=variants.length>0&&variants.every(forecastQuantity);
    const calculated=variants.length&&sum>0?(forecast?' 各款预测合计 '+num(sum)+' 只，实际订单数量待买家确认。':' 当前已识别的分款合计 '+num(sum)+' 只，请买家核实本次授权总量。'):'';
    const ask=forecast?'The forecast for the listed designs totals '+num(sum)+' cartons. What firm order quantity should we record?':calculated?'The quantities listed for the individual designs add up to '+num(sum)+' cartons. Could you confirm the authorised total for this order?':'What is the current authorised total number of cartons for this order?';
    issue('total',total.status==='withdrawn'?'订单总量已撤回':'订单总量尚未明确',(total.status==='withdrawn'?'买家撤回此前的总量，需取得新的确认。':'没有找到可确认的整单数量。')+calculated,ask,'split',['total']);
  }
  const expected=count.value?Number(count.value):0,activeVariants=variants.filter(r=>Number(r.value)>0);
  const hasAll=expected>0&&activeVariants.length===expected;
  const reliableSum=total.status!=='conflict'&&variants.every(r=>r.status!=='conflict');
  const booked=total.history.at(-1);
  const beforeChanges=booked?variants.map(r=>r.history.findLast(h=>h.index<=booked.index)):[];
  const amended=booked?variants.filter(r=>r.history.at(-1)?.index>booked.index&&r.value!==r.history.findLast(h=>h.index<=booked.index)?.value):[];
  const previouslyBalanced=booked&&!total.manual&&amended.length>0&&beforeChanges.every(f=>f?.value&&!f.withdrawn)&&beforeChanges.reduce((n,f)=>n+Number(f.value),0)===Number(booked.value);
  if(reliableSum&&total.value&&variants.length&&(sum>Number(total.value)||((hasAll||previouslyBalanced)&&sum!==Number(total.value)))){
    const diff=sum-Number(total.value);
    const target=previouslyBalanced?amended:variants;
    const detail=`分款合计 ${num(sum)} 只，订单总量 ${num(total.value)} 只，差额 ${diff>0?'+':''}${num(diff)} 只。`;
    const evidence=previouslyBalanced?{evidenceKeys:variants.map(r=>r.key)}:{};
    issue('sum','分款合计与总量冲突',detail+(previouslyBalanced?'改款前已全部分配，请买家确认修订后的整单总量。':''),
      `Our breakdown is ${breakdown} (${num(sum)} cartons), while the stated total is ${num(total.value)}. Which total and quantities per design should we use?`,'split',['total',...target.map(r=>r.key)],'conflict',evidence);
  }else if(reliableSum&&((expected>1&&activeVariants.length<expected)||(total.value&&variants.length>0&&sum<Number(total.value)))){
    const reason=expected?`已识别 ${activeVariants.length} / ${expected} 款的数量。`:'已知分款未覆盖订单总量。';
    const remains=total.value&&sum<Number(total.value)?' 尚有 '+num(Number(total.value)-sum)+' 只未分配。':' 剩余数量保留待分配。';
    issue('split','分款数量待补齐',reason+remains,'Could you confirm the quantity for each artwork version, including any remaining designs?','split',['count','total',...variants.map(r=>r.key)]);
  }
  if(expected&&activeVariants.length>expected)issue('design-count','图稿数与款名数量不一致',`原信给出 ${expected} 款，已出现 ${activeVariants.length} 个在产款名。`,'Please confirm the complete list of artwork versions and the number of designs.','split',['count',...variants.map(r=>r.key)],'conflict');
  if(!count.value&&!variants.length){
    const names=artwork.filter(row=>!row.cancelledLine).map(row=>row.sku).join(', ');
    issue('how-many','需要确认图稿款数',names?'已识别 '+names+'，需确认这些款是否涵盖整单。':'尚未取得款数或分款明细。',
      names?'We have '+names+' on file. Are there any additional artwork versions in this order?':'How many different artwork versions are in this order?','split',['count']);
  }
  const measure=byKey.sizeInner||byKey.sizeOuter||byKey.size;
  if(!measure?.value)issue('size','盒型尺寸待确认','需要成品长、宽、高与单位。','What are the finished carton length, width and height, and in which unit?','size',['size'],'missing',{evidenceKeys:byKey.productSize?['productSize']:[]});
  for(const r of rows.filter(r=>['size','sizeInner','sizeOuter'].includes(r.key)&&r.value&&!/\b(?:mm|cm|in|inches|inch)\b/i.test(r.value)))issue('unit-'+r.key,'尺寸缺少单位',r.value+' 的单位待买家确认。',`Which unit applies to the dimensions ${r.value}?`,'size',[r.key]);
  if(byKey.size?.value&&(!byKey.basis?.value||byKey.basis.value==='product'))issue('basis','尺寸测量基准待确认','原文尚未明确这组数字量的是盒内还是盒外。','Do the measurements refer to the inside of the carton, its outside, or the product itself?','size',['basis','size']);
  const specific=['delivery','dispatch'].map(k=>byKey[k]).filter(r=>r?.value);
  const unresolvedDate=byKey.date?.value&&!specific.some(r=>valueKey('date',r.value)===valueKey('date',byKey.date.value));
  if(byKey.date?.value&&!unresolvedDate){
    const clarified=specific.find(r=>valueKey('date',r.value)===valueKey('date',byKey.date.value));
    byKey.date.title='早期日期（已明确为'+(clarified.key==='delivery'?'到货':'出货')+'）';
  }
  if(unresolvedDate||!specific.length){
    issue('date',unresolvedDate?'交期节点待确认':'交货日期待确认',unresolvedDate?'已给日期 '+byKey.date.value+'，出厂和到货是两个不同节点。':'尚未取得明确的到货或出货日期。',unresolvedDate?`Does ${byKey.date.value} refer to dispatch from the factory or arrival at your address?`:'What dispatch or delivery date are you working towards?','timing',['date',...specific.map(r=>r.key)]);
  }
  for(const r of [...specific,...(byKey.date?.value?[byKey.date]:[])])if(/^\d{1,2}[/-]\d{1,2}/.test(r.value)&&!r.manual)issue('format-'+r.key,'数字日期格式待确认',r.value+' 需要明确月、日顺序。',`Could you spell out the month in “${r.value}” to confirm the date?`,'timing',[r.key]);
  for(const r of rows.filter(r=>r.group==='timing'&&r.value)){
    const parsed=calendarDate(r.value);
    if(parsed&&!parsed.valid)issue('invalid-'+r.key,'日期超出日历范围',r.title+'的原文写作 '+r.value+'，请确认实际日期。','Could you provide a valid calendar date for this milestone?','timing',[r.key],'conflict');
  }
  const shipped=calendarDate(byKey.dispatch?.value),delivered=calendarDate(byKey.delivery?.value);
  if(shipped?.valid&&delivered?.valid&&shipped.dated&&delivered.dated&&shipped.time>delivered.time){
    const deadline=/\b(?:by|no later than|latest|deadline)\b/i.test(byKey.dispatch.history.at(-1)?.quote||'');
    issue('sequence',deadline?'出货与到货时限需核对':'到货日早于出货日',deadline?'出货上限晚于到货要求，请确认能否提前出货并留出运输时间。':byKey.dispatch.value+' 出货，'+byKey.delivery.value+' 到货，时间顺序冲突。','Could you confirm the dispatch schedule that will meet your required arrival date?','timing',['dispatch','delivery'],deadline?'review':'conflict');
  }
  for(const r of rows.filter(r=>r.status==='withdrawn'&&r.key!=='total'))issue('withdraw-'+r.key,r.title+'已撤回','买家已撤回原指令，等待替代值。',`What replacement quantity should we use for ${r.key.slice(2)}?`,'split',[r.key],'review');
  for(const r of rows.filter(r=>r.status==='conflict'||r.status==='revision')){
    if(issues.some(i=>i.kind==='conflict'&&i.keys.includes(r.key))&&r.status!=='conflict')continue;
    let detail=r.stale?'新增来信后需要重新核对上次人工记录。':r.old?displayValue(r.key,r.old.value)+' → '+displayValue(r.key,r.value):'同一封邮件的原句需要人工选择。';
    if(r.status==='conflict'){
      const lastIndex=r.history.at(-1)?.index,values=[...new Set(r.history.filter(f=>f.index===lastIndex).map(f=>displayValue(r.key,f.value)))];
      detail='同时出现 '+values.join(' 与 ')+'，需要选择有效指令。';
    }
    issue('rev-'+r.key,r.status==='conflict'?r.title+'有多个取值':r.title+'修订待复核',detail,
      `Please confirm the current ${r.key.startsWith('v:')?'quantity for '+r.key.slice(2):fieldInfo[r.key]?.[1]?.toLowerCase()||'specification'}.`,r.group==='qty'?'split':r.group,[r.key],r.status==='conflict'?'conflict':'revision');
  }
  for(const f of flags.filter(x=>x.kind==='uncertain'&&(/\d/.test(x.quote)||/\b(?:do not|don['’]t|on hold)\b/i.test(x.quote)))){
    if(/^this (?:approval|release|permission) (?:does not|doesn't) (?:cover|apply to) (?:the |our )?(?:earlier|old|previous|retired|obsolete)\b/i.test(f.quote)){
      const owner=instructionOwner(c.mails[f.index],artwork,f);
      if(owner?.permit&&owner.decision?.index===f.index)continue;
    }
    const mentioned=variants.filter(r=>f.quote.toLowerCase().includes(r.key.slice(2)));
    const approximation=/\b(?:about|roughly|approximately|forecast|estimated|tentative)\b/i.test(f.quote);
    if(approximation&&f.groups.includes('qty')&&!mentioned.length&&total.history.some(h=>h.index>f.index&&h.value&&!h.withdrawn))continue;
    if(mentioned.length&&mentioned.every(r=>r.history.at(-1)?.index>f.index))continue;
    const flagId='clause-'+f.mailId+'-'+f.start;
    if(c.handled.some(h=>h.id===flagId&&h.stamp===currentStamp))continue;
    const relevant=mentioned.map(r=>r.key);
    if(!relevant.length&&f.groups.includes('qty')&&/\b(?:do not|don['’]t|not yet|on hold)\b/i.test(f.quote))relevant.push(...quantityKeys);
    if(relevant.length&&relevant.every(k=>byKey[k]?.history.some(h=>h.confirmed&&h.index>f.index)))continue;
    issue(flagId,'条件或疑问需要人工解读','该句可能包含备选、否定或范围，数值尚待复核。','Could you clarify the outstanding condition before we finalise the specification?','finish',relevant,'review',{flag:f});
  }
  for(const [index,m] of c.mails.entries()){
    for(const previous of m.invalidated||[]){
      const id='prior-'+m.id+'-'+previous.id;
      if(c.handled.some(h=>h.id===id&&h.note?.trim())||byKey[previous.key]?.manual||byKey[previous.key]?.history.some(f=>f.confirmed&&f.index>index))continue;
      issue(id,'旧版采纳值需要重新核证','此前采用的 '+fieldName(previous.key)+' 无法通过当前的语义核对。已保留历史值和原句。','Could you reconfirm the specification in this earlier instruction?',groupFor(previous.key)==='qty'?'split':groupFor(previous.key),[previous.key],'review',{flag:{...previous,index,mailId:m.id,label:m.label,origin:'model-check'}});
    }
    const interpreted=flags.filter(f=>f.mailId===m.id);
    if(artwork.some(row=>row.decision?.mailId===m.id))interpreted.push({kind:'artworkReading'});
    let gap=unreadCoverage(m,index,interpreted);
    while(gap&&(artworkAccountsFor(artwork,gap,index,m)||
      gap.release&&production?.index>index&&buyerScope(gap.quote)==='bulk')){
      if(!gap.release){gap=null;break;}
      interpreted.push({...gap,kind:'lineInstruction'});
      gap=unreadCoverage(m,index,interpreted);
    }
    const handlesGap=check=>check.impact!=='note'&&gap&&check.start<gap.end&&check.end>gap.start;
    const laterRelease=flags.some(f=>f.kind==='production'&&f.action==='resume'&&f.index>index);
    if(gap&&!(m.checks||[]).some(handlesGap)&&!(gap.release&&laterRelease)){
      const id='unread-'+m.id+'-'+gap.start;
      if(!c.handled.some(h=>h.id===id&&h.note?.trim())){
        const grant=gap.release&&buyerScope(gap.quote)==='bulk';
        const title=grant?'印刷许可的适用范围待核':gap.release?'签核前提需要跟单员确认':'补充信有未核阅的新说明';
        issue(id,title,grant?'买家给出了印刷指示，尚需将其对应到具体图稿及作业范围。':gap.release?'原信给出了签字或放行前提，现有字段不足以判断能否排产。':'这封补充邮件尚未形成可核对的字段，请先核阅原句并记录处理结果。',
          grant?'Which artwork files and quantities does this print instruction cover?':gap.release?'Whose sign-off is still required before the factory can proceed?':'Could you confirm whether this update changes the instructions for the factory?',
          gap.release?'timing':'finish',gap.release?rows.map(r=>r.key):[],'review',{flag:{...gap,index,mailId:m.id,label:m.label},releaseReview:gap.release});
      }
    }
    for(const check of m.checks||[]){
      if(check.impact==='note')continue;
      if(['order','variant'].includes(check.scope)&&artworkAccountsFor(artwork.filter(row=>check.scope==='order'||row.key===check.key),check,index,m))continue;
      const id='ai-check-'+m.id+'-'+check.id;
      if(c.handled.some(h=>h.id===id&&h.note?.trim()))continue;
      const same=f=>f&&f.mailId===m.id&&f.start<check.end&&f.end>check.start;
      if(issues.some(i=>same(i.flag))||flags.some(f=>same(f)&&['production','lineInstruction','lineGroupInstruction','dispatchInstruction'].includes(f.kind))||
        m.facts.some(f=>(f.withdrawn||f.cancelled)&&f.start<check.end&&f.end>check.start))continue;
      const scope=gap?.release&&handlesGap(check)&&check.scope!=='variant'?'order':check.scope;
      const math=scope==='quantity'&&!/\d/.test(check.quote)&&/\b(?:reconcile|discrepancy|do not match|don't match|add up|those numbers)\b/i.test(check.quote)?issues.find(i=>i.id==='sum'||i.id==='split'):null;
      if(math){
        (math.modelProofs||=[]).push({...check,index,mailId:m.id,label:m.label,origin:'model-check'});
        continue;
      }
      const group=scope==='quantity'?'qty':scope;
      let keys=scope==='variant'?[check.key]:rows.filter(r=>scope==='order'||r.group===group).map(r=>r.key);
      if(scope==='size'&&!/\b(?:product|bottle|item itself|contents)\b/i.test(check.quote))keys=keys.filter(k=>k!=='productSize');
      if(scope==='quantity'&&!variants.some(r=>check.quote.toLowerCase().includes(r.key.slice(2)))&&/\b(?:total|replacement number|figure|order quantity)\b/i.test(check.quote))keys=['total'];
      if(scope==='order'&&laterRelease)continue;
      if(check.scope==='variant'&&flags.some(f=>f.kind==='lineInstruction'&&f.key===check.key&&f.action==='resume'&&f.index>index))continue;
      if(!['order','variant'].includes(check.scope)&&keys.length&&keys.every(k=>byKey[k]?.history.some(h=>h.confirmed&&h.index>index)))continue;
      const target=scope==='order'?'生产授权':scope==='variant'?fieldName(check.key):({quantity:'数量',size:'尺寸',timing:'交期',finish:'材料或工艺'})[scope];
      issue(id,'AI 提醒核阅'+target,'模型在买家原句中发现可能影响'+target+'的条件，需跟单员对照原文处理。',
        'Could you clarify how this instruction affects the '+({order:'permission to start production',variant:'permission to print this artwork',quantity:'current quantity',size:'dimensions',timing:'schedule',finish:'material or finish'})[scope]+'?',
        ['order','variant','quantity'].includes(scope)?'split':scope,keys,'review',{flag:{...check,index,mailId:m.id,label:m.label,origin:'model-check'},releaseReview:scope==='order'});
    }
  }
  const semanticLines=semanticLinesFor(c,{byKey,...permissions});
  if(semanticLines.length){
    for(let i=issues.length-1;i>=0;i--)if(semanticIssueCovered(semanticLines,issues[i]))issues.splice(i,1);
    for(const line of semanticLines){
      for(const [n,r] of line.review.entries()){
        const flag=line.sources[r.field]||line.owners[r.field];
        issue('semantic-'+line.key+'-'+n,line.sku+' · '+semanticLabel(r.field)+'待核',r.reason,
          'Could you confirm the '+semanticLabel(r.field,'en')+' for '+line.sku+'?','split',[line.key],'review',
          {semantic:true,locked:true,acknowledgeOnly:true,flag});
      }
    }
  }
  const rank={stop:-1,logistics:-1,conflict:0,revision:1,review:2,missing:3};
  const priority=i=>i.id==='production'?-3:i.kind==='stop'?-2:i.releaseReview?-1:rank[i.kind];
  issues.sort((a,b)=>priority(a)-priority(b));
  const affected=new Set(issues.flatMap(i=>i.keys));
  for(const i of issues.filter(i=>i.flag&&['stop','logistics'].includes(i.kind))){
    const mail=c.mails[i.flag.index],q=i.flag;
    const parts=mail?sourceParts(mail.text):[];
    const pos=parts.findIndex(p=>p.start<=q.start&&p.end>=q.end);
    if(pos>=0)i.support=parts.slice(Math.max(0,pos-1),pos+2).filter(part=>part.start!==q.start&&clauseRole(part.quote)!=='history'&&
      /\b(?:drawdown|colou?r (?:chip|swatch)|trial carton|fit sample|production ticket|this ticket|that ticket|still in draft|press booking|signed proof)\b/i.test(part.quote)).map(part=>part.quote);
  }
  const pricing=flags.filter(f=>f.kind==='quoteRequest'&&!total.history.some(h=>h.index>f.index&&h.confirmed));
  const commercialApproval=flags.findLast(f=>f.kind==='commercialApproval');
  return {rows,byKey,measure,variants,sum,reliableSum,total:total.value,issues,affected,flags,pricing,commercialApproval,fit:fitContext(c.mails),...permissions,reviewWorkflow:reviewActive(c),semanticLines,conflicts:issues.filter(i=>i.kind==='conflict').length};
}
export function composeReply(c,a,selected) {
  if(reviewActive(c))return reviewedText(c,'en',a);
  const semantic=a.semanticLines||[];
  a=otherLineWork(a);
  const questions=a.issues.filter(i=>selected.has(i.id)&&!i.acknowledgeOnly);
  const lines=['Draft for internal review before sending.','Hello,','','Thank you for the carton specifications.'];
  for(const line of semantic)lines.push(semanticLineText(line,'en'));
  if(sameRead(c.mails,c.artworkRead))for(const item of c.artworkRead.pending||[])if(!semanticCovers(a,keyForVariant(item.sku)))lines.push((item.folderEvidence?'Could you confirm the folder, signed file and permitted work for ':'Could you confirm the signed file and permitted work for ')+item.sku+'? We found '+item.active+' but have not confirmed that it applies to this line.');
  for(const row of a.artworks||[]){
    if(row.permit&&row.releaseLimit){
      const limit=row.releaseLimit;
      const batch=limit.quantity?(limit.specifiedChannel?'the specified ':'the first ')+limit.quantity+' cartons':'the specified batch';
      lines.push('For '+row.sku+', your print approval covers only '+batch+' using '+artworkPath(row)+'. The remaining '+(limit.remaining?limit.remaining+' cartons'+(limit.forecastBalance?' in your forecast':''):'quantity')+' must wait for your separate release.');
      if(limit.specifiedChannel&&!row.mixedRelease)lines.push('Your instruction: “'+limit.quote+'”');
      if(!row.canHandOff)lines.push('The factory copy for '+row.sku+' remains on hold until its identity and the applicable approval are confirmed.');
    }else if(row.canHandOff){
      lines.push('We have recorded your bulk-print approval for '+row.sku+' using '+artworkPath(row)+(fullOrderQuantity(row)?' for '+fullOrderQuantity(row)+' cartons on this line':'')+'.');
      if(row.decision?.quote&&!row.mixedRelease)lines.push('Your approved run: “'+row.decision.quote+'”');
    }
    else if(row.cancelledLine)lines.push('We have recorded the cancellation of the '+row.sku+' carton line.'+(row.decision?' Your instruction: “'+row.decision.quote+'”':''));
    else if(row.fileStatus==='different'||row.fileStatus==='renamed')lines.push('The factory copy for '+row.sku+' is on hold for bulk printing until its identity and the applicable approval are confirmed.');
    if(row.check?.preview&&['different','renamed'].includes(row.fileStatus))lines.push(previewText(row.check.preview,'en'));
    else if(row.scope==='sample'){
      const sample=row.sampleWork||digitalProofOnly(row)?row.decision:a.samplePermissions.get(row.key)||row.decision;
      const digitalAction=' we will send a digital PDF proof only'+(row.sampleEmail?' by email':'')+'. No physical samples are authorized.';
      lines.push('For '+row.sku+(digitalProofOnly(row)?digitalAction:' we have recorded sample work only.')+(row.active?' The sample file is '+artworkPath(row)+'.':'')+' Bulk printing has not been released.'+(sample?' Your instruction: “'+sample.quote+'”':''));
      if(row.sampleWork)lines.push(sampleSummary(row.sampleWork,'en'));
      const hold=samplePrintHold(row,a);
      if(hold&&!sample?.quote.includes(hold.quote))lines.push('For the '+row.sku+' production run we will follow your instruction: “'+hold.quote+'”');
    }
    else if(row.scope==='price')lines.push('The price for '+row.sku+' is acknowledged. Its print release still requires confirmation.');
    else if(row.scope==='hold'&&!a.production)lines.push((allWorkHeld(row)?'All work, including samples, proofs and bulk printing, for ':'Bulk printing for ')+row.sku+' remains on hold.'+(row.folder?' The file is '+artworkPath(row)+'.':'')+(row.decision?' Your instruction: “'+row.decision.quote+'”':''));
  }
  if(a.artworks?.some(r=>r.permit&&r.fileStatus==='unchecked'))lines.push('We will compare the factory PDF with the approved reference before scheduling printing.');
  if(!a.production&&a.wholeRelease)lines.push('We have recorded your written release for the print run.'+(a.lineHolds.size?' The individual holds below still apply.':priorPrintHold(a)?' It supersedes the earlier whole-order print hold.':''));
  if(a.production?.action==='hold'&&a.total&&['clear','manual'].includes(a.byKey.total.status))lines.push('Our order record remains at '+Number(a.total).toLocaleString('en-US')+' cartons while bulk printing is on hold.');
  const otherReleases=[...(a.lineReleases?.keys()||[])].filter(k=>!a.artworks?.some(r=>r.key===k));
  if(!a.production&&otherReleases.length)lines.push('We have recorded the print release for '+otherReleases.map(k=>k.slice(2)).join(', ')+'.');
  const unfiled=unfiledSampleLines(a);
  for(const line of unfiled){
    const name=line.key==='*'?'this order':line.sku;
    lines.push('For '+name+': '+sampleBulkStatus(line,'en')+(line.work?' '+sampleSummary(line.work,'en'):''));
  }
  for(const ref of a.unassignedSampleEvidence||[])lines.push('Before we act, which product does this sample instruction apply to? “'+ref.quote+'”');
  for(const f of a.sampleReviews?.values()||[]){
    const file=f.file?' The referenced file is '+f.file+'.':'';
    lines.push('For '+(f.key==='*'?'this order':f.sku)+': '+sampleRestriction(f.kind,'en')+file);
  }
  if(a.dispatchHold)lines.push('Dispatch remains subject to your separate shipping instruction.');
  if(a.dispatchRelease)lines.push('We have recorded the shipping permission and its terms: “'+a.dispatchRelease.quote+'”');
  if(a.commercialApproval)lines.push('We have noted your approval of the quotation: “'+a.commercialApproval.quote+'”');
  for(const f of currentOperatorInstructions(a))lines.push('Our team has read your instruction as follows: '+operatorMeaning(f,'en')+'. Original wording: “'+f.quote+'”');
  for(const f of a.samplePermissions?.values()||[]){
    if(f.work&&unfiled.some(line=>line.key===f.key))continue;
    if(a.artworks?.some(r=>r.key===f.key&&r.scope==='sample'))continue;
    if(f.work){lines.push('For '+(f.key==='*'?'this order':f.sku)+': '+sampleSummary(f.work,'en')+' Your instruction: “'+f.quote+'”');continue;}
    const bulkAllowed=!a.production&&(f.key?a.lineReleases?.has(f.key)||a.wholeRelease&&!a.lineHolds?.has(f.key):a.wholeRelease);
    lines.push('We have recorded the permitted sample work: “'+f.quote+'”'+(bulkAllowed?'':' Bulk printing requires its own release.'));
  }
  for(const f of a.reservations?.values()||[])lines.push('We have noted the scheduling request separately from the print release: “'+f.quote+'”');
  for(const f of a.reservationWithdrawals?.values()||[])lines.push('We have noted the withdrawal of the reserved slot: “'+f.quote+'”');
  for(const f of a.pricing||[])lines.push('We have recorded this as a pricing option: “'+f.quote+'”'+(a.total?' The current order quantity remains '+Number(a.total).toLocaleString('en-US')+' cartons.':''));
  if(questions.length){lines.push('Before we prepare the handover, could you confirm the following?','');
    questions.forEach((i,n)=>lines.push((n+1)+'. '+(selectedQuestion(c,a,i)?.question||i.ask)+(i.flag?' Original wording: “'+i.flag.quote+'”':'')+(i.support?.length?' Related context: “'+i.support.join(' ')+'”':'')));
  }else if(a.issues.some(i=>!i.acknowledgeOnly))lines.push('I am reviewing the remaining details and will follow up.');
  else lines.push('We have recorded the specifications for our team to review.');
  lines.push('','Best regards');return lines.join('\n');
}
export function currentOperatorInstructions(a){
  const live=[a.production,a.wholeRelease,a.residualHold,a.dispatchHold,a.dispatchRelease,
    ...a.lineHolds.values(),...a.lineReleases.values(),...a.samplePermissions.values(),...a.reservations.values(),...a.reservationWithdrawals.values()];
  return [...new Map(live.filter(f=>f?.origin==='operator').map(f=>[f.instructionId,f])).values()];
}
function priorPrintHold(a){
  return a.wholeRelease&&a.flags.some(f=>f.kind==='production'&&f.action==='hold'&&(f.index<a.wholeRelease.index||f.index===a.wholeRelease.index&&f.end<=a.wholeRelease.start));
}
function operatorMeaning(f,language){
  const scope=f.key?fieldName(f.key):'整单';
  const target=f.key?f.key.slice(2):'this order';
  if(f.kind==='samplePermission')return language==='en'?'sample work is permitted for '+target:scope+'可按引文安排样品工作';
  if(f.kind==='slotReservation')return language==='en'?(f.action==='withdraw'?'withdraw the reserved slot for ':'keep the reserved slot for ')+target:scope+(f.action==='withdraw'?'撤销预留机位':'保留机位');
  if(f.kind==='dispatchInstruction')return language==='en'?(f.action==='hold'?'hold dispatch':'dispatch is permitted on the stated terms'):(f.action==='hold'?'发运暂缓':'按引文条件发运');
  return language==='en'?(f.action==='hold'?'hold printing for ':'printing is permitted for ')+target:scope+(f.action==='hold'?'暂缓印刷':'获准印刷');
}
export function handoverFieldState(a,r){
  if(a.production)return '历史规格，停止执行';
  if(a.lineHolds?.get(r.key)?.cancelledLine)return '买家取消';
  if(a.lineHolds?.has(r.key)&&a.artworks?.some(row=>row.key===r.key))return '该款暂停';
  if(r.history.at(-1)?.renamedTo)return '款名已更正';
  if(r.status==='withdrawn')return '原授权已撤回';
  if(r.status==='cancelled')return '买家取消';
  if(r.optional&&r.status==='missing'&&!a.affected.has(r.key))return '未提供';
  if(a.affected.has(r.key)||['missing','conflict','revision'].includes(r.status))return '待核';
  if(r.manual)return '人工确认';
  return r.history.at(-1)?.origin==='model'?'人工采纳 AI 原句':'原文明确';
}
export function handoverStatus(a){
  if(a.reviewWorkflow)return "按人工签核交接";
  if(a.production)return a.issues.find(i=>i.id==='production').title;
  const holds=[...(a.lineHolds?.values()||[])];
  const restriction=(a.artworks?.some(r=>r.permit&&r.releaseLimit)?' · 首批限量放行':'')+
    (holds.some(f=>f.cancelledLine)?' · 分款取消':'')+(holds.some(f=>!f.cancelledLine)?' · 分款暂停':'')+(a.dispatchHold?' · 发运暂缓':'');
  return a.issues.length?'待复核'+restriction+'（'+a.issues.length+' 项）':'当前核对项已闭合'+restriction;
}
export function batchScope(limit){
  return (limit.quantity?(limit.specifiedChannel?'仅指定渠道的 ':'仅首批 ')+limit.quantity+' 只获准':'仅准买家指定批次')+'，'+(limit.remaining?(limit.forecastBalance?'按预测余 ':'其余 ')+limit.remaining+' 只':'余量')+'暂缓';
}
export function nextFactoryAction(a){
  if(a.reviewWorkflow)return "请以人工签核交接卡核对本款动作、数量和实际文件。";
  if(a.semanticLines?.length){
    const instructions=a.semanticLines.map(line=>{
      const p=semanticLineParts(line);
      return line.sku+' · '+[p.bulk,p.factory,p.sample,p.pending].filter(Boolean).join('');
    });
    const remaining=otherLineWork(a);
    if(remaining.artworks.length||remaining.production||remaining.lineHolds.size||remaining.dispatchHold)instructions.push(nextFactoryAction({...remaining,semanticLines:[]}));
    return instructions.join(' ');
  }
  const stop=a.issues.find(i=>i.id==='production');
  if(stop){
    const allowed=stop.flag?.samplesOnly||a.samplePermissions?.size?'仅按买家明确允许的范围准备样品。大货须等书面放行。':'先与工厂核对当前排程，取得买家明确放行前暂缓执行原单。';
    return stop.title+'。'+allowed+' 依据「'+stop.flag.label+'」：'+stop.flag.quote;
  }
  if(a.artworks?.length){
    const actions=a.artworks.map(r=>r.sku+' · '+(r.permit&&r.releaseLimit?batchScope(r.releaseLimit):artworkStatus(r))+(fullOrderQuantity(r)?' '+fullOrderQuantity(r)+' 只':'')+(r.active?'（'+artworkPath(r)+'）':'')+(r.permit&&r.fileStatus==='unchecked'?'，车间 PDF 比对后再安排印刷':['different','renamed'].includes(r.fileStatus)?'，暂缓使用这份车间件印大货':''));
    if(a.residualHold)actions.push('未逐款放行的其余工作暂缓');
    if(a.dispatchHold)actions.push('发运仍须另行确认');
    if(a.issues.some(i=>!i.artwork&&!i.locked))actions.push('排产前核实下列待确认事项');
    return actions.join('。')+'。';
  }
  if(a.lineHolds?.size){
    const allowed=a.lineReleases?.size?' 买家另行放行 · '+[...a.lineReleases.keys()].map(fieldName).join('、')+'。':'';
    const shipping=a.dispatchHold?' 发运还须等买家另行指示。':'';
    return '单款暂停 · '+[...a.lineHolds.keys()].map(fieldName).join('、')+'。保留账面订数，收到该款放行指令前暂缓排产。'+allowed+shipping;
  }
  if(a.dispatchHold)return (a.wholeRelease?'买家已明确允许印刷。':'印刷权限按生产指令核对。')+'发运暂缓，等买家解除发货限制。依据「'+a.dispatchHold.label+'」：'+a.dispatchHold.quote;
  const top=a.issues[0];
  if(top)return (a.wholeRelease?'买家已明确允许印刷。':'')+'请跟单员优先核实「'+top.title+'」。涉及的字段仍待确认，请打样同事先按本单列明的待办复核。';
  if(a.wholeRelease)return '已收到买家的印刷放行，请工厂核对当前规格与排程。依据「'+a.wholeRelease.label+'」：'+a.wholeRelease.quote;
  return '当前规格可交打样同事核对。开始量产仍需核对实际签样记录与工厂排程。';
}
export function safeModelCheck(text,raw){
  if(!raw||typeof raw.quote!=='string'||!['order','variant','quantity','size','timing','finish'].includes(raw.scope)||explicitSupplier({text}))return null;
  const quote=raw.quote.trim();
  if(quote.length<8||quote.length>420)return null;
  const span=checkSpan(text,quote);if(!span)return null;
  const start=span.start;
  const variant=raw.scope==='variant'?String(raw.variant||'').trim():'',key=variant?keyForVariant(variant):'';
  if(raw.scope==='variant'&&(!key||!quote.toLowerCase().includes(variant.toLowerCase())))return null;
  return {id:raw.scope+'|'+key+'|'+start+'|'+(start+quote.length),scope:raw.scope,variant,key,quote,start,end:start+quote.length,impact:checkImpact(quote)};
}
export function composeHandover(c,a) {
  if(reviewActive(c))return reviewedText(c,'zh',a);
  const out=['彩盒打样交接单','待审核工作草稿 · 开印或寄样前请核实买家原信。',c.name,'','交接状态 · '+handoverStatus(a),'工厂接手动作 · '+nextFactoryAction(a),''];
  for(const line of a.semanticLines||[]){
    out.push(semanticLineText(line));
    if(line.manualQtyNote||line.manualNote)out.push('人工核阅依据 · '+[line.manualQtyNote,line.manualNote].filter(Boolean).join('。'));
    for(const {ref,fields} of semanticProofs(line))out.push('依据 · '+fields.map(k=>semanticLabel(k)).join('、')+' · '+ref.label+' · '+ref.quote);
    const files=semanticFileDetails(line);if(files)out.push(files);
  }
  a=otherLineWork(a);
  if(sameRead(c.mails,c.artworkRead))for(const item of c.artworkRead.pending||[])if(!semanticCovers(a,keyForVariant(item.sku)))out.push('待人工核对 · '+item.sku+' · 候选文件 '+item.active+'，款与文件的对应关系未核实，暂不据此排印。'+(item.folderEvidence?'请按文件夹分别核实。买家原话 · '+item.folderEvidence.quote:''));
  if(a.artworks?.length)out.push('分款图稿与买家签认',...a.artworks.map(artworkText),'');
  const unfiled=unfiledSampleLines(a);
  if(unfiled.length)out.push('分款样品交接');
  for(const line of unfiled){
    out.push(line.sku+' · '+sampleBulkStatus(line)+(line.work?'。'+sampleSummary(line.work):''));
    const source=line.evidence||line.work?.evidence;
    if(source)out.push('样品依据 · '+source.label+' · '+source.quote);
    if(line.bulkEvidence)out.push('大货依据 · '+line.bulkEvidence.label+' · '+line.bulkEvidence.quote);
  }
  for(const f of a.sampleReviews?.values()||[])out.push(f.sku+' · '+sampleRestriction(f.kind)+(f.file?'。原信提及 '+f.file:'')+'。买家原句 · '+f.evidence.quote);
  for(const ref of a.unassignedSampleEvidence||[])out.push('样品指令待核款号 · 确认对应产品后再执行。'+ref.label+' · '+ref.quote);
  for(const row of a.artworks.filter(row=>row.scope==='sample')){
    const hold=samplePrintHold(row,a);
    if(hold&&!row.decision?.quote.includes(hold.quote))out.push(row.sku+' 大货限制 · '+hold.label+' · '+hold.quote);
  }
  if(a.production?.action==='hold'&&a.total&&['clear','manual'].includes(a.byKey.total.status))out.push('账面订数 · '+Number(a.total).toLocaleString('en-US')+' 只。保留买家订数，印刷仍待放行。');
  if(!a.production&&!a.lineHolds.size&&priorPrintHold(a))out.push('先前的整单印刷暂停已由「'+a.wholeRelease.label+'」解除。');
  for(const f of currentOperatorInstructions(a))out.push('跟单员核阅买家指令 · '+operatorMeaning(f,'zh')+' · '+f.label+' · '+f.quote+' / 人工依据 · '+f.note);
  for(const f of a.samplePermissions?.values()||[]){
    if(f.work&&unfiled.some(line=>line.key===f.key))continue;
    const row=a.artworks.find(r=>r.key===f.key&&r.scope==='sample');
    if(f.work){
      if(!row)out.push(f.sku+' · '+sampleSummary(f.work)+'。买家原句 · '+f.quote);
      continue;
    }
    out.push((row&&digitalProofOnly(row)?'仅可发送电子校样':'可做的样品工作')+' · '+f.label+'：'+f.quote);
  }
  for(const f of a.reservations?.values()||[])out.push('机位或产能说明（须与放行分别核对） · '+f.label+'：'+f.quote);
  for(const f of a.reservationWithdrawals?.values()||[])out.push('机位预留已撤销 · '+f.label+' · '+f.quote);
  if(a.commercialApproval)out.push('买家已批准报价 · '+a.commercialApproval.label+' · '+a.commercialApproval.quote);
  if(a.dispatchRelease)out.push((a.dispatchRelease.condition==='completion'?'准予完工后发运':'买家发运许可')+' · '+a.dispatchRelease.label+' · '+a.dispatchRelease.quote);
  for(const f of a.pricing||[])out.push('询价备选（单独核价） · '+f.label+'：'+f.quote+(a.total?' / 现有订单总量 '+Number(a.total).toLocaleString('en-US')+' 只。':''));
  for(const r of a.rows){
    if(semanticCovers(a,r.key))continue;
    const state=handoverFieldState(a,r);
    let where=r.manual?'人工记录 · '+r.manual.note:r.history.length?r.history.at(-1).label:'尚缺原文';
    if(forecastQuantity(r))where+=' · 预测数量';
    if(a.lineHolds?.has(r.key))where+=a.lineHolds.get(r.key).cancelledLine?' · 买家已取消该款':' · 该款暂停，等待买家放行';
    if(!a.production&&a.lineReleases?.has(r.key)){
      const artwork=a.artworks?.find(x=>x.key===r.key);
      where+=artwork?' · '+(artwork.releaseLimit?batchScope(artwork.releaseLimit):'买家文件许可已记录')+'，'+(artwork.fileStatus==='same'?'车间件与参照件字节一致':'车间件待比对'):' · 买家已单独放行印刷';
    }
    if(r.history.at(-1)?.calculation)where+=' · '+r.history.at(-1).calculation;
    out.push('['+state+'] '+r.title+' · '+displayValue(r.key,r.value)+'  /  '+where);
  }
  if(a.issues.length){out.push('','待确认事项');for(const [n,i] of a.issues.entries()){
    out.push((n+1)+'. '+i.title+' — '+i.detail+(i.flag?' / '+i.flag.label+'：'+i.flag.quote:'')+(i.support?.length?' / 关联原句 · '+i.support.join(' '):''));
    for(const f of i.modelProofs||[])out.push('  AI 定位的补充依据 · '+f.label+' · '+f.quote);
  }}
  const releases=[...(!a.production&&a.wholeRelease?[a.wholeRelease]:[]),...(!a.production?[...a.lineReleases.values()]:[]),...(a.dispatchRelease?[a.dispatchRelease]:[])];
  if(releases.length){
    const printable=new Set();
    for(const f of releases){
      const quote=f.kind==='dispatchInstruction'?f.quote:currentPrintQuote(f,a.artworks);
      if(quote)printable.add('• '+f.label+' · '+quote);
      else{
        const row=a.artworks.find(r=>r.key===f.key&&r.canHandOff);
        if(row)printable.add('• '+f.label+' · '+row.sku+' · '+artworkPath(row)+' · '+artworkStatus(row)+(fullOrderQuantity(row)?' '+fullOrderQuantity(row)+' 只':''));
      }
    }
    if(printable.size)out.push('','买家已给出的放行指令',...printable);
  }
  out.push('','原句与改版记录（含未采纳和转述内容，核对状态见上方）');
  for(const mail of c.mails){
    out.push('','【'+mail.label+'】');
    out.push(mail.text);
  }
  for(const d of c.decisions)out.push('人工记录 · '+fieldName(d.key)+' = '+displayValue(d.key,d.value)+' · '+d.note+(!decisionCurrent(c,d)?'（早于本次复核）':''));
  for(const h of c.handled)out.push('条件句人工核阅 · '+h.note+(h.stamp!==stamp(c)?'（早于本次复核）':''));
  if(c.references?.length){
    out.push('','跟单员选用的工艺参考（订单规格以买家确认为据）');
    for(const ref of c.references){
      out.push('• '+ref.title+' / '+ref.author+(ref.captured?' / 知乎查询留档 '+ref.captured:''),ref.url,'用于核对 · '+(ref.issue?ref.issue+' / ':'')+ref.note);
      if(ref.basis)out.push('参考依据 · '+ref.basis);
      if(ref.question){
        const issue=a.issues.find(i=>i.id===ref.issueId);
        if(issue&&selectedQuestion(c,a,issue)===ref)out.push('待向买家核实 · '+ref.question);
        else out.push('历史追问（本版未采用） · '+ref.question);
      }
    }
  }
  return out.join('\n');
}
export function safeProposal(text,candidate) {
  if(!candidate||typeof candidate!=='object'||explicitSupplier({text}))return null;
  let {key,value,quote}=candidate;
  if(typeof key!=='string'||typeof quote!=='string')return null;
  const quantity=key==='total'||key.startsWith('v:')||key==='count';
  if(quantity&&Number.isSafeInteger(value))value=String(value);
  if(typeof value!=='string')return null;
  if(quantity&&key!=='count'){
    const withUnit=value.trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)\s+(?:folding\s+cartons?|cartons?|boxes|pcs|pieces|units)$/i);
    if(withUnit)value=withUnit[1];
  }
  if(key.startsWith('v:')){key=keyForVariant(key.slice(2));if(!key||isOrderIdentifier(text,key))return null;}
  else if(!Object.hasOwn(fieldInfo,key))return null;
  const v=normalizedValue(key,value),q=quote.trim();
  if(!v||q.length<2||q.length>450)return null;
  const eligible=sourceParts(text).filter(p=>p.quote.includes(q)&&clauseRole(p.quote)==='current');
  if(eligible.length!==1)return null;
  const part=eligible[0],start=part.start+part.quote.indexOf(q);
  if(key==='size'){const basis=sizeBasis(part.quote);key=({inner:'sizeInner',outer:'sizeOuter',product:'productSize'})[basis]||'size';}
  const clean=q.replace(/(?<=\d),(?=\d{3}\b)/g,'');
  if(['count','total'].includes(key)||key.startsWith('v:')){
    const words={one:1,two:2,three:3,four:4,five:5,six:6};
    if(!new RegExp('(?<![\\d.])'+v+'(?![\\d.])').test(clean)&&!Object.entries(words).some(([w,n])=>Number(v)===n&&new RegExp('\\b'+w+'\\b','i').test(q)))return null;
    const revision=clean.match(/\bfrom\s+(\d+)\s+to\s+(\d+)\b/i);
    if(revision&&v===revision[1]&&v!==revision[2])return null;
    if(key.startsWith('v:')&&!q.toLowerCase().includes(key.slice(2)))return null;
    const known=extractRules(part.quote).facts, same=known.filter(f=>f.key===key);
    if(same.length&&!same.some(f=>f.value===v))return null;
    if(!same.length){
      const metric=part.quote.replaceAll(',','');
      if(new RegExp('(?<![\\d.])'+v+'\\s*(?:gsm|g/m|pt\\b|mm\\b|cm\\b|inch|kg\\b|%|usd|eur|days?\\b|weeks?\\b)','i').test(metric))return null;
      if(key==='total'&&(!/\b(?:totals?|entire (?:run|order)|whole (?:run|order)|all told|combined|altogether|overall|(?:order|run|batch) (?:amounts to|stands at|comes to|adds up to|consists of|comprises)|purchase order|we (?:need|require|want))\b/i.test(part.quote)||known.some(f=>f.key.startsWith('v:')&&f.value===v)))return null;
      if(key.startsWith('v:')&&known.some(f=>f.key.startsWith('v:')&&f.key!==key&&f.value===v))return null;
    }
  }else if(['size','sizeInner','sizeOuter','productSize'].includes(key)){
    const expectedKey=({inner:'sizeInner',outer:'sizeOuter',product:'productSize'})[sizeBasis(part.quote)]||'size';
    if(key!==expectedKey||!extractRules(q).facts.some(f=>['size','sizeInner','sizeOuter','productSize'].includes(f.key)&&f.value===v))return null;
  }else if(key==='basis'){
    if(!({inner:/inside|inner|internal/i,outer:/outside|outer|external/i,product:/product|bottle|jar|item/i})[v]?.test(q))return null;
  }else{
    if(!q.toLowerCase().includes(v.toLowerCase()))return null;
    const observed=extractRules(part.quote).facts;
    const same=observed.filter(f=>f.key===key);
    if(same.length&&!same.some(f=>valueKey(key,v)===valueKey(key,f.value)))return null;
    const dates=['date','dispatch','delivery','artworkDate','sampleDate'];
    if(dates.includes(key)&&!same.length&&observed.some(f=>dates.includes(f.key)&&f.key!=='date'&&valueKey('date',f.value)===valueKey('date',v)))return null;
    if(['foil','lidFoil','finish','material','print'].includes(key)){
      if(/\b(?:no|without|exclude|omit|do not use)\b/i.test(part.quote)&&!/\b(?:no|without|exclude|omit)\b/i.test(v))return null;
      if(observed.some(f=>['foil','lidFoil'].includes(f.key)&&f.key!==key)&&['foil','lidFoil'].includes(key)&&!same.length)return null;
    }
  }
  const f={key,value:v,quote:q,start,end:start+q.length,origin:'model'};return {...f,id:evidenceId(f)};
}
