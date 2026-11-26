import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedArtworkRead} from '../public/artwork.js';
import {batchExample} from '../public/batch-case.js';
import {batchRecord} from '../public/batch-record.js';
import {createCase,reviewCase,composeReply,composeHandover} from '../public/reconcile.js';
import {draftReference} from '../lib/providers.mjs';
import {craftQuery} from '../public/craft-context.js';
import {validPreview,previewText} from '../public/pdf-summary.js';

test('the public case visibly adds a second line and keeps the first-batch limit through handover',()=>{
  const c=createCase(batchExample.name,batchExample.mails,'batch');
  assert.deepEqual(reviewCase(c).artworks.map(r=>r.sku),['DS-8X']);
  c.artworkRead=checkedArtworkRead(c.mails,{...batchRecord,recordedAt:batchRecord.capturedAt});
  const after=reviewCase(c),r=after.artworks.find(r=>r.sku==='LW-4X');
  assert.ok(r.canHandOff);assert.equal(r.releaseLimit.quantity,'600');
  assert.equal(c.mails[r.decision.index].text.slice(r.decision.start,r.decision.end),r.decision.quote);
  assert.match(composeReply(c,after,new Set(after.issues.map(i=>i.id))),/600/);assert.match(composeHandover(c,after),/600/);
});

test('a proposed artwork from a supplier cannot replace a buyer-selected file for samples',()=>{
  const first='For Aria use Aria_v2.pdf. Hold all production.';
  const quote='Please make one plain white fit dummy for Aria.';
  const c=createCase('试样',[{text:'From: Dana, buyer\n'+first},{text:'From: Jay, West Lane factory\nThe new artwork is Aria_v3.pdf for Aria.'},{text:'From: Dana, buyer\nI have not approved that new layout. '+quote}]);
  const raw={lines:[{sku:'Aria',active:'Aria_v3.pdf',scope:'sample',currentEvidence:{mail:2,quote:'The new artwork is Aria_v3.pdf for Aria.'},decisionEvidence:{mail:3,quote}}]};
  c.artworkRead=checkedArtworkRead(c.mails,raw);
  const rows=reviewCase(c).artworks;
  assert.ok(rows.some(r=>r.sku==='Aria'&&r.active==='Aria_v2.pdf'));
  assert.ok(rows.every(r=>r.active!=='Aria_v3.pdf'&&!r.canHandOff));
});
test('electronic proof with a physical sample prohibition stays explicit in both handoffs',async()=>{
  const {digitalProofOnly,artworkStatus,fullOrderQuantity}=await import('../public/artwork.js');
  const r={sku:'Lumen',scope:'sample',active:'Lumen_v5.pdf',decision:{quote:'Send a digital proof only. No physical samples.'}};
  assert.equal(digitalProofOnly(r),true);assert.match(artworkStatus(r),/电子校样/);
  const batch={permit:true,active:'Lumen_v5.pdf',current:{quote:'Lumen uses Lumen_v5.pdf, 480 pieces.'},decision:{quote:'Please print the full order for both sizes.'}};
  assert.equal(fullOrderQuantity(batch),'480');assert.equal(fullOrderQuantity({...batch,current:{quote:'The forecast is 480 pieces for Lumen_v5.pdf.'}}),null);
});

test('explicit pressroom self-identification in an authored message does not supply buyer sign-off',async()=>{
  const {explicitSupplier}=await import('../public/artwork-language.js');
  assert.equal(explicitSupplier({text:'From: Fran Ross, Vale Press\nI run prepress at the print shop. Please print 600 Maple cartons using Maple_v3.pdf.'}),true);
  assert.equal(explicitSupplier({text:'From: Jo, Haven Optics <procurement@example.test>\nPlease print the approved cartons.'}),false);
});

test('a supplier identified in its From header cannot grant buyer release through rules or manual confirmation',async()=>{
  const {confirmArtwork}=await import('../public/artwork.js');
  for(const sender of ['Roy, North Quay Print (supplier)','Roy, North Quay Print','Roy, North Quay Print Shop','Roy, North Quay Print Shop <roy@example.test>','Roy, print shop']){
    const first='The current production file for Maple is Maple_v3.pdf. I will sign off on printing separately.';
    const claim='Please print 600 Maple cartons using Maple_v3.pdf.';
    const c=createCase('工厂回信',[{text:first},{text:'From: '+sender+'\n'+claim}]);
    const raw={lines:[{sku:'Maple',active:'Maple_v3.pdf',scope:'bulk',currentEvidence:{mail:1,quote:first.split('. ')[0]+'.'},decisionEvidence:{mail:2,quote:claim}}]};
    c.artworkRead=checkedArtworkRead(c.mails,raw);const r=reviewCase(c).artworks.find(x=>x.sku==='Maple');
    assert.ok(r&&!r.canHandOff,sender);assert.throws(()=>confirmArtwork(c,r,'bulk',{mail:2,quote:claim},'依据来信'),/准印/);
  }
});
test('a buyer-declared nickname may identify one explicit instruction but cannot authorize its sibling',()=>{
  const mails=[{id:'a',text:'The small travel tray is HS-8; its artwork is tray8.pdf. HS-9, the garden tray, uses tray9.pdf.'},{id:'b',text:'Please print 840 of the small travel tray.'}];
  const raw={lines:[['HS-8','tray8.pdf','its artwork is tray8.pdf.'],['HS-9','tray9.pdf','HS-9, the garden tray, uses tray9.pdf.']].map(([sku,active,quote])=>({sku,active,scope:'bulk',currentEvidence:{mail:1,quote},decisionEvidence:{mail:2,quote:mails[1].text}}))};
  const rows=checkedArtworkRead(mails,raw).lines;
  assert.equal(rows.find(r=>r.sku==='HS-8')?.scope,'bulk');assert.notEqual(rows.find(r=>r.sku==='HS-9')?.scope,'bulk');
  const supplier=[mails[0],{...mails[1],text:'From: Roy, print shop\n'+mails[1].text}];
  assert.ok(checkedArtworkRead(supplier,raw).lines.every(r=>r.scope!=='bulk'));
});
test('craft queries contain public process vocabulary and reject arbitrary extra input',()=>{
  assert.match(craftQuery('size','fit').query,/内衬/);assert.equal(craftQuery('finish','fit'),null);
  assert.equal(craftQuery('size','a customer name'),null);
});
test('a source draft must be a question with an exact excerpt from its supplied official result',async()=>{
  const item={url:'https://zhuanlan.zhihu.com/p/123',author:'示例作者',title:'试装',summary:'先按最终方向装入内衬，然后测量样品的实际外廓。'};
  const cfg={cloud:'https://api.deepseek.com',cloudModel:'deepseek-flash',cloudKey:'test-only'};
  const run=quote=>draftReference(item,'size','fit',{config:cfg,request:async()=>Response.json({model:'deepseek-flash',choices:[{message:{content:JSON.stringify({quote,question:'Does the measurement include the insert?'})}}]})});
  assert.equal((await run('先按最终方向装入内衬')).url,item.url);
  await assert.rejects(run('把不存在的说法写入规格要求'),/有依据/);
});
test('preview metadata stays bounded and states exactly which pages were checked',()=>{
  const p={state:'partial',leftPages:10,rightPages:10,page:1,examined:[1,2,3],before:'',after:''};
  assert.equal(validPreview(p),true);assert.match(previewText(p),/1, 2, 3/);assert.equal(validPreview({...p,page:14}),false);
});
