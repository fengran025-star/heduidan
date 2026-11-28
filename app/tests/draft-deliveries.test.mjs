import test from 'node:test';
import assert from 'node:assert/strict';
import {buyerLocation} from '../public/draft-evidence.js';
import {handoverDraft} from '../public/handover-draft.js';
import {createCase,reviewCase,composeHandover} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {reviewProducts,decideField} from '../public/field-review.js';
import {outputs} from '../public/views.js';

function order(quotes,inputs){
 const c=createCase('Pear Tray',[{text:'From: Buyer\n\n'+quotes.join('\n')}]);
 const events=inputs.map(([field,value,i=0])=>({field,value,evidence:{mail:1,quote:quotes[i]},ownerEvidence:{mail:1,quote:quotes[0]}}));
 c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Pear Tray',events}]});
 return c;
}
test('收件地按写信方变化，保留大写代码和地址标识',()=>{
 assert.equal(buyerLocation('Our US depot and our EU hub'),'your US depot and your EU hub');
 assert.equal(buyerLocation('deliver to us'),'deliver to you');assert.equal(buyerLocation('Our MY depot','zh'),'买方的 MY depot');
 assert.equal(buyerLocation('your office, reach us at us@example.test'),'our office, reach you at us@example.test');
});
test('已知分寄从本款买家原句展示件数和地点，现有样不被写成新制样',()=>{
 const quote='For Pear Tray, send three samples to our US depot in Reno and two samples to our Milan agent.';
 const c=order([quote],[['sampleAction','send_existing'],['sampleSendQty',5],['sampleDestination','US depot in Reno; Milan agent']]);
 const draft=handoverDraft(c);
 assert.match(draft.chinese,/3 件至 买方的 US depot in Reno，2 件至 买方的 Milan agent/);
 assert.match(draft.english,/3 to your US depot in Reno; 2 to your Milan agent/);
 assert.match(draft.english,/existing samples.*no new manufacture/);
 assert.doesNotMatch(composeHandover(c,reviewCase(c)),/已签核寄样/);
 decideField(c,reviewProducts(c)[0].id,'sampleDestination','correct','our single Cork office',{mail:1,quote},'模拟后续人工目的地');
 assert.doesNotMatch(handoverDraft(c).english,/Reno|Milan/);
});
test('总数对不上、供方建议、后来暂停或有条件时不会自行确定分配',()=>{
 const base='For Pear Tray please send 3 samples to our US hub and 2 samples to our EU hub.';
 for(const [quote,amount] of [[base,9],['If the buyer agrees, '+base,5]]){
   const c=order([quote],[['sampleAction','mixed'],['sampleSendQty',amount],['sampleDestination','US hub; EU hub']]);
   assert.doesNotMatch(handoverDraft(c).english,/confirm the proposed split:/);assert.match(handoverDraft(c).english,/confirm the quantity for each destination/);
 }
 const c=order([base],[['sampleAction','send_existing'],['sampleSendQty',5],['sampleDestination','US hub; EU hub']]);
 c.mails.push({id:'changed',text:'Cancel the parcels.'});assert.equal(handoverDraft(c),null);
});
test('正式寄样仅采用人工核过的分寄依据；合计不足不得出具寄样许可',()=>{
 const routing='For Pear Tray, send 4 samples to our Denver office and 2 samples to our US depot.';
 const q='The total number of samples for Pear Tray is 6.';
 const c=order([q,routing],[['sampleAction','send_existing'],['sampleSendQty',6],['sampleDestination','Denver office; US depot',1]]);
 const id=reviewProducts(c)[0].id;
 const sign=(field,quote)=>decideField(c,id,field,'accept',null,{mail:1,quote},'逐项核对');
 sign('sampleAction',q);sign('sampleSendQty',q);sign('sampleDestination',q);
 const formal=()=>composeHandover(c,reviewCase(c));
 assert.doesNotMatch(formal(),/已签核寄样/);
 sign('sampleDestination',routing);assert.match(formal(),/已签核寄样 · 6 件，4 件至 买方的 Denver office，2 件至 买方的 US depot/);
 decideField(c,id,'sampleSendQty','correct',5,{mail:1,quote:routing},'核对后修改合计');
 assert.doesNotMatch(formal(),/已签核寄样/);
});
test('英文追问保留批量选项、分样地点和待分件数',()=>{
 const print='For Pear Tray, wait until finance decides whether to print 720 or 860 units.';
 const sample='Split 7 samples between our Kiel office and our Oslo centre, but we will confirm how many for each.';
 const c=order([print,sample],[['bulkStatus','hold'],['sampleMakeQty',7,1],['sampleAction','make_only',1],['samplePacking','do not book freight',1],['question','等财务明确准印量以及两地份数。']]);
 const draft=handoverDraft(c);assert.match(draft.english,/720 or 860/);assert.match(draft.english,/7 samples.*your Kiel office and your Oslo centre/);
 assert.doesNotMatch(draft.english,/outstanding instruction/);assert.match(draft.english,/hold the shipment booking/);
});
test('正式中文正文只有一份，并保留打印、下载和中英文复制入口',()=>{
 const c=order(['Pear Tray is on hold.'],[['bulkStatus','hold']]);const a=reviewCase(c);
 const html=outputs(c,a,{excluded:new Set()});
 for(const term of ['本款尚无人工签核记录','id="handover-preview"','id="reply-preview"','id="buyer-draft-cn"','id="buyer-draft-en"','data-a="print-work"','data-a="download-handover"','data-a="copy-reply"','data-a="copy-buyer-draft"'])
  assert.equal(html.split(term).length-1,1,term);
});
