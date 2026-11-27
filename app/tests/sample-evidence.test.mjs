import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedArtworkRead} from '../public/artwork.js';
import {createCase,reviewCase} from '../public/reconcile.js';
import {artworkView} from '../public/artwork-view.js';
import {outputs} from '../public/views.js';
import {sampleSummary} from '../public/sample-work.js';
import {exportArchive,readArchive} from '../public/store.js';
import {sourceParts} from '../public/extract.js';

const heading='For Cedar Tray, the bulk run stays on hold.';
const ship='Please courier two folded samples to our office.';
const other='For Ash Tray, do not send physical samples.';
const body=heading+' '+ship+'\n\n'+other;
const read=(text=body)=>createCase('分款核验',[{text}]);
const ref=(quote,mail=1)=>({mail,quote});
const item=(sku,owner,action)=>({sku,ownerEvidence:ref(owner),evidence:ref(action)});
const valid=[item('Cedar Tray',heading,ship),item('Ash Tray',other,other)];
const checked=(c,items)=>checkedArtworkRead(c.mails,{lines:[],sampleInstructions:items});

test('没有识别到寄送时回信询问寄送安排，只有明确暂停才告诉工厂先不寄',()=>{
  const work={kind:'physical',quantity:2,make:true,send:false};
  assert.match(sampleSummary(work,'en'),/confirm how to handle delivery/);
  assert.match(sampleSummary(work),/核对原信/);
  assert.match(sampleSummary({...work,deliveryHeld:true},'en'),/Dispatch remains on hold/);
});

test('邮件头的发信日期不会被当作买家交期，正文的实际交期仍可核对',()=>{
  const text='From: Buyer\nDate: Tue, 19 May 2026 09:42:00 +0100\nSubject: Delivery\n\nPlease deliver the cartons by 2 June 2026.';
  assert.deepEqual(sourceParts(text).map(v=>v.quote),['Please deliver the cartons by 2 June 2026.']);
  assert.equal(sourceParts('Date: 2 June 2026\n\nThis is the agreed dispatch date.')[0].quote,'Date: 2 June 2026');
});

test('没有图稿名时，模型样品指令必须逐款回到买家原信，导出重开后仍可复核',()=>{
  const c=read(),result=checked(c,valid);
  assert.deepEqual(result.lines,[]);
  assert.deepEqual(result.sampleInstructions,valid);
  c.artworkRead=result;
  const archive=exportArchive(c),restored=readArchive(archive);
  assert.deepEqual(restored.artworkRead.sampleInstructions,valid);
  const damaged=JSON.parse(archive);
  damaged.order.artworkRead.sampleInstructions[0].evidence.quote='Please courier four samples to our office.';
  assert.throws(()=>readArchive(JSON.stringify(damaged)),/分款样品指令/);
});

test('无图稿时页面显示买家原句入口与真实来源，工厂交接卡可打印两款与寄送依据',()=>{
  const c=read(),state={artworkBusy:new Set(),status:{ai:{available:true}}};
  assert.doesNotMatch(artworkView(c,reviewCase(c),state),/DeepSeek 联读 · 买家样品原句已核对/);
  c.artworkRead=checked(c,valid);
  const a=reviewCase(c),html=artworkView(c,a,state);
  assert.match(html,/DeepSeek 联读 · 买家样品原句已核对/);
  assert.match(html,/data-sample-line="v:cedar tray"/);
  assert.match(html,/data-sample-line="v:ash tray"/);
  assert.ok(html.includes('data-a="source"')&&html.includes(ship));
  const preview=outputs(c,a,{excluded:new Set()}).split('class="twocol"')[0];
  assert.ok([ship,'Cedar Tray','Ash Tray','打印 / 存为 PDF'].every(s=>preview.includes(s)));
  assert.deepEqual(a.artworks,[]);
});

test('别款、跨段、假款名、截掉否定或前提、工厂来信和引用旧信都不能当成本款收件许可',()=>{
  assert.equal(checked(read(),[item('Cedar Tray',heading,other)]).sampleInstructions,undefined);
  assert.equal(checked(read(),[item('Spruce Tray',heading,ship)]).sampleInstructions,undefined);
  const sameParagraph=heading+' '+other;
  assert.equal(checked(read(sameParagraph),[item('Cedar Tray',heading,other)]).sampleInstructions,undefined);
  const conditional='Only after we confirm, please courier two folded samples.';
  assert.equal(checked(read(heading+' '+conditional),[item('Cedar Tray',heading,'please courier two folded samples.')]).sampleInstructions,undefined);
  const negated='Do not courier two folded samples.';
  assert.equal(checked(read(heading+' '+negated),[item('Cedar Tray',heading,'courier two folded samples.')]).sampleInstructions,undefined);
  assert.equal(checked(read('From: Factory <sales@factory.example>\n\n'+body),valid).sampleInstructions,undefined);
  assert.equal(checked(read('Please wait.\n\n-----Original Message-----\n'+body),valid).sampleInstructions,undefined);
});
