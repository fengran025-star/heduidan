import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,composeReply,composeHandover,safeModelCheck} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {registerHandoff,readHandoff,changeNotice} from '../public/handoffs.js';
import {fields,outputs} from '../public/views.js';
import {factoryView} from '../public/factory-view.js';
import {extractMail} from '../public/extract.js';

const names=['Stone Bridge','River Pearl'];
const file=name=>name.replaceAll(' ','')+'_R2.pdf';
const designation=name=>'The current production file for '+name+' is '+file(name)+'.';
const joint='You have my approval to print the full order of both Stone Bridge and River Pearl.';
function order(decisions,extra=''){
  const c=createCase('双款交接',[{text:names.map(designation).join(' ')},{text:[...new Set(decisions.map(d=>d.quote)),extra].filter(Boolean).join(' ')}]);
  c.artworkRead=checkedArtworkRead(c.mails,{lines:decisions.map(({scope,quote},i)=>({
    sku:names[i],active:file(names[i]),scope,currentEvidence:{mail:1,quote:designation(names[i])},decisionEvidence:{mail:2,quote}
  }))});
  return c;
}
function drafts(c){
  const a=reviewCase(c);
  const en=composeReply(c,a,new Set(a.issues.map(issue=>issue.id)));
  const cn=composeHandover(c,a).split('原句与改版记录')[0];
  return {a,en,cn};
}
const both=()=>names.map(()=>({scope:'bulk',quote:joint}));
test('共同批准只登记一次许可原句，回信保留缺尺寸和实物 PDF 比对',()=>{
  const c=order(both()),{a,en,cn}=drafts(c);
  assert.deepEqual(a.artworks.map(r=>r.permit),[true,true]);
  for(const name of names)assert.ok(en.includes('bulk-print approval for '+name+' using '+file(name)));
  assert.doesNotMatch(en,/whose sign-off|confirm the bulk-print release/i);
  assert.match(en,/compare the factory PDF/);assert.match(en,/length, width and height/);
  assert.ok(!a.issues.some(i=>i.releaseReview));
  assert.equal(cn.split('买家已给出的放行指令').at(-1).split(joint).length-1,1);
  const handoff=registerHandoff(c,a,'打样同事');
  assert.equal(readHandoff(handoff).body,composeHandover(c,a));
  assert.doesNotMatch(outputs(c,a,{excluded:new Set()}),/Whose sign-off/);
});
test('两款当前授权已覆盖同句提醒，独立签发条件仍保留原句',()=>{
  const condition='Our certificates are pending approval before we can dispose of the cutting dies.';
  const c=order(both(),condition),m=c.mails[1];
  m.checks=[safeModelCheck(m.text,{scope:'order',quote:condition})];
  const {a,en}=drafts(c);
  assert.match(en,/pending approval/);assert.ok(a.issues.some(i=>i.flag?.quote===condition));
  assert.ok(!a.issues.some(i=>i.flag?.quote===joint));
});
test('多词款名仅产生该款暂停，复信及登记的工厂版本与待核界面一致',()=>{
  const hold='Keep River Pearl on hold until I send the corrected list of ingredients.';
  const c=order([{scope:'bulk',quote:'I approve StoneBridge_R2.pdf for the Stone Bridge bulk print run.'},{scope:'hold',quote:hold}]);
  const {a,en,cn}=drafts(c);
  assert.equal(a.production,null);assert.deepEqual([...a.lineHolds.keys()],['v:river pearl']);
  assert.ok(a.artworks.find(r=>r.sku===names[0]).permit);
  assert.equal(a.issues.filter(i=>i.flag?.quote===hold).length,1);
  assert.match(en,/Bulk printing for River Pearl remains on hold/);
  assert.doesNotMatch(en,/confirm the bulk-print release for RiverPearl|Please confirm when (river|pearl)/i);
  assert.doesNotMatch(cn,/历史规格，停止执行|买家要求暂停生产/);
  const issue=a.issues.find(i=>i.flag?.quote===hold);
  assert.doesNotMatch(fields(c,a,{choice:{type:'issue',id:issue.id}}),/data-a="copy-one"/);
  assert.match(readHandoff(registerHandoff(c,a,'印前复核')).status,/分款暂停/);
});
test('撤销印刷批准保留账面订数，不向买家追问替代数量',()=>{
  const stop='I withdraw my print approval for River Pearl.';
  const c=order([{scope:'bulk',quote:'I approve StoneBridge_R2.pdf for the Stone Bridge bulk print run.'},{scope:'hold',quote:stop}]);
  const {a,en}=drafts(c);
  assert.ok(!a.rows.some(row=>row.status==='withdrawn'));
  assert.doesNotMatch(en,/replacement quantity/i);
  assert.ok(!a.artworks.find(row=>row.sku==='River Pearl').permit);
});
test('单款停印保留明示的制样范围，明确整单连样品一起取消后不再安排制样',()=>{
  const sample='For River Pearl please make one folded sample only.';
  const c=order([{scope:'bulk',quote:'I approve StoneBridge_R2.pdf for the Stone Bridge bulk print run.'},{scope:'sample',quote:sample}],'Keep River Pearl on hold for bulk printing.');
  const {a,en}=drafts(c);
  assert.equal(a.artworks.find(row=>row.sku==='River Pearl').scope,'sample');
  assert.match(en,/River Pearl we have recorded sample work only/);assert.ok(en.includes(sample));
  c.mails.push(extractMail('Please cancel the entire order including all samples.','撤销',crypto.randomUUID()));
  const final=drafts(c);
  assert.equal(final.a.samplePermissions.size,0);assert.doesNotMatch(final.en,/we have recorded sample work only/);
});
test('后发整单禁令覆盖先前两款批准，改版通知保留签发禁令的买家原句',()=>{
  const c=order(both()),saved=registerHandoff(c,reviewCase(c),'早班'),old=saved.body;
  const stop='Please stop all production for the entire order.';
  c.mails.push(extractMail(stop,'晚班前买家来信',crypto.randomUUID()));
  const {a,en,cn}=drafts(c);
  assert.ok(a.production);assert.ok(a.artworks.every(row=>!row.canHandOff));assert.ok(cn.includes(stop));assert.ok(en.includes(stop));
  assert.doesNotMatch(en,/bulk-print approval for|confirm the bulk-print release for|whose sign-off/i);
  assert.ok(changeNotice(saved,c,a).includes(stop));assert.equal(saved.body,old);
});
test('首批印刷与余货暂停同时进入回信、工厂版本与改版通知',()=>{
  const quote='You may print the first batch of 750 River Pearl cartons using RiverPearl_R2.pdf; hold the other 1,500 cartons.';
  const c=createCase('首批限量',[{text:designation('River Pearl')}]);
  const saved=registerHandoff(c,reviewCase(c),'原始文件');
  c.mails.push(extractMail(quote,'批次指令',crypto.randomUUID()));
  const {a,en,cn}=drafts(c);
  assert.equal(a.production,null);assert.equal(a.wholeRelease,null);
  assert.equal(a.artworks[0].canHandOff,true);assert.equal(a.artworks[0].releaseLimit.quantity,'750');
  assert.match(en,/only the first 750 cartons/);assert.match(en,/remaining 1,500 cartons/);
  assert.doesNotMatch(en,/bulk-print approval for River Pearl|written release for the print run/);
  for(const output of [cn,factoryView(c,a,{factoryBase:'1'}),changeNotice(saved,c,a)])assert.match(output,/仅首批 750 只获准，其余 1,500 只暂缓/);
  assert.equal(readHandoff(registerHandoff(c,a,'首批印前')).body,composeHandover(c,a));
});
test('两款旧停印后明确取消一个 carton line，另一款允许制作样品',()=>{
  const first=names.map(designation).join(' ')+' Please do not run either carton yet.';
  const cancel='The store has dropped River Pearl from CJ-331. Cancel its carton line altogether.';
  const sample='Stone Bridge stays on the order, but we still need a single folded dummy for the shelf check before I can release its cartons.';
  const c=createCase('限定撤单',[{text:first},{text:cancel+' '+sample}]);
  const {a,cn,en}=drafts(c);
  assert.equal(a.production,null);assert.equal(a.artworks.find(r=>r.sku==='River Pearl').cancelledLine,true);
  assert.equal(a.artworks.find(r=>r.sku==='Stone Bridge').scope,'sample');
  assert.match(en,/cancellation of the River Pearl carton line/);assert.match(en,/Stone Bridge we have recorded sample work only/);
  assert.doesNotMatch(en,/confirm when river|confirm when stone/i);assert.match(cn,/该款已取消/);
});

const cardFiles='EG-155 (Bridge): Elm_BridgeBox_5.pdf. EG-156 (Whist): Elm_WhistBox_3.pdf.';
const cardRevision='We have amended our order to 1,100 bridge boxes and 3,400 whist boxes.';
const sameQuantities='You can proceed with the full print run on both lines at those amended quantities.';
const cards=(initial,revision)=>createCase('牌盒分款',[{text:initial},{text:revision+' '+sameQuantities}]);
test('明确货号别名与逐款修订数量回到同一原句，未给的总量与冲突仍待核',()=>{
  const c=cards(cardFiles,cardRevision),{a,en}=drafts(c);
  assert.deepEqual(a.variants.map(r=>[r.key,r.value]),[['v:eg-155','1100'],['v:eg-156','3400']]);
  for(const row of a.variants){
    const p=row.history.at(-1);assert.equal(c.mails[p.index].text.slice(p.start,p.end),cardRevision);
  }
  assert.doesNotMatch(en,/confirm the revised production quantity/);
  assert.match(en,/4,500 cartons.*confirm the authorised total/);assert.equal(a.total,'');
  assert.ok(drafts(cards(cardFiles+' Total: 4,000 cartons.',cardRevision)).a.issues.some(i=>i.id==='sum'));
});
test('两货号共用同一称呼或修订中有未知款名时，不推断分款数量',()=>{
  for(const c of [cards(cardFiles.replace('(Whist)','(Bridge)'),cardRevision),cards(cardFiles,cardRevision.replace('whist boxes','dark boxes'))]){
    const {a,en}=drafts(c);
    assert.equal(a.variants.length,0);assert.match(en,/confirm the revised production quantity/);
    assert.ok(a.issues.some(i=>i.id==='total'));
  }
});
