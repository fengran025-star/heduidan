import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,composeHandover,safeProposal} from '../public/reconcile.js';
import {examples} from '../public/catalog.js';

const initial='We need 840 folding cartons in total. Two designs. Split: 480 Rose and 360 Navy. Internal dimensions: 145 x 70 x 35 mm. Delivery by 17 December 2026.';
const make=(...messages)=>createCase('独审回归',messages.map((text,i)=>({text,label:'第 '+(i+1)+' 封'})));
test('分款标题不会变成虚构的款名',()=>{
  const a=reviewCase(make(initial));
  assert.deepEqual(a.variants.map(r=>r.key).sort(),['v:navy','v:rose']);assert.equal(a.sum,840);assert.equal(a.issues.length,0);
});
test('撤单与暂停阻止继续执行，保留历史到交接',()=>{
  for(const text of ['Please cancel the entire order. Do not print any cartons.','Please put this order on hold until we release the artwork.']){
    const c=make(initial,text),a=reviewCase(c);assert.ok(a.production);assert.equal(a.issues[0].id,'production');
    assert.match(composeHandover(c,a),/历史规格，停止执行.*840/);assert.ok(!composeHandover(c,a).includes('[原文明确]'));
  }
});
test('解除暂停需明确复工指令，已撤销订单需重新下达数量',()=>{
  const hold='Please pause production.',cancel='Please cancel the entire order.';
  assert.ok(reviewCase(make(initial,hold,'Please resume production after we approve the artwork.')).production);
  assert.equal(reviewCase(make(initial,hold,'Please resume production.')).production,null);
  assert.equal(reviewCase(make(initial,cancel,'Please resume production.')).production.action,'reauthorize');
  assert.equal(reviewCase(make(initial,cancel,'Please resume production. Total: 840 cartons.')).production,null);
  const a=reviewCase(make(initial,'If we cancel Navy, we might need fewer boxes.'));assert.equal(a.byKey['v:navy'].value,'360');
});
test('关键修订无法读取时拦截旧总量，样品与量产分开',()=>{
  const c=make(initial,'The revised total is 1.2k cartons.'),a=reviewCase(c);
  assert.ok(a.issues.some(i=>i.id.startsWith('unparsed-')));assert.match(composeHandover(c,a),/\[待核\] 订单总量/);
  const b=reviewCase(make(initial,'For this order we now need 900 cartons in total plus 3 white samples.'));
  assert.equal(b.total,'900');assert.equal(b.byKey['v:white'],undefined);assert.ok(b.issues.length);
});
test('历法与出厂到货顺序',()=>{
  assert.ok(reviewCase(make(initial.replace('Delivery by 17 December 2026.','Please ship by 20 December 2026 and deliver by 17 December 2026.'))).issues.some(i=>i.id==='sequence'));
  assert.ok(reviewCase(make(initial.replace('17 December 2026','31 February 2027'))).issues.some(i=>i.id==='invalid-delivery'));
  assert.equal(reviewCase(make(initial.replace('17 December 2026','29 February 2028'))).issues.length,0);
});
test('模型数字须对应数量角色、正确 SKU 和尺寸单位与轴序',()=>{
  function fact(text,key,value){return safeProposal(text,{key,value,quote:text});}
  assert.equal(fact('Use 340 gsm FBB for all cartons.','total','340'),null);
  assert.equal(fact('Two designs: 480 Rose and 360 Navy.','v:navy','480'),null);
  assert.equal(fact('External dimensions 72 x 40 x 30 mm.','size','72 x 40 x 30 cm'),null);
  assert.equal(fact('External dimensions 72 x 40 x 30 mm.','size','72 x 30 x 40 mm'),null);
  assert.ok(fact('External dimensions 72 x 40 x 30 mm.','size','72 x 40 x 30 mm'));
  assert.ok(fact('The entire run amounts to 840 cartons.','total','840'));
});
test('预录样例校验与真实引文重新解析一致',()=>{
  const example=examples.find(e=>e.id==='semantic'),c=createCase(example.name,example.mails,example.id),m=c.mails[0];
  assert.equal(m.ai.model,'deepseek-flash');assert.equal(m.ai.mode,'remote');
  assert.deepEqual(Object.fromEntries(m.proposals.map(f=>[f.key,f.value])),{count:'2','v:tide':'350','v:dune':'650',total:'1000',delivery:'16 July',finish:'soft-touch lamination'});
  for(const f of m.proposals)assert.equal(m.text.slice(f.start,f.end),f.quote);
  const total=m.proposals.find(f=>f.key==='total');assert.ok(total);assert.equal(reviewCase(c).total,'');m.accepted.push(total.id);
  assert.equal(reviewCase(c).total,'1000');assert.match(composeHandover(c,reviewCase(c)),/1,000 只/);
});

test('多种撤单、采购单、等待及疑问表达都需要停工或确认',()=>{
  const cases=new Map([
    ['Please cancel PO 74782 effective immediately.','cancel'],['We are cancelling this purchase order.','cancel'],
    ['The buyer has cancelled the order.','cancel'],['Please hold off on production until we send a replacement PO.','hold'],
    ['Could you cancel this order?','verifyStop'],['Do not cancel this order.',null],
    ['The previous order was cancelled.',null],['Cancel Navy for this order.',null]
  ]);
  for(const [s,action] of cases){const a=reviewCase(make(initial,s));assert.equal(a.production?.action||null,action,s);}
});
test('跟单员可见需复核的单款、文字改数与等值日期',()=>{
  const c=make(initial,'Please do not make 360 Navy yet. The buyer is checking the allocation.');
  const a=reviewCase(c);assert.ok(a.affected.has('v:navy'));assert.ok(!a.affected.has('v:rose'));assert.match(composeHandover(c,a),/\[待核\] 海军蓝款/);
  const word=make(initial,'We now need twelve hundred cartons in total.');assert.match(composeHandover(word,reviewCase(word)),/\[待核\] 订单总量/);
  const iso=reviewCase(make(initial,'Delivery by 2026-12-17.'));assert.ok(!iso.issues.some(i=>i.id==='rev-delivery'));
  assert.match(composeHandover(make(initial),reviewCase(make(initial))),/\[未提供\] 纸材/);
});
test('数量语义约束保留真实的英文新说法',()=>{
  const q='The production run comes to 936 folding cartons.';
  assert.ok(safeProposal(q,{key:'total',value:'936',quote:'936 folding cartons'}));
});
