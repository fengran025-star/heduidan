import {batchRecord} from './batch-record.js';
import {inspectPdfs} from './pdf-compare.js';

import {artworkView,fileForm,sampleFiles,samplePdf} from './artwork-view.js';
import {bindFiles,checkedArtworkRead,confirmArtwork,digestPdf,evidenceKey,proofLabels} from './artwork.js';
import {reviewProducts,currentDecisions} from './field-review.js';
import {proofPlan,recordReviewedFiles} from './review-proof.js';
import {reviewCase} from './reconcile.js';
import {esc} from './views.js';
export {artworkView};
export function artworkActions({modal,form,dlg,area,api,save,render,notice,current,s}){
  const pending=new Set();s.artworkBusy=pending;
  function cloud(c){
    if(!c.mails.length||pending.has(c.id))return;
    const exact=c.example==='batch'&&c.mails.length===batchRecord.mails.length&&c.mails.every((m,i)=>m.text===batchRecord.mails[i]);
    const archived=!s.status.ai.available&&(exact||s.status.hosted&&c.example==='artwork');
    if(!s.status.ai.available&&!archived){notice('DeepSeek 官方未配置，可继续本机核对。');return;}
    const snapshot=c.mails.map(({id,text,label})=>({id,text,label}));
    const previousRead=c.artworkRead;
    const stable=()=>c.artworkRead===previousRead&&c.mails.length===snapshot.length&&c.mails.every((m,i)=>m.id===snapshot[i].id&&m.text===snapshot[i].text);
    const list=snapshot.map(m=>'<li>'+esc(m.label)+' · '+m.text.length+' 字</li>').join('');
    modal(archived?'查看真实示例留档':'联读这张询盘的买家指令',form('<p>'+(archived?'载入这组虚构邮件已核验的官方模型结果。':'确认后，将下列 '+snapshot.length+' 封脱敏来信发送给 DeepSeek 官方 Flash，按款核对图稿、采购数量、开印许可，以及样品怎样制作和寄送。')+' PDF 留在本机。结果格式损坏时会先本地修复，必要时再请求一次。</p><ul>'+list+'</ul>',archived?'查看留档':'同意并联读本单'),async()=>{
      if(!stable())throw Error('来信已变，请重新选择本次联读。');
      if(pending.has(c.id))return;pending.add(c.id);c.reviewWorkflow=true;save();dlg.close();render();
      try{
        const data=archived&&exact?{...batchRecord,state:'archived',recordedAt:batchRecord.capturedAt}:await api('/api/artwork',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({mails:snapshot.map(m=>m.text),consentRemote:true,consentScope:'this-order'}),signal:AbortSignal.timeout(155000)});
        if(!stable())return;
        if(data.state==='rules'){notice(data.notice);return;}
        const result=checkedArtworkRead(c.mails,data);
        if(!result.lines.length&&!result.pending?.length&&!result.sampleInstructions?.length&&!result.semanticRows?.length&&!result.reviewDraft){notice('此次未找到能回查的图稿或分款指令，请核对买家原信。');return;}
        c.artworkRead=result;if(result.reviewDraft)c.reviewWorkflow=true;c.updated=Date.now();
        const found=result.semanticRows?.length||new Set([...result.lines,...(result.sampleInstructions||[])].map(r=>r.sku)).size;
        save(data.state==='review'?data.notice:data.state==='archived'?'已显示真实示例留档，可点开买家原句。':'已联读 '+snapshot.length+' 封信，'+found+' 款结果可回查原文。');
      }catch(e){if(exact&&stable()){c.artworkRead=checkedArtworkRead(c.mails,{...batchRecord,recordedAt:batchRecord.capturedAt});save('实时服务未完成，当前显示这组虚构邮件的真实留档。');}else notice(e.message||'联读未完成，可继续使用本机工作稿。');}
      finally{pending.delete(c.id);render();}
    });
  }
  function files(c,key,mode=false){
    const previewOnly=mode===true,review=mode==='review';
    const reviewed=()=>{const product=reviewProducts(c).find(r=>r.id===key);return product&&proofPlan(c,product,reviewCase(c),currentDecisions(c,product));};
    let row;
    if(review){row=reviewed();if(!row)return;}
    else if(previewOnly){
      const product=reviewProducts(c).find(r=>r.id===key),file=product?.fields.get('artworkFile')?.value;
      if(typeof file!=='string'||!file.toLowerCase().endsWith('.pdf'))return;
      row={sku:product.sku,active:file,key};
    }else{
      row=reviewCase(c).artworks.find(r=>r.key===key);
      if(!row?.permit)return;
    }
    const basis=evidenceKey(row);
    const family=c.example==='artwork'&&row.key==='v:nerine'&&row.active==='Final.pdf'?'nerine':
      c.example==='batch'&&row.key==='v:lw-4x'&&row.active==='PocketSleeve_v6.pdf'?'pocket':'';
    let revision=0,task=null,preview=null;
    const read=async()=>{
      const mode=area.querySelector('#proof-mode')?.value||'custom';
      if(mode==='custom')return [area.querySelector('#proof-signed')?.files[0],area.querySelector('#proof-factory')?.files[0]];
      return Promise.all([samplePdf('approved',family),samplePdf(mode,family)]);
    };
    const currentView=token=>revision===token&&dlg.open&&area.querySelector('.proof-result')===result;
    async function compare(){
      const token=revision;
      preview=null;
      result.textContent='正在本机逐页比较…';
      const pageNumber=Number(area.querySelector('[name="proofPage"]').value)||0;
      try{
        const [left,right]=await read();
        const p=await inspectPdfs(left,right,result,{pageNumber,isCurrent:()=>currentView(token)});
        if(currentView(token))preview=p;
      }catch(e){if(currentView(token))result.textContent='预览未完成。'+(e?.message?.includes('选择')||e?.message?.includes('页码')?e.message:'可重新选择 PDF，或按文件指纹核对并记录。');}
    }
    const archiveInput=review?'<label>签回出处（原邮件日期与标题、档案号或记录位置）<input name="archiveSource" required maxlength="180" value="'+esc(row.check?.archiveSource||'')+'" '+(row.check?'readonly':'')+'></label><label><input type="checkbox" required name="masterConfirmed"> 已从该出处核实款式和有效版本，左侧文件为买家签回原件</label>':'';
    modal(previewOnly?'预览两份 PDF':'比对工厂 PDF',form(fileForm({...row,active:row.active||'历史签回原件'},Boolean(family),previewOnly)+archiveInput,previewOnly?'关闭预览':'核对并记录'),async data=>{
      if(previewOnly){dlg.close();return;}
      const token=revision;const [left,right]=await read();
      const signed=left?await digestPdf(left):row.check?.signed;
      if(!signed)throw Error('请选择买家签回参照件。');
      const second=await digestPdf(right);
      if(task)await task;
      else if(left){task=compare();await task;}
      const latest=review?reviewed():reviewCase(c).artworks.find(r=>r.key===key);
      if(review&&latest?.check!==row.check)throw Error('签回文件记录已变，请重新打开比对。');
      if(!currentView(token)||current()!==c||!latest?.permit||evidenceKey(latest)!==basis)throw Error('文件或图稿已变化，请再次核对。');
      if(review){
        if(!data.has('masterConfirmed'))throw Error('请先逐款核实签回出处。');
        recordReviewedFiles(c,latest,signed,second,data.get('archiveSource'),preview);
      }else bindFiles(c,latest,signed,second,preview);
      c.updated=Date.now();dlg.close();save('本地 PDF 核验已写入这款的双语交接。');render();
    });
    const result=area.querySelector('.proof-result'),select=area.querySelector('#proof-mode');
    const clear=()=>{revision++;task=null;preview=null;result.replaceChildren();};
    const start=()=>{if(task)return;task=compare();};
    area.querySelector('[data-inspect]').addEventListener('click',start);
    for(const input of area.querySelectorAll('input'))input.addEventListener('change',clear);
    if(select)select.addEventListener('change',()=>{clear();area.querySelector('#proof-pickers').hidden=select.value!=='custom';if(select.value!=='custom')start();});
    if(family)start();
  }
  function confirm(c,key){
    const row=reviewCase(c).artworks.find(r=>r.key===key);if(!row?.current)return;
    const first=row.decision||row.current;
    const mailOptions=c.mails.map((m,i)=>'<option value="'+(i+1)+'" '+(i===first.index?'selected':'')+'>'+esc(m.label)+'</option>').join('');
    const choices=Object.keys(proofLabels).map(k=>'<option value="'+k+'">'+esc(proofLabels[k])+'</option>').join('');
    modal('核阅 '+row.sku+' 的作业范围',form('<p>当前文件 <strong>'+esc(row.active)+'</strong>。这条人工记录只适用于当前这版来信。</p><label for="art-mail" class="formlabel">选择买家来信</label><select name="mail" id="art-mail">'+mailOptions+'</select><details><summary>查看这封原文</summary><pre id="art-body" class="exporttext"></pre></details><label for="art-quote" class="formlabel">能证明作业范围的买家原句</label><textarea id="art-quote" name="quote" required rows="3" maxlength="1000">'+esc(first.quote)+'</textarea><label for="art-scope" class="formlabel">本款授权范围</label><select name="scope" id="art-scope" required><option value="">请选择</option>'+choices+'</select><label for="art-note" class="formlabel">核阅依据</label><textarea id="art-note" name="note" rows="2" maxlength="280" required></textarea>','保存人工核定'),data=>{
      const latest=reviewCase(c).artworks.find(r=>r.key===key);if(!latest||evidenceKey(latest)!==evidenceKey(row))throw Error('图稿已变化，请重新核对。');
      confirmArtwork(c,latest,String(data.get('scope')),{mail:Number(data.get('mail')),quote:String(data.get('quote'))},data.get('note'));
      c.updated=Date.now();dlg.close();save('人工核定已写入本单交接。');render();
    });
    const select=area.querySelector('#art-mail'),body=area.querySelector('#art-body');
    const show=()=>{body.textContent=c.mails[Number(select.value)-1]?.text||'';};
    select.addEventListener('change',()=>{show();area.querySelector('#art-quote').value='';});show();
  }
  return {cloud,files,confirm};

}
