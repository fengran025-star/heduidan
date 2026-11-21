import test from 'node:test';
import assert from 'node:assert/strict';
import {examples} from '../public/catalog.js';
import {extractMail} from '../public/extract.js';
import {reviewCase,createCase,manualDecision,composeHandover,composeReply,safeProposal} from '../public/reconcile.js';
const make=(...text)=>createCase('测试',text.map((t,i)=>({label:'来信 '+(i+1),text:t})));
const val=(a,k)=>a.byKey[k]?.value||'';
const has=(a,k)=>a.issues.some(i=>i.id===k);
test('原创演示的改数冲突、原句与工厂交接',()=>{
  const e=examples[0],c=createCase(e.name,e.mails),a=reviewCase(c);
  assert.equal(a.total,'1000');assert.equal(a.sum,1100);assert.ok(has(a,'sum'));
  assert.equal(a.byKey['v:sand'].old.value,'400');
  assert.match(composeHandover(c,a),/待核.*沙色款.*500/);
  assert.match(composeReply(c,a,new Set(['sum'])),/1,100.*1,000/);
  for(const m of c.mails)for(const f of m.facts)assert.equal(m.text.slice(f.start,f.end),f.quote);
});
test('单款完整单和出厂到货两个阶段',()=>{
  const a=reviewCase(createCase('one',examples[2].mails));assert.equal(a.issues.length,0);
  assert.equal(val(a,'dispatch'),'10 December');assert.equal(val(a,'delivery'),'18 December');
});
test('数量缺失时不把报价梯度、历史数量或样品数变成总数',()=>{
  const a=reviewCase(make('Our last order was 8,000 cartons. Please quote price breaks at 900 and 2,000 pieces. We need 12 samples. If approved we might order 3,300 cartons.'));
  assert.equal(a.total,'');assert.ok(has(a,'total'));
});
test('款数已知而分配未全时仅展示余额',()=>{
  const a=reviewCase(make('Please quote 1,300 cartons across three designs. Blue: 500 cartons.'));
  assert.equal(a.total,'1300');assert.equal(a.variants.length,1);assert.ok(has(a,'split'));assert.ok(!has(a,'sum'));assert.match(a.issues.find(i=>i.id==='split').detail,/800/);
});
test('三款完整表的不足分配是可复现的冲突',()=>{
  const a=reviewCase(make('We need 1,200 folding cartons in total across three designs: 300 Pearl, 400 Mint and 450 Coral.'));
  assert.equal(a.sum,1150);assert.ok(has(a,'sum'));assert.match(a.issues.find(i=>i.id==='sum').detail,/-50/);
});
test('模糊时间不变成承诺，英美两义日期保留两项待核',()=>{
  const a=reviewCase(make('We need them by 08/09/2027 with no delivery stage or date format marked.'));
  assert.equal(val(a,'delivery'),'');assert.equal(val(a,'date'),'08/09/2027');assert.ok(has(a,'date'));assert.ok(has(a,'format-date'));
});
test('明确回信解释旧日期，不推断年份',()=>{
  const a=reviewCase(make('We need them by 7 November.','Please deliver by 7 November.'));
  assert.equal(val(a,'delivery'),'7 November');assert.ok(!has(a,'date'));
});
test('内外径分别保留，公英制等值不形成变更',()=>{
  const a=reviewCase(make('Inside size is 2 x 1 x 3 in.','Internal dimensions: 50.8 x 25.4 x 76.2 mm.','Outside dimensions: 55 x 30 x 81 mm.'));
  assert.equal(a.byKey.sizeInner.status,'clear');assert.equal(val(a,'sizeOuter'),'55 × 30 × 81 mm');
});
test('物品尺寸与成品尺寸分开，缺单位单独追问',()=>{
  const a=reviewCase(make('The bottle measures 50 x 25 x 40 mm. The drawing reads 55 x 30 x 45.'));
  assert.equal(val(a,'productSize'),'50 × 25 × 40 mm');assert.ok(has(a,'unit-size'));assert.ok(has(a,'basis'));
});
test('撤销授权和引用旧 PO 不会复活失效分款',()=>{
  const c=make('We need 1,000 cartons in total across three designs: 500 Blue, 300 Mint and 200 Sand.','Cancel Sand completely. Please withdraw prior approval for Mint and the total run.\n> Please quote 1,000 cartons in total.');
  const a=reviewCase(c);assert.equal(a.total,'');assert.equal(val(a,'v:sand'),'0');assert.equal(a.byKey['v:mint'].status,'withdrawn');assert.equal(a.byKey['v:sand'].status,'cancelled');
  assert.match(composeHandover(c,a),/已撤回.*订单总量/);
});
test('计数单位 dozen 随证据换算',()=>{
  const a=reviewCase(make('We need 12 dozen folding cartons altogether, split 8 dozen Gold and 4 dozen Silver.'));
  assert.equal(a.total,'144');assert.equal(val(a,'v:gold'),'96');assert.equal(a.sum,144);
});
test('订量不从交货日期、每箱装量和金额推导',()=>{
  const a=reviewCase(make('Each master case holds 48 cartons. Unit price is $0.55. The artwork is due to our designer on 16 June 2027.'));
  assert.equal(a.total,'');assert.equal(val(a,'delivery'),'');assert.equal(val(a,'artworkDate'),'16 June 2027');
});
test('同一当前文件出现多份互斥规格，要保留候选',()=>{
  const a=reviewCase(make('Outside size is 80 x 40 x 20 mm. Outside size is 80 x 44 x 20 mm. No foil on the lid. Apply silver foil to the lid.'));
  assert.ok(has(a,'rev-sizeOuter'));assert.ok(has(a,'rev-lidFoil'));assert.equal(a.byKey.sizeOuter.history.length,2);
});
test('人工签核具备依据，可撤回，新来信需要重新核对',()=>{
  const c=make(...examples[0].mails.map(m=>m.text));assert.throws(()=>manualDecision(c,'total','1100',''));
  manualDecision(c,'total','1100','买家确认总数 1100');let a=reviewCase(c);assert.ok(!has(a,'sum'));assert.equal(a.byKey.total.status,'manual');
  c.decisions.pop();assert.ok(has(reviewCase(c),'sum'));manualDecision(c,'total','1100','再次核实');
  c.mails.push(extractMail('Use a revised total of 1,200 cartons.','来信 3','next'));
  a=reviewCase(c);assert.equal(a.total,'1200');assert.ok(a.byKey.total.stale);
});
test('模型候选须有真实原句、数值且不采信旧值/条件数',()=>{
  const msg='Change the sand version from 400 to 500. If approved, we may need 900 cartons.';
  assert.equal(safeProposal(msg,{key:'v:sand',value:'400',quote:'Change the sand version from 400 to 500.'}),null);
  assert.equal(safeProposal(msg,{key:'v:sand',value:'501',quote:'sand version from 400 to 500'}),null);
  assert.equal(safeProposal(msg,{key:'total',value:'900',quote:'900 cartons'}),null);
  assert.ok(safeProposal(msg,{key:'v:sand',value:'500',quote:'sand version from 400 to 500'}));
  assert.equal(safeProposal(msg,{key:'total',value:'500',quote:'made up'}),null);
});
test('模型提议只有人工采纳后才进入当前单据',()=>{
  const c=make('The entire run amounts to 840 cartons.'),m=c.mails[0];
  const f=safeProposal(m.text,{key:'total',value:'840',quote:m.text});assert.ok(f);m.proposals=[f];
  assert.equal(reviewCase(c).total,'');m.accepted=[f.id];assert.equal(reviewCase(c).total,'840');m.accepted=[];assert.equal(reviewCase(c).total,'');
});
test('空单与未勾选追问不会输出虚假的已完成状态',()=>{
  const c=make('A possible packaging enquiry.'),a=reviewCase(c);
  assert.match(composeReply(c,a,new Set()),/reviewing the remaining/);assert.match(composeHandover(c,a),/待复核/);
});
