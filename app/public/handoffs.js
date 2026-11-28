import {reviewActive,reviewProducts,currentDecisions,reviewedText,fieldLabel,labelValue} from './field-review.js';
import {displayValue,examples,fieldInfo,fieldName} from './catalog.js';
import {batchScope,composeHandover,handoverFieldState,handoverStatus,reviewCase,valueKey} from './reconcile.js';
import {keyForVariant} from './extract.js';
import {artworkStatus} from './artwork.js';
import {semanticLineText} from './semantic-output.js';

export const MAX_HANDOFFS=12;
const cleanKey=key=>typeof key==='string'&&(Object.hasOwn(fieldInfo,key)||(key.startsWith('v:')&&keyForVariant(key.slice(2))===key));
const bounded=(x,max)=>typeof x==='string'&&x.length<=max;
const fieldStates=new Set(['历史规格，停止执行','原授权已撤回','买家取消','待核','未提供','人工确认','人工采纳 AI 原句','原文明确','该款暂停','款名已更正','发运暂缓','买家单款放行','首批限量放行']);

function fieldSnapshot(a,row){
  const last=row.history.at(-1);
  const hold=a.production||a.lineHolds?.get(row.key)||(row.key==='dispatch'&&a.dispatchHold);
  const dated=row.key==='date'&&row.value?['delivery','dispatch'].map(k=>a.byKey[k]).find(r=>r?.value&&valueKey('date',r.value)===valueKey('date',row.value))?.history.at(-1):null;
  const released=a.lineReleases?.get(row.key);
  const active=hold||a.issues.find(i=>i.flag&&i.keys.includes(row.key))?.flag||dated||released;
  let state=handoverFieldState(a,row);
  if(!a.production&&a.lineHolds?.has(row.key))state=a.lineHolds.get(row.key).cancelledLine?'买家取消':'该款暂停';
  else if(!a.production&&row.key==='dispatch'&&a.dispatchHold)state='发运暂缓';
  else if(released&&state==='原文明确')state=released.releaseLimit?'首批限量放行':'买家单款放行';
  const evidence=active||last;
  const valueProof=row.manual?'人工依据 · '+row.manual.note:last?last.label+' · '+last.quote:'';
  return {key:row.key,value:row.value,state,
    valueProof,proof:active&&evidence?evidence.label+' · '+evidence.quote:valueProof};
}

function artworkSnapshots(a){
  return (a.artworks||[]).map(row=>({key:row.key,sku:row.sku,active:row.active,status:artworkStatus(row),signed:row.check?.signed.digest||'',factory:row.check?.factory.digest||''}));
}
function factsFor(c,a){
  if(reviewActive(c))return {status:'按人工签核交接',fields:[],artworks:[],issues:[],body:reviewedText(c,'zh',a),
    semantic:reviewProducts(c).map(r=>({sku:r.sku,text:[...currentDecisions(c,r)].map(([f,d])=>fieldLabel(f)+' · '+({accept:'已确认',correct:'已改值',reject:'已拒绝'}[d.action])+' · '+labelValue(d.value??'')+' · '+d.note).join(' / ').slice(0,5000)||'待人工签核'}))};
  return {status:handoverStatus(a),fields:a.rows.map(row=>fieldSnapshot(a,row)),
    ...(a.semanticLines?.length?{semantic:a.semanticLines.map(l=>({sku:l.sku,text:semanticLineText(l)}))}:{}),
    issues:a.issues.map(i=>({id:i.id,title:i.title,detail:i.detail})),artworks:artworkSnapshots(a),body:composeHandover(c,a)};
}

export function registerHandoff(c,a,note){
  const text=String(note||'').trim();
  if(!c.mails.length)throw Error('先录入买家来信。');
  if(!text||text.length>160)throw Error('请填写 1 至 160 字的交接对象或用途。');
  if(c.handoffs.length>=MAX_HANDOFFS)throw Error('本单已登记 12 版。请导出询盘档案留存，再开始新的跟单记录。');
  const data=factsFor(c,a);
  if(c.handoffs.at(-1)?.body===data.body)throw Error('当前交接内容与上一版一致，可以直接下载上一版。');
  const item={version:(c.handoffs.at(-1)?.version||0)+1,at:new Date().toISOString(),note:text,...data};
  c.handoffs.push(item);
  return item;
}

export function readHandoff(item){
  if(!item||!Number.isInteger(item.version)||item.version<1||item.version>MAX_HANDOFFS||
     !bounded(item.at,30)||!Number.isFinite(Date.parse(item.at))||!bounded(item.note,160)||!bounded(item.status,140)||
     !bounded(item.body,9*1024*1024)||!Array.isArray(item.fields)||!Array.isArray(item.issues))return null;
  if(!item.fields.every(f=>f&&cleanKey(f.key)&&bounded(f.value,120)&&fieldStates.has(f.state)&&bounded(f.proof,6300)&&(f.valueProof===undefined||bounded(f.valueProof,6300)))||
     !item.issues.every(i=>i&&bounded(i.id,900)&&bounded(i.title,220)&&bounded(i.detail,900000)))return null;
  const artworks=item.artworks||[];
  if(item.semantic!==undefined&&(!Array.isArray(item.semantic)||item.semantic.length>24||
    !item.semantic.every(l=>l&&bounded(l.sku,96)&&bounded(l.text,5000))))return null;
  if(!Array.isArray(artworks)||artworks.length>24||!artworks.every(r=>r&&cleanKey(r.key)&&bounded(r.sku,36)&&bounded(r.active,105)&&bounded(r.status,60)&&[r.signed,r.factory].every(v=>v===''||typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))))return null;
  return {version:item.version,at:item.at,note:item.note,status:item.status,body:item.body,artworks,
    ...(item.semantic?{semantic:item.semantic.map(({sku,text})=>({sku,text}))}:{}),
    fields:item.fields.map(({key,value,state,proof,valueProof})=>({key,value,state,proof,valueProof:valueProof??proof})),
    issues:item.issues.map(({id,title,detail})=>({id,title,detail}))};
}

export function sampleHandoff(c){
  const first=examples.find(e=>e.id==='revision').mails[0];
  if(c.example!=='revision'||c.mails.length<2||c.mails[0].text!==first.text)return null;
  const original={...c,mails:[{...c.mails[0],proposals:[],accepted:[]}],decisions:[],handled:[],references:[]};
  return {version:0,at:'',note:'假定打样同事先收到第一封询盘',demo:true,...factsFor(original,reviewCase(original))};
}
export function versionLabel(item){
  return item.demo?'示例基准 · 首封询盘':'交接 V'+item.version;
}
export function handoffComparison(selected,c,a){
  const latest=c.handoffs.at(-1);
  const target=latest&&latest.body===composeHandover(c,a)?latest:null;
  const baseline=target&&selected.version===target.version?c.handoffs.at(-2):selected;
  return {baseline:baseline||null,target};
}
export function compareHandoff(previous,c,a,target=null){
  const working=reviewActive(c)&&!target?factsFor(c,a):null;
  const currentFields=target?target.fields:working?working.fields:a.rows.map(row=>fieldSnapshot(a,row));
  const before=new Map(previous.fields.map(r=>[r.key,r]));
  const after=new Map(currentFields.map(r=>[r.key,r]));
  const changes=[];
  for(const key of new Set([...before.keys(),...after.keys()])){
    const old=before.get(key),next=after.get(key);
    if(!old?.value&&!next?.value&&(!old||!next||old.state===next.state))continue;
    const changed=valueKey(key,old?.value)!==valueKey(key,next?.value);
    if(!changed&&old?.state===next?.state)continue;
    changes.push({key,title:a.byKey[key]?.title||fieldName(key),before:old,after:next,
      kind:!old?.value&&next?.value?'新增':old?.value&&!next?.value?'撤回或移除':changed?'改值':'状态变化'});
  }
  const outstanding=target?target.issues:a.issues.map(i=>({id:i.id,title:i.title,detail:i.detail}));
  const closed=previous.issues.filter(i=>!outstanding.some(n=>n.id===i.id));
  const currentArt=target?target.artworks||[]:working?working.artworks:artworkSnapshots(a);
  const oldArt=new Map((previous.artworks||[]).map(r=>[r.key,r])),newArt=new Map(currentArt.map(r=>[r.key,r]));
  const fileChanges=[];
  for(const key of new Set([...oldArt.keys(),...newArt.keys()])){
    const before=oldArt.get(key),after=newArt.get(key);
    if(!before||!after||['active','status','signed','factory'].some(k=>before[k]!==after[k]))fileChanges.push({sku:(after||before).sku,before,after});
  }
  const oldSem=new Map((previous.semantic||[]).map(l=>[l.sku,l.text]));
  const currentSem=new Map((target?target.semantic||[]:working?working.semantic:(a.semanticLines||[]).map(l=>({sku:l.sku,text:semanticLineText(l)}))).map(l=>[l.sku,l.text]));
  const semanticChanges=[...new Set([...oldSem.keys(),...currentSem.keys()])].filter(k=>oldSem.get(k)!==currentSem.get(k))
    .map(sku=>({sku,before:oldSem.get(sku)||'',after:currentSem.get(sku)||''}));
  return {changes,closed,outstanding,fileChanges,semanticChanges,previousStatus:previous.status,status:target?target.status:handoverStatus(a)};
}
const describe=(key,row)=>row?displayValue(key,row.value)+'〔'+row.state+'〕':'未记录';
export function changeNotice(selected,c,a,comparison=handoffComparison(selected,c,a)){
  const {baseline:previous,target}=comparison;
  if(!previous)return '';
  const diff=compareHandoff(previous,c,a,target);
  const lines=['彩盒改版通知',c.name,'对照版本 · '+versionLabel(previous)+' / '+previous.note,
    '目标版本 · '+(target?versionLabel(target)+' / '+target.note:'未登记工作稿'),
    '本次交接 · '+diff.status,'','请打样同事核对以下变化。生产执行情况以工厂回执为准。',''];
  if(!diff.changes.length&&!diff.fileChanges.length&&!diff.semanticChanges.length)lines.push('本次没有规格数值或核对状态的变化。');
  for(const l of diff.semanticChanges)lines.push('分款交接变更 · '+l.sku,'原记录 · '+(l.before||'未登记'),'当前 · '+(l.after||'待重新核对'));
  for(const f of diff.fileChanges){
    const describeFile=r=>r?(r.active||'待核')+' · '+r.status+(r.factory?' · 车间 SHA-256 '+r.factory:''):'未登记';
    lines.push('图稿变动 · '+f.sku+' · '+describeFile(f.before)+' → '+describeFile(f.after));
  }
  const shared=a.production?diff.changes.filter(item=>item.kind==='状态变化'&&item.after?.state==='历史规格，停止执行'):[];
  if(shared.length)lines.push('整单生产指令同时影响 '+shared.length+' 项原有规格，数值仍保留作历史参考。');
  for(const item of diff.changes){
    if(shared.includes(item))continue;
    lines.push('['+item.kind+'] '+item.title+' · '+describe(item.key,item.before)+' → '+describe(item.key,item.after));
    const evidence=item.kind==='状态变化'?item.after?.proof:item.after?.valueProof;
    if(evidence)lines.push('  当前依据 · '+evidence);
  }
  if(diff.outstanding.length){lines.push('','本次仍待确认');for(const i of diff.outstanding)lines.push('• '+i.title+' — '+i.detail);}
  if(diff.closed.length){lines.push('','已从待核清单移出');for(const i of diff.closed)lines.push('• '+i.title);}
  const stops=a.issues.filter(i=>i.flag&&(i.locked||i.kind==='stop'));
  if(stops.length){lines.push('','买家执行指令');for(const i of stops)lines.push('• '+i.flag.label+' · '+i.flag.quote);}
  if(a.samplePermissions?.size||a.reservations?.size||a.reservationWithdrawals?.size||a.lineReleases?.size||a.wholeRelease||a.dispatchRelease){
    lines.push('','对应作业范围');
    for(const [label,items] of [['样品',a.samplePermissions],['机位',a.reservations],['撤销机位',a.reservationWithdrawals],['单款放行',a.production?null:a.lineReleases]])
      for(const item of items?.values()||[]){
        const scope=item.releaseLimit?batchScope(item.releaseLimit):label;
        lines.push('• '+scope+' · '+item.label+' · '+item.quote);
      }
    if(!a.production&&a.wholeRelease)lines.push('• 印刷放行 · '+a.wholeRelease.label+' · '+a.wholeRelease.quote);
    if(a.dispatchRelease)lines.push('• 发运放行 · '+a.dispatchRelease.label+' · '+a.dispatchRelease.quote);
  }
  return lines.join('\n');
}
