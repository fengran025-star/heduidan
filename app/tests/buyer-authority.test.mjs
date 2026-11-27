import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedArtworkRead,digitalProofOnly} from '../public/artwork.js';
import {artworkView} from '../public/artwork-view.js';
import {explicitSupplier} from '../public/artwork-language.js';
import {extractRules} from '../public/extract.js';
import {createCase,composeHandover,composeReply,reviewCase,safeProposal} from '../public/reconcile.js';
import {exportArchive,readArchive} from '../public/store.js';

const note=(from,to,text,subject='Order')=>'From: '+from+'\nTo: '+to+'\nSubject: '+subject+'\n\n'+text;
const buyer=(q,s)=>note('Jo Mills <jo@brand.example>','Bo Lane <bo@works.example>',q,s);
const printer=(q,s)=>note('Bo Lane <bo@works.example>','Jo Mills <jo@brand.example>',q,s);
test('待核文件能随正式分款显示，保留买家原句且联读按钮恢复可用',()=>{
  const quote='We sent Other_draft.pdf for discussion.';
  const c=createCase('候选图稿',[{text:'Please print all 900 Blue cartons from Blue_v3.pdf. '+quote}]);
  c.artworkRead={mailIds:c.mails.map(m=>m.id),lines:[],pending:[{sku:'Silver',active:'Other_draft.pdf',
    currentEvidence:{mail:1,quote},decisionEvidence:null}]};
  const view=artworkView(c,reviewCase(c),{artworkBusy:new Set(),status:{ai:{available:true}}});
  assert.match(view,/art-suggestion/);
  assert.ok(view.includes(quote));
  assert.match(view,/data-a="proof-cloud"/);
  assert.ok(!view.includes('正在联读'));
});
function result(mails,lines){
  const c=createCase('来信核对',mails.map(text=>({text})));
  if(lines)c.artworkRead=checkedArtworkRead(c.mails,{lines});
  const a=reviewCase(c),cn=composeHandover(c,a).split('原句与改版记录')[0],en=composeReply(c,a,new Set(a.issues.map(i=>i.id)));
  return {c,a,cn,en,row:sku=>a.artworks.find(r=>r.sku===sku)};
}

test('代工方提出的套样数量和工作范围不能变为买家许可，独立文件夹可按款回查',()=>{
  const files='Both files are named Box_v7.pdf, one in Maple and one in Birch.';
  const proposal='We can make three folded samples of each scent on the actual board and send all six together.';
  const request='Two folded Maple samples on the actual board would be perfect.';
  const courier='Please courier just those two to our office.';
  const stop='Leave Birch on hold, including the samples, until our review is done.';
  const mails=[buyer(files+' The list is 2,700 Maple and 3,400 Birch.'),printer(proposal+' Would that work?'),buyer(request+' '+courier+' '+stop)];
  for(const raw of [undefined,['Maple','Birch'].map(sku=>({sku,active:'Box_v7.pdf',scope:'sample',currentEvidence:{mail:1,quote:files},decisionEvidence:{mail:2,quote:proposal}}))]){
    const {c,a,cn,en,row}=result(mails,raw);
    assert.equal(row('Maple').folder,'Maple');assert.equal(row('Birch').folder,'Birch');
    assert.equal(row('Maple').scope,'sample');assert.equal(row('Birch').scope,'hold');
    assert.deepEqual([...a.samplePermissions.keys()],['v:maple']);assert.ok(a.artworks.every(r=>!r.permit));
    assert.match(cn,/2 件折叠实物样.*快递/);assert.ok(en.includes(courier));assert.ok(en.includes('Birch/Box_v7.pdf'));
    assert.ok(!en.includes(proposal)&&!cn.includes(proposal));
    for(const r of a.artworks)assert.equal(c.mails[r.decision.index].text.slice(r.decision.start,r.decision.end),r.decision.quote);
    const restored=readArchive(exportArchive(c));
    assert.deepEqual(reviewCase(restored).artworks.map(r=>[r.folder,r.scope]),[['Maple','sample'],['Birch','hold']]);
  }
  assert.ok(!extractRules(proposal).flags.some(f=>f.kind==='samplePermission'));
  assert.ok(extractRules('You may make two unprinted samples only.').flags.some(f=>f.kind==='samplePermission'));
});

test('发件人的设备状态不会撤销两款准印，新文件只承接买家要求的电子校样',()=>{
  const approved='Please print 2,500 Bay Lotion from Bay_r1.pdf and 1,200 Hill Balm from Hill_r8.pdf.';
  const proof='Just email me a fresh PDF proof of r2 for review.';
  const continued='Hill can go ahead as agreed.';
  const mails=[buyer(approved),printer("They're booked for Wednesday. Neither job has gone on press yet."),
    buyer("Please stop the Bay cartons. I'm withdrawing my print approval for Bay_r1.pdf. Bay_r2.pdf is in the link now. "+proof+' '+continued)];
  const {c,cn,en,a,row}=result(mails);
  assert.equal(a.production,null);assert.equal(row('Bay Lotion').active,'Bay_r2.pdf');assert.ok(digitalProofOnly(row('Bay Lotion')));
  assert.ok(row('Hill Balm').canHandOff);assert.equal(row('Hill Balm').decision.quote,continued);
  assert.match(cn,/电子校样.*禁做实物样/);assert.match(en,/Hill_r8.pdf for 1,200 cartons/);
  assert.doesNotMatch(en,/print 2,500 Bay|Neither job/);assert.doesNotMatch(cn,/买家要求暂停生产/);
  assert.doesNotMatch(cn.split('\n').find(s=>s.startsWith('工厂接手动作')),/Bay_r1\.pdf/);
  assert.doesNotMatch(cn.split('买家已给出的放行指令').at(-1),/Bay_r1\.pdf/);
  assert.ok(explicitSupplier(c.mails[1]));
  const plain=result([buyer(approved),'Neither job has gone on press yet.']);
  assert.ok(plain.a.artworks.every(r=>r.canHandOff));
});

test('接受的机台批次需对应前信建议及买家余量限制，预测、订单号、被拒数量不入账为修订',()=>{
  const base='The forecast for PK-840 is 8,400 Alpine Blend gift cartons and 2,500 Mild. The latest art is Alpine_04.pdf and Mild_02.pdf respectively.';
  const offer='I can fit 1,200 Alpine Blend and 500 Mild on the next print run.';
  const first="Let's take the 1,200 Alpine Blend on your Friday run, thanks.";
  const balance='Leave the rest of Alpine Blend until our review.';
  const rejected='Take the 500 Mild off the sheet, please.';
  const sample='For Mild, could you courier me one folded sample from Mild_02.pdf for the meeting?';
  const mails=[buyer(base,'PO PK-840'),printer(offer+' Shall I put both down?'),buyer(first+' '+balance+' '+rejected+' '+sample)];
  const {a,en,cn,row}=result(mails);
  assert.deepEqual(a.variants.map(r=>[r.key,r.value,r.status]),[['v:alpine blend','8400','clear'],['v:mild','2500','clear']]);
  assert.equal(row('Alpine Blend').releaseLimit.quantity,'1,200');assert.equal(row('Alpine Blend').releaseLimit.remaining,'7,200');
  assert.ok(row('Alpine Blend').releaseLimit.forecastBalance);assert.ok(!row('Mild').permit);assert.equal(a.sum,10900);
  assert.match(en,/only the first 1,200 cartons/);assert.match(cn,/1 件折叠实物样/);
  assert.equal(safeProposal(mails[1],{key:'v:mild',value:'500',quote:offer}),null);
  assert.equal(safeProposal(mails[0],{key:'v:pk-840',value:'8400',quote:base.split('. ')[0]+'.'}),null);
  assert.equal(safeProposal(mails[2],{key:'v:mild',value:'500',quote:rejected}),null);
  assert.equal(safeProposal(mails[2],{key:'v:alpine blend',value:'1200',quote:first}),null);
  const missing=result([mails[0],printer('I can fit 1,200 Mild on the next print run.'),mails[2]]);
  assert.ok(!missing.row('Alpine Blend').permit);
});

test('发信人未标角色的旧订单继续有效，引述工厂提议不会把买家整封信归到工厂',()=>{
  const approval='Please print 540 Laurel cartons using Laurel_v4.pdf.';
  assert.ok(result([approval]).row('Laurel').canHandOff);
  const quoted=buyer('Your message said “I can fit 400 Laurel on the next print run.” '+approval);
  assert.equal(explicitSupplier({text:quoted}),false);
  assert.ok(result([quoted]).row('Laurel').canHandOff);
  const noBuyer=result([printer('I can fit 400 Laurel on the print run. Shall I put you down?')]);
  assert.equal(noBuyer.a.variants.length,0);
});
