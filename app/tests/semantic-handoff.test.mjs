import test from 'node:test';
import assert from 'node:assert/strict';
import {readSemanticEvents} from '../lib/order-reading.mjs';
import {checkedArtworkRead} from '../public/artwork.js';
import {createCase,reviewCase,composeReply,composeHandover} from '../public/reconcile.js';
import {readArchive,exportArchive} from '../public/store.js';
import {outputs} from '../public/views.js';
import {decideField,reviewProducts} from '../public/field-review.js';
import {registerHandoff,compareHandoff} from '../public/handoffs.js';
const buyer=body=>'From: Buyer <buy@buyer.example>\n\n'+body;
const quote='For Aspen, please print 640 cartons with our existing artwork.';
const ev=(field,value,extra={})=>({field,value,source:1,owner:1,...extra});
const number={numberText:'640',numberRoleQuote:'print 640 cartons'};
function make(text=quote,mail=buyer(text),tail=[]){
  const c=createCase('开发用单',[mail,...tail].map(text=>({text})));
  const raw=readSemanticEvents([{sku:'Aspen',sources:[{mail:1,quote:text}],events:[
    ev('bulkStatus','approved'),ev('approvedQty',640,number),ev('artworkUse','existing')]}]);
  c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:raw});
  return c;
}
test('无文件名的款保留买家数量，并在三种交付中要求核实工厂实件',()=>{
  const c=readArchive(exportArchive(make())),a=reviewCase(c),line=a.semanticLines[0];
  assert.equal(line.values.approvedQty,640);assert.equal(line.file,'');
  assert.doesNotMatch(composeHandover(c,a),/640/);
  const row=reviewProducts(c)[0];
  for(const f of ['bulkStatus','approvedQty'])decideField(c,row.id,f,'accept',null,{mail:1,quote},'经办人已核对订单');
  assert.match(composeHandover(c,a),/准印数 · 640/);assert.match(composeReply(c,a,new Set()),/Approved quantity · 640/);
  const card=outputs(c,a,{excluded:new Set()}).match(/<section class="panel production-slip"[\s\S]*?<\/section>/)[0];
  assert.match(card,/准印数 · 640/);assert.match(card,/暂不排印/);assert.equal(a.artworks.length,0);
});
test('拒绝工厂方、截掉否定和把报价批准当成印刷授权',()=>{
  for(const c of [make(quote,'From: Factory <sales@factory.example>\n\n'+quote),
    make('print 640 cartons',buyer('For Aspen, do not print 640 cartons before we agree.')),
    make('For Aspen, the quoted price to print 640 cartons is approved.')]){
    const row=c.artworkRead.semanticRows?.[0];
    assert.ok(!row?.fields.approvedQty);
    assert.ok(!row?.fields.bulkStatus||row.fields.bulkStatus.value!=='approved');
  }
});
test('新来信撤回已有放行时，重放旧证据也不能恢复授权',()=>{
  const c=make(quote,buyer(quote),[buyer('For Aspen, stop the entire print run until I confirm.')]);
  assert.ok(!c.artworkRead.semanticRows[0].fields.approvedQty);
});
test('数字存在也不能拿整单订数冒充首批放行',()=>{
  const q='For Aspen, out of the 1,000 cartons on order, print just 160 now.';
  const c=createCase('部分许可',[{text:buyer(q)}]);
  const rows=readSemanticEvents([{sku:'Aspen',sources:[{mail:1,quote:q}],events:[
    ev('bulkStatus','partial'),ev('approvedQty',1000,{numberText:'1,000',numberRoleQuote:'out of the 1,000 cartons on order'})]}]);
  const r=checkedArtworkRead(c.mails,{semanticRows:rows}).semanticRows[0];
  assert.ok(!r.fields.approvedQty);assert.ok(r.review.length);
});
test('业务快照可重开，篡改的业务字段会被拒绝，并能对比交接版本',()=>{
  const c=make(),a=reviewCase(c),first=registerHandoff(c,a,'车间');
  const good=readArchive(exportArchive(c));assert.equal(good.handoffs.length,1);
  assert.equal(compareHandoff(first,c,a).semanticChanges.length,0);
  const modified=JSON.parse(exportArchive(c));
  modified.order.artworkRead.semanticRows[0].fields.approvedQty.value=9000;
  assert.throws(()=>readArchive(JSON.stringify(modified)),/分款业务/);
});
