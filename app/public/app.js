import {reviewActions} from './review-panel.js';
import {batchRecord} from './batch-record.js';
import {checkedArtworkRead} from './artwork.js';
import {craftFocus,craftQuery,supportedSummary} from './craft-context.js';
import {examples,fieldInfo,fieldName,displayValue,topics,archivedSearch} from './catalog.js';
import {questionContext,sourceQuestion,selectedQuestion,safeModelCheck} from './reconcile.js';
import {sourceAdvice} from './catalog.js';
import {extractMail,keyForVariant} from './extract.js';
import {createCase,reviewCase,manualDecision,stamp,safeProposal,composeReply,composeHandover,referenceRecord,LIMITS} from './reconcile.js';
import {initial,persist,exportArchive,readArchive,MAX_ARCHIVE_BYTES} from './store.js';
import {registerHandoff,changeNotice,handoffComparison} from './handoffs.js';
import {instructionActions,instructionParts,instructionVariants,recordInstruction,revokeInstruction,reanchorInstructions,invalidateUnanchored,INSTRUCTION_QUOTE_LIMIT} from './manual-instructions.js';
import {versionModeBar,factoryView,selectedHandoff,lockedHandoffText,canPractice} from './factory-view.js';
import {brandMark,drawCarton} from './drawing.js';
import {artworkView,artworkActions} from './artwork-actions.js';
import {esc,button,deskHeader,fields,mails,outputs,library,guide,versions} from './views.js';

const db=initial();
const s={nav:'desk',tab:'fields',choice:null,filter:'all',topic:'split',search:{},highlight:null,excluded:new Set(),
 versionMode:'letters',factoryBase:'',sourceOrigin:'',saved:true,
 status:{ai:{available:false,mode:'offline'},searchConfigured:false}};
const app=document.querySelector('#app'), dlg=document.querySelector('#dialog'), area=document.querySelector('#dialog-body');
let dlgSubmit=null,timer,resize,previousFocus=null,sourceTrigger=null;
const current=()=>db.cases.find(x=>x.id===db.selected)||db.cases[0];
function notice(message){const el=document.querySelector('#notice');el.textContent=message;el.classList.add('notice-open');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('notice-open'),3400);}
function storageLabel(){return s.saved?'当前标签页会话保存':button('本页改动尚未保存 · 下载换班档案','manage','','linkbtn save-warning');}
function save(message){
  const lost=invalidateUnanchored(current());if(lost)message=(message||'工作稿已更新。')+lost+' 条人工执行指令的依据已失效，已移入历史。';
  s.saved=persist(db);
  const label=app.querySelector('#storage-state');if(label)label.innerHTML=storageLabel();
  if(!s.saved)notice('浏览器未能保存当前改动，请从询盘管理下载换班档案。');
  else if(message)notice(message);
  return s.saved;
}
function restoreFocus(old){
  if(!old||old===document.body)return false;
  let node=old.isConnected?old:old.id?document.getElementById(old.id):null;
  if(!node&&(old.dataset.a||old.dataset.question)){
    const attrs=['a','x','mid','ref','start','end','question'];
    node=[...app.querySelectorAll('button,input,select')].find(el=>el.tagName===old.tagName&&attrs.every(k=>el.dataset[k]===old.dataset[k]));
  }
  node?.focus({preventScroll:true});return Boolean(node&&document.activeElement===node);
}
function normalizeChoice(a){
  const valid=s.choice&&(s.choice.type==='row'?a.byKey[s.choice.id]:a.issues.some(i=>i.id===s.choice.id));
  if(!valid)s.choice=a.issues.length?{type:'issue',id:a.issues[0].id}:{type:'row',id:'total'};
}
function render(){
  const c=current(),a=reviewCase(c);normalizeChoice(a);
  const old=app.contains(document.activeElement)&&!dlg.open?document.activeElement:null;
  document.querySelectorAll('[data-nav]').forEach(x=>{const selected=s.nav===x.dataset.nav;x.classList.toggle('active',selected);x.setAttribute('aria-current',selected?'page':'false');});
  const conn=document.querySelector('#connection');conn.textContent=s.status.ai.available?'DeepSeek 云端已配置':'规则核对可用';conn.classList.toggle('on',s.status.ai.available);
  document.title=(s.nav==='desk'?c.name:s.nav==='guide'?'使用指南':'工艺资料')+' · 盒对单';
  conn.dataset.short=s.status.ai.available?(s.status.ai.mode==='local'?'本机 AI':'云模型'):'规则';
  const main=s.nav==='library'?library(s,c):s.nav==='guide'?guide(s):deskHeader(c,db,a,s)+(s.tab==='artwork'?artworkView(c,a,s):s.tab==='fields'?fields(c,a,s):s.tab==='mails'?mails(c,s,canPractice(c),a):s.tab==='versions'?versionModeBar(s.versionMode)+(s.versionMode==='factory'?factoryView(c,a,s):versions(c,s)):outputs(c,a,s));
  app.innerHTML=main+`<div class="footer"><span>盒对单 · 彩盒跟单工作台</span><span id="storage-state">${storageLabel()}</span></div>`;
  const canvas=document.querySelector('#carton');if(resize)resize.disconnect();
  if(canvas){const draw=()=>drawCarton(canvas,(a.measure||a.byKey.size)?.value);draw();resize=new ResizeObserver(draw);resize.observe(canvas);}
  restoreFocus(old);
}
function pickCase(id,{alreadySaved=false,factory=false}={}){
  db.selected=id;s.craftFocus='';s.choice=null;s.highlight=null;s.nav='desk';s.tab=factory?'versions':['artwork','batch'].includes(current()?.example)?'artwork':'fields';s.versionMode=factory?'factory':'letters';s.versionIndex=0;s.factoryBase='';s.sourceOrigin='';s.filter='all';s.excluded.clear();
  if(alreadySaved)s.saved=true;else save();
  render();
}
function go(nav){s.nav=nav;render();window.scrollTo({top:0,behavior:'instant'});}
function inspect(type,id){s.choice={type,id};s.tab='fields';s.nav='desk';render();if(window.innerWidth<730)document.querySelector('#inspector')?.scrollIntoView({block:'start'});}
function modal(title,html,submit){
  if(!dlg.open)previousFocus=document.activeElement;
  area.innerHTML=`<div class="dialoghead"><h2 id="dlg-title">${esc(title)}</h2><button type="button" class="x" data-a="close" aria-label="关闭">×</button></div>${html}`;
  dlgSubmit=submit||null;if(!dlg.open)dlg.showModal();
  const first=area.querySelector('input:not([type=checkbox]),textarea,select');if(first)first.focus();
}
dlg.addEventListener('close',()=>{
  if(dlg.open)return;dlgSubmit=null;
  if(!restoreFocus(previousFocus))(app.querySelector('#factory-title')||app.querySelector('.tab.active'))?.focus({preventScroll:true});
});
area.addEventListener('submit',async ev=>{
  ev.preventDefault();const form=ev.target,fn=dlgSubmit;
  if(!fn||form.dataset.submitting)return;
  form.dataset.submitting='true';const e=form.querySelector('.formerror');
  try{await fn(new FormData(form));}catch(err){if(e)e.textContent=err.message;else notice(err.message);}
  finally{delete form.dataset.submitting;}
});
function form(inner,label){return `<form>${inner}<p class="formerror" role="alert"></p><div class="dialog-actions">${button('取消','close')}<button class="btn primary" type="submit">${esc(label)}</button></div></form>`;}
function newCaseDialog(){
  if(db.cases.length>=LIMITS.cases){notice('本标签页最多保存 12 张询盘，可在询盘管理中整理。');return;}
  modal('新建询盘',form('<label for="new-name" class="formlabel">询盘名称</label><input id="new-name" name="name" maxlength="60" required placeholder="例如：秋季新品彩盒">','建立询盘'),data=>{
    const name=String(data.get('name')||'').trim();if(!name)throw Error('请填写询盘名称。');
    const c=createCase(name);c.reviewWorkflow=true;db.cases.push(c);dlg.close();pickCase(c.id);mailDialog();
  });
}
function mailDialog(previous=null,practice=false){
  const c=current();
  if(practice&&!canPractice(c))return;
  if(!previous&&c.mails.length>=LIMITS.mails){notice('本单已达 12 封来信，可建立另一张询盘。');return;}
  if(previous?.ai.state==='busy'){notice('这封邮件正在进行 AI 补读，请稍后再更正。');return;}
  const next=c.mails.length+1;
  const returnToFactory=practice||(s.tab==='versions'&&s.versionMode==='factory');
  const returnToArtwork=s.tab==='artwork';
  const draft=previous||(practice?{label:'买家确认（演练）',text:'Hi Lin,\n\nConfirmed: 1,100 folding cartons in total, 600 blue and 500 sand. The cartons must arrive at our warehouse by 18 December.\n\nThank you,\nAlex'}:null);
  const aiLabel='同意将本封脱敏邮件交给 DeepSeek 官方的 V4.1 Flash 补读';
  const help=practice?'这是一封用于演练的买家确认信，可编辑数量和日期。提交后才会加入本示例并重新核对。':'逐封粘贴脱敏后的英文正文。'+(previous?'更正后将重新提取该封原句，既有人工值需要复核。':'');
  modal(practice?'录入买家确认（演练）':previous?'更正录入的原信':'添加买家来信',form(`<p class="note">${help}</p><label for="mail-label" class="formlabel">邮件标记</label><input id="mail-label" name="label" maxlength="55" required value="${esc(draft?.label||(next===1?'首次询盘':'买家补充 '+next))}">
  <label for="mail-text" class="formlabel">买家英文原信</label><textarea id="mail-text" name="text" maxlength="6000" rows="8" required placeholder="Paste the buyer’s email here…">${esc(draft?.text||'')}</textarea><div class="smallmeta">每封最多 6,000 字符</div>${!practice&&s.status.ai.available?`<label class="checkrow"><input type="checkbox" name="ai">${esc(aiLabel)}</label>`:'<p class="note">当前使用本地规则提取，仍可人工记录和导出。</p>'}`,practice?'提交演练来信':'核对这封来信'),data=>{
    const text=String(data.get('text')||'').trim(),label=String(data.get('label')||'').trim();
    if(!text||!label||text.length>LIMITS.text)throw Error('请填写邮件标记和有效正文。');
    const mail=extractMail(text,label,crypto.randomUUID());
    let lost=0;
    if(previous){const ix=c.mails.findIndex(m=>m.id===previous.id);if(ix<0)throw Error('原信已发生变化。');c.mails.splice(ix,1,mail);lost=reanchorInstructions(c,previous,mail);}else c.mails.push(mail);
    c.updated=Date.now();s.choice=null;s.tab=lost?'mails':returnToFactory?'versions':returnToArtwork?'artwork':'fields';if(returnToFactory)s.versionMode='factory';s.filter='all';s.highlight=null;s.sourceOrigin='';dlg.close();save(lost?'原信已更正，'+lost+' 条人工指令的原句或款式依据已失效，已移入历史。':practice?'演练来信已录入，可以查看当前交接变化。':'原信已保存并完成规则核对。');render();
    if(data.has('ai'))void runAI(c,mail,s.status.ai.mode==='remote');
  });
}
function instructionDialog(c,initialMail,position){
  if(!initialMail)return;
  const mailOptions=c.mails.map((m,i)=>`<option value="${esc(m.id)}" ${m.id===initialMail.id?'selected':''}>第 ${i+1} 封 · ${esc(m.label)}</option>`).join('');
  const actions=instructionActions.map(a=>`<option value="${a.kind}|${a.action}">${esc(a.label)}</option>`).join('');
  modal('记录买家执行指令',form(`<p class="note">核对买家本次来信，写明工厂可以做什么。记录随原信顺序参与交接，后续来信可改变执行范围。</p>
    <label class="formlabel" for="instruction-mail">买家来信</label><select id="instruction-mail" name="mailId">${mailOptions}</select>
    <label class="formlabel" for="instruction-sentence">从原信点选一句</label><select id="instruction-sentence"></select>
    <label class="formlabel" for="instruction-quote">核阅原句</label><textarea id="instruction-quote" name="quote" rows="2" maxlength="${INSTRUCTION_QUOTE_LIMIT}" required placeholder="也可粘贴本封邮件中完整、唯一的买家原句"></textarea>
    <div class="instruction-scope"><div><label class="formlabel" for="instruction-action">买家要求的动作</label><select id="instruction-action" name="operation" required><option value="">请选择动作</option>${actions}</select></div>
    <div id="instruction-line-box" hidden><label class="formlabel" for="instruction-line">适用款式</label><select id="instruction-line" name="key"></select></div></div>
    <label class="formlabel" for="instruction-note">人工核阅依据</label><textarea id="instruction-note" name="note" rows="2" maxlength="280" required placeholder="说明这句怎样界定动作和范围，例如仅限样品，或哪些款还要等签样"></textarea>`,'保存并查看交接'),data=>{
    const [kind,action]=String(data.get('operation')||'').split('|');
    const old=c.updated;recordInstruction(c,String(data.get('mailId')),{kind,action,key:String(data.get('key')||''),quote:data.get('quote'),note:data.get('note')});c.updated=Date.now();
    if(!persist(db)){c.instructions.pop();c.updated=old;throw Error('浏览器未能保存这条人工指令，尚未写入交接。请下载换班档案并检查会话空间。');}
    s.saved=true;s.tab='out';s.nav='desk';dlg.close();render();notice('人工指令已保存，交接已按来信顺序重新核对。');
  });
  const mailSelect=area.querySelector('#instruction-mail'),sentence=area.querySelector('#instruction-sentence'),quote=area.querySelector('#instruction-quote'),action=area.querySelector('#instruction-action'),line=area.querySelector('#instruction-line');
  let parts=[];
  function scope(){
    const kind=action.value.split('|')[0],required=kind==='lineInstruction',scoped=required||kind==='samplePermission'||kind==='slotReservation';
    area.querySelector('#instruction-line-box').hidden=!scoped;line.disabled=!scoped;line.required=required;
    const keys=instructionVariants(c,mailSelect.value);
    line.innerHTML=`<option value="">${required?(keys.length?'请选择已知款式':'本封以前尚无已知款式'):'整单'}</option>`+keys.map(k=>`<option value="${esc(k)}">${esc(fieldName(k))}</option>`).join('');
  }
  function sentences(start){
    parts=instructionParts(c.mails.find(m=>m.id===mailSelect.value));
    sentence.innerHTML=`<option value="">${parts.length?'点选原句，或在下方粘贴':'本封暂无可唯一定位的原句'}</option>`+parts.map((p,i)=>`<option value="${i}">${esc(p.quote)}</option>`).join('');
    const selected=parts.findIndex(p=>p.start<=start&&start<p.end);sentence.value=selected>=0?String(selected):'';quote.value=selected>=0?parts[selected].quote:'';scope();
  }
  mailSelect.addEventListener('change',()=>sentences());action.addEventListener('change',scope);
  sentence.addEventListener('change',()=>{quote.value=sentence.value===''?'':parts[Number(sentence.value)].quote;});
  quote.addEventListener('input',()=>{const exact=parts.findIndex(p=>p.quote===quote.value.trim());sentence.value=exact<0?'':String(exact);});
  sentences(position);(quote.value?action:sentence).focus();
}
function manualDialog(key){
  const c=current(),a=reviewCase(c);
  const choices=[...new Set([...Object.keys(fieldInfo),...a.rows.map(r=>r.key)])];
  const selected=choices.includes(key)?key:'total';
  function helper(k){return k==='basis'?'填写 inner（内径）、outer（外径）或 product（产品尺寸）。':k==='@variant'?'请填写款名及该款只数。':k==='total'||k==='count'||k.startsWith('v:')?'请填写准确的整数。':'保留单位、日期节点或原有工艺术语。';}
  modal('人工规格记录',form(`<label class="formlabel" for="mk">规格字段</label><select id="mk" name="key">${choices.map(k=>`<option value="${esc(k)}" ${selected===k?'selected':''}>${esc(fieldName(k))}</option>`).join('')}<option value="@variant">添加其他分款</option></select>
  <div id="variant-form" hidden><label class="formlabel" for="variant-name">款名或 SKU</label><input id="variant-name" name="variant" maxlength="36"></div>
  <label class="formlabel" for="mval">核对后的值</label><input id="mval" name="value" maxlength="105" required value="${esc(a.byKey[selected]?.value||'')}"><p id="value-help" class="smallmeta">${helper(selected)}</p>
  <label class="formlabel" for="mnote">确认依据</label><textarea id="mnote" name="note" maxlength="280" rows="3" required placeholder="例如：买家回信确认总数改为 1,100 只"></textarea>`,'保存人工记录'),data=>{
    let k=String(data.get('key'));if(k==='@variant'){k=keyForVariant(String(data.get('variant')||''));if(!k)throw Error('请填写有效款名。');}
    manualDecision(c,k,String(data.get('value')||''),String(data.get('note')||''));
    c.updated=Date.now();dlg.close();save('人工记录已保留依据。');inspect('row',k);
  });
  area.querySelector('#mk').addEventListener('change',e=>{const k=e.target.value;area.querySelector('#variant-form').hidden=k!=='@variant';area.querySelector('#mval').value=a.byKey[k]?.value||'';area.querySelector('#value-help').textContent=helper(k);});
}
async function api(url,options={}){
  let res;try{res=await fetch(url,options);}catch{throw Error('连接中断或请求超时，当前核对内容仍在。');}
  let result;try{result=await res.json();}catch{throw Error('服务未返回可读的数据。');}
  if(!res.ok){const error=Error(result.error||'服务暂不可用。');error.serviceCode=result.serviceCode;throw error;}return result;
}
async function refresh(){try{s.status=await api('/api/status',{signal:AbortSignal.timeout(4000)});}catch{s.status={ai:{available:false,mode:'offline'},searchConfigured:false};}render();}
async function runAI(c,m,consentRemote=false){
  if(m.ai.state==='busy')return;
  const previousAI=m.ai,original=m.id;m.ai={state:'busy'};save();render();notice('AI 正在补读原信，可继续查看规格。');
  try{
    const data=await api('/api/analyse',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:m.text,consentRemote}),signal:AbortSignal.timeout(155000)});
    if(!c.mails.some(x=>x.id===original))return;
    if(data.state==='rules'){m.ai=previousAI;if(current().id===c.id)notice(data.notice);return;}
    const proposals=data.proposals.map(f=>safeProposal(m.text,f)).filter(Boolean);
    const retained=m.proposals.filter(f=>m.accepted.includes(f.id));
    m.proposals=[...new Map([...retained,...proposals].map(f=>[f.id,f])).values()];
    const checks=(data.checks||[]).map(f=>safeModelCheck(m.text,f)).filter(Boolean);
    m.checks=[...new Map([...(m.checks||[]),...checks].map(f=>[f.id,f])).values()];
    m.ai={state:'done',mode:data.mode,model:data.model,durationMs:data.durationMs,rejected:data.rejected,contextMails:data.contextMails||0,...(data.recordedAt?{recordedAt:data.recordedAt}:{})};
    if(current().id===c.id)notice(data.recordedAt?'已显示这封示例的真实模型留档。':'AI 补读完成，在买家来信中核对候选原句。');
  }catch(e){m.ai={state:'error',error:e.message};if(current().id===c.id)notice(e.message);}
  finally{save();render();}
}
function aiAction(c,m){
  if(!m)return;
  if(s.status.hosted&&!s.status.ai.available){notice(m.ai?.recordedAt?'这封信已有真实示例留档，可展开查看原句。':'当前使用本地规则核对，可直接查看原句和交接单。');return;}
  if(s.status.ai.mode==='remote'){
    modal('使用 DeepSeek 官方补读',form('<p>这次补读只把所选邮件的正文发给 DeepSeek 官方的 V4.1 Flash。请确认内容已脱敏。</p>','同意并补读'),()=>{dlg.close();void runAI(c,m,true);});
  }else void runAI(c,m);
}
async function liveSearch(){
  const topic=s.topic,focus=s.craftFocus||'',k=craftQuery(topic,focus)?.key;if(!k||s.search[k]?.loading)return;s.search[k]={loading:true};render();
  try{s.search[k]=await api('/api/references?topic='+encodeURIComponent(topic)+(focus?'&focus='+encodeURIComponent(focus):''),{signal:AbortSignal.timeout(14000)});}
  catch(e){s.search[k]={state:e.serviceCode==='zhihu_quota'?'quota':'error',error:e.message};}render();
}
function download(name,content,extension='txt'){
  const json=extension==='json',blob=new Blob(json?[content]:['\uFEFF',content],{type:json?'application/json;charset=utf-8':'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.'+extension;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function cite(c,el){
  const pools={live:s.search[craftQuery(s.topic,s.craftFocus||'')?.key]?.items,archived:archivedSearch[s.topic],curated:topics[s.topic].links,saved:c.references};
  const source=pools[el.dataset.origin]?.[Number(el.dataset.x)];
  if(!source)return;
  const existing=c.references.find(r=>r.url===source.url),topic=existing?.topic||s.topic;
  if(!existing&&c.references.length>=8){notice('每张询盘最多可附 8 条工艺参考。');return;}
  const a=reviewCase(c),advice=sourceAdvice(source),focus=existing?.focus||s.craftFocus||'',excluded=(advice?.type==='fit'||focus==='fit')&&a.fit?.excluded;
  const available=excluded?[]:a.issues.filter(i=>i.topic===topic&&!i.locked&&!i.flag);
  const initialIssue=available.find(i=>i.id===existing?.issueId)||available.find(i=>i.id===s.choice?.id)||available[0];
  const inUse=Boolean(initialIssue&&existing?.question&&existing.context===questionContext(initialIssue,a));
  const applies=advice?.type==='fit'&&a.fit?.evidence?`<div class="proof"><strong>${excluded?'本单为空盒或已排除内装物，保留原尺寸追问':'买家提到的试装条件'}</strong><blockquote lang="en">${esc(a.fit.evidence)}</blockquote></div>`:'';
  const mayDraft=el.dataset.origin==='live'&&source.summary&&supportedSummary(source.summary,focus)&&s.status.ai.available;
  const draftButton=mayDraft?'<button type="button" id="source-draft" class="small">用公开摘要起草英文追问</button><p class="smallmeta">点击后仅将这条公开摘要与通用工艺主题发给 DeepSeek。保存前请核实原文。</p><p id="draft-state" role="status"></p>':'';
  const adoption=available.length?`<label class="formlabel" for="cite-target">关联本单的待核项</label><select id="cite-target" name="target">${available.map(i=>`<option value="${esc(i.id)}" ${i===initialIssue?'selected':''}>${esc(i.title)}</option>`).join('')}</select>
  <label class="checkrow"><input type="checkbox" name="use-question" id="use-question" ${inUse?'checked':''}>把一条具体追问采用到英文回信</label>
  <div id="cite-answer" ${inUse?'':'hidden'}><label class="formlabel" for="cite-basis">采用的来源依据</label><textarea id="cite-basis" name="basis" rows="2" maxlength="200" placeholder="阅读来源后，写明它实际支持哪一点">${esc(existing?.basis||advice?.basis||'')}</textarea>
  ${advice?'<p class="smallmeta">'+esc(advice.applies)+'</p>':''}<label class="formlabel" for="cite-question">给买家的英文追问（可修改）</label><textarea id="cite-question" name="question" rows="3" maxlength="420" placeholder="按本单情况写下实际准备发出的英文问句">${esc(inUse?existing.question:sourceQuestion(a,initialIssue,advice).slice(0,420))}</textarea><p class="smallmeta">本条待核事项或数值变化后，将重新使用当前问题。</p></div>`:'';
  modal('将出处附入中文交接单',form(`<p><strong>${esc(source.title)}</strong><br>${esc(source.author||source.publisher||'知乎作者')}</p><label class="formlabel" for="cite-note">这条资料用来核对什么？</label><textarea id="cite-note" name="note" rows="2" maxlength="240" required placeholder="例如：文章讨论纸箱内外径，本单要向买家确认尺寸量在哪里。">${esc(existing?.note||'')}</textarea>${applies}${adoption}${available.length?draftButton:''}`,'保存参考'),data=>{
    const issue=available.find(i=>i.id===data.get('target')),adopt=data.has('use-question');
    const question=adopt?String(data.get('question')||'').trim():'';
    const basis=adopt?String(data.get('basis')||'').trim():'';
    if(adopt&&(!issue||!question||question.length>420||!basis))throw Error('请填写来源依据和本次要发给买家的英文追问。');
    const ref=referenceRecord({topic,focus,url:source.url,title:source.title,author:source.author||source.publisher,captured:source.captured,note:String(data.get('note')||''),issue:issue?.title,issueId:issue?.id,context:adopt?questionContext(issue,a):'',question,basis});
    if(!ref)throw Error('请填写这条参考的核对用途。');
    if(existing)c.references.splice(c.references.indexOf(existing),1);c.references.push(ref);dlg.close();render();save(adopt?'追问已采用到英文草稿，出处已附入中文交接单。':'出处与核对用途已附入中文交接单。');
  });
  if(initialIssue){
    const target=area.querySelector('#cite-target'),check=area.querySelector('#use-question'),text=area.querySelector('#cite-question');
    check.addEventListener('change',()=>{area.querySelector('#cite-answer').hidden=!check.checked;if(check.checked)text.focus();});
    const draft=area.querySelector('#source-draft');
    if(draft)draft.addEventListener('click',async()=>{
      const state=area.querySelector('#draft-state'),chosen=target.value;
      draft.disabled=true;state.textContent='正在从本条公开摘要起草…';
      try{
        const result=await api('/api/source-draft',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({topic,focus,url:source.url,consentSource:true}),signal:AbortSignal.timeout(40000)});
        if(!dlg.open||!area.contains(draft)||target.value!==chosen)return;
        if(result.url!==source.url||!source.summary.includes(result.quote))throw Error('出处未能核实，请人工填写。');
        area.querySelector('#cite-basis').value=result.quote;text.value=result.question;
        const note=area.querySelector('#cite-note');if(!note.value.trim())note.value=(craftFocus[focus]?.label||topics[topic].title)+' · 核对买家的要求';
        check.checked=true;area.querySelector('#cite-answer').hidden=false;state.textContent='已定位到摘要原句。核实后点「保存参考」。';
      }catch(e){if(area.contains(state))state.textContent=e.message||'暂时无法起草，可手动填写。';}finally{draft.disabled=false;}
    });
    target.addEventListener('change',()=>{text.value=sourceQuestion(a,available.find(i=>i.id===target.value),advice).slice(0,420);});
  }
}
async function copy(text){
  try{await navigator.clipboard.writeText(text);notice('已复制。');}
  catch{modal('复制文本',`<p class="note">按 Ctrl+C 或使用系统复制操作。</p><textarea id="copytext" readonly>${esc(text)}</textarea>`);const t=area.querySelector('textarea');t.focus();t.select();}
}
function manage(){
  const c=current();modal('询盘管理',`<p class="archive-name"><strong>${esc(c.name)}</strong><br><span class="smallmeta">${c.mails.length} 封来信 · ${c.handoffs.length} 个工厂交接版本</span></p><section class="archive-pane"><h3>换班档案</h3><p class="note">保存本单的原信、人工依据、采纳的引文、工艺参考和已登记交接版本。下位同事可在自己的标签页恢复整张询盘。</p><div class="archive-actions">${button('下载换班档案 JSON','export-archive','','btn primary')}${button('从 JSON 恢复新询盘','restore-archive')}</div></section><p class="formerror" id="manage-error" role="alert"></p><div class="archive-delete"><p class="note">删除会清除此标签页中该询盘的全部记录。</p><div class="dialog-actions">${button('返回','close')}${button('删除这张询盘','confirm-delete','','btn danger')}</div></div>`);
}
function registerDialog(c,a){
  if(!c.mails.length)return;
  const revision=c.handoffs.length+1,body=composeHandover(c,a);
  modal('登记工厂交接 V'+revision,form(`<p class="note">把当前正文、规格状态和待核事项保存为交接原件，后续改信仍可查看本版。</p><label for="handoff-note" class="formlabel">交接对象或用途</label><input id="handoff-note" name="note" maxlength="160" required placeholder="例如：打样组小陈 · 晚班复核"><details class="archive-pane"><summary>查看将登记的正文</summary><pre class="exporttext" id="register-preview">${esc(body)}</pre></details>`,'登记 V'+revision),data=>{
    const now=reviewCase(c);
    if(composeHandover(c,now)!==body)throw Error('填写期间工作稿已更新，请关闭窗口后核对新的正文。');
    const before=c.updated,item=registerHandoff(c,now,String(data.get('note')||''));
    c.updated=Date.now();
    if(!persist(db)){
      c.handoffs.pop();c.updated=before;
      throw Error('浏览器未能保存这一版，登记尚未完成。请从询盘管理下载换班档案并整理会话空间。');
    }
    s.saved=true;s.tab='versions';s.versionMode='factory';s.factoryBase=String(item.version);dlg.close();render();notice('交接 V'+item.version+' 已登记，可下载当时的原件。');
  });
}
function restoreDialog(){
  const full=()=>db.cases.length>=LIMITS.cases;
  const limitMessage='本标签页已达 12 张询盘。请在新标签页恢复档案，或先留档并整理现有询盘。';
  if(full()){area.querySelector('#manage-error').textContent=limitMessage;return;}
  modal('从档案恢复新询盘',form(`<p class="note">恢复后会新增一张询盘。同名询盘和已有交接原件都会保留。</p><label for="archive-file" class="formlabel">盒对单换班档案（JSON）</label><input id="archive-file" name="archive" type="file" accept=".json,application/json" required><p class="smallmeta">单份上限 9 MB，文件只在本机读取。</p>${button('返回询盘管理','manage','','linkbtn')}`,'恢复为新询盘'),async data=>{
    const active=dlgSubmit,file=data.get('archive');
    if(!file?.name)throw Error('请选择盒对单导出的 JSON 文件。');
    if(file.size>MAX_ARCHIVE_BYTES)throw Error('请选取 9 MB 以内的盒对单询盘档案。');
    let text;try{text=await file.text();}catch{throw Error('读取文件失败，请重新选择本机档案。');}
    if(!dlg.open||dlgSubmit!==active)return;
    if(full())throw Error(limitMessage);
    const restored=readArchive(text),next={cases:[...db.cases,restored],selected:restored.id};
    if(!persist(next))throw Error('浏览器未能保存新询盘，恢复尚未完成。请在有足够会话空间的新标签页重试。');
    db.cases=next.cases;dlg.close();pickCase(restored.id,{alreadySaved:true,factory:restored.handoffs.length>0});
    notice('已恢复为新询盘，含 '+restored.mails.length+' 封来信、'+restored.handoffs.length+' 个交接版本。');
  });
}
function demo(exampleId='revision'){const e=examples.find(item=>item.id===exampleId);let c=db.cases.find(x=>x.example===exampleId);if(!c){if(db.cases.length>=LIMITS.cases)return notice('本标签页询盘数量已满。');c=createCase(e.name,e.mails,e.id);db.cases.push(c);}pickCase(c.id);if(exampleId==='semantic'){s.tab='mails';render();}}
document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-a],[data-nav],#brand,tr[data-key]');if(!el)return;
  if(el.id==='brand'){ev.preventDefault();go('desk');return;}
  if(el.dataset.nav){go(el.dataset.nav);return;}
  const c=current(),a=reviewCase(c),{a:action,x,mid,ref}=el.dataset;
  const mail=c.mails.find(m=>m.id===mid);
  if(!action&&el.dataset.key){inspect('row',el.dataset.key);return;}
  switch(action){
    case 'batch-record':if(c.example==='batch'&&c.mails.length===batchRecord.mails.length&&c.mails.every((m,i)=>m.text===batchRecord.mails[i])){c.artworkRead=checkedArtworkRead(c.mails,{...batchRecord,recordedAt:batchRecord.capturedAt});save('已载入本单的真实示例留档。');render();}break;
    case 'field-review':reviewOps.edit(c,x,ref);break;
    case 'field-batch':try{reviewOps.batch(c,x,ref);}catch(err){notice(err.message);}break;
    case 'field-alias':reviewOps.alias(c,x);break;
    case 'field-advice':reviewOps.advice(c,x,ref).catch(err=>notice(err.message));break;
    case 'proof-cloud':artActions.cloud(c);break;
    case 'proof-confirm':artActions.confirm(c,x);break;
    case 'proof-revoke':c.artworkConfirmations=(c.artworkConfirmations||[]).filter(item=>item.key!==x);c.updated=Date.now();save('已撤回本款的人工核定。');render();break;
    case 'proof-files':artActions.files(c,x);break;
    case 'field-preview':artActions.files(c,x,true);break;
    case 'review-files':artActions.files(c,x,'review');break;
    case 'proof-demo':demo('artwork');s.tab='artwork';render();break;
    case 'new':newCaseDialog();break;
    case 'add':mailDialog();break;
    case 'practice-mail':mailDialog(null,true);break;
    case 'edit-mail':if(mail)mailDialog(mail);break;
    case 'record-instruction':instructionDialog(c,mail||c.mails.at(-1),el.dataset.start===undefined?undefined:Number(el.dataset.start));break;
    case 'revoke-instruction':{
      const old=c.updated,entry=revokeInstruction(c,x);if(!entry)break;c.updated=Date.now();
      if(!persist(db)){delete entry.revokedAt;c.updated=old;notice('浏览器未能保存撤回操作，这条记录仍保留。');break;}
      s.saved=true;render();notice('已撤回人工指令，交接按其余有效来信重新核对。');break;
    }
    case 'close':dlg.close();break;
    case 'tab':s.tab=x;s.sourceOrigin='';render();break;
    case 'version-mode':s.versionMode=x;render();break;
    case 'factory':{
      s.tab='versions';s.versionMode='factory';render();
      const title=app.querySelector('#factory-title,.blank h2');if(title){title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});}break;
    }
    case 'filter':s.filter=x;render();break;
    case 'issue':case 'row':inspect(action,x);break;
    case 'source':{
      s.sourceOrigin=s.tab==='versions'?s.versionMode:['out','artwork'].includes(s.tab)?s.tab:'';sourceTrigger=el;s.highlight={id:mid,start:+el.dataset.start,end:+el.dataset.end};s.tab='mails';render();
      const article=document.getElementById('mail-'+mid),quote=article?.querySelector('mark');
      const target=quote||article;if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'center'});}break;
    }
    case 'back-version':{
      if(['out','artwork'].includes(s.sourceOrigin))s.tab=s.sourceOrigin;else{s.tab='versions';s.versionMode=s.sourceOrigin||'letters';}s.sourceOrigin='';render();
      const disclosure=sourceTrigger?.closest('details')?.id;if(disclosure)document.getElementById(disclosure)?.setAttribute('open','');
      restoreFocus(sourceTrigger);document.activeElement?.scrollIntoView({block:'nearest'});break;
    }
    case 'manual':manualDialog(x);break;
    case 'pick':{const f=a.byKey[x]?.history.find(h=>h.ref===ref);if(f){manualDecision(c,x,f.value,'采用「'+f.label+'」原句：'+f.quote,f.ref);save('已采用选定原句。');render();}break;}
    case 'undo-field':{const ix=c.decisions.indexOf(a.byKey[x]?.manual);if(ix>=0)c.decisions.splice(ix,1);save();render();break;}
    case 'handle':{const i=a.issues.find(z=>z.id===x);if(!i?.flag||i.locked)break;modal('记录条件句的处理依据',form(`<blockquote>${esc(i.flag.quote)}</blockquote><label class="formlabel" for="reason">人工核阅说明</label><textarea id="reason" name="reason" required maxlength="220"></textarea>`,'记录已核阅'),d=>{const note=String(d.get('reason')||'').trim();if(!note)throw Error('请补充核阅理由。');c.handled.push({id:x,stamp:stamp(c),note});dlg.close();save();render();});break;}
    case 'ai':aiAction(c,mail);break;
    case 'accept':if(mail?.proposals.some(f=>f.id===ref)){mail.accepted=mail.accepted.includes(ref)?mail.accepted.filter(id=>id!==ref):[...mail.accepted,ref];save();render();}break;
    case 'copy-one':{const i=a.issues.find(i=>i.id===x);if(i)void copy(selectedQuestion(c,a,i)?.question||i.ask);break;}
    case 'copy-buyer-draft':{const draft=document.querySelector('#buyer-draft-en');if(draft)void copy(draft.textContent);break;}
    case 'copy-reply':case 'download-reply':{const t=composeReply(c,a,new Set(a.issues.filter(i=>!s.excluded.has(i.id)).map(i=>i.id)));if(action==='copy-reply')void copy(t);else download(c.name+'-英文追问',t);break;}
    case 'download-handover':download(c.name+'-中文交接单',composeHandover(c,a));break;
    case 'register-handoff':registerDialog(c,a);break;
    case 'download-locked':case 'download-change':{
      const item=selectedHandoff(c,s.factoryBase);if(!item)break;
      const fileVersion=h=>h.demo?'示例假设基准':'交接V'+h.version;
      if(action==='download-locked'){download(c.name+'-'+fileVersion(item)+'-原件',lockedHandoffText(item));break;}
      const comparison=handoffComparison(item,c,a);
      if(!comparison.baseline)break;
      const target=comparison.target?fileVersion(comparison.target):'未登记工作稿';
      download(c.name+'-'+fileVersion(comparison.baseline)+'至'+target+'-改版通知',changeNotice(item,c,a,comparison));
      break;
    }
    case 'context-library':if(Object.hasOwn(craftFocus,x)){s.craftFocus=x;s.topic=craftFocus[x].topic;go('library');void liveSearch();}break;
    case 'print-work':window.print();break;
    case 'topic':if(Object.hasOwn(topics,x)){s.craftFocus='';s.topic=x;go('library');}break;
    case 'back-desk':go('desk');break;
    case 'search':void liveSearch();break;
    case 'cite':cite(c,el);break;
    case 'uncite':c.references.splice(Number(x),1);save();render();break;
    case 'unask':{const source=c.references[Number(x)];if(source){source.question='';source.context='';save('已撤回本条英文追问，工艺出处仍在交接单。');render();}break;}
    case 'manage':manage();break;
    case 'export-archive':try{download(c.name+'-换班档案',exportArchive(c),'json');}catch(e){area.querySelector('#manage-error').textContent=e.message;}break;
    case 'restore-archive':restoreDialog();break;
    case 'confirm-delete':{
      const cases=db.cases.filter(item=>item.id!==c.id);if(!cases.length)cases.push(createCase('新询盘'));
      const id=cases[0].id;if(!persist({cases,selected:id})){area.querySelector('#manage-error').textContent='浏览器未能保存这次删除，原询盘已保留。';break;}
      db.cases=cases;dlg.close();pickCase(id,{alreadySaved:true});break;
    }
    case 'demo':demo();break;
    case 'ai-demo':demo('semantic');break;
  }
});
document.addEventListener('change',e=>{
  if(e.target.id==='case-select')pickCase(e.target.value);
  if(e.target.id==='compare-select'){s.versionIndex=Number(e.target.value);render();}
  if(e.target.id==='factory-base'){s.factoryBase=e.target.value;render();}
  if(e.target.matches('[data-question]')){const id=e.target.dataset.question;if(e.target.checked)s.excluded.delete(id);else s.excluded.add(id);render();}
});
const reviewOps=reviewActions({modal,form,dlg,area,render,save,api,current});
const artActions=artworkActions({modal,form,dlg,area,api,save,render,notice,current,s});
brandMark(document.querySelector('#brand-mark'));
const entry=new URLSearchParams(location.search).get('demo');
if(['proof','classic','revision'].includes(entry))demo(({proof:'batch',classic:'artwork',revision:'revision'})[entry]);
else{if(['artwork','batch'].includes(current().example))s.tab='artwork';save();render();}
void refresh();
