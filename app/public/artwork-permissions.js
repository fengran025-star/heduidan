
import {instructionOwner} from './artwork.js';
import {balanceOnly,explicitSupplier} from './artwork-language.js';
import {reviewPermissions} from './permissions.js';
import {instructionParts} from './manual-instructions.js';

const wholeOrder=/\b(?:(?:entire|whole) (?:purchase )?order|all (?:the )?(?:lines|designs)|both (?:designs|lines)|either line|neither (?:line|design)|any part of (?:the|this) order|global hold)\b/i;
const directStop=/^(?:(?:please )?(?:stop|hold|pause|halt|suspend) (?:all (?:printing|production)|(?:printing|production) (?:for|on) (?:the|this|our) (?:entire|whole) order)|no (?:bulk|print|production) (?:release|permission) (?:on|for) (?:either|both) (?:lines?|designs?))\s*(?:(?:for (?:the|this|our) (?:entire|whole) order|until\b[^?!]*)\s*)?[.!]?$/i;
const cancelLine=/^(?:please )?cancel (?:its|this|that|the) (?:carton |artwork |design )?line\b/i;
export function scopeArtworkInstructions(c,flags,rows){
  if(!rows.length&&!flags.some(f=>f.kind==='production'&&f.action==='resume'&&/\.pdf\b/i.test(f.quote)))return flags;
  // Some direct order-wide stop sentences otherwise appear as an unspecific quantity change.
  if(rows.length){
    flags=[...flags];
    for(const [index,mail] of c.mails.entries()){
      for(const part of instructionParts(mail)){
        const cancelledLine=cancelLine.test(part.quote);
        const buyerGate=/^(?:please )?(?:wait for|await) (?:my|our) (?:written |final )?(?:approval|permission|release|sign[- ]off) before (?:printing|producing|running|starting (?:bulk|mass) production)\b/i.test(part.quote);
        if(!cancelledLine&&!buyerGate&&!directStop.test(part.quote))continue;
        const same=f=>f.index===index&&f.start<=part.start&&f.end>=part.end;
        if(flags.some(f=>same(f)&&(f.origin==='operator'||!cancelledLine&&f.kind==='production')))continue;
        const signal={...part,index,mailId:mail.id,label:mail.label,action:'hold',groups:['qty']};
        const owner=(cancelledLine||buyerGate)&&instructionOwner(mail,rows,signal);
        if((cancelledLine||buyerGate)&&!owner)continue;
        flags=flags.filter(f=>!same(f)||!['openChange','production','lineGroupInstruction','lineInstruction'].includes(f.kind));
        flags.push(owner?{...signal,kind:'lineInstruction',key:owner.key,cancelledLine}:{...signal,kind:'production'});
      }
    }
  }
  const events=[];
  for(const f of flags){
    if(f.origin!=='operator'&&['production','lineInstruction','samplePermission','lineGroupInstruction'].includes(f.kind)&&explicitSupplier(c.mails[f.index]))continue;
    // A hold on the balance of a quoted batch release applies to its remaining cartons.
    if(f.origin!=='operator'&&['production','lineInstruction','openChange','uncertain'].includes(f.kind)&&
       balanceOnly(f.quote)&&
       rows.some(row=>row.permit&&row.releaseLimit&&row.decision.index===f.index&&row.decision.start<=f.start&&
         f.end<=row.decision.start+row.releaseLimit.quote.length))continue;
    if(f.origin!=='operator'&&f.action!=='cancel'&&!directStop.test(f.quote)&&
       (!wholeOrder.test(f.quote)||instructionOwner(c.mails[f.index],rows,f))){
      if(['production','lineInstruction','samplePermission','slotReservation'].includes(f.kind)){
        // The artwork review resolves file identity, retired versions and files shared by several lines.
        if(['production','lineInstruction'].includes(f.kind)&&/\.pdf\b/i.test(f.quote))continue;
        const owner=rows.length&&instructionOwner(c.mails[f.index],rows,f);
        if(owner){
          if(f.action==='resume'&&['lineInstruction','production'].includes(f.kind))continue; // The current file must have its own release.
          events.push({...f,key:owner.key,kind:f.kind==='production'?'lineInstruction':f.kind,action:f.action==='verifyStop'?'hold':f.action});
          continue;
        }
      }
    }
    events.push(f);
  }
  return events;
}
export function orderPermissions(flags,total,count,variants,rows){
  const events=[...flags];
  for(const row of rows){
    const ref=row.decision;
    if(!ref||!['bulk','hold','sample'].includes(row.scope))continue;
    if(row.scope==='bulk'&&!row.permit)continue;
    const event={...ref,kind:'lineInstruction',key:row.key,action:row.scope==='bulk'?'resume':'hold',origin:'artwork',...(row.releaseLimit?{releaseLimit:row.releaseLimit}:{})};
    if(event.action==='hold'&&flags.some(f=>f.cancelledLine&&f.key===row.key&&f.index===ref.index&&ref.start<=f.start&&f.end<=ref.end))event.cancelledLine=true;
    if(row.scope==='sample')event.samplesOnly=true;
    events.push(event);
  }
  events.sort((a,b)=>a.index-b.index||a.start-b.start||Number(a.origin==='operator')-Number(b.origin==='operator'));
  const p=reviewPermissions(events,total,count,variants);
  if(p.production?.action==='hold'&&rows.length===2&&/\b(?:both|either|neither) (?:cartons?|lines?|designs?|artworks?)\b/i.test(p.production.quote)&&
     (!count.value||Number(count.value)===2)&&variants.every(v=>Number(v.value)<=0||rows.some(r=>r.key===v.key))&&
     rows.every(row=>p.lineHolds.get(row.key)?.index>p.production.index))p.production=null;
  for(const row of rows){
    const stop=p.production||p.lineHolds.get(row.key);
    if(stop){
      row.cancelledLine=Boolean(stop.cancelledLine);
      const sample=p.samplePermissions.get(row.key);
      const excludesSamples=stop.action==='cancel'||row.cancelledLine||/\b(?:no samples?|(?:including|stop|cancel|suspend|hold) (?:all |any |the )?(?:sample|proof)s?\b|(?:do not|don't) (?:make|produce|send) (?:any |the )?(?:sample|proof)s?)\b/i.test(stop.quote);
      if(excludesSamples)p.samplePermissions.delete(row.key);
      const limitedToBulk=!p.production||stop.samplesOnly||/\bbulk (?:production|print(?:ing)?|run)\b|\bkeep (?:both |the )?production (?:runs? )?on hold\b/i.test(stop.quote);
      if(!excludesSamples&&limitedToBulk&&(row.scope==='sample'||sample)){
        if(row.scope!=='sample'){row.scope='sample';row.decision=sample;}
      }else{row.scope='hold';row.decision=stop;}
      row.permit=false;row.canHandOff=false;
    }
    if(!row.canHandOff)p.lineReleases.delete(row.key);
  }
  if(p.wholeRelease&&rows.some(row=>!row.canHandOff||row.releaseLimit))p.wholeRelease=null;
  return {...p,artworks:rows};
}
