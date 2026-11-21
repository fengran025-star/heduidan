import assert from 'node:assert/strict';
import test from 'node:test';
import {createCase,reviewCase,composeReply,composeHandover} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {readArchive,exportArchive} from '../public/store.js';

const make=(...emails)=>createCase('买家来信',emails.map(text=>({text})));
const rows=c=>reviewCase(c).artworks;
const row=(c,name)=>rows(c).find(r=>r.sku===name);
test('在同封信按完整款名、明确代号与相邻指令分款，真邮箱标题不作为款名',()=>{
  const c=make('Heron Blue (HB-4): Approved for mass production of 640 units. Use HB-final.pdf only.\nPool Green (PG-9): Please use PG-final.pdf for a single sample only. Do not start the 300-unit production run.');
  assert.deepEqual(rows(c).map(r=>[r.sku,r.active,r.scope]),[['Heron Blue','HB-final.pdf','bulk'],['Pool Green','PG-final.pdf','sample']]);
  const a=reviewCase(c);assert.equal(a.production,null);assert.match(composeHandover(c,a),/仅准制样/);
});
test('不含款名的编码文件，由买家明确配对并按描述性别名回查',()=>{
  const c=make('River Stack is the slim set, and Mist Stack is the wide set. For River Stack please use A-17.pdf and for Mist Stack please use A-02.pdf.',
    'You have my go-ahead to print the 1,200 slim-set cartons on this PO. For the wide set we only need one proof for now.');
  assert.equal(row(c,'River Stack').active,'A-17.pdf');assert.equal(row(c,'River Stack').permit,true);
  assert.equal(row(c,'Mist Stack').active,'A-02.pdf');assert.equal(row(c,'Mist Stack').permit,false);
});
test('同一旧文件明确原样改名保留买家范围，真正另换内容撤销原许可',()=>{
  const open='Cedar Tip uses C-2.pdf. Please print the full order of Cedar Tip.';
  const archived=make(open,"For Cedar Tip, C-2.pdf has been renamed to C-PO7.pdf. It is the exact same PDF under a new name.");
  assert.equal(row(archived,'Cedar Tip').active,'C-PO7.pdf');assert.equal(row(archived,'Cedar Tip').permit,true);
  const changed=make(open,'For Cedar Tip, use C3.pdf instead of C-2.pdf. The barcode was changed.');assert.equal(row(changed,'Cedar Tip').permit,false);
});
test('只认可首批数量时，两份交接均保留上限与余单限制，归档再打开可复现',()=>{
  const c=make('Cloud Brush uses CB8.pdf. For Cloud Brush please run 500 retail cartons for the first collection; hold the other 900 until I release the balance.');
  for(const order of [c,readArchive(exportArchive(c))]){
    const a=reviewCase(order),r=a.artworks.find(r=>r.sku==='Cloud Brush');
    assert.equal(r.canHandOff,true);assert.equal(r.releaseLimit.quantity,'500');assert.equal(r.releaseLimit.remaining,'900');assert.equal(a.wholeRelease,null);
    assert.match(composeHandover(order,a),/本批仅准 500/);assert.match(composeReply(order,a,new Set()),/only.{0,15}500[\s\S]*900/);
  }
});
test('确认报价、条件性指令、寄样和归档签字都不会让大货获批',()=>{
  for(const line of ['I approve your estimate for bulk printing the 3,000 Jet Lamp cartons.','If we approve the sample, you can print the full order for Jet Lamp.','Please print 50 sample cartons for Jet Lamp.','For Jet Lamp sign the production file for the archive.']){
    const c=make('Jet Lamp uses JL2.pdf.',line);
    c.artworkRead=checkedArtworkRead(c.mails,{lines:[{sku:'Jet Lamp',active:'JL2.pdf',scope:'bulk',currentEvidence:{mail:1,quote:c.mails[0].text},decisionEvidence:{mail:2,quote:line}}]});
    assert.equal(row(c,'Jet Lamp').canHandOff,false,line);
  }
});
test('共用第一个单词和相邻图稿的两款互不授权，旧回复引用不会放行',()=>{
  const c=make('Paper Crane artwork C51.pdf and Paper Crane Blue artwork C28.pdf.','Paper Crane Blue is approved for bulk printing. Please hold Paper Crane until the ink proof arrives.\n> Please also print all Paper Crane cartons.');
  assert.deepEqual(rows(c).map(r=>[r.sku,r.active,r.canHandOff]),[['Paper Crane','C51.pdf',false],['Paper Crane Blue','C28.pdf',true]]);
});
test('原信中的款号和描述合为同一款，带空格和括号的文件名可原样归档',()=>{
  const c=make('BN-L (Lemon Gold) uses HG wrap (3).pdf. BN-P (Pear Leaf) uses PL wrap 04.pdf.',
    'Go ahead and print the 960 Lemon Gold cartons. Please keep Pear Leaf off the production press.');
  const goods=rows(c);
  assert.deepEqual(goods.map(r=>[r.sku,r.active,r.canHandOff]),[['BN-L','HG wrap (3).pdf',true],['BN-P','PL wrap 04.pdf',false]]);
  assert.ok(goods[0].identityAliases.includes('Lemon Gold'));
});
test('一款的整个订单不放行同封另一款，禁止和供应商表述不作买家许可',()=>{
  const c=make('Pine Detangling Comb uses PC3.pdf. Pine Sectioning Clips uses PS3.pdf.',
    'Pine Sectioning Clips looks fine. You have no authority to print the clip cartons.\n\nPine Detangling Comb folds well. You can send the comb cartons to press for the entire order.',
    'From: Kim, Print Desk\nI approve Pine Sectioning Clips for the full production run.');
  assert.equal(row(c,'Pine Detangling Comb').canHandOff,true);
  assert.equal(row(c,'Pine Sectioning Clips').canHandOff,false);
});
test('远端误把停印原句作为文件证据时可回查真正的图稿行',()=>{
  const c=make('Sunny Kitchen Spoon\nArtwork: sunny handle B.pdf\nPlease keep this carton at proof stage.\n\nRiver Night Fork\nArtwork: river fork v4.pdf\nPlease print the full release for River Night Fork.');
  const action='Please keep this carton at proof stage.';
  c.artworkRead=checkedArtworkRead(c.mails,{lines:[{sku:'Sunny Kitchen Spoon',active:'sunny handle B.pdf',scope:'hold',currentEvidence:{mail:1,quote:action},decisionEvidence:{mail:1,quote:action}}]});
  const item=row(c,'Sunny Kitchen Spoon');assert.equal(item.active,'sunny handle B.pdf');assert.equal(item.canHandOff,false);assert.match(item.current.quote,/sunny handle B\.pdf/);
});
test('手动确认另一款的后续样品限制不会误锁已准大货的一款',async()=>{
  const {confirmArtwork}=await import('../public/artwork.js');
  const approved='Please run all 2,750 Maple Spoon cartons with MS-v7.pdf.';
  const c=make(approved+'\nFor Bay Cup, BC-v3.pdf is current. Please make one folded sample only. Hold production on Bay Cup until I approve it.');
  confirmArtwork(c,row(c,'Maple Spoon'),'bulk',{mail:1,quote:approved},'已核对该款大货原信。');
  assert.equal(row(c,'Maple Spoon').source,'operator');assert.equal(row(c,'Bay Cup').canHandOff,false);
});
test('同行文件后的 SKU 标签决定归属，不能拿相邻款的文件放行',()=>{
  const c=make('Attached are tray-short-v4.pdf (NK-S) and tray-long-v3.pdf (NK-L).',
    'For NK-S, use this file for the catalogue only. NK-L is good. Please print the full NK-L order.');
  assert.equal(row(c,'NK-S').active,'tray-short-v4.pdf');assert.equal(row(c,'NK-S').canHandOff,false);
  assert.equal(row(c,'NK-L').active,'tray-long-v3.pdf');assert.equal(row(c,'NK-L').canHandOff,true);
});
test('共享准印句里的两款数量单独下达到车间',()=>{
  const c=make('KA-M / coffee mill / Mill3.pdf\nKA-S / measuring scoop / Scoop4.pdf',
    'You have our go-ahead to print the opening shipment only: 700 cartons for the coffee mill and 450 for the scoop. Hold the balance until I send a separate instruction.');
  assert.equal(row(c,'KA-M').releaseLimit.quantity,'700');assert.equal(row(c,'KA-S').releaseLimit.quantity,'450');
});
test('部分数量和订单总数同时出现时，只对买家明确放行的数量出单',()=>{
  const c=make('The current production file for CT-45 is Citrus4.pdf. This releases 360 of the 1,800 CT-45 retail boxes for printing. Hold the balance of 1,440.');
  const a=reviewCase(c),r=row(c,'CT-45');assert.equal(r.releaseLimit.quantity,'360');assert.equal(r.releaseLimit.remaining,'1,440');
  assert.match(composeReply(c,a,new Set()),/first 360 cartons/);
});
test('同一 SKU 的品名与新旧文件保持一行，旧稿不会得到新的放行',()=>{
  const c=make('BK-17 Green Tile — GreenBox_5.pdf\nBK-18 Blue Tile — BlueBox_9.pdf',
    'Please use GreenBox_6.pdf for BK-17. BK-18 uses BlueBox_9.pdf. Please print the full order of both lines.');
  const a=reviewCase(c);
  assert.deepEqual(a.artworks.map(r=>[r.sku,r.active,r.canHandOff]),[['BK-17','GreenBox_6.pdf',true],['BK-18','BlueBox_9.pdf',true]]);
  assert.doesNotMatch(composeReply(c,a,new Set()),/GreenBox_5\.pdf/);
});
test('图纸和背板的描述不生成虚构商品，缺失的暂停引文从同款原信找回',()=>{
  const c=make("For your records the current Willow Tile drawing is WT4.pdf. Please keep Willow Tile parked until I approve it.\n\nOur designer changed the Aspen Cup back panel in AC3.pdf. Hold Aspen Cup until the printer checks its ink.");
  c.artworkRead=checkedArtworkRead(c.mails,{lines:[['Willow Tile','WT4.pdf'],['Aspen Cup','AC3.pdf']].map(([sku,active])=>({sku,active,scope:'hold',currentEvidence:{mail:1,quote:c.mails[0].text.split('\n\n')[sku==='Willow Tile'?0:1].split('. ')[0]+'.'},decisionEvidence:null}))});
  const found=rows(c);assert.deepEqual(found.map(r=>r.sku),['Willow Tile','Aspen Cup']);
  assert.ok(found.every(r=>r.decision?.quote.includes(r.sku)&&!r.canHandOff));
});

