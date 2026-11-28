import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCase,reviewCase,composeHandover,composeReply} from '../public/reconcile.js';
import {checkedArtworkRead,digestPdf} from '../public/artwork.js';
import {reviewProducts,decideField,currentDecisions,ordinaryField,reviewedText} from '../public/field-review.js';
import {proofPlan,recordReviewedFiles} from '../public/review-proof.js';
import {handoverDraft} from '../public/handover-draft.js';
import {readSemanticEvents} from '../lib/order-reading.mjs';
import {readArchive,exportArchive} from '../public/store.js';
const sku='Maple Tray (MT-9)',order='Maple Tray (MT-9): print only 80 from the 200 ordered using the approved master from August.';
const master=async(kind,name='Signed Master.pdf')=>digestPdf(new File([await readFile(new URL('../public/proofs/pocket/'+kind+'/PocketSleeve_v6.pdf',import.meta.url))],name));
function prepare(body,facts){
 const c=createCase('复核',[{text:body}]);c.reviewWorkflow=true;
 c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku,aliases:['MT-9','Maple Tray'],events:facts.map(([field,value,quote,extra])=>({field,value,evidence:{mail:1,quote},...extra}))}]});return c;
}
const row=c=>reviewProducts(c)[0];
const formal=c=>composeHandover(c,reviewCase(c));
const plan=c=>proofPlan(c,row(c),reviewCase(c),currentDecisions(c,row(c)));
function sign(c,field,quote,verified=false){
 return decideField(c,row(c).id,field,'accept',null,{mail:1,quote},'逐项核验',verified);
}
const repeat=()=>prepare('From: Buyer\n\n'+order,[['artworkUse','existing',order],['orderQty',200,order],['approvedQty',80,order],['bulkStatus','partial',order]]);
test('历史翻单可绑定有出处的实件，缺件继续停止；中文和英文只放行签核的首批，重开档案保持',async()=>{
 const c=repeat(),pdf=await master('approved');
 assert.equal(plan(c),null);assert.match(handoverDraft(c).english,/80 cartons.*120 cartons/);
 for(const f of row(c).fields.keys())sign(c,f,order);
 assert.match(formal(c),/请查找历史签回 PDF/);assert.doesNotMatch(formal(c),/本次签核准印上限/);
 assert.throws(()=>recordReviewedFiles(c,plan(c),pdf,pdf,''),/出处|档案/);
 recordReviewedFiles(c,plan(c),pdf,pdf,'原签回邮件 · August / record 37');
 assert.match(formal(c),/本次签核准印上限 80/);assert.match(composeReply(c,reviewCase(c),new Set()),/signed print cap 80/);
 const restored=readArchive(exportArchive(c));assert.match(formal(restored),/上限 80/);
 assert.match(formal(restored),/August \/ record 37/);
});
test('同名工厂实件变更使旧授权失效，换回原件后仍须重新签核；撤销和供应商都不能复活签核',async()=>{
 const c=repeat(),pdf=await master('approved'),different=await master('changed');
 for(const f of row(c).fields.keys())sign(c,f,order);
 recordReviewedFiles(c,plan(c),pdf,pdf,'原签回邮件 37');
 assert.throws(()=>recordReviewedFiles(c,plan(c),different,different,'原签回邮件 37'),/原参照件/);
 recordReviewedFiles(c,plan(c),pdf,different,'原签回邮件 37');
 assert.match(formal(c),/工厂文件不同/);assert.doesNotMatch(formal(c),/本次签核准印上限/);
 recordReviewedFiles(c,plan(c),pdf,pdf,'原签回邮件 37');assert.doesNotMatch(formal(c),/本次签核准印上限/);
 sign(c,'approvedQty',order);sign(c,'bulkStatus',order);assert.match(formal(c),/上限 80/);
 c.mails.push(createCase('more',[{text:'From: Buyer\n\nStop printing immediately.'}]).mails[0]);assert.doesNotMatch(formal(c),/本次签核准印上限/);
 const supplier=prepare('From: Supplier\n\n'+order,[['artworkUse','existing',order]]);
 if(row(supplier))assert.throws(()=>sign(supplier,'artworkUse',order),/工厂/);
});
test('明确指定的新审核款也能登记，竞争版本、旧停印、不同名的工厂件仍有阻断',async()=>{
 const named='Use M81.pdf to print Maple Tray (MT-9).',c=prepare('From: Buyer\n\n'+named,[['artworkFile','M81.pdf',named]]);
 sign(c,'artworkFile',named);
 const product=row(c),d=currentDecisions(c,product);
 const clean={artworks:[],lineHolds:new Map()},p=proofPlan(c,product,clean,d);assert.ok(p);
 for(const legacy of [{...clean,production:{}},{...clean,lineHolds:new Map([['v:mt-9',{}]])},{...clean,artworks:[{sku,key:'v:mt-9',active:'M80.pdf',scope:'hold'}]}])assert.equal(proofPlan(c,product,legacy,d),null);
 const pdf=await master('approved','M81.pdf');assert.throws(()=>recordReviewedFiles(c,p,awaitedWrong(pdf),pdf,'原件'),/文件名/);
 recordReviewedFiles(c,p,pdf,awaitedWrong(pdf),'原件');assert.equal(proofPlan(c,product,clean,d).fileStatus,'renamed');
 function awaitedWrong(f){return {...f,name:'Other.pdf'};}
});
const routing='For Maple Tray (MT-9), distribute two units apiece to the Delft office and the Cadiz lab.';
function routes(q=routing,counts=[2,2]){
 const rows=readSemanticEvents([{sku,sources:[{mail:1,quote:q}],events:[{field:'sampleDestination',value:'Delft office and Cadiz lab',source:1,dispatches:['Delft office','Cadiz lab'].map((destination,i)=>({qty:counts[i],destination,numberText:'two',source:1}))}]}]);
 return prepare('From: Buyer\n\n'+q,[['sampleSendQty',4,q],['sampleAction','send_existing',q],['sampleDestination',rows[0].events[0].value,q,{dispatches:rows[0].events[0].dispatches}]]);
}
test('结构化分寄保留件数与地点；未核对各处件数只出草稿，签核后及导入后仍按原分配',()=>{
 const c=routes();assert.match(handoverDraft(c).english,/2 to Delft office; 2 to Cadiz lab/);
 for(const f of ['sampleSendQty','sampleAction','sampleDestination'])sign(c,f,routing);
 assert.doesNotMatch(formal(c),/已签核寄样/);sign(c,'sampleDestination',routing,true);
 assert.match(formal(c),/已签核寄样.*2 件至 Delft office.*2 件至 Cadiz lab/);
 assert.match(formal(readArchive(exportArchive(c))),/已签核寄样/);
});
test('传统文件记录使用带千分位的首批上限时仍能正确比较',()=>{
 const quote='Use Maple.pdf for Maple Tray (MT-9) and print 1,180 cartons.';
 const c=prepare('From: Buyer\n\n'+quote,[['artworkFile','Maple.pdf',quote],['bulkStatus','partial',quote],['approvedQty',1180,quote]]);
 for(const f of row(c).fields.keys())sign(c,f,quote);
 const file={sku,active:'Maple.pdf',key:'v:mt-9',permit:true,canHandOff:true,fileStatus:'same',releaseLimit:{quantity:'1,180'}};
 assert.match(reviewedText(c,'zh',{artworks:[file]}),/准印上限 1180/);
 file.releaseLimit.quantity='1,100';assert.doesNotMatch(reviewedText(c,'zh',{artworks:[file]}),/本次签核准印上限/);
});
test('数量不相符、未说明各地数量或附条件时询问买家，不自动均分',()=>{
 for(const c of [routes(routing,[2,3]),routes('For Maple Tray (MT-9), could we distribute two each to Delft office and Cadiz lab if approved?'),routes('Four samples are for Delft office and Cadiz lab. Please confirm the individual counts.')]){
  const draft=handoverDraft(c).english;assert.doesNotMatch(draft,/proposed split/);assert.match(draft,/quantity for each/);
 }
});
test('寄件数组作为字段值时保留每项的来源、数量和收件处',()=>{
 const one='Send 7 to the Leeds lab.',two='Send 3 to the Riga desk.';
 const routes=[{destination:'Leeds lab',qty:7,numberText:'7',source:1},{destination:'Riga desk',qty:3,numberText:'3',source:2}];
 const source={sku,sources:[{mail:1,quote:one},{mail:1,quote:two}],events:[{field:'sampleDestination',value:routes}]};
 const event=readSemanticEvents([source])[0].events[0];
 assert.equal(event.value,'Leeds lab; Riga desk');assert.deepEqual(event.evidence,{mail:1,quote:one});
 assert.deepEqual(event.dispatches.map(d=>[d.qty,d.evidence.quote]),[[7,one],[3,two]]);
 const c=prepare('From: Buyer\n\n'+one+'\n'+two,[['sampleAction','send_existing',one],['sampleSendQty',10,one],['sampleDestination',event.value,one,{dispatches:event.dispatches}]]);
 assert.match(handoverDraft(c).english,/7 to Leeds lab; 3 to Riga desk/);assert.doesNotMatch(formal(c),/已签核寄样/);
});
test('条件让分配待核时，草稿仍保留总数和已定位的原话，正式交接继续暂停',()=>{
 const quote=routing+' Hold printing until further notice.';
 const c=routes(quote),d=handoverDraft(c);
 assert.match(d.chinese,/拟寄合计 4 件/);assert.match(d.english,/4 samples in total/);
 assert.match(d.english,/confirm the quantity for each destination/);assert.ok(d.english.includes(quote));
 assert.doesNotMatch(formal(c),/已签核寄样/);
});
test('历史订数可在草稿回查，当前订数优先；历史许可、历史供应商陈述不能进入执行',()=>{
 const older='Maple Tray (MT-9): our order is 782 cartons.',now='Maple Tray (MT-9): do not print.';
 const body='From: Buyer\n\n'+now+'\n-----Original Message-----\nFrom: Buyer\nSent: Monday\n\n'+older;
 const c=prepare(body,[['orderQty',782,older],['bulkStatus','hold',now]]);
 assert.match(handoverDraft(c).english,/earlier correspondence lists 782/);
 assert.equal(ordinaryField(c,row(c),row(c).fields.get('orderQty')),false);assert.throws(()=>sign(c,'orderQty',older));assert.doesNotMatch(formal(c),/上限 782/);
 const corrected='Maple Tray (MT-9): order quantity is now 820 cartons.';
 const updated=prepare(body.replace(now,corrected),[['orderQty',820,corrected],['orderQty',782,older]]);
 assert.match(handoverDraft(updated).english,/order for 820/);assert.doesNotMatch(handoverDraft(updated).english,/782/);
 const other=prepare(body.replace('From: Buyer\nSent:','From: Supplier\nSent:'),[['orderQty',782,older],['bulkStatus','hold',now]]);
 assert.doesNotMatch(handoverDraft(other).english,/782/);
 const outlook=prepare(body.replace('-----Original Message-----\n',''),[['orderQty',782,older],['bulkStatus','hold',now]]);
 assert.equal(row(outlook).fields.get('orderQty').status,'historical');
 assert.throws(()=>decideField(outlook,row(outlook).id,'bulkStatus','correct','approved',{mail:1,quote:older},'将历史记录当成当前批复'));
});
test('地址无可靠英文时保留中文并追问；双事项英文问题有出处，原厂留存没有重复翻译',()=>{
 const q='For Maple Tray please clarify whether the coating needs revision and whether the Lille shipment should proceed.';
 const en='Should the coating change, and should the Lille shipment go ahead?';
 const c=prepare('From: Buyer\n\n'+q,[['question','确认涂层与里尔寄送',q,{questionEn:en}],['sampleDestination','买方汉堡办公室',q],['sampleSendQty',2,q],['sampleAction','mixed',q],['sampleRetainQty',1,q],['sampleRetainLocation','your factory',q]]);
 const d=handoverDraft(c);assert.ok(d.english.includes(en));assert.doesNotMatch(d.english,/[\u3400-\u9fff]/u);assert.match(d.english,/address in English/);assert.match(d.chinese,/汉堡/);assert.match(d.chinese,/于 工厂/);assert.doesNotMatch(d.chinese,/工厂的 factory/);
});
