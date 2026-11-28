import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase} from '../public/reconcile.js';
import {checkedArtworkRead,bindFiles} from '../public/artwork.js';
import {reviewProducts,currentDecisions,decideField,acceptReferences,pendingReferences,reviewedText} from '../public/field-review.js';
import {readSemanticEvents} from '../lib/order-reading.mjs';
import {exportArchive,readArchive} from '../public/store.js';

test('行级待问保留为草稿，文本本身不能成为许可或获得虚构的主证据',()=>{
 const question='请买家指明这次要哪款。';
 const quote={mail:1,quote:'Please confirm the item first.'};
 const [row]=readSemanticEvents([{sku:'Alder',sources:[quote],events:[],ownerQuestion:question}]);
 assert.equal(row.events[0].field,'ownerQuestion');
 assert.equal(row.events[0].value,question);
 assert.equal(row.events[0].evidence,undefined);
 assert.deepEqual(row.events[0].chain,[quote]);
 const [dup]=readSemanticEvents([{sku:'Alder',sources:[quote],events:[{field:'question',value:question,source:1}],question}]);
 assert.equal(dup.events.length,1);
 assert.equal(dup.events[0].evidence,quote);
});

const buyer = 'Please print 360 Alder cartons from Alder_Final.pdf.';
const source = {mail:1,quote:buyer};
function setup() {
  const c=createCase('签核测试',[{text:'From: Buyer\n\n'+buyer}]);
  const events=[['orderQty',360],['approvedQty',360],['bulkStatus','approved'],['artworkFile','Alder_Final.pdf'],['artworkRole','bulk']].map(([field,value])=>({
    field,value,evidence:source,ownerEvidence:source,numberText:'360',numberRoleQuote:'print 360 Alder cartons'
  }));
  c.artworkRead=checkedArtworkRead(c.mails,{lines:[{sku:'Alder',active:'Alder_Final.pdf',scope:'bulk',currentEvidence:source,decisionEvidence:source}],semanticRows:[{sku:'Alder',events}]});
  return c;
}
test('浏览确认只接受本款当前的普通信息；混入高风险字段时整次不写入',()=>{
 const c=setup(),row=reviewProducts(c)[0];
 assert.deepEqual(pendingReferences(c,row).map(e=>e.field),['orderQty']);
 assert.throws(()=>acceptReferences(c,row.id,['orderQty','approvedQty']));
 assert.equal(currentDecisions(c,row).size,0);
 acceptReferences(c,row.id,['orderQty']);
 assert.equal(currentDecisions(c,row).size,1);
 assert.throws(()=>acceptReferences(c,row.id,['orderQty']));
 assert.doesNotMatch(reviewedText(c,'zh',reviewCase(c)),/本次签核准印上限|已签核寄样/);
});
test('换车间件后原签核失效，换回原件也须重新签核；普通订数保留',()=>{
 const c=setup(),row=reviewProducts(c)[0];
 for(const field of ['orderQty','approvedQty','bulkStatus','artworkFile','artworkRole'])
   decideField(c,row.id,field,'accept',null,source,'核对本款签认');
 const pdf=ch=>({name:'Alder_Final.pdf',digest:ch.repeat(64),bytes:300});
 const bind=ch=>bindFiles(c,reviewCase(c).artworks[0],pdf('a'),pdf(ch));
 bind('a');assert.match(reviewedText(c,'zh',reviewCase(c)),/准印上限 360/);
 bind('b');bind('a');
 const restored=readArchive(exportArchive(c)),r=reviewProducts(restored)[0];
 assert.deepEqual([...currentDecisions(restored,r).keys()],['orderQty']);
 assert.doesNotMatch(reviewedText(restored,'zh',reviewCase(restored)),/准印上限/);
 restored.mails[0].text+='\nCancel this release.';
 assert.deepEqual(reviewProducts(restored),[]);
});
test('全款后续暂停优先；分批许可和余量状态能并列',()=>{
 const quotes=['Release only the first 90 Alder cartons.','Keep the balance off the press.','Stop the entire order now.'];
 const mails=quotes.map(text=>({text:'From: Buyer\n\n'+text}));
 for(const includeStop of [false,true]){
   const c=createCase('范围',includeStop?mails:mails.slice(0,2));
   const events=quotes.slice(0,c.mails.length).map((quote,i)=>({field:'bulkStatus',value:i?'hold':'partial',appliesTo:i===1?'balance':'current',evidence:{mail:i+1,quote}}));
   c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Alder',events}]});
   const f=reviewProducts(c)[0].fields;
   assert.equal(f.get('balanceStatus').value,'hold');
   assert.equal(f.get('bulkStatus').value,includeStop?'hold':'partial');
 }
});
test('废弃文件、并列未决文件不能显示成当前已确定图稿',()=>{
 const quote='Compare both Alder_A.pdf and Alder_B.pdf for the Alder unit.';
 const c=createCase('图稿',[{text:'From: Buyer\n\n'+quote}]);
 function read(a,b){
   const events=[a,b].map(([value,appliesTo])=>({field:'artworkFile',value,appliesTo,evidence:{mail:1,quote}}));
   c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Alder',events}]});
   return reviewProducts(c)[0].fields.get('artworkFile');
 }
 assert.equal(read(['Alder_A.pdf','superseded'],['Alder_B.pdf','current']).value,'Alder_B.pdf');
 assert.equal(read(['Alder_A.pdf'],['Alder_B.pdf']).status,'multiple');
 assert.equal(read(['Alder_A.pdf'],['Alder_B.pdf']).value,'待确认当前图稿');
});
