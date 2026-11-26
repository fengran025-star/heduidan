import {maxFileBytes} from './artwork.js';
import {previewText} from './pdf-summary.js';

const libraryPath='/vendor/pdfjs/';
const maxEdge=900;
const firstPages=6;
function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
async function renderPage(pdf,pageNumber,scale){
  if(pageNumber>pdf.numPages)return null;
  const page=await pdf.getPage(pageNumber);
  try{
    const view=page.getViewport({scale}),image=canvas(Math.max(1,Math.ceil(view.width)),Math.max(1,Math.ceil(view.height)));
    const ctx=image.getContext('2d',{willReadFrequently:true});
    await page.render({canvasContext:ctx,viewport:view,background:'#ffffff'}).promise;
    const words=(await page.getTextContent()).items.map(i=>i.str||'').join(' ').replace(/\s+/g,' ').trim();
    return {image,words};
  }finally{page.cleanup();}
}
function changedWords(a,b){
  const lhs=a.split(/\s+/),rhs=b.split(/\s+/);
  let lo=0,tail=0;
  while(lo<lhs.length&&lo<rhs.length&&lhs[lo]===rhs[lo])lo++;
  while(tail<lhs.length-lo&&tail<rhs.length-lo&&lhs[lhs.length-1-tail]===rhs[rhs.length-1-tail])tail++;
  return [lhs.slice(lo,lhs.length-tail).join(' ').slice(0,120),rhs.slice(lo,rhs.length-tail).join(' ').slice(0,120)];
}
function difference(left,right){
  if(!left||!right)return {box:null,changed:true,before:'',after:''};
  const a=left.image,b=right.image,w=Math.max(a.width,b.width),h=Math.max(a.height,b.height);
  const pixels=image=>{const c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,w,h).data;c.width=c.height=1;return data;};
  const x=pixels(a),y=pixels(b);
  let l=w,t=h,r=-1,bottom=-1;
  for(let i=0;i<x.length;i+=4){
    if(x[i]===y[i]&&x[i+1]===y[i+1]&&x[i+2]===y[i+2])continue;
    const px=(i/4)%w,py=Math.floor(i/(4*w));l=Math.min(l,px);t=Math.min(t,py);r=Math.max(r,px);bottom=Math.max(bottom,py);
  }
  const [before,after]=changedWords(left.words,right.words);
  return {box:r<0?null:[l,t,r,bottom],changed:r>=0||a.width!==b.width||a.height!==b.height||Boolean(before||after),before,after};
}
function imagePanel(result,box,caption){
  const figure=document.createElement('figure'),label=document.createElement('figcaption');label.textContent=caption;figure.append(label);
  if(result){
    const c=result.image;if(box){const [l,t,r,b]=box,ctx=c.getContext('2d');ctx.save();ctx.strokeStyle='#ad3434';ctx.lineWidth=4;ctx.strokeRect(Math.max(1,l-6),Math.max(1,t-6),Math.min(c.width-l+1,r-l+12),Math.min(c.height-t+1,b-t+12));ctx.restore();}
    c.setAttribute('aria-label',caption);figure.append(c);
  }else{const p=document.createElement('p');p.textContent='本文件无此页';figure.append(p);}
  return figure;
}
export async function inspectPdfs(signed,factory,area,{pageNumber=0,isCurrent=()=>true}={}){
  if(![signed,factory].every(f=>f?.size>0&&f.size<=maxFileBytes))throw Error('请先选择两份不超过 32 MiB 的 PDF。');
  const client=await import('/vendor/pdfjs/pdf.min.mjs');
  client.GlobalWorkerOptions.workerSrc=libraryPath+'pdf.worker.min.mjs';
  const tasks=[],docs=[];
  try{
    for(const file of [signed,factory]){
      const task=client.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:libraryPath+'cmaps/',cMapPacked:true,
        standardFontDataUrl:libraryPath+'standard_fonts/',wasmUrl:libraryPath+'wasm/',iccUrl:libraryPath+'iccs/',isEvalSupported:false,useWorkerFetch:true,verbosity:0});
      tasks.push(task);docs.push(await task.promise);
    }
    const [left,right]=docs,total=Math.max(left.numPages,right.numPages);
    if(pageNumber>total||pageNumber<0||!Number.isInteger(pageNumber))throw Error('页码超出两份文件的范围。');
    const pages=pageNumber?[pageNumber]:Array.from({length:Math.min(total,firstPages)},(_,i)=>i+1);
    let pick=null;const examined=[];
    for(const n of pages){
      if(!isCurrent())throw Error('文件已更换，请重新预览。');
      const size=[];
      for(const doc of docs){if(n<=doc.numPages){const page=await doc.getPage(n),v=page.getViewport({scale:1});size.push(v.width,v.height);}}
      const scale=Math.min(3,maxEdge/Math.max(...size,1));
      const pair=[];for(const doc of docs)pair.push(await renderPage(doc,n,scale));
      const diff=difference(...pair);examined.push(n);
      if(!pick||(!pick.diff.changed&&diff.changed))pick={n,pair,diff};
      if(diff.changed)break;
    }
    const p={state:pick.diff.changed?'visible':examined.length===total?'same':'partial',page:pick.n,leftPages:left.numPages,rightPages:right.numPages,
      examined,before:pick.diff.before,after:pick.diff.after};
    if(!isCurrent())throw Error('文件已更换，请重新预览。');
    area.replaceChildren();
    const note=document.createElement('strong');note.textContent=previewText(p);area.append(note);
    const pair=document.createElement('div');pair.className='proof-pair';
    pair.append(imagePanel(pick.pair[0],pick.diff.box,'买家签回件 · 第 '+pick.n+' 页'),imagePanel(pick.pair[1],pick.diff.box,'工厂待用件 · 第 '+pick.n+' 页'));area.append(pair);
    return p;
  }finally{for(const task of tasks)await task.destroy().catch(()=>{});}
}
export function previewForm(){
  return '<div class="proof-inspect"><div class="inline"><button type="button" class="small" data-inspect>预览并标出差异</button><label>指定页 <input name="proofPage" type="number" min="1" inputmode="numeric" placeholder="自动"></label></div><p class="smallmeta">自动从第一页查看，遇到差异即停，最多查看六页。也可指定其他页。文件在本机处理。</p><div class="proof-result" role="status" aria-live="polite"></div></div>';
}
