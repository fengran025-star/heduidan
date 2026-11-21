
import {artworkView,fileForm,sampleFiles,samplePdf} from './artwork-view.js';
import {bindFiles,checkedArtworkRead,confirmArtwork,digestPdf,evidenceKey,proofLabels} from './artwork.js';
import {reviewCase} from './reconcile.js';
import {esc} from './views.js';
export {artworkView};
export function artworkActions({modal,form,dlg,area,api,save,render,notice,current,s}){
  const pending=new Set();s.artworkBusy=pending;
  function cloud(c){
    if(!c.mails.length||pending.has(c.id))return;
    const sampleOnly=s.status.hosted&&!s.status.ai.available&&c.example==='artwork';
    if(!s.status.ai.available&&!sampleOnly){notice('DeepSeek 官方未配置，可继续本机核对。');return;}
    const snapshot=c.mails.map(({id,text,label})=>({id,text,label}));
    const stable=()=>c.mails.length===snapshot.length&&c.mails.every((m,i)=>m.id===snapshot[i].id&&m.text===snapshot[i].text);
    const list=snapshot.map(m=>'<li>'+esc(m.label)+' · '+m.text.length+' 字</li>').join('');
    const detail=sampleOnly?'将本单与已留档的虚构邮件核对，PDF 留在当前浏览器。':'确认脱敏后，将这 '+snapshot.length+' 封邮件发送给 DeepSeek 官方 Flash，核对文件版本和大货许可。PDF 留在当前浏览器。';
    modal(sampleOnly?'查看示例联读留档':'联读这张询盘的图稿签认',form('<p>'+detail+'</p><ul>'+list+'</ul>',sampleOnly?'查看留档':'同意并联读本单'),async()=>{
      if(!stable())throw Error('来信已变，请重新选择本次联读。');
      if(pending.has(c.id))return;pending.add(c.id);dlg.close();render();
      try{
        const data=await api('/api/artwork',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({mails:snapshot.map(m=>m.text),consentRemote:true,consentScope:'this-order'}),signal:AbortSignal.timeout(155000)});
        if(!stable()){notice('来信已变，较早的联读结果已作废。');return;}
        if(data.state==='rules'){notice(data.notice);return;}
        const result=checkedArtworkRead(c.mails,data);
        if(!result.lines.length){notice('此次未找到可定位的图稿和授权。请核对买家原信。');return;}
        c.artworkRead=result;c.updated=Date.now();
        save(data.state==='archived'?'显示真实示例留档，可点开原句。':'已联读 '+snapshot.length+' 封信，'+result.lines.length+' 款结果可回查原文。');
      }catch(e){notice(e.message||'联读未完成，可继续使用本机工作稿。');}
      finally{pending.delete(c.id);render();}
    });
  }
  function files(c,key){
    const row=reviewCase(c).artworks.find(r=>r.key===key);
    if(!row?.permit)return;
    const basis=evidenceKey(row);
    const sample=c.example==='artwork'&&row.active==='Final.pdf'&&row.key==='v:nerine';
    modal('比对工厂 PDF',form(fileForm(row,sample),'核对并记录'),async data=>{
      const mode=sample?String(data.get('mode')):'custom';
      const signed=row.check?.signed||(mode==='custom'?await digestPdf(data.get('signed')):await digestPdf(await samplePdf('approved')));
      const factory=mode==='custom'?data.get('factory'):await samplePdf(mode);
      const second=await digestPdf(factory);
      const latest=reviewCase(c).artworks.find(r=>r.key===key);
      if(!dlg.open||current()!==c||!latest?.permit||evidenceKey(latest)!==basis)throw Error('图稿证据已变，请重新打开本款核验。');
      bindFiles(c,latest,signed,second);c.updated=Date.now();dlg.close();save('本地 PDF 比对已写入这款的交接记录。');render();
    });
    const select=area.querySelector('#proof-mode');
    if(select)select.addEventListener('change',()=>{
      const custom=select.value==='custom';
      area.querySelector('#proof-pickers').hidden=!custom;area.querySelector('#proof-preview').hidden=custom;
      if(Object.hasOwn(sampleFiles,select.value)){
        area.querySelector('#proof-plant-preview').src='/proofs/'+select.value+'/Final.png';
        area.querySelector('#proof-code').textContent='试件货号 '+(select.value==='changed'?'NBX-4079':'NBX-4071');
      }
    });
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
