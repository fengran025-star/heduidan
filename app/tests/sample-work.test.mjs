import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,composeHandover,composeReply} from '../public/reconcile.js';
import {outputs} from '../public/views.js';

const buyer=text=>'From: June <june@buyer.example>\n\n'+text;
const printer=text=>'From: Factory <press@printer.example>\n\n'+text;
const order=buyer('Please use Granite_A7.pdf for Granite and Amber_R9.pdf for Amber. Our order is for 2,000 Granite cartons and 950 Amber cartons.');
const hold='Hold the Granite print run until our samples have been checked.';
const ship='For Granite, please courier seven folded samples from Granite_A7.pdf on the actual board.';
function read(...messages){
  const c=createCase('分款样品核对',[order,...messages].map((text,i)=>({text,label:'Mail '+(i+1)})));
  const a=reviewCase(c),all=new Set(a.issues.map(i=>i.id));
  return {r:a.artworks.find(x=>x.sku==='Granite'),other:a.artworks.find(x=>x.sku==='Amber'),
    cn:composeHandover(c,a).split('原句与改版记录')[0],en:composeReply(c,a,all),card:outputs(c,a,{excluded:new Set()}).split('slip-proof')[0]};
}
test('寄样与停大货可以前后换序或分封，数量、寄送、稿件同时进入中英交接与打印卡',()=>{
  for(const texts of [[ship+' '+hold],[hold+' '+ship],[ship,hold],[hold,ship]]){
    const {r,other,cn,en,card}=read(...texts.map(buyer));
    assert.equal(r.scope,'sample');assert.equal(r.canHandOff,false);assert.equal(r.sampleWork.quantity,7);
    assert.equal(r.sampleWork.send,true);assert.equal(r.sampleWork.make,false);assert.equal(other.sampleWork,undefined);
    assert.match(cn,/寄送 7 件折叠实物样.*实际纸板/);assert.match(card,/寄送 7 件/);
    assert.match(en,/courier 7 folded physical samples on the actual board/i);
    assert.ok(en.includes('Granite_A7.pdf')&&en.includes('Bulk printing has not been released.'));
  }
});
test('买家准许制作不等于准寄；撤回寄送后不在当前授权栏重发旧的寄送指令',()=>{
  const make='Please prepare and ship four unprinted samples from Granite_A7.pdf for Granite.';
  const stop='For Granite, do not ship the samples until we confirm the delivery address.';
  const {r,en,cn}=read(buyer(make),buyer(stop));
  assert.equal(r.sampleWork.make,true);assert.equal(r.sampleWork.send,false);assert.equal(r.sampleWork.deliveryHeld,true);
  assert.match(en,/prepare 4 physical samples.*Dispatch remains on hold/s);
  assert.ok(!en.includes('Your instruction: “'+make+'”'));assert.match(cn,/4 件实物样.*暂不寄出/);
  assert.ok(!en.includes('we will follow your instruction: “'+make+'”'));
  assert.ok(!cn.split('\n').some(line=>line.includes('大货限制')&&line.includes(make)));
});
test('停止所有样品、仅电子稿和换稿会阻止继续寄旧实物样',()=>{
  const cancel=read(buyer(ship),buyer('Cancel all samples for Granite. Keep its print run on hold.'));
  assert.equal(cancel.r.sampleWork,undefined);assert.doesNotMatch(cancel.en,/We will courier 7/i);
  const digital=read(buyer(ship),buyer('For Granite, please email a digital proof from Granite_A7.pdf instead. No physical samples.'));
  assert.equal(digital.r.sampleWork,undefined);assert.doesNotMatch(digital.en,/We will courier 7/i);
  const revised=read(buyer(ship),buyer('For Granite, replace Granite_A7.pdf with Granite_A8.pdf. Hold production for Granite.'));
  assert.equal(revised.r.active,'Granite_A8.pdf');assert.equal(revised.r.sampleWork,undefined);
});
test('工厂提议、报价、照片和条件句均不能授权实际寄样',()=>{
  for(const mail of [printer('We can courier seven folded samples for Granite. Would that work?'),
    buyer('If our buyer approves, please courier seven folded samples for Granite.'),
    buyer('For Granite, could you send a quote for seven folded samples?'),
    buyer('Please send photos of the seven folded Granite samples.'),
    buyer('Can you confirm whether you can ship the seven folded Granite samples?')]){
    const {r,en,cn}=read(buyer(hold),mail);
    assert.equal(r.sampleWork,undefined);assert.equal(r.canHandOff,false);
    assert.doesNotMatch(en,/We will (?:courier|send|prepare).*physical sample/i);
    assert.doesNotMatch(cn,/寄送 7 件/);
  }
});
test('只寄现有样件无需重新制样，两个款式分别保存各自数量和动作',()=>{
  const {r,other,cn,en}=read(buyer('For Granite, mail us the 6 existing folded samples from Granite_A7.pdf. For Amber, please prepare 2 blank samples from Amber_R9.pdf. Keep both print runs on hold.'));
  assert.ok(r.sampleWork.send&&!r.sampleWork.make);assert.ok(!other.sampleWork.send&&other.sampleWork.make);
  assert.match(en,/send 6 folded physical samples/i);assert.match(en,/prepare 2 physical samples/i);
  assert.match(cn,/制作 2 件实物样，请核对原信中的寄送安排/);
});
test('每个动作只作用于其宾语，报价、样品照片和签认后的设想不承诺制作或寄出',()=>{
  const pics=read(buyer('For Granite, please make two folded samples and send us a photo for review.'));
  assert.equal(pics.r.sampleWork.make,true);assert.equal(pics.r.sampleWork.send,false);
  assert.doesNotMatch(pics.en,/We will prepare and (?:send|courier)/);
  for(const quote of ['For Granite, please make two folded samples only after I sign off on the artwork.',
    'For Granite, please send the sample artwork for approval.','The designer suggested that you could send two Granite samples. No decision has been made yet.']){
    const {r,en}=read(buyer(quote));assert.notEqual(r.scope,'sample');
    assert.doesNotMatch(en,/we have recorded sample work only|We will (?:prepare|send|courier).*physical sample/i);
  }
});
test('单款档案不得把另一款的制样指令挂到本款文件上',()=>{
  const c=createCase('单款档案',[buyer('Use Cedar_R2.pdf for Cedar. We need 500 Cedar cartons.'),buyer('For Maple, please make two folded samples.')].map(text=>({text})));
  const a=reviewCase(c),cedar=a.artworks.find(r=>r.sku==='Cedar');
  assert.ok(cedar&&!cedar.sampleWork);assert.notEqual(cedar.scope,'sample');
  assert.doesNotMatch(composeReply(c,a,new Set()),/For Cedar we have recorded sample work only/);
});
test('买家改样品数仅更新该款已有许可，不把旧数或新数带入大货',()=>{
  const revision='For Granite, change the sample quantity from seven to four.';
  const {r,en,cn}=read(buyer(ship+' '+hold),buyer(revision));
  assert.equal(r.sampleWork.quantity,4);assert.equal(r.canHandOff,false);
  assert.match(en,/courier 4 folded physical samples/);assert.match(cn,/寄送 4 件/);
  assert.ok(en.includes(revision)&&!en.includes('Your instruction: “'+ship+'”'));
  assert.equal(read(buyer(revision)).r.sampleWork,undefined);
});
test('制五件只寄两件按两个数字交接，样品和款名不混淆，被动语序也能保留寄样',()=>{
  const {r,en,cn}=read(buyer('Please make five folded Granite samples using Granite_A7.pdf. Please send only two of those samples.'));
  assert.equal(r.sampleWork.makeQuantity,5);assert.equal(r.sampleWork.sendQuantity,2);
  assert.match(en,/prepare 5 physical samples and send only 2/);assert.match(cn,/准做 5 件实物样，仅寄送其中 2 件/);
  const passive=read(buyer('The Granite print run is on hold. We need four folded Granite samples sent by courier.'));
  assert.equal(passive.r.sampleWork.quantity,4);assert.equal(passive.r.canHandOff,false);
  const done=read(buyer(ship),buyer('We have received the Granite samples. Keep the Granite print run on hold.'));
  assert.equal(done.r.sampleWork,undefined);assert.doesNotMatch(done.en,/We will courier/);
});
test('前句盘点现有样件只提供数量和来源，后句要求寄出才允许发货',()=>{
  const stock='For Granite, the four existing samples from Granite_A7.pdf are ready at your factory.';
  const idle=read(buyer(hold+' '+stock));
  assert.ok(!idle.r.sampleWork);assert.doesNotMatch(idle.cn,/仅准制样 4 件/);
  const {r,cn,en}=read(buyer(hold+' '+stock+' Please send those four to our studio.'));
  assert.equal(r.sampleWork.quantity,4);assert.ok(!r.sampleWork.make&&r.sampleWork.existing);
  assert.match(cn,/现有样件.*无需新制.*买方工作室/);assert.match(en,/without printing more/);
});
test('反对实物样不撤销已明确请求的电子校样，否定句不能作为制作一件的依据',()=>{
  const {r,cn,en,card}=read(buyer('For Granite, please email a PDF proof from Granite_A7.pdf. We do not need a printed sample.'));
  assert.equal(r.scope,'sample');assert.equal(r.sampleMedium,'digital');assert.equal(r.sampleWork,undefined);
  assert.match(card,/仅发电子校样/);assert.doesNotMatch(cn,/仅准制样 1 件/);assert.match(en,/digital PDF proof only/);
});
test('明确样品稿与独立出现的完整款名相符可以建样品行，条件中的候选文件不能自动放行',()=>{
  const c=createCase('短单',[{text:buyer('Please print and post two samples from Copper_V5.pdf. Hold the 800 Copper cartons for now.')}]);
  const a=reviewCase(c),r=a.artworks.find(r=>r.sku==='Copper');
  assert.equal(r?.active,'Copper_V5.pdf');assert.equal(r?.sampleWork?.quantity,2);assert.equal(r?.permit,false);
  const gated=read(buyer('For Granite, if our customer approves the ink, please send two folded samples from Granite_A7.pdf.'));
  assert.ok(!gated.r.sampleWork);assert.doesNotMatch(gated.en,/We will send 2 folded physical/i);
  assert.match(gated.cn,/样品许可待确认/);
});
