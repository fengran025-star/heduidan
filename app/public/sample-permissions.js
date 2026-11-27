import {artworkFiles,currentMailSpans,hasName,instructionOwner,locateArtworkEvidence,sameRead} from './artwork.js';
import {declaredIdentities,explicitSupplier,hasPrintWork,isRestricted} from './artwork-language.js';
import {clauseRole,keyForVariant} from './extract.js';
import {sampleChange,sampleRestriction} from './sample-work.js';

const allLines=/\b(?:(?:the |this |our )?(?:entire|whole) (?:order|PO)|all (?:work|samples|lines|styles|SKUs)|both (?:lines|styles|SKUs))\b/i;
const newVersion=/\b(?:replac\w*|retir\w*|revis\w*|supersed\w*|updated|new copy|overwrit\w*)\b/i;
const obsolete=/\b(?:retired|superseded|obsolete|discarded|do not use|old version)\b/i;
const after=(a,b)=>a&&b&&(a.index>b.index||a.index===b.index&&a.start>b.start);
const paragraphBreak=/\r?\n[ \t]*\r?\n/;
const sampleTopic=/\b(?:samples?|mock[- ]?ups?|dumm(?:y|ies)|prototypes?|folded (?:cartons?|boxes)|(?:physical|printed|digital|electronic|soft|paper|PDF) proofs?)\b/i;
const runHold=/\b(?:take|keep|leave|pull|remove)\b[^.!?;]{0,85}\boff (?:the |our |your )?(?:press|print|production)(?: schedule| sheet| run)?\b|\b(?:run|production|printing|presswork|job)\b[^.!?;]{0,20}\b(?:can wait|must wait|will wait|should wait|on hold|remains? paused|is paused|is suspended)\b/i;
const lineNoun='(?:cartons?|boxes|sleeves?|trays?|packaging|runs?|styles?|lines?|jobs?)';
const title="[A-Z][\\p{L}\\d'-]*(?:[ \\t]+[A-Z][\\p{L}\\d'-]*){0,4}";
const productTitle=new RegExp('\\b('+title+')\\s+'+lineNoun+'\\b','gu');
const productHeading=new RegExp('^(?:(?:For|Regarding|About|On) (?:the )?('+title+')\\s*[:,]|('+title+')\\s*[:—])','u');
const genericTitle=/^(?:(?:the|our|your|a|an|all|both|each|one|two|three|four|sample|physical|folded|press|print|bulk|production|factory|date|from|to|cc|sent|subject|regards|thanks|please|hello|dear|re|commercial|retail|full|entire|first|second|either|this|that|next|previous|current|final|SKU|PO|PDF|artwork|file)\s*)+$/i;
const cleanName=s=>s?.replace(/^(?:(?:The|Our|Your|For|Regarding|About|Of|On|Both|Please|Use)\s+)+/,'').trim();
const namesOf=row=>[row.sku,...(row.aliases||[])];
const namesIn=(rows,text)=>rows.filter(r=>r.key!=='*'&&namesOf(r).some(n=>hasName(text,n)));
const sameParagraph=(mail,a,b)=>a.index===b.index&&!paragraphBreak.test(mail.text.slice(Math.min(a.end,b.end),Math.max(a.start,b.start)));

function sampleSupplier(mail,index){
  if(explicitSupplier(mail))return true;
  const authored=currentMailSpans(mail,index).map(r=>r.quote).join(' ');
  return /\b(?:we(?:['’]ve| have)? got|we have) (?:time|space|capacity) (?:on|at) (?:our|the) (?:sample table|sample bench|press)\b/i.test(authored)&&
    /\b(?:if you (?:need|want|would like)|would (?:that|this) work|does (?:that|this) work)\b/i.test(authored);
}

function sampleIdentities(rows,variants,permissions,spans,discover){
  const known=[...rows];
  function add(name,aliases=[]){
    name=cleanName(name);
    if(!name||!keyForVariant(name)||genericTitle.test(name))return;
    const candidates=[name,...aliases].filter(Boolean),keys=candidates.map(keyForVariant);
    const found=known.find(r=>namesOf(r).some(n=>keys.includes(keyForVariant(n))));
    if(found){
      if(!rows.includes(found)){
        if(found.sku===found.sku.toLowerCase()&&keyForVariant(name)===found.key)found.sku=name;
        found.aliases=[...new Set([...(found.aliases||[]),...candidates].filter(n=>keyForVariant(n)!==found.key))];
      }
      return;
    }
    known.push({key:keyForVariant(name),sku:name,aliases:aliases.filter(n=>keyForVariant(n)!==keyForVariant(name)),active:''});
  }
  for(const v of variants)add(v.key.slice(2));
  for(const key of [...permissions.samplePermissions.keys(),...permissions.lineHolds.keys(),...permissions.lineReleases.keys()]){
    if(key.startsWith('v:'))add(key.slice(2));
  }
  if(discover){
    for(const {primary,aliases} of declaredIdentities(spans)){
      const names=[primary,...aliases];
      add(names.find(n=>/\p{Ll}/u.test(n))||primary,names);
    }
    for(const {quote} of spans){
      for(const match of quote.matchAll(productTitle))add(match[1]);
      const heading=productHeading.exec(quote);
      if(heading)add(heading[1]||heading[2]);
    }
  }
  return known;
}

function checkedHints(c,known,suppliers){
  if(!sameRead(c.mails,c.artworkRead)||!Array.isArray(c.artworkRead.sampleInstructions))return [];
  const hints=[];
  for(const h of c.artworkRead.sampleInstructions){
    if(typeof h?.sku!=='string')continue;
    const owner=locateArtworkEvidence(c.mails,h.ownerEvidence),evidence=locateArtworkEvidence(c.mails,h.evidence);
    if(!owner||!evidence||suppliers.has(owner.index)||!sameParagraph(c.mails[owner.index],owner,evidence))continue;
    let row=known.find(r=>namesOf(r).some(n=>keyForVariant(n)===keyForVariant(h.sku)));
    if(!hasName(owner.quote,h.sku)&&!row?.aliases?.some(n=>hasName(owner.quote,n)))continue;
    if(!row){
      const key=keyForVariant(h.sku);if(!key||genericTitle.test(h.sku))continue;
      row={key,sku:h.sku,active:''};known.push(row);
    }
    hints.push({row,owner,evidence});
  }
  return hints;
}

function paragraphOwner(mail,ref,parts,known,hints){
  const named=namesIn(known,ref.quote);
  if(named.length)return named.length===1?{row:named[0],owner:ref}:null;
  const hintsHere=hints.filter(h=>h.evidence.index===ref.index&&h.evidence.start<ref.end&&ref.start<h.evidence.end);
  const paragraph=parts.filter(p=>sameParagraph(mail,p,ref)&&namesIn(known,p.quote).length);
  const anchor=paragraph.filter(p=>p.start<ref.start).at(-1)||paragraph[0];
  if(anchor){
    const candidates=namesIn(known,anchor.quote);
    if(candidates.length===1)return {row:candidates[0],owner:anchor};
    return null;
  }
  if(hintsHere.length===1)return hintsHere[0];
  const row=instructionOwner(mail,known,ref);
  return row?{row,owner:null}:null;
}

function isPrintHold(ref){
  return ref?.quote&&(runHold.test(ref.quote)||isRestricted(ref.quote)&&hasPrintWork(ref.quote))&&
    !['physical','digital','dispatchReferenced'].includes(sampleChange(ref.quote)?.kind);
}
export function samplePrintHold(row,permissions){
  // A synthetic line hold can point to an earlier positive sample instruction. It is not a buyer's print stop.
  return [row.sampleBulkHold,permissions.lineHolds.get(row.key),permissions.production].find(isPrintHold);
}

function sampleParts(mail,index){
  const refs=[];
  for(const p of currentMailSpans(mail,index)){
    // A conditional request and a quotation remain intact. Split contrasting actions at their own offsets.
    const historical=clauseRole(p.quote)==='history'||/^["“]/.test(p.quote);
    if(historical)continue;
    const pieces=/^(?:if|once|unless|when|after)\b/i.test(p.quote)?[p.quote]:p.quote.split(/,\s*(?:but|however|whereas|while)\s+|\s+(?:but|whereas)\s+|(?:,\s*|\s+and\s+)(?=(?:(?:just|please) )?(?:do not|don['’]t|hold|pause|keep|leave|retain|store)\b)/i);
    let from=0;
    for(const piece of pieces){
      const quote=piece.trim();if(!quote)continue;
      const offset=p.quote.indexOf(quote,from);from=offset+quote.length;
      const previous=refs.at(-1),start=p.start+offset;
      const previousStart=previous&&!/\n\s*\n/.test(mail.text.slice(previous.end,start))?previous.start:null;
      refs.push({index,mailId:mail.id,label:mail.label,quote,start,end:p.start+from,previousStart,...(pieces.length>1?{sentence:p}:{})});
    }
  }
  return refs;
}

function appliesToFile(row,ref,files){
  if(!row.active)return !files.length;
  if(files.length&&(!files.includes(row.active)||files.length!==1))return false;
  if(row.current&&after(row.current,ref)&&(!files.length||newVersion.test(row.current.quote)))return false;
  return !obsolete.test(ref.quote);
}

function assignWork(state,change,ref){
  if(change.kind==='reference'&&state)return state;
  if(change.kind==='dispatchReferenced'){
    const previous=[state?.evidence,state?.quantityEvidence].some(p=>p&&p.index===ref.index&&p.start===ref.previousStart);
    if(!previous||!['physical','inventory'].includes(state.kind))return state;
    const quantity=change.quantity||state.quantity,existing=state.kind==='inventory'||state.existing;
    if(!quantity||existing&&state.quantity&&quantity>state.quantity)return {kind:'defer',evidence:ref};
    return {...state,...change,kind:'physical',quantity,send:true,make:!existing&&state.make,existing,
      ...(state.make&&state.quantity!==quantity?{makeQuantity:state.quantity,sendQuantity:quantity}:{}),
      folded:state.folded||change.folded,board:state.board||change.board,courier:state.courier||change.courier,
      deliveryHeld:false,restriction:null,evidence:ref,sourceEvidence:state.evidence};
  }
  if(change.kind==='reviseCount'){
    if(state?.kind!=='physical')return state;
    if(state.makeQuantity&&state.sendQuantity)return {kind:'defer',evidence:ref};
    return {...state,quantity:change.quantity,quantityEvidence:ref};
  }
  if(change.kind==='physical'&&change.send&&!change.make&&change.quantity&&state?.kind==='physical'&&state.make&&state.quantity&&
     /\bof (?:those|these|them|the (?:existing |folded )?samples?)\b/i.test(ref.quote)){
    return {...change,make:true,makeQuantity:state.makeQuantity||state.quantity,sendQuantity:change.quantity,
      folded:state.folded||change.folded,board:state.board||change.board,evidence:ref,makeEvidence:state.evidence};
  }
  if(change.kind==='physical'&&change.send&&!change.quantity&&state?.kind==='physical'&&
     /\b(?:those|these|the same|the existing) (?:folded |physical )?(?:samples?|mock[- ]?ups?)\b/i.test(ref.quote)&&
     !/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|some|each|per|\d+)\b/i.test(ref.quote)){
    return {...change,quantity:state.quantity,folded:state.folded||change.folded,board:state.board||change.board,evidence:ref,quantityEvidence:state.quantityEvidence||state.evidence};
  }
  if(change.kind==='stopSend'&&state?.kind==='physical'&&state.make){
    const sameInstruction=change.retain&&!state.send&&ref.sentence&&ref.sentence===state.evidence?.sentence;
    return {...state,quantity:state.makeQuantity||state.quantity,makeQuantity:null,sendQuantity:null,send:false,courier:false,
      deliveryHeld:true,retain:state.retain||change.retain,retainLocation:change.retainLocation||state.retainLocation||'',
      restriction:sameInstruction?ref.sentence:ref};
  }
  if(change.kind==='physical'&&change.send&&!change.make&&state?.kind==='physical'&&state.make&&
    /\b(?:previously (?:approved|agreed)|we agreed|already (?:approved|requested)|the same samples)\b/i.test(ref.quote)&&change.quantity===state.quantity){
    return {...change,make:true,folded:state.folded||change.folded,board:state.board||change.board,evidence:ref,makeEvidence:state.evidence};
  }
  if(change.kind==='stopPhysical'&&state?.kind==='digital')return {...state,restriction:ref};
  return {...change,evidence:ref};
}

// Resolve each buyer's sample instructions independently from the production release. Rebuild from
// source mail so imported orders and later cancellations use the same chronology as new orders.
export function reconcileSamples(c,rows,variants,permissions){
  permissions.sampleReviews=new Map();
  permissions.sampleLines=new Map();
  permissions.unassignedSampleEvidence=[];
  const suppliers=new Set(c.mails.flatMap((m,i)=>sampleSupplier(m,i)?[i]:[]));
  const spans=c.mails.flatMap(currentMailSpans);
  const hasSamples=spans.some(p=>!suppliers.has(p.index)&&sampleTopic.test(p.quote));
  const fileless=hasSamples&&!spans.some(p=>artworkFiles(p.quote).length);
  for(const [key,event] of permissions.samplePermissions)if(suppliers.has(event.index)&&event.origin!=='operator')permissions.samplePermissions.delete(key);
  const known=sampleIdentities(rows,variants,permissions,spans,fileless);
  const hints=checkedHints(c,known,suppliers);
  const multiple=spans.some(p=>/\b(?:two|three|four|both|multiple|several) (?:separate |different )?(?:lines|SKUs|styles|designs)\b/i.test(p.quote));
  if(!known.length&&!multiple)known.push({key:'*',sku:'本单',active:''});
  if((known.length>1||multiple)&&permissions.samplePermissions.get('*')?.origin!=='operator')permissions.samplePermissions.delete('*');
  const states=new Map(),owners=new Map(),printStops=new Map();
  for(const [index,mail] of c.mails.entries()){
    if(suppliers.has(index))continue;
    const parts=sampleParts(mail,index);
    for(const ref of parts){
      const change=sampleChange(ref.quote);
      const printHold=fileless&&runHold.test(ref.quote)&&!/[?]|\b(?:if|unless|might|would|proposed|suggested|last order)\b/i.test(ref.quote);
      if(!change&&!printHold)continue;
      const files=artworkFiles(ref.quote);
      if(known.length===1&&known[0].key==='*'&&files.length&&change?.kind!=='defer')continue;
      const named=ref.quote.match(/^(?:for|regarding) (?:the )?([^,:;.?!\n]{1,50})\s*[:,]/i)||
        ref.quote.match(/\bfor (?:SKU )?([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,3})(?=\s|[.,;?!]|$)/);
      const unknownName=named&&!known.some(r=>namesOf(r).some(n=>hasName(named[1],n)));
      const attached=paragraphOwner(mail,ref,parts,known,hints);
      const stop=change?.kind.startsWith('stop');
      const globalStop=(stop||printHold)&&allLines.test(ref.quote)&&!namesIn(known,ref.quote).length;
      const targets=unknownName?[]:globalStop?known:attached?[attached.row]:known.length===1&&!multiple?known:[];
      if(globalStop&&(change?.kind==='stop'||change?.kind==='stopPhysical'))permissions.unassignedSampleEvidence=[];
      if(!targets.length&&(known.length>1||multiple)&&change?.kind==='physical'&&permissions.unassignedSampleEvidence.length<6){
        permissions.unassignedSampleEvidence.push(ref);
      }
      if(attached&&targets.length===1&&change?.kind==='physical'&&change.quantity&&permissions.unassignedSampleEvidence.length){
        const matches=permissions.unassignedSampleEvidence.filter(p=>{
          const prior=sampleChange(p.quote);
          return prior?.quantity===change.quantity&&prior.make===change.make&&prior.send===change.send;
        });
        if(matches.length===1)permissions.unassignedSampleEvidence=permissions.unassignedSampleEvidence.filter(p=>p!==matches[0]);
      }
      for(const row of targets){
        if(attached?.owner)owners.set(row.key,attached.owner);
        if(printHold)printStops.set(row.key,ref);
        if(!change)continue;
        if(!stop&&!appliesToFile(row,ref,files)&&!(change.kind==='defer'&&!row.active))continue;
        if(stop&&files.length&&row.active&&!files.includes(row.active))continue;
        if(!stop&&row.retired&&!row.active)continue;
        states.set(row.key,assignWork(states.get(row.key),change,ref));
      }
    }
  }
  for(const target of known){
    const work=states.get(target.key);
    const row=rows.includes(target)?target:null;
    let line=permissions.lineHolds.get(target.key);
    const release=permissions.lineReleases.get(target.key)||permissions.wholeRelease;
    const print=printStops.get(target.key),global=permissions.production;
    if(print&&(!line||line.origin!=='operator'&&after(print,line))&&(!release||after(print,release))){
      line={...print,kind:'lineInstruction',key:target.key,action:'hold',groups:['qty']};
      permissions.lineHolds.set(target.key,line);
      permissions.lineReleases.delete(target.key);
    }
    if(hasSamples&&(work||line||fileless)&&target.key!=='*'){
      const buyerRef=ref=>ref&&!suppliers.has(ref.index)?ref:null;
      const holds=[buyerRef(line),buyerRef(global)].filter(r=>r&&(r.cancelledLine||r.action==='cancel'||isPrintHold(r)||!r.samplesOnly&&!sampleTopic.test(r.quote)));
      const hold=holds.reduce((newer,r)=>!newer||after(r,newer)?r:newer,null);
      const allow=buyerRef(release);
      const bulkStatus=hold?(hold.cancelledLine||hold.action==='cancel'?'cancelled':'hold'):allow?'released':'pending';
      permissions.sampleLines.set(target.key,{key:target.key,sku:target.sku,aliases:target.aliases||[],ownerEvidence:owners.get(target.key)||null,
        bulkStatus,bulkEvidence:hold||allow||null,work:null});
    }
    if(row?.source==='operator'||line?.origin==='operator'||global?.origin==='operator')continue;
    const current=permissions.samplePermissions.get(target.key);
    if(current&&row&&current.origin!=='operator'&&!appliesToFile(row,current,artworkFiles(current.quote))){
      permissions.samplePermissions.delete(target.key);
    }
    if(!work)continue;
    const stops=[global,line].filter(Boolean);
    const barred=row?.cancelledLine||stops.some(s=>s.action==='cancel'||s.cancelledLine||
      after(s,work.evidence)&&sampleChange(s.quote)?.kind==='stop');
    const unassigned=permissions.samplePermissions.get('*');
    if(unassigned&&unassigned.index===work.evidence.index&&unassigned.start===work.evidence.start)permissions.samplePermissions.delete('*');
    if(work.kind==='digital'){
      if(row?.active&&!row.permit&&!barred){
        row.scope='sample';row.decision=work.evidence;row.sampleMedium='digital';row.sampleEmail=work.email;row.sampleBulkHold=line||global;
        permissions.samplePermissions.set(target.key,{...work.evidence,kind:'samplePermission',key:target.key,groups:['qty']});
      }else if(!barred&&!row?.active&&!artworkFiles(work.evidence.quote).length){
        const entry={...work.evidence,kind:'samplePermission',key:target.key,sku:target.sku,groups:['qty'],work};
        permissions.samplePermissions.set(target.key,entry);
        const sampleLine=permissions.sampleLines.get(target.key);
        if(sampleLine){sampleLine.work=work;sampleLine.evidence=work.evidence;}
      }else if(current&&!after(current,work.evidence))permissions.samplePermissions.delete(target.key);
      continue;
    }
    if(barred||work.kind!=='physical'){
      if(work.kind==='reference'&&!barred&&current&&current.index!==work.evidence.index)continue;
      permissions.samplePermissions.delete(target.key);
      if(sampleRestriction(work.kind)){
        const candidates=artworkFiles(work.evidence.quote);
        const review={key:target.key,sku:target.sku,kind:work.kind,evidence:work.evidence,file:candidates.length===1?candidates[0]:''};
        permissions.sampleReviews.set(target.key,review);
        if(row)row.sampleReview=review;
      }
      if(row?.scope==='sample'&&!(work.kind==='stopPhysical'&&row.decision&&/\b(?:PDF|digital|electronic) proof\b/i.test(row.decision.quote))){
        row.scope=['inventory','reference','defer','completed'].includes(work.kind)?'verify':'hold';
        row.permit=false;row.canHandOff=false;row.decision=barred?stops.find(s=>s.action==='cancel')||row.decision:work.evidence;
      }
      continue;
    }
    if(row?.permit&&after(row.decision,work.evidence))continue; // A later production release supersedes the sample stage.
    const latest=after(work.quantityEvidence,work.evidence)?work.quantityEvidence:work.evidence;
    const effective=work.restriction&&!after(latest,work.restriction)?work.restriction:latest;
    const entry={...effective,kind:'samplePermission',key:target.key,sku:target.sku,groups:['qty'],work};
    permissions.samplePermissions.set(target.key,entry);
    const sampleLine=permissions.sampleLines.get(target.key);
    if(sampleLine){sampleLine.work=work;sampleLine.evidence=effective;}
    if(row){
      row.sampleWork=work;
      if(!row.permit&&row.active){
        row.sampleBulkHold=line||global||(row.scope==='hold'?row.decision:null);
        row.scope='sample';row.decision=effective;
        if(effective!==work.evidence&&row.current?.quote===work.evidence.quote)row.supersededSampleEvidence=true;
      }
    }
  }
  if(permissions.production?.action==='cancel')permissions.unassignedSampleEvidence=[];
}
