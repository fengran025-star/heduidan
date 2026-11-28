import {displayValue,examples} from './catalog.js';
import {batchScope} from './reconcile.js';
import {compareHandoff,handoffComparison,sampleHandoff,versionLabel,MAX_HANDOFFS} from './handoffs.js';
import {button,esc,pill} from './views.js';

export function versionModeBar(mode){
  return `<div class="version-switch" role="group" aria-label="对照方式"><span>对照方式</span><div>${[
    ['letters','相邻买家来信'],['factory','工厂交接版']
  ].map(([id,label])=>button(label,'version-mode',`data-x="${id}" aria-pressed="${mode===id}"`,mode===id?'active':'')).join('')}</div></div>`;
}

export function canPractice(c){
  const original=examples.find(e=>e.id==='revision');
  return c.example==='revision'&&c.mails.length===2&&original.mails.every((m,i)=>m.text===c.mails[i].text);
}

export function selectedHandoff(c,selection,sample=sampleHandoff(c)){
  if(selection==='sample'&&sample)return sample;
  return c.handoffs.find(h=>String(h.version)===selection)||c.handoffs.at(-1)||sample;
}
export function lockedHandoffText(item){
  return item.demo?'演练假设 · 首封询盘基准\n'+item.note+'\n\n'+item.body:item.body;
}

const localTime=iso=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',hour12:false}).format(new Date(iso));
const timeTag=iso=>`<time datetime="${esc(iso)}" title="${esc(iso)}">${esc(localTime(iso))}</time>`;
const goOutput=()=>button('返回交接输出','tab','data-x="out"','linkbtn');

function sourceButton(proof,key){
  if(!proof)return '';
  return button(proof.label+' · 看原信','source',`data-mid="${esc(proof.mailId)}" data-start="${proof.start}" data-end="${proof.end}" data-x="${esc(key)}"`,'linkbtn factory-proof');
}

function fieldValue(key,row){
  if(!row)return '<span class="factory-absent">未记录</span>';
  const state=row.state;
  const alert=state.includes('停止')||state.includes('暂停')||state.includes('撤回')||state.includes('取消');
  return `<strong>${esc(row.value?displayValue(key,row.value):'—')}</strong><small class="${alert?'blocked':state==='待核'?'pending':''}">${esc(state)}</small>`;
}

function currentEvidence(change,a){
  const row=a.byKey[change.key],evidence=change.kind==='状态变化'?change.after?.proof:change.after?.valueProof;
  if(!evidence)return '—';
  if(row?.manual&&evidence==='人工依据 · '+row.manual.note)return `<details class="manual-proof"><summary>人工依据</summary><p>${esc(row.manual.note)}</p></details>`;
  const candidate=[row?.history.at(-1),a.production,a.lineHolds?.get(change.key),a.lineReleases?.get(change.key),a.dispatchHold,a.issues.find(i=>i.flag&&i.keys.includes(change.key))?.flag];
  const matches=f=>f&&f.label+' · '+f.quote===evidence;
  const proof=candidate.find(matches)||a.rows.map(r=>r.history.at(-1)).find(matches);
  return proof?sourceButton(proof,change.key):esc(evidence);
}
function changeTable(items,a){
  if(!items.length)return '';
  const rows=items.map(change=>`<tr><th scope="row"><strong>${esc(change.title)}</strong><small>${esc(change.kind)}</small></th><td class="factory-before" data-label="基准">${fieldValue(change.key,change.before)}</td><td class="factory-after" data-label="当前">${fieldValue(change.key,change.after)}</td><td class="factory-evidence">${currentEvidence(change,a)}</td></tr>`);
  return `<table class="factory-table"><thead><tr><th>变动字段</th><th>对照基准</th><th>当前记录</th><th>核对依据</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
function changeRows(diff,a){
  const fileRows=(diff.fileChanges||[]).map(f=>'<p><strong>'+esc(f.sku)+' 图稿</strong> · '+esc(f.before?(f.before.active||'待核')+' / '+f.before.status:'未登记')+' → '+esc(f.after?(f.after.active||'待核')+' / '+f.after.status:'未登记')+'</p>').join('');
  const semanticRows=(diff.semanticChanges||[]).map(l=>'<p><strong>'+esc(l.sku)+'</strong> · '+esc(l.before||'未登记')+' → '+esc(l.after||'待重新核对')+'</p>').join('');
  if(!diff.changes.length)return (fileRows+semanticRows)||'<p class="factory-same">规格值和核对状态均与基准一致。</p>';
  const values=diff.changes.filter(i=>i.kind!=='状态变化'),states=diff.changes.filter(i=>i.kind==='状态变化');
  const common=a.production?states.filter(i=>i.after?.state==='历史规格，停止执行'):[];
  if(common.length<2)return fileRows+semanticRows+changeTable([...values,...states],a);
  const independent=states.filter(i=>!common.includes(i));
  return fileRows+semanticRows+changeTable([...values,...independent],a)+`<details id="shared-state" class="factory-shared"><summary>${common.length} 项规格随整单停止执行 · 查看字段</summary>${changeTable(common,a)}</details>`;
}

function followUp(diff,a){
  if(!diff.outstanding.length&&!diff.closed.length)return '';
  const current=diff.outstanding.map(i=>{
    const issue=a.issues.find(item=>item.id===i.id);
    return `<li><strong>${esc(i.title)}</strong><span>${esc(i.detail)}</span>${issue?.flag?sourceButton(issue.flag,'issue-'+i.id):''}</li>`;
  }).join('');
  return `<section class="factory-tasks"><h3>当前待核 · ${diff.outstanding.length} 项</h3>${current?`<ul>${current}</ul>`:'<p class="note">当前待核清单已清空。</p>'}${diff.closed.length?`<details><summary>已从基准待核清单移出 · ${diff.closed.length} 项</summary><ul>${diff.closed.map(i=>`<li>${esc(i.title)}</li>`).join('')}</ul></details>`:''}</section>`;
}

export function factoryView(c,a,s){
  if(!c.mails.length)return `<section class="panel blank"><h2>先录入第一封买家来信</h2><p>有原信后，就可以登记交给工厂的第一版。</p><div class="factory-empty-actions">${button('添加第一封来信','add','','btn primary')}${goOutput()}</div></section>`;
  const sample=sampleHandoff(c),selected=selectedHandoff(c,s.factoryBase,sample);
  const register=button('登记当前交接 V'+(c.handoffs.length+1),'register-handoff','','btn primary');
  if(!selected)return `<section class="panel blank"><h2>本单尚未登记工厂交接版</h2><p>交给工厂时，填写接手人或用途并登记当前正文。之后的修订就能与这份原件对照。</p><div class="factory-empty-actions">${register}${goOutput()}</div></section>`;
  const {baseline,target}=handoffComparison(selected,c,a);
  const diff=compareHandoff(baseline||selected,c,a,target);
  const rangeLabel=baseline?versionLabel(baseline)+' → '+(target?versionLabel(target):'未登记工作稿'):'首次登记 · '+versionLabel(selected);
  const registration=target?pill('当前稿已登记为 V'+target.version,'clear'):c.handoffs.length>=MAX_HANDOFFS?button('管理换班档案','manage','','btn'):register;
  const originalFile=button(selected.demo?'下载假设基准 TXT':'下载 V'+selected.version+' 原件 TXT','download-locked','','small');
  const choices=[...c.handoffs].reverse();if(sample)choices.push(sample);
  const selector=`<label for="factory-base">查看交接原件</label><select id="factory-base">${choices.map(h=>{
    const label=versionLabel(h)+(h.demo?'（假设）':' · '+h.note);
    return `<option value="${h.demo?'sample':h.version}" ${h.version===selected.version?'selected':''}>${esc(label)}</option>`;
  }).join('')}</select>`;
  const selectedDetails=selected.demo?'<p class="factory-demo-note">演练假设 · 假定工厂只收到第一封询盘。</p>':`<p class="factory-record-note">${timeTag(selected.at)} 登记<br>对象 / 用途 · ${esc(selected.note)}</p>`;
  const practice=canPractice(c)?button('录入买家确认（演练）','practice-mail','','small'):'';
  const changes=diff.changes.filter(i=>i.kind!=='状态变化').length,states=diff.changes.length-changes;
  const counts=[changes?`${changes} 项规格值变动`:'',states?`${states} 项仅状态变化`:''].filter(Boolean).join(' · ');
  const instructions=a.issues.filter(i=>i.flag&&(i.kind==='stop'||i.kind==='logistics'));
  const limits=a.artworks.filter(row=>row.permit&&row.releaseLimit).map(row=>`<div>${esc(row.sku+' · '+batchScope(row.releaseLimit))} ${sourceButton(row.decision,row.key)}</div>`).join('');
  const currentAction=a.reviewWorkflow?'<p class="note">此版本按逐字段人工签核生成。</p>':instructions.length||limits?`<div class="factory-stop"><strong>买家执行指令</strong>${limits}${instructions.map(i=>`<div><span lang="en">“${esc(i.flag.quote)}”</span> ${sourceButton(i.flag,i.id)}${i.flag.origin==='operator'?'<p class="note">跟单员核阅 · '+esc(i.flag.note)+'</p>':''}</div>`).join('')}</div>`:'';
  return `<section class="panel factory-panel" aria-labelledby="factory-title"><div class="factory-head"><div><h2 id="factory-title" tabindex="-1">工厂交接版本</h2><p class="note">本单已登记 ${c.handoffs.length} 版${c.handoffs.length>=MAX_HANDOFFS?'，已达上限。可下载换班档案留存。':''}</p></div>${registration}</div>
  <div class="factory-pair"><div>${selector}${selectedDetails}<div class="factory-original"><span class="factory-status">当时 · ${esc(selected.status)}</span>${originalFile}</div></div><div><span class="factory-kicker">${esc(rangeLabel)}</span><strong class="factory-current">${esc(diff.status)}</strong><p class="factory-record-note">${c.mails.length} 封买家来信${counts?' · '+counts:''}</p>${practice}</div></div>
  ${currentAction}<div class="factory-sectionhead"><h3>工厂要核对的变化</h3>${baseline?button('下载改版通知 TXT','download-change','','small'):''}</div>${baseline?changeRows(diff,a):'<p class="factory-same">首版原件已登记。工作稿修订后可下载改版通知。</p>'}${followUp(diff,a)}
  <div class="factory-record"><details><summary>${selected.demo?'查看假设基准正文':'查看 '+esc(versionLabel(selected))+' 的登记原文'}</summary><pre class="exporttext" id="locked-preview">${esc(lockedHandoffText(selected))}</pre></details>${goOutput()}</div></section>`;
}
