import {fieldNames,fieldLabel,labelValue,reviewProducts,currentDecisions,decideField,saveAlias,orderContext,ordinaryField,pendingReferences,acceptReferences} from './field-review.js';
import {currentMailSpans} from './artwork.js';
import {esc,button} from './views.js';
import {deliverySplit} from './draft-evidence.js';
const statusNames={conflict:'本批准印数超过订数，请回查买家原句',checked:'机器核对通过',owner:'款式归属待核',quote_missing:'主引文待定位，可查相关来信',sender:'请核对买家身份',needs_review:'字段用途或最新指令待核',multiple:'同封含多项，请区分用途与去向'};
statusNames.historical='转发内的历史订数 · 当前适用性待核';
function link(ref,c){
 const mail=c.mails[ref.mail-1];
 return mail?button('邮件 '+ref.mail+' ↗','source','data-mid="'+esc(mail.id)+'" data-start="'+ref.start+'" data-end="'+ref.end+'"','linkbtn'):'';
}
const attr=(row,field)=>'data-x="'+esc(row.id)+'" data-ref="'+esc(field)+'"';

function promptFor(row,e){
 if(e.status==='historical')return '这是转发中的历史订数。请依据买家当前来信核实仍然适用的数量。';
 if(['question','bulkQuestion','ownerQuestion'].includes(e.field))return String(e.value);
 if(e.status==='owner')return '这条“'+labelValue(e.value)+'”是否属于 '+row.sku+'？';
 if(e.status==='quote_missing')return '请在来信中找到能证明“'+labelValue(e.value)+'”的完整买家原句。';
 if(e.status==='sender')return '哪封买家回信确认了“'+labelValue(e.value)+'”？';
 return '请核对 '+row.sku+' 的'+fieldLabel(e.field)+'是否仍为“'+labelValue(e.value)+'”。';
}
export function reviewPanel(c){
 const rows=reviewProducts(c),context=orderContext(c);if(!rows.length&&!context.length)return '';
 const cards=rows.map(row=>{
  const decisions=currentDecisions(c,row);
  const renderField=e=>{
   const ordinary=ordinaryField(c,row,e);
   const d=decisions.get(e.field),old=row.candidates.filter(x=>x.field===e.field&&x!==e);
   const parallel=e.status==='multiple'?old.filter(h=>h.value!==e.value&&h.evidence[0]?.mail===e.evidence[0]?.mail):[];
   const evidence=e.located.map(r=>'<div>'+link(r,c)+' <q lang="en">'+esc(r.context)+'</q></div>').join('');
   const advice=(c.reviewAdvice||[]).findLast(v=>v.product===row.id&&v.field===e.field&&v.stamp===c.mails.map(m=>m.id).join('/')&&v.candidate===JSON.stringify([e.value,e.evidence]));
   return '<article class="review-field '+(ordinary?'review-reference':'review-priority')+'" data-review-field="'+esc(e.field)+'"><div><b>'+esc(fieldLabel(e.field))+'</b><strong class="review-value">'+esc(labelValue(e.value))+'</strong></div>'+parallel.map(h=>'<p class="review-alternative">同封另一项 · '+esc(labelValue(h.value))+'<br><q>'+esc(h.located[0]?.context||h.evidence[0]?.quote||'原句待确认')+'</q></p>').join('')+'<small>'+esc(statusNames[e.status])+ (ordinary?' · 普通信息':' · 单独审核')+'</small>'+
    (!ordinary&&e.status!=='checked'&&!['question','ownerQuestion','bulkQuestion'].includes(e.field)?'<p>'+esc(promptFor(row,e))+'</p>':'')+
    (d?'<p>人工记录 · '+esc(d.action==='reject'?'已拒绝':d.action==='correct'?'已改为 '+labelValue(d.value):'已确认 '+labelValue(d.value))+'</p>':'')+
    '<details><summary>查看依据'+(old.length?'与早先提议':'')+'</summary>'+evidence+
    e.evidence.filter(r=>!e.located.some(v=>v.mail===r.mail&&v.quote===r.quote)).map(r=>'<p>模型引文待定位 · '+esc(r.quote)+'</p>').join('')+
    old.map(h=>'<p>早先提议 · '+esc(labelValue(h.value))+'</p>').join('')+'</details>'+
    (advice?'<p>AI 复核建议 · '+esc(advice.text)+'</p>':'')+button('审核此项','field-review',attr(row,e.field),'small')+
    (!ordinary&&e.status!=='checked'&&Object.hasOwn(fieldNames,e.field)&&!advice?button('复核疑点','field-advice',attr(row,e.field),'linkbtn'):'')+'</article>';
  };
  const values=[...row.fields.values()];
  const ordinary=values.filter(e=>ordinaryField(c,row,e));
  const focus=values.filter(e=>!ordinaryField(c,row,e));
  const pending=pendingReferences(c,row);
  const group=(title,items)=>items.length?'<h4>'+title+' <small>'+items.length+' 项</small></h4><div class="review-grid">'+items.map(renderField).join('')+'</div>':'';
  const batch=pending.length?button('已浏览，确认 '+pending.length+' 项普通信息','field-batch',attr(row,pending.map(e=>e.field).join(',')),'btn'):'';
  return '<article class="panel pad" data-review-product="'+esc(row.id)+'"><h3>'+esc(row.sku)+'</h3><p>款式标识 · '+esc(row.product)+(row.aliases.length?' · 来信称呼 '+esc(row.aliases.join(' / ')):'')+'</p>'+group('普通信息',ordinary)+batch+group('重点审核',focus)+button('补录字段','field-review',attr(row,''),'small')+button('核对款式简称','field-alias',attr(row,''),'linkbtn')+'</article>';
 }).join('');
 return '<section class="review-workbench"><h2>AI 交接草稿</h2><p>先浏览每款的普通信息，再核对批量、有效图稿和寄样授权。正式交接单只采用人工签核的内容。</p>'+cards+context.map(row=>'<aside class="panel pad"><h3>'+ ({offer:'供应商提议 · 尚无买家订购依据',sample:'样品记录 · 待核所属款式',unassigned:'订单待问 · 尚未归属任何款式'}[row.contextKind])+'</h3><p>'+esc(row.contextKind!=='unassigned'?row.sku:(row.candidates.find(e=>e.field==='ownerQuestion')||row.candidates.find(e=>e.field==='question'))?.value||row.sku)+'</p>'+(row.contextKind==='sample'?'<details><summary>查看样品记录及买家原句</summary>'+row.candidates.map(e=>'<p>'+esc(fieldLabel(e.field))+' · '+esc(labelValue(e.value))+'</p>'+e.located.map(r=>link(r,c)+' '+esc(r.quote)).join(' ')).join('')+'</details>':'')+'</aside>').join('')+'</section>';
}
export function reviewActions({modal,form,dlg,area,render,save,api,current}){
 function select(c,id){const row=reviewProducts(c).find(r=>r.id===id);if(!row)throw Error('本单来信或款式已变化，请重新联读。');return row;}
 function edit(c,id,field){
  const row=select(c,id),e=row.fields.get(field);
  const sources=c.mails.flatMap(currentMailSpans);
  const first=e?.status!=='quote_missing'&&e?.located.find(r=>!r.supplier&&r.mail===e.evidence[0]?.mail&&r.quote===e.evidence[0]?.quote);
  const selectedSource=first&&sources.find(s=>s.index+1===first.mail&&s.start<=first.start&&s.end>=first.end);
  const options=(selectedSource?'':'<option value="" selected disabled>请选择能支持这项判断的买家原句</option>')+sources.map((s,i)=>'<option value="'+i+'" '+(s===selectedSource?'selected':'')+'>邮件 '+(s.index+1)+' · '+esc(s.quote)+'</option>').join('');
  const fields=Object.keys(fieldNames).map(f=>'<option value="'+f+'" '+(f===field?'selected':'')+'>'+fieldNames[f][0]+'</option>').join('');
  const canAccept=e&&e.status!=='conflict'&&!(field==='artworkFile'&&e.status==='multiple');
  const split=field==='sampleDestination'&&deliverySplit(row,currentDecisions(c,row),row.fields.get('sampleSendQty')?.value,e?.value,reviewProducts(c));
  const routing=split?.structured?'<p>模型整理的分寄明细 · '+esc(split.route.map(r=>r.count+' 件至 '+r.place).join('，'))+'</p><p>'+esc(split.quotes.join(' / '))+'</p><label><input type="checkbox" name="splitVerified"> 已对照所选买家原句逐一核实每处件数和地点</label>':'';
  const html='<p>'+esc(row.sku)+'</p>'+(e?'<b>'+esc(fieldLabel(field))+' · '+esc(labelValue(e.value))+'</b>':'<label>补录字段<select name="field">'+fields+'</select></label>')+
   routing+'<label>处理方式<select name="operation">'+(canAccept?'<option value="accept">确认候选值</option>':'')+'<option value="correct">录入修正值</option>'+(e?'<option value="reject">拒绝提议</option>':'')+'</select></label>'+
   '<label>修正值<input name="value" list="review-enums" maxlength="500" value="'+esc(e?.value??'')+'"></label><datalist id="review-enums">'+
     (field==='bulkStatus'?['approved','partial','hold','pending','cancelled']:field==='sampleAction'?['make_and_send','make_and_retain','send_existing','retain_existing','digital_only','make_only','none_needed','hold','pending','mixed']:[]).map(v=>'<option value="'+v+'">'+esc(labelValue(v))+'</option>').join('')+'</datalist>'+
   '<label>核对依据<select name="source" required>'+options+'</select></label><label>核对记录<input name="note" maxlength="240" placeholder="确认原值可留空；改值或拒绝请写明原因"></label>';
  const ids=c.mails.map(m=>m.id).join('/'),snapshot=c.artworkRead;
  modal('审核买家字段',form(html,'保存人工结论'),data=>{
   if(current()!==c||snapshot!==c.artworkRead||c.mails.map(m=>m.id).join('/')!==ids)throw Error('审核期间来信已变，请重新核对。');
   const choice=data.get('source'),src=choice!==''&&sources[Number(choice)];if(!src)throw Error('请选择买家原句。');
   const action=data.get('operation'),note=String(data.get('note')||'').trim();
   if(action!=='accept'&&!note)throw Error('改值或拒绝时请写明原因。');
   decideField(c,id,field||data.get('field'),action,data.get('value'),{mail:src.index+1,quote:src.quote},note||'经办人核对所选买家原句后确认当前值',Boolean(routing&&data.has('splitVerified')));
   dlg.close();save('已保存人工核对记录。');render();
  });
 }
 function alias(c,id){
  const row=select(c,id),currentLinks=(c.productLinks||[]).filter(l=>l.product===row.product);
  modal('核对 '+row.sku+' 的简称',form('<label>来信中的简称<input name="alias" maxlength="100" required></label><select name="mode"><option value="add">确认归入本款</option><option value="remove">撤回这条映射</option></select><p>已映射 · '+esc(currentLinks.map(l=>l.alias).join('、')||'无')+'</p>','保存映射'),data=>{
   if(current()!==c)throw Error('订单已切换。');
   const name=String(data.get('alias')).trim();
   if(data.get('mode')==='remove')c.productLinks=(c.productLinks||[]).filter(l=>!(l.product===row.product&&l.alias===name));else saveAlias(c,name,row.product);
   dlg.close();save('已记录款式映射。');render();
  });
 }
 async function advice(c,id,field){
  const row=select(c,id),e=row.fields.get(field);if(!e||e.status==='checked')return;
  const mails=[...new Set(e.evidence.map(r=>r.mail))].filter(i=>c.mails[i-1]).slice(0,3);
  if(!mails.length)throw Error('缺少相关原信，请先人工核对。');
  const snapshot=c.artworkRead,stamp=c.mails.map(m=>m.id).join('/'),candidate=JSON.stringify([e.value,e.evidence]);
  modal('仅复核本字段',form('<p>'+esc(promptFor(row,e))+'</p><p>将邮件 '+mails.join('、')+' 的脱敏原文及此字段发送给 DeepSeek 官方 Flash。答复只作为复核建议。</p>','同意并复核疑点'),async()=>{
   const r=await api('/api/artwork',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mails:mails.map(i=>c.mails[i-1].text),consentRemote:true,consentScope:'this-order',exception:{sku:row.sku,field,value:e.value}})});
   if(current()!==c||snapshot!==c.artworkRead||stamp!==c.mails.map(m=>m.id).join('/'))throw Error('来信已更新，复核已失效。');
   if(!r.advice)throw Error(r.notice||'未取得可用建议，可以人工核对。');
   c.reviewAdvice=[...(c.reviewAdvice||[]),{product:id,field,text:r.advice,stamp,candidate}].slice(-48);
   dlg.close();save('已保存建议，请核对后自行签核。');render();
  });
 }
 function batch(c,id,listed){
  if(current()!==c)throw Error('订单已切换。');
  acceptReferences(c,id,(listed||'').split(','));
  save('普通信息已确认。生产与寄样授权仍须单独核对。');render();
 }
 return {edit,alias,advice,batch};
}
