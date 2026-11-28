import test from 'node:test';
import assert from 'node:assert/strict';
import {readSemanticEvents} from '../lib/order-reading.mjs';
import {createCase,reviewCase,composeHandover} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {reviewProducts,fieldLabel,labelValue,orderContext,decideField} from '../public/field-review.js';
import {handoverDraft} from '../public/handover-draft.js';
import {readArchive,exportArchive} from '../public/store.js';
const quote='The Fir tray order totals 850; print the first 230 from Green.pdf. Keep White.pdf withdrawn.';
const src={mail:1,quote};
const event=(field,value,extra={})=>({field,value,evidence:src,ownerEvidence:src,...extra});
function form(events,mails=[{text:'From: Buyer\n\n'+quote}],rows=[]){
 const c=createCase('本地审核',mails);
 c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Fir tray',events},...rows]});
 return readArchive(exportArchive(c));
}
test('附在许可上的数量须有同条数字依据，且不允许从余量、订数或失效许可借数',()=>{
 const row=e=>readSemanticEvents([{sku:'Fir tray',events:[e],sources:[src]}])[0].events;
 const item={field:'bulkStatus',value:'partial',approvedQty:230,numberText:'230',numberRoleQuote:'print the first 230',source:1};
 assert.equal(row(item).at(-1).field,'approvedQty');
 for(const extra of [{appliesTo:'balance'},{approvedQty:850},{numberRoleQuote:'not in the email'},{value:'hold'}])assert.equal(row({...item,...extra}).length,1);
});
test('当前稿与撤下稿分开；许可超订数时，草稿追问，正式交接仍停印',()=>{
 const c=form([event('orderQty',850),event('bulkStatus','approved'),event('approvedQty',950),event('artworkFile','Green.pdf',{artworkRole:'bulk'}),event('artworkFile','White.pdf',{artworkRole:'hold'})]);
 const r=reviewProducts(c)[0];
 assert.equal(r.fields.get('artworkFile').value,'Green.pdf');assert.equal(r.fields.get('approvedQty').status,'conflict');
 assert.throws(()=>decideField(c,r.id,'approvedQty','accept',null,src,'核过原句'),/冲突/);
 const draft=handoverDraft(c);assert.match(draft.chinese,/本批准印数待核/);assert.doesNotMatch(draft.english,/950/);
 assert.match(composeHandover(c,reviewCase(c)),/暂不排印/);
});
test('买家确认邮件随人工修改或拒绝更新，撤回寄样后不复用旧收件地',()=>{
 const c=form([event('orderQty',850),event('sampleAction','mixed'),event('sampleSendQty',2),event('sampleDestination','our Lima office'),event('sampleRetainQty',1),event('sampleRetainLocation','your factory')]);
 const row=reviewProducts(c)[0];
 assert.match(handoverDraft(c).english,/2 samples to your Lima office/);assert.match(handoverDraft(c).english,/retain at our factory/);
 decideField(c,row.id,'sampleSendQty','correct',0,src,'买家叫停寄送');
 assert.doesNotMatch(handoverDraft(c).english,/Lima office/);
 decideField(c,row.id,'orderQty','reject',null,src,'订数仍待澄清');
 assert.doesNotMatch(handoverDraft(c).chinese,/850/);
 assert.doesNotMatch(composeHandover(c,reviewCase(c)),/已签核寄样/);
 c.mails.push({id:'another',text:'A new instruction arrived.'});assert.equal(handoverDraft(c),null);
});
test('供方报价及归属未定的数量单列；已有买家真款仍保留',()=>{
 const extra='We have spare capacity on the press and could also print the Vial Sleeve.';
 const doubt='A further 120 cartons have no assigned item. Which style is the 120-carton call-off for?';
 const mails=[{text:'From: Buyer\n\n'+quote+' '+doubt},{text:'From: Alex, Sales Manager\n\n'+extra}];
 const c=form([event('orderQty',850)],mails,[
 {sku:'Vial Sleeve',events:[event('bulkStatus','pending',{evidence:{mail:2,quote:extra}})]},
 {sku:'Unassigned cartons',events:[event('ownerQuestion','120 只属于哪一款？',{evidence:{mail:1,quote:doubt}})]}]);
 assert.deepEqual(reviewProducts(c).map(r=>r.sku),['Fir tray']);assert.deepEqual(orderContext(c).map(r=>r.contextKind),['offer','unassigned']);
 assert.match(handoverDraft(c).english,/120-carton/);assert.doesNotMatch(handoverDraft(c).english,/Vial Sleeve/);
 assert.equal(fieldLabel('balanceQty'),'暂缓余量');assert.equal(fieldLabel('appliesTo'),'指令适用范围');assert.equal(labelValue('current'),'本批当前指令');assert.equal(fieldLabel('unexpectedField'),'其他买家说明');
});
