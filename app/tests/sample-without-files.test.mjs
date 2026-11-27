import test from 'node:test';
import assert from 'node:assert/strict';
import {createCase,reviewCase} from '../public/reconcile.js';
import {sampleSummary} from '../public/sample-work.js';

const inventory='From: Morgan, Factory\n\nOur job sheet lists 900 Alpine Lamp cartons (LT-A19) and 750 Signal Tower cartons (LT-T72). We can prepare ten physical samples. We could start the print run on Monday.';
const alpineStop='Please take the Alpine Lamp run off the press schedule.';
const signalStop='The Signal Tower run can wait for now.';
const alpineWork='Please assemble three folded samples on the specified board and courier them to our usual Leeds office address.';
const signalWork='Please put together five folded samples and keep all five in your sample room.';
const request=[alpineStop+' '+alpineWork,signalStop+' '+signalWork].join('\n\n');
const read=(...texts)=>reviewCase(createCase('灯具包装',texts.map((text,i)=>({text,label:'M'+(i+1)}))));

test('无文件的两个灯具款独立核对，工厂提供名称和代号，买家决定样品及大货动作',()=>{
  const a=read(inventory,request),alpine=a.sampleLines.get('v:alpine lamp'),signal=a.sampleLines.get('v:signal tower');
  assert.deepEqual([...a.samplePermissions.keys()].sort(),['v:alpine lamp','v:signal tower']);
  assert.equal(a.artworks.length,0);
  assert.equal(a.total,'');
  assert.equal(a.lineReleases.size,0);
  assert.equal(alpine.sku,'Alpine Lamp');
  assert.ok(alpine.aliases.includes('LT-A19'));
  assert.equal(alpine.bulkStatus,'hold');
  assert.equal(alpine.bulkEvidence.quote,alpineStop);
  assert.equal(alpine.ownerEvidence.index,1);
  assert.deepEqual([alpine.work.quantity,alpine.work.make,alpine.work.send,alpine.work.courier,alpine.work.board],[3,true,true,true,true]);
  assert.equal(alpine.work.destination,'our usual Leeds office address');
  assert.match(sampleSummary(alpine.work,'en'),/your usual Leeds office address/);
  assert.equal(signal.bulkStatus,'hold');
  assert.equal(signal.bulkEvidence.quote,signalStop);
  assert.deepEqual([signal.work.quantity,signal.work.make,signal.work.send,signal.work.retainLocation],[5,true,false,'sample room']);
  assert.equal(signal.evidence.quote,signalWork);
  assert.match(sampleSummary(signal.work),/留在样品室，暂不寄出/);
  assert.equal(signal.evidence.index,1);
});

test('追加指令仅更改对应款的寄送或数量，交接保留最新依据',()=>{
  const revision='For Signal Tower, please change the sample quantity to three.';
  const a=read(inventory,request,'For Alpine Lamp, please do not courier the samples yet.\n\n'+revision);
  const alpine=a.sampleLines.get('v:alpine lamp'),signal=a.sampleLines.get('v:signal tower');
  assert.deepEqual([alpine.work.quantity,alpine.work.make,alpine.work.send,alpine.work.deliveryHeld],[3,true,false,true]);
  assert.match(alpine.evidence.quote,/do not courier/);
  assert.equal(signal.work.quantity,3);
  assert.equal(signal.work.retainLocation,'sample room');
  assert.equal(signal.evidence.quote,revision);
});

test('买家从未点名归属的实物动作留待确认，后续买家点名或整单撤销可关闭追问',()=>{
  const q='Please make two folded samples.';
  const open=read(inventory,q);
  assert.equal(open.samplePermissions.size,0);
  assert.deepEqual(open.unassignedSampleEvidence.map(p=>p.quote),[q]);
  assert.deepEqual([...open.sampleLines.values()].map(s=>s.bulkStatus),['pending','pending']);
  const assigned=read(inventory,q,'For Signal Tower, please make two folded samples.');
  assert.equal(assigned.sampleLines.get('v:signal tower').work.quantity,2);
  assert.equal(assigned.sampleLines.get('v:alpine lamp').work,null);
  assert.equal(assigned.unassignedSampleEvidence.length,0);
  const stopped=read(inventory,q,'Cancel the entire purchase order including all samples.');
  assert.equal(stopped.unassignedSampleEvidence.length,0);
  assert.equal(stopped.samplePermissions.size,0);
});

test('未给文件名时只发电子校样，买家段落、媒介及原句一致',()=>{
  const q='Please email a PDF proof only.';
  const a=read(inventory,'The Signal Tower run can wait. '+q);
  const line=a.sampleLines.get('v:signal tower');
  assert.equal(line.work.kind,'digital');
  assert.equal(line.evidence.quote,q);
  assert.equal(Boolean(line.work.make||line.work.send),false);
  assert.match(sampleSummary(line.work),/仅用邮件发送电子校样/);
  assert.match(sampleSummary(line.work,'en'),/will email the digital proof only/);
  assert.ok(sampleSummary(line.work,'en').includes(q));
  assert.equal(a.samplePermissions.has('v:alpine lamp'),false);
  assert.equal(a.artworks.length,0);
});
