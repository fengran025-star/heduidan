// Only recover punctuation at object-member boundaries. Never edit a quoted business value.
const sourceKey=/^"[,]"([A-Za-z][A-Za-z0-9_]*)"\s*:/;
const knownKeys=new Set(['lines','semanticRows','sku','aliases','sources','events','mail','quote','field','value','source','owner','chain','numberText','numberRoleQuote','active','scope','currentEvidence','decisionEvidence']);
function repairDelimiters(text){
 let result='',quoted=false,escape=false,last='',edits=0;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(!quoted&&(last==='{'||last===',')&&ch==='"'){
   const bad=sourceKey.exec(text.slice(i,i+100));
   if(bad&&knownKeys.has(bad[1])){i+=1;edits++;continue;}
  }
  if(!quoted&&ch===','&&/^\s*[}\]]/.test(text.slice(i+1))){edits++;continue;}
  result+=ch;
  if(quoted){
   if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"'){quoted=false;last='"';}
  }else if(ch==='"'){quoted=true;last='"';}else if(!/\s/.test(ch))last=ch;
  if(edits>16)return null;
 }
 return edits&&!quoted?result:null;
}
export function decodeOrderJSON(content){
 if(typeof content!=='string'||content.length>200000)return null;
 const text=content.trim().replace(/^\uFEFF/,'');
 const fenced=/^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(text);
 const original=fenced?fenced[1].trim():text;
 for(let i=0;i<2;i++){
  const input=i?repairDelimiters(original):original;
  if(!input)return null;
  try{
   const data=JSON.parse(input);
   if(!data||Array.isArray(data)||typeof data!=='object')return null;
   if(!['lines','semanticRows','sampleInstructions'].some(k=>Array.isArray(data[k])))return null;
   for(const k of ['lines','semanticRows','sampleInstructions'])if(k in data&&!Array.isArray(data[k]))return null;
   if(data.semanticRows?.some(r=>!r||typeof r.sku!=='string'||!r.sku.trim()||!Array.isArray(r.events)||
     r.events.some(e=>!e||typeof e.field!=='string'||!Object.hasOwn(e,'value'))))return null;
   return {data,format:i?'punctuation':fenced?'fenced':'json'};
  }catch{/* A single conservative repair pass may recover an otherwise complete response. */}
 }
 return null;
}
