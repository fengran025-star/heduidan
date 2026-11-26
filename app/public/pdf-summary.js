const states=new Set(['visible','same','partial','unreadable']);
export function validPreview(p){
  return Boolean(p&&states.has(p.state)&&Number.isSafeInteger(p.leftPages)&&p.leftPages>=0&&Number.isSafeInteger(p.rightPages)&&p.rightPages>=0
    &&Array.isArray(p.examined)&&p.examined.length<=6&&p.examined.every(n=>Number.isSafeInteger(n)&&n>0&&n<=Math.max(p.leftPages,p.rightPages))
    &&Number.isSafeInteger(p.page)&&p.page>=0&&p.page<=Math.max(p.leftPages,p.rightPages)
    &&[p.before,p.after].every(v=>typeof v==='string'&&v.length<=120));
}
export function previewText(p,lang='zh'){
  if(!validPreview(p))return '';
  const en=lang==='en',pages=Math.max(p.leftPages,p.rightPages),seen=p.examined.join(', ');
  if(p.state==='unreadable')return en?'The page preview could not be completed; please check the originals.':'页面预览未能完成，请核对两份原件。';
  const summary=en?(p.leftPages!==p.rightPages?'Page counts differ ('+p.leftPages+' / '+p.rightPages+'). ' : '')+
    (p.state==='visible'?'The rendered pages or their text differ on page '+p.page+'.':'No visible or text difference was found on the checked pages ('+seen+' of '+pages+').'):
    (p.leftPages!==p.rightPages?'总页数不同（'+p.leftPages+' / '+p.rightPages+'）。':'')+(p.state==='visible'?'第 '+p.page+' 页的预览或文本有差异。':'本次核对第 '+seen+' 页（共 '+pages+' 页），预览及文本未见差异。');
  return summary+((p.before||p.after)?(en?' Text in the signed / factory copy: ':' 签回件／车间件文字节选：')+(p.before||'—')+' → '+(p.after||'—'):'');
}
