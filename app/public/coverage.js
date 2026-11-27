import {clauseRole,sourceParts} from './extract.js';
import {explicitSupplier} from './artwork-language.js';

const approval=/\b(?:sign(?:ed|ing|ature|atures)?|initials?|approv(?:al|ed|e)|sign[- ]off|clearance|release|permission|go[- ]ahead)\b/i;
const condition=/\b(?:only (?:when|once|after|if)|not until|until|unless|pending|await(?:ing)?|subject to|before (?:we|you|it) can|once .{0,35}(?:return|receiv|sign)|wait(?:ing)? for)\b/i;
const routine=/^(?:(?:hi|hello|dear|good (?:morning|afternoon|evening))\b.{0,45}|(?:thanks|thank you|many thanks|best(?: regards)?|kind regards|cheers|regards)\b.{0,32}|(?:all|the|our|other|everything|quantities|nothing|no other)\b.{0,72}(?:unchanged|the same|as agreed|as booked|no changes?)\.?)$/i;
const administrative=/\b(?:office address|receiving desk|contact (?:details|number)|phone number|accounts? team|billing address|invoice address|email address)\b/i;
const significant=part=>/[A-Za-z]{2,}/.test(part.quote)&&part.quote.trim().split(/\s+/).length>=5;
const overlaps=(part,f)=>part.start<f.end&&part.end>f.start;
export function checkImpact(quote){
  const quoteOnly=/\b(?:for (?:a |our )?(?:costing|budgeting|pricing) (?:exercise|purposes?)|price (?:tiers?|breaks?|ladder)|cost estimate only|solely for (?:pricing|comparison))\b/i;
  const restriction=/\b(?:do not|don['’]t|not (?:yet|approved|signed|cleared|released|to|authori[sz]ed)|has not|have not|hasn['’]t|haven['’]t|yet to|in draft|still a draft|provisional|tentative|unresolved|unconfirmed|reconcile|on hold|hold off|hold (?:the|all|dispatch|shipment|production)|withdraw|strike|pause|stop|withhold|off the (?:press|schedule)|off press|keep .{0,30}idle|fallen through|clarify|which .{0,30}(?:applies|approved|should we use))\b/i;
  if(quoteOnly.test(quote)&&!/\b(?:withdraw|strike|stop (?:the|production)|do not (?:print|produce))\b/i.test(quote))return 'note';
  return condition.test(quote)||restriction.test(quote)?'review':'note';
}

export function unreadCoverage(mail,index,interpreted=mail.flags){
  if(explicitSupplier(mail))return null;
  const parts=sourceParts(mail.text);
  const useful=parts.filter(p=>significant(p)&&!routine.test(p.quote)&&clauseRole(p.quote)!=='history');
  const dedicated=f=>['production','lineInstruction','lineGroupInstruction','dispatchInstruction','openChange','unparsed','confirmExisting','quantityDelta','variantRename'].includes(f.kind);
  const hasReading=p=>interpreted.some(f=>(dedicated(f)||f.origin==='operator')&&overlaps(p,f));
  const guarded=useful.find(p=>condition.test(p.quote)&&approval.test(p.quote)&&!hasReading(p));
  if(guarded){
    return {...guarded,kind:'coverage',release:true,groups:[]};
  }
  const actionCue=/\b(?:stop|suspend|pause|halt|stall|shelve|freeze)\s+(?:the |all |our |this )?(?:work|press|production|printing|run)|\b(?:do not|don['’]t|must not|cannot)\s+(?:restart|put|start|run|print|ship|dispatch)|\b(?:permission|approval|release|go[- ]ahead) (?:for|to) (?:print|produce|ship|dispatch)|\b(?:stay|remain|keep)\b.{0,35}\b(?:off press|off the press|on hold|stopped|suspended)|\b(?:halt|standstill|on standby|hold off|press idle|work suspended)\b/i;
  const instruction=useful.find(p=>actionCue.test(p.quote)&&!hasReading(p)&&!/\b(?:do not|don['’]t|no need to) (?:stop|pause|hold|suspend|wait)\b/i.test(p.quote));
  if(instruction)return {...instruction,kind:'coverage',release:true,groups:[]};
  if(!index||mail.facts.length||interpreted.some(f=>f.kind!=='history'))return null;
  const novel=useful.find(p=>!administrative.test(p.quote)&&clauseRole(p.quote)==='current'&&!/\b(?:remains? the same|stay(?:s)? the same|unchanged|as before|as ordered|as booked)\b/i.test(p.quote));
  return novel?{...novel,kind:'coverage',release:false,groups:[]}:null;
}

export function checkSpan(text,quote){
  const parts=sourceParts(text),matches=[];
  for(let i=text.indexOf(quote);i>=0;i=text.indexOf(quote,i+1)){
    const end=i+quote.length,spans=parts.filter(p=>p.start<end&&p.end>i);
    if(!spans.length||spans[0].start>i||spans.at(-1).end<end||spans.some(p=>clauseRole(p.quote)==='history'))continue;
    const join=/^[\s,;:.!?，；。！？]*(?:(?:and|but|whereas|while|plus|along with|as well as)[\s,;:.!?，；。！？]+)?$/i;
    const isContinuous=spans.every((p,n)=>!n||join.test(text.slice(spans[n-1].end,p.start)));
    if(isContinuous)matches.push({start:i,end});
  }
  return matches.length===1?matches[0]:null;
}
