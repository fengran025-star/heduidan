import {currentMailSpans,hasName,locateArtworkEvidence} from './artwork.js';
import {declaredIdentities,explicitSupplier} from './artwork-language.js';
import {keyForVariant} from './extract.js';

const quantities=new Set(['orderQty','approvedQty','sampleMakeQty','sampleSendQty','sampleRetainQty','sampleDigitalQty']);
const enums={
  bulkStatus:['approved','partial','hold','pending'],
  artworkUse:['existing','named','pending'],
  sampleAction:['make_and_send','make_and_retain','send_existing','make_only','digital_only','none_needed','hold','pending','mixed'],

};
const fields=new Set([...quantities,...Object.keys(enums),'sampleDestination','sampleSpec','sampleChannel','samplePacking']);
const compact=s=>String(s||'').trim().replace(/\s+/g,' ');
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const boundary=/\r?\n[ \t]*\r?\n/;
const wordBreak='[^\\p{L}\\p{N}_]';
const lex=(s,limit)=>typeof s==='string'&&s.trim().length<=limit?s.trim():'';
const proof=r=>({mail:r.index+1,quote:r.quote});
const later=(a,b)=>a.index>b.index||a.index===b.index&&a.start>b.start;
const sameParagraph=(mail,a,b)=>a.index===b.index&&!boundary.test(mail.text.slice(Math.min(a.end,b.end),Math.max(a.start,b.start)));
const genericName=/^(?:order|PO|SKU|buyer|factory|printer|supplier|this order|the order|all|both|all lines|sample|samples|proof|artwork|cartons?|boxes|quantity|print|bulk|pending|approved|hold|none|unknown|unnamed)$/i;
const proposed=/\b(?:(?:we|I|the factory|the supplier|the printer) (?:can offer|could (?:offer|make|prepare|send|print|provide)|propose|suggest|recommend)|what if|perhaps|hypothetical|for (?:quotation|pricing|costing) only|might|whether)\b/i;
const sample=/\b(?:samples?|proofs?|prototypes?|mock[- ]?ups?|dumm(?:y|ies)|(?:folded|trial|made[- ]up) (?:cartons?|boxes))\b/i;
const digital=/\b(?:PDF|digital|electronic|soft|screen|e-?mailed) (?:PDF )?(?:proofs?|samples?|copies)|\be-?mail\b[^.;!?]{0,45}\bproofs?\b/i;
const pause=/\b(?:hold|suspend|stop|pause|park|cancel|revoke|resc[in]*d|withdraw|withhold|on ice|on hold|can wait|must wait|not (?:yet )?(?:approved|cleared|released|authori[sz]ed)|do not (?:start|run|release|print|produce)|don['’]t (?:start|run|release|print)|off (?:the |our |your )?(?:press|print|production)(?: schedule| sheet)?|wait for (?:my|our) (?:approval|release))\b/i;
const waitFor=/\b(?:if|unless|provided|once|subject to|conditional|pending|after (?:our|my|we|I|the|receiving|getting)|only (?:when|after|on|upon)|until|before (?:we|I)|when (?:we|I|approved)|await(?:ing)? (?:the |our |my )?(?:approval|release))\b/i;
const neverPrint=/\b(?:do not|don['’]t|never|do not yet|not to) (?:release|start|run|print|produce)|\bno (?:bulk|production|print) (?:run|approval|release|permission|printing)|\b(?:nothing|no (?:cartons?|units?|boxes)) (?:is |are |may be )?(?:approved|released|printed)\b/i;
const cancelled=/\b(?:cancel|withdraw|void|stop) (?:the |this |our |entire |whole |purchase )*(?:order|PO|all work|all production)\b|\b(?:order|PO) (?:has been |is )(?:cancelled|canceled|voided)\b/i;
const makeWord=/\b(?:make|build|prepare|assemble|fold|produce|print|construct|put together|make up|fabricate|cut)\b/i;
const sendWord=/\b(?:send|ship|deliver|courier|post|mail|dispatch|forward|overnight)\b/i;
const keepWord=/\b(?:keep|retain|leave|store|hold back|set aside)\b/i;
const noSample=/\b(?:no (?:new |more |further |physical |printed |folded |digital )*(?:samples?|proofs?|mockups?)\b|(?:do not|don['’]t|won['’]t|will not) (?:need|want|require)\b[^.!?;]{0,48}\b(?:samples?|proofs?|more (?:made|sent))|(?:samples?|proofs?) (?:are |is )?(?:not needed|not required|unnecessary))\b/i;
const stopSend=/\b(?:do not|don['’]t|must not|no need to|hold off (?:on )?) (?:courier|send|ship|dispatch|deliver|post|mail)(?:ing|ping)?\b|\b(?:stop|hold|pause|cancel) (?:sample )?(?:shipping|shipment|dispatch|delivery)\b/i;

function safeRef(raw){
  if(!raw||!Number.isInteger(raw.mail)||raw.mail<1)return null;
  const quote=lex(raw.quote,1000);
  return quote?{mail:raw.mail,quote}:null;
}
function safeEvent(raw){
  if(!raw||!fields.has(raw.field))return null;
  const value=typeof raw.value==='number'&&Number.isFinite(raw.value)?raw.value:lex(raw.value,280);
  const event={field:raw.field,value,evidence:safeRef(raw.evidence),ownerEvidence:safeRef(raw.ownerEvidence)};
  if(raw.numberText!==undefined)event.numberText=typeof raw.numberText==='number'?String(raw.numberText):lex(raw.numberText,60);
  if(raw.numberRoleQuote!==undefined)event.numberRoleQuote=lex(raw.numberRoleQuote,1000);
  return event;
}

function evidenceAt(mails,spans,r){
  const located=locateArtworkEvidence(mails,r);
  if(!located||compact(located.context)!==compact(r.quote))return null;
  const parts=spans[located.index].filter(p=>p.start<located.end&&located.start<p.end);
  if(!parts.length||parts.length>3||!sameParagraph(mails[located.index],parts[0],parts.at(-1)))return null;
  return {...parts[0],end:parts.at(-1).end,quote:located.context};
}
function sourceIsSupplier(mail,spans){
  if(explicitSupplier(mail))return true;
  const from=/^From:\s*([^\r\n]+)/im.exec(mail.text)?.[1]||'';
  if(/\b(?:buyer|purchaser|purchasing)\b/i.test(from))return false;
  if(/\b(?:supplier|factory|printer|estimator|customer service|sales representative|account manager|printworks)\b/i.test(from))return true;
  const body=spans.map(p=>p.quote).join(' ');
  return /\b(?:we(?:['’]ve| have)? got|we have) (?:time|space|capacity) (?:on|at) (?:our|the) (?:sample table|sample bench|press)\b/i.test(body)&&/\b(?:if you (?:need|want)|would (?:that|this) work|does (?:that|this) work)\b/i.test(body);
}
function named(text,row){
  const prose=text.replace(/\b[\w.-]+\.pdf\b/gi,' ');
  return [row.sku,...row.aliases].some(n=>hasName(prose,n));
}
function paragraphRows(ref,rows,spans,mail){
  const near=spans.filter(p=>sameParagraph(mail,p,ref)&&rows.some(r=>named(p.quote,r)));
  const last=near.filter(p=>p.start<ref.start).at(-1)||near[0];
  return last?rows.filter(r=>named(last.quote,r)):[];
}
function explicitAlias(a,b,spans,ids){
  const same=ids.some(i=>[i.primary,...i.aliases].some(s=>keyForVariant(s)===keyForVariant(a))&&[i.primary,...i.aliases].some(s=>keyForVariant(s)===keyForVariant(b)));
  if(same)return true;
  const bridge='\\s*(?:\\(\\s*(?:SKU |code )?|(?:is (?:also )?called|also known as|also called|aka|item code|SKU code)\\s+)',end='(?=$|'+wordBreak+')';
  return [new RegExp('(?:^|'+wordBreak+')'+escape(a)+bridge+escape(b)+end,'iu'),new RegExp('(?:^|'+wordBreak+')'+escape(b)+bridge+escape(a)+end,'iu')].some(p=>spans.some(s=>p.test(s.quote)));
}
function scopeEvidence(ref,owner,row,rows,spans,mails,suppliers,numberRole){
  if(!owner||!named(owner.quote,row))return null;
  const namedHere=rows.filter(r=>named(ref.quote,r));
  if(namedHere.length===1)return namedHere[0]===row?ref.quote:null;
  if(namedHere.length>1){
    const sections=ref.quote.split(/\s*;\s*|,\s*(?:whereas|while|but|and|however)\s+|\s+(?:and|whereas|while|but)\s+|,\s+(?=(?:for |the )?[A-Z])/);
    const chosen=sections.filter(p=>named(p,row)&&rows.filter(r=>named(p,r)).length===1&&(!numberRole||compact(numberRole).includes(compact(p))||compact(p).includes(compact(numberRole))));
    return chosen.length===1?chosen[0]:null;
  }
  if(suppliers.has(owner.index)||!sameParagraph(mails[ref.index],owner,ref))return null;
  const near=paragraphRows(ref,rows,spans[ref.index],mails[ref.index]);
  return near.length===1&&near[0]===row?ref.quote:null;
}

const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens=['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const part='(?:'+[...words,...tens,'hundred','thousand','million'].join('|')+')';
const countRegex=new RegExp('(?<![\\p{L}\\p{N}_./-])(?:\\d{1,3}(?:,\\d{3})+|\\d+|'+part+'(?:[ -]+(?:and )?'+part+')*|a pair|a dozen|a single|both)(?![\\p{L}\\p{N}_./]|-\\d)','giu');
export function quantityValue(s){
  const t=compact(s).toLowerCase();
  if(/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(t))return Number(t.replaceAll(',',''));
  if(t==='a pair'||t==='both')return 2;
  if(t==='a dozen')return 12;
  if(t==='a single'||t==='a'||t==='an')return 1;
  let sum=0,group=0;
  for(const token of t.split(/[ -]+/)){
    if(token==='and')continue;
    if(words.includes(token))group+=words.indexOf(token);
    else if(tens.includes(token))group+=(tens.indexOf(token)+2)*10;
    else if(token==='hundred'&&group)group*=100;
    else if((token==='thousand'||token==='million')&&group){sum+=group*(token==='thousand'?1000:1000000);group=0;}
    else return null;
  }
  return sum+group;
}

const activeBulk=v=>v==='approved'||v==='partial';
const physicalSend=v=>['send_existing','make_and_send','mixed'].includes(v);
const fabrication=v=>['make_only','make_and_send','make_and_retain','mixed'].includes(v);
const printAction=/\b(?:print(?:ing)?|go to press|press run|production run|release|call[- ]off|run off|produce)\b/i;
const quoteOnly=/\b(?:quot(?:e|ation)|pric(?:e|ing)|estimate|forecast|capacity|reservation)\b/i;
const oldOnly=/\b(?:for reference only|used to|the printer suggested|yesterday we (?:said|proposed)|previous order was)\b/i;
function fieldConflict(e,clause){
  const {field,value}=e,q=clause;
  if(Object.hasOwn(enums,field)&&!enums[field].includes(value))return true;
  if(quantities.has(field)){
    if(!Number.isSafeInteger(value)||value<0||value>1e8)return true;
    const role=e.numberRoleQuote,txt=e.numberText;
    if(!role||!txt||!q.includes(role)||!role.includes(txt))return true;
    const matches=[...txt.matchAll(countRegex)];
    if(matches.length!==1||quantityValue(matches[0][0])!==value)return true;
    if(field==='approvedQty'&&value>0){
      const pos=role.indexOf(txt),left=role.slice(0,pos),right=role.slice(pos+txt.length);
      if(!printAction.test(q)||/\b(?:out of|of|balance of|ordered|total of|up to a total order of)\s*$/i.test(left)||
        /^\s+(?:on order|ordered|remain|remaining|for later)\b/i.test(right)||quoteOnly.test(role))return true;
      // A second numerical role needs a specific association with the positive action.
      if([...q.matchAll(countRegex)].length>1&&(!printAction.test(role)||[...role.matchAll(countRegex)].length!==1))return true;
    }
    if(field.startsWith('sample')&&value>0){
      const sampleCountPart=role.split(/\b(?:in|as|into)\s+(?:a |one |\d+ )(?:single )?(?:parcel|package|shipment|envelope)/i)[0];
      const roleNumbers=[...sampleCountPart.matchAll(countRegex)];
      if(roleNumbers.length>1||/\b(?:photo|cost|price|bulk run|production run)\b/i.test(role)&&field!=='sampleDigitalQty')return true;
      const actionWords={sampleSendQty:sendWord,sampleMakeQty:makeWord,sampleRetainQty:keepWord};
      if(actionWords[field]&&!actionWords[field].test(role)&&[...q.matchAll(countRegex)].length>1)return true;
    }
    return false;
  }
  if(field==='bulkStatus'&&activeBulk(value)){
    const positive=q.replace(/\b(?:do not|don't) wait for (?:another |our |my )?(?:approval|confirmation)\b/gi,'');
    const relevant=positive.split(/\s*(?:;|,|and)\s*(?=(?:hold|leave|keep) (?:the )?(?:balance|remaining|rest|other))/i)[0];
    return !printAction.test(relevant)||neverPrint.test(relevant)||cancelled.test(relevant)||waitFor.test(relevant)||proposed.test(relevant)||
      quoteOnly.test(relevant)&&!/\b(?:please print|print (?:all|just|only|the|\d)|go to press|release .* for printing)\b/i.test(relevant);
  }
  if(field==='sampleAction'&&(physicalSend(value)||fabrication(value))){
    const portion=q.split(/\s+(?:but|while|and)\s+(?=(?:hold|pause|stop|wait|keep).*?(?:bulk|production|press))/i)[0];
    if(proposed.test(portion)||waitFor.test(portion)||noSample.test(portion)||oldOnly.test(portion))return true;
    if(physicalSend(value)&&(stopSend.test(portion)||/shape|photo(?:graph)?s?|images?|measurements|quote/i.test(portion)&&!/\b(?:ship|courier|post|dispatch)\b/i.test(portion)))return true;
  }
  if(['sampleSpec','sampleDestination','sampleChannel','samplePacking'].includes(field)){
    if(typeof value!=='string'||!value)return true;
    if(field==='sampleChannel'&&value==='email')return !/\be-?mail\b/i.test(q);
    if(field==='sampleChannel'&&value==='courier')return !/\bcourier\b/i.test(q);
    return !q.toLowerCase().includes(value.toLowerCase());
  }
  return false;
}
function newerRestriction(event,row,rows,mails,spans,suppliers){
  const bulk=['bulkStatus','approvedQty'].includes(event.field);
  const sampleField=event.field.startsWith('sample');
  if(!bulk&&!sampleField)return false;
  const original=evidenceAt(mails,spans,event.evidence);
  if(!original)return true;
  return spans.some((parts,i)=>i>=original.index&&!suppliers.has(i)&&parts.some(p=>{
    if(!later(p,original))return false;
    const q=p.quote,all=/\b(?:entire|whole|all|both) (?:order|work|production|lines|styles|runs)\b/i.test(q);
    const owners=rows.filter(r=>named(q,r));
    if(!all&&(owners.length?owners.length!==1||owners[0]!==row:!paragraphRows(p,rows,parts,mails[i]).includes(row)))return false;
    if(cancelled.test(q))return true;
    if(bulk)return (printAction.test(q)||/\bbulk\b/i.test(q))&&(neverPrint.test(q)||pause.test(q)||/\b(?:instead|correction|amend|replace|reduce|withdraw)\b/i.test(q))&&!/\b(?:balance|remainder|remaining|rest)\b/i.test(q);
    return (sample.test(q)||/\b(?:dispatch|shipment|samples?)\b/i.test(q))&&(stopSend.test(q)||noSample.test(q)||/\b(?:withdraw|cancel|instead|change)\b/i.test(q));
  }));
}
function prepareRows(input,spans){
  const flat=spans.flat(),ids=declaredIdentities(flat),rows=[];
  for(const raw of input.slice(0,24)){
    const sku=lex(raw?.sku,96);if(!sku||genericName.test(sku)||!Array.isArray(raw.events))continue;
    const full=flat.some(p=>hasName(p.quote,sku));if(!full)continue;
    const paren=/^(.+?)\s*\(([^()]+)\)$/.exec(sku);
    const title=(paren?paren[1]:sku).replace(/\s+(?:cartons?|boxes|packaging)$/i,'');
    const aliases=[...(Array.isArray(raw.aliases)?raw.aliases:[]),title,...(paren?[paren[1],paren[2]]:[])];
    const names=[...new Set(aliases.filter(a=>typeof a==='string'&&a!==sku&&a.length<=80&&!genericName.test(a)&&
      (hasName(sku,a)||explicitAlias(sku,a,flat,ids))))];
    if(rows.some(r=>r.sku.toLowerCase()===sku.toLowerCase()))continue;
    rows.push({sku,aliases:names,events:raw.events.slice(0,64).map(safeEvent).filter(Boolean)});
  }
  return rows;
}
export function checkedSemantics(mails,input){
  if(!Array.isArray(input)||!input.length)return [];
  const spans=mails.map(currentMailSpans),rows=prepareRows(input,spans);
  const suppliers=new Set(mails.flatMap((m,i)=>sourceIsSupplier(m,spans[i])?[i]:[]));
  return rows.map(row=>{
    const accepted={},review=new Map(),seen=new Map();
    function flag(field,reason){delete accepted[field];review.set(field,{field,reason});}
    for(const event of row.events){
      const {field,value}=event,quoted=evidenceAt(mails,spans,event.evidence);
      const parts=quoted?spans[quoted.index].filter(p=>p.start>=quoted.start&&p.end<=quoted.end):[];
      const related=parts.filter(p=>event.numberRoleQuote?p.quote.includes(event.numberRoleQuote):
        field.startsWith('sample')?sample.test(p.quote)||sendWord.test(p.quote)||digital.test(p.quote):
        field==='bulkStatus'?printAction.test(p.quote)||/\bbulk\b/i.test(p.quote):false);
      const ref=related.length===1?related[0]:quoted;
      let owner=evidenceAt(mails,spans,event.ownerEvidence);
      if(!owner&&quoted){
        const anchors=spans[quoted.index].filter(p=>sameParagraph(mails[quoted.index],p,quoted)&&named(p.quote,row));
        if(anchors.length&&rows.filter(r=>anchors.some(p=>named(p.quote,r))).length===1)owner=anchors[0];
      }
      const clause=ref&&owner&&!suppliers.has(ref.index)&&!suppliers.has(owner.index)&&scopeEvidence(ref,owner,row,rows,spans,mails,suppliers,event.numberRoleQuote);
      if(ref&&seen.has(field)&&later(seen.get(field),ref))continue;
      if(ref)seen.set(field,ref);
      if(!clause||fieldConflict(event,clause)){
        flag(field,'该字段的原句、款式、数量用途或授权范围需要核对。');continue;
      }
      if((field==='bulkStatus'&&activeBulk(value)||field==='approvedQty'&&value>0||field==='sampleAction'&&(physicalSend(value)||fabrication(value))||['sampleMakeQty','sampleSendQty'].includes(field)&&value>0)&&newerRestriction(event,row,rows,mails,spans,suppliers)){
        flag(field,'后续买家来信调整了这款的指令，请核对最新范围。');continue;
      }
      review.delete(field);accepted[field]={value,evidence:proof(ref),ownerEvidence:proof(owner)};
    }
    const v=field=>accepted[field]?.value;
    if(activeBulk(v('bulkStatus'))&&(!v('approvedQty')||v('approvedQty')>v('orderQty')))flag('bulkStatus','可印数量或与订数的关系仍需人工核对。');
    if(v('approvedQty')>0&&!activeBulk(v('bulkStatus')))flag('approvedQty','本批数量尚缺可核对的当前开印许可。');
    if(physicalSend(v('sampleAction'))&&!v('sampleSendQty'))flag('sampleAction','寄送件数待核，请先确认后再寄。');
    if(fabrication(v('sampleAction'))&&!v('sampleMakeQty'))flag('sampleAction','制作件数待核，请先确认后再制作。');
    if(!v('sampleAction')&&!review.has('sampleAction')&&Object.keys(accepted).some(k=>k.startsWith('sample')))flag('sampleAction','已有样品资料，但缺少本款可执行的样品指令。');
    if(v('sampleAction')==='digital_only'&&!v('sampleChannel'))flag('sampleChannel','电子稿的发送方式仍需核对。');
    if(v('sampleAction')==='pending'||v('bulkStatus')==='pending'||!row.events.length)flag(v('sampleAction')==='pending'?'sampleAction':'bulkStatus','当前许可尚不明确，请跟单员核对买家原信。');
    return {...row,fields:accepted,review:[...review.values()]};
  });
}
