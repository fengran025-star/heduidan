import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeOrderJSON} from '../lib/order-json.mjs';
import {readArtwork,approvedModel,deepSeekBase} from '../lib/providers.mjs';
import {checkedArtworkRead} from '../public/artwork.js';
import {createCase} from '../public/reconcile.js';
import {reviewProducts,reviewedText} from '../public/field-review.js';
const config={cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'unit'};
const mail='From: Buyer\n\nFor Maple, the order is for 2,500 cartons. The first batch size is still pending. Prepare two folded samples.';
const envelope=(content,finish_reason='stop')=>Response.json({model:approvedModel,choices:[{finish_reason,message:{content}}]});
test('结构字符可恢复，同时保持逐字原句、数量和其他字符串不变',()=>{
 const q='A comma, a brace }, and the phrase "release 4" stay in this literal.';
 const good={lines:[],semanticRows:[{sku:'Maple',sources:[{mail:1,quote:q}],events:[]}]};
 const json=JSON.stringify(good);
 for(const broken of [json.replace('"quote":','","quote":'),json.replace(/\]\}$/,'],}'),'\uFEFF```json\n'+json+'\n```']){
  assert.deepEqual(decodeOrderJSON(broken).data,good);
 }
 assert.equal(decodeOrderJSON(json.slice(0,-5)),null);
 assert.equal(decodeOrderJSON('{"semanticRows":[{"sku":"Maple","events":{}}]}'),null);
});
test('空白、语法损坏、结构错误与截断只重试一次，保持原始邮件和指定模型',async()=>{
 for(const first of [envelope('  '),envelope('{"bad":}'),envelope('{"semanticRows":"oops"}'),envelope('','length')]){
  const requests=[];
  const result=await readArtwork([mail],{config,request:async(url,init)=>{
   assert.equal(url,deepSeekBase+'/chat/completions');const b=JSON.parse(init.body);requests.push(b);
   return requests.length===1?first:envelope('{"lines":[],"semanticRows":[]}');
  }});
  assert.equal(requests.length,2);assert.equal(result.readingRecovery.attempts,2);
  assert.deepEqual(requests[0].messages[1],requests[1].messages[1]);assert.equal(requests[1].model,approvedModel);
 }
});
test('两次结构损坏只返回追问与证据，不会凭订数批准大货或实物寄送',async()=>{
 let n=0;const raw=await readArtwork([mail],{config,request:async()=>{n++;return envelope('{bad');}});
 assert.equal(n,2);assert.equal(raw.state,'review');assert.equal(raw.model,undefined);
 const c=createCase('故障单',[{text:mail}]);c.artworkRead=checkedArtworkRead(c.mails,raw);const rows=reviewProducts(c);
 assert.equal(rows.length,1);assert.ok(rows[0].fields.get('bulkQuestion').value.includes('多少'));
 assert.match(reviewedText(c),/暂不排印/);assert.match(reviewedText(c),/未放行实物寄送/);
});
test('认证出错不重复请求，已给首批上限时不加缺量追问',async()=>{
 let count=0;await assert.rejects(readArtwork([mail],{config,request:async()=>{count++;return new Response('',{status:401});}}),/未授权/);assert.equal(count,1);
 const text='For Maple, print a first batch of 300 cartons.';const evidence={mail:1,quote:text};
 const base=[{field:'bulkStatus',value:'partial',evidence,ownerEvidence:evidence}];
 function question(events){const c=createCase('开发例',[{text:'From: Buyer\n\n'+text}]);c.artworkRead=checkedArtworkRead(c.mails,{semanticRows:[{sku:'Maple',events}]});return reviewProducts(c)[0].fields.has('bulkQuestion');}
 assert.ok(question(base));assert.ok(!question([...base,{field:'approvedQty',value:300,evidence,ownerEvidence:evidence}]));
});
