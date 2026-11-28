import {colors} from './catalog.js';
import {forwardedSections} from './mail-boundary.js';
import {acceptedRun,capacityOffer,explicitSupplier,pressStatusOnly,sampleOffer} from './artwork-language.js';

const N=String.raw`(?<![\w.,$€£+-])(?:\d{1,3}(?:,\d{3})+|\d+)(?!\w|,\d|\.\d)`;
const Q=String.raw`(${N})(?:\s+(dozen))?`;
const units=String.raw`(?:folding\s+cartons?|cartons?|boxes|units?|pieces?|pcs)\b`;
const named=String.raw`[A-Za-z][A-Za-z0-9_-]{0,30}`;
const color=Object.keys(colors).sort((a,b)=>b.length-a.length).join('|');
const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8};
const smallNumbers={...numbers,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const tens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const scales={thousand:1000,million:1000000};
const numberWord=Object.keys({...smallNumbers,...tens,...scales,hundred:100}).join('|');
const spelledNumber=new RegExp(String.raw`\b(?:a(?=\s+(?:hundred|thousand|million)\b)|${numberWord})(?:(?:[ -]+(?:and\s+)?)(?:${numberWord})\b)*\b`,'gi');
const month='Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const datePattern=new RegExp(String.raw`\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:${month})(?:\s*,?\s+\d{4})?|(?:${month})\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\b`,'gi');
const stopNames=new Set(('hi dear the there all for at of from to with no in on by order total final ours our your each and or per of need units unit pcs pieces piece boxes box carton cartons production saleable finished printed folding copies dozen designs artwork artworks versions version design quantity qty gsm sbs fbb gc1 cm mm in inch inches pt x both plant weeks working days months percent last first revised later reference extra approved additional on sale sets trays trays per sku').split(' '));
for(const word of ('split breakdown allocation distribution overall remainder balance sample samples proof proofs dummy dummies mock-up please now confirmed confirmation confirming note update correction revision amendment recap summary finalised finalized signed issued booking release po press presses printing print this that it anything everything we us them you they those only separate single actual supplier buyer purchasing finance team line bulk main run full batch retail project sheet sheets schedule deal stock board foil kraft logo label labels original earlier other another remaining lot numbers figure count heading subtotal combined called unchanged again current new change important go ahead off technical status request instruction item totalled follows is are has have was were will can may must should shall would could if when unless until then for and book reserve make produce packaging').split(' '))stopNames.add(word);
const riskHistory=/\b(?:last (?:order|week|month|year|winter|batch|season|time|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|previous (?:order|job|run|batch)|old (?:order|job|size|price sheet|press ticket)|reference only|for reference|as an example|forecast only|internal order cap)\b/i;
const sampleWords=/\b(?:prototypes?|samples?|proofs?|dumm(?:y|ies)|mock[- ]?ups?|photo props?|(?:plain|unprinted|structural|white)\s+(?:trial|test)\s+(?:cartons?|boxes))\b/i;
const quoteOnly=/\b(?:price breaks?|price tiers?|price ladder|target price|unit price|budget|costing exercise|costing only|for costing|for pricing|for quotation only|quote only|quotes? at|pricing options?|price (?:the |us )?(?:\d[\d,]*|options?)|quote\b.{0,28}\b(?:separate prices|tier prices|price options)|quote\b.{0,32}\b\d[\d,]*\s+(?:or|versus|vs\.?)\s+\d[\d,]*|(?:approv(?:e|ed)|sign(?:ed)? off)\s+(?:on\s+)?(?:the |your |our )?(?:quot(?:e|ation)|estimate|pricing|price)\b|(?:quote|quotation|estimate|price|pricing)\s+(?:(?:has|been|is|was|now|also|formally)\s+)+(?:approved|signed off)|(?:could|would|can) you (?:please )?cost (?:the|this|our) run)\b/i;
const nonProduction=/\b(?:per (?:carton|box)|master (?:cartons?|cases?)|shipping cartons?|pallets?|display trays?|retail trays?)\b/i;
const materialWords=/\b(?:gsm|g\/m[2²]|paperboard|board|stock|cardstock|SBS|FBB|GC[12]|kraft|ivory)\b/i;
const proposed=/\b(?:(?:you|we|they|supplier|vendor|printer|we['’]d|factory)\s+(?:(?:have|had|would|once)\s+)?(?:offer(?:ed)?|propos(?:e|ed)|suggest(?:ed)?|recommend(?:ed)?)|(?:offered|proposed|suggested|alternative|optional) (?:board|stock|material)|(?:was|were|is|has been|had been)\s+(?:offered|proposed|suggested|recommended)|(?:as|just) (?:an? |one )?(?:(?:cheaper|possible|alternative) )?option|pencil(?:l?ed)? in)\b/i;
const rejected=/\b(?:reject(?:ed)?|declin(?:e|ed)|discard(?:ed)?|ruled? out|(?:won['’]t|will not|cannot|can['’]t|do not|don['’]t) (?:approve|sign off|accept|want|use|adopt|switch to|substitute)|(?:was|is) not approved)\b/i;
const negativeFoil=/\b(?:no|not|without|omit|exclude|remove|skip|avoid|(?:do not|don['’]t|must not|should not|never)\s+(?:use|apply|add|include|have|want|put|specify|print with))\s+(?:any\s+|the\s+|a\s+)?(?:(gold|silver)\s+)?(?:foil(?:ing)?)(?:\s+stamping)?\b|\b(?:(gold|silver)\s+)?foil(?:ing)?\s+(?:(?:is|must be|should be|has been|was)\s+)?(?:excluded|omitted|removed|forbidden|(?:not|no longer) (?:approved|permitted|allowed))\b/i;
const noWait=/\b(?:no (?:need to|longer need to)|do not need to|don['’]t need to|need not) (?:wait|await|hold)\b/i;
const maybe=/\b(?:if|unless|might|maybe|either|alternatively|alternatives?|hypothetical|tentative|possibly|possible|consider(?:ing)?|subject to|up to|at least|at most|minimum|maximum|MOQ|no more than|between|roughly|approximately|about|on hold|not yet|not final|unconfirmed|not confirmed|don't|do not|haven't|hasn't|not|could|may(?=\s+(?:need|order|change|increase|reduce|switch)))\b|\?/i;
export function keyForVariant(label){
  let k=String(label).trim().toLowerCase().replace(/^[“"'’]+|[”"'’.,;:]+$/g,'').replace(/\s+/g,' ');
  if(k==='gray')k='grey';
  return /^[\p{L}\p{N}][\p{L}\p{N} _/-]{0,35}$/u.test(k)?'v:'+k:'';
}
export function evidenceId(f){return [f.key,f.value,f.start,f.end].join('|');}
export function intValue(s){
  const cleaned=String(s).replaceAll(',','').trim(),n=Number(cleaned);
  return /^\d+$/.test(cleaned)&&Number.isSafeInteger(n)&&n>0&&n<=100000000?String(n):null;
}
function unitsCount(n,scale){const v=intValue(n);return v?intValue(Number(v)*(scale?12:1)):null;}
function validName(value,explicit=false){
  if(!value||stopNames.has(value.toLowerCase())||new RegExp('^(?:'+month+'|'+numberWord+')$','i').test(value))return false;
  return explicit||Object.hasOwn(colors,value.toLowerCase())||/^[A-Z]/.test(value);
}
function numericWords(text){
  return text.replace(spelledNumber,phrase=>{
    let total=0,group=0,last='',upperScale=Infinity;
    for(const word of phrase.toLowerCase().split(/[ -]+/)){
      if(word==='and')continue;
      if(word==='a'||Object.hasOwn(smallNumbers,word)||Object.hasOwn(tens,word)){
        const n=word==='a'?1:smallNumbers[word]||tens[word];
        if(last==='unit'||(last==='tens'&&n>=10))return phrase;
        group+=n;last=Object.hasOwn(tens,word)?'tens':'unit';
      }else if(word==='hundred'){
        if(!group||group>=100||!['unit','tens'].includes(last))return phrase;
        group*=100;last='hundred';
      }else{
        if(!group||scales[word]>=upperScale)return phrase;
        total+=group*scales[word];group=0;upperScale=scales[word];last='scale';
      }
    }
    return intValue(total+group)||phrase;
  });
}
function splitBusinessClauses(quote){
  for(const join of quote.matchAll(/,?\s+(?:and|but|whereas|while|plus|along with|as well as)\s+|,\s+/gi)){
    const left=quote.slice(0,join.index),right=quote.slice(join.index+join[0].length);
    if(quoteOnly.test(left)&&/^\s*(?:and|or)\s*$/i.test(join[0])&&/^\d[\d,]*\s+(?:cartons?|boxes|units?|pcs)\b/i.test(right)&&!/\b(?:order|confirm|produce|print|buy|purchase|authori[sz]e)\b/i.test(right))continue;
    if(/^(?:only\s+)?(?:if|once|after|before|until|unless|when|following|without|pending|upon|provided|on (?:receipt|approval))\b/i.test(left)||/^(?:if|once|until|unless|subject to|provided)\b/i.test(right))continue;
    const side=s=>sampleWords.test(s)||quoteOnly.test(s)||commercialApproval(s)||proposed.test(s)||riskHistory.test(s);
    const orderSide=s=>/\b(?:order|production|bulk|retail|full run|printed run|saleable|cartons?|boxes|designs?|artworks?|total|dispatch|deliver|ship|arrive|keep|use)\b/i.test(s);
    const changedScope=side(left)!==side(right)&&(side(left)?orderSide(right):orderSide(left));
    const instructions=/\b(?:instead|but|whereas)\b/i.test(join[0])&&rejected.test(left)&&/^(?:please |we )?(?:use|keep|stick|retain|go with)\b/i.test(right);
    const action=s=>holdInstruction.test(s)?'hold':clearInstruction.test(s)?'resume':'';
    const opposite=action(left)&&action(right)&&action(left)!==action(right);
    const negatedStop=(/\b(?:do not|don['’]t) (?:cancel|void|withdraw)\b/i.test(left)||noWait.test(left))&&/^(?:just |please )?(?:hold|pause|stop|suspend|resume|release|start|begin)\b/i.test(right);
    const independent=negatedStop||opposite&&(/\b(?:but|whereas|while)\b/i.test(join[0])||!gate.test(left)&&targetLines(right).length>0);
    const stages=[left,right].some(s=>/\b(?:hold|pause|resume|release) (?:the )?(?:dispatch|shipping|shipment|delivery)\b/i.test(s))&&
      [left,right].some(s=>/\b(?:print all|start (?:the )?(?:full |bulk )?(?:run|printing)|go to press)\b/i.test(s));
    if((changedScope||instructions||independent||stages)&&left.trim()&&right.trim()){
      return [...splitBusinessClauses(left),...splitBusinessClauses(right).map(p=>({...p,start:p.start+join.index+join[0].length}))];
    }
  }
  return [{quote,start:0}];
}
export function sourceParts(text){
  const boundary=forwardedSections(text)[0];
  if(boundary!==undefined)text=text.slice(0,boundary);
  const parts=[];
  const headers=/^(?:(?:from|to|cc|bcc|date|sent|subject|reply-to|message-id):[^\r\n]*\r?\n)+(?=[ \t]*\r?\n)/i.exec(text)?.[0]||'';
  const headerEnd=/^(?:from|to|sent|subject):/im.test(headers)?headers.length:0;
  for(const line of text.matchAll(/[^\r\n]+/g)){
    if(line.index<headerEnd)continue;
    if(/^\s*(?:-{2,}\s*(?:original|forwarded) message|begin forwarded message|on .+wrote:)/i.test(line[0]))break;
    if(/^\s*(?:>|(?:subject|from|to|cc|bcc|sent):)/i.test(line[0]))continue;
    for(const m of line[0].matchAll(/.+?(?:[.!?;。；！？]["”']?(?=\s|$)|$)/g)){
      const quote=m[0].trim();if(!quote)continue;
      const start=line.index+m.index+m[0].indexOf(quote);
      for(const p of splitBusinessClauses(quote))parts.push({quote:p.quote,start:start+p.start,end:start+p.start+p.quote.length});
    }
  }
  return parts;
}
export function clauseRole(q){
  if(riskHistory.test(q))return 'history';
  if(capacityOffer(q)||sampleOffer(q))return 'proposal';
  if(acceptedRun(q)||/\b(?:take|pull|remove|leave)\b[^?!;]{0,60}\boff (?:the |your |our )?(?:print |press )?sheet\b/i.test(q))return 'scope';
  if(pressStatusOnly(q))return 'history';
  if(sampleWords.test(q)||quoteOnly.test(q)||commercialApproval(q)||nonProduction.test(q))return 'scope';
  const finishRead=q.replace(negativeFoil,'finish');
  if(proposed.test(finishRead))return 'proposal';
  if(rejected.test(finishRead))return 'rejected';
  const cleaned=finishRead.replace(/\bfrom\s+[\d,]+\s+to\s+[\d,]+\b/gi,'revision')
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g,'date').replace(/\bno later than\b/gi,'by')
    .replace(/\b(?:finish|no lamination)\s+on\s+either\s+artwork\b/gi,'finish')
    .replace(/\b(?:confirmed|approved|issued|signed)\b/gi,'approved')
    .replace(/^\s*(?:could|would|can) you\s+(?:please\s+)?(?=(?:set aside|reserve|book|allocate|put down)\s+.*\b(?:cartons?|boxes|units?|pieces?|pcs)\b)/i,'please ').replace(/^(please (?:set aside|reserve|book|allocate|put down)\b.*)\?$/i,'$1');
  if(maybe.test(cleaned)||/\d\s*[-–~]\s*\d+|\b\d[\d,]*\s+(?:or|to)\s+\d/i.test(cleaned))return 'uncertain';
  return 'current';
}
function relatedKeys(q){
  const a=[];if(/\b(?:qty|quantit(?:y|ies)|total|units?|pcs|boxes|cartons?|pieces?|split|batch|run|order|artwork|version|copies)\b/i.test(q)||new RegExp('\\b('+color+')\\b','i').test(q))a.push('qty');
  if(!a.includes('qty')&&/\b(?:do not|don['’]t)\s+(?:make|produce|run|print)\b/i.test(q))a.push('qty');
  if(/\b(?:size|dimensions?|internal|external|inside|outside|length|width|mm|inches)\b/i.test(q))a.push('size');
  if(/\b(?:ship|dispatch|deliver|delivery|arrive|date|deadline|arrival|by|schedule|need-by)\b/i.test(q))a.push('timing');
  if(materialWords.test(q)||/\b(?:foil|lamination|varnish|finish|swatch|ink|colour|color)\b/i.test(q))a.push('finish');
  return a;
}
const printing=/\b(?:press(?:es)?|production|print(?:ing| run)?|(?:retail|bulk|full|mass|main|commercial) run|cartons?|boxes|manufactur(?:e|ing)|order|booking|machine|factory job)\b/i;
const gate=/\b(?:until|pending|awaiting|before|unless|once|after|when|without|subject to|on receipt of|only (?:with|upon|on)|as soon as)\b/i;
const tentativeStop=/\b(?:might|maybe|possibly|would you|could you|whether|what if|if we (?:were to |should |need to )?(?:pause|stop|cancel|hold))\b|\?/i;
const clearInstruction=/\b(?:resume|restart|reinstate|release(?:d)?|clear(?:ed)?|go ahead|proceed|go to press|back on (?:the )?press|green[- ]?light|lift(?:ed)? (?:the )?(?:hold|restriction))\b/i;
const holdInstruction=/\b(?:paus(?:e|ed|ing)|hold(?:ing)?|suspend(?:ed)?|halt(?:ed)?|stop(?:ped)?|freez(?:e|ing)|frozen|wait|off (?:the )?(?:press|schedule)|idle|standstill|stand[- ]?by|on ice|not (?:yet )?(?:released|cleared|approved)|no (?:go[- ]?ahead|release)|(?:do not|don['’]t|cannot|can['’]t|must not|may not|not to|never)\s+(?:yet )?(?:start|put|print|produce|make|run|release|proceed|go))\b/i;
const sampleOnly=/\b(?:only\s+(?:(?:the|a|our|[\d,]+|one|two|three|white|plain|unprinted|blank|structural|paper|colour|color|printed|pre[- ]?production)\s+)*(?:samples?|proofs?|mock[- ]?ups?|dumm(?:y|ies)|prototypes?)|(?:samples?|proofs?|mock[- ]?ups?|dumm(?:y|ies)|prototypes?)\s+(?:only\b|(?:are|is|remain(?:s)?)\s+(?:the )?only\b)|only\s+(?:prepare|make|run|produce)\b.{0,35}\b(?:samples?|proofs?|mock[- ]?ups?|dumm(?:y|ies)|prototypes?))\b/i;
const sampleAuthorization=/\b(?:authori[sz](?:e|ed|ation)|approv(?:e|ed|al)|sign(?:ed)? off|allow(?:ed)?|clear(?:ed)?|release(?:d)?|give.{0,12}go[- ]?ahead|go ahead|permi(?:t|tted|ssion)|(?:can|may) (?:only )?(?:make|prepare|produce|be (?:made|prepared|produced|printed))|please (?:only )?(?:send|prepare|make|produce)|(?:prepare|make|produce)\b.{0,55}\bonly|only (?:prepare|make|produce)|for now|at (?:this|present) (?:point|stage))\b/i;
const genericOperands=/^(?:me|us|it|you|we|they|anything|any|anyone|everyone|single|press|plant|work|operation|factory|print|printing|presses|the|this|that|all|entire|whole|full|order|production|bulk|mass|run|job|purchase|sales|po|booking|schedule|release|stock|stockroom|proof|sample|proofs|samples|dummies|approval|until|pending|start|starting|on|back|off|nothing|nobody|no|without|awaiting|board|paper|material|signed|written|cartons?|boxes)$/i;
function namedOperand(label,explicit=false){
  return label&&!genericOperands.test(label)&&validName(label,explicit)?keyForVariant(label):'';
}
function targetLines(q){
  const keys=new Set();
  function add(label,explicit=false){
    const key=namedOperand(label,explicit);if(key)keys.add(key);
  }
  const items=String.raw`(?:sku|variant|version|design|artwork|line(?: item)?)`;
  const label=String.raw`["“']?(${named})["”']?`;
  // Remove a recognised compound label from the single-token scan, preserving token boundaries.
  q=q.replace(/\b[A-Z][A-Za-z0-9_-]*(?:\s+[A-Z][A-Za-z0-9_-]*){1,3}\b/g,(name,index,source)=>{
    if(!assignedName(name))return name;
    const before=source.slice(0,index),after=source.slice(index+name.length);
    if(!new RegExp(String.raw`(?:\b${items}|\b(?:hold|pause|release|resume|keep|clear|approved?|take)\s+(?:only|the))\s+$`,'i').test(before)&&
       !new RegExp(String.raw`^\s+(?:${items}\b|(?:must|can|may|shall)\s+(?:stay|wait|go to press|resume))`,'i').test(after))return name;
    add(name,true);return ' • ';
  });
  for(const m of q.matchAll(new RegExp(String.raw`\b${items}\s+${label}`,'gi'))){
    const before=q.slice(0,m.index),after=q.slice(m.index+m[0].length);
    // An artwork can “shift”, “change” or “fail”. Its grammatical predicate is not its name.
    const object=/\b(?:hold|pause|suspend|freeze|resume|release|clear|amend|rename|cancel|print|produce)\s+(?:(?:only|the|just)\s+)*$/i.test(before);
    const namedSubject=/^\s+(?:(?:is|must|may|should|shall|can|remains?)\s+)(?:now\s+|not\s+)?(?:on hold|stay|wait|off|cleared|released|go to press)\b/i.test(after);
    add(m[1],object||namedSubject||/["“']/u.test(m[0])||/[\d_-]/.test(m[1]));
  }
  for(const m of q.matchAll(new RegExp(String.raw`\b${label}\s+${items}\b`,'gi')))add(m[1]);
  const verbs=String.raw`(?:hold|pause|suspend|stop|freeze|halt|resume|restart|reinstate|released?|cleared?|approved?|keep|leave|put|take|pull|drop|cancel(?:led|ed)?|(?:do not|don['’]t|must not|not to)\s+(?:run|print|make|produce))`;
  const direct=new RegExp(String.raw`\b${verbs}\s+(?:only\s+)?(?:the\s+)?(?:[\d,]+\s+)?(?:${items}\s+)?${label}(?:\s+(?:and|&)\s+${label})?`,'gi');
  for(const m of q.matchAll(direct)){add(m[1]);add(m[2]);}
  const asSubject=new RegExp(String.raw`\b${label}\s+(?:(?:must|should|shall|can|may|will|is|has|been|remains?|needs? to|to|not|not yet|temporarily|now|still)\s+)*(?:stay|remain|wait|hold|on hold|pause[d]?|suspended|off (?:the )?press|go to press|resume|restart|cleared|released|go ahead|back on (?:the )?press)\b`,'gi');
  for(const m of q.matchAll(asSubject))add(m[1]);
  const scope=new RegExp(String.raw`\b(?:printing|production|print(?:ing)? run|press work|press|applies? only|restriction|hold|go[- ]?ahead)\s+(?:only\s+)?(?:for|on|of|to)\s+(?:the\s+)?(?:${items}\s+)?${label}(?:\s+(?:and|&)\s+${label})?`,'gi');
  for(const m of q.matchAll(scope)){add(m[1]);add(m[2]);}
  const linked=q.match(new RegExp(String.raw`\b${label}\s+(?:and|&)\s+${label}\s+(?:lines|versions|designs|artworks|variants|skus)\b`,'i'));
  if(linked){add(linked[1]);add(linked[2]);}
  const lineSubject=q.match(new RegExp(String.raw`\b${label}\s+(?:(?:print|production)\s+run|batch|cartons?|boxes)\s+(?:(?:must|may|can|should|is|shall|will|remains?|not|now)\s+)*(?:wait|stay|hold|pause[d]?|go to press|on hold|not yet cleared|off (?:the )?press|proceed)\b`,'i'));
  if(lineSubject)add(lineSubject[1]);
  return [...keys];
}
const startWork=/\b(?:go (?:back )?to press|(?:start|begin|commence|restart|resume|release|proceed with|go ahead with)\s+(?:(?:all|the|this|our|full|main|bulk|mass|retail|print|production|press)\s+)*(?:work|job|run|order|press(?:es)?|print(?:ing)?|production)|(?:printing|production|(?:retail|bulk|print|production|main|full) run)\s+(?:(?:can|may|must|will|should|only)\s+)*(?:start|begin|resume|proceed))\b/i;
const printTicket=String.raw`(?:(?:production|press|printing|print|manufacturing|factory|run)\s+(?:ticket|docket|order|release|authori[sz]ation|instruction)|work\s+order)\b`;
const nonCurrentApproval=/\b(?:if|unless|once|after|before|until|when|pending|might|maybe|possibly|could|would|should|whether|previously|formerly|yesterday|last time|used to|had been|was once|not|never|no longer|unsigned|unissued|unapproved|draft|provisional|subject to|await(?:ing)?|still need|expect(?:ed|ing)?|will (?:be|come|arrive|issue|send)|haven['’]t|hasn['’]t|isn['’]t|wasn['’]t)\b|\?/i;
const freightOrMoney=/\b(?:warehouse|stockroom|shipping|shipment|carrier|freight|customs|certificate|certification|payment|price|pricing|costing|quoted?|quotation|invoice)\b/i;
function presentApproval(q){return !nonCurrentApproval.test(q)&&!riskHistory.test(q)&&!proposed.test(q)&&!rejected.test(q);}
function commercialApproval(q){
  if(!presentApproval(q)||sampleWords.test(q)||/\b(?:production|output|defect|rejection|sampling|exchange|throughput) rate\b/i.test(q)||/\b(?:freight|delivery|shipping|storage|customs) (?:rate|price|quote|cost|estimate)\b/i.test(q)||! /\b(?:rates?|prices?|pricing|quote|quotation|estimate|quoted cost)\b/i.test(q))return false;
  const money=String.raw`(?:(?:the|your|our|quoted|unit|final)\s+)*(?:rates?|prices?|pricing|quote|quotation|estimate|cost)\b`;
  return new RegExp(String.raw`\b(?:have\s+|has\s+)?(?:approve[ds]?|accept(?:ed|s)?|signed off on|(?:my|our|buyer['’]s) (?:approval|sign[- ]off) (?:on|for))\s+${money}|\b${money}\s+(?:(?:is|was|has|been|now|formally|fully)\s+)+(?:approved|accepted|signed off)\b`,'i').test(q);
}
function ticketInstruction(q){
  const type=new RegExp(String.raw`\b${printTicket}`,'i');
  if(!type.test(q)||riskHistory.test(q)||proposed.test(q))return '';
  if(noWait.test(q)||/\b(?:not required|no longer needed)\b/i.test(q))return '';
  const prerequisite=new RegExp(String.raw`\b(?:need(?:s)?|require(?:s)?)\s+(?:(?:the|a|an|our|separate|signed|written|new|issued|final)\s+)*${printTicket}`,'i').test(q);
  if(prerequisite||/\b(?:must wait|wait for|cannot start|pending|await(?:ing)?|in draft|draft only|unsigned|unissued|not (?:yet )?(?:been )?(?:issued|signed|sent|received))\b/i.test(q))return 'hold';
  const supplied=new RegExp(String.raw`\b(?:here (?:is|are)|attached (?:is|are)|enclosed (?:is|are)|we (?:have )?(?:now )?(?:attach(?:ed)?|enclose[d]?|supplied|sent|received)|please find attached)\s+(?:(?:our|your|the|a|fully|duly|newly)\s+)*(?:signed|executed|approved)\s+${printTicket}|\b(?:signed|executed)\s+${printTicket}\s+(?:(?:is|was|has been|now)\s+)+(?:attached|enclosed|received)\b`,'i');
  if(presentApproval(q)&&!sampleWords.test(q)&&!freightOrMoney.test(q)&&supplied.test(q))return 'resume';
  if(presentApproval(q)&&!sampleWords.test(q)&&!gate.test(q)&&!maybe.test(q)&&/\b(?:has|have|just|now|hereby)\s+(?:(?:now|just|formally)\s+)?(?:issued|released)|\b(?:ticket|order|release|docket)\b.{0,40}\b(?:has been|is now|was)\s+(?:issued|released)\b/i.test(q))return 'resume';
  return '';
}
function instructionScope(phrase){
  const raw=phrase.trim().replace(/\s+(?:only|today|now|as planned|as agreed|for now)\b.*$/i,'').replace(/[.;:!?]+$/,'');
  const group=raw.match(/^(?:(both|neither|all)(?:\s+(?:of|the|named|remaining|listed|active))*)\s+(?:(?:print|production)\s+)?(?:items?|lines?|artworks?|designs?|skus?|variants?|runs?)$/i);
  if(group)return {group:true,...(/^(both|neither)$/i.test(group[1])?{expectedCount:2}:{})};
  const names=raw.replace(/^(?:both|only)\s+/i,'').split(/\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+/i);
  const keys=[];
  for(const item of names){
    const typed=/^(?:artwork|sku|design|variant|version|line)\s+/i.test(item);
    const name=assignedName(item.replace(/^(?:artwork|sku|design|variant|version|line)\s+/i,'').replace(/\s+(?:artworks?|designs?|variants?|lines?)$/i,''));
    if(!name||!namedOperand(name,typed)||freightOrMoney.test(name)||/^(?:procurement|purchasing|accounts|logistics|certification|quality|compliance|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|QA|QC)$/i.test(name))return null;
    keys.push(keyForVariant(name));
  }
  return keys.length?{keys}:null;
}
function directPrintScope(q,pressContext){
  if(sampleWords.test(q)||freightOrMoney.test(q)||riskHistory.test(q))return null;
  const end=String.raw`(?=\s+(?:only|today|now|as planned|as agreed|for now|until|pending)\b|[.;!?]|$)`;
  const stop=q.match(new RegExp(String.raw`^(?:please\s+)?(?:stop|pause|halt|suspend|hold)\s+(?:(?:all|further|press|production)\s+)*(?:work|printing|production)\s+(?:on|for|of)\s+(.+?)${end}`,'i'));
  if(stop){
    const target=instructionScope(stop[1]);return target?{...target,action:'hold'}:{unresolved:true};
  }
  if(/^neither (?:print )?(?:line|design|run|artwork|sku)\b.*\b(?:may|can|shall) (?:restart|resume|start|go to press)\b/i.test(q))return {group:true,expectedCount:2,action:'hold'};
  if(!presentApproval(q))return null;
  const received=q.match(/\b(?:releases?|clearances?|authori[sz]ations?|permissions?) for (.+?)\s+(?:(?:has|have|just|now|finally)\s+)*(?:came through|come through|arrived|been received|been signed|been issued)\b/i);
  const go=q.match(new RegExp(String.raw`^(?:please\s+|you\s+(?:can|may)\s+)?(?:go ahead|proceed|carry on) with (.+?)${end}`,'i'));
  const onPress=q.match(/^(.+?)\s+(?:can|may|is cleared to|is authori[sz]ed to|are cleared to|are authori[sz]ed to)\s+(?:now\s+)?(?:(?:stay|remain|continue)\s+on\s+(?:the\s+)?press|(?:start|begin|resume|continue)\s+(?:printing|production)|go to press)\b/i);
  const shortRun=pressContext&&q.match(/^(?:the )?([A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)\s+(?:can|may)\s+(?:now\s+)?run(?:\s+(?:today|now|as planned))?[.!]?$/);
  const granted=received||go||onPress||shortRun;
  if(!granted)return null;
  const target=instructionScope(granted[1]);
  if(target)return {...target,action:'resume'};
  if((received||go)&&! /\b(?:press|print(?:ing)?|production|order|run|cartons?|boxes)\b/i.test(granted[1]))return {unresolved:true};
  return null;
}
function dispatchInstruction(q){
  const freight=String.raw`(?:dispatch(?:ed|ing)?|despatch(?:ed|ing)?|ship(?:ped|ment|ping)?|deliver(?:ed|y)?|truck collection|carrier pickup|collection|pickup)\b`;
  const labels=/\b(?:(?:receiving|delivery|shipping|address|consignment)\s+)?labels?\b/i.test(q);
  const atWarehouse=/\b(?:keep|hold|retain|leave)\b.{0,45}\b(?:cartons?|boxes|stock|goods|consignment|shipment|order)\b.{0,22}\b(?:at|in|inside)\b.{0,20}\b(?:warehouse|depot|distribution centre|distribution center)\b/i.test(q)&&gate.test(q);
  if((!atWarehouse&&!new RegExp(freight,'i').test(q))||sampleWords.test(q)||proposed.test(q)||riskHistory.test(q))return null;
  const stop=new RegExp(String.raw`\b(?:hold(?: off on)?|pause|delay|stop|suspend|postpone)\s+(?:(?:all|the|our|this)\s+)*${freight}|\b(?:do not|don['’]t|must not|cannot|can['’]t)\s+(?:yet\s+)?(?:dispatch|despatch|ship|deliver)\b|\b${freight}\s+(?:(?:is|remains|must|should|will|has been|still|on)\s+)*(?:hold|wait|paused|blocked|suspended)\b`,'i');
  const release=new RegExp(String.raw`\b(?:resume|restart|release|clear|go ahead with|proceed with)\s+(?:(?:all|the|our|this|outbound)\s+)*${freight}|\byou (?:may|can)\s+(?:now\s+)?(?:dispatch|despatch|ship)\b|\bplease\s+(?:now\s+(?:dispatch|despatch|ship)|(?:dispatch|despatch|ship)\b.{0,40}\bnow)|\b${freight}\s+(?:is now|is|has been)\s+(?:released|cleared)\b`,'i');
  if(/\b(?:do not|don['’]t|no need to) (?:hold|stop|delay|pause)\b/i.test(q))return null;
  const goodsMayShip=/\b(?:cartons?|goods|orders?|boxes|consignments?|products?)\s+(?:can|may|(?:are|is) (?:cleared|authori[sz]ed) to)\s+(?:now\s+)?(?:ship\b|leave\b|be (?:shipped|dispatched|despatched|collected)\b)/i.test(q);
  const allowed=release.test(q)||goodsMayShip;
  if(tentativeStop.test(q)||/\bif\b/i.test(q))return (atWarehouse||stop.test(q)||allowed)?{kind:'openChange',groups:['timing'],keys:['dispatch']}:null;
  const ready=/\b(?:as soon as|once|when|after|upon)\s+(?:(?:they|the|all|it|order|production|goods|cartons?|boxes|have|has|been|are|is|fully|completely)\s+)*(?:ready|finished|completed?|completion|packed)\b(?:\s+for (?:shipping|dispatch|collection))?[.!;]?$/i.test(q);
  if(allowed&&ready&&!maybe.test(q)&&! /\b(?:labels?|customs|permission|approval|certificate|sign[- ]?off)\b/i.test(q))return {kind:'dispatchInstruction',action:'resume',condition:'completion',groups:['timing']};
  if(atWarehouse||stop.test(q)||allowed&&gate.test(q))return {kind:'dispatchInstruction',action:'hold',...(labels?{condition:'labels'}:{}),groups:['timing']};
  if(allowed&&!maybe.test(q))return {kind:'dispatchInstruction',action:'resume',groups:['timing']};
  return null;
}
function suppliedLabels(q){
  if(!presentApproval(q)||! /\b(?:receiving|shipping|delivery|address|consignment) labels?\b/i.test(q))return false;
  return /\b(?:we|they|warehouse|buyer|buyer['’]s office)\s+(?:(?:have|has|now|just|already)\s+)+(?:provided|sent|released|attached|supplied|forwarded)\b|\blabels?\s+(?:(?:have|has|is|are|were|been|now|just|already)\s+)+(?:received|provided|supplied|sent|released|attached)\b/i.test(q);
}
function isPressHold(q){
  const permittedGoods=/\b(?:wait|await)\b.{0,55}\b(?:signature|approval|permission|go[- ]?ahead)\b.{0,25}\b(?:to|before)\s+(?:make|making|produce|producing|print|printing|manufacture|manufacturing)\s+(?:the\s+)?(?:sale|saleable|finished|commercial|retail)\s+(?:units?|goods|cartons?|boxes)\b/i.test(q);
  if(permittedGoods)return true;
  if(!printing.test(q)&&!(startWork.test(q)&&gate.test(q)&&/\b(?:sign(?:ed|ature)?|proof|approval)\b/i.test(q)))return false;
  const explicit=/\b(?:wait\b.{0,48}\b(?:approval|sign[- ]?off|sign(?:ed|ature)?|clearance|release|confirm(?:ation)?|authori[sz]ation)|(?:leave|keep)\b.{0,38}\b(?:press(?:es)?|printing|production|run)\b.{0,20}\b(?:idle|off|waiting|on hold|on standby|parked)|(?:take|pull|remove|keep|leave|stay|remain|comes?|is|are)\b.{0,36}\boff (?:of )?(?:the |our |your )?(?:printing |production |press )?(?:schedule|press(?:es)?|machine)|(?:no|neither|nothing)\b.{0,42}\b(?:on press|go(?:es)? to press|printed|go(?:es)? into production|printing|production|print run)|(?:do not|don['’]t|cannot|can['’]t|must not|may not|not to|never)\s+(?:yet\s+)?(?:start|begin|commence|go to press|proceed|run|print|produce|make)\b|(?:production|printing|print run)\b.{0,38}\b(?:on ice|on hold|paused|frozen|not (?:yet )?(?:cleared|released)|must wait|must stay idle|cannot (?:start|begin|go ahead)))\b/i;
  const awaiting=/\b(?:production|printing|print run|order|bulk run)\b.{0,32}\b(?:(?:is |still )?awaiting|pending|not (?:yet )?(?:been )?(?:released|cleared|authori[sz]ed|approved)|requires?)\b.{0,40}\b(?:sign[- ]?off|approval|release|authori[sz]ation|consent|permission|for print)\b/i.test(q);
  const gated=gate.test(q)&&startWork.test(q);
  const excluded=/\b(?:keep|leave|hold)\b.{0,45}\b(?:out of production|off (?:the )?(?:press|production line))\b/i.test(q);
  const notOnPress=/\b(?:do not|don['’]t|may not|must not|can['’]t|cannot|not to)\s+(?:put|place|send|take)\b.{0,55}\b(?:on(?:to)? (?:the )?press|to press|into production)\b/i.test(q);
  const writtenGate=/\bwait\s+for\b.{0,50}\b(?:written|signed) (?:go[- ]?ahead|permission|instruction)\b.{0,40}\b(?:mak(?:e|ing)|print(?:ing)?|produc(?:e|ing)|run(?:ning)?|press)\b/i.test(q);
  return explicit.test(q)||gated||awaiting||excluded||notOnPress||writtenGate;
}
function legacyOrderInstruction(q){
  if(riskHistory.test(q)||/\b(?:example|template|previously cancelled order|last purchase order|old PO|previous PO)\b/i.test(q))return '';
  const lead=q.replace(/^\s*(?:(?:hi|hello|dear)\s+[\w-]+,\s*)?(?:please\s+)?/i,'');
  const halt=/\b(?:cancel(?:s|led|ed|ling|ing|lation)?|void(?:ed|ing)?|call(?:ed|ing)? off|withdraw(?:n|ing)?|suspend(?:ed|ing)?|paus(?:e|ed|ing)|stop(?:ped|ping)?|on hold|hold(?:ing)?(?: off)?|halt(?:ed|ing)?|freez(?:e|ing)|frozen)\b/i;
  const order=/\b(?:order|P\.?O\.?(?=\s|#|-|$)|production|printing|print run|all cartons|all boxes)\b/i;
  const operand=lead.match(/\b(?:cancel|hold|pause|stop)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9_-]*)/i)?.[1]||'';
  const namedItem=validName(operand)&&! /^(?:PO|order|production|printing|all|this|our|entire|whole|purchase|sales|off)$/i.test(operand);
  const targeted=(namedItem||/\b(?:artwork|sku|variant|design|version|line item)\b/i.test(lead))&&!/\b(?:whole|entire|all (?:production|printing|cartons))\b/i.test(lead);
  const stopping=halt.test(lead)&&order.test(lead)&&!targeted;
  if(/\b(?:do not|don['’]t|never|not|no plan to|no need to)\s+(?:(?:intend|want|plan)\s+to\s+)?(?:be\s+|been\s+)?(?:cancel|void|withdraw|suspend|pause|stop|halt|hold)(?:ed|led|ling|ing)?\b/i.test(lead))return '';
  if(/\b(?:if|unless|might|maybe|possibly|would|whether|could you)\b|\?/i.test(lead))return stopping?'verifyStop':'';
  if(stopping){
    const object=String.raw`\s+(?:(?:this|that|our|the|your|their|current|whole|entire|full|production|purchase|sales|new|original)\s+)*(?:order\b|P\.?O\.?(?=\s|#|-|$))`;
    if(new RegExp(String.raw`\b(?:cancel(?:s|led|ed|ling|ing)?|void(?:ed|ing)?|withdraw(?:n|ing)?|call(?:ed|ing)? off)`+object,'i').test(lead)||/\b(?:order|PO(?:\s*[#-]?\d+)?)\s+(?:(?:has|was|is|been|now|permanently|remains)\s+)+(?:void(?:ed)?|cancel(?:led|ed)|withdrawn)\b/i.test(lead))return 'cancel';
    if(/\b(?:hold off (?:on|from)|pause|stop|halt|suspend)\s+(?:(?:all|this|our|the|entire|current)\s+)*(?:production|printing|the run|this order|order)\b|\b(?:order|printing|production|print run)\b.{0,28}\b(?:on hold|suspended|paused|halted)\b|\b(?:put|place|putting|placing)\b.{0,35}\border on hold\b/i.test(lead))return 'hold';
    if(/\b(?:until|pending|awaiting|effective immediately|immediately|hold|cancel(?:lation|ling|ed|led)?)\b/i.test(lead))return 'verifyStop';
  }
  if(/^(?:do not|don['’]t)\s+(?:print|produce)\b/i.test(lead)&&!/\b(?:any (?:cartons?|boxes)|anything|at all|this order|the order|until|production)\b/i.test(lead))return '';
  if(/^(?:(?:we (?:hereby |have )?|we['’]ve )?(?:cancel(?:led|ed)?|withdraw|revoke)\s+(?:the |our |this )?(?:whole |entire |full )?(?:production |purchase )?order\b|(?:this |our |the )?(?:entire )?order (?:is|has been) cancel(?:led|ed)\b)/i.test(lead))return 'cancel';
  if(/^(?:(?:we (?:must |need to )?)?(?:hold|pause|stop|suspend)\s+(?:(?:all|this|our|the) )?(?:production|printing|order|run)\b|(?:put|place)\s+(?:this |our |the )?order on hold\b|(?:do not|don['’]t)\s+(?:print|produce|start production|proceed)\b|(?:this |our |the )?order is on hold\b)/i.test(lead))return 'hold';
  if(/^(?:(?:you (?:may|can) |we (?:now )?(?:authori[sz]e you to |approve moving ahead with )?)?(?:resume|restart)\s+(?:(?:the|our|this) )?(?:production|printing|order|run)\b|(?:release|reinstate)\s+(?:this |our |the )?(?:production |purchase )?order\b)/i.test(lead)&&!/\b(?:after|once|when|until|subject to)\b/i.test(lead))return 'resume';
  return stopping?'verifyStop':'';
}
function variantTopic(q){
  const topic=q.match(/^(?:[Ff]or|[Aa]s for|[Rr]egarding)\s+([A-Z][\w-]*(?:\s+[A-Z][\w-]*){0,2})(?=\s*[,;:]|\s+(?:please|we|our|keep|do|only|you|the|its)\b)/);
  const ticket=new RegExp(printTicket,'i').test(q)&&q.match(/\b(?:ticket|docket|order|release|authorisation|authorization)\s+(?:for|covers)\s+(?:the |SKU )?([A-Z][\w-]*(?:\s+[A-Z][\w-]*){0,2})(?=\s*(?:[.,;!?]|$)|\s+only\b)/);
  const name=assignedName(topic?.[1]||ticket?.[1]);
  return name?namedOperand(name,true):'';
}
function slotReservation(q,lineContext){
  const slot=/\b(?:(?:press|printing|production|machine|mill|capacity) (?:bookings?|slots?)|slots? (?:at|on|in)\b.{0,30}\b(?:press|mill|schedule|production)|(?:press|production) capacity|(?:keep|reserve|book|free|give up|cancel|release)\b.{0,26}\bslots?|(?:bookings?|slots?)\b.{0,18}\breserves? capacity)\b/i;
  if(!slot.test(q)||riskHistory.test(q)||/\b(?:if|maybe|might|possibly|would it|whether)\b/i.test(q))return null;
  if(/\b(?:warehouse|freight|dispatch|delivery|loading|carrier|shipment)\b/i.test(q)&&! /\b(?:press|production|mill|machine)\b/i.test(q))return null;
  const withdraw=/\b(?:cancel(?:led|ed)?|giv(?:e|en) up|free[d]? up|released?|drop(?:ped)?|withdr(?:aw|awn|ew)|surrender(?:ed)?|relinquish(?:ed)?)\b/i.test(q);
  const retain=/\b(?:keep|retain|reserve[sd]?|maintain|book|pencil in|stay booked|remain booked|save|hold|do not cancel|don['’]t cancel)\b/i.test(q);
  if(!withdraw&&!retain)return null;
  const namedSlot=q.match(/\b([A-Z][\w-]*)['’]s (?:press |production )?slot\b|\b(?:slot|booking) for ([A-Z][\w-]*)\b/);
  const key=namedOperand(namedSlot?.[1]||namedSlot?.[2])||lineContext;
  const negated=/\b(?:do not|don['’]t|must not|should not|no need to) (?:cancel|release|give up|withdraw|drop|relinquish)\b/i.test(q);
  return {kind:'slotReservation',action:withdraw&&!negated?'withdraw':'keep',...(key?{key}:{}),groups:['timing']};
}
function executionInstructions(q,lineContext='',pressContext=false){
  if(capacityOffer(q)||sampleOffer(q)||pressStatusOnly(q))return [];
  if(riskHistory.test(q)||/\b(?:template|previously cancelled order|last purchase order|(?:previous|old) PO)\b/i.test(q))return [];
  const dispatch=dispatchInstruction(q);
  if(dispatch)return [dispatch];
  if(quoteOnly.test(q)||commercialApproval(q)||noWait.test(q))return [];
  const specific=directPrintScope(q,pressContext);
  if(specific){
    if(specific.unresolved)return [{kind:'openChange',groups:['qty'],keys:[]}];
    if(specific.group)return [{kind:'lineGroupInstruction',action:specific.action,groups:['qty'],...(specific.expectedCount?{expectedCount:specific.expectedCount}:{})}];
    return specific.keys.map(key=>({kind:'lineInstruction',action:specific.action,key,groups:['qty'],requiresKnown:true}));
  }
  if(presentApproval(q)&&!sampleWords.test(q)&&!freightOrMoney.test(q)&&/\b(?:you (?:may|can)|please|permission to|cleared to|authori[sz]ed to)\s+(?:now\s+)?(?:put|send|place|take)\s+(?:(?:our|this|the|your)\s+)?(?:full order|entire order|whole order|full run|whole run|all (?:[\d,]+ )?(?:cartons?|boxes))\b.{0,42}\b(?:on(?:to)? (?:the )?press|to press|into production)\b/i.test(q))return [{kind:'production',action:'resume',groups:['qty']}];
  if(presentApproval(q)&&!sampleWords.test(q)&&!freightOrMoney.test(q)&&/\b(?:i am|we are|i['’]m|we['’]re)\s+(?:(?:also|now|hereby)\s+)*(?:releasing|clearing|authori[sz]ing)\s+(?:the |our |this )?(?:entire|whole|full)\s+(?:print |production |bulk )?(?:order|run)\b/i.test(q))return [{kind:'production',action:'resume',groups:['qty']}];
  // A request to leave an existing stop/cancellation untouched is not a new cancellation.
  if(/\b(?:do not|don['’]t|no need to|never)\s+(?:cancel|pause|stop|suspend|hold|halt|withdraw)\b/i.test(q))return [];
  if(/\b(?:do not|don['’]t|must not|may not|shall not|should not|cannot|can['’]t|not permitted to|not authori[sz]ed to|not yet)\s+(?:resume|restart|release|clear)\b/i.test(q)){
    const keys=targetLines(q);
    if(keys.length)return keys.map(key=>({kind:'lineInstruction',action:'hold',key,groups:['qty']}));
    if(printing.test(q))return [{kind:'production',action:'hold',groups:['qty']}];
  }
  const exclusiveSample=sampleOnly.test(q)||sampleWords.test(q)&&/\b(?:only (?:authori[sz]ed?|approved?|allowed?|permit(?:ted)?|released?|cleared?|sign(?:ed)? off)|(?:samples?|proofs?|mock[- ]?ups?|dumm(?:y|ies)) alone|nothing (?:beyond|except|but))\b/i.test(q);
  const onlySamples=exclusiveSample&&sampleAuthorization.test(q)&&!quoteOnly.test(q);
  const lineKeys=targetLines(q);
  if(lineContext&&!lineKeys.length)lineKeys.push(lineContext);
  const ticket=ticketInstruction(q);
  const deferred=/\b(?:bulk|production|press|printing)\s+(?:permission|authori[sz]ation|approval|release|clearance)\b.{0,40}\b(?:will (?:follow|come|be sent|be issued)|is pending|still due|is outstanding)|\b(?:still owe|will send|have yet to (?:issue|send))\b.{0,42}\b(?:permission|approval|release|clearance) for (?:bulk |mass )?(?:printing|production)\b/i.test(q);
  if(ticket||deferred){
    const action=deferred?'hold':ticket;
    return lineKeys.length?lineKeys.map(key=>({kind:'lineInstruction',action,key,groups:['qty']})):[{kind:'production',action,groups:['qty']}];
  }
  const grouped=q.match(/\b(both|all (?:listed|named|the|of these))\s+(?:(?:remaining|active|listed)\s+)?(?:(?:print|production)\s+)?(?:items|designs|runs|variants|artworks|skus|lines)\b/i);
  if(grouped&&holdInstruction.test(q)&&!tentativeStop.test(q))return [{kind:'lineGroupInstruction',action:'hold',groups:['qty'],...(/^both$/i.test(grouped[1])?{expectedCount:2}:{})}];
  const suspended=holdInstruction.test(q)||isPressHold(q);
  const allowedStart=/(?:^\s*|\b(?:you|we|the (?:printer|factory)) (?:may|can) (?:now )?|\bplease (?:now )?)(?:(?:start|begin|commence)\s+(?:(?:the|our|this|bulk|full|mass|print|production)\s+)*(?:run|printing|production|press(?:es)?)|(?:begin|start|print|produce|run)\s+all\s+(?:[\d,]+\s+)?(?:folding\s+)?(?:cartons?|boxes))\b/i.test(q);
  const thirdParty=/\b(?:printer|supplier|vendor|factory)\s+(?:says?|claims?|thinks?|intends?|plans?|would like)\b/i.test(q);
  const cleared=(clearInstruction.test(q)||allowedStart)&&presentApproval(q)&&!gate.test(q)&&!tentativeStop.test(q)&&!maybe.test(q)&&!thirdParty;
  if(lineKeys.length&&(onlySamples||suspended||cleared)){
    if(tentativeStop.test(q))return [{kind:'openChange',groups:['qty'],keys:lineKeys}];
    if(onlySamples||suspended)return lineKeys.map(key=>({kind:'lineInstruction',action:'hold',key,groups:['qty'],...(onlySamples?{samplesOnly:true}:{})}));
    if(cleared&&(printing.test(q)||/\b(?:resume|restart|reinstate|lift(?:ed)? the hold)\b/i.test(q)))return lineKeys.map(key=>({kind:'lineInstruction',action:'resume',key,groups:['qty']}));
  }
  if(!lineKeys.length&&/\b(?:its|that (?:line|design|version|variant)['’]s)\b/i.test(q)&&(cleared||suspended))return [{kind:'openChange',groups:['qty'],keys:[]}];
  if(onlySamples)return [{kind:'production',action:tentativeStop.test(q)?'verifyStop':'hold',groups:['qty'],samplesOnly:true}];
  if(/^(?:please )?(?:hold|pause|suspend|stop) (?:our |the |this )?(?:full |bulk |production |print )?run\b/i.test(q))return [{kind:'production',action:'hold',groups:['qty']}];
  if(!lineKeys.length&&suspended&&/\b(?:this|that|one|affected|selected)\s+(?:sku|design|artwork|variant|line)\b/i.test(q)&&! /\b(?:all production|whole order|entire order)\b/i.test(q))return [{kind:'openChange',groups:['qty'],keys:[]}];
  const scope=/\b(?:production|printing|print(?:ing)? run|press(?:es)?|(?:bulk|main|retail|full) run|factory job|this order)\b/i;
  const permission=/\b(?:sign[- ]?off|(?:written|signed) (?:confirmation|release)|clearance|permission|green[- ]?light|go[- ]?ahead|consent|production release|authori[sz]ation)\b/i;
  const unresolved=/\b(?:await(?:ing)?|still need|outstanding|pending|no longer|no|not|without|missing|only (?:once|with|when)|not yet|withheld|blocked|on ice|on standby)\b/i;
  const explicitlyBlocked=/\b(?:production|print(?:ing)?|(?:print|main|bulk) run|this order)\b.{0,28}\b(?:blocked|shelved|on ice|on standby)\b/i.test(q);
  if(explicitlyBlocked)return lineKeys.length?lineKeys.map(key=>({kind:'lineInstruction',action:'hold',key,groups:['qty']})):[{kind:'production',action:'hold',groups:['qty']}];
  const verify=scope.test(q)&&(permission.test(q)&&unresolved.test(q)||/\b(?:whether|unclear|disputed|not sure)\b/i.test(q)&&(clearInstruction.test(q)||suspended));
  if(verify&&!isPressHold(q))return [lineKeys.length?{kind:'openChange',groups:['qty'],keys:lineKeys}:{kind:'production',action:'verifyStop',groups:['qty']}];
  if(/\b(?:foil|varnish|lamination|ink|board|material|dimensions?|size|sample|proof|dumm(?:y|ies)|mock[- ]?up)\b/i.test(q)&&!isPressHold(q)&&!/(?:production|order|press|printing)\s+(?:on hold|until|pending|must wait)|(?:hold|pause|cancel|resume|restart)\s+(?:all |the |this )?(?:production|printing|order)/i.test(q))return [];
  const legacy=legacyOrderInstruction(q);
  if(legacy==='cancel'||legacy==='resume'&&cleared)return [{kind:'production',action:legacy,groups:['qty']}];
  if(isPressHold(q)){
    const hypothetical=tentativeStop.test(q)||/\bif (?:we|you|they) (?:decide|choose|want|intend|prefer)\b/i.test(q);
    return [{kind:'production',action:hypothetical?'verifyStop':'hold',groups:['qty']}];
  }
  if(legacy&&legacy!=='resume')return [{kind:'production',action:legacy,groups:['qty']}];
  if(cleared&&printing.test(q)&&(allowedStart||/\b(?:go ahead with|proceed with|resume|restart|released? (?:all|the|this|our)|(?:production|order|print run|printing) (?:is (?:now )?|has been )(?:released|cleared)|(?:may|can) (?:now )?(?:go to press|start printing|begin production))\b/i.test(q)))return [{kind:'production',action:'resume',groups:['qty']}];
  return [];
}
function withdrawal(q,put){
  let matched=false;
  const cancel=q.match(new RegExp(String.raw`\bcancel\s+(?:the\s+)?(?:(?:artwork|sku|design)\s+)?(${named})\b|\b(${named})\s+(?:remains?|is|stays)\s+cancel(?:led|ed)\b`,'i'));
  if(cancel&&validName(cancel[1]||cancel[2])){put(keyForVariant(cancel[1]||cancel[2]),'0',{cancelled:true});matched=true;}
  if(/\b(?:withdraw|revoke|rescind)\b/i.test(q)){
    if(/\btotal\b/i.test(q)){put('total','',{withdrawn:true});matched=true;}
    const list=q.match(/\b(?:for|of)\s+(.+?)(?=\s+(?:while|until|pending)|[.;]|$)/i)?.[1]||'';
    for(const word of list.match(/\b[A-Z][A-Za-z0-9_-]+\b/g)||[]){if(validName(word)){put(keyForVariant(word),'',{withdrawn:true});matched=true;}}
  }
  const cut=q.match(/\b(?:strike|cross|scratch|take|remove|delete|erase|withdraw|revoke|rescind|void|discard)\s+(?:out\s+)?(?:the |our |that |previous |old |earlier )*([\d,]+)\s*(?:cartons?|boxes|units?|pieces?|pcs)?\s*(?:figure|quantity|number|total|count)?\s*(?:off|out of|from|on)\s+(?:our |the |this |your )*(?:order(?: sheet)?|print (?:ticket|release)|purchase order|PO|booking)\b|\b(?:previous|prior|earlier|old|original|current|stated)\s+(?:order\s+|production\s+|released\s+)?(?:quantity|total|count|number)\s+(?:(?:is|has|been|now|hereby)\s+)+(?:withdrawn|void(?:ed)?|cancelled|rescinded|no longer (?:valid|authori[sz]ed))\b/i);
  const revoke=/\b(?:withdraw|revoke|rescind|void|cancel|discard|disregard|scratch|strike)\s+(?:(?:the|our|that|earlier|previous|old|original|production|order|released|prior)\s+)*(?:quantity|total|count|number|figure)\b/i.test(q);
  if(cut||revoke){
    const target=q.match(new RegExp(String.raw`\b(?:quantity|count|number|figure)\s+(?:for|of)\s+(?:the\s+)?(?:sku\s+)?(${named})\b`,'i'))?.[1];
    if(target&&namedOperand(target))put(keyForVariant(target),'',{withdrawn:true});
    else put('total','',{withdrawn:true});
    matched=true;
  }
  return matched;
}
function assignedName(value){
  const label=value?.trim().replace(/^["“']|["”']$/g,'')||'';
  const words=label.split(/\s+/);
  return words.length<=4&&keyForVariant(label)&&words.every(word=>validName(word,true))?label:'';
}
function variantChanges(q){
  const phrase=String.raw`["“']?(${named}(?:\s+${named}){0,3})["”']?`;
  const end=String.raw`(?=\s*(?:[.;,!?]|$))`;
  const rename=q.match(new RegExp(String.raw`(?:^|[:,]\s*)\s*(?:the\s+)?(?:(?:sku|design|artwork|variant)\s+)?${phrase}\s+(?:is|was|has been|will be|should be)\s+(?:now\s+)?(?:called|renamed|labelled|labeled|known as|listed as)\s+(?:to\s+)?${phrase}${end}|\b(?:rename|relabel|re-name|change the name of)\s+(?:the\s+)?(?:(?:sku|design|artwork|variant)\s+)?${phrase}\s+(?:as|to)\s+${phrase}${end}`,'i'));
  if(rename){
    const from=keyForVariant(assignedName(rename[1]||rename[3])),to=keyForVariant(assignedName(rename[2]||rename[4]));
    if(from&&to&&from!==to)return {kind:'variantRename',from,to,groups:['qty']};
  }
  const label=String.raw`["“']?(${named})["”']?`;
  const operand=String.raw`(?:the\s+)?(?:(?:sku|design|artwork|variant)\s+)?${label}(?:\s+(?:line|quantity|allocation|count))?`;
  const change=q.match(new RegExp(String.raw`\b(take|subtract|remove|deduct|knock|add)\s+${Q}\s*(?:${units}\s+)?(?:off|from|to|onto)\s+${operand}\b`,'i'));
  if(change&&namedOperand(change[4])){
    const amount=unitsCount(change[2],change[3]);
    if(amount)return {kind:'quantityDelta',key:keyForVariant(change[4]),delta:(/^add$/i.test(change[1])?1:-1)*Number(amount),groups:['qty']};
  }
  const by=q.match(new RegExp(String.raw`\b(cut|reduce|lower|decrease|trim|increase|raise|bump)\s+${operand}\s+by\s+${Q}\b`,'i'));
  if(by&&namedOperand(by[2])){
    const amount=unitsCount(by[3],by[4]);
    if(amount)return {kind:'quantityDelta',key:keyForVariant(by[2]),delta:(/^(?:increase|raise|bump)$/i.test(by[1])?1:-1)*Number(amount),groups:['qty']};
  }
  return null;
}
function alternativeQuote(q){
  if(riskHistory.test(q)||! /\b\d[\d,]*\b/.test(q))return false;
  const request=/\b(?:would|could|can) you (?:please )?(?:cost|price|quote|estimate)|\b(?:please )?(?:show|give|send|provide|quote|price|cost)\b.{0,60}\b(?:price breaks?|price tiers?|prices?|costs?|quotes?|estimate|instead|options?)\b/i.test(q);
  return request&&(quoteOnly.test(q)||/\b(?:freight|shipping|delivery) (?:rate|price|quote|estimate|cost)\b/i.test(q)||/\b(?:instead|alternative|for comparison|as an option|costing|price breaks?)\b/i.test(q));
}
function splitNames(text){
  return text.trim().replace(/^(?:(?:the )?(?:artworks?|skus?|designs?|versions?|variants?|labels?|colou?rs?))\s*[:—-]?\s*/i,'')
    .replace(/[.;:!?]+$/g,'').split(/\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&)\s+/i);
}
function scanSharedCount(q,put) {
  const per=String.raw`(?:each|apiece|per\s+(?:design|artwork|sku|version|variant|label))`;
  const list=String.raw`((?:${named}\s*,\s*)*${named}\s*[,]?\s+(?:and|&)\s+${named})`;
  const after=q.match(new RegExp(String.raw`${Q}\s+(?:${units}\s+)?(?:${per}\s+(?:for|of|on|across)|(?:for|of)\s+each\s+of)\s+(?:(?:the\s+)?(?:artworks?|designs?|variants?|skus?|versions?|labels?)\s*[:—-]?\s*)?([^.!?;]+)`,'i'));
  const before=!after&&q.match(new RegExp(String.raw`${list}\s*(?:[:,—-]\s*|\s+(?:(?:get|are|at|need|require|take|will be|should be)\s+))${Q}\s+(?:${units}\s+)?${per}\b`,'i'));
  if(!after&&!before)return false;
  const names=splitNames(after?after[3]:before[1]).map(assignedName),value=unitsCount(after?after[1]:before[2],after?after[2]:before[3]);
  if(!value||names.length<2||names.some(n=>!n)||new Set(names.map(keyForVariant)).size!==names.length)return false;
  for(const name of names)put(keyForVariant(name),value);
  put('count',String(names.length));
  return true;
}
function orderedAllocation(q){
  if(!/\brespectively\b/i.test(q))return null;
  const join=String.raw`(?:\s*\/+\s*|\s*,\s+(?:(?:and|&)\s+)?|\s+(?:and|&)\s+)`;
  const amount=String.raw`${N}(?:\s+dozen)?(?:\s+${units})?`;
  const series=String.raw`(${amount}(?:${join}${amount})+)`;
  const forward=q.match(new RegExp(String.raw`${series}\s+(?:for|to|against)\s+(.+?)\s*,?\s+respectively\b`,'i'));
  const reverse=!forward&&q.match(new RegExp(String.raw`(?:^|[:;]\s*|\b(?:file names|artworks|skus|designs|variants)\s+)(.+?)(?:\s*[:—–]\s*|\s+(?:get|receive|take|are allocated|are assigned|will receive|will get)\s+)${series}\s*,?\s+respectively\b`,'i'));
  if(!forward&&!reverse)return null;
  const rawNames=(forward?forward[2]:reverse[1]).replace(/^(?:(?:the|our)\s+)?(?:files?|artworks?|skus?|variants?|designs?)\s+/i,'');
  const labels=rawNames.split(new RegExp(join,'i')).map(assignedName);
  const quantities=(forward?forward[1]:reverse[2]).split(new RegExp(join,'i')).map(part=>{
    const m=part.trim().match(new RegExp(String.raw`^${Q}(?:\s+${units})?$`,'i'));
    return m?unitsCount(m[1],m[2]):null;
  });
  const keys=labels.filter(Boolean).map(keyForVariant);
  if(!keys.length||keys.length!==labels.length||keys.length!==quantities.length||new Set(keys).size!==keys.length||quantities.some(qty=>!qty))return {keys,pairs:[]};
  return {keys,pairs:keys.map((key,i)=>[key,quantities[i]])};
}
function scanQuantities(q,put,flag){
  const add=(key,n,scale)=>{const v=unitsCount(n,scale);if(key&&v)put(key,v);};
  const totalPositions=new Set(),compoundPositions=new Set();
  const addWhole=match=>{
    totalPositions.add(match.index+match[0].lastIndexOf(match[1]));
    add('total',match[1],match[2]);
  };
  const count=q.match(/(?<![\w./#–—-])\b(one|two|three|four|five|six|seven|eight|\d{1,2})\s+(?:(?:artwork|print|colour|color|final print)\s+)?(?:designs?|artworks?|versions?|variants?|skus?|quantities)\b/i);
  if(count)put('count',String(numbers[count[1].toLowerCase()]||Number(count[1])));
  if(/\b(?:single (?:artwork|design|sku|version)|all (?:the )?same artwork|all (?:in|carry) the [\w-]+ artwork)\b/i.test(q))put('count','1');
  const listNames=q.match(/\bacross\s+([A-Z][\w-]*(?:,\s*[A-Z][\w-]*)*\s+and\s+[A-Z][\w-]*)\b/);
  if(listNames){const names=splitNames(listNames[1]);if(names.every(v=>validName(v)))put('count',String(names.length));}
  if(scanSharedCount(q,put))return;
  const prefix=String.raw`\b(?:please\s+(?:run|quote)(?:\s+(?:us|for))?|(?:book|reserve|make|rebook)|we\s+(?:now\s+)?(?:need|require|want|are ordering|have ordered|order|have released)|we['’]re ordering|we['’]ve (?:placed|ordered)|(?:production\s+|purchase\s+)?order(?:\s+(?:is for|is|states|for|of|covers|comes to))?|(?:PO|release)(?:\s+(?:now\s+)?(?:is for|is|for|covers|states|calls for))?|(?:retail|production|print)\s+run(?:\s+for\s+(?:project\s+)?[\w-]+)?\s+(?:is|calls for)|(?:booking|order|print)\s+sheet\s+(?:calls for|says|lists|shows)|(?:a|another|revised)\s+(?:count|figure|quantity)\s*(?:of|is|:)|quantity\s+of|confirmed\s+order\s+for)\s+`;
  const totalPatterns=[
    String.raw`\b(?:grand\s+|order\s+|revised\s+)?total(?:\s+(?:quantity|qty|order|of|is|remains|stays|will be|to|at|now))*\s*[:=]?\s*${Q}`,
    String.raw`${Q}\s*(?:(?:saleable|printed|production|folding)\s+)*(?:(?:cartons?|units?|pieces?|boxes|pcs)\s*)?(?:in\s+total|altogether|overall|total\b)`,
    String.raw`\b(?:QTY|order quantity|order qty)\s*[:=]\s*${Q}`,
    String.raw`${Q}\s+${units}\s+(?:(?:booked|listed|shown)\s+)?on\s+(?:the|our|this)\s+(?:PO|purchase order|order sheet)\b`,
    String.raw`\b(?:start|begin|release|commence)\s+(?:the\s+)?(?:full|whole|entire)\s+(?:(?:production|print|bulk)\s+)?(?:run|order)\s+(?:of|for)\s+${Q}\s+${units}`
  ];
  for(const [index,pattern] of totalPatterns.entries())for(const m of q.matchAll(new RegExp(pattern,'gi'))){
    if(index===0&&/\b(?:in|\d+)\s*$/i.test(q.slice(0,m.index)))continue;
    if(index===4&&(variantTopic(q)||targetLines(q).length||/\bfor (?:the )?(?:sku|artwork|variant|design|line)\b/i.test(q)))continue;
    addWhole(m);
  }
  if(!/\b(?:each|per|from|instead)\b/i.test(q)){
    const pattern=new RegExp(prefix+Q+String.raw`\s+(?:(?:saleable|printed|production|finished)\s+)*(?:([A-Za-z][\w-]*)\s+)?${units}`,'gi');
    for(const m of q.matchAll(pattern)){
      const sku=m[3],after=q.slice(m.index+m[0].length);
      if(/\b(?:per\s+|each\b)/i.test(after))continue;
      if(new RegExp(String.raw`^\s+(?:of\s+|for\s+)?(?:the\s+)?(?:${color}|sku\b)`,'i').test(after))continue;
      const allocated=after.match(new RegExp(String.raw`^\s+(?:of|for)\s+(${named})\b`));
      if(allocated&&validName(allocated[1])&&/\b(?:and\s+(?:the other\s+)?[\d,]+|allocate|split|set aside|per (?:design|artwork))\b/i.test(q))continue;
      if(sku&&validName(sku)){add(keyForVariant(sku),m[1],m[2]);if(!/\b(?:(?:1|one) artwork|single design|all the same|only design)\b/i.test(q))continue;}
      addWhole(m);
    }
  }
  const ordered=orderedAllocation(q);
  if(ordered){
    if(ordered.pairs.length)for(const [key,qty] of ordered.pairs)put(key,qty);
    else flag({kind:'openChange',groups:['qty'],keys:ordered.keys});
    return;
  }
  const annotated=new RegExp(String.raw`(?:^|[:,;]\s*)(${named}(?:\s+${named}){0,3})\s*\(([^()]{1,70})\)\s*[:=—–-]\s*${Q}(?:\s+${units})?\s*(?=[.;,]|$)`,'gi');
  for(const m of q.matchAll(annotated))if(assignedName(m[1])&&!/\b(?:price|cost|sample|unit rate|forecast|suggested|earlier|previous|expired)\b/i.test(m[2]))add(keyForVariant(m[1]),m[3],m[4]);
  const numberName=new RegExp(String.raw`${Q}\s*(?:pieces?\s+|pcs\s+|units?\s+|cartons?\s+)?(?:of\s+|for\s+)?(?:the\s+)?(${named})\b`,'g');
  const forward=[];
  for(const m of q.matchAll(numberName))if(validName(m[3]))forward.push(m);
  const lists=/\b(?:split|breakdown|artworks?|versions?|designs?|allocation|quantities|reissued|print count)\b/i.test(q)||forward.length>=2;
  for(const m of forward){
    const following=q.slice(m.index+m[0].length).match(/^(?:\s+[A-Z][A-Za-z0-9_-]*){1,3}\b/)?.[0]||'';
    const label=following?assignedName(m[3]+following):m[3];
    if(label&&(lists||Object.hasOwn(colors,label.toLowerCase())))add(keyForVariant(label),m[1],m[2]);
  }
  const compoundLine=new RegExp(String.raw`\b(?:amend|set|change|adjust|revise|increase|reduce|keep|correct)\s+(?:(?:just|the|only)\s+)*(${named}(?:\s+${named}){1,3})\s+(?:line|design|version|variant|artwork|sku)\s+(?:from\s+[\d,]+\s+to|to|at|is)\s+${Q}`,'gi');
  for(const m of q.matchAll(compoundLine))if(assignedName(m[1])){
    add(keyForVariant(m[1]),m[2],m[3]);compoundPositions.add(m.index+m[0].lastIndexOf(m[2]));
  }
  const nameBefore=new RegExp(String.raw`\b(${named})\b(?:\s+(?:version|design|cartons?|edition|variant|line(?: item)?|quantity|qty|artwork))?(?:\s+(from\s+[\d,]+\s+to|to|at|is(?:\s+fixed)?(?:\s+at)?|remains(?:\s+at)?|stays(?:\s+at)?|should be|will be))?\s*([:=–-]?)\s*${Q}`,'gi');
  for(const m of q.matchAll(nameBefore)){
    const quantityAt=m.index+m[0].lastIndexOf(m[4]);
    if(!validName(m[1])||totalPositions.has(quantityAt)||compoundPositions.has(quantityAt))continue;
    const before=q.slice(0,m.index),after=q.slice(m.index+m[0].length);
    const position=!before.trim()||/[:,;|]\s*$|\b(?:and|amend|change|set|make|keep|raise|increase|reduce|correct|adjust|revise|update)\s+(?:(?:just|only|the)\s+)*$/i.test(before);
    const unitAfter=new RegExp(String.raw`^\s+${units}`,'i').test(after);
    // A capitalised heading before a total (e.g. “Confirmed: … in total”) is not an artwork.
    if(m[3]&&/^\s+(?:(?:(?:saleable|folding|printed|production)\s+)*(?:cartons?|boxes|pieces?|units?|pcs)\s+)?(?:in total|overall|altogether|total|across|for the (?:order|run))\b/i.test(after))continue;
    if(/^\s*(?:(?:[x×*]|by)\s*\d|(?:gsm|pt|mm|cm|inches|kg|days?|weeks?|hours?|percent)\b|%)/i.test(after)||/\b(?:project|campaign|job|brand)\s+$/i.test(before))continue;
    if((m[2]&&(position||lists||Object.hasOwn(colors,m[1].toLowerCase())||/\b(?:from|stays|remains|fixed)\b/i.test(m[2])))||(position&&(unitAfter||lists||Object.hasOwn(colors,m[1].toLowerCase()))))add(keyForVariant(m[1]),m[4],m[5]);
  }
  const assigned=new RegExp(String.raw`${Q}\s*(?:${units}\s+)?(?:(?:sit|sits|go|goes|fall|falls|belong|belongs)\s+(?:under|to|against)|(?:allocated|assigned|booked)\s+(?:to|for)|against|for)\s+(?:the\s+)?(${named})\b`,'gi');
  for(const m of q.matchAll(assigned))if(validName(m[3])&&(lists||/\b(?:set aside|allocate|per design|breakdown|other\s+\d|and\s+\d|for\s+\w+\s+and)\b/i.test(q)))add(keyForVariant(m[3]),m[1],m[2]);
  const skuBefore=new RegExp(String.raw`\b(?:sku|artwork|design|variant)\s+["']?(${named})["']?\s*(?:[:=–-]|\bis\b|\bto\b|\bfrom\s+[\d,]+\s+to\b)\s*${Q}`,'gi');
  for(const m of q.matchAll(skuBefore))if(validName(m[1],true))add(keyForVariant(m[1]),m[2],m[3]);
  const afterSku=new RegExp(String.raw`${Q}\s*(?:units?|pcs|pieces?|cartons?|boxes)?\s*(?:of|for)\s+(?:sku|design|artwork|variant)\s+(${named})`,'gi');
  for(const m of q.matchAll(afterSku))if(validName(m[3],true))add(keyForVariant(m[3]),m[1],m[2]);
  const carries=q.match(new RegExp(String.raw`\ball\s+${Q}\s+(?:carry|use|have)\s+the\s+(${named})\s+artwork`,'i'));
  if(carries&&validName(carries[3],true)){add(keyForVariant(carries[3]),carries[1],carries[2]);put('count','1');}
}
export function sizeBasis(q){
  if(/\b(?:product|bottle|jar|item|candle)(?:\s+itself)?\s+(?:is|size|dimensions?|measures)\b/i.test(q))return 'product';
  if(/\b(?:inside|internal|inner)\b/i.test(q)&&!/\b(?:outside|external|outer)\b/i.test(q))return 'inner';
  if(/\b(?:outside|external|outer)\b/i.test(q)&&!/\b(?:inside|internal|inner)\b/i.test(q))return 'outer';
  return '';
}
function scanMeasure(q,put){
  const pattern=/(\d+(?:\.\d+)?)\s*(mm|cm|inches|inch)?\s*(?:[x×*]|\bby\b)\s*(\d+(?:\.\d+)?)\s*(mm|cm|inches|inch)?\s*(?:[x×*]|\bby\b)\s*(\d+(?:\.\d+)?)(?:\s*(mm\b|cm\b|inches\b|inch\b|in\b|"))?/gi;
  let found=false;
  for(const m of q.matchAll(pattern)){
    const basis=sizeBasis(q),unitList=[m[2],m[4],m[6]].filter(Boolean).map(s=>/^(?:in|")/i.test(s)?'in':s.toLowerCase());
    if(new Set(unitList).size>1||[m[1],m[3],m[5]].some(n=>Number(n)<=0))continue;
    const key=({inner:'sizeInner',outer:'sizeOuter',product:'productSize'})[basis]||'size';
    put(key,[m[1],m[3],m[5]].join(' × ')+(unitList.length?' '+unitList[0]:''));found=true;
  }
  if(!found&&/\b(?:dimensions?|measurements?|size|these are|those are)\b/i.test(q)){
    const basis=sizeBasis(q);if(basis)put('basis',basis);
  }
}
function scanDates(q,put,scope=''){
  const matches=[...q.matchAll(datePattern)];
  for(const [index,m] of matches.entries()){
    const before=q.slice(index?matches[index-1].index+matches[index-1][0].length:0,m.index).split(/\band\b|;/i).at(-1);
    const after=q.slice(m.index+m[0].length,index+1<matches.length?matches[index+1].index:q.length).split(/\band\b|;/i)[0];
    const classify=s=>{
      const words=[...s.matchAll(/\b(deliver(?:y|ed)?|arriv(?:al|e|ed)|in[- ]hands?|reach|at our (?:\w+\s+)?warehouse|dispatch(?:ed)?|ship(?:ped|ping)?|ex[- ]factory|truck collection|collect(?:ion|ed)?(?=[^.]{0,80}\b(?:factory|plant|printer)|\s+from)|leave (?:your|the|our) (?:plant|factory)|pick[- ]?up|plant collection)\b/gi)];
      const term=words.at(-1)?.[1]?.toLowerCase()||'';
      return !term?'':/^(dispatch|ship|ex[- ]factory|truck collection|collect|leave|pick|plant collection)/.test(term)?'dispatch':'delivery';
    };
    const unknown=/\b(?:no|unknown|unspecified)\b.{0,45}\b(?:stage|milestone|format)\b|\bwhether\b.{0,30}\b(?:ship|deliver)/i.test(q);
    const key=scope||(unknown?'date':classify(before)||classify(after)||'date');put(key,m[0]);
  }
}
function scanFinish(q,put){
  const board=q.match(/\b(?:\d{2,4}\s*(?:gsm|g\/m2|g\/m²)|\d{1,3}\s*pt)(?:\s+(?:SBS|FBB|GC1|GC2|kraft|ivory|folding|paperboard|boxboard|board|cardstock)){0,3}\b|\b(?:SBS|FBB|kraft)\s+(?:board|paperboard)\b/i);
  if(board)put('material',board[0]);
  const finish=q.match(/\b(?:no lamination|(?:matte|matt|glossy|gloss|satin|soft[- ]touch)\s+(?:aqueous\s+)?(?:lamination|finish|varnish|coating))\b/i);if(finish)put('finish',finish[0]);
  const negative=q.match(negativeFoil);
  const foil=negative?(/^no\s+/i.test(negative[0])?negative[0]:['no',negative[1]||negative[2],'foil'].filter(Boolean).join(' ')):q.match(/\b(?:gold|silver)\s+foil\b/i)?.[0];
  if(foil)put(/\blid\b/i.test(q)?'lidFoil':'foil',foil);
  const ink=q.match(/\b(?:CMYK|black ink|(?:one|two|three|four|\d+)\s+(?:spot\s+)?colou?rs?)\s+(?:on (?:the )?)?(?:outside|inside|both sides)\b/i);if(ink)put('print',ink[0]);
}
function layoutColumns(q){
  const delimiter=q.includes('|')?'|':q.includes('\t')?'\t':q.includes(',')?',':/\s{2,}/.test(q)?'spaces':'';
  if(!delimiter)return null;
  const cells=tableCells(q,delimiter);
  const label=cells.findIndex(cell=>/^(?:sku|variant|artwork|design|item|name|label|colou?r)(?:\s+(?:name|code|id))?$/i.test(cell));
  const quantities=cells.flatMap((cell,i)=>/^(?:(?:production|retail|ordered|order|print|approved|revised|confirmed|current)\s+)?(?:qty\.?|quantity|units|pieces|pcs|cartons|boxes)(?:\s*\((?:pcs|pieces|cartons|units)\))?$/i.test(cell)?[i]:[]);
  return label>=0&&quantities.length?{delimiter,label,quantity:quantities.length===1?quantities[0]:-1,columns:cells.length}:null;
}
function tableCells(q,delimiter){
  const line=q.trim().replace(/^\||\|$/g,'');
  if(delimiter!==',')return line.split(delimiter==='spaces'?/\s{2,}/:delimiter).map(c=>c.trim());
  const cells=[];let value='',quoted=false;
  for(let i=0;i<line.length;i++){
    const char=line[i];
    if(char==='"'){
      if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;
    }else if(char===','&&!quoted){cells.push(value.trim());value='';}
    else value+=char;
  }
  return quoted?[]:[...cells,value.trim()];
}
function readQuantityRow(q,layout,put,flag){
  if(!layout)return false;
  const cells=tableCells(q,layout.delimiter),label=cells[layout.label],raw=cells[layout.quantity]||'';
  if(cells.length<2||!label||!keyForVariant(label)||!validName(label,true))return false;
  const match=numericWords(raw).match(new RegExp(String.raw`^\s*${Q}(?:\s+${units})?\s*[.;]?$`,'i'));
  const value=match&&unitsCount(match[1],match[2]);
  if(!value||cells.length!==layout.columns)flag({kind:'openChange',groups:['qty'],keys:[keyForVariant(label)]});
  else put(keyForVariant(label),value);
  return true;
}
const changeRequest=/\b(?:revis(?:ed|e)|amend(?:ed|ment)?|replac(?:e|ed|ement)|new total|now (?:need|require)|change[ds]?|increase|reduce|correct(?:ed|ion)?|update(?:d)?|adjust(?:ed|ment)?|revisit|rework(?:ed|ing)?|redistribute|reallocate|rebalance|reschedule|push back|bring forward|switch(?:ed)?|substitute|reconfirm|reconsider|supersede[sd]?|retract(?:ed)?|no longer valid|to be agreed|yet to approve)\b/i;
const unchanged=/\b(?:unchanged|untouched|no change|no amendment|stay(?:s)? (?:the same|as booked|as agreed|as written)|still stands?|otherwise stands?|remain(?:s)? (?:as booked|as agreed|the same))\b/i;
function affectedFields(q){
  const keys=[],groups=[];
  const add=(group,...fields)=>{if(!groups.includes(group))groups.push(group);for(const key of fields)if(!keys.includes(key))keys.push(key);};
  if(materialWords.test(q))add('finish','material');
  if(/\b(?:foil|foiling)\b/i.test(q))add('finish',/\blid\b/i.test(q)?'lidFoil':'foil');
  if(/\b(?:varnish|lamination|finish|coating)\b/i.test(q))add('finish','finish');
  if(/\b(?:CMYK|ink|colou?r|swatch)\b/i.test(q))add('finish','print');
  if(/\b(?:size|dimensions?|measurements?|inner|outer|internal|external|inside|outside|die[- ]?line|caliper)\b/i.test(q)){
    const basis=sizeBasis(q);add('size',({inner:'sizeInner',outer:'sizeOuter',product:'productSize'})[basis]||'size');
  }
  if(/\b(?:date|deadline|deliver(?:y)?|dispatch|shipment|arrival|need-by)\b/i.test(q)){
    const key=sampleWords.test(q)?'sampleDate':/\b(?:dispatch|ship(?:ment)?)\b/i.test(q)?'dispatch':/\b(?:deliver(?:y)?|arrival)\b/i.test(q)?'delivery':'date';
    add('timing',key);
  }
  if(/\b(?:quantit(?:y|ies)|qty|totals?|count|number|figure|tally|split|breakdown|(?:re)?allocat(?:e|ion)|run size)\b/i.test(q)||!groups.length&&/\b(?:cartons?|boxes|pieces?|units?|pcs)\b/i.test(q)){
    const variants=targetLines(q);
    for(const m of q.matchAll(new RegExp(String.raw`${Q}\s+(${named})\s+(?:folding\s+)?(?:cartons?|boxes|pieces?|units?|pcs)\b`,'gi'))){
      const key=namedOperand(m[3]);if(key)variants.push(key);
    }
    const target=q.match(new RegExp(String.raw`\b(?:change|alter|amend|adjust|revise|reduce|increase|allocation for|quantity for)\s+(?:(?:just|only|the)\s+)*(${named})\b`,'i'))?.[1];
    if(namedOperand(target)&&!variants.some(k=>k.slice(2).split(' ').includes(target.toLowerCase())))variants.push(keyForVariant(target));
    if(variants.length&&!/\b(?:total|whole order)\b/i.test(q))add('qty',...variants);
    else if(/\b(?:split|breakdown|allocation|quantities)\b/i.test(q))add('qty');
    else add('qty','total');
  }
  return {keys,groups};
}
function priorConfirmation(q){
  if(!/\b(?:keep|retain|continue (?:with|using)|stick (?:with|to)|use|maintain|revert to)\b/i.test(q)||! /\b(?:signed|agreed|approved|confirmed|originally authorised|originally authorized)\b/i.test(q))return null;
  const {keys,groups}=affectedFields(q);
  if(keys.length!==1||/\d/.test(q))return null;
  const match=keys[0]==='material'?q.match(/\b(?:SBS|FBB|GC[12]|kraft|ivory|boxboard|cardstock)\b/i)?.[0]:undefined;
  return {kind:'confirmExisting',keys,groups,...(match?{match}:{})};
}
const explicitlyConfirmed=/\b(?:we (?:hereby |now )?(?:confirm|approve|authori[sz]e)|i (?:hereby |now )?(?:confirm|approve|authori[sz]e)|confirmed\b|approved\b|signed\b|issued (?:order|po|purchase order|release)|reissued (?:the )?(?:order|po|release)|(?:final|finalised|finalized)\s+(?:quantity|total|split|revision|allocation)|(?:allocation|quantity|split)\b.{0,20}\bis final)\b/i;
export function isOrderIdentifier(text,key){
  if(!key.startsWith('v:')||!/\d/.test(key))return false;
  const id=key.slice(2).replace(/[.*+?^$()|[\]\\]/g,'\\$&');
  const own=text.split(/^\s*(?:>|-{2,}\s*(?:original|forwarded) message|begin forwarded message|on .+wrote:)/im)[0];
  return new RegExp('\\b(?:PO|purchase order|order (?:number|no\\.?|ref(?:erence)?))\\s*[:#]?\\s*'+id+'(?=\\W|$)','i').test(own);
}
export function extractRules(text){
  const facts=[],flags=[],seen=new Set();
  if(explicitSupplier({text}))return {facts,flags};
  let layout=null,priorFacts=[],antecedent=null,lastPart=null,permittedSample=null,previousLines=[],dispatchContext=null;
  const parts=sourceParts(text);
  const hasPressContext=parts.some(p=>clauseRole(p.quote)!=='history'&&/\b(?:on (?:the )?press|off (?:the )?press|production slot|start printing|stop printing)\b/i.test(p.quote));
  for(const part of parts){
    const q=part.quote,role=clauseRole(q);
    const flag=details=>flags.push({...part,...details});
    const put=(key,value,extra={})=>{
      if(!key||isOrderIdentifier(text,key))return;
      const signed=role==='current'&&explicitlyConfirmed.test(q)&&! /\b(?:pending|awaiting|without|requires?|needs?|before|until)\b.{0,30}\b(?:signed|confirmed|approved)\b/i.test(q);
      const f={key,value,...part,origin:'rule',...(signed?{confirmed:true}:{}),...extra};
      f.id=evidenceId(f);if(!seen.has(f.id)){seen.add(f.id);facts.push(f);}
    };
    if(/^(?:that|this|these|those) (?:is|are) (?:the |our )?(?:signed|final approved|confirmed) (?:print |production )?(?:spec(?:ification)?s?|quantities|order|instructions?)\b/i.test(q))for(const f of priorFacts)f.confirmed=true;
    priorFacts=[];
    const header=layoutColumns(q);
    if(header){layout=header;continue;}
    if(layout&&/^[- |:\t]+$/.test(q))continue;
    if(readQuantityRow(q,layout,put,flag))continue;
    layout=null;
    const quantityText=numericWords(q);
    const topic=variantTopic(q);
    const adjacent=lastPart&&!/[\r\n]/.test(text.slice(lastPart.end,part.start))&&part.start-lastPart.end<16;
    const refersBack=/\b(?:its|that (?:version|design|variant|line))\b/i.test(q)||adjacent&&!/[.!?。！？]["”']?$/.test(lastPart.quote);
    const reference=topic?{key:topic,start:part.start}:adjacent&&refersBack?antecedent:null;
    const previousDispatch=adjacent?dispatchContext:null;
    dispatchContext=suppliedLabels(q)?{start:part.start,state:'supplied'}:null;
    if(commercialApproval(q))flag({kind:'commercialApproval',groups:['qty']});
    const slot=slotReservation(q,reference?.key);
    if(slot){
      const explicit=q.match(/\b(?:slots|bookings)\s+(?:for|of)\s+(.+?)(?=\s+(?:until|pending|for the)\b|[.;!?]|$)/i);
      const namedOwners=explicit?instructionScope(explicit[1])?.keys||[]:[];
      const owners=namedOwners.length?namedOwners:adjacent&&!slot.key&&/\b(?:their|both|these)\b/i.test(q)?previousLines:[];
      if(owners.length)for(const key of owners)flag({...slot,key});
      else flag(slot);
    }
    const instructions=slot&&!isPressHold(q)&&!startWork.test(q)?[]:executionInstructions(q,reference?.key,hasPressContext);
    const scoped=instructions.filter(f=>f.kind==='lineInstruction');
    previousLines=[...new Set(scoped.map(f=>f.key))];
    antecedent=scoped.length===1&&scoped[0].key!==reference?.key?{key:scoped[0].key,start:part.start}:reference;
    const manufactureSample=role!=='proposal'&&sampleWords.test(q)&&!quoteOnly.test(q)&&!riskHistory.test(q)&&!maybe.test(q)&&!gate.test(q)&&
      /(?:^|\b(?:please|may|can|go ahead (?:and|with)|authori[sz]e you to)\s+)(?:only\s+)?(?:build|make|prepare|produce|cut)\b/i.test(q);
    const sampleKeys=manufactureSample||sampleWords.test(q)&&scoped.some(f=>f.samplesOnly)?targetLines(q):[];
    if(reference?.key&&!sampleKeys.length)sampleKeys.push(reference.key);
    if(manufactureSample){
      if(sampleKeys.length)for(const key of sampleKeys)flag({kind:'samplePermission',key,groups:['qty']});
      else flag({kind:'samplePermission',groups:['qty']});
    }
    const samplePermit=manufactureSample||sampleWords.test(q)&&!maybe.test(q)&&/\b(?:only signed off|only approved|approval covers)\b/i.test(q);
    const earlierSample=adjacent?permittedSample:null;
    permittedSample=samplePermit?{part,keys:sampleKeys}:null;
    const recordInstruction=f=>{
      const sample=earlierSample&&f.action==='hold'&&['production','lineInstruction'].includes(f.kind)&&
        (f.key?earlierSample.keys.includes(f.key):!earlierSample.keys.length)?earlierSample.part:null;
      let dispatchStart=part.start;
      if(f.kind==='dispatchInstruction'){
        if(f.action==='hold'&&!f.condition&&previousDispatch?.state==='waitingLabels'){
          f={...f,condition:'labels'};dispatchStart=previousDispatch.start;
        }else if(f.action==='resume'&&previousDispatch?.state==='supplied')dispatchStart=previousDispatch.start;
        if(f.action==='hold'&&f.condition==='labels')dispatchContext={state:'waitingLabels',start:dispatchStart};
      }
      const evidenceStart=Math.min(dispatchStart,sample?.start??part.start,reference&&f.key===reference.key?reference.start:part.start);
      const span=part.end-evidenceStart<=620&&evidenceStart<part.start?{start:evidenceStart,quote:text.slice(evidenceStart,part.end)}:{};
      flag({...f,...(sample?{samplesOnly:true}:{}),...span});
    };
    for(const f of instructions){
      if(f.kind==='lineGroupInstruction'){
        const active=new Set();
        for(const item of facts.filter(x=>x.key.startsWith('v:'))){
          if(item.withdrawn||item.cancelled||!intValue(item.value))active.delete(item.key);
          else active.add(item.key);
        }
        const known=[...active];
        if(known.length&&(f.expectedCount?known.length===f.expectedCount:true)){
          for(const key of known)recordInstruction({kind:'lineInstruction',action:f.action,groups:f.groups,key});
          continue;
        }
      }
      recordInstruction(f);
    }
    lastPart=part;
    if(instructions.some(f=>f.action!=='resume'))continue;
    if(alternativeQuote(q)){flag({kind:'quoteRequest',groups:['qty']});continue;}
    const {keys,groups}=affectedFields(q);
    const revision=changeRequest.test(q)&&!unchanged.test(q)&&!/^\s*(?:this|that) replaces?\b/i.test(q);
    const before=facts.length;
    const signoffCondition=/\b(?:if|unless|once|when|after|pending|only with|provided|the day (?:we|you|i))\b/i.test(q)&&/\b(?:sign off|approve|gets? the nod|green[- ]?light|clear(?:ed|ance)?|use|apply|switch)\b/i.test(q);
    if(groups.includes('finish')&&signoffCondition&&!['proposal','history','rejected'].includes(role)&&!quoteOnly.test(q)&&! /\b(?:for|on) (?:the |a |our )?(?:samples?|proofs?|dumm(?:y|ies)|mock[- ]?ups?)\b/i.test(q)){
      flag({kind:'openChange',groups:['finish'],keys:keys.filter(k=>['material','finish','foil','lidFoil','print'].includes(k))});continue;
    }
    if(role!=='current'){
      if(role==='scope'&&sampleWords.test(q)&&!quoteOnly.test(q)&&!maybe.test(q))scanDates(q,put,'sampleDate');
      if(/\bpencil(?:l?ed)? in\b/i.test(q))scanDates(q,put,'date');
      if(role==='uncertain'&&groups.length&&!unchanged.test(q)&&((revision&&!quoteOnly.test(q))||/\b(?:only if|subject to|pending)\b/i.test(q)&&materialWords.test(q)))flag({kind:'openChange',groups,keys});
      else if(role==='scope'&&revision&&/\b(?:now need|revised total|replacement order|change (?:the )?total)\b/i.test(q))flag({kind:'unparsed',groups:['qty'],keys:['total']});
      else if(relatedKeys(q).length)flag({kind:role,groups:relatedKeys(q),...(keys.length?{keys}:{})});
      const designs=q.match(/\bbetween the (two|three|four|five|six) (?:artworks?|designs?|versions?)\b/i);
      if(designs&&role==='uncertain'&&!/\bif\b/i.test(q))put('count',String(numbers[designs[1].toLowerCase()]));
      continue;
    }
    if(withdrawal(quantityText,put))continue;
    const change=variantChanges(quantityText);
    if(change){flag(change);continue;}
    const existing=priorConfirmation(q);
    if(existing){flag(existing);continue;}
    scanQuantities(quantityText,put,flag);scanMeasure(q,put);scanFinish(q,put);
    const art=/\b(?:artwork (?:is )?due|due to our designer|artwork approval date|design file deadline)\b/i.test(q);
    if(!/\brespectively\b/i.test(q)||/\b(?:date|dispatch|ship|deliver|arrive|deadline|by)\b/i.test(q))scanDates(q,put,art?'artworkDate':'');
    priorFacts=facts.slice(before);
    if(!priorFacts.some(f=>f.key.startsWith('v:'))&&/\b(?:each\s+(?:for|of)|per (?:design|artwork|sku|variant)|rename|relabel|name correction|new name for)\b/i.test(q)&&!unchanged.test(q)){
      flag({kind:'openChange',groups:['qty'],keys:targetLines(q)});continue;
    }
    if(revision&&groups.length&&!priorFacts.length){
      flag(groups.length===1&&groups[0]==='qty'&&(!keys.length||keys.includes('total'))?{kind:'unparsed',groups,keys}:{kind:'openChange',groups,keys});
    }else if(!priorFacts.length&&!instructions.length&&!unchanged.test(q)&&!noWait.test(q)&&printing.test(q)&&/\b(?:permission|consent|clearance|approval|sign[- ]?off|authori[sz]ation|release|hold|standby|standstill)\b/i.test(q)&&/\b(?:need|await|missing|outstanding|not yet|only|must|still|hold|standby|standstill|withhold)\b/i.test(q)){
      const lines=targetLines(q);
      flag(lines.length?{kind:'openChange',groups:['qty'],keys:lines}:{kind:'production',action:'verifyStop',groups:['qty']});
    }
  }
  return {facts,flags};
}
export function extractMail(text,label,id){const parsed=extractRules(text);return {id,label,text,...parsed,proposals:[],accepted:[],ai:{state:'idle'}};}
