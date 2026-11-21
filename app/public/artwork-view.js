
import {button,esc,pill} from './views.js';
import {artworkStatus} from './artwork.js';

function evidence(ref,title){
  if(!ref)return '<p class="note">'+esc(title)+' · 待取得原句</p>';
  return `<div class="art-evidence"><div><span>${esc(title)}</span>${button(ref.label+' ↗','source',`data-mid="${esc(ref.mailId)}" data-start="${ref.start}" data-end="${ref.end}"`,'linkbtn')}</div><blockquote lang="en">${esc(ref.quote)}</blockquote></div>`;
}
function card(row,a,c){
  const check=row.check,quantity=a.byKey[row.key]?.value;
  const matched=row.fileStatus==='same',changed=['different','renamed'].includes(row.fileStatus);
  const summary=matched?'与签回参照件字节一致':changed?'车间件与参照件需要复核':'尚未比对车间文件';
  const aliases=row.identityAliases?.length?'<span>'+row.identityAliases.map(esc).join(' / ')+'</span>':'';
  const detail=check?`<details class="art-digests"><summary>查看两份文件的核验记录</summary><dl><dt>签回件 · ${esc(check.signed.name)}</dt><dd>${esc(check.signed.digest)}</dd><dt>车间件 · ${esc(check.factory.name)}</dt><dd>${esc(check.factory.digest)}</dd></dl></details>`:'';
  const comparison=row.permit?button(check?'重新比对文件':'比对工厂 PDF','proof-files',`data-x="${esc(row.key)}"`,'small'):'';
  return `<article class="art-card panel" data-proof-line="${esc(row.key)}"><header><div><h3>${esc(row.sku)}</h3>${aliases}${quantity?'<span>'+Number(quantity).toLocaleString('en-US')+' 只</span>':''}</div>${pill(artworkStatus(row),row.canHandOff?'clear':changed?'stop':'missing')}</header><p class="art-name">${esc(row.active||'当前文件待核')}</p>${evidence(row.current,'当前图稿')}${evidence(row.decision,'买家授权')}
  <footer><div><strong>${esc(row.permit?summary:row.scope==='sample'?'工厂仅准备样品':'大货交接待核')}</strong>${comparison}</div>${detail}${row.current?button('人工核阅范围','proof-confirm','data-x="'+esc(row.key)+'"','linkbtn'):'' }${row.note?'<p class="note">跟单员依据 · '+esc(row.note)+'</p>'+button('撤回人工核定','proof-revoke','data-x="'+esc(row.key)+'"','linkbtn'):''}</footer></article>`;
}
export function artworkView(c,a,s){
  const lines=a.artworks||[],busy=s.artworkBusy?.has(c.id);
  const cloud=button(busy?'正在联读…':s.status.hosted&&!s.status.ai.available?'查看示例联读留档':'用 DeepSeek 联读本单','proof-cloud',busy||(!s.status.ai.available&&!(s.status.hosted&&c.example==='artwork'))?'disabled':'','btn');
  const example=button('打开分款签样示例','proof-demo','','small');
  if(!lines.length)return `<section class="panel pad art-empty"><h2>按款核对图稿与签认</h2><p>录入买家选用 PDF 图稿和批准工作的来信，或用示例试一次换班。</p><div class="inline">${example}${button('添加买家来信','add')}${c.mails.length?cloud:''}</div></section>`;
  const mismatch=lines.filter(row=>['different','renamed'].includes(row.fileStatus)&&row.permit);
  const ready=lines.filter(r=>r.canHandOff),pending=lines.filter(r=>!r.canHandOff);
  const title=mismatch.length?'先核对 '+mismatch.map(r=>r.active).join('、'):ready.some(r=>r.releaseLimit)?ready.map(r=>r.sku+' · '+artworkStatus(r)).join('，'):ready.length?ready.map(r=>r.sku).join('、')+' 已获大货许可':'大货图稿仍待签认';
  const waiting=lines.filter(r=>!r.canHandOff).map(r=>r.sku+' · '+artworkStatus(r));
  const description=mismatch.length?'车间件与签回件有差异。暂缓用这份文件印大货，待跟单员核实。':pending.length?waiting.join('，')+'。':'可按款查看签认原句，并核对工厂准备使用的 PDF。';
  const origin=lines.some(r=>r.source==='operator')?'含跟单员核定 · 买家原句':lines.some(r=>r.source==='model')?(c.artworkRead?.recordedAt?'DeepSeek 示例留档 · '+c.artworkRead.recordedAt.slice(0,10):'DeepSeek 联读 · 引文已定位'):'本机规则 · 买家原句';
  return `<section aria-labelledby="art-title"><div class="art-lead"><div><div class="art-kicker">图稿签样 · ${esc(origin)}</div><h2 id="art-title">${esc(title)}</h2><p>${esc(description)}</p></div>${c.example==='artwork'?'<img src="/proofs/approved/Final.png" alt="Nerine 彩盒签回稿缩略图" width="576" height="288">':''}</div>
  <div class="art-toolbar"><p>${lines.length} 款图稿 · ${c.mails.length} 封来信</p><div class="inline">${cloud}${button('查看交接输出','tab','data-x="out"','btn primary')}</div></div>
  <div class="art-grid">${lines.map(r=>card(r,a,c)).join('')}</div></section>`;
}
export const sampleFiles={approved:'签回原件的副本',changed:'同名文件 · 更换条码',metadata:'同名文件 · 仅改文档备注'};
export function fileForm(row,sample){
  const reference=row.check?'<p class="note">沿用已登记签回件 '+esc(row.check.signed.name)+' · SHA-256 '+esc(row.check.signed.digest.slice(0,16))+'…</p>':'<label for="proof-signed">买家签回参照件</label><input id="proof-signed" name="signed" type="file" accept=".pdf,application/pdf">';
  const fields='<div class="art-picker">'+reference+'<label for="proof-factory">工厂本次待用件</label><input id="proof-factory" name="factory" type="file" accept=".pdf,application/pdf"></div>';
  return `<p>本次核对 <strong>${esc(row.sku)}</strong> 的 <strong>${esc(row.active)}</strong>。请用已向买家核实来源的签回件作参照。</p>${sample?`<label for="proof-mode" class="formlabel">选择要比对的文件</label><select id="proof-mode" name="mode">${Object.entries(sampleFiles).map(([k,v])=>`<option value="${k}" ${k==='changed'?'selected':''}>示例 · ${v}</option>`).join('')}<option value="custom">选择自己的两份 PDF</option></select><div id="proof-preview" class="art-preview"><figure><figcaption>签回件 · Final.pdf</figcaption><img src="/proofs/approved/Final.png" alt="买家签回稿"><strong>试件货号 NBX-4071</strong></figure><figure><figcaption>车间件 · Final.pdf</figcaption><img id="proof-plant-preview" src="/proofs/changed/Final.png" alt="车间待用稿"><strong id="proof-code">试件货号 NBX-4079</strong></figure></div>`:''}<div id="proof-pickers" ${sample?'hidden':''}>${fields}</div><p class="smallmeta">每份上限 32 MiB。在当前浏览器计算 SHA-256，记录文件名、大小和摘要。文件有差异时，由跟单员核实改动。</p>`;
}
export async function samplePdf(kind){
  if(!Object.hasOwn(sampleFiles,kind))throw Error('请选择有效试件。');
  const response=await fetch('/proofs/'+kind+'/Final.pdf');
  if(!response.ok)throw Error('试件暂时不可读，请重试。');
  return new File([await response.blob()],'Final.pdf',{type:'application/pdf'});
}
