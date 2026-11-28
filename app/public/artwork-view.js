import {reviewProducts,currentDecisions} from './field-review.js';
import {proofPlan} from './review-proof.js';
import {reviewPanel} from './review-panel.js';
import {semanticLineParts,semanticProofs,semanticLabel,semanticCovers} from './semantic-output.js';
import {batchRecord} from './batch-record.js';
import {artworkRows,sameRead,locateArtworkEvidence} from './artwork.js';
import {previewText} from './pdf-summary.js';
import {previewForm} from './pdf-compare.js';
import {sampleSummary,sampleRestriction} from './sample-work.js';
import {unfiledSampleLines,sampleBulkStatus} from './sample-line.js';

import {button,esc,pill} from './views.js';
import {artworkPath,artworkStatus,digitalProofOnly} from './artwork.js';

function evidence(ref,title){
  if(!ref)return '<p class="note">'+esc(title)+' · 待取得原句</p>';
  return `<div class="art-evidence"><div><span>${esc(title)}</span>${button(ref.label+' ↗','source',`data-mid="${esc(ref.mailId)}" data-start="${ref.start}" data-end="${ref.end}"`,'linkbtn')}</div><blockquote lang="en">${esc(ref.quote)}</blockquote></div>`;
}
function semanticDetails(line){
  const p=semanticLineParts(line);
  return '<p><strong>'+esc(p.order+p.bulk)+'</strong></p><p>'+esc(p.design+p.factory+p.sample+p.pending)+'</p>'+
    semanticProofs(line).map(({ref,fields})=>evidence(ref,fields.map(f=>semanticLabel(f)).join('、'))).join('');
}
function card(row,a,c){
  const check=row.check,quantity=a.byKey[row.key]?.value;
  const matched=row.fileStatus==='same',changed=['different','renamed'].includes(row.fileStatus);
  const summary=matched?'与签回参照件字节一致':changed?'车间件与参照件需要复核':'尚未比对车间文件';
  const sampleAction=row.sampleWork?.send?'按本款许可寄样':row.sampleWork?.deliveryHeld?'制作获准，暂不寄出':'工厂仅准备样品';
  const aliases=row.identityAliases?.length?'<span>'+row.identityAliases.map(esc).join(' / ')+'</span>':'';
  const detail=check?`<details class="art-digests"><summary>查看两份文件的核验记录</summary><dl><dt>签回件 · ${esc(check.signed.name)}</dt><dd>${esc(check.signed.digest)}</dd><dt>车间件 · ${esc(check.factory.name)}</dt><dd>${esc(check.factory.digest)}</dd></dl></details>`:'';
  const pending=row.suggestedBulk?'<aside class="art-suggestion"><strong>AI 找到了可能的开印指令</strong><p>请先核对买家说的是这一款。'+(row.aliasEvidence?'买家给出的称呼为 '+esc(row.aliasEvidence.alias)+'。':'')+'</p>'+button('核阅这条 AI 建议','proof-confirm','data-x="'+esc(row.key)+'"','small')+'</aside>':'';
  const semantic=a.semanticLines?.find(l=>l.keys.has(row.key));
  const comparison=row.permit?button(check?'重新比对文件':'比对工厂 PDF','proof-files',`data-x="${esc(row.key)}"`,'small'):'';
  if(semantic)return '<article class="art-card panel" data-proof-line="'+esc(row.key)+'"><header><h3>'+esc(row.sku)+'</h3></header>'+semanticDetails(semantic)+comparison+detail+(check?.preview?'<p>'+esc(previewText(check.preview))+'</p>':'')+pending+'</article>';
  return `<article class="art-card panel" data-proof-line="${esc(row.key)}"><header><div><h3>${esc(row.sku)}</h3>${aliases}${quantity?'<span>'+Number(quantity).toLocaleString('en-US')+' 只</span>':''}</div>${pill(artworkStatus(row),row.canHandOff?'clear':changed?'stop':'missing')}</header><p class="art-name">${esc(artworkPath(row)||'当前文件待核')}</p>${evidence(row.current,row.supersededSampleEvidence?'图稿出处 · 样品要求以后续来信为准':row.mixedDesignation?'图稿出处 · 原句涉及多款，以各款当前状态为准':'当前图稿')}${evidence(row.decision,row.mixedRelease?'含多款的原始批复 · 当前许可仅见本款状态':'买家授权')}
  <footer><div><strong>${esc(row.permit?summary:digitalProofOnly(row)?'仅发送电子校样':row.scope==='sample'?sampleAction:'大货交接待核')}</strong>${comparison}</div>${detail}${check?.preview?'<p class="note">'+esc(previewText(check.preview))+'</p>':''}${pending}${row.current?button('人工核阅范围','proof-confirm','data-x="'+esc(row.key)+'"','linkbtn'):'' }${row.note?'<p class="note">跟单员依据 · '+esc(row.note)+'</p>'+button('撤回人工核定','proof-revoke','data-x="'+esc(row.key)+'"','linkbtn'):''}</footer></article>`;
}
function fileView(c,a,s){
  const lines=a.artworks||[],busy=s.artworkBusy?.has(c.id);
  const batch=c.example==='batch'&&c.mails.length===batchRecord.mails.length&&c.mails.every((m,i)=>m.text===batchRecord.mails[i]);
  const exact=batch;
  const archive=exact||(s.status.hosted&&c.example==='artwork');
  const cloud=button(busy?'正在联读…':s.status.ai.available?'用 DeepSeek 联读本单':'查看示例联读留档','proof-cloud',busy||(!archive&&!s.status.ai.available)?'disabled':'','btn primary');
  const currentRead=sameRead(c.mails,c.artworkRead)?c.artworkRead:null;
  const pendingLinks=(currentRead?.pending||[]).map(item=>{
    const q=locateArtworkEvidence(c.mails,item.currentEvidence),d=locateArtworkEvidence(c.mails,item.decisionEvidence);
    return '<article class="art-suggestion"><strong>'+esc(item.sku)+' · '+esc(item.active)+'</strong><p>AI 找到了候选文件，款号与签回关系仍需核实。工厂不据此开印。</p>'+evidence(q,'文件出现处')+(item.folderEvidence?evidence(locateArtworkEvidence(c.mails,item.folderEvidence),'买家提到的文件夹'):'')+(d?evidence(d,'相关买家原话')+button('记录核阅依据','record-instruction','data-mid="'+esc(d.mailId)+'" data-start="'+d.start+'"','small'):'')+'</article>';
  }).join('')+(a.unassignedSampleEvidence||[]).map(ref=>'<article class="art-suggestion"><strong>样品指令待核款号</strong><p>请核对这句话对应哪款产品，确认后再执行。</p>'+evidence(ref,'买家原句')+'</article>').join('');
  const fileless=(a.semanticLines||[]).filter(l=>!l.art).map(l=>'<article class="art-card panel" data-sample-line="'+esc(l.key)+'"><header><h3>'+esc(l.sku)+'</h3></header>'+semanticDetails(l)+'</article>').join('');
  const sampleRows=fileless+unfiledSampleLines(a).filter(l=>!semanticCovers(a,l.key)).map(line=>{
    const work=line.work,review=a.sampleReviews?.get(line.key),source=line.evidence||work?.evidence||review?.evidence;
    return '<article class="art-card panel" data-sample-line="'+esc(line.key)+'"><header><h3>'+esc(line.sku)+'</h3></header><p>'+esc(sampleBulkStatus(line))+'</p><p><strong>'+
      esc(work?sampleSummary(work):sampleRestriction(review?.kind)||'样品许可待核')+'</strong></p>'+
      (source?evidence(source,'样品依据'):'')+(line.bulkEvidence?evidence(line.bulkEvidence,'大货依据'):'')+'</article>';
  }).join('');
  if(!lines.length&&sampleRows){
    const source=fileless?'DeepSeek 联读 · 按款查看买家指令':currentRead?.sampleInstructions?.length?'DeepSeek 联读 · 买家样品原句已核对':'本机规则 · 按买家来信分款';
    return '<section class="panel pad"><div class="art-kicker">'+esc(source)+'</div><h2>分款交接</h2><p>按买家原信核对样品动作和大货许可。图稿可在收到后补核。</p><div class="inline">'+cloud+button('查看交接输出','tab','data-x="out"','btn')+'</div><div class="art-grid">'+sampleRows+'</div>'+pendingLinks+'</section>';
  }
  if(!lines.length)return '<section class="panel pad art-empty"><h2>按款核对图稿与签认</h2><p>打开示例，或者录入买家关于图稿、样品和开印许可的来信。</p><div class="inline">'+button('打开分款签样示例','proof-demo')+button('添加买家来信','add')+(c.mails.length?cloud:'')+'</div>'+pendingLinks+'</section>';
  const mismatch=lines.filter(r=>['different','renamed'].includes(r.fileStatus)&&r.permit);
  const ready=lines.filter(r=>r.canHandOff),pending=lines.filter(r=>!r.canHandOff),read=Boolean(currentRead?.lines?.length||currentRead?.pending?.length);
  const local=read?artworkRows({...c,artworkRead:null},a.variants):lines;
  const changes=read?lines.filter(r=>r.source==='model'&&!local.some(o=>o.key===r.key&&o.active===r.active&&o.scope===r.scope&&o.releaseLimit?.quantity===r.releaseLimit?.quantity)):[];
  const batchRow=lines.find(r=>r.key==='v:lw-4x');
  let title=mismatch.length?'先核对 '+mismatch.map(r=>r.active).join('、'):ready.length?ready.map(r=>r.releaseLimit?r.sku+' · '+artworkStatus(r):r.sku).join('、')+(ready.some(r=>r.releaseLimit)?'':' 已获大货许可'):'大货图稿仍待签认';
  let description=mismatch.length?'车间文件有变化，请在安排印刷前核对这份稿件。':pending.length?pending.map(r=>r.sku+' · '+artworkStatus(r)).join('，')+'。':'可逐款查看签认原句，并核对工厂准备使用的 PDF。';
  if(batch&&!mismatch.length){
    title=batchRow?.releaseLimit?'这一批，买家只准印 '+batchRow.releaseLimit.quantity+' 只':'订了 1,200 只，这一批能印多少？';
    description=read?'核对买家授权的批次，再把要用的稿件和数量交给工厂。':'工厂说一托盘能装 600 只。联读三封邮件，找出买家真正准印的数量和对应稿件。';
  }
  const origin=currentRead?.recordedAt?'DeepSeek 示例留档 · '+c.artworkRead.recordedAt.slice(0,10):lines.some(r=>r.source==='operator')?'含跟单员核定 · 买家原句':read?'DeepSeek 联读 · 引文已定位':'本机规则 · 买家原句';
  const cover=batch?'/proofs/pocket/approved/cover.png':c.example==='artwork'?'/proofs/approved/Final.png':'';
  const steps=batch?'<nav class="case-route" aria-label="这笔订单的操作"><span>本单操作</span>'+button('买家原信','tab','data-x="mails"','linkbtn')+(batchRow?.permit?button('工厂文件','proof-files','data-x="v:lw-4x"','linkbtn'):'')+button('知乎试装经验','context-library','data-x="fit"','linkbtn')+button('工厂交接','tab','data-x="out"','linkbtn')+'</nav>':'';
  const changedDecision=changes.find(r=>r.decision)?.decision;
  const unmerged=read?currentRead.lines.filter(x=>!lines.some(r=>r.sku===x.sku&&r.active===x.active&&r.scope===x.scope)):[];
  const waiting=currentRead?.pending?.length||0;
  const summary=changes.length?'本次联读补出或更新 '+changes.length+' 款':unmerged.length||waiting?'发现待人工核阅的款式':'本次联读核实了已有判断';
  const detailText=changes.length?changes.map(r=>r.sku+' · '+artworkStatus(r)).join('，'):unmerged.length?'模型提到 '+unmerged.map(x=>x.sku).join('、')+'，其图稿或许可未完全核实。请核对原信。':'图稿和许可与原有记录一致，可逐款查回买家原句。';
  const result=read?'<div class="reading-result panel" role="status"><div><strong>'+esc(summary)+'</strong><p>'+esc(detailText)+'</p>'+(waiting?'<p>下方有 '+waiting+' 条候选图稿待人工核对。</p>':'')+'</div>'+(changedDecision?button('看这条买家原句','source','data-mid="'+esc(changedDecision.mailId)+'" data-start="'+changedDecision.start+'" data-end="'+changedDecision.end+'"','small'):'')+'</div>':'';
  return '<section aria-labelledby="art-title"><div class="art-lead"><div><div class="art-kicker">图稿签样 · '+esc(origin)+'</div><h2 id="art-title">'+esc(title)+'</h2><p>'+esc(description)+'</p></div>'+(cover?'<img src="'+cover+'" alt="本单买家签回稿缩略图" width="540" height="250">':'')+'</div>'+steps+
    '<div class="art-toolbar"><p>'+lines.length+' 款图稿 · '+c.mails.length+' 封来信</p><div class="inline">'+cloud+(exact&&s.status.ai.available&&!currentRead?.recordedAt?button('查看已核验示例','batch-record','','small'):'')+button('查看交接输出','tab','data-x="out"','btn')+'</div></div>'+result+'<div class="art-grid">'+lines.map(r=>card(r,a,c)).join('')+sampleRows+'</div>'+pendingLinks+'</section>';
}
export const sampleFiles={approved:'签回原件的副本',changed:'同名文件 · 更换条码',metadata:'同名文件 · 仅改文档备注'};
export function fileForm(row,sample,previewOnly=false){
  const reference=row.check?'<p class="note">已登记 '+esc(row.check.signed.name)+'。再次预览时请选择同一份签回件。</p>':'';
  const fields=reference+'<label for="proof-signed">买家签回参照件</label><input id="proof-signed" name="signed" type="file" accept=".pdf,application/pdf"><label for="proof-factory">工厂本次待用件</label><input id="proof-factory" name="factory" type="file" accept=".pdf,application/pdf">';
  const options=Object.entries(sampleFiles).map(([k,v])=>'<option value="'+k+'" '+(k==='changed'?'selected':'')+'>示例 · '+v+'</option>').join('');
  return '<p>本次核对 <strong>'+esc(row.sku)+'</strong> 的 <strong>'+esc(artworkPath(row))+'</strong>。</p>'+
    (sample?'<label for="proof-mode">选择要比对的文件</label><select id="proof-mode" name="mode">'+options+'<option value="custom">选择自己的两份 PDF</option></select>':'')+
    '<div id="proof-pickers" '+(sample?'hidden':'')+'><div class="art-picker">'+fields+'</div></div>'+previewForm()+
    (previewOnly?'<p class="smallmeta">仅预览文件差异。正式核验需另行确认当前图稿与买家许可。</p>':'<p class="smallmeta">每份上限 32 MiB。文件指纹、核对范围及差异摘要随交接保存。文件有变化时由跟单员核实。</p>');
}
export async function samplePdf(kind,family='nerine'){
  if(!Object.hasOwn(sampleFiles,kind))throw Error('请选择有效试件。');
  const pocket=family==='pocket',name=pocket?'PocketSleeve_v6.pdf':'Final.pdf';
  const response=await fetch('/proofs/'+(pocket?'pocket/':'')+kind+'/'+name);
  if(!response.ok)throw Error('试件暂时不可读，请重试。');
  return new File([await response.blob()],name,{type:'application/pdf'});
}

export function artworkView(c,a,s){
  const panel=reviewPanel(c);
  if(!panel&&(c.example||!c.reviewWorkflow||!c.mails.length))return fileView(c,a,s);
  const busy=s.artworkBusy?.has(c.id),cloud=button(busy?'正在联读…':'用 DeepSeek 联读本单','proof-cloud',busy||!s.status.ai.available?'disabled':'','btn primary');
  const rows=reviewProducts(c);
  const controls=rows.map(row=>{
    const plan=proofPlan(c,row,a,currentDecisions(c,row));
    if(plan)return button(row.sku+' · '+(plan.check?'复核已登记的工厂文件':plan.historical?'绑定历史签回件与工厂 PDF':'登记签回件与工厂 PDF'),'review-files','data-x="'+esc(row.id)+'"','small');
    const file=row.fields.get('artworkFile')?.value;
    if(typeof file!=='string'||!file.toLowerCase().endsWith('.pdf'))return row.fields.get('artworkUse')?.value==='existing'?'<p>沿用历史图稿时，请先审核本款「图稿用途」，再登记历史签回件和本次工厂 PDF。如仍有停印或稿件冲突，须先核实最新授权。</p>':'';
    const names=[row.sku,row.id,...row.aliases].map(n=>n.toLowerCase());
    const linked=a.artworks.find(r=>r.active===file&&(names.includes(r.sku.toLowerCase())||names.includes(r.key.slice(2))));
    if(linked?.permit)return button(row.sku+' · 比对工厂 PDF','proof-files','data-x="'+esc(linked.key)+'"','small');
    return button(row.sku+' · 预览两份 PDF','field-preview','data-x="'+esc(row.id)+'"','small')+
      (linked?.current?button('核定签回稿','proof-confirm','data-x="'+esc(linked.key)+'"','small'):'');
  }).join('');
  return '<div class="art-toolbar inline">'+cloud+button('查看签核交接','tab','data-x="out"','btn')+button('知乎工艺参考','context-library','data-x="fit"','linkbtn')+controls+'</div>'+(panel||'<section class="panel pad"><h2>等待联读当前来信</h2><p>联读后可浏览各款的 AI 交接草稿，核对后生成正式交接单。</p></section>');
}
