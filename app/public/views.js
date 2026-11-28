import {sampleSummary,sampleRestriction} from './sample-work.js';
import {unfiledSampleLines,sampleBulkStatus} from './sample-line.js';
import {handoverDraft} from './handover-draft.js';
import {reviewPanel} from './review-panel.js';
import {reviewActive,reviewedText} from './field-review.js';
import {otherLineWork,semanticLineParts,semanticProofs} from './semantic-output.js';
import {craftFocus,craftQuery,relevantFocus} from './craft-context.js';
import {artworkPath,artworkStatus,fullOrderQuantity} from './artwork.js';
import {fieldInfo,fieldName,displayValue,topics,archivedSearch} from './catalog.js';
import {handoverStatus,currentOperatorInstructions} from './reconcile.js';
import {instructionLabel} from './manual-instructions.js';
import {selectedQuestion} from './reconcile.js';
import {composeReply,composeHandover,reviewCase,valueKey} from './reconcile.js';
export const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const button=(name,action,attrs='',className='btn')=>`<button type="button" class="${className}" data-a="${action}" ${attrs}>${esc(name)}</button>`;
export const pill=(text,status='neutral')=>`<span class="pill ${esc(status)}">${esc(text)}</span>`;
const statusText={clear:'原文明确',manual:'人工确认',conflict:'冲突',revision:'修订待核',review:'待复核',missing:'待确认',withdrawn:'已撤回',cancelled:'已取消',stop:'停止执行',logistics:'发运暂缓'};
const tabNames={artwork:'图稿签样',fields:'规格核对',mails:'买家来信',versions:'版本对照',out:'交接输出'};
const safeLink=(label,url)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const number=v=>Number(v).toLocaleString('en-US');
export function hero(c,a) {
  const n=c.mails.length, diff=a.total&&a.variants.length?a.sum-Number(a.total):null;
  const problem=a.issues.find(i=>i.id==='sum');
  let headline=n?(problem?'分款合计与订单总量不一致':a.conflicts?'原信中有互相矛盾的规格':a.issues.length?'还有 '+a.issues.length+' 项规格需要确认':'本单核心核对项已闭合'):'等待第一封询盘';
  if(a.production)headline=a.issues.find(i=>i.id==='production').title;
  const metric=(label,val,warn=false)=>`<div class="metric ${warn?'warn':''}"><b>${esc(val)}</b><span>${esc(label)}</span></div>`;
  const measurement=a.measure||a.byKey.size;
  return `<section class="hero" aria-label="规格核对摘要"><div class="hero-copy"><div class="meta"><span>核对摘要</span><span>${n} 封来信</span></div><h2>${esc(headline)}</h2><div class="metrics">
  ${metric(a.production?'历史总量 / 只':'订单总量 / 只',a.byKey.total.status==='conflict'?'多值':a.total?number(a.total):'—')}${metric(a.production?'历史分款 / 只':'分款合计 / 只',!a.reliableSum?'待核':a.variants.length?number(a.sum):'—')}${problem&&!a.production?metric('差额 / 只',(diff>0?'+':'')+number(diff),true):metric('待核事项',a.issues.length,!!a.issues.length)}
  </div>${a.issues.length&&n?button('查看待核原句 ↓','issue',`data-x="${esc(a.issues[0].id)}"`,'mobile-proof'):''}</div><div class="drawing"><canvas id="carton" aria-label="折叠彩盒尺寸示意"></canvas><small>${measurement?.value?'尺寸示意 · '+esc(measurement.value):'折叠彩盒 · 结构示意'}</small></div></section>`;
}
export function deskHeader(c,store,a,s){
  const names=new Map();
  const choices=store.cases.map(x=>{
    const sequence=(names.get(x.name)||0)+1;names.set(x.name,sequence);
    return `<option value="${esc(x.id)}" ${x.id===c.id?'selected':''}>${esc(x.name)}${sequence>1?'（同名 '+sequence+'）':''}</option>`;
  }).join('');
  return `<div class="heading"><div><div class="headmeta"><label for="case-select">当前询盘</label><select class="casepick" id="case-select">${choices}</select><span>${c.example?'原创示例':'自建询盘'}</span></div><h1>${esc(c.name)}</h1></div><div class="tools">${button('新建询盘','new')}${button('＋ 添加来信','add','','btn primary')}</div></div>${s.tab==='artwork'||reviewActive(c)?'':hero(c,a)}<div class="viewbar"><nav class="tabs" aria-label="询盘视图">${Object.entries(tabNames).map(([k,v])=>`<button class="tab ${s.tab===k?'active':''}" data-a="tab" data-x="${k}" aria-pressed="${s.tab===k}">${v}${k==='mails'?'<em>'+c.mails.length+'</em>':''}</button>`).join('')}</nav>${button('询盘管理','manage','','linkbtn')}</div>`;
}
function rowStatus(r,a){
  if(a.production)return ['停止执行','stop'];
  if(a.lineHolds?.get(r.key)?.cancelledLine)return ['买家取消','stop'];
  if(a.lineHolds?.has(r.key))return ['该款暂停','stop'];
  if(r.key==='dispatch'&&a.dispatchHold)return ['发运暂缓','stop'];
  if(r.history.at(-1)?.renamedTo)return ['款名已更正','neutral'];
  if(a.issues.some(i=>i.kind==='conflict'&&i.keys.includes(r.key)))return ['数量冲突'.replace('数量',r.group==='qty'?'数量':'规格'),'conflict'];
  if(r.status==='withdrawn')return ['已撤回','conflict'];
  if(r.status==='missing'&&r.optional)return ['未提供','neutral'];
  if(r.status==='clear'&&a.affected.has(r.key))return ['待核对','missing'];
  if(r.status==='clear'&&r.history.at(-1)?.origin==='model')return ['已采纳 AI 原句','model'];
  return [statusText[r.status]||'待核对',r.status];
}
function sourceJump(f,label='看原信'){
  return button(label,'source',`data-mid="${esc(f.mailId)}" data-start="${f.start}" data-end="${f.end}"`,'linkbtn');
}
function proofBlock(f) {
  const kind=f.origin==='operator'?'跟单员核阅的买家指令':f.origin==='model'?'人工采纳 AI 提议':f.origin==='model-check'?'AI 提醒核阅的买家原句':'买家原句';
  return `<div class="proof"><div class="proof-header"><span>${esc(f.label)} · ${kind}</span>${sourceJump(f)}</div><blockquote lang="en">${esc(f.quote)}</blockquote>${f.origin==='operator'?'<p class="note">人工依据 · '+esc(f.note)+'</p>':''}</div>`;
}
export function fields(c,a,s) {
  if(reviewActive(c)&&c.artworkRead?.reviewDraft){
    const specifications=a.rows.filter(r=>r.value&&['size','basis','delivery','dispatch','material','finish'].includes(r.key));
    const summary=specifications.length?'<section class="panel pad"><h2>来信规格摘录</h2><dl>'+specifications.map(r=>'<dt>'+esc(r.title)+'</dt><dd>'+esc(displayValue(r.key,r.value))+'</dd>').join('')+'</dl></section>':'';
    return summary+(reviewPanel(c)||'<section class="panel pad">来信已变化，请重新联读。'+button('查看图稿签样','tab','data-x="artwork"','btn')+'</section>');
  }
  if(!c.mails.length)return `<section class="panel blank"><h2>这张询盘还没有来信</h2><p>粘贴买家的第一封邮件，建立规格与原句的对应关系。</p>${button('添加第一封来信','add','','btn primary')}</section>`;
  const selected=s.choice;
  const issue=selected?.type==='issue'?a.issues.find(i=>i.id===selected.id):null;
  const row=selected?.type==='row'?a.byKey[selected.id]:null;
  const list=a.rows.filter(r=>s.filter!=='pending'||a.affected.has(r.key));
  const area=list.length?`<table class="fieldtable"><thead><tr><th>规格字段</th><th>当前记录</th><th>核对状态</th></tr></thead><tbody>${list.map(r=>{
    const [title,status]=rowStatus(r,a),focus=row?.key===r.key||issue?.keys.includes(r.key);
    return `<tr class="${focus?'focus':''}" data-key="${esc(r.key)}"><td><button class="fieldbtn" data-a="row" data-x="${esc(r.key)}">${esc(r.title)}</button></td><td>${r.old?'<del>'+esc(displayValue(r.key,r.old.value))+'</del>':''}${esc(displayValue(r.key,r.value))}</td><td>${pill(title,status)}</td></tr>`;}).join('')}</tbody></table>`:'<p class="blank">当前字段没有待核项。</p>';
  const focusKey=relevantFocus(c,a);
  const lookup=focusKey?'<div class="related-search"><span>这笔订单涉及'+esc(craftFocus[focusKey].label)+'</span>'+button('查知乎工艺经验','context-library','data-x="'+focusKey+'"','small')+'</div>':'';
  return lookup+`<div class="deskgrid"><section class="panel"><div class="paneltop"><div class="sectionhead"><h2>规格清单</h2><div class="filters" aria-label="筛选字段">${['all','pending'].map(k=>`<button data-a="filter" data-x="${k}" class="${k===s.filter?'active':''}" aria-pressed="${k===s.filter}">${k==='all'?'全部':'待核'}</button>`).join('')}</div></div></div>
  ${area}<div class="panelbottom">${button('查看原信与 AI 补读','tab','data-x="mails"','linkbtn')}${button('＋ 人工记录','manual','','linkbtn')}</div></section>
  <aside class="panel inspector" id="inspector"><div class="issue-tabs" aria-label="待核事项">${a.issues.length?a.issues.map((i,n)=>button((n+1)+' '+i.title.replace(/待(?:确认|复核)$/, ''),'issue',`data-x="${esc(i.id)}" aria-pressed="${issue?.id===i.id}"`,'chip '+(issue?.id===i.id?'active':''))).join(''):pill('核心项已闭合','clear')}</div><div class="pad">${issue?issueDetail(c,a,issue):row?fieldDetail(a,row):'<h2>原句与核对依据</h2><p class="note">选择左侧字段查看对应来信。</p>'}</div></aside></div>`;
}
function issueDetail(c,a,i){
  const history=[];
  for(const k of [...i.keys,...(i.evidenceKeys||[])]){const h=a.byKey[k]?.history||[];history.push(...(i.kind==='conflict'||i.kind==='revision'?h:h.slice(-1)));}
  history.push(...(i.modelProofs||[]));
  if(i.flag)history.unshift({...i.flag,origin:i.flag.origin||'rule'});
  const distinct=[...new Map(history.map(h=>[h.mailId+'@'+h.start,h])).values()].sort((x,y)=>x.index-y.index);
  const context=topics[i.topic]||topics.finish;
  const chosen=selectedQuestion(c,a,i);
  const actions=i.locked?button('录入买家后续指令','add','','small'):i.flag?button('已人工核阅此句','handle',`data-x="${esc(i.id)}"`,'small'):
   i.keys.filter(k=>a.byKey[k]).slice(0,4).map(k=>button('核对'+fieldName(k),'row',`data-x="${esc(k)}"`,'small')).join('');
  const record=i.flag?.mailId&&i.flag.origin!=='operator'?button('记录买家执行指令','record-instruction',`data-mid="${esc(i.flag.mailId)}" data-start="${i.flag.start}"`,'small'):'';
  return `<div class="detail-title">${pill(statusText[i.kind],i.kind)}<h2>${esc(i.title)}</h2></div><p class="note">${esc(i.detail)}</p>${distinct.map(proofBlock).join('')}
  <div class="quick">${actions}${record}</div>${i.acknowledgeOnly?'':`<div class="askbox"><h3>建议向买家确认</h3><p lang="en">${esc(chosen?.question||i.ask)}</p>${chosen?'<p class="smallmeta">跟单员依据 '+safeLink(chosen.title,chosen.url)+' 采用的追问</p>':''}${button('复制这句追问','copy-one',`data-x="${esc(i.id)}"`,'small')}</div>`}<button data-a="topic" data-x="${esc(i.topic)}" class="context-link">工艺依据 · ${esc(context.title)}</button>`;
}
function fieldDetail(a,r){
  const [label,status]=rowStatus(r,a);
  return `<div class="detail-title"><h2>${esc(r.title)}</h2>${pill(label,status)}</div><p class="change-value">${esc(displayValue(r.key,r.value))}</p>
  ${r.manual?'<p class="note">人工依据 · '+esc(r.manual.note)+'</p>':''}
  ${r.stale?'<p class="note">先前的人工确认早于最新核对记录，请重新检查。</p>':''}
  <div class="quick">${button('人工确认或改正','manual',`data-x="${esc(r.key)}"`,'small')}${r.manual?button('撤回本次人工值','undo-field',`data-x="${esc(r.key)}"`,'linkbtn'):''}</div>
  ${r.history.length?'<h3 class="askbox">原句与版本</h3>'+[...r.history].reverse().map(f=>`<div class="history">${proofBlock(f)}<div class="stackline"><span class="smallmeta">${esc(displayValue(r.key,f.value))}</span>${f.value?button('采用此原句的值','pick',`data-x="${esc(r.key)}" data-ref="${esc(f.ref)}"`,'linkbtn'):''}</div></div>`).join(''):'<p class="note">当前邮件中没有已采纳的原句。</p>'}`;
}
function instructionLog(c,mail,active){
  const items=(c.instructions||[]).filter(i=>i.mailId===mail.id);if(!items.length)return '';
  return `<div class="instruction-log"><h3>人工核阅的执行指令</h3>${items.map(entry=>{
    const state=entry.revokedAt?'已人工撤回':entry.invalidatedAt?'原句或款式依据已失效':active.has(entry.id)?'本次交接采用':'本次交接未采用';
    const remove=entry.revokedAt||entry.invalidatedAt?'':button('撤回这条人工记录','revoke-instruction',`data-x="${esc(entry.id)}"`,'linkbtn');
    return `<div class="instruction-item"><div class="stackline"><strong>${esc(instructionLabel(entry))}</strong>${pill(state,active.has(entry.id)?'manual':entry.invalidatedAt?'revision':'neutral')}</div><blockquote lang="en">${esc(entry.quote)}</blockquote><p class="note">人工依据 · ${esc(entry.note)}</p><div class="stackline"><small>核阅于 <time datetime="${esc(entry.at)}">${esc(new Date(entry.at).toLocaleString('zh-CN',{dateStyle:'short',timeStyle:'short',hour12:false}))}</time></small>${remove}</div></div>`;
  }).reverse().join('')}</div>`;
}
export function mails(c,s,practice=false,a=reviewCase(c)){
  if(!c.mails.length)return `<section class="panel blank">${button('添加第一封来信','add','','btn primary')}</section>`;
  const exercise=practice?`<div class="practice-strip"><span>双款示例 · 可编辑第三封买家确认信</span>${button('录入买家确认（演练）','practice-mail','','small')}</div>`:'';
  const activeInstructions=new Set(currentOperatorInstructions(a).map(f=>f.instructionId));
  return `${exercise}<div class="mail-list">${c.mails.map((m,i)=>{
    const active=s.highlight?.id===m.id,sel=active?s.highlight:null;
    const text=sel?esc(m.text.slice(0,sel.start))+'<mark>'+esc(m.text.slice(sel.start,sel.end))+'</mark>'+esc(m.text.slice(sel.end)):esc(m.text);
    const novel=m.proposals.filter(f=>!m.facts.some(x=>x.key===f.key&&x.value.toLowerCase()===f.value.toLowerCase()));
    const back=active&&s.sourceOrigin?button(s.sourceOrigin==='artwork'?'返回图稿签样':s.sourceOrigin==='factory'?'返回工厂交接版':s.sourceOrigin==='out'?'返回交接输出':'返回相邻来信对照','back-version','','small'):'';
    return `<article class="panel pad ${active?'selected':''}" id="mail-${esc(m.id)}" tabindex="-1"><div class="sectionhead"><h2>${esc(m.label)}</h2><span class="smallmeta">买家邮件 ${i+1} / ${c.mails.length}</span>${back}</div><pre class="mailtext" lang="en">${text}</pre>
    <div class="mailactions">${button('记录买家执行指令','record-instruction',`data-mid="${esc(m.id)}"`,'small')}${button(m.ai.state==='busy'?'AI 正在补读…':m.ai.state==='done'?'重新 AI 补读':'AI 原句补读','ai',`data-mid="${esc(m.id)}" ${m.ai.state==='busy'?'disabled':''}`,'small')}<span class="smallmeta">${m.facts.length} 条规则观察</span>${button('更正录入','edit-mail',`data-mid="${esc(m.id)}"`,'linkbtn')}</div>${instructionLog(c,m,activeInstructions)}
    ${m.ai.state==='done'?`<p class="note">${m.ai.recordedAt?'预置的真实推理记录 · '+esc(m.ai.recordedAt.slice(0,10))+' · ':''}${m.ai.mode==='local'?'本机':'云端'}模型实读 · ${esc(m.ai.model)} · ${(m.ai.durationMs/1000).toFixed(1)} 秒。已校验 ${m.proposals.length} 条原文候选，${novel.length} 条有别于现有规则记录。${m.ai.rejected?'另有 '+m.ai.rejected+' 条未通过原句校验。':''}</p><details><summary>查看全部 AI 引文</summary>${m.proposals.map(f=>'<p class="note"><b>'+esc(fieldName(f.key))+' · '+esc(displayValue(f.key,f.value))+'</b><br>'+esc(f.quote)+'</p>').join('')}</details>`:''}
    ${m.ai.contextMails?'<p class="smallmeta">本机补读参考了前 '+esc(m.ai.contextMails)+' 封来信，候选引文全部来自本封。</p>':''}
    ${m.checks?.length?`<details><summary>模型标记的原句（${m.checks.length}）</summary>${m.checks.map(check=>'<p class="smallmeta">'+(check.impact==='note'?'陈述或参考，保留作阅读线索':'含待核信号，结合现行指令判断')+'</p><blockquote lang="en">'+esc(check.quote)+'</blockquote>').join('')}</details>`:''}
    ${m.ai.state==='error'?'<p class="note dangertext">'+esc(m.ai.error)+'</p>':''}
    ${novel.map(f=>`<div class="suggest"><div class="stackline">${pill(m.accepted.includes(f.id)?'已采纳':'AI 提议','model')}<strong>${esc(fieldName(f.key))} · ${esc(displayValue(f.key,f.value))}</strong></div><p lang="en">“${esc(f.quote)}”</p>${button(m.accepted.includes(f.id)?'撤回采纳':'核对后采纳','accept',`data-mid="${esc(m.id)}" data-ref="${esc(f.id)}"`,'small')}</div>`).join('')}
    ${m.flags.length?`<details><summary>条件、历史或其他用途的原句（${m.flags.length}）</summary>${m.flags.map(f=>'<p class="note" lang="en">'+esc(f.quote)+'</p>').join('')}</details>`:''}</article>`;}).join('')}</div>`;
}
function productionCard(c,a){
  if(reviewActive(c))return '<section class="panel production-slip" aria-label="工厂审核交接卡"><div class="sectionhead"><h2>已签核中文交接稿</h2>'+button('打印 / 存为 PDF','print-work','','small')+'</div><pre class="exporttext" id="handover-preview">'+esc(reviewedText(c,'zh',a))+'</pre><div class="inline">'+button('查看 AI 草稿','tab','data-x="artwork"','small')+button('查看工厂交接版','factory','','small')+button('下载中文交接单','download-handover','','small')+'</div></section>';
  const sem=a.semanticLines||[];
  a=otherLineWork(a);
  const semanticRows=sem.map(line=>{
    const p=semanticLineParts(line);
    return '<tr><th>'+esc(line.sku)+'</th><td>'+esc(p.design||'图稿待核')+'</td><td>'+esc(p.order+p.bulk)+'</td><td>'+esc(p.factory+p.sample+p.pending)+'</td></tr>';
  }).join('');
  const pending=c.artworkRead?.mailIds?.length===c.mails.length&&c.mails.every((m,i)=>m.id===c.artworkRead.mailIds[i])?c.artworkRead.pending||[]:[];
  const unfiledSamples=unfiledSampleLines(a);
  const waiting=[...(a.sampleReviews?.values()||[])].filter(f=>!a.artworks.some(r=>r.key===f.key)&&!unfiledSamples.some(r=>r.key===f.key));
  const unassigned=a.unassignedSampleEvidence||[];
  if(!semanticRows&&!a.artworks?.length&&!pending.length&&!unfiledSamples.length&&!waiting.length&&!unassigned.length)return '';
  const waitingRows=waiting.map(f=>'<tr><th>'+esc(f.sku)+'</th><td>'+esc(f.file?'原信提及 '+f.file:'待核图稿')+'</td><td>'+esc(sampleRestriction(f.kind))+'</td><td>核对买家原信</td></tr>').join('');
  const sampleRows=unfiledSamples.map(f=>'<tr><th>'+esc(f.sku)+'</th><td>待核图稿</td><td>'+esc(sampleBulkStatus(f))+'</td><td>'+esc(f.work?sampleSummary(f.work):sampleRestriction(a.sampleReviews?.get(f.key)?.kind)||'样品许可待确认')+'</td></tr>').join('');
  const uncertain=pending.map(r=>'<tr><th>'+esc(r.sku)+'</th><td>'+esc(r.active)+'</td><td class="work-hold">待人工核对</td><td>'+esc(r.folderEvidence?'分别核实文件夹和签回件，暂缓排印':'核实款与签回件的对应关系，暂缓排印')+'</td></tr>').join('');
  const printNotes=sem.flatMap(line=>semanticProofs(line).map(({ref})=>'<p><b>'+esc(line.sku)+'</b> · '+esc(ref.quote)+'</p>')).join('')+a.artworks.filter(r=>r.decision).map(r=>'<p><b>'+esc(r.sku)+'</b> · '+esc(r.mixedRelease?r.decision.label+' · 原句涉及多款，当前放行范围见本款。':r.decision.quote)+'</p>').join('')+
    unfiledSamples.map(line=>[line.evidence||line.work?.evidence||a.sampleReviews?.get(line.key)?.evidence,line.bulkEvidence].filter(Boolean).map(ref=>'<p><b>'+esc(line.sku)+'</b> · '+esc(ref.quote)+'</p>').join('')).join('')+
    unassigned.map(ref=>'<p><b>样品指令待核款号 · 确认后再执行</b> · '+esc(ref.quote)+'</p>').join('');
  const rows=a.artworks.map(r=>'<tr><th scope="row">'+esc(r.sku)+'</th><td>'+esc(artworkPath(r)||'待核图稿')+'</td><td><strong class="'+(r.canHandOff?'work-go':'work-hold')+'">'+esc(artworkStatus(r)+(fullOrderQuantity(r)?' '+fullOrderQuantity(r)+' 只':''))+'</strong></td><td>'+esc([r.fileStatus==='different'||r.fileStatus==='renamed'?'暂停这份车间件':r.canHandOff?(r.fileStatus==='same'?'车间件与签回件一致':'先比对车间 PDF，再排印'):'按本款限制交接',r.sampleReview?sampleRestriction(r.sampleReview.kind):'',r.sampleWork&&r.scope!=='sample'?sampleSummary(r.sampleWork):'',r.releaseLimit?.remaining?(r.releaseLimit.forecastBalance?'按预测余下 ':'余下 ')+r.releaseLimit.remaining+' 只待批':''].filter(Boolean).join('；'))+'</td></tr>').join('');
  const refs=c.references.map(ref=>'<li>'+safeLink(ref.title,ref.url)+' · '+esc(ref.author||'来源作者')+'</li>').join('');
  return '<section class="panel production-slip" aria-label="工厂交接卡"><div class="sectionhead"><div><p class="headmeta">待审核工作草稿 · 尚未签核，开印与寄样前请核实买家原信</p><h2>'+esc(c.name)+'</h2></div>'+button('打印 / 存为 PDF','print-work','','small')+'</div><table><thead><tr><th>款号</th><th>当前图稿</th><th>本次许可</th><th>工厂动作</th></tr></thead><tbody>'+semanticRows+rows+uncertain+sampleRows+waitingRows+'</tbody></table><div class="slip-proof"><h3>本次核对的买家原句</h3>'+printNotes+'</div>'+(refs?'<h3>本单采用的工艺出处</h3><ul>'+refs+'</ul>':'')+'</section>';
}
export function outputs(c,a,s){
  const slip=productionCard(c,a);
  if(!c.mails.length)return `<section class="panel blank"><h2>尚无可交接的来信</h2><p>录入第一封买家邮件后，可核对英文追问、中文交接单并登记工厂版本。</p><div class="factory-empty-actions">${button('添加第一封来信','add','','btn primary')}${button('查看工厂交接版','factory','','small')}</div></section>`;
  if(reviewActive(c)){
    const reply=composeReply(c,a,new Set());
    const draft=handoverDraft(c);
    const preview=draft?'<section class="handover-draft"><h2>AI 交接预览</h2><p class="draft-notice">待签核草稿 · 仅供跟单核对，不可直接排印或寄样。</p><div class="twocol"><section class="panel pad"><h3>中文交接草稿</h3><pre class="exporttext" id="buyer-draft-cn">'+esc(draft.chinese)+'</pre></section><section class="panel pad"><h3>给买家的英文确认邮件</h3><pre class="exporttext" lang="en" id="buyer-draft-en">'+esc(draft.english)+'</pre>'+button('复制英文确认邮件','copy-buyer-draft','','small')+'</section></div></section>':'';
    return preview+'<div class="signed-handover">'+slip+'<section class="panel pad"><h2>已签核英文交接稿</h2><pre class="exporttext" lang="en" id="reply-preview">'+esc(reply)+'</pre>'+button('复制英文稿','copy-reply','','small')+'</section></div>';
  }
  const selected=new Set(a.issues.filter(i=>!s.excluded.has(i.id)).map(i=>i.id));
  const active=currentOperatorInstructions(a),records=active.length?`<div class="instruction-output"><strong>本次交接采用的人工指令</strong>${active.map(f=>`<div><span>${esc(instructionLabel(f))}</span> ${sourceJump(f,'查回核阅记录')}</div>`).join('')}</div>`:'';
  return slip+`<div class="twocol"><section class="panel pad"><div class="sectionhead"><h2>英文回信草稿</h2>${button('复制回信','copy-reply','','small')}</div><p class="note">已明确的制样范围会写入回信，可勾选其他待问事项。</p>${a.issues.filter(i=>!i.acknowledgeOnly).map(i=>`<label class="checkrow"><input type="checkbox" data-question="${esc(i.id)}" ${selected.has(i.id)?'checked':''}>${esc(i.title)}</label>`).join('')}
  <pre class="exporttext" lang="en" id="reply-preview">${esc(composeReply(c,a,selected))}</pre>${button('下载英文草稿','download-reply','','small')}</section><section class="panel pad"><div class="sectionhead"><h2>中文打样交接单</h2>${pill(handoverStatus(a),a.production?'stop':a.issues.length?'missing':'clear')}</div><div class="factory-entry"><span>当前工作稿 · ${c.handoffs.length?'已登记到 V'+c.handoffs.at(-1).version:'尚未登记工厂版本'}</span><div class="inline">${button('记录买家执行指令','record-instruction','','small')}${button('查看工厂交接版','factory','','small')}</div></div>${records}<pre class="exporttext" id="handover-preview">${esc(composeHandover(c,a))}</pre>${button('下载中文交接单','download-handover','','btn primary')}</section></div>`;
}
export function library(s,c){
  const attach=(link,i,origin)=>c.references.some(ref=>ref.url===link.url)?pill('已附入本单','clear'):button('附入本单','cite',`data-origin="${origin}" data-x="${i}"`,'small');
  const a=reviewCase(c);
  const adopted=(ref,index)=>{
    if(!ref.question)return '';
    const issue=a.issues.find(i=>i.id===ref.issueId),active=issue&&selectedQuestion(c,a,issue)===ref;
    return `<p class="smallmeta">${active?'本次回信采用':'历史追问'} · ${esc(ref.basis)}</p><blockquote lang="en">${esc(ref.question)}</blockquote>${button('撤回此追问','unask',`data-x="${index}"`,'linkbtn')}`;
  };
  const k=s.topic,t=topics[k],query=craftQuery(k,s.craftFocus||'')||craftQuery(k),r=s.search[query.key];return `<div class="heading"><div><p class="headmeta">资料与出处</p><h1>工艺资料</h1></div>${button('返回核对','back-desk','','btn')}</div><div class="libgrid"><nav class="panel topics" aria-label="工艺主题">${Object.entries(topics).map(([id,v])=>button(({split:'分款与图稿',size:'尺寸与基准',timing:'交期与打样',finish:'纸材与工艺'})[id],'topic',`data-x="${id}"`,id===k?'active':'')).join('')}</nav><article class="panel pad"><h2>${esc(craftFocus[s.craftFocus]?.label||t.title)}</h2><p>${esc(t.note)}</p><h3>编选资料</h3><ul class="source-list">${t.links.map((l,i)=>`<li>${safeLink(l.title,l.url)}<small>${esc(l.publisher)}</small>${attach(l,i,'curated')}</li>`).join('')}</ul><hr class="divider"><div class="sectionhead"><h2>知乎相关经验</h2>${button(r?.loading?'检索中…':'实时检索','search',r?.loading?'disabled':'','btn primary')}</div>
  <p class="note">发送的检索词为“${esc(query.query)}”。</p>
  ${r?.error?'<p class="note dangertext">'+esc(r.error)+'</p>':''}
  ${r?.state==='unavailable'?'<p class="note">实时来源暂不可用，可继续使用已有工艺资料。</p>':r?.state==='unconfigured'?'<p class="note">本服务尚未配置知乎搜索凭证，可直接进入站内搜索。</p>':''}
  ${r?.state==='empty'?'<p class="note">本次搜索未找到与该工艺相关的可用出处。</p>':''}
  ${archivedSearch[k]?.length?(r?.state==='live'?'<details id="archived-knowledge"><summary>查看以往已核验的知乎出处</summary>':'<div>')+'<h3>已核验的知乎出处</h3><p class="smallmeta">这些资料来自以前的官方检索，每条标注查询日期。</p><ul class="source-list">'+archivedSearch[k].map((l,i)=>`<li>${safeLink(l.title,l.url)}<small>${esc(l.author)} · 查询留档 ${esc(l.captured)}</small>${attach(l,i,'archived')}</li>`).join('')+'</ul>'+(r?.state==='live'?'</details>':'</div>'):''}
  ${['live','archived'].includes(r?.state)?`<p class="smallmeta">${r.state==='archived'?'以前核验的官方检索留档':r.cached?'已缓存的官方查询':'知乎开放平台返回'} · ${esc(new Date(r.at).toLocaleString('zh-CN',{hour12:false}))}</p><ul class="source-list">${r.items.map((l,i)=>`<li>${safeLink(l.title,l.url)}<small>${esc(l.author||'知乎作者')} · 知乎搜索摘要</small><p class="note">${esc(l.summary)}</p>${attach(l,i,'live')}</li>`).join('')}</ul>`:''}
  <p class="source-guide">${safeLink('在知乎打开这个检索词','https://www.zhihu.com/search?type=content&q='+encodeURIComponent(query.query))}</p>${c.references.length?`<hr class="divider"><h3>${esc(c.name)} · 已选参考</h3><ul class="source-list">${c.references.map((l,i)=>`<li>${safeLink(l.title,l.url)}<p class="note">${esc(l.note)}</p>${adopted(l,i)}${button('编辑用途与追问','cite',`data-origin="saved" data-x="${i}"`,'linkbtn')}${button('移除此条参考','uncite',`data-x="${i}"`,'linkbtn')}</li>`).join('')}</ul>`:''}</article></div>`;
}
export function versions(c,s){
  if(c.mails.length<2)return `<section class="panel blank"><h2>收到第二封信后即可对照来信</h2><p>${c.mails.length?'保留第一封原信，再添加买家补充或改数邮件。':'请先录入第一封询盘，原信会按收信顺序保留。'}</p>${button(c.mails.length?'添加补充来信':'添加第一封来信','add','','btn primary')}</section>`;
  const n=Math.max(1,Math.min(c.mails.length-1,s.versionIndex||c.mails.length-1));
  const snap=k=>reviewCase({...c,mails:c.mails.slice(0,k),decisions:[],handled:[]});
  const before=snap(n),after=snap(n+1),items=[];
  const keys=new Set([...before.rows.map(r=>r.key),...after.rows.map(r=>r.key)]);
  for(const k of keys){
    const old=before.byKey[k],next=after.byKey[k];if(!next||(!old?.value&&!next.value&&next.status!=='withdrawn'))continue;
    const proof=next.history.filter(h=>h.index===n).at(-1);if(!proof)continue;
    const kind=next.status==='withdrawn'?'撤回':next.status==='cancelled'?'取消':!old?.value?'新增':valueKey(k,old.value)===valueKey(k,next.value)?'重申或等值':'改动';
    items.push(`<tr><td><b>${esc(fieldName(k))}</b><br>${pill(kind,kind==='改动'||kind==='撤回'?'revision':'neutral')}</td><td>${esc(displayValue(k,old?.value))}</td><td>${esc(next.status==='withdrawn'?'已撤回':displayValue(k,next.value))}</td><td>${sourceJump(proof)}</td></tr>`);
  }
  return `<section class="panel"><div class="paneltop"><div class="sectionhead"><div><h2>买家版本对照</h2><p class="note">比较相邻两封信到达时的原信记录和已采纳提议。</p></div><label>补充信 <select class="casepick" id="compare-select">${c.mails.slice(1).map((m,i)=>`<option value="${i+1}" ${i+1===n?'selected':''}>${i+2} · ${esc(m.label)}</option>`).join('')}</select></label></div></div>${items.length?`<table class="fieldtable compare"><thead><tr><th>变化字段</th><th>上一版</th><th>本版</th><th>出处</th></tr></thead><tbody>${items.join('')}</tbody></table>`:'<p class="blank">本封尚无可直接比较的字段，可到买家来信执行 AI 补读。</p>'}<div class="panelbottom"><span class="smallmeta">本版待核 ${after.issues.length} 项</span>${button('查看当前核对清单','tab','data-x="fields"','linkbtn')}</div></section>`;
}
export function guide(s){
  return `<div class="heading"><div><p class="headmeta">工作台说明</p><h1>使用指南</h1></div>${button('返回核对','back-desk','','btn')}</div><div class="panel pad guide">
  <section><h2>先核原句，再交接</h2><p>打开“双款彩盒改版”，点数量冲突下的“看原信”。蓝款 600 只和修订后的沙色 500 只合计 1,100 只，首封信仍写着 1,000 只。等买家确认正确的总量或分款，再将依据记入交接单。</p>${button('打开双款示例','demo','','small')}</section>
  <section><h2>图稿签样与同名文件</h2><p>分别查看每款的当前稿和授权原句。在已获大货许可的款上选择签回 PDF 和工厂待用件，核对记录会进入双语交接和工厂版本。需要跨信判读时，可单独同意联读本单的脱敏正文。</p>${button('打开分款签样示例','proof-demo','','small')}</section>
  <section><h3>处理自己的询盘</h3><p>新建询盘，逐封粘贴脱敏后的买家英文邮件。工作台立即提取可识别的规格；AI 补读可从其他表述中寻找候选。点击字段查看原信、采用证据或进行带说明的人工确认。交接输出中可复制英文回信、下载中文打样单。</p></section>
  <section><h3>AI 与资料来源</h3><p>当前模型模式为 <b>${esc(s.status.ai.available?'DeepSeek 官方 · V4.1 Flash':'规则核对可用，模型暂不可用')}</b>。AI 候选需要找到引用的原句并经人工采纳。工艺资料用于解释追问理由，查询知乎只发送页面列出的通用工艺词。</p></section>
  <section><h3>试一次 AI 补读</h3><p>打开自定义款名案例，可查看 DeepSeek 官方 Flash 对这封虚构邮件的实际补读记录。逐项采纳或撤回原句，也可以换入自己的脱敏邮件重新运行。</p>${button('打开 AI 补读样例','ai-demo','','small')}</section>
  <section><h3>工厂交接与换班</h3><p>在“交接输出”打开“工厂交接版”，登记这次交给谁、做什么。收到修订后选中当时的版本，可查回原件并下载改版通知。换班时从“询盘管理”下载 JSON 档案，接手人可以恢复为一张新询盘。</p></section>
  <section><h3>输入与保存范围</h3><p>每封英文来信最多 6,000 字符，每单最多 12 封。PDF 比对只在当前浏览器计算文件指纹。单封补读与整单联读各有独立的发送确认。订数、来信和交接版本保存在当前标签页，需要换班时请下载档案。</p></section></div>`;
}
