import {hasName} from './artwork.js';
import {quantityValue} from './order-semantics.js';

// Use located buyer text for draft details. An execution record must use a signed source.
export function buyerQuotes(row,fields,signs,minMail=0){
 const quotes=new Set();
 for(const field of fields){
   const entry=row.fields.get(field),decision=signs.get(field);
   if(!entry||decision&&decision.action!=='accept'||['sender','quote_missing','conflict'].includes(entry.status))continue;
   const refs=[entry.evidence[0],...(entry.alternatives||[]).map(([,evidence])=>evidence[0])].filter(Boolean);
   for(const ref of refs){
     if(ref.mail<minMail)continue;
     for(const candidate of [entry,...row.candidates.filter(c=>c.field===field)]){
       const located=candidate.located.find(r=>!r.supplier&&r.mail===ref.mail&&r.quote===ref.quote);
       if(located)quotes.add(located.quote);
     }
   }
 }
 return [...quotes];
}

export function buyerLocation(value,language='en'){
 if(typeof value!=='string')return '';
 if(language==='zh'&&/^(?:your|the) (?:own )?factory$/i.test(value.trim()))return '工厂';
 const pronouns=language==='zh'?{our:'买方的',my:'买方的',your:'工厂的',me:'买方',us:'买方'}:{our:'your',my:'your',your:'our',me:'you',us:'you'};
 return value.replace(/(?<![\w@./-])(?:our|my|your|me|us)\b(?!@|[.-]\w)/gi,word=>word===word.toUpperCase()?word:pronouns[word.toLowerCase()]);
}

const countWord={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const amountTo=/(?<![\w.\-–/])(\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:pcs\.?|pieces|samples?|units?|copies|sets?)\s+)?to\s+/gi;
const uncertain=/\b(?:might|whether|perhaps|instead|unless|if|or|suggest|proposed|once|until|pending|after|subject to|withdrawn|cancel|hold|wait|would|could (?:we|you)|not|don't|do not|how many|not yet)\b/i;

export const needsEnglish=value=>typeof value==='string'&&/[\u3400-\u9fff]/u.test(value);
function proposedRoutes(row,entry,send,others,minMail){
 const items=entry?.dispatches;
 if(!items?.length)return null;
 const route=[],quotes=new Set(),places=new Set(),unresolved={unresolved:true};
 if(items.length<2||!Number.isSafeInteger(send)||['multiple','conflict','sender','quote_missing'].includes(entry.status))return unresolved;
 for(const item of items){
   const proof=item.evidence,loc=entry.dispatchEvidence?.find(s=>s.mail===proof?.mail&&s.quote===proof?.quote);
   const place=item.destination,token=item.numberText.trim().toLowerCase();
   const count=quantityValue(token);
   if(!loc||loc.supplier||loc.mail<minMail||!place||!token||!count||count!==item.qty||!hasName(loc.quote,token)||!hasName(loc.quote,place)||
      others.some(other=>other.id!==row.id&&[other.sku,...other.aliases].some(n=>hasName(loc.quote,n))))return unresolved;
   if(uncertain.test(loc.quote))return {unresolved:true,quote:loc.quote};
   const identity=place.toLowerCase();
   if(places.has(identity))return unresolved;
   places.add(identity);quotes.add(loc.quote);route.push({count,place});
 }
 return route.reduce((sum,r)=>sum+r.count,0)===send?{route,structured:true,quotes:[...quotes],quote:[...quotes][0],total:send}:unresolved;
}

function routeIn(quote,send){
 const parts=[...quote.matchAll(amountTo)];
 if(parts.length<2)return null;
 const route=parts.map((part,i)=>{
   const start=part.index+part[0].length,end=parts[i+1]?.index??quote.length;
   const place=quote.slice(start,end).replace(/(?:[,;]\s*|\s+(?:and|then)\s+)(?:(?:please\s+)?(?:send|ship|deliver|courier|post|dispatch)\s*)?$/i,'').replace(/[.;,\s]+$/,'').trim();
   const count=countWord[part[1].toLowerCase()]??Number(part[1].replaceAll(',',''));
   return {count,place};
 });
 const total=route.reduce((n,r)=>n+r.count,0);
 if(/\d\s*(?:[-–/]\s*\d|\.\d)/.test(quote.replace(/\b[\w.-]+\.pdf\b/gi,''))||uncertain.test(quote)||route.some(r=>!Number.isSafeInteger(r.count)||r.count<=0||!r.place||r.place.length>120||/[;!?]/.test(r.place))||
    new Set(route.map(r=>r.place.toLowerCase())).size!==route.length||send!=null&&total!==send)return {quote};
 if(route.some(r=>/\s+and\s+(?:send|ship|courier|keep|hold|make)\b|[!?]|\.(?:\s+[A-Z]|$)/.test(r.place)))return {quote};
 return {route,quote,total};
}

export function deliverySplit(row,signs,send,destination,others=[]){
 if(['sampleSendQty','sampleAction','sampleDestination','samplePacking'].some(k=>signs.has(k)&&signs.get(k).action!=='accept')){
   if(signs.get('sampleDestination')?.action==='correct'&&typeof destination==='string'){
     const manual=routeIn(destination,send);
     if(manual)return manual;
   }
   return typeof destination==='string'&&/[;；]|\bbetween\b/i.test(destination)?{unresolved:true}:null;
 }
 const fields=['sampleDestination','samplePacking','sampleSendQty','sampleAction','sampleCondition'];
 const latest=Math.max(0,...fields.map(f=>row.fields.get(f)?.evidence[0]?.mail||0));
 const proposed=proposedRoutes(row,row.fields.get('sampleDestination'),send,others,latest);
 if(proposed)return proposed;
 const quotes=buyerQuotes(row,['sampleDestination','samplePacking','sampleSendQty'],signs,latest);
 const routes=[];
 for(const quote of quotes){
   const split=routeIn(quote,send);
   if(!split)continue;
   if(others.some(other=>other.id!==row.id&&[other.sku,...other.aliases].some(n=>hasName(quote,n))))return {unresolved:true};
   if(!split.route)return split;
   routes.push(split);
 }
 if(routes.length){
   const first=routes[0];return routes.every(r=>JSON.stringify(r.route)===JSON.stringify(first.route))?first:{unresolved:true};
 }
 const hasAlternatives=row.fields.get('sampleDestination')?.status==='multiple';
 const explicitSplit=quotes.some(q=>/\bsplit\b|\bbetween\b|\beach destination\b/i.test(q));
 if(hasAlternatives||typeof destination==='string'&&(/[;；]|\s(?:and|&)\s/i.test(destination)||explicitSplit)){
   return {quote:quotes.find(q=>/\bsplit|\bbetween|\beach|\band\b/i.test(q))};
 }
 return null;
}

// Exact split used on the formal slip, after the existing human signature gates.
export function signedRouting(row,signs,send,destination,products){
 if(!destination||!(send>0))return null;
 const signed=signs.get('sampleDestination');
 if(!signed||signed.action==='reject')return null;
 const split=deliverySplit(row,new Map(),send,destination,products);
 if(signed.action==='correct'){
   const manual=routeIn(String(destination),send);
   if(manual)return manual;
   return /[;；]|\bbetween\b/i.test(destination)||split&&/\s(?:and|&)\s/i.test(destination)?{unresolved:true}:null;
 }
 if(!split)return null;
 if(!split.route)return {unresolved:true};
 if(split.structured&&(!signed.splitVerified||!split.quotes.every(q=>signed.source?.quote===q)))return {unresolved:true};
 const evidence=[signed,signs.get('samplePacking')].some(d=>d?.action==='accept'&&d.source?.quote===split.quote);
 return evidence?split:{unresolved:true};
}

export function confirmationDetails(row,field,issue,signs,get){
 if(signs.get(field)?.action==='correct')return [];
 const messages=[];
 const printQuotes=buyerQuotes(row,[field,'bulkStatus','bulkCondition','approvedQty'],signs);
 const printQuestion=/印刷|开印|开机|准印|首批|排印|排产|批量|印数|生产数量/u.test(issue);
 const printEdited=['approvedQty','bulkStatus'].some(f=>signs.has(f)&&signs.get(f).action!=='accept');
 if(!printEdited&&(printQuestion||['pending','hold'].includes(get('bulkStatus')))){
   const quote=printQuotes.find(q=>/\b(?:print|press|printing|run)\b/i.test(q)&&/\b(?:whether|or|double.check|confirm|wait|settle|decide)\b/i.test(q)&&/\d/.test(q));
   if(quote){
     const choices=quote.match(/(?<![\w.-])(\d[\d,]*)(?:\s+(?:cartons?|units?|boxes|pcs))?\s+or\s+(?:[a-z]+\s+){0,4}(\d[\d,]*)(?![\w.-])/i);
     const anotherUnit=choices&&/^\s*(?:%|mm\b|cm\b|oz\b|g\b|grams?\b|pounds?\b|days?\b|colou?rs?\b|samples?\b)/i.test(quote.slice(choices.index+choices[0].length));
     if(choices&&!anotherUnit)messages.push('Should the final print quantity for '+row.sku+' be '+choices[1]+' or '+choices[2]+' cartons?');
     else if(printQuestion)messages.push('What final print quantity should we record for '+row.sku+'? You wrote: “'+quote+'”');
   }
 }
 const sample=buyerQuotes(row,[field,'samplePacking','sampleCondition','sampleDestination','sampleAction','sampleMakeQty'],signs)
   .find(q=>/\b(?:between|how many|split|allocate|allocation|distribution|divide)\b/i.test(q)&&/\b(?:samples?|mockups?|office|store|go to|send|courier|parcel|freight)\b/i.test(q)&&/\b(?:how many|confirm|decide|pending|wait|not yet)\b/i.test(q));
 const splitQuestion=/分配|分寄|分别|分给|各(?:几|要|收|送|多少)|拆分|各地/u.test(issue);
 const routeEdited=['sampleDestination','sampleSendQty','sampleMakeQty','sampleAction'].some(f=>signs.has(f)&&signs.get(f).action!=='accept');
 if(!routeEdited&&(sample||splitQuestion)){
   const count=get('sampleMakeQty'),destination=get('sampleDestination');
   const between=sample?.match(/\bbetween\s+([^,;.?!]+?\band\b[^,;.?!]+?)(?=\s*[.,;?!]|$)/i)?.[1];
   const places=between||destination;
   if(sample||places){
     messages.push('How many '+(count>0?'of the '+count+' samples':'samples')+' should go to each destination'+(places&&!needsEnglish(places)?' ('+buyerLocation(places)+')':'')+'?'+(!between&&sample&&!needsEnglish(sample)?' You wrote: “'+sample+'”':''));
   }
 }
 return messages;
}
