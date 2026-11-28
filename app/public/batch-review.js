import {currentMailSpans} from './artwork.js';
import {explicitSupplier} from './artwork-language.js';
// Evidence for a follow-up only. These cues cannot grant a production or shipping permission.
const batch=/\b(?:first[- ](?:run|lot|batch|shipment|release|tranche)|initial (?:run|lot|batch|shipment|release)|call[- ]off|this (?:batch|lot|run)|release quantity)\b/i;
const amount=/\b(?:quantity|quantities|how many|count|size|number|figure|units|volume|limit|cap)\b/i;
const unresolved=/\b(?:ask|await|waiting|pending|tbc|tbd|not (?:yet )?(?:confirmed|set|agreed|decided|known)|still need|will (?:advise|confirm|specify)|haven['’]t|hasn['’]t|to be (?:advised|confirmed|agreed))\b/i;
export function missingCapQuotes(mails){
 return mails.flatMap((mail,i)=>explicitSupplier(mail)?[]:currentMailSpans(mail,i).filter(s=>batch.test(s.quote)&&amount.test(s.quote)&&(unresolved.test(s.quote)||s.quote.includes('?'))).map(s=>({mail:i+1,quote:s.quote})));
}
export function failureReview(mails){
 const rows=missingCapQuotes(mails.map((text,i)=>({id:String(i+1),text,label:'邮件 '+(i+1)}))).map((source,i)=>({
   sku:'待核批次 '+(i+1),aliases:[],events:[{field:'bulkQuestion',value:'请买家指定这次准印多少只、适用哪款。未取得数量前请勿排印。',evidence:source,ownerEvidence:source}]
 }));
 return {state:'review',lines:[],semanticRows:rows,notice:'两次联读都未生成完整数据。先核对原信；本次没有自动开印或寄样许可。',readingRecovery:{attempts:2,format:'manual'}};
}
export function concernsBatchCount(text){
 return batch.test(text)&&amount.test(text)&&!(/\bsamples?|mock[- ]ups?|proofs?\b/i.test(text))&&(unresolved.test(text)||text.includes('?'));
}
export function missingStructuredCap(row){
 const last=f=>row.candidates.filter(e=>e.field===f).sort((a,b)=>(a.evidence[0]?.mail||0)-(b.evidence[0]?.mail||0)).at(-1);
 const status=last('bulkStatus'),qty=last('approvedQty');
 if(last('bulkQuestion'))return null;
 const witness=row.candidates.flatMap(e=>e.located).filter(s=>!s.supplier&&concernsBatchCount(s.context)).sort((a,b)=>b.mail-a.mail||b.start-a.start)[0];
 if(Number.isSafeInteger(qty?.value)&&qty.value>0&&(!witness||qty.located.some(s=>s.mail>witness.mail||s.mail===witness.mail&&s.start>=witness.start)))return null;
 if(!witness&&!['partial','approved'].includes(status?.value))return null;
 return {field:'bulkQuestion',value:'请确认 '+row.sku+' 本批准印的具体件数；订购总数不能当作本批上限。',evidence:witness?[{mail:witness.mail,quote:witness.quote}]:status.evidence,located:witness?[witness]:status.located,status:'needs_review',binding:status?.binding||'uncertain'};
}
