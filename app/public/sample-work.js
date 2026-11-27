// One buyer instruction may govern a sample without releasing the production run.
const numbers=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const countWord='(?:a single|a pair of|a dozen|both|an?|'+numbers.slice(1).join('|')+'|[1-9]\\d{0,3})';
const object='(?:samples?|mock[- ]?ups?|dumm(?:y|ies)|prototypes?|(?:made[- ]up|folded|pre[- ]production|trial|sample) (?:cartons?|boxes)|(?:physical|printed|hard[- ]copy|press|paper|board) proofs?)';
const sampleNoun=new RegExp('\\b'+object+'\\b','i');
const counted=new RegExp('\\b('+countWord+')\\s+(?:(?!(?:of|each|per|or|and|to|from|for|with|instead|approved|then)\\b)[\\w’-]+\\s+){0,4}'+object+'\\b','gi');
const make='(?:make(?: up)?|put together|prepare|build|assemble|cut|produce|fold|print)';
const send='(?:send|courier|ship|dispatch|deliver|post|e-?mail|mail|overnight)';
const verb='(?:'+make+'|'+send+')';
const directive=new RegExp('(?:^(?:[\\w /-]{1,40}:\\s*)?(?:still\\s+)?|\\b(?:please|kindly|can you|could you|would you|you (?:may|can)|go ahead and|we (?:need|want|would like) you to)\\s+|,\\s*)'+'(?:(?:please|kindly|just|only|still|also)\\s+)*('+verb+')\\b','i');
const shipping=new RegExp('\\b'+send+'\\b','i');
const tangible=/\b(?:folded|made[- ]up|physical|printed|unprinted|structural|hard[- ]copy|white|blank|actual (?:board|stock)|mock[- ]?ups?|dumm(?:y|ies)|prototypes?)\b/i;
const digital=/\b(?:flat |soft |digital |electronic |PDF |e-?mailed )+(?:PDF )?(?:proofs?|samples?)\b|\be-?mail\b[^.!?;]{0,45}\bproofs?\b/i;
const conditional=/\b(?:if|unless|once|subject to|dependent on|conditional on|provided that|only after)\b|\b(?:after|when|pending|until)\b[^.!?;]{0,55}\b(?:approv\w*|confirm\w*|sign[ -]?off|release|permission|go-ahead)\b/i;
const proposal=/\b(?:suggest(?:ed|ion)?|consider(?:ing)?|might|whether|estimate|quotation|quote|last (?:order|season|time)|used to|no decision|would you like|shall (?:we|I)|(?:we|I) (?:could|can|might|usually|normally|already|have|will) (?:also )?(?:make|prepare|produce|courier|send|ship|dispatch|provide))\b/i;
const negative=/\b(?:do not|don['’]t|must not|mustn['’]t|cannot|can['’]t|no longer|never|not yet|not to)\b/i;
const noAll=/\b(?:cancel|stop|hold|suspend|pause)\s+(?:(?:the|this|our|any|all|entire|whole|both)\s+)*(?:work|order|PO)\b|\b(?:no|stop|pause|hold) (?:further |more )?work\b|\b(?:hold|cancel|stop|suspend|pause)\b[^.!?;]{0,95}\bincluding (?:the |any |all |those )?(?:samples?|proofs?|mock[- ]?ups?)\b/i;
const stopSamples=/\b(?:cancel|stop|hold|suspend|pause|withdraw|skip)\s+(?:(?!(?:bulk|print run|production|press|until|while|unless|pending|for)\b)[\w'-]+\s+){0,4}(?:samples?|mock[- ]?ups?|dumm(?:y|ies)|physical proofs?)\b|\bno (?:more |further |physical |printed |folded |new )*(?:samples?|mock[- ]?ups?|dumm(?:y|ies))\b|\b(?:samples?|mock[- ]?ups?)\s+(?:are |remain |stay )?(?:cancelled|canceled|on hold)\b/i;
const stopSend=/\b(?:do not|don['’]t|no need to|must not|never|hold off (?:on )?)\s*(?:yet )?(?:send|courier|ship|dispatch|mail|post|deliver)\b|\b(?:hold|pause|stop|cancel|await|wait for)\s+(?:sample )?(?:dispatch|shipping|shipment|delivery|collection|pickup)\b|\b(?:do not|don['’]t) (?:release|hand) (?:them|these|the samples) (?:to|over)\b/i;
const partCount=new RegExp('\\b('+countWord+') of (?:those|these|them|the (?:'+countWord+' )?(?:(?:existing|folded|finished) )?'+object+')\\b','i');
const revisedCount=new RegExp('\\b(?:change|revise|adjust|correct|reduce|increase|cut|amend)\\b[^.!?;]{0,55}\\bsample (?:count|quantit(?:y|ies))\\b[^.!?;]{0,35}\\bto ('+countWord+')\\b','i');

const keptObjects='(?:(?:all |the |both |those |these )*(?:it|them|these|those|both|'+countWord+'|'+object+')(?: (?:of (?:them|these|those)|'+object+'))?)';
const retain=new RegExp('\\b(?:keep|hold|leave|retain|store) '+keptObjects+' (?:at|in|on|for|until|with)\\b','i');
const storage=/\b(?:in|at|on|with) (?:the |your |our )?(sample room|sample library|factory|plant|warehouse|studio|workshop|your premises|site)\b|\bin[- ]house\b/i;
const parcel=/\b(?:ship|send|courier|mail|dispatch|deliver)(?:ed)?\b[^!?;]{0,180}?\bto ((?:our|my|the buyer['’]s) (?:(?!to\b|and\b|by\b|office\b|studio\b|showroom\b|warehouse\b)[\w'-]+ ){0,4}(?:office|studio|showroom|warehouse)(?: address)?|us|me)\b/i;
const countedPronoun=new RegExp('^\\s*(?:(?:us|me)\\s+)?(?:just |only |all |those |these |the )*('+countWord+'|both|it|them)(?=\\s|[.,;!?]|$)','i');

function countValue(word){
  word=word.toLowerCase();
  if(word==='a pair of'||word==='both')return 2;
  if(word==='a dozen')return 12;
  return numbers.indexOf(word)>0?numbers.indexOf(word):Number(word)||1;
}

export function sampleAmount(text){
  if(/\b(?:per|each|either|between|instead of|rather than)\b|\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:[-–]|or|to)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(text))return null;
  const part=partCount.exec(text);
  if(part)return countValue(part[1]);
  const hits=[...text.matchAll(counted)];
  if(hits.length!==1)return null;
  return countValue(hits[0][1]);
}

const informational=/\b(?:photos?|pictures?|images?|photographs?|artworks?|files?|tracking|invoices?|addresses?|measurements?|specifications?|costs?|details|confirmation|schedule|quote|price)\b/i;
function ancillaryObject(fragment){
  return informational.test(fragment.split(/\b(?:to|by|via)\b/i)[0]);
}
function sampleObject(fragment){
  const match=sampleNoun.exec(fragment);
  if(!match)return (/^(?:\s+(?:us|me|the buyer))?\s+(?:it|them|these|those|both)\b/i.test(fragment)||partCount.test(fragment))&&!ancillaryObject(fragment)?'pronoun':'';
  if(informational.test(fragment.slice(0,match.index))||/^\s*(?:['’]s?\s*)?(?:artwork|file|photo|picture|proof image|measurements?|details|price|quote|cost|schedule)\b/i.test(fragment.slice(match.index+match[0].length)))return '';
  return 'sample';
}

export function sampleChange(text){
  if(!text)return null;
  const hasSample=sampleNoun.test(text);
  const hasDigital=digital.test(text);
  if((hasSample||hasDigital)&&proposal.test(text))return {kind:'reference'};
  if(hasSample&&/\b(?:please wait for|await|pending)\b[^.!?;]{0,50}\b(?:decision|approval|sign[- ]off|go-ahead)\b/i.test(text))return {kind:'defer'};
  if(hasSample&&(/\b(?:we|I)(?: have|['’]ve)? (?:already )?(?:received|taken delivery of)\b/i.test(text)||
     /\bsamples? (?:have |had )?(?:already )?(?:arrived|been delivered)\b/i.test(text))&&!/\b(?:if|once|when|after|unless)\b/i.test(text))return {kind:'completed'};
  if(noAll.test(text))return {kind:'stop'};
  if(retain.test(text)||stopSend.test(text)&&/\b(?:it|them|these|those|samples?|shipment|dispatch|pickup|collection)\b/i.test(text)&&!/\b(?:photos?|pictures?|tracking|artwork|files?)\s+(?:of|for)\b/i.test(text)){
    return {kind:'stopSend',retain:retain.test(text),retainLocation:storage.exec(text)?.[1]?.toLowerCase()||''};
  }
  if(stopSamples.test(text)||hasSample&&(/\b(?:do not|don['’]t|won['’]t|will not) (?:need|want|require)\b|\bno need (?:for|to make)\b/i.test(text)||negative.test(text)&&new RegExp('\\b'+make+'\\b','i').test(text)))return {kind:'stopPhysical'};
  const revision=revisedCount.exec(text);
  if(revision&&!conditional.test(text)&&!negative.test(text))return {kind:'reviseCount',quantity:countValue(revision[1])};
  const order=directive.exec(text);
  const requested=/\b(?:(?:we|I)(?: would like|['’]d like| need| want)|please arrange for)\b/i.test(text);
  if((hasSample||hasDigital)&&conditional.test(text)&&(order||requested||/\b(?:make|send|ship|courier|prepare|produce)\b/i.test(text)))return {kind:'defer'};
  if(negative.test(text))return null;
  const board=/\b(actual|production|specified|final) (?:paperboard|board|stock)\b/i.exec(text);
  const details={quantity:sampleAmount(text),folded:/\b(?:folded|made[- ]up|assembled)\b/i.test(text),
    board:Boolean(board),boardType:board?.[1].toLowerCase()||'',courier:/\bcourier(?:ed)?\b/i.test(text),
    destination:parcel.exec(text)?.[1]||'',together:/\b(?:together|in (?:one|a single) (?:shipment|parcel))\b/i.test(text)};
  if(!order){
    const target=sampleNoun.exec(text);
    if(target&&details.quantity&&/\b(?:finished|existing|already (?:made|printed)|ready for (?:pickup|collection))\b/i.test(text)&&!conditional.test(text))return {kind:'inventory',...details};
    if(!target||!requested||informational.test(text.slice(0,target.index)))return null;
    const tail=text.slice(target.index+target[0].length);
    const make=/\b(?:prepared|made|produced|assembled)\b/i.test(tail);
    const send=/\b(?:shipped|couriered|delivered|dispatched|sent|by courier)\b/i.test(tail);
    return make||send?{kind:'physical',...details,make,send}:null;
  }
  const action=order[1].toLowerCase(),after=text.slice(order.index+order[0].length);
  if(hasDigital&&!tangible.test(text))return {kind:'digital',digitalSend:shipping.test(action)||/\b(?:and|then) (?:send|e-?mail)\b/i.test(after),email:/\be-?mail(?:ed)?\b/i.test(text)};
  const priorObject=countedPronoun.exec(after);
  if(!hasSample){
    if(shipping.test(action)&&priorObject&&!ancillaryObject(after)&&!conditional.test(text)){
      const w=priorObject[1].toLowerCase();
      return {kind:'dispatchReferenced',...details,quantity:w==='both'?2:/^(?:it|them)$/.test(w)?null:countValue(w)};
    }
    return null;
  }
  const join=new RegExp('\\b(?:and|then)\\s+(?:please\\s+)?('+verb+')\\b','i').exec(after);
  const tail=join?after.slice(join.index+join[0].length):'';
  const direct=join?after.slice(0,join.index):after;
  const namedSample=/^(?:for|regarding)\b[^,:;]{0,65}\b(?:sample|mock[- ]?up|dummy)\s*[:,]/i.test(text)&&priorObject;
  const first=sampleObject(direct)==='sample'||join&&!direct.trim()&&sampleObject(tail)==='sample'||Boolean(namedSample);
  const second=join&&(sampleObject(tail)==='sample'||first&&sampleObject(tail)==='pronoun');
  if(!first&&!second)return {kind:'reference'};
  const makes=Boolean(first&&!shipping.test(action)||second&&!shipping.test(join[1]));
  const sends=Boolean(first&&shipping.test(action)||second&&shipping.test(join[1]));
  const splitQuantities=first&&second&&makes&&sends&&Boolean(direct.trim());
  const firstCount=splitQuantities?sampleAmount(direct):null,secondCount=splitQuantities?sampleAmount(tail):null;
  const different=firstCount&&secondCount&&firstCount!==secondCount;
  const namedCount=namedSample&&!/^(?:it|them|both)$/i.test(priorObject[1])?countValue(priorObject[1]):null;
  const existing=sends&&!makes&&/\b(?:existing|already (?:made|printed)|finished samples?|on hand|from stock)\b/i.test(text);
  const postal=Boolean(first&&/^(?:mail|post)$/i.test(action)||second&&/^(?:mail|post)$/i.test(join[1])||sends&&/\bby (?:post|postal mail)\b/i.test(text));
  return {kind:'physical',...details,make:makes,send:sends,courier:sends&&details.courier,postal,existing,quantity:different?secondCount:details.quantity??firstCount??secondCount??namedCount,
    ...(different?{makeQuantity:shipping.test(action)?secondCount:firstCount,sendQuantity:shipping.test(action)?firstCount:secondCount}:{})};
}

export function sampleSummary(work,lang='zh'){
  if(work.kind==='digital'){
    const quote=work.evidence?.quote;
    if(lang==='en')return (work.digitalSend?(work.email?'We will email':'We will send'):'We will prepare')+' the digital proof only. No physical samples are authorized.'+(quote?' Your instruction: “'+quote+'”':'');
    return (work.digitalSend?(work.email?'仅用邮件发送':'仅发送'):'仅制作')+'电子校样，未授权实物样'+(quote?'。买家原句 · '+quote:'');
  }
  const n=work.quantity,folded=work.folded;
  const places={'our office':'买方办公室','my office':'买方办公室','our studio':'买方工作室','our showroom':'买方展厅','our warehouse':'买方仓库',us:'买方',me:'买方'};
  const room=work.retainLocation;
  const rooms={'sample room':'样品室','sample library':'样品库',factory:'工厂',plant:'工厂',warehouse:'仓库',studio:'工作室',workshop:'车间',site:'工厂现场'};
  const specified=work.boardType==='specified';
  if(lang==='en'){
    const noun=(folded?'folded ':'')+'physical sample'+(n===1?'':'s');
    const action=work.send?(work.make?'prepare and ':'')+(work.courier?'courier':'send'):'prepare';
    const main=work.makeQuantity&&work.sendQuantity?'We will prepare '+work.makeQuantity+' physical samples and send only '+work.sendQuantity+' of them':
      n?'We will '+action+' '+n+' '+noun:'Please confirm the number of '+noun+' to '+action;
    const toClient=work.destination?.replace(/^(?:our|my) /,'your ').replace(/^(?:us|me)$/,'you');
    return main+(work.board?(specified?' on the specified board':' on the actual board'):'')+(work.send&&work.postal?' by post':'')+(work.send&&work.together?' together':'')+
      (work.send&&toClient?' to '+toClient:'')+(n?'.':'?')+(work.existing?' We will use the existing samples without printing more.':'')+
      (work.deliveryHeld?(work.retain?(room?' The samples will stay in our '+room+'.':' The samples will stay at the factory.'):' Dispatch remains on hold.'):!work.send?' Could you confirm how to handle delivery of these samples?':'');
  }
  if(work.makeQuantity&&work.sendQuantity)return '准做 '+work.makeQuantity+' 件实物样，仅寄送其中 '+work.sendQuantity+' 件';
  return (n?'':'数量待确认后')+(work.send?(work.make?'制样并寄送':'寄送'):work.deliveryHeld?'仅准制样':'制作')+' '+(n?n+' 件':'')+(folded?'折叠实物样':'实物样')+
    (work.board?(specified?'，用指定纸板':'，用实际纸板'):'')+(work.courier?'，按要求快递':work.send&&work.postal?'，按要求邮寄':'')+
    (work.existing?'，使用现有样件，无需新制':'')+(work.send&&work.together?'，合并寄出':'')+
    (work.send&&work.destination?'，寄往'+(places[work.destination.toLowerCase()]||work.destination.replace(/^(?:our|my|the buyer['’]s) /i,'买方 ').replace(/\busual\s+/i,'惯用的 ').replace(/\boffice(?: address)?\b/i,'办公室地址').replace(/\bstudio\b/i,'工作室').replace(/\bshowroom\b/i,'展厅').replace(/\bwarehouse\b/i,'仓库')):'')+
    (work.deliveryHeld?(work.retain?(room?'，留在'+(rooms[room]||room)+'，暂不寄出':'，留厂暂不寄出'):'，暂不寄出'):!work.send?'，请核对原信中的寄送安排':'');
}

export function sampleRestriction(kind,lang='zh'){
  const labels={
    defer:['样品许可待确认，暂不制作或寄出','Sample approval is pending. We will wait before making or shipping physical samples.'],
    stop:['样品随本单暂停制作和寄送','Sample making and shipment are on hold.'],
    stopPhysical:['实物样已叫停，暂停制作和寄送','The physical samples have been stopped. We will not make or ship them.'],
    stopSend:['样品暂不寄出','Sample dispatch is on hold.'],
    completed:['买家已收样，无需重复寄出','You have received the samples. No repeat shipment is scheduled.']
  };
  return labels[kind]?.[lang==='en'?1:0]||'';
}
