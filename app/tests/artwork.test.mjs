
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCase,reviewCase,composeReply,composeHandover,referenceRecord,sourceQuestion,selectedQuestion,questionContext} from '../public/reconcile.js';
import {artworkStatus,checkedArtworkRead,confirmArtwork,digestPdf,bindFiles,locateArtworkEvidence} from '../public/artwork.js';
import {registerHandoff,compareHandoff,changeNotice} from '../public/handoffs.js';
import {exportArchive,readArchive} from '../public/store.js';
import {examples,archivedSearch,sourceAdvice} from '../public/catalog.js';
import {extractMail} from '../public/extract.js';
import {createApp} from '../server.mjs';
import {readArtwork,approvedModel,deepSeekBase} from '../lib/providers.mjs';
const sample=examples.find(x=>x.id==='artwork');
const base=()=>createCase(sample.name,sample.mails,sample.id);
const row=(c,sku='Nerine')=>reviewCase(c).artworks.find(r=>r.sku.toLowerCase()===sku.toLowerCase());
const append=(c,text)=>c.mails.push(extractMail(text,'后来信',crypto.randomUUID()));
const reply=c=>{const a=reviewCase(c);return composeReply(c,a,new Set(a.issues.map(i=>i.id)));};
const file=async kind=>new File([await readFile(new URL('../public/proofs/'+kind+'/Final.pdf',import.meta.url))],'Final.pdf');
test('买家省略件数单位时，英文回信仍列出已核准的数量原句',()=>{
  const file='CL-07 uses Latch_v3.pdf.';
  const approval='You have my approval to print all 480 from Latch_v3.pdf.';
  const c=createCase('首批邮件核对',[{text:'From: Iris, buyer\n'+file+' '+approval}]);
  c.artworkRead=checkedArtworkRead(c.mails,{lines:[{sku:'CL-07',active:'Latch_v3.pdf',scope:'bulk',
    currentEvidence:{mail:1,quote:file},decisionEvidence:{mail:1,quote:approval}}]});
  const result=reviewCase(c);
  assert.ok(result.artworks.find(r=>r.sku==='CL-07')?.canHandOff);
  assert.ok(composeReply(c,result,new Set()).includes(approval));
});

test('具名一款准印、另一款仅制样，中英交接同时保住两个范围',()=>{
  const c=base(),a=reviewCase(c);
  assert.equal(row(c,'Moss').scope,'sample');assert.equal(row(c).active,'Final.pdf');assert.equal(row(c).canHandOff,true);
  assert.equal(a.wholeRelease,null);assert.match(reply(c),/approval for Nerine using Final\.pdf/);assert.doesNotMatch(reply(c),/written release for the print run/);
  assert.match(composeHandover(c,a),/Moss_P6\.pdf · 仅准制样/);
});
test('实际 PDF 同名换码局部阻断且旧交接正文不变，归档保留指纹',async()=>{
  const c=base(),signed=await digestPdf(await file('approved')),changed=await digestPdf(await file('changed'));
  bindFiles(c,row(c),signed,signed);
  const v1=registerHandoff(c,reviewCase(c),'车间早班'),body=v1.body;
  bindFiles(c,row(c),signed,changed);const a=reviewCase(c);
  assert.equal(row(c).fileStatus,'different');assert.equal(row(c).canHandOff,false);assert.equal(a.lineReleases.has('v:nerine'),false);
  assert.doesNotMatch(reply(c),/approval for Nerine|release for the print run/);assert.match(reply(c),/factory copy/);
  assert.equal(row(c,'Moss').scope,'sample');assert.equal(v1.body,body);assert.ok(!body.includes(changed.digest));
  assert.ok(compareHandoff(v1,c,a).fileChanges.some(f=>f.sku==='Nerine'));
  assert.match(changeNotice(v1,c,a),new RegExp(changed.digest));const restored=readArchive(exportArchive(c));
  assert.equal(row(restored).fileStatus,'different');assert.equal(restored.handoffs[0].body,body);
  assert.throws(()=>bindFiles(c,row(c),changed,changed),/参照件已登记/);
});
test('仅换 PDF 备注同样要求复核；签回件错名不能绑定',async()=>{
  const c=base(),signed=await digestPdf(await file('approved')),meta=await digestPdf(await file('metadata'));
  assert.notEqual(signed.digest,meta.digest);assert.throws(()=>bindFiles(c,row(c),{...signed,name:'Other.pdf'},meta),/文件名/);
  bindFiles(c,row(c),signed,meta);assert.equal(artworkStatus(row(c)),'文件已变，待复核');
});
test('同名图稿重新上传需要新授权，与无关的收货说明区别处理',()=>{
  const c=base();append(c,'The receiving office moves to gate six.');assert.equal(row(c).canHandOff,true);
  append(c,'The updated current production file for Nerine is Final.pdf.');assert.equal(row(c).canHandOff,false);
  append(c,'I approve Final.pdf for the Nerine bulk print run.');assert.equal(row(c).canHandOff,true);
});
test('旧版签认不会替换已指定的新稿，已批准的另一款继续有效',()=>{
  const c=createCase('换版',[{text:'Total: 800 cartons. Two designs: 400 Mint and 400 Pine. The current production file for Mint is Mint_R4.pdf. The current production file for Pine is Pine_R2.pdf.'},{text:'I approve Mint_R3.pdf for the Mint bulk print run. I approve Pine_R2.pdf for the Pine bulk print run.'}]);
  assert.equal(row(c,'Mint').canHandOff,false);assert.equal(row(c,'Pine').canHandOff,true);
});
test('相邻 PDF 的款名不能互换；相同的通用文件名按明确款名定位',()=>{
  const c=createCase('名单',[{text:'Total: 800 cartons. Two designs: 400 Mint and 400 Pine. Files attached are Mint_4.pdf and Pine_2.pdf; both are current.'}]);
  assert.equal(row(c,'Mint').active,'Mint_4.pdf');assert.equal(row(c,'Pine').active,'Pine_2.pdf');
  const d=createCase('同名',[{text:'Total: 800 cartons. Two designs: 400 Mint and 400 Pine. The current production file for Mint is Final.pdf. The current production file for Pine is Final.pdf.'},{text:'I approve Final.pdf for the Mint bulk print run.'}]);
  assert.equal(row(d,'Mint').canHandOff,true);assert.equal(row(d,'Pine').canHandOff,false);
});
test('云端候选必须回到现信，保持否定，拒绝引入其他订单的图稿',()=>{
  const c=base();const q='You may use Moss_P6.pdf for a folded fit sample only.';
  const bad={sku:'Moss',active:'Moss_P6.pdf',scope:'bulk',currentEvidence:{mail:1,quote:'The current production file for Moss is Moss_P6.pdf.'},decisionEvidence:{mail:2,quote:q}};
  c.artworkRead=checkedArtworkRead(c.mails,{lines:[bad,{...bad,sku:'Unknown',active:'Other.pdf'}]});
  assert.equal(c.artworkRead.lines.length,1);assert.notEqual(row(c,'Moss').scope,'bulk');
  assert.equal(locateArtworkEvidence([{id:'m',text:'FYI\n> I approve Final.pdf for bulk.'}],{mail:1,quote:'I approve Final.pdf for bulk.'}),null);
});
test('整单撤单优先于以前的图稿批准',()=>{const c=base();append(c,'Please cancel the entire order.');assert.equal(row(c).canHandOff,false);assert.doesNotMatch(reply(c),/approval for Nerine/);});
test('人工图稿核定能归档、可回查；跨款、签字代大货和过期原信均不能取得该许可',()=>{
  const c=base(),approved='The full Nerine run may go to press with Final.pdf.';
  confirmArtwork(c,row(c),'bulk',{mail:2,quote:approved},'核对签回件和买家对 Nerine 大货的许可。');
  const restored=readArchive(exportArchive(c));assert.equal(row(restored).source,'operator');assert.match(composeHandover(restored,reviewCase(restored)),/跟单员核阅依据/);
  assert.throws(()=>confirmArtwork(c,row(c,'Moss'),'bulk',{mail:2,quote:approved},'错误款别'),/作业范围/);
  append(c,'For Nerine you may sign Final.pdf for the archive.');assert.notEqual(row(c).source,'operator');
  assert.throws(()=>confirmArtwork(c,row(c),'bulk',{mail:3,quote:c.mails[2].text},'核对签字'),/作业范围/);
});
test('机位、报价或否定缩写不把已暂缓的一款变为准印',()=>{
  const c=base();append(c,"The production slot isn't approval for Moss bulk.");
  assert.equal(row(c,'Moss').canHandOff,false);assert.equal(row(c).canHandOff,true);
});
test('指向单一新稿的代词停印不影响上文另一款，整单明确叫停仍优先',()=>{
  const c=base();append(c,'For Moss the replacement file is Moss_P7.pdf. Do not print from it. Nerine continues with the existing approval.');
  assert.equal(row(c).canHandOff,true);assert.equal(row(c,'Moss').canHandOff,false);
  append(c,'No bulk release on either line.');assert.equal(row(c).canHandOff,false);
});
test('允许签字本身不足以放行大货',()=>{
  const c=createCase('签文件',[{text:'Total: 400 cartons. One design only. The current production file for Alder is Alder_V2.pdf.'},{text:'For Alder, you are authorized to sign Alder_V2.pdf.'}]);
  assert.equal(row(c,'Alder').canHandOff,false);
});
test('停印分号延续上半句款别，已作废的旧文件不能变成当前稿',()=>{
  const c=base();append(c,'Moss: Moss_P6.pdf is on explicit hold; no production, samples only. Also, Moss_P1.pdf is superseded and should not be used at all.');
  assert.equal(row(c).canHandOff,true);assert.equal(row(c,'Moss').active,'Moss_P6.pdf');assert.equal(row(c,'Moss').canHandOff,false);
});
test('知乎试装经验受内装物条件约束，已经采用的旧问题随空盒答复退出',()=>{
  const c=createCase('试装',[{text:'Total: 504 cartons. One design only. The dimensions are 89 x 51 x 43 mm. Each item comes with a bag and an insert.'}]);
  const a=reviewCase(c),issue=a.issues.find(i=>i.id==='basis'),source=archivedSearch.size[1],advice=sourceAdvice(source);
  const q=sourceQuestion(a,issue,advice);assert.match(q,/bag and inserts/);
  c.references.push(referenceRecord({...source,topic:'size',note:'装袋后试装',issueId:issue.id,issue:issue.title,basis:advice.basis,question:q,context:questionContext(issue,a)}));
  assert.ok(reply(c).includes(q));append(c,'This is now an empty display carton, without any bag, insert or protective wrap.');
  const next=reviewCase(c),again=next.issues.find(i=>i.id==='basis');assert.ok(next.fit.excluded);assert.equal(sourceQuestion(next,again,advice),'');assert.equal(selectedQuestion(c,next,again),undefined);assert.ok(!reply(c).includes(q));
});
test('整单联读只向指定官方端点传选定来信，分别检查本单独立同意',async()=>{
  let got;
  const config={cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'test-key'};
  const upstream=await readArtwork(['first synthetic','second synthetic'],{config,request:async(url,opt)=>{
    const payload=JSON.parse(opt.body);assert.equal(url,'https://api.deepseek.com/chat/completions');assert.equal(payload.model,'deepseek-flash');
    got=JSON.parse(payload.messages.at(-1).content);return Response.json({model:approvedModel,choices:[{finish_reason:'stop',message:{content:'{"lines":[]}'}}]});}});
  assert.equal(upstream.lines.length,0);assert.deepEqual(got.mails.map(m=>m.text),['first synthetic','second synthetic']);
  const app=createApp();await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  try{
    const base='http://127.0.0.1:'+app.address().port;
    const bad=await fetch(base+'/api/artwork',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mails:['A'],consentRemote:true})});
    assert.ok([409,503].includes(bad.status));
    const pdf=await fetch(base+'/proofs/approved/Final.pdf');assert.equal(pdf.status,200);assert.match(pdf.headers.get('content-type'),/application\/pdf/);
  }finally{await new Promise(resolve=>app.close(resolve));}
});
