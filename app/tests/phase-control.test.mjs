import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,safeModelCheck,composeReply,composeHandover,nextFactoryAction} from '../public/reconcile.js';
import {registerHandoff,changeNotice} from '../public/handoffs.js';
import {extractMail} from '../public/extract.js';
import {exportArchive,readArchive} from '../public/store.js';

const initial='Order total: 830 folding cartons. Two designs: 510 Cloud and 320 Tide. Internal dimensions 84 x 54 x 33 mm. Deliver by 12 July 2027.';
const order=(...texts)=>createCase('试排产',texts.map(text=>({text})));
function outputs(c) {
  const a=reviewCase(c);
  return {a,cn:composeHandover(c,a).split('原句与改版记录')[0],en:composeReply(c,a,new Set(a.issues.map(i=>i.id)))};
}

test('报价批准与正式生产工单分开记录，两端当前动作保留工单限制',()=>{
  const c=order(initial,'The revised quote is approved. The printer must wait for a separate production ticket from our sourcing team. That ticket is still in draft.');
  const {a,cn,en}=outputs(c);assert.equal(a.total,'830');assert.ok(a.production);assert.match(cn,/separate production ticket/);assert.match(en,/separate production ticket/);
});
test('已准印的订单可以暂缓发运，后发运放行也传递至工厂改版通知',()=>{
  const c=order(initial,'The artwork is approved. You can go to press now. Hold dispatch until I send the delivery labels.');
  const {a,cn,en}=outputs(c);assert.ok(a.wholeRelease);assert.equal(a.production,null);assert.ok(a.dispatchHold);
  assert.match(nextFactoryAction(a),/印刷.*发运暂缓/);assert.match(cn,/delivery labels/);assert.match(en,/shipping instruction/);
  const saved=registerHandoff(c,a,'物流');c.mails.push(extractMail('The delivery labels are enclosed. You may dispatch the cartons now.','发货通知',crypto.randomUUID()));
  const final=reviewCase(c);assert.equal(final.dispatchHold,null);assert.ok(final.dispatchRelease);assert.match(changeNotice(saved,c,final),/发运放行/);
});
test('上一封整单等待后仅放行一款，样品和机位的许可单独保留',()=>{
  const c=order(initial,'Keep both print runs on hold until we give you permission for each design.',
    'Cloud is released for printing. For Tide please keep the press booking; we have only signed off its sample, and bulk permission will follow separately.');
  const {a,cn,en}=outputs(c);assert.equal(a.production,null);assert.deepEqual([...a.lineReleases.keys()],['v:cloud']);assert.deepEqual([...a.lineHolds.keys()],['v:tide']);
  assert.ok(a.samplePermissions.has('v:tide'));assert.ok(a.reservations.has('v:tide'));assert.ok(!a.issues.some(i=>i.id.startsWith('unread-')));
  assert.match(cn,/TIDE.*暂停|暂停.*TIDE/);assert.match(en,/print release for cloud/i);assert.match(en,/press booking/);
  assert.deepEqual([...reviewCase(readArchive(exportArchive(c))).lineHolds.keys()],['v:tide']);
});
test('多款共存时保留两只白样原句并追问款名，明确指定可做，整单撤单关闭两类记录',()=>{
  const instruction='Make 2 unprinted samples for the fitting and send them over.';
  const hold='The 830-carton production run can start only after my written approval.';
  for(const named of [false,true]){
    const c=order(initial,(named?'For Cloud, please make 2 unprinted samples for the fitting and send them over.':instruction)+' '+hold);
    const {a,cn,en}=outputs(c);
    assert.ok(a.production);
    if(named){
      assert.deepEqual([...a.samplePermissions.keys()],['v:cloud']);
      assert.equal(a.samplePermissions.get('v:cloud').work.quantity,2);
    }else{
      assert.equal(a.samplePermissions.size,0);
      assert.equal(a.unassignedSampleEvidence[0].quote,instruction);
      assert.match(cn,/待核款号.*2 unprinted/);
      assert.match(en,/which product.*2 unprinted/i);
    }
    c.mails.push(extractMail('Cancel the entire purchase order including all samples.','撤单',crypto.randomUUID()));
    const now=reviewCase(c);
    assert.equal(now.production.action,'cancel');
    assert.equal(now.samplePermissions.size,0);
    assert.equal(now.unassignedSampleEvidence.length,0);
  }
});
test('有出处的正常通知与分档询价不会仅因模型提醒而冻结已定字段',()=>{
  for(const quote of ['Our freight agent will collect on 14 July.','The press ticket otherwise stands.','Please send the dummies on 7 July.','For a costing exercise only, price breaks at 1,200 and 1,500 cartons would help.']){
    const c=order(initial+' '+quote),m=c.mails[0],quoted=safeModelCheck(m.text,{scope:'order',quote});assert.equal(quoted.impact,'note');
    const before=reviewCase(c);m.checks=[quoted];const after=reviewCase(c);assert.equal(after.production,null);assert.deepEqual(after.issues.map(i=>i.id),before.issues.map(i=>i.id));assert.match(outputs(c).cn,/830/);
  }
});
test('数字冲突提醒针对已有差额，盒子尚缺尺寸保留已有内装物测量',()=>{
  const q='Please reconcile those numbers before the next proof.',c=order('Order total: 810 cartons. Two designs: 510 Cloud and 320 Tide. The bottle measures 84 x 52 x 35 mm. Deliver by 12 July 2027. '+q);
  const m=c.mails[0];m.checks=[safeModelCheck(m.text,{scope:'quantity',quote:q})];const a=reviewCase(c);
  assert.equal(a.issues.find(i=>i.id==='sum')?.modelProofs.length,1);assert.ok(!a.affected.has('count'));assert.ok(a.byKey.productSize.value);assert.ok(!a.affected.has('productSize'));assert.ok(a.issues.some(i=>i.id==='size'));
});
test('分款原已配足后减一款，差额要回问新总数，沿用款仍明确',()=>{
  const c=order('Retail print quantities: Drift 1,200 boxes and Vale 900 boxes. Both are production. That is 2,100 boxes on the PO.',
    'Please amend just the Vale line to 650 boxes. The Drift line stays as booked.');
  const {a,cn,en}=outputs(c);assert.equal(a.sum,1850);assert.equal(a.total,'2100');
  const problem=a.issues.find(i=>i.id==='sum');assert.ok(problem);assert.ok(!a.issues.some(i=>i.id==='split'));
  assert.ok(!a.affected.has('v:drift'));assert.ok(a.affected.has('total'));assert.ok(cn.includes('改款前已全部分配'));assert.match(en,/1,850/);
});

test('无条件的简短开印指令须有本封印刷语境和已知款，待印款机位可以保留',()=>{
  const c=order(initial,'Cloud can run. Do not put Tide on press because of its barcode. The production slot for Tide may stay booked.');
  const {a,cn,en}=outputs(c);assert.ok(a.lineReleases.has('v:cloud'));assert.ok(a.lineHolds.has('v:tide'));assert.ok(a.reservations.has('v:tide'));
  assert.match(cn,/保留|机位/);assert.match(en,/release for cloud/);
  assert.equal(reviewCase(order(initial,'Cloud can run if the ink gets wet.')).lineReleases.size,0);
  const unknown=reviewCase(order(initial,'Florist can run. Keep Tide off press.'));
  assert.equal(unknown.lineReleases.size,0);assert.ok(!unknown.byKey['v:florist']);
});
test('接受计价和询问小批运费均不会改写订数或生产许可',()=>{
  const c=order(initial,'We accept your quoted rate for the cartons. The print release is still awaiting our director.');
  const {a,cn,en}=outputs(c);assert.ok(a.commercialApproval);assert.ok(a.production);assert.match(cn,/买家已批准报价/);assert.match(en,/approval of the quotation/);
  const freight=order(initial,'Please release the shipment. Separately, could you give me the freight price for 260 cartons?');
  const x=outputs(freight);assert.equal(x.a.total,'830');assert.ok(x.a.dispatchRelease);assert.ok(x.a.pricing.length);assert.match(x.en,/pricing option/);
});
