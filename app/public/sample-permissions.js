import {artworkFiles,currentMailSpans,hasName,instructionOwner} from './artwork.js';
import {explicitSupplier,hasPrintWork,isRestricted} from './artwork-language.js';
import {clauseRole} from './extract.js';
import {sampleChange,sampleRestriction} from './sample-work.js';

const allLines=/\b(?:(?:the |this |our )?(?:entire|whole) (?:order|PO)|all (?:work|samples|lines|styles|SKUs)|both (?:lines|styles|SKUs))\b/i;
const newVersion=/\b(?:replac\w*|retir\w*|revis\w*|supersed\w*|updated|new copy|overwrit\w*)\b/i;
const obsolete=/\b(?:retired|superseded|obsolete|discarded|do not use|old version)\b/i;
const after=(a,b)=>a&&b&&(a.index>b.index||a.index===b.index&&a.start>b.start);

export function samplePrintHold(row,permissions){
  // A synthetic line hold can point to an earlier positive sample instruction. It is not a buyer's print stop.
  return [row.sampleBulkHold,permissions.lineHolds.get(row.key),permissions.production].find(ref=>
    ref?.quote&&isRestricted(ref.quote)&&hasPrintWork(ref.quote)&&
    !['physical','digital','dispatchReferenced'].includes(sampleChange(ref.quote)?.kind));
}

function sampleParts(mail,index){
  const refs=[];
  for(const p of currentMailSpans(mail,index)){
    // A conditional request and a quotation remain intact. Split contrasting actions at their own offsets.
    const historical=clauseRole(p.quote)==='history'||/^["“]/.test(p.quote);
    if(historical)continue;
    const pieces=/^(?:if|once|unless|when|after)\b/i.test(p.quote)?[p.quote]:p.quote.split(/,\s*(?:but|however|whereas|while)\s+|\s+(?:but|whereas)\s+|(?:,\s*|\s+and\s+)(?=(?:(?:just|please) )?(?:do not|don['’]t|hold|pause|keep)\b)/i);
    let from=0;
    for(const piece of pieces){
      const quote=piece.trim();if(!quote)continue;
      const offset=p.quote.indexOf(quote,from);from=offset+quote.length;
      const previous=refs.at(-1),start=p.start+offset;
      const previousStart=previous&&!/\n\s*\n/.test(mail.text.slice(previous.end,start))?previous.start:null;
      refs.push({index,mailId:mail.id,label:mail.label,quote,start,end:p.start+from,previousStart});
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
    return {...state,quantity:state.makeQuantity||state.quantity,makeQuantity:null,sendQuantity:null,send:false,courier:false,
      deliveryHeld:true,retain:state.retain||change.retain,restriction:ref};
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
  const known=[...rows];
  for(const v of variants)if(!known.some(r=>r.key===v.key))known.push({key:v.key,sku:v.key.slice(2),active:''});
  for(const key of permissions.samplePermissions.keys()){
    if(key.startsWith('v:')&&!known.some(r=>r.key===key))known.push({key,sku:key.slice(2),active:''});
  }
  if(!known.length)known.push({key:'*',sku:'本单',active:''});
  const states=new Map();
  for(const [index,mail] of c.mails.entries()){
    if(explicitSupplier(mail))continue;
    for(const ref of sampleParts(mail,index)){
      const change=sampleChange(ref.quote);
      if(!change)continue;
      const files=artworkFiles(ref.quote);
      if(known.length===1&&known[0].key==='*'&&files.length&&change.kind!=='defer')continue;
      const named=ref.quote.match(/^(?:for|regarding) (?:the )?([^,:;.?!\n]{1,50})\s*[:,]/i)||
        ref.quote.match(/\bfor (?:SKU )?([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,3})(?=\s|[.,;?!]|$)/);
      if(named&&!known.some(r=>[r.sku,...(r.aliases||[])].some(n=>hasName(named[1],n))))continue;
      const owner=instructionOwner(mail,known,ref);
      const stop=change.kind.startsWith('stop');
      const globalStop=stop&&!owner&&allLines.test(ref.quote);
      const targets=globalStop?known:owner?[owner]:known.length===1?known:[];
      for(const row of targets){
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
    const line=permissions.lineHolds.get(target.key),global=permissions.production;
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
    const effective=work.restriction||latest;
    const entry={...effective,kind:'samplePermission',key:target.key,sku:target.sku,groups:['qty'],work};
    permissions.samplePermissions.set(target.key,entry);
    if(row){
      row.sampleWork=work;
      if(!row.permit&&row.active){
        row.sampleBulkHold=line||global||(row.scope==='hold'?row.decision:null);
        row.scope='sample';row.decision=effective;
        if(effective!==work.evidence&&row.current?.quote===work.evidence.quote)row.supersededSampleEvidence=true;
      }
    }
  }
}
