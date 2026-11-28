import {reviewProducts,orderContext,currentDecisions,labelValue} from './field-review.js';

import {buyerLocation,buyerQuotes,confirmationDetails,deliverySplit,needsEnglish} from './draft-evidence.js';

// Draft text is separate from signed execution records.
export function handoverDraft(c){
 const products=reviewProducts(c),context=orderContext(c);
 if(!products.length&&!context.length)return null;
 const summaries=[],paragraphs=[],questions=new Set(),englishQuestions=new Set();
 const ownerAsk=text=>{
   const number=String(text).match(/(?<![a-z\d_-])(\d[\d,]*)(?=\s*(?:只|个|件|箱|盒|cartons?\b|units?\b|boxes\b))/iu)?.[1];
   return 'Which style is the requested '+(number?number+'-carton ':'')+'lot for?';
 };
 for(const row of context){
   if(row.contextKind==='offer')continue;
   if(row.contextKind==='sample'){questions.add('请核对 '+row.sku+' 的所属款式及寄送范围。');englishQuestions.add('Which ordered item does the separate sample record refer to?');continue;}
   const issue=row.candidates.find(e=>e.field==='ownerQuestion')||row.candidates.find(e=>e.field==='question');
   if(issue){questions.add(String(issue.value));const source=issue.located.find(s=>!s.supplier&&s.quote===issue.evidence[0]?.quote);
     englishQuestions.add(source&&issue.questionEn?issue.questionEn:ownerAsk(issue.value));}
 }
 for(const row of products){
   const signs=currentDecisions(c,row);
   function value(f){
     const sign=signs.get(f);if(sign)return sign.action==='reject'?undefined:sign.value;
     const e=row.fields.get(f);
     if(!e||['quote_missing','sender','multiple','conflict'].includes(e.status))return undefined;
     return e.value;
   }
   const zh=[],en=[],rowQuestions=new Set();
   const order=value('orderQty'),bulk=value('bulkStatus'),cap=value('approvedQty');
   const balance=value('balanceQty')??(bulk==='partial'&&Number.isSafeInteger(order)&&Number.isSafeInteger(cap)&&order>=cap?order-cap:null);
   const active=['approved','partial'].includes(bulk);
   if(order!=null&&row.fields.get('orderQty')?.status==='historical'&&!signs.has('orderQty')){
     zh.push('转发历史邮件记载订数 '+order+' 只，当前订数待核');en.push('The earlier correspondence lists '+order+' cartons. Does that order quantity still apply?');
   }else if(order!=null){zh.push('订购 '+order+' 只');en.push('We have recorded an order for '+order+' cartons.');}
   if(active&&cap>0){
     zh.push('买家本批许可 '+cap+' 只'+(bulk==='partial'?'，余量'+(balance!=null?' '+balance+' 只':'')+'暂缓':''));
     en.push('Our reading is that the current print release covers '+cap+' cartons'+(bulk==='partial'?', leaving '+(balance!=null?balance+' cartons':'the balance')+' outside this release.':'.'));
   }else if(active){
     zh.push('本批准印数待核');en.push('Could you confirm the quantity covered by this print release?');
   }else if(bulk==='hold'||bulk==='cancelled'){
     zh.push(bulk==='cancelled'?'原印刷许可已撤销':'大货暂停');en.push('We understand that bulk printing is on hold.');
   }else{zh.push('印刷许可待核');en.push('Could you confirm the current print instruction?');}
   const file=value('artworkFile');
   if(file){zh.push('稿件 '+file);en.push('The file referenced for this item is '+file+'.');}
   else if(value('artworkUse')==='existing'){zh.push('沿用已有稿');en.push('We understand that the existing artwork is to be used.');}
   else if(row.fields.has('artworkFile')){zh.push('当前有效图稿待核');en.push('Which artwork file is current?');}
   for(const f of ['factoryCondition','bulkCondition']){
     const condition=value(f);if(typeof condition!=='string'||!condition.trim())continue;
     zh.push('买家附加条件（原话或摘录）“'+condition+'”');
     en.push(/^[\x20-\x7e’‘“”–—]+$/.test(condition)?'We also noted your condition: “'+condition+'”.':'Please confirm the conditions before production.');
   }
   const action=value('sampleAction'),send=value('sampleSendQty'),keep=value('sampleRetainQty'),make=value('sampleMakeQty'),digital=value('sampleDigitalQty');
   const destination=value('sampleDestination'),retainedAt=value('sampleRetainLocation')??(action==='make_and_retain'?destination:undefined);
   const englishPlace=place=>needsEnglish(place)?'':buyerLocation(place);
   if(needsEnglish(destination)||needsEnglish(retainedAt)){
     questions.add('请核对 '+row.sku+' 的收件或留存地点英文写法。原始记录：'+[destination,retainedAt].filter(v=>needsEnglish(v)).join(' / '));
     englishQuestions.add('Could you confirm the recipient and the address in English for '+row.sku+'?');
   }
   if(action==='none_needed'){
     if(signs.has('sampleAction')||row.fields.get('sampleAction')?.status==='checked'){
       zh.push('无需样品');en.push('We understand no samples are required.');
     }else{
       zh.push('是否仍需制作或留存样品待核');en.push('Could you confirm whether samples are still needed or should be kept at the factory?');
     }
   }
   else if(action==='digital_only'){
     zh.push('仅电子校样'+(digital?' '+digital+' 份':'')+(destination?'，收件人 '+buyerLocation(destination,'zh'):''));
     en.push('Could you confirm '+(digital||'the requested')+' digital proof'+(digital===1?'':'s')+(englishPlace(destination)&&destination!=='me'?' for '+englishPlace(destination):'')+', with no physical dispatch?');
   }else{
     if(make>0){zh.push('制作实物样 '+make+' 件');en.push('We noted '+make+' physical samples to make.');}
     const canSend=['mixed','send_existing','make_and_send'].includes(action)&&send!==0;
     const split=canSend?deliverySplit(row,signs,send,destination,products):null;
     if(canSend&&(send>0||split||action==='send_existing')){
       const existing=action==='send_existing';
       if(existing){zh.push('本次寄出现有库存样，无需为寄送新做');en.push('For this shipment we would use existing samples from stock; no new manufacture is needed.');}
       if(split?.route){
         if(send>0){zh.push('拟寄合计 '+send+' 件');en.push('We noted '+send+' samples in total for dispatch.');}
         zh.push('拟分寄 '+split.route.map(r=>r.count+' 件至 '+buyerLocation(r.place,'zh')).join('，'));
         if(split.route.every(r=>englishPlace(r.place)))en.push('Please confirm the proposed split: '+split.route.map(r=>r.count+' to '+englishPlace(r.place)).join('; ')+'.');
         else en.push('Could you confirm each delivery address in English and the sample count for each address?');
       }else if(split){
         if(send>0){zh.push('拟寄合计 '+send+' 件');en.push('We noted '+send+' samples in total for dispatch.');}
         zh.push('分寄数量与各收件处待逐项核对'+(destination?'（'+buyerLocation(destination,'zh')+'）':'')+(split.quote?'，买家原话“'+split.quote+'”':''));
         en.push('Could you confirm the quantity for each destination'+(englishPlace(destination)?' ('+englishPlace(destination)+')':'')+'?'+(split.quote&&!needsEnglish(split.quote)?' Your instruction was: “'+split.quote+'”':''));
       }else if(send>0){
         zh.push('拟寄 '+send+' 件'+(destination?'至 '+buyerLocation(destination,'zh'):'，收件处待核'));
         en.push('Please confirm the proposed dispatch of '+send+' sample'+(send===1?'':'s')+(englishPlace(destination)?' to '+englishPlace(destination):' and the destination')+'.');
       }else{zh.push('寄出件数待核');en.push('How many existing samples should we send?');}
     }else if(send===0||['make_and_retain','retain_existing','hold'].includes(action)){
       zh.push('暂停实物寄送');en.push('We understand that physical dispatch is on hold.');
     }
     if(keep>0){zh.push('留存 '+keep+' 件'+(retainedAt?'于 '+buyerLocation(retainedAt,'zh'):''));en.push('We noted '+keep+' to retain'+(englishPlace(retainedAt)?' at '+englishPlace(retainedAt):retainedAt?'':' at the factory')+'.');}
     if(!make&&!send&&!keep&&!split&&action&&action!=='send_existing'){zh.push('样品安排：'+labelValue(action));en.push('Could you confirm the sample arrangements?');}
   }
   const packing=value('samplePacking');
   if(typeof packing==='string'&&/\b(?:do not|don't|must not|no)\s+(?:book|courier|dispatch|ship|send)/i.test(packing)&&send!==0){
     zh.push('分配核实前暂不安排寄件');en.push('We will hold the shipment booking pending your confirmation.');
   }
   for(const f of ['ownerQuestion','bulkQuestion','question']){
     if(signs.get(f)?.action==='reject')continue;
     const issue=signs.get(f)?.value??row.fields.get(f)?.value;
     if(!issue)continue;
     questions.add(String(issue));
     const current=row.fields.get(f),edits=signs.get(f)?.action==='correct';
     const peers=!edits&&current?row.candidates.filter(e=>e.field===f&&e.appliesTo!=='superseded'&&e.evidence[0]?.mail===current.evidence[0]?.mail):[];
     let translated=false;
     for(const candidate of peers){
       if(!candidate.located.some(s=>!s.supplier&&!s.historical&&s.quote===candidate.evidence[0]?.quote))continue;
       questions.add(String(candidate.value));
       if(candidate.questionEn){englishQuestions.add(candidate.questionEn);translated=true;}
       else if(candidate!==current&&current.status==='multiple'&&candidate.evidence[0]&&!needsEnglish(candidate.evidence[0].quote)){
         englishQuestions.add('Could you clarify this instruction for '+row.sku+'? You wrote: “'+candidate.evidence[0].quote+'”');
       }
     }
     if(translated)continue;
     const details=confirmationDetails(row,f,String(issue),signs,value);
     details.forEach(text=>rowQuestions.add(text));
     if(f==='ownerQuestion'||/(?:属于|归入|归属|哪个款|哪一型号|哪一款)/u.test(issue))englishQuestions.add(ownerAsk(issue));
     else if(details.length)continue;
     else if(/^[\x20-\x7e]+\?$/.test(issue))englishQuestions.add(issue);
     else if(f==='bulkQuestion')englishQuestions.add('What is the current print quantity for '+row.sku+'?');
     else{
       const quotes=buyerQuotes(row,[f],signs);
       const usable=quotes.filter(q=>!needsEnglish(q));
       const quote=usable.find(q=>q.endsWith('?'))||usable[0];
       if(quote)englishQuestions.add('Could you clarify this instruction for '+row.sku+'? You wrote: “'+quote+'”');
       else questions.add('此项缺少可定位的英文依据，发信前请核对并补写具体追问。');
     }
   }
   if(!['ownerQuestion','bulkQuestion','question'].some(f=>row.fields.has(f)))
     confirmationDetails(row,'question','',signs,value).forEach(text=>rowQuestions.add(text));
   for(const question of rowQuestions)englishQuestions.add(question);
   if([...rowQuestions].some(text=>text.startsWith('Should the final print quantity'))){
     const generic=en.indexOf('Could you confirm the current print instruction?');
     if(generic>=0)en.splice(generic,1);
   }
   summaries.push(row.sku+'\n'+zh.join('；')+'。');paragraphs.push(row.sku+'\n'+en.join(' '));
 }
 if(!summaries.length&&!questions.size)summaries.push('当前只找到待核参考信息，尚无已确认的买家订购款式。');
 const chinese=[...summaries,...(questions.size?['待向买家确认\n'+[...questions].join('\n')]:[])].join('\n\n');
 const english=['Hello,','Thank you for the update. Could you check our understanding of this order?',...paragraphs,...englishQuestions,
   'Please let us know if any detail needs changing before we schedule work.','Best regards,\nOrder team'].join('\n\n');
 return {chinese,english};
}
