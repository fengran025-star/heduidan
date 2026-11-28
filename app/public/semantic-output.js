import {keyForVariant} from './extract.js';
import {allWorkHeld,artworkFiles,artworkPath,fullOrderQuantity,locateArtworkEvidence,sameRead} from './artwork.js';
import {sampleRestriction,sampleSummary} from './sample-work.js';
import {previewText} from './pdf-summary.js';

const fieldLabels={
  orderQty:['大货订数','order quantity'],bulkStatus:['大货许可','bulk-print permission'],approvedQty:['准印数量','approved print quantity'],
  artworkUse:['图稿使用','artwork to use'],sampleAction:['样品作业','sample instructions'],
  sampleMakeQty:['制作件数','quantity to make'],sampleSendQty:['寄样件数','quantity to send'],sampleRetainQty:['留样件数','quantity to retain'],
  sampleDigitalQty:['电子样数量','number of digital proofs'],sampleDestination:['收样地点','sample destination'],
  samplePacking:['分装要求','packing instruction'],sampleSpec:['样品规格','sample specification'],sampleChannel:['寄送方式','delivery method']
};
const sampleFields=Object.keys(fieldLabels).filter(key=>key.startsWith('sample'));
const countFields=new Set(['orderQty','approvedQty','sampleMakeQty','sampleSendQty','sampleRetainQty','sampleDigitalQty']);
const numbers=n=>Number(n).toLocaleString('en-US');
export const semanticLabel=(field,lang='zh')=>fieldLabels[field]?.[lang==='en'?1:0]||(lang==='en'?'line instructions':'分款指令');
const releaseStatus=value=>value==='approved'||value==='partial';
const positive=v=>Number.isSafeInteger(v)&&v>0;
function located(mails,source){
  if(!source)return null;
  const proof=locateArtworkEvidence(mails,source);
  if(proof)return proof;
  const index=source.mail-1,m=mails[index],q=source.quote;
  if(!m||typeof q!=='string'||!q.trim())return null;
  const start=m.text.indexOf(q);if(start<0||m.text.indexOf(q,start+1)>=0)return null;
  return {index,mailId:m.id,label:m.label,start,end:start+q.length,quote:q};
}
function sameOrLater(a,b){
  return a&&(!b||a.index>b.index||a.index===b.index&&a.end>=b.start);
}
function normalizeValue(field,value){
  if(value===null||value===undefined||value==='')return undefined;
  if(!countFields.has(field))return typeof value==='string'?value:undefined;
  const n=typeof value==='number'?value:/^\d[\d,]*$/.test(value)?Number(value.replaceAll(',','')):NaN;
  return Number.isSafeInteger(n)&&n>=0?n:undefined;
}
function collectLine(c,a,row){
  const names=[row.sku,...(row.aliases||[])].filter(s=>typeof s==='string');
  const keys=new Set(names.map(keyForVariant).filter(Boolean));
  if(!keys.size)return null;
  const art=a.artworks.find(r=>keys.has(r.key)||(r.identityAliases||[]).some(n=>keys.has(keyForVariant(n))));
  if(art)keys.add(art.key);
  const key=keyForVariant(row.sku),values={},sources={},owners={};
  const review=(row.review||[]).map(r=>({field:r.field,reason:String(r.reason||'请核对该款对应的买家原句。')}));
  const flagged=f=>review.some(r=>r.field===f);
  const ask=(field,reason)=>{if(!flagged(field))review.push({field,reason});};
  for(const [field,entry] of Object.entries(row.fields||{})){
    if(!Object.hasOwn(fieldLabels,field)||!entry)continue;
    const proof=located(c.mails,entry.evidence),value=normalizeValue(field,entry.value);
    if(proof)sources[field]=proof;
    const owner=located(c.mails,entry.ownerEvidence);if(owner)owners[field]=owner;
    if(proof&&value!==undefined&&!flagged(field))values[field]=value;
  }
  const mapped=map=>[...keys].map(k=>map?.get(k)).find(Boolean);
  const quantities=[...keys].map(k=>a.byKey[k]).filter(Boolean);
  const manualQty=quantities.find(q=>q.manual);
  if(manualQty){
    values.orderQty=normalizeValue('orderQty',manualQty.value);
    delete sources.orderQty;
  }else if(values.orderQty===undefined&&!flagged('orderQty')){
    const q=quantities.find(q=>q.status==='clear'&&Number(q.value)>0&&!q.history.at(-1)?.forecast);
    if(q){values.orderQty=Number(q.value);sources.orderQty=q.history.at(-1);}
  }
  const hold=mapped(a.lineHolds),released=mapped(a.lineReleases);
  const manualArt=art?.source==='operator',manualHold=hold?.origin==='operator',manualRelease=released?.origin==='operator';
  const statusRef=sources.bulkStatus,ruleHold=hold||(['hold','sample'].includes(art?.scope)?art.decision:null);
  const globalHold=a.production;
  const blocking=globalHold||manualHold&&hold||sameOrLater(ruleHold,statusRef)&&ruleHold;
  if(manualArt||manualRelease||blocking){
    const rule=manualArt?art.decision:manualRelease?released:blocking;
    values.bulkStatus=blocking?'hold':manualArt&&!art.permit?art.scope==='hold'||art.scope==='sample'?'hold':'pending':'approved';
    if(rule)sources.bulkStatus=rule;
    if(!releaseStatus(values.bulkStatus)){delete values.approvedQty;delete sources.approvedQty;}
  }else if(!values.bulkStatus&&!flagged('bulkStatus')){
    if(art?.permit||released){
      values.bulkStatus=art?.releaseLimit?'partial':'approved';
      sources.bulkStatus=art?.decision||released;
    }else if(art?.cancelledLine||ruleHold){
      values.bulkStatus='hold';sources.bulkStatus=art?.decision||ruleHold;
    }
  }
  if(releaseStatus(values.bulkStatus)&&art?.releaseLimit?.quantity){
    const cap=normalizeValue('approvedQty',art.releaseLimit.quantity);
    if(positive(cap)&&(!positive(values.approvedQty)||values.approvedQty>cap)){
      values.bulkStatus='partial';values.approvedQty=cap;sources.approvedQty=art.decision;
    }
  }
  if(values.approvedQty===undefined&&releaseStatus(values.bulkStatus)&&!flagged('approvedQty')&&art){
    const qty=normalizeValue('approvedQty',fullOrderQuantity(art));if(positive(qty))values.approvedQty=qty;
  }
  if(releaseStatus(values.bulkStatus)&&positive(values.orderQty)&&values.approvedQty>values.orderQty){
    delete values.approvedQty;ask('approvedQty','准印数高于本款订数，须核对数量后排印。');
  }
  if(values.bulkStatus==='partial'&&!positive(values.approvedQty))ask('approvedQty','买家只准部分数量，具体件数须核对。');
  const closed=globalHold?.action==='cancel'||art?.cancelledLine||art&&allWorkHeld(art);
  const sampleStop=mapped(a.sampleReviews);
  const sample=mapped(a.sampleLines);
  let fallbackWork=null,restriction=null;
  if(closed){
    values.sampleAction='hold';sources.sampleAction=globalHold||art?.decision;
  }else if(sampleStop&&sameOrLater(sampleStop.evidence,sources.sampleAction)){
    restriction=sampleStop.kind;
    if(restriction==='stopSend'){
      if(values.sampleAction==='make_and_send'||values.sampleAction==='mixed')values.sampleAction='make_only';
      if(values.sampleAction==='send_existing')values.sampleAction='hold';
      delete values.sampleSendQty;
    }else if(['stop','stopPhysical','defer','completed','reference'].includes(restriction))values.sampleAction='hold';
  }
  if(!values.sampleAction&&!sampleFields.some(f=>flagged(f)||values[f]!==undefined)){
    fallbackWork=art?.sampleWork||sample?.work||null;
    if(fallbackWork)sources.sampleAction=fallbackWork.evidence||sample?.evidence||art?.decision;
  }
  const file=art?.active?artworkPath(art):'';
  const baseFileQuote=sources.artworkUse;
  const fileNames=baseFileQuote?artworkFiles(baseFileQuote.quote):[];
  const namedFile=file||((values.artworkUse==='named'&&fileNames.length===1)?fileNames[0]:'');
  const fileStatus=art?.fileStatus||'unchecked';
  return {key,keys,sku:row.sku,aliases:names.slice(1),values,sources,owners,review,art,file:namedFile,fileStatus,
    manualNote:art?.note||'',manualQtyNote:manualQty?.manual.note||'',fallbackWork,restriction,restrictionProof:sampleStop?.evidence};
}
export function semanticLinesFor(c,a){
  if(!sameRead(c.mails,c.artworkRead))return [];
  return (c.artworkRead.semanticRows||[]).map(r=>collectLine(c,a,r)).filter(Boolean);
}
export function semanticOrderQuantities(c){
  if(!sameRead(c.mails,c.artworkRead))return [];
  const facts=[];
  for(const row of c.artworkRead.semanticRows||[]){
    const item=row.fields?.orderQty;
    if(!item||row.review?.some(r=>r.field==='orderQty'))continue;
    const key=keyForVariant(row.sku),ref=located(c.mails,item.evidence),quantity=normalizeValue('orderQty',item.value);
    if(key&&ref&&positive(quantity))facts.push({...ref,key,value:String(quantity),ref:ref.mailId+'#semantic-'+key,origin:'semantic',confirmed:true});
  }
  return facts;
}
export function semanticProofs(line){
  const refs=new Map();
  for(const [field,ref] of [...Object.entries(line.sources),...Object.entries(line.owners)]){
    if(!ref)continue;
    const id=ref.mailId+':'+ref.start+':'+ref.end;
    if(!refs.has(id))refs.set(id,{ref,fields:[]});
    const labels=refs.get(id).fields;if(!labels.includes(field))labels.push(field);
  }
  if(line.restrictionProof){const ref=line.restrictionProof,id=ref.mailId+':'+ref.start+':'+ref.end;if(!refs.has(id))refs.set(id,{ref,fields:['sampleAction']});}
  return [...refs.values()];
}
function sampleText(line,en){
  const v=line.values,action=v.sampleAction;
  const txt=(zh,english)=>en?english:zh;
  if(action==='hold')return txt('样品作业暂缓。','Sample work is on hold.');
  if(action==='none_needed')return txt('本次无需样品。','No samples are needed for this line.');
  if(action==='pending'||line.review.some(r=>r.field==='sampleAction'))return txt('样品动作待人工核对，确认前暂缓制作和寄送。','We will check the sample instructions before making or sending samples.');
  const steps=[];
  const count=(field,noun)=>positive(v[field])?numbers(v[field])+(en?' '+noun:' 件'):'';
  const make=count('sampleMakeQty','physical samples'),send=count('sampleSendQty','physical samples'),keep=count('sampleRetainQty','physical samples'),digital=count('sampleDigitalQty','digital proofs');
  if(!action&&!line.fallbackWork)return '';
  if(line.fallbackWork)steps.push(sampleSummary(line.fallbackWork,en?'en':'zh'));
  const mixed=action==='mixed';
  if(['make_and_send','make_and_retain','make_only'].includes(action)||mixed&&make)steps.push(txt('制作'+(make||'实物样，件数待核')+'。','We will make '+(make||'physical samples, with the quantity to be confirmed')+'.'));
  if(['make_and_send','send_existing'].includes(action)||mixed&&send){
    if(action==='send_existing')steps.push(txt('从已做好样品中寄出'+(send||'实物样，件数待核')+'。','We will send '+(send||'physical samples, with the quantity to be confirmed')+' from existing stock.'));
    else steps.push(txt('寄送'+(send||'实物样，件数待核')+'。','We will send '+(send||'physical samples, with the quantity to be confirmed')+'.'));
  }
  if(action==='make_and_retain'||mixed&&keep||action==='make_and_send'&&keep)steps.push(txt('工厂留存'+(keep||'实物样，件数待核')+'。','The factory will retain '+(keep||'physical samples, with the quantity to be confirmed')+'.'));
  if((action==='make_only'||action==='make_and_retain')&&!line.restriction)steps.push(txt('实物样暂不寄出。','We will hold the physical samples at the factory.'));
  if(action==='digital_only'||mixed&&digital)steps.push(txt('发送'+(positive(v.sampleDigitalQty)?numbers(v.sampleDigitalQty)+' 份':'')+'电子校样。','We will send '+(digital||'a digital proof')+'.'));
  if(action==='digital_only')steps.push(txt('本次仅交电子样。','This is a digital-only sample.'));
  if(line.restriction){const t=sampleRestriction(line.restriction,en?'en':'zh');if(t)steps.push(t);}
  for(const f of ['sampleSpec','sampleDestination','sampleChannel','samplePacking']){
    if(v[f])steps.push(semanticLabel(f,en?'en':'zh')+' · '+v[f]+(en?'.':'。'));
  }
  return steps.join(en?' ':'');
}
export function semanticLineParts(line,lang='zh'){
  const en=lang==='en',v=line.values,txt=(zh,english)=>en?english:zh;
  const order=v.orderQty===undefined?'':txt('大货订数 '+numbers(v.orderQty)+' 只。','The order quantity is '+numbers(v.orderQty)+' cartons.');
  let bulk;
  const amount=positive(v.approvedQty)?numbers(v.approvedQty):'';
  if(releaseStatus(v.bulkStatus)){
    if(v.bulkStatus==='partial')bulk=txt('买家仅准印'+(amount?' '+amount+' 只':'部分数量，限额待核')+'，余量暂缓。','Your bulk-print release covers '+(amount?'only '+amount+' cartons':'a partial quantity that needs confirmation')+'. The balance stays on hold.');
    else bulk=txt('买家已批准大货印刷'+(amount?' '+amount+' 只':'，准印数量待核')+'。','We have recorded your bulk-print approval'+(amount?' for '+amount+' cartons':' and will confirm the release quantity')+'.');
  }else bulk=v.bulkStatus==='hold'?txt('大货暂缓，暂停排印。','Bulk printing remains on hold.'):txt('大货许可待人工核对，确认前暂缓排印。','We will confirm the bulk-print instruction before scheduling production.');
  const design=line.file?txt('使用图稿 '+line.file+'。','The artwork is '+line.file+'.'):v.artworkUse==='existing'?txt('沿用现有图稿。','We will use the existing artwork.'):v.artworkUse==='pending'||v.artworkUse==='named'?txt('本款图稿待核。','The production artwork needs confirmation.'):'';
  let factory='';
  if(['different','renamed'].includes(line.fileStatus))factory=txt('车间文件与签回参照件'+(line.fileStatus==='renamed'?'名称不同':'内容不同')+'，暂停使用这份车间件。','The factory copy is on hold because '+(line.fileStatus==='renamed'?'its name differs from':'its contents differ from')+' the approved reference.');
  else if(releaseStatus(v.bulkStatus))factory=line.fileStatus==='same'?txt('车间件与签回件一致。','The factory copy matches the approved reference.'):txt('车间件尚待核验，与签回件比对后再排印。','The factory copy still needs to be checked against the approved reference before printing.');
  const sample=sampleText(line,en);
  const pending=line.review.length?txt('待人工核对 · '+[...new Set(line.review.map(r=>semanticLabel(r.field)))].join('、')+'。','Please confirm '+[...new Set(line.review.map(r=>semanticLabel(r.field,'en')))].join(', ')+' for this item.'):'';
  return {order,bulk,design,factory,sample,pending};
}
export function semanticLineText(line,language='zh'){
  const p=semanticLineParts(line,language),sep=language==='en'?' ':'';
  return line.sku+' · '+[p.order,p.bulk,p.design,p.factory,p.sample,p.pending].filter(Boolean).join(sep);
}
export function semanticFileDetails(line,language='zh'){
  const check=line.art?.check;if(!check)return '';
  const en=language==='en',out=[(en?'Approved reference':'签回件')+' · '+check.signed.name+' · '+check.signed.digest,(en?'Factory copy':'车间件')+' · '+check.factory.name+' · '+check.factory.digest];
  if(check.preview)out.push(previewText(check.preview,language));
  return out.join('\n');
}
export function semanticCovers(a,key){return Boolean(key&&a.semanticLines?.some(line=>line.keys.has(key)));}
function sameQuote(ref,other){return ref&&other&&ref.mailId===other.mailId&&ref.start<other.end&&other.start<ref.end;}
export function semanticUsesProof(lines,proof){return lines.some(line=>semanticProofs(line).some(({ref})=>sameQuote(ref,proof)));}
export function semanticIssueCovered(lines,i){
  if(!lines.length||i.semantic||i.flag?.origin==='operator'||['conflict','revision'].includes(i.kind))return false;
  const owns=key=>lines.some(line=>line.keys.has(key));
  if(i.artwork||i.id.startsWith('hold-v:'))return i.keys.length>0&&i.keys.every(owns);
  return Boolean(i.flag&&semanticUsesProof(lines,i.flag)&&(i.releaseReview||i.id.startsWith('unread-')||i.id.startsWith('clause-')||i.id.startsWith('ai-check-')));
}
export function otherLineWork(a){
  const lines=a.semanticLines;if(!lines?.length)return a;
  const keep=r=>!(r.key&&semanticCovers(a,r.key));
  const map=source=>new Map([...(source||[])].filter(([k,v])=>!semanticCovers(a,k)&&(k!=='*'||v.origin==='operator'||!semanticUsesProof(lines,v.evidence||v))));
  return {...a,artworks:a.artworks.filter(keep),sampleLines:map(a.sampleLines),samplePermissions:map(a.samplePermissions),sampleReviews:map(a.sampleReviews),
    lineHolds:map(a.lineHolds),lineReleases:map(a.lineReleases),unassignedSampleEvidence:(a.unassignedSampleEvidence||[]).filter(ref=>!semanticUsesProof(lines,ref)),
    wholeRelease:a.wholeRelease?.origin==='operator'||!semanticUsesProof(lines,a.wholeRelease)?a.wholeRelease:null};
}

