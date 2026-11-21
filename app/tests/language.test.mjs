import test from 'node:test';
import assert from 'node:assert/strict';
import {extractRules} from '../public/extract.js';
import {createCase, reviewCase, safeProposal} from '../public/reconcile.js';

function parse(text){
  const parsed=extractRules(text);
  for(const item of [...parsed.facts,...parsed.flags])assert.equal(text.slice(item.start,item.end),item.quote);
  return parsed;
}
const fields=message=>Object.fromEntries(parse(message).facts.map(f=>[f.key,f.value]));
const flags=(message,kind)=>parse(message).flags.filter(f=>f.kind===kind);
const review=(...mails)=>reviewCase(createCase('来信核对',mails.map((text,i)=>({label:'买家邮件 '+(i+1),text}))));

test('数量确认引导语、项目名与尺寸轴不产生新款，签发保留原句',()=>{
  const note='Confirmed: 2,080 folding cartons in total, 930 Lark and 1,150 Stone.';
  assert.deepEqual(fields(note),{total:'2080','v:lark':'930','v:stone':'1150'});
  assert.ok(parse(note).facts.every(f=>f.confirmed));
  assert.deepEqual(fields('The retail run for Project Mica is 960 boxes. Finished inside L x W x H is 71 x 42 x 31 mm.'),
    {total:'960',sizeInner:'71 × 42 × 31 mm'});
  assert.equal(fields('The signed print release now calls for 1,830 boxes.').total,'1830');
});

test('上机限制区分书面签核、样品范围及真正的复产',()=>{
  for(const message of [
    'Printing must wait for the signed proof.',
    'Take the job off the machine until the signed proof arrives.',
    'Leave the presses idle for now.',
    'The bulk run can only begin after you receive our approval.',
    'Once the sample is signed, please resume production.',
    'This order has not been released for print.',
    'Do not run a single carton under this booking.'
  ])assert.equal(flags(message,'production')[0]?.action,'hold',message);
  for(const message of ['For now, you may prepare a plain mock-up only.','Only the white dummies have been approved.']){
    const [flag]=flags(message,'production');
    assert.equal(flag?.action,'hold',message);assert.equal(flag.samplesOnly,true);
  }
  assert.equal(flags('We need three samples for the sales office.','production').length,0);
  assert.equal(flags('Please resume full production.','production')[0]?.action,'resume');
  assert.equal(flags('We have signed the proof. You may now start the bulk run.','production')[0]?.action,'resume');
  assert.equal(flags('We have signed the proof.','production').length,0);
  assert.equal(flags('Production remains blocked until the signed release arrives.','production')[0]?.action,'hold');
  assert.equal(flags('Print clearance for this order is still outstanding pending review of the proof.','production')[0]?.action,'verifyStop');
});

test('单款停印只影响指明的款，账面数与单款放行分别记录',()=>{
  const order='We confirm a total of 940 cartons across two designs: 540 Forest and 400 Birch.';
  const held='Keep Forest off the press until its label is signed off. The 540 for Forest stays on the order.';
  const state=review(order,held);
  assert.equal(state.byKey['v:forest'].value,'540');
  assert.ok(state.lineHolds.has('v:forest'));assert.ok(!state.lineHolds.has('v:birch'));assert.equal(state.production,null);
  assert.equal(review(order,held,'We have released Forest for the press.').lineHolds.size,0);
  assert.deepEqual(flags('The Birch and Forest lines remain on hold.','lineInstruction').map(f=>f.key),['v:birch','v:forest']);
  assert.equal(flags('Only samples are cleared for SKU Forest.','lineInstruction')[0]?.key,'v:forest');
  assert.equal(flags('If we have to pause production for the Birch artwork, what would it cost?','openChange')[0]?.keys[0],'v:birch');
  const mixed=flags('Pause Forest and release Birch for printing.','lineInstruction');
  assert.deepEqual(mixed.map(f=>[f.key,f.action]),[['v:forest','hold'],['v:birch','resume']]);
});

test('撤回当前总数后，替代阶梯报价不进入授权数量',()=>{
  const strike='Cross out the 750 figure from our print ticket.';
  const f=parse(strike).facts.find(f=>f.key==='total');
  assert.equal(f?.value,'');assert.equal(f.withdrawn,true);
  const later='The replacement number has not been signed. For pricing only, could you quote 900 and 1,200?';
  assert.ok(!parse(later).facts.some(f=>f.key==='total'||f.key.startsWith('v:')));
  const a=review('A signed order for 750 boxes.',strike,later);
  assert.equal(a.byKey.total.status,'withdrawn');
});

test('保留签样材料，明确拒用的纸材和金箔不能被模型截成正向规格',()=>{
  const approved='Book 890 cartons in 365 gsm FBB board. That is the signed print spec.';
  const offer='300 gsm kraft was offered as a cheaper option. I can approve the kraft only if the rub test passes.';
  const veto="I won't sign off on the kraft. Keep the signed FBB stock for the run.";
  assert.deepEqual(parse(approved).facts.filter(f=>f.confirmed).map(f=>f.key),['total','material']);
  assert.equal(fields(offer).material,undefined);
  assert.deepEqual(flags(offer,'openChange')[0]?.keys,['material']);
  assert.equal(review(approved,offer,veto).byKey.material.value,'365 gsm FBB board');
  assert.equal(review(approved,offer,veto).affected.has('material'),false);
  for(const phrase of ['Please omit the gold foil.','The lid must not have gold foil.','Please do not put any gold foil on the logo.']){
    const key=/lid/.test(phrase)?'lidFoil':'foil';
    assert.equal(fields(phrase)[key],'no gold foil');
    assert.equal(safeProposal(phrase,{key,value:'gold foil',quote:'gold foil'}),null);
  }
  assert.deepEqual(fields('No foil on either artwork.\n> Apply silver foil to both versions.'),{foil:'No foil'});
});

test('数量表按列配对，命名分配与单款改数可沿原句查证',()=>{
  const table='SKU | Unit price | Order qty\n--- | --- | ---\nMica | $0.40 | 460\nAzure | $0.61 | 710';
  assert.deepEqual(fields(table),{'v:mica':'460','v:azure':'710'});
  assert.deepEqual(fields('Retail print quantities: Lark 1,320 boxes and Cove 840 boxes.'),{'v:lark':'1320','v:cove':'840'});
  assert.deepEqual(fields('Please amend just the Cove line to 760 boxes.'),{'v:cove':'760'});
  assert.deepEqual(fields('On the allocation sheet, 270 sit under Finch and the other 630 belong under Marsh.'),{'v:finch':'270','v:marsh':'630'});
  const blank='SKU,Qty,Price\nReed,,620\nMarsh,320,80';
  assert.deepEqual(fields(blank),{'v:marsh':'320'});assert.deepEqual(flags(blank,'openChange')[0]?.keys,['v:reed']);
});

test('每款订数、更名与文字增减按收信顺序处理，样品不改变分款',()=>{
  const booked='Please book 370 boxes each for Lichen, Bloom and Fennel.';
  assert.deepEqual(fields(booked),{'v:lichen':'370','v:bloom':'370','v:fennel':'370',count:'3'});
  const renamed='Bloom is now called Cinder. Quantities are unchanged.';
  const [name]=flags(renamed,'variantRename');
  assert.equal(name.from,'v:bloom');assert.equal(name.to,'v:cinder');
  assert.deepEqual(fields('Please amend just the Night Sky line to 760 boxes.'),{'v:night sky':'760'});
  assert.equal(flags('Sea Spray is now called North Tide.','variantRename')[0]?.to,'v:north tide');
  const result=review(booked,renamed);assert.equal(result.byKey['v:cinder'].value,'370');assert.equal(result.sum,1110);
  const allocation='Could you set aside eight hundred and twenty cartons for Bay and six hundred for Rye?';
  const change='Take one hundred and forty off Rye, please. We also need three empty dummies.';
  assert.deepEqual(fields(allocation),{'v:bay':'820','v:rye':'600'});
  assert.equal(flags(change,'quantityDelta')[0]?.delta,-140);
  const amended=review(allocation,change);assert.equal(amended.byKey['v:rye'].value,'460');assert.equal(amended.sum,1280);
});

test('条件句的普通谓语不成为款号，未确定的变更只标记有依据的范围',()=>{
  for(const sentence of [
    'If the artwork changes, we might need 40 navy cartons.',
    'If the design evolves, we might increase Navy to 80 cartons.',
    'If the version slips, please revise the order total.'
  ]){
    const result=parse(sentence);
    const keys=result.flags.flatMap(f=>f.keys||[]);
    assert.deepEqual(result.facts,[]);
    assert.ok(!keys.some(key=>['v:changes','v:evolves','v:slips'].includes(key)));
    assert.deepEqual(keys,sentence.includes('order total')?['total']:['v:navy']);
  }
  assert.equal(flags('Please hold SKU mica until its barcode is signed.','lineInstruction')[0]?.key,'v:mica');
});

test('样品、正式货运输、原始短日期各有独立节点',()=>{
  const sameSentence='The paper dummy must arrive on 5 March 2028 and the retail order must arrive on 19 March 2028.';
  assert.deepEqual(fields(sameSentence),{sampleDate:'5 March 2028',delivery:'19 March 2028'});
  assert.deepEqual(fields('The freight agent will collect the cartons from your factory on 11 April 2028.'),{dispatch:'11 April 2028'});
  const a=review('The sketch says 66 x 42 x 18.','I have pencilled in 04/07/28. We still need to settle whether it is pickup or arrival.');
  assert.equal(a.byKey.date.value,'04/07/28');
  for(const id of ['unit-size','basis','date','format-date'])assert.ok(a.issues.some(i=>i.id===id));
});

test('获批报价与签发工单分别取证，未签发的文书不能解除生产冻结',()=>{
  const gated='We approved the quotation for 980 cartons. The factory must wait for a separate press docket. The docket is still in draft.';
  assert.deepEqual(fields(gated),{});
  assert.deepEqual(flags(gated,'production').map(f=>f.action),['hold']);
  const cleared='The buyer has now issued the manufacturing ticket. Start the full production run of 980 cartons.';
  assert.ok(flags(cleared,'production').every(f=>f.action==='resume'));
  assert.equal(fields(cleared).total,'980');
  assert.equal(review('Order 980 cartons.',gated,cleared).production,null);
  for(const text of ['The factory signed the quotation.','A dispatch ticket was approved.','If procurement issues a work order, the press may start.','We have now issued the production ticket for sample preparation only.']){
    assert.ok(!flags(text,'production').some(f=>f.action==='resume'),text);
  }
  assert.equal(flags('There is no need to wait for another production ticket.','production').length,0);
  const pricing='Would you cost the run at 1,240 cartons instead? The order stays at the signed quantity.';
  assert.deepEqual(fields(pricing),{});
  assert.equal(flags(pricing,'quoteRequest').length,1);assert.equal(flags(pricing,'openChange').length,0);
});

test('逐款文书、样品批示和代词可回查原句，指代不明时保留待核',()=>{
  const local='We are ordering 910 cartons: 310 Fern cartons and 600 Ocean cartons. Keep both items on hold.';
  assert.equal(fields(local).total,'910');
  assert.deepEqual(flags(local,'lineInstruction').map(f=>f.key),['v:fern','v:ocean']);
  const remaining='Order 910 cartons across three designs: 310 Fern, 190 Ivory and 410 Ocean. Cancel Ivory completely. Hold both remaining items.';
  assert.deepEqual(flags(remaining,'lineInstruction').map(f=>f.key),['v:fern','v:ocean']);
  const pending=flags('Hold both print runs until each design is separately approved.','lineGroupInstruction')[0];
  assert.equal(pending.expectedCount,2);
  const lines="Our team has now issued a production ticket for Ocean only. Go ahead with its 600 cartons. For Fern please keep the press booking; we have only signed off its mock-up, and production clearance will follow separately.";
  assert.equal(flags(lines,'production').length,0);
  const state=new Map(flags(lines,'lineInstruction').map(f=>[f.key,f]));
  assert.equal(state.get('v:ocean').action,'resume');
  assert.equal(state.get('v:fern').action,'hold');assert.ok(state.get('v:fern').samplesOnly);
  assert.match(state.get('v:fern').quote,/For Fern.*signed off its mock-up/);
  assert.deepEqual(flags('Go ahead with its 310 cartons.','openChange')[0]?.keys,[]);
  assert.equal(flags('Go ahead with its 310 cartons.','production').length,0);
});

test('白样制作有独立许可，样品寄送和签样等待保留原先的业务范围',()=>{
  const text='Please build three unprinted samples first. Our production run can start only after written sign-off.';
  const [permit]=flags(text,'samplePermission'),[stop]=flags(text,'production');
  assert.match(permit.quote,/build three unprinted samples/);
  assert.equal(stop.action,'hold');assert.equal(stop.samplesOnly,true);assert.match(stop.quote,/unprinted samples.*written sign-off/);
  assert.equal(flags('Please send the existing mock-up to the studio.','production').length,0);
  assert.equal(flags('Please send the existing mock-up to the studio.','samplePermission').length,0);
  assert.equal(flags('If the board arrives, can you build a sample?','samplePermission').length,0);
  const named='Please make two plain samples for SKU Mica.';
  assert.equal(flags(named,'samplePermission')[0]?.key,'v:mica');assert.equal(flags(named,'production').length,0);
});

test('保留机位、停发运和允许印刷分别解析',()=>{
  const text='Please print all 820 cartons as agreed, but hold dispatch until the warehouse sends the labels.';
  assert.deepEqual(flags(text,'production').map(f=>f.action),['resume']);
  assert.deepEqual(flags(text,'dispatchInstruction').map(f=>f.action),['hold']);
  assert.equal(flags('The carrier is ready. You may now ship.','dispatchInstruction')[0]?.action,'resume');
  assert.equal(flags('Hold shipping until logistics approves pickup.','production').length,0);
  assert.equal(flags('Please dispatch on 14 April 2028.','dispatchInstruction').length,0);
  assert.deepEqual(fields('Please dispatch on 14 April 2028.'),{dispatch:'14 April 2028'});
  const slot="Keep Cedar's slot in Friday's schedule.";
  assert.equal(flags(slot,'slotReservation')[0]?.key,'v:cedar');assert.equal(flags(slot,'production').length,0);
  const withdrawn="Please release Cedar's press slot.";
  assert.equal(flags(withdrawn,'slotReservation')[0]?.action,'withdraw');assert.equal(flags(withdrawn,'production').length,0);
  assert.equal(flags('Keep the warehouse loading slot.','slotReservation').length,0);
});

test('括注行与 respectively 两列按位置配对，列数不等时保留原文',()=>{
  const decorated='Our allocation: Bay (rounded lid) — 680; Field (cut-out lid) – 355.';
  assert.deepEqual(fields(decorated),{'v:bay':'680','v:field':'355'});
  assert.deepEqual(fields('The factory allocates 680 / 355 for Bay / Field, respectively.'),{'v:bay':'680','v:field':'355'});
  assert.deepEqual(fields('Bay / Field: 680 / 355, respectively.'),{'v:bay':'680','v:field':'355'});
  const invalid='The allocation is 680 / 355 / 20 for Bay / Field, respectively.';
  assert.deepEqual(fields(invalid),{});
  assert.deepEqual(flags(invalid,'openChange')[0]?.keys,['v:bay','v:field']);
  assert.deepEqual(fields('Stock (outer liner) — 320 gsm. The 52 / 48 ratio is for pigment only.'),{material:'320 gsm'});
});

test('交付签发文件可以复产，价格批准、文书请求、条件及历史均独立处理',()=>{
  const release='Attached is our signed manufacturing ticket. You may put the whole order of 784 boxes on the press.';
  assert.deepEqual(flags(release,'production').map(f=>f.action),['resume','resume']);
  assert.equal(flags('Buying has our approval for the quoted price.','commercialApproval').length,1);
  for(const text of ['We accepted the quotation.','The shipping price is now approved.','If I receive a production release I will forward it.','Please send your signed manufacturing ticket.','Last month we released all cartons for printing.','Here is our unsigned production release.','The certificate for the warehouse has come through.']){
    assert.ok(!flags(text,'production').some(f=>f.action==='resume'),text);
  }
  for(const text of ['The quoted price had not been approved.','If you extend the deadline, we accept the price.','Last month the quotation was approved.']){
    assert.equal(flags(text,'commercialApproval').length,0,text);
  }
});

test('逐款停印、继续上机与多个机位保持原范围',()=>{
  const text='Halt work on both Flax and Shore. Keep their press slots for the updated files. Vale may remain on the press.';
  const line=flags(text,'lineInstruction');
  assert.deepEqual(line.map(f=>[f.key,f.action]),[['v:flax','hold'],['v:shore','hold'],['v:vale','resume']]);
  assert.ok(line.every(f=>f.requiresKnown));
  assert.deepEqual(flags(text,'slotReservation').map(f=>f.key),['v:flax','v:shore']);
  assert.equal(flags(text,'production').length,0);
  assert.deepEqual(flags('Reserve the press bookings for Moss and Flax.','slotReservation').map(f=>f.key),['v:moss','v:flax']);
  assert.equal(flags('Please reserve both warehouse loading slots.','slotReservation').length,0);
});

test('已到的逐款文件与双款许可生效，未具名的对象不扩大成整单',()=>{
  const two='The clearances for both designs have arrived. Please proceed with Sedge and Mallow. Both artworks may resume printing.';
  assert.deepEqual(flags(two,'lineGroupInstruction').map(f=>[f.action,f.expectedCount]),[['resume',2],['resume',2]]);
  assert.deepEqual(flags(two,'lineInstruction').map(f=>f.key),['v:sedge','v:mallow']);assert.equal(flags(two,'production').length,0);
  const unfamiliar='Go ahead with Ravel only.';assert.ok(flags(unfamiliar,'lineInstruction')[0].requiresKnown);
  for(const text of ['Once the releases for Sedge and Mallow have arrived, proceed with them.','The releases for both items have not come through.','The customs releases for both items have arrived.','The releases for both items came through last month.','Go ahead with the warehouse on its freight estimate.']){
    assert.ok(!parse(text).flags.some(f=>['production','lineInstruction','lineGroupInstruction'].includes(f.kind)&&f.action==='resume'),text);
  }
  assert.equal(flags('Go ahead with the unknown option.','openChange')[0]?.groups[0],'qty');
});

test('已发运标签与完工条件一起交接，等待标签与等待完工区分',()=>{
  const wait='Keep the finished goods at the depot until you get our shipping labels. Dispatch is still on hold.';
  const last=flags(wait,'dispatchInstruction').at(-1);assert.equal(last.action,'hold');assert.equal(last.condition,'labels');assert.match(last.quote,/shipping labels.*Dispatch/s);
  const ready='The shipping labels have now been provided. The boxes may be dispatched once production is finished.';
  const released=flags(ready,'dispatchInstruction').at(-1);assert.equal(released.action,'resume');assert.equal(released.condition,'completion');assert.match(released.quote,/labels have now been provided/);
  const dual='Prepare two plain prototypes for our fitting. We are also releasing the full production run of 784 boxes.';
  assert.equal(flags(dual,'samplePermission').length,1);assert.equal(flags(dual,'production').at(-1)?.action,'resume');
  assert.ok(!flags('The cartons may ship after you receive customs approval.','dispatchInstruction').some(f=>f.action==='resume'));
  assert.ok(!parse('We approved the warehouse storage price.').flags.some(f=>['production','commercialApproval'].includes(f.kind)));
});
