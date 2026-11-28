// Read buyer instructions at clause level. Keep printed samples, pricing and conditional releases separate.
import {forwardedSections} from './mail-boundary.js';
const commercial = /\b(?:bulk|mass production|production (?:run|print|quantit(?:y|ies)|batch|lots?)|commercial (?:print|run|production)|retail run|(?:full|whole|entire|ordered|order) (?:[\w-]+ ){0,2}(?:order|run|quantit(?:y|ies)|batch|lot)|(?:go|straight|directly|release[sd]?|cleared?|ready) to (?:the )?press|into (?:full )?print|go(?:es)? to print|press run)\b/i;
const quantityRun = /\b(?:all|whole|entire|print|produce|make|run(?: off)?|approved for|production of)\s+(?:(?:the|full|ordered|remaining|first|initial)\s+){0,3}\d[\d,]*(?:\s+[\w-]+){0,6}\s+(?:cartons?|units?|boxes|pieces?|packs?|sleeves?|copies)\b|\b(?:put|run)\b.{0,32}\b(?:whole|all|full|entire)\b.{0,18}\d[\d,]*\s+through\b/i;
const authorization = /\b(?:approv(?:e[ds]?|al)|permit(?:ted)?|authori[sz](?:e[ds]?|ation)|releas(?:e[ds]?)|clear(?:ed|ance)?|sign(?:ed(?: off)?|[- ]off)|green[- ]?light|go (?:right |straight |directly )?(?:ahead|to (?:the )?press|into (?:full )?print|through)|proceed|(?:you|we) (?:can|may)|(?:may|can) (?:now )?(?:print|produce|start|begin|run|go)|please (?:go|start|begin|print|run|put|produce|make)|(?:start|begin) (?:the |full )*(?:print|production)|run off|carry on|put\b.{0,45}\bthrough|goes to (?:press|print)|send\b.{0,55}\bto (?:the )?press)\b/i;
const directPrint = /(?:^(?:for [\w -]{1,40},\s*)?|[—–:]\s*)(?:(?:please|kindly|now)\s+)?(?:print|produce|make|run(?: off)?|start|begin|proceed with)\b/i;
const printAction = /\b(?:print(?:ing)?|press|bulk|mass production|produ(?:ce|cing|ction)|(?:press|production) run|run off|(?:full|entire|whole|ordered) (?:order|run|quantity|lot))\b/i;
const nonRelease = /\b(?:not|never|none|neither|no (?:printing|production|bulk|release|permission|authorization|go[- ]ahead)|cannot|(?:is|are|was|were|has|have|does|do|did|wo|would|could|should)n['’]t|can['’]t|mustn['’]t|don['’]t|withhold|withheld|holds?|on ice|parked|revok\w*|rescind\w*|withdraw\w*|cancel\w*|stop(?:ped)?|suspend\w*|paus\w*|pending|until|unless|subject to|await\w*|provided|if|once|after (?:we|I|you|our|the buyer)|yet to|wait(?:ing)? for|before (?:we|I|you|starting|printing|production|releasing))\b|\?/i;
const historicOrProposal = /\b(?:last (?:order|season|year)|prior order|previously|used to|might|would|template|supplier (?:says|said)|factory (?:says|said)|whether|hop(?:e|ing) to|plan(?:ning)? to|expect(?:ing)? to|(?:request|seek|need|await)(?:s|ed|ing)? (?:your |our |my |the )?(?:approval|permission|release)|can you (?:confirm|check)|signed (?:the )?(?:receipt|specification|colour|color|price))\b/i;
const sampleWords = /\b(?:samples?|proofs?|fit check|mock[- ]?ups?|dumm(?:y|ies)|(?:one|single|a) (?:folded|made[- ]up|trial|pre-production) (?:box|carton))\b/i;
const priceWords = /\b(?:price|pricing|quot(?:e|ation)|estimat(?:e|ing)|cost(?:s|ing)?)\b/i;
const productionContinuation = /\b(?:carry on|continue|proceed|go (?:ahead|through)|as (?:before|agreed|stated)|still (?:goes|go)|stands?|remains? (?:valid|in (?:force|effect)|approved)|unchanged)\b/i;
const proofApproval = /\b(?:sign(?:ed|ing)?|approve[ds]?|accept(?:ed)?)\b.{0,28}\b(?:proof|sample|dummy|quote|price|artwork|file|layout)\b/i;

export function isRestricted(q){return nonRelease.test(q);}
export function hasPrintWork(q){return commercial.test(q)||quantityRun.test(q)||printAction.test(q);}
export function isContinuation(q){return productionContinuation.test(q);}
// An offer of press capacity or a report about work to date does not change the buyer's instructions.
export function capacityOffer(q){
  return /\b(?:I|we) (?:can|could) (?:fit|accommodate|squeeze|slot)\b[^.!?;\n]{0,130}\b(?:sheet|press|(?:print|production) run)\b|\b(?:I|we)(?:['’]ve got| have| have got) (?:space|room|capacity)\b[^.!?;\n]{0,95}\b(?:sheet|press|print run)\b|\b(?:I|we) can book (?:press time|a press slot) (?:when|if)\b/i.test(q);
}
export function sampleOffer(q){
  return /\b(?:we|I) (?:can|could|are able to|am able to) (?:make|prepare|produce|send|build)\b[^.!?;\n]{0,100}\b(?:samples?|proofs?|mock-?ups?)\b/i.test(q);
}
export function pressStatusOnly(q){
  return /^(?:(?:neither|no) (?:job|line|design|item|carton|order)s? (?:has|have)|(?:they|we|it|(?:both |the )?(?:job|line|design|item|carton|order)s?) (?:has not|have not|hasn['’]t|haven['’]t)) (?:yet )?(?:gone (?:on|to) (?:the )?press|(?:been )?(?:started|printed|put on (?:the )?press))(?: yet)?[.!]?$/i.test(q.trim());
}
export function digitalProofRequest(q){
  const medium=/\b(?:PDF|digital|electronic|screen|soft|e-?mailed)[ -]+proofs?\b|\b(?:e-?mail|send electronically)\b[^.!?;\n]{0,40}\bproofs?\b/i;
  const request=/(?:^|[,;:]\s*|\b(?:please|kindly|just|could you|would you|can you|you may|you can|we need you to|I need you to)\s+)(?:only )?(?:send|provide|prepare|supply|e-?mail|make|produce)\b|\b(?:just|only) (?:the |an? )?(?:e-?mailed|digital|electronic|PDF) proof\b|\b(?:digital|electronic|PDF) proof only\b/i;
  return medium.test(q)&&request.test(q)&&!/\b(?:do not|don['’]t|no longer|instead of|do we need|might|last (?:season|order|time)|would have|if|unless)\b/i.test(q);
}
export const declinesPhysical=q=>/^(?:we|I) (?:will not|won['’]t|do not|don['’]t) (?:need|want|require) (?:any |the )?(?:printed|physical|press|folded) (?:samples?|proofs?)[.!]?$/i.test(q.trim());
export function buyerScope(q){
  if(capacityOffer(q)||sampleOffer(q)||pressStatusOnly(q))return '';
  if(declinesPhysical(q))return 'hold';
  if(/\b(?:could|would|can) you (?:please )?(?:make|send|courier|supply) (?:me |us )?(?:just |only )?(?:one|two|three|four|\d+) (?:made[- ]up|folded) (?:cartons?|boxes)\b/i.test(q)&&!/\b(?:if|unless|might|instead of)\b/i.test(q))return 'sample';
  if(/^(?:please )?(?:(?:leave|keep|place|put)\b[^.!?;]{0,65}\b(?:on hold|on ice)|(?:stop|hold|suspend) (?:all|any) work)\b/i.test(q)&&/\b(?:including|even) (?:the |all |any )?(?:samples?|proofs?)\b/i.test(q))return 'hold';
  if(digitalProofRequest(q)&&!/\b(?:print run|mass production|go to press|bulk (?:print|production)|full (?:run|order))\b/i.test(q)&&
     !/\b(?:no|hold|stop|withdraw|await|wait for|before|signed|approved|received|attached|has been|will be)\b/i.test(q))return 'sample';
  if(/^(?:a|one|two|three|four|\d+)\s+[^.!?;]{0,75}\b(?:samples?|proofs?|dumm(?:y|ies))\b[^.!?;]{0,80}\bwould (?:be (?:lovely|great|perfect|fine|ideal)|work for (?:me|us))[.!]?$/i.test(q)&&!/\b(?:if|unless|once|after|subject to)\b/i.test(q))return 'sample';
  if(/\b(?:take|keep|leave|pull|remove)\b[^?!;]{0,75}\b(?:off|from|out of) (?:the |your |our )?(?:print(?:ing)? |press )?sheet\b/i.test(q))return 'hold';
  if(/\b(?:I|we|the buyer)\s+(?:will|shall|intend to|plan to)\s+(?:sign[ -]?off|approv[e]|confirm|authori[sz]e|release)\b/i.test(q))return 'verify';
  if(/\bno (?:new |further )?(?:print )?(?:approvals?|permissions?|releases?) (?:are |were |will be )?(?:being )?(?:issued|withdrawn|changed)\b|\bno change to (?:the |our )?(?:print )?(?:permission|approval)\b/i.test(q))return '';
  if(/\bno (?:[\w-]+\s+){0,3}(?:authority|authorization|permission|go[- ]ahead)\b|^\s*no (?:[\w-]+ ){0,7}(?:may|can|released|approved|authori[sz]ed|cleared)\b/i.test(q))return 'hold';
  if(historicOrProposal.test(q))return '';
  if(/\b(?:take|keep|leave|pull|remove)\b[^?!;]{0,75}\b(?:off|from|out of)\s+(?:the )?(?:production |print |press )?(?:schedule|press|production|run|printing)\b/i.test(q))return 'hold';
  const separateOrder=/\b(?:and|then|so)\s+(?:(?:you (?:may|can)|please|we (?:release|approve)) )?(?:start|begin|print|produce|run|go (?:ahead|to press))\b/i.test(q);
  if(!separateOrder&&priceWords.test(q)&&/\b(?:approv\w*|accept\w*|agree\w*|confirm\w*|sign\w*)\b.{0,35}\b(?:price|pricing|cost|quote|quotation|estimate)\b|\b(?:price|pricing|cost|quote|quotation|estimate)\b.{0,75}\b(?:approved|accepted|signed|agreed|confirmed)\b/i.test(q))return 'price';
  if(!separateOrder&&/\b(?:for (?:our |the )?(?:archive|records)|receipt only|signature only|filing purposes|(?:their|her|his|the old) (?:note|instruction) (?:read|said|was))\b/i.test(q))return '';
  const limitedSample=sampleWords.test(q)&&(/\b(?:only|solely|one|single|pair|two|just|fit|dummy|made[- ]up|samples? (?:cartons?|units?|boxes)|printed samples?)\b/i.test(q)||/\b(?:no|not for|before)\b.{0,29}\b(?:bulk|production|releas)/i.test(q));
  if(limitedSample&&!separateOrder&&!/\b(?:bulk|production|full order)\b.{0,24}\bapproved\b/i.test(q))return 'sample';
  if(nonRelease.test(q)){
    if(priceWords.test(q)&&(!printAction.test(q)||/\b(?:quote|price) (?:the )?(?:full |entire )?(?:quantity|run)\b/i.test(q)))return 'price';
    return !q.includes('?')&&(/\b(?:hold|withdraw|revoke|parked|wait|stop|pause|pending)\b/i.test(q)||printAction.test(q))?'hold':'';
  }
  const firmOrder=/\b(?:(?:whole|full|entire|confirmed) (?:purchase order|PO)|(?:print|run|produce|release)\b.{0,70}\b(?:cartons?|boxes|units?)\b.{0,45}\b(?:purchase order|call-off|PO)\s*[-#]?\s*[\w-]*\d)\b/i.test(q);
  const full=firmOrder||commercial.test(q)||quantityRun.test(q)||/\b(?:run|lot|batch|order)\s+(?:of|for)\s+[\d,]+\s+(?:printed )?(?:cartons?|boxes|units?|pieces?)\b|\b(?:approved|authorized|authorised|cleared|released)\s+for\s+(?:(?:its|the|our|these)\s+)?[\d,]+\s+(?:cartons?|boxes|units?|pieces?)\b|\b(?:release|send|put)\b[^;?!]{1,85}\b(?:to|into|on) (?:the )?(?:production|press)\b/i.test(q);
  const explicitlyPrint=printAction.test(q)&&/\b(?:print(?:ing)?|to press|into print|run off|start production|mass production|bulk print|(?:approved|cleared|released|authori[sz]ed) for (?:bulk |full )?production)\b/i.test(q);
  if(priceWords.test(q)&&!explicitlyPrint)return 'price';
  if(sampleWords.test(q)&&!full)return '';
  if(/\b(?:slot|capacity|press time|booking|reservation|plate making|paper purchase)\b/i.test(q)&&!/\b(?:print|start|run off|produce)\s+(?:the |all |our |your |full |entire )*(?:order|\d|production)/i.test(q))return '';
  if(proofApproval.test(q)&&!/\b(?:for|to|start|begin|proceed with|ahead (?:and|with))\b.{0,30}\b(?:print|press|bulk|full order|production|run)\b/i.test(q))return '';
  if(!isRestricted(q)&&!/[?]|\b(?:if|unless|subject to|when approved)\b/i.test(q)&&
    (/\b(?:I am|I'm|we are|we're) happy for you to print (?:the |all )?[\d,]+\b/i.test(q)||
     /\b(?:please |kindly )?(?:run|print|produce) (?:the )?[\d,]+\b[^.!?;]{1,80}?\bfrom\s+[\w.-]+\.pdf\b/i.test(q)))return 'bulk';
  const sendToPrint=/\b(?:send|put|take|move|turn|release)\b.{0,125}\b(?:to|into|on|onto)\s+(?:the )?(?:print|press|production)\b/i.test(q);
  const commission=/\b(?:please|kindly)\s+(?:have|ask|instruct|tell)\s+(?:the |your )?(?:printer|pressroom|factory|plant|print team)\s+(?:to )?(?:start|begin|run|print|produce)\b|\b(?:please|kindly)\s+(?:get|have)\b.{0,95}\b(?:boxes|cartons?|batch|lot|units?)\s+(?:printed|produced)\b|\b(?:start|begin) (?:making|producing|manufacturing)\b/i.test(q);
  const quantities=/\b[\d][\d,]*\s+(?:[\w-]+\s+){0,5}(?:cartons?|units?|pieces?|boxes|copies)\b/i.test(q);
  if((authorization.test(q)||directPrint.test(q)||/\b(?:go[- ]ahead|(?:authority|ok(?:ay)?) to (?:print|produce|start))\b/i.test(q)||sendToPrint||commission)&&(full||explicitlyPrint||sendToPrint||commission&&quantities))return 'bulk';
  if(priceWords.test(q))return 'price';
  return '';
}

export function printClauses(q){
  // A contrast or a separate semicolon often changes which SKU the instruction is for.
  return q.split(/\s*(?:;|,\s*(?=(?:but|whereas|while|however)\b))\s*|\s+(?:but|whereas|while|however)\s+/i)
    .map(s=>s.replace(/^(?:but|whereas|while|however)\s+/i,'').trim()).filter(Boolean);
}

const trimName=/^(?:the|our|your|both|for|use|please|current|latest|file|artwork|buyer|total|hello|dear|signed|final|print|pdf|approved|approval|subject|from|instead|revision|release|then|hi|no|on|use|and|with|regards|thanks|new|order|old)$/i;
export const nameKey=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const fileForm=/^[\p{L}\p{N}_[（(][^\\/:*?"<>|\x00-\x1f]{0,99}\.pdf$/iu;
export function pdfMentions(value){
  const text=String(value),files=[];let afterLast=0;
  for(const ext of text.matchAll(/\.pdf\b/gi)){
    const end=ext.index+4,from=Math.max(afterLast,end-105),prefix=text.slice(from,ext.index);
    const fenced=prefix.match(/(?:^|[\s(=])["“‘']([^"“”‘’'\n\r]{1,100})$/u);
    if(fenced&&/["”’']/.test(text[end]||'\n')&&fileForm.test(fenced[1]+'.pdf')){
      const start=ext.index-fenced[1].length;files.push({name:text.slice(start,end),start,end});afterLast=end;continue;
    }
    const last=prefix.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}_.-]*$/u);
    // Office filenames may contain spaces and balanced parentheses. A quote, bracket,
    // assignment or naming verb supplies their left boundary in prose.
    let candidate=prefix.split(/[|\r\n"“”=;,<>:/\\]|\s[—–]\s/).at(-1);
    const open=candidate.lastIndexOf('('),close=candidate.lastIndexOf(')');
    if(open>close)candidate=candidate.slice(open+1);
    const binds=[...candidate.matchAll(/\b(?:takes?|uses?|using|named|renamed(?: to)?|load|pull|from|with|against|instead of|in place of|replaces?|supersedes?|restore|attached|are|it['’]s|is(?: now| in| on)?|filename(?: is)?|switch to|under|supplied in|filed as|hold off on)\s+/gi)];
    const binding=binds.at(-1);
    if(binding)candidate=candidate.slice(binding.index+binding[0].length);
    else if(open<=close&&candidate===prefix&&!/^[\s"“(]*[\p{Lu}\d]{1,8}[ -]+[\p{L}\p{N}_-]+\s+[\d()-]+$/u.test(candidate))candidate='';
    candidate=candidate.trimStart();
    const prose=/^(?:the|a|an|not|only|no|our|your|its|hold|fit sample|so|but|then|also|now|or|see)\s|\b(?:please|shall|should|would|the (?:new|current)|and|for use|with the)\b/i;
    const plainToken=last?.[0]||'';
    const clauseBeforeToken=plainToken&&candidate!==plainToken&&/[ _-]/.test(plainToken)&&
      /\b(?:on|in|is|are|art|artwork|drawing|printing|print|production|from|using|signed|proof|approved|authori[sz]ed|against|file|file is)\s+$/i.test(candidate.slice(0,-plainToken.length));
    if(!fileForm.test(candidate+'.pdf')||prose.test(candidate)||clauseBeforeToken)candidate=plainToken;
    if(candidate){
      const start=ext.index-candidate.length;
      files.push({name:text.slice(start,end),start,end});
    }
    afterLast=end;
  }
  return files;
}
export function fileQuoted(text,name){
  if(typeof name!=='string'||!fileForm.test(name))return false;
  if(pdfMentions(text).some(f=>f.name===name))return true;
  // The model can identify a delimited filename with an unfamiliar naming convention.
  const pos=text.indexOf(name),after=pos+name.length;
  return pos>=0&&(!pos||!/[\\/\p{L}\p{N}_-]/u.test(text[pos-1]))&&
    (after===text.length||!/[\p{L}\p{N}_-]/u.test(text[after]))&&
    !pdfMentions(text).some(f=>f.start<pos&&after<=f.end&&f.name.endsWith(name));
}
export function filenameNames(files,prose){
  const words=[...prose.matchAll(/\b[A-Z][\p{L}\p{N}'’-]*\b/gu)],found=new Set();
  const stems=new Set();
  for(const file of new Set(files)){
    const stem=nameKey(file.slice(0,-4));
    for(let n=1;n<=Math.min(stem.length,36);n++)stems.add(stem.slice(0,n));
  }
  for(let i=0;i<words.length;i++){
    if(trimName.test(words[i][0]))continue;
    let longest='';
    for(let j=i;j<Math.min(words.length,i+5);j++){
      if(j>i&&(!/^[ \t-]+$/.test(prose.slice(words[j-1].index+words[j-1][0].length,words[j].index))||trimName.test(words[j][0])))break;
      const label=prose.slice(words[i].index,words[j].index+words[j][0].length),key=nameKey(label);
      if(key.length>36||!stems.has(key))break;
      if(key.length>2)longest=label;
    }
    if(longest)found.add(longest);
  }
  return [...found];
}

export function declaredAliases(name,prose){
  const escaped=name.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
  const pattern=new RegExp('\\b'+escaped+String.raw`\s*\(\s*(?:SKU\s+|code\s+|short(?:ened)?\s+(?:name\s+)?|aka\s+)?["“]?([A-Za-z][A-Za-z0-9-]{1,16})["”]?\s*\)`,'gi');
  const descriptive=new RegExp('\\b'+escaped+'\\s+(?:is|means|will be called|also called|listed as)\\s+(?:(?:the|our)\\s+)?["“]?([a-z][\\w-]*(?:\\s+[a-z][\\w-]*){0,2}\\s+(?:set|style|design|version|kit|pack|range|edition|line))\\b','gi');
  const nicknames=[...prose.matchAll(descriptive)].map(m=>m[1]).filter(n=>!/\b(?:the|and|our|only|first|second|other|previous|current|old|latest|on)\b/i.test(n));
  return [...new Set([...prose.matchAll(pattern)].map(m=>m[1]).concat(nicknames).filter(n=>!trimName.test(n)))];
}

export function recurringNames(prose){
  const titles=prose.match(/\b[A-Z][\p{L}\d'’-]*(?:[ \t]+[A-Z][\p{L}\d'’-]*){1,5}\b/gu)||[],counts=new Map();
  for(const title of titles){
    const name=title.replace(/^(?:(?:The|For|Of|As|On|Use|Hi|Dear|From|Please|Our|Your|Thanks|Both|About|Regarding|Only|With|To)\s+)+/,'');
    if(!name.includes(' ')||name.length>36||/^(?:Best|Kind|Many|Good|Morning|Afternoon|Evening|Thank|Hello)\s/.test(name))continue;
    counts.set(name,(counts.get(name)||0)+1);
  }
  return [...counts].filter(([,count])=>count>1).map(([name])=>name);
}

// Explicit SKU / description pairs form one identity even when later emails switch to the description.
function ticketRow(quote){
  const code=quote.match(/^\s*([A-Z][A-Z\d]{0,12}-(?:[A-Z\d]{1,10})|[A-Z]{2,8}\d{1,8})\b/);
  if(!code)return null;
  const files=pdfMentions(quote);if(files.length!==1)return null;
  const label=quote.slice(code[0].length,files[0].start).replace(/^[\s,:|/—–-]+|[\s,:|/—–-]+$/g,'');
  if(!label||label.length>36||!/^[\p{L}\d'-]+(?:[ \t]+[\p{L}\d'-]+){0,4}$/u.test(label)||
     /\b(?:is|are|for|the|use[sd]?|takes?|approv\w*|print|pl[e]ase|file|artwork|replaces?|using|goes)\b/i.test(label))return null;
  return {code:code[1],label,file:files[0].name};
}
export function declaredIdentities(spans,modelHints=[]){
  const identities=new Map(),codePattern=/\b[A-Z][A-Z0-9]{0,10}-[A-Z0-9]{1,10}(?:-[A-Z0-9]{1,10})?\b/g;
  const clean=s=>(s||'').trim().replace(/^(?:(?:For|The|On|Our|Of|As|About|Dear|With|Please|Use|Both)\s+)+/,'')
    .replace(/\s+(?:cartons?|boxes|box|style|line|SKU|artwork)$/i,'').trim();
  for(const {quote} of spans){
    const ticket=ticketRow(quote);
    if(ticket){const entry=identities.get(ticket.code)||{code:ticket.code,labels:new Set(),leads:true};entry.leads=true;entry.labels.add(ticket.label);identities.set(ticket.code,entry);}
    // Purchasers also put the product title before "(item code, filename)" in catalogue prose.
    for(const m of quote.matchAll(/\b([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})(?:[ \t]+(?:insert cards?|bands?|sleeves?|wallets?|cartons?|boxes|neckers?))?[ \t]*\(([A-Z]{1,9}-[A-Z0-9]{1,9})(?=[,)])/g)){
      const [,title,code]=m;if(/^(?:The|Our|From|Order|For|File|SKU|Quote|Revision)$/.test(title))continue;
      const entry=identities.get(code)||{code,labels:new Set(),leads:false};
      entry.labels.add(title);identities.set(code,entry);
    }
    for(const m of quote.matchAll(codePattern)){
      const code=m[0];if(/^(?:PO|REV)-/.test(code))continue;
      const left=quote.slice(0,m.index),right=quote.slice(m.index+code.length);
      const nameBefore=left.match(/([A-Z][\p{L}\d'-]*(?:[ \t]+[A-Z][\p{L}\d'-]*){0,4})(?:\s+(?:carton|box|style|line))?\s*(?:\(\s*|\s+is\s+|,\s*|\s+(?:box|carton|style|SKU)\s+)$/u);
      const after=right.match(/^\s*\(\s*([\p{L}\d][\p{L}\d '’-]{0,35})\s*\)/u)||right.match(/^\s*\/\s*([\p{L}\d][\p{L}\d '’-]{0,32})\s*\//u)||
        right.match(/^\s*\|\s*([\p{L}\d][\p{L}\d '’-]{0,32}?)\s*\|/u)||
        right.match(/^\s+([A-Z][\p{L}\d '’-]{0,32}?)\s*:\s*(?=\S+\.pdf)/u)||
        right.match(/^\s+is\s+([A-Z][\p{L}\d'-]*(?:\s+[A-Z][\p{L}\d'-]*){0,3})(?=\s*[,;.])/u);
      const pairedFile=pdfMentions(left).at(-1);
      const fileLabel=pairedFile&&/^\s*\($/.test(left.slice(pairedFile.end))&&
        left.slice(0,pairedFile.start).match(/\b(?:the|our)\s+([\p{L}\d-]+(?:\s+[\p{L}\d-]+){0,2})\s+(?:carton|box|style)\s+(?:as|using|with)\s*$/iu);
      const label=clean(after?.[1]||fileLabel?.[1]||nameBefore?.[1]);
      if(!label||label===code||/^(?:File|SKU|PO|Order|PDF|From|For|The|is|on|off|at|artwork)$/i.test(label))continue;
      const id=identities.get(code)||{code,labels:new Set(),leads:false};
      id.labels.add(label);id.leads||=Boolean(after||fileLabel)||/\bSKU\s*$/i.test(left);identities.set(code,id);
    }
  }
  // Resolve literal code/name declarations in buyer prose. A shared word is not made an alias for either item.
  const found=new Map();
  const add=(code,description)=>{
    if(!description)return;
    const clean=description.trim().replace(/^(?:the|our|your|this)\s+/i,'').replace(/^(?:[\d,]+\s+)(?=[A-Z])/,'').trim();
    if(!clean||clean.length>40||clean.split(/\s+/).length>6||/\b(?:and|please|from|with|can|will|print|uses|file|goes|sorry|instead|approved|attached|the|from)\b/i.test(clean))return;
    const shorter=clean.replace(/\s+(?:retail |gift |soap )?(?:boxes|box|cartons?|sleeves?|bands?|collars?|trays?|wallets?|neckers?|cards?|kits?)$/i,'').trim();
    const variants=[clean,shorter];
    if(/\b(?:soap|gift)\s+(?:box|carton|tray)/i.test(clean))variants.push(clean.split(/\s/)[0]);
    for(const v of variants){
      if(!v||v.length<3||/^(?:full|all|first|one|order|each|both|paper|white|gift|pdf|carton|file|artwork)$/i.test(v))continue;
      if(!found.has(v.toLowerCase()))found.set(v.toLowerCase(),{name:v,codes:new Set()});
      found.get(v.toLowerCase()).codes.add(code);
    }
  };
  for(const {quote} of spans){
    for(const m of quote.matchAll(codePattern)){
      const code=m[0];if(/^(?:PO|REV)-/.test(code))continue;
      const before=quote.slice(0,m.index),after=quote.slice(m.index+code.length);
      const named=before.match(/\b(?:the|our|for the|and the)\s+([a-z\d][\w -]{1,43}?)\s*(?:\(\s*|\s+is\s+)$/i);
      if(named)add(code,named[1]);
      const desc=after.match(/^\s+is\s+(?:the |our )?([a-z\d][\w -]{2,36}?)(?:,\s*(?:the |called )?([A-Z][A-Za-z -]{2,33}))?(?=[.;]|$)/);
      if(desc){add(code,desc[1]);add(code,desc[2]);}
    }
  }
  for(const {name,codes} of found.values())if(codes.size===1){
    const code=[...codes][0];
    if(identities.has(code))continue;
    const aliases=[...found.values()].filter(v=>v.codes.size===1&&v.codes.has(code));
    if(!modelHints.some(r=>typeof r?.sku==='string'&&(nameKey(r.sku).includes(nameKey(code))||aliases.some(a=>nameKey(r.sku)===nameKey(a.name)))))continue;
    const id={code,labels:new Set(),leads:true};
    for(const v of aliases)id.labels.add(v.name);
    identities.set(code,id);
  }
  const all=[...identities.values()];
  return all.map(id=>{
    const labels=[...id.labels],family=all.some(o=>o!==id&&o.code.split('-')[0]===id.code.split('-')[0]);
    const primary=id.leads||family?id.code:labels[0];
    const shorter=labels.flatMap(label=>{
      const head=label.match(/^([A-Z][\p{L}\d'-]*(?:\s+[A-Z][\p{L}\d'-]*)*)\s+[a-z][\p{L}-]*$/u)?.[1];
      if(!head)return [];
      const escaped=head.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
      return spans.some(s=>new RegExp('\\b'+escaped+'\\s+(?:cartons?|boxes|sleeves?|order|run|file)\\b','i').test(s.quote))?[head]:[];
    });
    return {primary,aliases:[...new Set([id.code,...labels,...shorter])].filter(n=>n!==primary)};
  });
}
export function explicitSupplier(mail){
  const body=mail?.text||'',boundary=forwardedSections(body)[0];
  const authored=body.slice(0,boundary??body.length).split(/^\s*(?:>|on .+wrote:)/im)[0];
  const header=(authored.trimStart().match(/^(?:(?:to|cc|bcc|sent|date|subject):[^\r\n]*\r?\n)*[ \t]*From:[ \t]*([^\r\n]+)/i)?.[1]||'').trim();
  if(!header||/\b(?:buyer|purchaser|purchasing desk)\b/i.test(header))return false;
  const display=header.replace(/\s*<[^<>\r\n]*>\s*$/,'').replace(/^\s*["']|["']\s*$/g,'').trim();
  const selfDescription=authored.replace(/^[ \t]*(?:from|to|subject|cc|bcc|sent|date):[^\r\n]*/gim,'').replace(/["“][^"\r\n”]*["”]/g,'');
  if(/\bsales (?:representative|manager|team|executive)\b/i.test(display)&&
     /\b(?:we (?:have (?:spare|extra) capacity|could (?:also )?(?:print|supply|produce))|our (?:press|factory|production line))\b/i.test(selfDescription))return true;
  if(capacityOffer(selfDescription))return true;
  if(sampleOffer(selfDescription)&&
     /\b(?:would (?:that|this) (?:work|suit)|shall (?:we|I)|would you like|if you(?:['’]d| would) like)\b/i.test(selfDescription))return true;
  if(/\b(?:booked|scheduled) (?:both|them|for)\b/i.test(selfDescription)&&selfDescription.split(/(?<=[.!?])\s+|\r?\n/).some(pressStatusOnly))return true;
  if(/\bI (?:run|manage|work (?:in|on)) (?:the )?(?:prepress|pressroom|print production) (?:at|for|in) (?:the |our |this )?(?:printing works|print shop|printworks|factory)\b/i.test(selfDescription))return true;
  if(/,\s*[^,\n]*\b(?:Carton|Packaging) Works\s*$/i.test(display)&&/\b(?:we can split|our (?:press|plant|pressroom|production team)|we would keep .{0,70}off press)\b/i.test(selfDescription))return true;
  if(/,\s*[^,\n]{2,70}\b(?:factory|print shop|print works|pressroom)\s*$/i.test(display))return true;
  return /(?:^|[,([])\s*(?:the |our )?(?:factory|print(?:ing)? (?:shop|desk)|production(?: team)?|estimator|supplier|printer|press operator|pressroom)\s*(?:[)>]|$)/i.test(display)||
    /,\s*[A-Z][\w. &-]{1,65}\b(?:Print(?: Shop| Desk)?|Printing Works|Printshop|Printworks|Pressroom)\s*$/i.test(display);
}
export function balanceOnly(q){
  return /\b(?:hold|keep|leave|do not (?:print|run)) (?:the )?(?:[\w-]+ ){0,2}(?:remaining|other|rest|balance|remainder)\b|\b(?:the )?(?:remaining|other|rest|balance|remainder)\b[^.!?]{0,65}\b(?:hold|wait|pending)|\b(?:separate|further|another) (?:written )?(?:release|approval)\b[^.!?]{0,75}\b(?:online|retail|stock|replenishment|channel|balance|batch|run)\b/i.test(q);
}

function nameFragment(s,side){
  const boundaries=/\b(?:please|our|we|the|these|and|or|but|for|of|on|have|has|use|is|are|was|were|should|have|against|from|using|when|as|new|current|latest|old|instead|only|now)\b|[,;:=()“”"]|[.!?](?:\s|$)/i;
  const pieces=s.split(boundaries).map(x=>x.trim()).filter(Boolean);
  const tail=side==='left'?pieces.at(-1)?.match(/\b[A-Z][\p{L}\d'-]*(?:[ \t]+[\p{L}\d'-]+){0,3}$/u)?.[0]:pieces[0];
  const value=tail?.replace(/^(?:Its|His|Her|Their|Our|My)\s+(?:[a-z]+\s+)*(?=[A-Z])/,'').replace(/\s+(?:looks?|seems?|needs?)\s+[a-z -]+$/,'').replace(/\s+(?:(?:full|bulk|commercial|mass|production|press|print)\s+)+(?:run|order|quantity|lot|batch|printing|production)$/i,'').replace(/\s+(?:box|carton|artwork|drawing|(?:front|back|side|rear|top|bottom) panels?|style|line|still)$/,'');
  if(!value||value.length>36||!/^[A-Z][\p{L}\d'-]*(?:[ \t]+[\p{L}\d'-]+){0,3}$/u.test(value)||trimName.test(value))return '';
  if(/\b(?:PDF|artwork|attachment|art|desk|master|cartons?|files?|retail|boxes|bulk|press|print|run|production|layout|version|revision|order|call-off|delivery|shipment|purchase|approv\w*|follow\w*|attached|printer|team|store|previously|will|with|remains|unchanged|takes|uses)\b/i.test(value))return '';
  return value;
}
// A common filename can be bound to two lines only where the buyer actually names both folders.
function sharedFolderAssignments(q,files){
  if(files.length!==1||!/\bboth (?:files|PDFs|artworks) (?:are |were )?(?:named|called)\b/i.test(q))return [];
  const rest=q.slice(q.indexOf(files[0])+files[0].length);
  const match=rest.match(/^[,;: ]+(?:one|the first) in (?:the )?["“]?([A-Z][\w-]*(?: [A-Z][\w-]*){0,3})["”]?(?: folder| directory)?[,]? and (?:one|the other|the second) in (?:the )?["“]?([A-Z][\w-]*(?: [A-Z][\w-]*){0,3})["”]?(?: folder| directory)?[.!]?$/);
  if(!match||nameKey(match[1])===nameKey(match[2]))return [];
  return match.slice(1).map(folder=>({sku:folder,file:files[0],folder}));
}
export function fileAssignments(q,files){
  const assigned=[];
  const shared=sharedFolderAssignments(q,files);if(shared.length)return shared;
  const ticket=files.length===1?ticketRow(q):null;
  if(ticket)return [{sku:ticket.code,file:ticket.file}];
  let prev=0;
  for(let i=0;i<files.length;i++){
    const file=files[i],start=q.indexOf(file,prev);if(start<0)continue;
    const after=start+file.length,end=i+1<files.length?q.indexOf(files[i+1],after):q.length;
    const left=q.slice(prev,start).trimEnd(),right=q.slice(after,end).trimStart();
    const binder=left.match(/(?:\s+(?:(?:please|kindly) )?(?:takes?|uses?|in|on|against|is(?: now)?|using|pull|load|use|artwork(?: (?:is|to))?|(?:artwork|carton|production|press) (?:file|art|master)(?: is)?))\s*[\s:=("“]*$|\s*[=(—–:/]\s*$/i);
    const post=right.match(/^(?:["”)]\s*)?(?:for|against)\s+(.*)/i);
    const codeAfterFile=right.match(/^[([]\s*((?:[A-Z][A-Z0-9]{0,10}-[A-Z0-9]{1,12}))\s*[)\]]/);
    const ticket=left.match(/^\s*([A-Z][A-Z\d]{0,10}-[A-Z\d]{1,12})(?:\s*\|[^|\n]{1,40}\||\s+[\p{L}][\p{L}\d -]{0,35}:)\s*$/u);
    const intro=left.match(/\b[Ff]or\s+([A-Z][\p{L}\d'-]*(?:\s+[A-Z][\p{L}\d'-]*){0,3})(?:\s*,\s*|\s+(?=(?:the|our|we|please|use)\b))[^,;.]{0,90}[,:]?\s*$/u);
    const printed=left.match(/\b[\d,]+\s+([A-Z][\p{L}\d'-]*(?:\s+[A-Z][\p{L}\d'-]*){0,3})(?:\s+(?:cartons?|boxes|units?|sleeves?))?\s+(?:from|using|against|with)\s*$/u);
    const coded=left.match(/(?:^|[|;]\s*)\s*((?=[A-Z\d_-]*\d)[A-Z][A-Z\d_-]{1,24})\s*(?:\([^()\n]{1,45}\)\s*(?:uses?|takes?|[:=])?|\/\s*[^/\n]{1,40}\s*\/|[|:=])\s*$/);
    const byColumn=left.match(/^\s*([\p{L}\d][\p{L}\d -]{0,35}?)\s*\|\s*$/u);
    const sku=codeAfterFile?.[1]||ticket?.[1]||coded?.[1]||byColumn&&nameFragment(byColumn[1],'left')||post&&nameFragment(post[1],'right')||intro&&intro[1]||printed&&printed[1]||binder&&nameFragment(left.slice(0,binder.index),'left');
    if(sku)assigned.push({sku:sku.replace(/^(?:SKU|Style|Design|Line)\s+(?=[A-Z])/,''),file});
    prev=after;
  }
  return assigned;
}

export function renamedArtwork(q,files){
  if(files.length!==2||files[0]===files[1])return null;
  const middle=q.slice(q.indexOf(files[0])+files[0].length,q.lastIndexOf(files[1]));
  if(!/\b(?:renamed(?: to| as)?|now (?:named|called)|new (?:file)?name (?:is|will be))\b/i.test(middle))return null;
  return {from:files[0],to:files[1]};
}
export function acceptedRun(q){
  const action=q.match(/^(?:let['’]s (?:take|go with)|(?:we|I)(?:['’]ll| will) take) (?:the |those )?(\d[\d,]*)\s+([A-Z][\w'-]*(?: [A-Z][\w'-]*){0,4})(?:\s+(?:cartons|boxes|units))? on (?:your|the) (?:[a-z]+(?:['’]s)? )?(?:(?:press|print|production) )?run(?:,? (?:please|thanks|thank you))?[.!]?$/i);
  return action?{quantity:action[1],sku:action[2]}:null;
}

export function releaseLimit(mails,row){
  if(!row.permit||!row.decision)return null;
  const ref=row.decision,mail=mails[ref.index],start=ref.start;
  const tail=mail.text.slice(ref.end,ref.end+200).split(/\n|(?<=[.!?])\s/)[0];
  const q=ref.quote;
  const restHeld=/^\s*[;,]?\s*(?:(?:but|and)\s+)?(?:(?:hold|keep|leave|do not (?:print|run)|await)\s+(?:the )?(?:other|rest|remaining|balance|remainder)|(?:the )?(?:other|rest|remaining|balance|remainder)\b.{0,60}\b(?:hold|wait|pending|separate release))\b/i;
  const futureRelease=/^\s*(?:(?:we|I|please)\b[^.!?]{0,33})?\b(?:separate|further|another) (?:written )?(?:release|approval)\b.{0,55}\b(?:online|retail|stock|order|replenishment|channel|balance|batch|run)\b/i.test(tail);
  const explicitlyReserved=/^\s*reserve (?:the )?(?:board|material|stock) for the (?:remaining|balance|remainder)\b[^.!?]{0,80}\buntil\b/i.test(tail);
  const deferredOrder=/^\s*(?:we|I)(?:['’]ll| will)\s+(?:call off|release|order)\s+the (?:other|remaining)\s+[\d,]+\s+(?:later|separately|after\b)/i.test(tail);
  const attached=restHeld.test(tail)||balanceOnly(tail)||futureRelease||explicitlyReserved||deferredOrder?tail:'';
  const rest=(q+attached).match(/\b(?:other|remaining|balance(?: of)?)\s+([\d][\d,]*)\b/i);
  const bounded=/\b(?:first|initial|trial|pilot|opening) (?:lot|batch|run|collection|delivery|instal+ment|release|shipment|tranche)|\b(?:first|only|just) (?:the )?(?:first )?[\d,]+|\b[\d,]+ (?:of (?:the )?[\d,]+|(?:cartons?|boxes|units?) only)\b|\b(?:balance|remainder|the rest)\b/i.test(q);
  if(!bounded&&!rest&&!attached)return null;
  const quantity=part=>part.match(/\b([\d][\d,]*)\s+(?:out of|of)\s+(?:(?:the|our|these|total of)\s+)?[\d][\d,]*\b/i)?.[1]||
    part.match(/\b(?:first|only|initial(?:ly)?)\s+([\d][\d,]*)\b/i)?.[1]||
    part.match(/\b([\d][\d,]*)\s+(?:(?!of\b|and\b)[\w-]+\s+){0,5}(?:cartons?|boxes|units?|pieces?|sets?|sleeves?|copies)\b/i)?.[1]||
    part.match(/\b(?:delivery|batch|release|collection|shipment)\s+of\s+([\d][\d,]*)\b|\b([\d][\d,]*)\s+(?:only|for the)\b/i)?.slice(1).find(Boolean)||'';
  const quantities=q.split(/\s+(?:and|whereas|but)\s+/i).filter(part=>!balanceOnly(part)&&quantity(part));
  let count=acceptedRun(q.split(/(?<=[.!?])\s+/)[0])?.quantity||q.match(/^(?:yes[, ]+)?(?:please|kindly)\s+(?:do|make|run|print|release)\s+(?:the |those )?([\d][\d,]*)\b/i)?.[1]||quantity(q);
  if(quantities.length>1){
    const names=[row.sku,...(row.aliases||[])].map(n=>n.toLowerCase());
    const own=quantities.filter(part=>names.some(n=>part.toLowerCase().includes(n)||
      part.toLowerCase().includes('for the '+n.split(' ').at(-1))));
    const numbers=new Set((own.length?own:quantities).map(quantity));
    count=numbers.size===1?[...numbers][0]:'';
  }
  return {quantity:count,remaining:rest?.[1]||'',specifiedChannel:/\b(?:online|shop|store|retail)\b/i.test(q)&&futureRelease&&!/\bfirst\b/i.test(q),quote:mail.text.slice(start,ref.end+attached.length)};
}
