// Candidate values and human decisions have different lifetimes. A buyer email edit invalidates execution.
import {locateArtworkEvidence,hasName,sameRead,currentMailSpans} from './artwork.js';
import {selectedQuestion} from './reconcile.js';
import {buyerLocation,signedRouting,needsEnglish} from './draft-evidence.js';
import {proofPlan,reviewFileKey} from './review-proof.js';
import {forwardedSections} from './mail-boundary.js';
import {currentCandidates,isBalance,markSharedQuantity} from './review-scope.js';
import {explicitSupplier} from './artwork-language.js';
import {concernsBatchCount,missingStructuredCap} from './batch-review.js';
export const fieldNames={
 appliesTo:['指令适用范围','Instruction scope'],balanceQty:['暂缓余量','Quantity on hold'],
 ownerQuestion:['款式归属追问','Style clarification'],balanceStatus:['余量安排','Balance instruction'],
 bulkQuestion:['待核本批数量','Print lot clarification'],
 orderQty:['大货订数','Order quantity'],bulkStatus:['买家印刷许可','Buyer print approval'],approvedQty:['本批准印数','Approved quantity'],bulkCondition:['放行条件或余量','Release condition or balance'],
 artworkUse:['图稿用途','Artwork use'],artworkFile:['图稿名称','Artwork filename'],artworkRole:['该图稿适用范围','Scope for this file'],artworkDetail:['图稿版本与用途','Artwork identity and purpose'],factoryCondition:['车间前置条件','Factory prerequisite'],
 sampleAction:['样品动作','Sample action'],sampleMakeQty:['实物制作数','Physical samples to make'],sampleSendQty:['实物寄出数','Physical samples to send'],sampleRetainQty:['实物留厂数','Physical samples to retain'],sampleDigitalQty:['电子件数','Digital copies'],
 sampleSpec:['样品规格','Sample specification'],sampleMedium:['交付介质','Delivery medium'],sampleDestination:['收件人或留存地','Recipient or retention location'],sampleChannel:['交付方式','Delivery method'],sampleRetainLocation:['留样地点','Retention location'],samplePacking:['样品分装','Sample packing'],sampleCondition:['样品条件','Sample condition'],question:['需向买家确认','Buyer clarification']
};
const terms={current:'本批当前指令',balance:'仅限余量',superseded:'已被替代',disputed:'归属待确认',physical:'实物样',digital:'电子样',sample:'仅作样品或试样',bulk:'大货图稿',verify:'适用范围待核',price:'仅核价',approved:'已批准',partial:'仅部分放行',hold:'暂停',cancelled:'已撤销',pending:'待确认',existing:'沿用已有稿',named:'已指定图稿',make_and_send:'制作并寄出',make_and_retain:'制作并留厂',send_existing:'寄出现有样品',retain_existing:'留存现有样品',digital_only:'仅电子件',make_only:'仅制作',none_needed:'无需样品',mixed:'分开处理',email:'电子邮件',post:'邮寄',courier:'快递'};
export function labelValue(v,lang='zh'){return (lang==='zh'&&Object.hasOwn(terms,v)?terms[v]:String(v));}
export function fieldLabel(f,en=false){return Object.hasOwn(fieldNames,f)?fieldNames[f][en?1:0]:(en?'Other buyer note':'其他买家说明');}
const fieldKey=f=>typeof f==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(f)&&!['constructor','prototype','toString','valueOf'].includes(f);
const numerical=f=>f.endsWith('Qty');
const allowed=(f,v)=>fieldKey(f)&&(numerical(f)?Number.isSafeInteger(v)&&v>=0&&v<=1e8:typeof v==='string'&&v.trim().length>0&&v.length<=500||typeof v==='number'&&Number.isFinite(v));
const bounded=(s,n)=>typeof s==='string'&&s.length<=n;
const key=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const ref=r=>r&&Number.isInteger(r.mail)&&r.mail>0&&r.mail<=12&&bounded(r.quote,1600)&&r.quote.trim()?{mail:r.mail,quote:r.quote}:null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function refs(list){const found=[];for(const v of list){const r=ref(v);if(r&&!found.some(x=>same(x,r)))found.push(r);}return found;}
function trace(mails,r){
 const p=locateArtworkEvidence(mails,r);if(!p)return null;
 return {mail:r.mail,quote:p.quote,context:p.context,start:p.start,end:p.end,supplier:explicitSupplier(mails[p.index])};
}
function draftDetails(e){
 const details={};
 if(['question','ownerQuestion','bulkQuestion'].includes(e.field)&&bounded(e.questionEn,480)&&
    /^[^<>\r\n\u3400-\u9fff]+\?$/.test(e.questionEn.trim()))details.questionEn=e.questionEn.trim();
 if(e.field==='sampleDestination'&&Array.isArray(e.dispatches)&&e.dispatches.length){
   details.dispatches=e.dispatches.slice(0,16).map(d=>({destination:bounded(d?.destination,140)?d.destination.trim():'',
     qty:Number.isSafeInteger(d?.qty)&&d.qty>0?d.qty:null,numberText:bounded(d?.numberText,60)?d.numberText:'',evidence:ref(d?.evidence)}));
 }
 return details;
}
// A previous message inside a forward is evidence of a past order quantity only.
function historicalOrder(mails,e,names){
 if(e.field!=='orderQty'||!e.evidence||!Number.isSafeInteger(e.value)||e.value<=0)return null;
 const mail=mails[e.evidence.mail-1],q=e.evidence.quote;
 if(!mail||explicitSupplier(mail)||!names.some(n=>hasName(q,n)))return null;
 const start=mail.text.indexOf(q);
 if(start<0||mail.text.indexOf(q,start+1)>=0)return null;
 const sections=forwardedSections(mail.text),boundary=sections.filter(i=>i<start).at(-1);
 if(boundary===undefined||sections.some(i=>i>=start&&i<start+q.length))return null;
 const sender=[...mail.text.slice(boundary,start).matchAll(/^From:[ \t]*([^\r\n]+)/gim)].at(-1)?.[1];
 if(!sender||!/\b(?:buyer|purchas(?:er|ing))\b/i.test(sender)||!Array.from(q.matchAll(/(?<![\w.-])\d[\d,]*(?![\w.-])/g),m=>Number(m[0].replaceAll(',',''))).includes(e.value))return null;
 return {mail:e.evidence.mail,quote:q,context:q,start,end:start+q.length,supplier:false,historical:true};
}
export function buildReviewDraft(mails,raw,checked){
 const previous=raw?.reviewDraft;
 const input=previous?.version===1?previous.input:raw?.semanticRows;
 if(!Array.isArray(input))return null;
 const nominations=previous?.version===1?previous.files:raw.lines;
 const files=(Array.isArray(nominations)?nominations:[]).slice(0,24).filter(l=>bounded(l?.sku,100)&&bounded(l.active,160)&&l.active).map(l=>({sku:l.sku,active:l.active,scope:bounded(l.scope,40)?l.scope:null,currentEvidence:ref(l.currentEvidence),decisionEvidence:ref(l.decisionEvidence)}));
 const clean=[],rows=[],used=new Set(),spans=mails.flatMap(currentMailSpans);
 for(const it of input.slice(0,24)){
  if(!bounded(it?.sku,100)||!it.sku.trim()||!Array.isArray(it.events))continue;
  const sku=it.sku.trim(),aliases=[...new Set((Array.isArray(it.aliases)?it.aliases:[]).filter(a=>bounded(a,100)&&a.trim()))].slice(0,10);
  const events=it.events.slice(0,80).filter(e=>e&&allowed(e.field,e.value)).map(e=>({field:e.field,value:e.value,...draftDetails(e),...(['bulk','sample','hold','superseded','price','verify'].includes(e.artworkRole)?{artworkRole:e.artworkRole}:{}),...(['current','balance','superseded','disputed'].includes(e.appliesTo)?{appliesTo:e.appliesTo}:{}),...(bounded(e.numberText,90)&&bounded(e.numberRoleQuote,320)?{numberText:e.numberText,numberRoleQuote:e.numberRoleQuote}:{}),evidence:ref(e.evidence),ownerEvidence:ref(e.ownerEvidence),chain:refs(Array.isArray(e.chain)?e.chain.slice(0,8):[])}));
  clean.push({sku,aliases,events});
  const names=[sku,...aliases],codes=names.flatMap(n=>Array.from(n.matchAll(/\b[A-Z][A-Z0-9]{0,10}[-_]\d*[A-Z0-9]+(?:[-_][A-Z0-9]+)*\b/g),m=>m[0])).filter(code=>mails.some(m=>hasName(m.text,code)));
  const identity=key(codes[0]||sku),prior=rows.find(r=>r.id===identity&&key(r.sku)===key(sku));
  let id=identity;if(!prior){if(used.has(id))id+=' / '+key(sku);while(used.has(id))id+='+';used.add(id);}
  const machine=checked.find(r=>r.sku===sku),all=[...events];
  for(const file of files){
   const matches=cleanNames=>cleanNames.some(n=>key(file.sku)===key(n)||hasName(file.sku,n));
   if(!matches(names)||input.some(other=>other?.sku&&key(other.sku)!==key(sku)&&matches([other.sku,...(Array.isArray(other.aliases)?other.aliases:[])].filter(n=>typeof n==='string'))))continue;
   all.push({field:'artworkFile',value:file.active,artworkRole:file.scope,nomination:true,evidence:file.currentEvidence,ownerEvidence:file.decisionEvidence,chain:[]});
   if(file.scope)all.push({field:'artworkRole',forFile:file.active,value:file.scope,evidence:file.decisionEvidence||file.currentEvidence,ownerEvidence:file.currentEvidence,chain:[]});
  }
  const candidates=[];
  for(const e of all){
   const anchor=spans.find(s=>s.index+1<(e.evidence?.mail||0)&&!explicitSupplier(mails[s.index])&&
     names.some(n=>hasName(s.quote,n))&&!input.some(other=>other!==it&&other?.sku&&hasName(s.quote,other.sku)));
   const origin=anchor?{mail:anchor.index+1,quote:anchor.quote}:null;
   const chain=refs([e.evidence,e.ownerEvidence,...e.chain,origin]),located=chain.map(r=>trace(mails,r)).filter(Boolean);
   const decisionProof=e.evidence&&trace(mails,e.evidence);
   const previousOrder=!decisionProof&&historicalOrder(mails,e,names);
   if(previousOrder)located.unshift(previousOrder);
   const verified=machine?.fields?.[e.field];
   const linked=located.some(r=>!r.supplier&&names.some(n=>hasName(r.context,n)));
   const direct=decisionProof&&names.some(n=>hasName(decisionProof.context,n));
   const status=verified&&same(verified.value,e.value)?'checked':!decisionProof?'quote_missing':decisionProof.supplier?'sender':!linked||!direct?'owner':'needs_review';
   const dispatchEvidence=e.dispatches?.flatMap(d=>{const s=d.evidence&&trace(mails,d.evidence);return s?[s]:[];});
   candidates.push({...e,...(dispatchEvidence?{dispatchEvidence}:{}),evidence:chain,located,status:previousOrder?'historical':status,binding:linked?'linked':'uncertain'});
  }
  if(prior){prior.aliases=[...new Set([...prior.aliases,...aliases])];prior.candidates.push(...candidates);}
  else rows.push({id,sku,aliases,candidates});
 }
 // Keep supplier proposals and unattributed calls for clarification outside executable SKU rows.
 for(const row of rows){
   const names=[row.sku,...row.aliases].filter(Boolean);
   const named=spans.filter(s=>names.some(n=>hasName(s.quote,n)));
   if(named.length&&named.every(s=>explicitSupplier(mails[s.index])))row.contextKind='offer';
   else if((!named.length||/\b(?:sample|mock[- ]?up|proof)s?$/i.test(row.sku)&&!names.some(n=>/\d/.test(n)))&&row.candidates.length&&row.candidates.every(e=>e.field.startsWith('sample'))){
     const related=rows.filter(other=>other!==row&&other.candidates.some(e=>e.field==='orderQty')&&
       ['sampleDestination','sampleSendQty','sampleAction'].every(field=>row.candidates.some(e=>e.field===field&&other.candidates.some(x=>x.field===field&&x.value===e.value))));
     if(related.length){row.contextKind='sample';row.related=related.map(x=>x.id);}
   }
   else if(!named.length&&row.candidates.some(e=>['ownerQuestion','question'].includes(e.field))&&
       row.candidates.every(e=>['question','ownerQuestion','bulkQuestion'].includes(e.field)||
         e.field==='bulkStatus'&&['hold','pending'].includes(e.value)))row.contextKind='unassigned';
 }
 markSharedQuantity(rows.filter(r=>!r.contextKind),mails,trace);
 for(const row of rows){const question=missingStructuredCap(row);if(question)row.candidates.push(question);}
 return {version:1,input:clean,files,rows};
}
export function portableDraft(d){return {version:1,input:d.input,files:d.files};}
export function reviewActive(c){return Boolean(c.reviewWorkflow||c.artworkRead?.reviewDraft||c.fieldReviews?.length);}
function historyKey(c){return c.mails.map(m=>m.id);}
export function orderContext(c){
 if(!sameRead(c.mails,c.artworkRead))return [];
 return (c.artworkRead.reviewDraft?.rows||[]).filter(row=>row.contextKind);
}
export function reviewProducts(c){
 if(!sameRead(c.mails,c.artworkRead))return [];
 const rows=c.artworkRead.reviewDraft?.rows||[],links=c.productLinks||[];
 return rows.filter(row=>!row.contextKind).map(row=>{
  const labels=[row.sku,...row.aliases].map(key);
  const matches=links.filter(l=>labels.includes(key(l.alias)));
  const mapped=[...new Set(matches.map(l=>l.product))];
  const product=mapped.length===1?mapped[0]:row.id;
  const fields=currentCandidates(row);
  const cap=fields.get('approvedQty'),total=fields.get('orderQty');
  if(cap&&total&&cap.value>total.value)fields.set('approvedQty',{...cap,status:'conflict'});
  const trusted=links.filter(l=>l.product===product);
  for(const [k,e] of fields)if(e.binding==='uncertain'&&trusted.some(l=>e.located.some(r=>!r.supplier&&hasName(r.context,l.alias))))
    fields.set(k,{...e,binding:'operator',status:e.status==='owner'?'needs_review':e.status});
  return {...row,product,fields};
 });
}
const referenceFields=new Set(['orderQty','sampleSpec','samplePacking','sampleMedium','sampleDigitalQty','sampleRetainQty','sampleRetainLocation']);
export function ordinaryField(c,row,e) {
 if(!referenceFields.has(e.field)||['historical','quote_missing','sender','multiple','conflict'].includes(e.status)||e.appliesTo==='disputed')return false;
 const source=e.located.find(s=>s.mail===e.evidence[0]?.mail&&s.quote===e.evidence[0]?.quote&&!s.supplier);
 if(!source)return false;
 const rows=c.artworkRead.reviewDraft.rows,names=r=>[r.sku,...r.aliases];
 if(rows.some(r=>r.id!==row.id&&names(r).some(n=>hasName(source.context,n))))return false;
 if(e.status==='checked')return true;
 const single=rows.length===1&&e.located.some(s=>!s.supplier&&names(row).some(n=>hasName(s.context,n)));
 if(!single&&!names(row).some(n=>hasName(source.context,n)))return false;
 if(typeof e.value==='number')return Boolean(e.numberRoleQuote&&source.context.includes(e.numberRoleQuote)&&e.numberRoleQuote.includes(e.numberText)&&
   (Number(e.numberText.replace(/[, ]/g,''))===e.value));
 return typeof e.value==='string'&&source.context.toLowerCase().includes(e.value.toLowerCase());
}
export function pendingReferences(c,row) {
 const decisions=currentDecisions(c,row);
 return [...row.fields.values()].filter(e=>ordinaryField(c,row,e)&&!decisions.has(e.field));
}
export function acceptReferences(c,id,fields) {
 const row=reviewProducts(c).find(r=>r.id===id);
 if(!row||!Array.isArray(fields)||!fields.length)throw Error('请核对本款当前的普通信息。');
 const allowed=new Map(pendingReferences(c,row).map(e=>[e.field,e]));
 if(new Set(fields).size!==fields.length||fields.some(f=>!allowed.has(f)))throw Error('候选已变化，请重新浏览。');
 const original=c.fieldReviews;
 try {
   for(const f of fields)decideField(c,id,f,'accept',null,allowed.get(f).evidence[0],'经办人浏览后批量确认普通信息');
 } catch(err){c.fieldReviews=original;throw err;}
}
function fileRevision(c,row,field) {
 if(!['approvedQty','bulkStatus','artworkFile','artworkRole','factoryCondition','bulkCondition'].includes(field))return '';
 const names=[row.id,row.sku,...row.aliases].map(key);
 const active=row.fields.get('artworkFile')?.value;
 return (c.artworkFiles||[]).filter(f=>f.key===reviewFileKey(row.id)||names.includes(key(f.key.slice(2)))||f.signed.name===active)
   .map(f=>f.reviewRevision||'').filter(Boolean).sort().join('/');
}
export function saveAlias(c,alias,product){
 if(!bounded(alias,100)||!alias.trim()||!reviewProducts(c).some(r=>r.product===product))throw Error('请选择现有款式，填写已核对的简称。');
 if(!c.mails.some(m=>hasName(m.text,alias)))throw Error('此简称未在来信中出现。');
 const links=c.productLinks||[];
 if(links.some(l=>key(l.alias)===key(alias)&&l.product!==product))throw Error('该简称已归到另一款，请先撤销原映射。');
 if(!links.some(l=>key(l.alias)===key(alias)&&l.product===product)){
  if(links.length>=96)throw Error('本单简称映射已满。');
  c.productLinks=[...links,{alias:alias.trim(),product}];
 }
}
function basis(e){return e?JSON.stringify([e.value,e.evidence,...(e.alternatives||[]),...(e.dispatches?[e.dispatches]:[]),...(e.questionEn?[e.questionEn]:[])]):'manual';}
export function currentDecisions(c,row){
 const map=new Map(),ids=historyKey(c);
 for(const d of c.fieldReviews||[]){
  const e=row.fields.get(d.field);
  if(d.product!==row.product||d.row!==row.id||!same(d.mailIds,ids)||d.basis!==basis(e)||(d.fileRevision||'')!==fileRevision(c,row,d.field))continue;
  const source=trace(c.mails,d.source);
  if(source&&(d.action==='reject'||!source.supplier)&&(d.action!=='accept'||same(d.value,e?.value)))map.set(d.field,d);
 }
 return map;
}
export function decideField(c,rowId,field,action,value,source,note,splitVerified=false){
 const row=reviewProducts(c).find(r=>r.id===rowId),e=row?.fields.get(field);
 if(!row||!(Object.hasOwn(fieldNames,field)||e&&fieldKey(field))||!['accept','correct','reject'].includes(action)||(!e&&action!=='correct'))throw Error('这条候选已变化，请重新打开审核。');
 if(action==='accept'&&(e?.status==='conflict'||(field==='artworkFile'&&e?.status==='multiple')))throw Error('请核对冲突的原句并录入确定值，或拒绝该项。');
 if(!bounded(note,240)||!note.trim()||!ref(source))throw Error('请选取原信证据并填写核对理由。');
 const located=trace(c.mails,source);if(!located)throw Error('所选原句无法在对应来信中唯一定位。');
 if(action!=='reject'&&located.supplier)throw Error('工厂说明不能作为买家授权，请选择买家原句。');
 const result=action==='accept'?e.value:action==='reject'?null:numerical(field)?(/^\d+$/.test(String(value))?Number(value):NaN):String(value).trim();
 if(action!=='reject'&&!allowed(field,result))throw Error('请填写有效的字段值。');
 if((c.fieldReviews||[]).length>=500)throw Error('已达到本单签核记录上限，请归档。');
 const d={product:row.product,row:row.id,field,action,value:result,source:ref(source),note:note.trim(),basis:basis(e),fileRevision:fileRevision(c,row,field),mailIds:historyKey(c),at:new Date().toISOString()};
 if(splitVerified&&field==='sampleDestination'&&action==='accept'&&e?.dispatches?.length)d.splitVerified=true;
 c.fieldReviews=[...(c.fieldReviews||[]),d];return d;
}
export function reviewedText(c,lang='zh',a=null){
 const en=lang==='en',rows=reviewProducts(c),out=[en?'Reviewed order handover':'人工审核交接单',c.name];
 if(!rows.length&&orderContext(c).length){out.push(en?'No buyer order line has been confirmed. Keep production and sample dispatch on hold.':'尚无已确认的买家订单款式，暂停排印与实物寄样。');return out.join('\n');}
 if(!rows.length){out.push(en?'The correspondence changed. Review the current order before printing or dispatching samples.':'来信已变化，请重新联读并签核，再安排开印或寄样。');return out.join('\n');}
 for(const row of rows){
  out.push('',row.sku);const d=currentDecisions(c,row);
  const val=f=>d.get(f)?.action==='reject'?null:d.get(f)?.value;
  const qty=val('approvedQty'),bulk=val('bulkStatus'),art=val('artworkFile');
  for(const [f,x] of d)if(x.action!=='reject')out.push(fieldLabel(f,en)+(en&&needsEnglish(x.value)?' (original wording)':'')+' · '+labelValue(x.value,lang));
  if(!d.size)out.push(en?'No field has been signed off.':'本款尚无人工签核记录。');
  const linked=a?.artworks?.find(r=>r.active===art&&[row.sku,...row.aliases].some(n=>key(n)===key(r.sku)||key(n)===key(r.key?.slice(2)||'')));
  const plan=proofPlan(c,row,a,d);
  const file=linked?.permit?linked:plan?.check?{...plan,canHandOff:plan.fileStatus==='same'}:linked;
  const unresolved=f=>row.fields.has(f)&&!d.has(f);
  const question=row.fields.get('question'),questionOpen=unresolved('question')||val('question')!=null;
  const capOnly=question?.located.length&&question.located.every(s=>!s.supplier&&concernsBatchCount(s.context));
  const ownerOpen=unresolved('ownerQuestion')||val('ownerQuestion')!=null;
  const doubt=orderContext(c).some(r=>r.contextKind==='unassigned')||ownerOpen||questionOpen&&!capOnly||rows.some(r=>r!==row&&r.product===row.product);
  const withinLimit=!file?.releaseLimit||qty<=Number(String(file.releaseLimit.quantity).replaceAll(',',''));
  const print=withinLimit&&!questionOpen&&!unresolved('bulkQuestion')&&!val('bulkQuestion')&&(!row.fields.has('artworkRole')||val('artworkRole')==='bulk')&&!doubt&&!unresolved('bulkCondition')&&!unresolved('factoryCondition')&&!val('factoryCondition')&&(!val('bulkCondition')||(bulk==='partial'&&d.get('bulkCondition')?.action==='accept'&&isBalance(row.fields.get('bulkCondition'))))&&
    ['approved','partial'].includes(bulk)&&Number.isSafeInteger(qty)&&qty>0&&(!row.fields.has('orderQty')||Number.isSafeInteger(val('orderQty'))&&qty<=val('orderQty'))&&file?.fileStatus==='same'&&file?.permit&&file?.canHandOff;
  out.push(print?(en?'Matched factory copy; signed print cap '+qty+'.':'工厂实件已核对，本次签核准印上限 '+qty+' 只。'):(en?'Do not start printing. Check the buyer release, quantity and actual factory file before scheduling.':'暂不排印。买家许可、准印数量和工厂实件均核对后再安排。'));
  if(print&&bulk==='partial'&&Number.isSafeInteger(val('orderQty'))&&val('orderQty')>qty){
    const rest=val('orderQty')-qty;
    out.push(en?'The remaining '+rest+' cartons are outside this release.':'余下 '+rest+' 只不在本次准印范围内。');
  }
  if(plan?.check)out.push((en?'Signed master and source: ':'签回参照件及出处 · ')+plan.check.signed.name+' · '+plan.check.archiveSource+(plan.fileStatus==='same'?'':(en?' · factory file differs':' · 工厂文件不同，请复核')));
  if(!print&&row.fields.has('factoryCondition')&&d.get('factoryCondition')?.action!=='reject')out.push(en?'The factory prerequisite requires separate on-site verification. Comparing two selected PDFs cannot confirm what is loaded on the press.':'车间前置条件待现场核实。比对选中的两份 PDF 无法确认机台实际装载的文件。请由指定责任人核对，当前交接继续暂停。');
  if(!plan?.check&&(plan?.historical||row.fields.get('artworkUse')?.value==='existing'&&!art&&!file))out.push(en?'Locate the historical signed master, confirm its source and compare the current factory PDF.':'请查找历史签回 PDF，核对沿用授权后登记签回出处，并比对工厂本次待用件。');
  const send=val('sampleSendQty'),where=val('sampleDestination'),action=val('sampleAction');
  const delivery=signedRouting(row,d,send,where,rows);
  const routeText=delivery?.route?.map(r=>en?r.count+' to '+buyerLocation(r.place):r.count+' 件至 '+buyerLocation(r.place,'zh')).join(en?'; ':'，');
  out.push((!delivery||routeText)&&!doubt&&!orderContext(c).some(r=>r.contextKind==='sample'&&r.related.includes(row.id))&&!unresolved('sampleCondition')&&!val('sampleCondition')&&['make_and_send','send_existing','mixed'].includes(action)&&Number.isSafeInteger(send)&&send>0&&where&&
    (action!=='make_and_send'||Number.isSafeInteger(val('sampleMakeQty'))&&val('sampleMakeQty')>=send)?
    (en?'Signed sample dispatch: '+send+(needsEnglish(routeText||where)?'. Recipient as recorded: '+(routeText||where):routeText?' in total. '+routeText:' to '+where)+'.':'已签核寄样 · '+send+' 件，'+(routeText||'寄往 '+where)+'。'):(delivery&&!routeText?(en?'No physical sample dispatch is released. Verify the count for each destination against the buyer’s split instruction.':'本次未放行实物寄送。请在收件地字段选取含各地件数的买家原句，再确认分配。'):(en?'No physical sample dispatch is released.':'本次未放行实物寄送。')));
 }
 if(c.references?.length){
  out.push('',en?'Supporting references selected by the order handler':'跟单员选用的工艺参考');
  for(const reference of c.references){
   out.push(reference.title+' / '+reference.author,reference.url);
   const issue=a?.issues?.find(i=>i.id===reference.issueId);
   if(issue&&selectedQuestion(c,a,issue)===reference)out.push(reference.question);
  }
 }
 return out.join('\n');
}
export function validateReviewData(order){
 const ds=order.fieldReviews??[],ls=order.productLinks??[];
 return Array.isArray(ls)&&ls.length<=96&&ls.every(l=>bounded(l?.alias,100)&&l.alias&&bounded(l.product,240)&&l.product)&&
 Array.isArray(ds)&&ds.length<=500&&ds.every(d=>d&&(d.splitVerified===undefined||d.splitVerified===true&&d.field==='sampleDestination'&&d.action==='accept')&&bounded(d.product,240)&&bounded(d.row,240)&&fieldKey(d.field)&&
 ['accept','reject','correct'].includes(d.action)&&(d.action==='reject'?d.value===null:allowed(d.field,d.value))&&!!ref(d.source)&&bounded(d.note,240)&&d.note.trim()&&bounded(d.basis,24000)&&(d.fileRevision===undefined||bounded(d.fileRevision,1000))&&
 Array.isArray(d.mailIds)&&d.mailIds.length<=12&&d.mailIds.every(id=>bounded(id,80))&&bounded(d.at,40)&&Number.isFinite(Date.parse(d.at)));
}
