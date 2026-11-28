import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,composeReply,composeHandover} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {reviewProducts,decideField,currentDecisions,reviewedText,saveAlias} from '../public/field-review.js';
import {exportArchive,readArchive} from '../public/store.js';
import {outputs} from '../public/views.js';
import {registerHandoff,compareHandoff} from '../public/handoffs.js';
import {reviewPanel} from '../public/review-panel.js';
import {reviewException,deepSeekBase,approvedModel} from '../lib/providers.mjs';
import {extractMail} from '../public/extract.js';
const first='The Juniper tray (JT-44) is on our order.';
const act='Please post the three existing samples to our Benelux team.';
const src={mail:2,quote:act},owner={mail:1,quote:first};
function demo(){
 const c=createCase('审核测试',[first,act].map(text=>({text:'From: Buyer\n\n'+text})));
 c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Juniper tray',aliases:['JT-44'],events:[
  {field:'sampleAction',value:'send_existing',evidence:src,ownerEvidence:owner},{field:'sampleSendQty',value:3,evidence:src,ownerEvidence:owner},
  {field:'sampleDestination',value:'our Benelux team',evidence:src,ownerEvidence:owner},
  {field:'approvedQty',value:900,evidence:{mail:2,quote:'invented release for 900'},ownerEvidence:owner}]}]});c.reviewWorkflow=true;return c;
}
test('审核桌保留未核实值、真实跨信证据和具体问题；三端执行稿隔离未签核数量',()=>{
 const c=demo(),row=reviewProducts(c)[0],a=reviewCase(c);
 assert.equal(row.id,'jt-44');assert.equal(row.fields.get('approvedQty').status,'quote_missing');
 assert.deepEqual(row.fields.get('sampleAction').located.map(x=>x.mail),[2,1]);
 assert.match(reviewPanel(c),/900/);assert.match(reviewPanel(c),/Benelux/);
 for(const t of [composeReply(c,a,new Set()),composeHandover(c,a),outputs(c,a,{excluded:new Set()}).match(/<section class="panel production-slip"[\s\S]*?<\/section>/)[0]])assert.doesNotMatch(t,/900|Benelux/);
});
test('人工修正、拒绝和撤回分别持久化；寄样签核不能解除大货限制，新信使原签核失效',()=>{
 const c=demo(),row=reviewProducts(c)[0];
 decideField(c,row.id,'sampleAction','accept',null,src,'核实已有样');decideField(c,row.id,'sampleSendQty','correct',2,src,'经办人确认只寄两件');
 decideField(c,row.id,'approvedQty','reject',null,src,'该句仅涉及样品');assert.doesNotMatch(reviewedText(c),/已签核寄样/);
 decideField(c,row.id,'sampleDestination','accept',null,src,'核对收件人');
 assert.match(reviewedText(c),/已签核寄样 · 2/);assert.match(reviewedText(c,'en'),/Signed sample dispatch: 2/);assert.match(reviewedText(c),/暂不排印/);
 const h=registerHandoff(c,reviewCase(c),'换班');const restored=readArchive(exportArchive(c));
 assert.equal(currentDecisions(restored,reviewProducts(restored)[0]).size,4);
 decideField(c,row.id,'sampleSendQty','reject',null,src,'撤回寄件');assert.doesNotMatch(reviewedText(c),/已签核寄样/);
 assert.ok(compareHandoff(h,c,reviewCase(c)).semanticChanges.length);
 restored.mails.push(extractMail('Do not ship them.','更正',crypto.randomUUID()));assert.doesNotMatch(reviewedText(restored),/已签核寄样/);
});
test('简称映射限本单，无法找到买家证据时不能签核',()=>{
 const c=demo(),row=reviewProducts(c)[0];saveAlias(c,'Juniper',row.product);
 assert.equal(readArchive(exportArchive(c)).productLinks[0].product,row.product);
 assert.throws(()=>decideField(c,row.id,'approvedQty','accept',null,{mail:1,quote:'not real'},'核对'),/原句/);
});
test('仅针对一个异常字段复核，须返回真实证据，结果不包含任何签核',async()=>{
 const opts={config:{cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'test'},request:async()=>Response.json({model:approvedModel,choices:[{finish_reason:'stop',message:{content:JSON.stringify({advice:'请核对收件班组',sources:[{mail:1,quote:act}]})}}]})};
 const advice=await reviewException([act],{sku:'Juniper',field:'sampleDestination',value:'team'},opts);
 assert.ok(advice.advice.includes(act));assert.equal(advice.confirmedValue,undefined);
 await assert.rejects(reviewException([first],{sku:'Juniper',field:'sampleDestination',value:'team'},opts),/原句/);
});
test('重名模型行合并，分运与留存两种去向可见，扩展字段和代码形式的文件名保留',()=>{
 const c=demo(),name='Juniper tray',aliases=['JT-44'];
 const item=(field,value)=>({field,value,evidence:src,ownerEvidence:owner});
 c.artworkRead=checkedArtworkRead(c.mails,{lines:[{sku:'Juniper tray (JT-44)',active:'SignedA.pdf',scope:'sample',currentEvidence:owner}],
   semanticRows:[{sku:name,aliases,events:[item('sampleDestination','west office'),item('retentionNote','subject to lot check')]},
   {sku:name,aliases,events:[item('sampleDestination','sample room')]}]});
 const model=reviewProducts(c),ui=reviewPanel(c);
 assert.equal(model.length,1);assert.equal(model[0].fields.get('sampleDestination').status,'multiple');
 for(const v of ['west office','sample room','SignedA.pdf','仅作样品或试样','subject to lot check'])assert.ok(ui.includes(v));
 assert.doesNotMatch(reviewedText(c),/west office|SignedA/);
 assert.equal(reviewPanel(readArchive(exportArchive(c))),ui);
});
