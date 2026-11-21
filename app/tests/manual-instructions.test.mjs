import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase,composeReply,composeHandover} from '../public/reconcile.js';
import {extractMail} from '../public/extract.js';
import {exportArchive,readArchive} from '../public/store.js';
import {instructionParts,instructionVariants,validatedInstruction,recordInstruction,revokeInstruction,reanchorInstructions,invalidateUnanchored,MAX_INSTRUCTIONS} from '../public/manual-instructions.js';

const first='We confirm a total of 800 folding cartons across two designs: 500 blue and 300 sand. External dimensions: 90 x 60 x 40 mm. Please deliver by 18 March.';
const unfamiliar='Let the ink knives stay in their cabinet for this whole job.';
const note='买家要求整单印刷先等待，下一个签发前不装机。';
const order=()=>createCase('海岸茶盒 · 人工核阅',[{label:'首封订数',text:first},{label:'工序习语',text:unfamiliar}]);
const record=(c,k='production',action='hold',extra={})=>recordInstruction(c,c.mails[1].id,{kind:k,action,quote:unfamiliar,note,...extra});
const email=(text,label='后续信')=>extractMail(text,label,crypto.randomUUID());
const reply=(c,a)=>composeReply(c,a,new Set(a.issues.map(i=>i.id)));

test('陌生买家表述经人工核阅改变中英交接，后面一封信的印刷放行可覆盖早先暂停',()=>{
  const c=order(),before=reviewCase(c);assert.equal(before.production,null);assert.ok(before.issues.some(i=>i.flag?.kind==='coverage'));
  const entry=record(c),after=reviewCase(c);assert.equal(after.production.origin,'operator');assert.equal(after.production.instructionId,entry.id);
  assert.equal(after.production.index,1);assert.equal(after.production.note,note);assert.equal(after.production.quote,unfamiliar);
  assert.match(reply(c,after),/hold printing for this order/);assert.match(composeHandover(c,after),/跟单员核阅买家指令/);assert.ok(composeHandover(c,after).includes(note));
  c.mails.push(email('Please resume production for the entire order.'));const newer=reviewCase(c);assert.equal(newer.production,null);assert.equal(newer.wholeRelease.index,2);
  assert.doesNotMatch(reply(c,newer),/hold printing for this order/);assert.ok(newer.flags.some(f=>f.instructionId===entry.id));
});

test('核阅只能引用唯一的一条本次原句，转发、转述、抄错、重复及截掉否定词均不可用',()=>{
  const c=order(),m=c.mails[1],bad=[unfamiliar.toLowerCase(),'ink knives stay in their cabinet','Not in this order.'];
  for(const quote of bad)assert.throws(()=>record(c,'production','hold',{quote}),/完整原句/);
  const no='Do not give this job back to the press operator.';const sources=[no,'The broker wrote:','Give this job back to the press operator.'].join('\n');
  assert.deepEqual(instructionParts(email(sources)).map(p=>p.quote),[no]);
  assert.equal(instructionParts(email(unfamiliar+'\n'+unfamiliar)).length,0);
  assert.equal(instructionParts(email('> '+unfamiliar+'\n-----Original Message-----\n'+no)).length,0);
  assert.equal(instructionParts(email('For reference only, keep the presses idle.')).length,0);
  assert.throws(()=>record(c,'production','hold',{note:'   '}),/核阅依据/);assert.throws(()=>record(c,'production','cancel'),/范围/);
  const e=record(c);assert.equal(validatedInstruction({...e,origin:'rule'},m),null);assert.equal(validatedInstruction({...e,start:e.start+1},m),null);
  assert.throws(()=>record(c,'production','resume'),/先撤回/);
});

test('只可选择该封收件时已有的款式，允许独立记录发运、样品与机位',()=>{
  const c=order();const blue='The blue ink knives are to stay in their cabinet.',dock='Our outbound gate is to stay shut for now.',bench='The sand bench models have our blessing.',reserve='The machine window should stay beside our name.',remove='Remove our name from that machine window.';
  c.mails[1]=email([blue,dock,bench,reserve].join('\n'),'分段指令');c.mails.push(email('Please add 50 coral cartons.'));
  assert.deepEqual(instructionVariants(c,c.mails[1].id).sort(),['v:blue','v:sand']);assert.throws(()=>record(c,'lineInstruction','resume',{key:'v:coral'}),/尚无此款/);
  assert.throws(()=>record(c,'production','resume',{key:'v:blue'}),/范围/);assert.throws(()=>record(c,'lineInstruction','hold'),/范围/);
  const line=record(c,'lineInstruction','hold',{key:'v:blue',quote:blue}),ship=record(c,'dispatchInstruction','hold',{quote:dock,note:'出货门保持关闭，单独暂停发运。'}),sample=record(c,'samplePermission','allow',{key:'v:sand',quote:bench,note:'买家只给沙色样品许可。'}),slot=record(c,'slotReservation','keep',{quote:reserve,note:'机位先记在买家名下。'});
  const a=reviewCase(c);assert.equal(a.lineHolds.get('v:blue').instructionId,line.id);assert.equal(a.dispatchHold.instructionId,ship.id);
  assert.equal(a.samplePermissions.get('v:sand').instructionId,sample.id);assert.equal(a.reservations.get('*').instructionId,slot.id);
  assert.equal(a.production,null);assert.equal(a.wholeRelease,null);assert.equal(a.dispatchRelease,null);
  revokeInstruction(c,slot.id);const m=email(remove,'机位改动');c.mails.push(m);
  const withdrawal=recordInstruction(c,m.id,{kind:'slotReservation',action:'withdraw',quote:remove,note:'买家要求撤销此前的排期占位。'});assert.equal(reviewCase(c).reservationWithdrawals.get('*').instructionId,withdrawal.id);
});

test('撤回保留人工记录，重新判定与重开档案均维持精确的原句、范围和依据',()=>{
  const c=order();const original=record(c);assert.equal(revokeInstruction(c,original.id),original);assert.equal(revokeInstruction(c,original.id),null);
  assert.equal(validatedInstruction(original,c.mails[1],c),null);const replacement=record(c,'production','resume');
  const restored=readArchive(exportArchive(c));assert.deepEqual(restored.instructions,c.instructions);assert.equal(reviewCase(restored).wholeRelease.instructionId,replacement.id);
  const old=JSON.parse(exportArchive(c));delete old.order.instructions;assert.deepEqual(readArchive(JSON.stringify(old)).instructions,[]);
  const damaged=JSON.parse(exportArchive(c));damaged.order.instructions[1].quote='Made-up sentence.';assert.throws(()=>readArchive(JSON.stringify(damaged)),/无法验证/);
  const duplicated=JSON.parse(exportArchive(c));duplicated.order.instructions.push({...duplicated.order.instructions[1],id:'different'});assert.throws(()=>readArchive(JSON.stringify(duplicated)),/无法验证/);
});

test('编辑原信时唯一原句可重新定位；丢失的原句只保留历史，恢复旧正文也不会自动放行',()=>{
  const c=order(),entry=record(c,'production','resume');const previous=c.mails[1],moved=email('Hi Lin,\n\n'+unfamiliar,'更正排版');c.mails[1]=moved;
  assert.equal(reanchorInstructions(c,previous,moved),0);assert.equal(entry.start,9);assert.equal(validatedInstruction(entry,moved,c).origin,'operator');
  const erased=email('We will write back tomorrow.','更正原句');c.mails[1]=erased;assert.equal(reanchorInstructions(c,moved,erased),1);
  assert.ok(entry.invalidatedAt);assert.equal(validatedInstruction(entry,erased,c),null);assert.equal(reviewCase(c).wholeRelease,null);
  const restored=readArchive(exportArchive(c));assert.deepEqual(restored.instructions,c.instructions);assert.equal(restored.instructions[0].quote,unfamiliar);
  const putBack=email(unfamiliar);restored.mails[1]=putBack;reanchorInstructions(restored,erased,putBack);assert.equal(reviewCase(restored).wholeRelease,null);
});

test('单款的早先依据消失后，原句仍在也不能凭此指令新造款式；历史数量有明示上限',()=>{
  const c=order(),entry=record(c,'lineInstruction','resume',{key:'v:sand'});c.mails[0]=email('We confirm a total of 800 cartons for one blue design.');
  assert.equal(invalidateUnanchored(c),1);assert.ok(entry.invalidatedAt);assert.equal(reviewCase(c).lineReleases.has('v:sand'),false);
  const d=order();for(let i=0;i<MAX_INSTRUCTIONS;i++)revokeInstruction(d,record(d).id);assert.throws(()=>record(d),/48/);
});
