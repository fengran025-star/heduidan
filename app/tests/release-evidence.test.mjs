import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedArtworkRead,currentPrintQuote} from '../public/artwork.js';
import {createCase,reviewCase,composeHandover,composeReply} from '../public/reconcile.js';
import {outputs} from '../public/views.js';

const buyer=q=>'From: Ava <ava@buyer.example>\n\n'+q;
const supplier=q=>'From: Lin <lin@print.example>\n\n'+q;
const joint='Please print 750 Pine Balm cartons from Pine_03.pdf and 400 Willow Wax cartons from Willow_05.pdf.';
function drafts(texts,raw){
  const c=createCase('逐款当前放行',texts.map(text=>({text})));
  if(raw)c.artworkRead=checkedArtworkRead(c.mails,raw);
  const a=reviewCase(c);
  const [cn,archive]=composeHandover(c,a).split('原句与改版记录');
  return {a,c,cn,archive,en:composeReply(c,a,new Set(a.issues.map(i=>i.id)))};
}

test('只有一款继续有效时，最初的整句只留在来源中，正式中英文动作及打印卡按当前款出具',()=>{
  const open=drafts([buyer(joint)]);assert.ok(open.en.includes(joint));
  const {c,a,en,cn,archive}=drafts([buyer(joint),buyer('Please stop the Willow Wax cartons. I am withdrawing my print approval for Willow_05.pdf.')]);
  const pine=a.artworks.find(r=>r.sku==='Pine Balm'),wax=a.artworks.find(r=>r.sku==='Willow Wax');
  assert.ok(pine.canHandOff&&pine.mixedRelease);assert.ok(!wax.canHandOff);
  assert.match(en,/Pine_03\.pdf for 750 cartons/);assert.ok(!en.includes(joint)&&!cn.includes(joint));assert.ok(archive.includes(joint));
  const slip=outputs(c,a,{excluded:new Set()}).split('<div class="slip-proof">')[1].split('</section>')[0];
  assert.ok(!slip.includes(joint));assert.match(cn.split('买家已给出的放行指令').at(-1),/Pine Balm.*750/);
  assert.equal(currentPrintQuote(pine.decision,[pine,{...wax,canHandOff:true,decision:{...wax.decision,index:2}}]),'');
});

test('买家撤旧版后上传同款的新编号，并仅要求限量寄样，后续剩余图稿许可仍可单独追溯',()=>{
  const upload="I've uploaded Willow_06.pdf.";
  const sample='Could you courier just two made-up cartons from the new Willow file, on the actual stock, so we can check them?';
  const cont='Pine Balm can go ahead as booked.';
  const later='Please cancel that print run and retire Willow_05.pdf. '+upload+' '+sample+' '+cont;
  const raw={lines:[{sku:'Pine Balm',active:'Pine_03.pdf',scope:'verify',currentEvidence:{mail:1,quote:joint},decisionEvidence:{mail:2,quote:cont}}],
    pending:[{sku:'Willow Wax',active:'Willow_06.pdf',currentEvidence:{mail:2,quote:upload},decisionEvidence:{mail:2,quote:later}}]};
  const {c,a,cn,en}=drafts([buyer(joint),buyer(later)],raw);
  assert.equal(c.artworkRead.pending?.length||0,0);
  assert.deepEqual(a.artworks.map(r=>[r.sku,r.active,r.scope]),[['Pine Balm','Pine_03.pdf','bulk'],['Willow Wax','Willow_06.pdf','sample']]);
  assert.match(cn,/2 件折叠实物样.*实际纸板.*快递/);assert.ok(en.includes(cont)&&en.includes(sample)&&!en.includes(joint));
});

test('指定星期、款、文件与生产机台的限量接受仅放行买家数字，拒实物样保留已要求的电子样',()=>{
  const base='Our PO CT-730 is for 3,000 Alpha Cup cartons and 2,000 Beta Cup cartons. Alpha_C2.pdf and Beta_B1.pdf are in the carton-art folder.';
  const offer='I can fit 900 Alpha Cup cartons on Wednesday’s press run and make two folded Beta Cup samples.';
  const selected='Book Wednesday for 650 Alpha Cup cartons from Alpha_C2.pdf. Please hold the balance until I release it.';
  const digital='For Beta Cup, just email me the flat PDF proof from Beta_B1.pdf for the meeting.';
  const last=selected+' '+digital+" We won't need any printed samples.";
  const raw={lines:[{sku:'Beta Cup',active:'Beta_B1.pdf',scope:'hold',currentEvidence:{mail:1,quote:base.split('. ')[1]},decisionEvidence:{mail:3,quote:digital+" We won't need any printed samples."}}]};
  const {a,cn,en}=drafts([buyer(base),supplier(offer),buyer(last)],raw);
  const alpha=a.artworks.find(r=>r.sku==='Alpha Cup'),beta=a.artworks.find(r=>r.sku==='Beta Cup');
  assert.ok(alpha.canHandOff);assert.equal(alpha.releaseLimit.quantity,'650');assert.equal(alpha.releaseLimit.remaining,'2,350');
  assert.equal(beta.scope,'sample');assert.equal(beta.permit,false);assert.match(cn,/仅发电子校样/);assert.match(en,/digital PDF proof only/);
  assert.doesNotMatch(en,/Whose sign-off/);
  const justSlot=drafts([buyer(base),supplier(offer.replace('Wednesday’s press run','Thursday’s press run')),buyer(selected)]);
  assert.ok(!justSlot.a.artworks.find(r=>r.sku==='Alpha Cup')?.permit);
});
