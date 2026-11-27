import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,manualDecision,composeReply,composeHandover,referenceRecord,sourceQuestion,questionContext,safeModelCheck,safeProposal} from '../public/reconcile.js';
import {registerHandoff,compareHandoff,changeNotice,sampleHandoff} from '../public/handoffs.js';
import {factoryView} from '../public/factory-view.js';
import {exportArchive,readArchive} from '../public/store.js';
import {extractMail} from '../public/extract.js';
import {examples,archivedSearch,sourceAdvice} from '../public/catalog.js';
import {analyse,modelStatus,deepSeekBase,approvedModel} from '../lib/providers.mjs';

const initial='Total: 960 folding cartons. Two designs: 520 blue and 440 sand. Inside dimensions 85 x 50 x 40 mm. Deliver by 19 July 2027.';
const make=(...mails)=>createCase('夜班交接',mails.map((text,n)=>({label:'买家 '+(n+1),text})));
const add=(c,text)=>c.mails.push(extractMail(text,'补充 '+(c.mails.length+1),crypto.randomUUID()));
const reply=c=>{const a=reviewCase(c);return composeReply(c,a,new Set(a.issues.map(i=>i.id)));};

test('工厂基准锁住当时原件，数值变更、影响状态和变更出处可追溯',()=>{
  const c=make(initial),v1=registerHandoff(c,reviewCase(c),'发给夜班打样员'),saved=v1.body;
  assert.throws(()=>registerHandoff(c,reviewCase(c),'重复交接'),/一致/);
  add(c,'Please change the sand version from 440 to 480 cartons.');
  const a=reviewCase(c),diff=compareHandoff(v1,c,a),change=diff.changes.find(i=>i.key==='v:sand');
  assert.deepEqual([change.before.value,change.after.value],['440','480']);assert.equal(change.after.state,'待核');
  assert.match(changeNotice(v1,c,a),/440.*480/);assert.ok(changeNotice(v1,c,a).includes('from 440 to 480'));
  assert.equal(v1.body,saved);assert.ok(!saved.includes('480'));const restored=readArchive(exportArchive(c));
  assert.notEqual(restored.id,c.id);assert.equal(restored.handoffs[0].body,saved);assert.equal(reviewCase(restored).sum,1000);
});
test('最新登记原件可直出相对前一版的通知，未登记的工作稿和手选旧基准各有标记',()=>{
  const c=make(initial);
  let a=reviewCase(c);
  const v1=registerHandoff(c,a,'白班打样组'),firstBody=v1.body;
  assert.equal(changeNotice(v1,c,a),'');
  assert.doesNotMatch(factoryView(c,a,{factoryBase:'1'}),/data-a="download-change"/);
  add(c,'Please change the sand version from 440 to 480 cartons.');
  a=reviewCase(c);
  const draft=changeNotice(v1,c,a);
  assert.match(draft,/目标版本 · 未登记工作稿/);
  assert.match(draft,/440 只[^\n]*480 只/);
  const v2=registerHandoff(c,a,'晚班打样组'),secondBody=v2.body;
  const notice=changeNotice(v2,c,a);
  assert.equal(notice,changeNotice(v1,c,a));
  assert.match(notice,/对照版本 · 交接 V1 \/ 白班打样组\n目标版本 · 交接 V2 \/ 晚班打样组/);
  assert.match(notice,/440 只[^\n]*480 只/);
  assert.doesNotMatch(notice,/本次没有规格/);
  const view=factoryView(c,a,{factoryBase:'2'});
  assert.match(view,/下载 V2 原件 TXT/);
  assert.match(view,/交接 V1 → 交接 V2/);
  const restored=readArchive(exportArchive(c));
  assert.equal(changeNotice(restored.handoffs[1],restored,reviewCase(restored)),notice);
  add(c,'Please change the sand version from 480 to 490 cartons.');
  a=reviewCase(c);
  const next=changeNotice(v2,c,a);
  assert.match(next,/对照版本 · 交接 V2 \/ 晚班打样组\n目标版本 · 未登记工作稿/);
  assert.match(next,/480 只[^\n]*490 只/);
  const v3=registerHandoff(c,a,'制版组');
  assert.match(changeNotice(v3,c,a),/对照版本 · 交接 V2 \/ 晚班打样组\n目标版本 · 交接 V3 \/ 制版组/);
  assert.match(changeNotice(v1,c,a),/440 只[^\n]*490 只/);
  assert.equal(v1.body,firstBody);
  assert.equal(v2.body,secondBody);
});
test('仅停一款时交接版记录该款状态、订数和叫停的买家原句',()=>{
  const c=make(initial),v1=registerHandoff(c,reviewCase(c),'交打样复核');
  add(c,'Sand must stay off the press until its artwork is approved.');
  const diff=compareHandoff(v1,c,reviewCase(c)),row=diff.changes.find(i=>i.key==='v:sand');
  assert.equal(row.before.value,row.after.value);assert.equal(row.after.state,'该款暂停');assert.match(row.after.proof,/off the press/);
  assert.ok(!diff.changes.some(i=>i.key==='v:blue'));
});
test('来源经验经人为选用后才改变两份输出，旧问句随买家答复失效',()=>{
  const c=make('Order total 500 cartons. One design only. The dimensions are 85 x 50 x 40 mm. Deliver by 19 July 2027.');
  const a=reviewCase(c),i=a.issues.find(i=>i.id==='basis'),source=archivedSearch.size[0],advice=sourceAdvice(source);
  const question=sourceQuestion(a,i,advice),before=reply(c);assert.ok(question.includes('manufacturing drawing'));assert.ok(!before.includes(question));
  const ref=referenceRecord({...source,topic:'size',note:'核实尺寸基准',basis:advice.basis,question,context:questionContext(i,a),issueId:i.id,issue:i.title});
  c.references.push(ref);assert.ok(reply(c).includes(question));assert.ok(composeHandover(c,a).includes('待向买家核实 · '+question));
  assert.ok(!composeReply(c,a,new Set()).includes(question));c.references.pop();assert.equal(reply(c),before);c.references.push(ref);
  add(c,'Those dimensions are internal.');assert.ok(!reply(c).includes(question));assert.match(composeHandover(c,reviewCase(c)),/历史追问/);
  assert.equal(sourceQuestion(a,i,sourceAdvice(archivedSearch.timing[0])),'');
});
test('上一班确定的总量经无关来信仍有效，直接数量修改触发复核',()=>{
  const c=make(initial);manualDecision(c,'total','960','买家签回总量');add(c,'Our receiving desk has moved to Bay Q. The order quantity stays the same.');
  assert.ok(reviewCase(c).byKey.total.manual);const restored=readArchive(exportArchive(c));assert.ok(reviewCase(restored).byKey.total.manual);
  add(restored,'Use a revised total of 1,060 cartons.');assert.equal(reviewCase(restored).total,'1060');assert.ok(!reviewCase(restored).byKey.total.manual);
});
test('模型质疑引文须可定位，未经核阅的陌生表述不被解释成自动停厂或买家批准',()=>{
  const q='Keep this project in the yellow tray pending the studio signature.';
  const c=make(initial,q),m=c.mails[1],check=safeModelCheck(q,{scope:'order',variant:'',quote:q});
  assert.ok(check);assert.equal(safeModelCheck(q,{scope:'order',quote:'not in the current mail'}),null);
  assert.equal(safeModelCheck('> '+q,{scope:'order',quote:q}),null);
  m.checks=[check];let a=reviewCase(c);const item=a.issues.find(i=>i.id.startsWith('ai-check-'));assert.ok(item);assert.equal(a.production,null);
  assert.match(composeHandover(c,a),/AI 提醒核阅生产授权/);assert.equal(readArchive(exportArchive(c)).mails[1].checks.length,1);
  c.handled.push({id:item.id,stamp:'test',note:'已与买家核对，这处只指文件归档。'});a=reviewCase(c);assert.ok(!a.issues.some(i=>i.id===item.id));
});
test('DeepSeek 官方只收到本封邮件，旧中转密钥和地址不能触发请求',async()=>{
  const current='The entire run amounts to 875 cartons.',privateHistory='Earlier private order; leave in the browser.';
  const config={cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'test-credential'};
  let calls=0;
  const request=async(url,opts)=>{
    calls++;assert.equal(url,'https://api.deepseek.com/chat/completions');assert.equal(opts.redirect,'error');
    assert.ok(!('x-opencode-session' in opts.headers));assert.equal(opts.headers.authorization,'Bearer test-credential');
    const body=JSON.parse(opts.body);assert.equal(body.model,'deepseek-flash');assert.equal(body.messages.at(-1).content,current);assert.ok(!opts.body.includes(privateHistory));
    return Response.json({model:approvedModel,choices:[{message:{content:JSON.stringify({facts:[{key:'total',value:'875',quote:current}],checks:[]})}}]});
  };
  const result=await analyse(current,{config,request,previous:[privateHistory]});
  assert.equal(result.contextMails,0);assert.equal(result.proposals[0].value,'875');assert.equal(calls,1);
  for(const configOverride of [{cloudKey:''},{cloudKey:'oc_sk_fixture'},{cloudModel:'deepseek-v4-pro'},{cloud:'https://opencode.ai/inference/go/openai/v1'},{cloud:'http://127.0.0.1:11434'}]){
    const cfg={...config,...configOverride};assert.ok(!modelStatus(cfg).available);await assert.rejects(analyse(current,{config:cfg,request}),/未就绪/);
  }
  assert.equal(calls,1);
});
test('上游认证过期、额度不足、模型名不符均停止该次补读',async()=>{
  const config={cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'test-credential'};
  for(const [status,error] of [[401,'cloud_auth'],[403,'cloud_auth'],[402,'cloud_limit'],[429,'cloud_limit']]){
    let calls=0;await assert.rejects(analyse('test',{config,request:async()=>{calls++;return new Response(null,{status});}}),e=>e.serviceCode===error);assert.equal(calls,1);
  }
  await assert.rejects(analyse('test',{config,request:async()=>Response.json({model:'another-model',choices:[]})}),e=>e.serviceCode==='cloud_model_mismatch');
});
test('缺依据的档案不会覆盖当前询盘，原示例不伪称曾给工厂发单',()=>{
  const c=createCase(examples[0].name,examples[0].mails,'revision');assert.equal(c.handoffs.length,0);assert.ok(sampleHandoff(c).demo);
  const doc=JSON.parse(exportArchive(c));doc.order.mails[0].accepted=['missing-proof'];
  assert.throws(()=>readArchive(JSON.stringify(doc)),/引文/);assert.throws(()=>readArchive('{"version":20}'),/档案/);assert.equal(c.handoffs.length,0);
});
test('模型不能把明确否定的工艺或同一句中的错误日期用途当有效规格',()=>{
  const q='Use no gold foil on this carton.';
  assert.equal(safeProposal(q,{key:'foil',value:'gold foil',quote:q}),null);
  const date='Ship the batch on 9 November 2027.';assert.equal(safeProposal(date,{key:'delivery',value:'9 November 2027',quote:date}),null);
});

test('跨句的现信签核线索能落在两端之间，引用旧邮件不能穿过转发分界',()=>{
  const text='The job is off the rota. Only when our studio signs can it return. Keep the card on file.';
  const quote='Only when our studio signs can it return. Keep the card on file.';
  const proposed=safeModelCheck(text,{scope:'timing',variant:'',quote});assert.ok(proposed);assert.equal(text.slice(proposed.start,proposed.end),quote);
  assert.equal(safeModelCheck(text+'\n> old count',{scope:'order',quote:'Keep the card on file.\n> old count'}),null);
  const c=make(initial,text);const m=c.mails[1];m.checks=[proposed];const a=reviewCase(c);
  assert.ok(a.issues.length);assert.ok(!composeHandover(c,a).includes('交接状态 · 当前核对项已闭合'));
  const unknown=make(initial,'The colour desk has put the new request in the special queue for this run.');
  assert.ok(reviewCase(unknown).issues.length);assert.match(composeHandover(unknown,reviewCase(unknown)),/special queue/);
});
test('旧档中曾经采纳的反向工艺值在新版中隔离，原信和历史留给人工核阅',()=>{
  const q='Use no gold foil on this carton.',c=make(q),m=c.mails[0];
  const bad={id:'old-positive',key:'foil',value:'gold foil',quote:q,start:0,end:q.length,origin:'model'};
  m.proposals=[bad];m.accepted=['old-positive'];const moved=readArchive(exportArchive(c)),a=reviewCase(moved);
  assert.equal(moved.mails[0].accepted.length,0);assert.equal(moved.mails[0].invalidated.length,1);
  assert.ok(a.issues.some(i=>i.id.startsWith('prior-')));assert.notEqual(a.byKey.foil?.value,'gold foil');
  assert.equal(readArchive(exportArchive(moved)).mails[0].invalidated.length,1);
});
test('带连字符的款号后缀不能变成图稿数量',()=>{
  const c=make('Total: 820 cartons. Two designs: 500 Aspen-15 and 320 Linen-28. Inside dimensions 80 x 40 x 25 mm. Deliver by 12 July 2027.',
    'Please change the Linen-28 version from 320 to 300 cartons.');
  const a=reviewCase(c);assert.equal(a.byKey.count.value,'2');assert.equal(a.sum,800);assert.ok(a.issues.some(i=>i.id==='sum'));
});

test('云模型数字及带明确计数单位的整数继续受买家原句与款别约束',()=>{
  const q='The entire order amounts to 1,000 cartons.';
  for(const value of [1000,'1,000 cartons'])assert.equal(safeProposal(q,{key:'total',value,quote:q})?.value,'1000');
  for(const value of [650,'1,000 dozen','1,000–1,100 cartons'])assert.equal(safeProposal(q,{key:'total',value,quote:q}),null);
  assert.equal(safeProposal(q,{key:'material',value:1000,quote:q}),null);
});
