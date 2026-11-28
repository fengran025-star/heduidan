import {bindFiles,evidenceKey,hasName,instructionOwner,locateArtworkEvidence,sameRead} from './artwork.js';
import {balanceOnly,buyerScope,explicitSupplier,hasPrintWork} from './artwork-language.js';
import {clauseRole} from './extract.js';
import {currentDecisions,reviewProducts} from './field-review.js';

export const reviewFileKey=id=>'v:review/'+id;
const instruction=(decisions,field)=>{const d=decisions.get(field);return d&&d.action!=='reject'?d:null;};
const counts=text=>Array.from(text.matchAll(/(?<![\w./-])\d[\d,]*(?![\w./-])/g),m=>Number(m[0].replaceAll(',','')));
const sameSource=(d,flag)=>d?.action==='accept'&&d.source.mail===flag.index+1&&d.source.quote.trim()===flag.quote.trim();
function signedLot(c,row,decisions,flag,styles){
 const status=instruction(decisions,'bulkStatus'),cap=instruction(decisions,'approvedQty'),total=instruction(decisions,'orderQty');
 if(status?.value!=='partial'||!Number.isSafeInteger(cap?.value)||!Number.isSafeInteger(total?.value)||cap.value<=0||cap.value>=total.value)return false;
 const totalRef=locateArtworkEvidence(c.mails,total.source);
 if(!totalRef||explicitSupplier(c.mails[totalRef.index])||!counts(totalRef.quote).includes(total.value))return false;
 const balance=total.value-cap.value,explicit=instruction(decisions,'balanceQty');
 if(explicit&&explicit.value!==balance)return false;
 const capRef=locateArtworkEvidence(c.mails,cap.source),statusRef=locateArtworkEvidence(c.mails,status.source);
 if(!capRef||!statusRef||explicitSupplier(c.mails[capRef.index])||explicitSupplier(c.mails[statusRef.index]))return false;
 const amount=row.fields.get('approvedQty'),role=amount?.numberRoleQuote||capRef.quote;
 const capNumbers=counts(role);
 if(amount?.value!==cap.value||!capRef.quote.includes(role)||capNumbers.length!==1||capNumbers[0]!==cap.value||!hasPrintWork(capRef.quote)||
    [capRef,statusRef].some(ref=>!['current','scope'].includes(clauseRole(ref.context))||['hold','sample','price'].includes(buyerScope(ref.context))||
       /\b(?:if|unless|whether|pending|not|never|cancel\w*|withdraw\w*|revok\w*)\b|\?/i.test(ref.context)))return false;
 // The flag and the signed remainder must refer to the very same buyer wording.
 const held=['balanceStatus','balanceQty','bulkCondition'].some(f=>{
   const d=decisions.get(f);return sameSource(d,flag)&&(f==='balanceStatus'?d.value==='hold':f==='balanceQty'?d.value===balance:true);
 });
 if(!held||!balanceOnly(flag.quote))return false;
 const amounts=counts(flag.quote);
 if(amounts.length&&amounts.some(n=>n!==balance))return false;
 // Only an explicitly bounded subject/object qualifies. Additional independent instructions stay blocked.
 const clauses=flag.quote.replace(/,(?=\d{3}\b)/g,'').split(/[,;.!?]|\b(?:and|but|while|whereas|however)\b/i).map(s=>s.trim()).filter(Boolean);
 if(!clauses.length||! /^(?:(?:please\s+)?(?:hold|keep|leave|put|place)\s+)?(?:the\s+)?(?:remaining|remainder|balance|rest|other)\b/i.test(clauses[0])||
    /\b(?:entire|whole|all|first|initial|either|both|including|also|except|cancel\w*|withdraw\w*|revok\w*|stop|halt|suspend|if|whether)\b|\?/i.test(flag.quote)||
    clauses.slice(1).some(s=>! /^(?:so\s+)?(?:keep|leave|hold)\s+(?:those|these|them)(?:\s+(?:cartons|boxes|units|pieces))?(?:\s+on hold)?$/i.test(s)))return false;
 const flagsOwner=instructionOwner(c.mails[flag.index],styles,flag,false);
 if(styles.length===1)return true;
 const capOwner=instructionOwner(c.mails[capRef.index],styles,capRef,false);
 if(capOwner?.id!==row.id)return false;
 if(flagsOwner)return flagsOwner.id===row.id;
 const gap=capRef.index===flag.index&&capRef.end<=flag.start?c.mails[flag.index].text.slice(capRef.end,flag.start):null;
 return amounts.length===1&&gap!==null&&!gap.trim()&&!/\n\s*\n/.test(gap)&&
   !styles.some(other=>other.id!==row.id&&([other.sku,...other.aliases].some(n=>hasName(flag.quote,n))||
     ['balanceQty','balanceStatus','bulkCondition'].some(f=>other.fields.get(f)?.evidence[0]?.quote===flag.quote)));
}
function blockingStop(c,row,a,decisions){
 if(!a.production)return false;
 const styles=reviewProducts(c);
 // A later remainder flag may have obscured an earlier order-wide stop in the legacy summary.
 const stops=[a.production,...(a.flags||[]).filter(f=>f.kind==='production'&&f.action!=='resume')];
 return stops.some(f=>{
   if(!['hold','verifyStop'].includes(f.action)||f.origin==='operator'||!c.mails[f.index]||explicitSupplier(c.mails[f.index]))return true;
   if(signedLot(c,row,decisions,f,styles))return false;
   const named=styles.filter(r=>[r.sku,...r.aliases].some(n=>hasName(f.quote,n)));
   if(named.length!==1||named[0].id===row.id||/\b(?:all|entire|whole|both|everything|including|also|and|except|otherwise)\b|[;?]/i.test(f.quote))return true;
   const other=named[0],decision=currentDecisions(c,other).get('bulkStatus');
   // The held style must be the explicitly named subject, not merely mentioned as a condition.
   const text=f.quote.trim().toLowerCase();
   const subject=[other.sku,...other.aliases].some(n=>{
     const name=n.toLowerCase();
     const prefix=[name+' ','for '+name+','].find(s=>text.startsWith(s));
     return prefix&&/^(?:(?:is|remains|stays)\s+(?:on hold|paused|suspended)|(?:please\s+)?(?:hold|pause|stop)\s+(?:the\s+)?(?:printing|production))(?:[.!]|\s*)$/i.test(text.slice(prefix.length).trim());
   });
   return !(subject&&decision?.value==='hold'&&sameSource(decision,f));
 });
}
export function proofPlan(c,row,a,decisions){
 if(!a||!sameRead(c.mails,c.artworkRead))return null;
 const named=instruction(decisions,'artworkFile'),use=instruction(decisions,'artworkUse');
 const historical=use?.value==='existing'&&!row.fields.has('artworkFile')&&!named;
 if(!historical&&!(typeof named?.value==='string'&&/\.pdf$/i.test(named.value)))return null;
 const instructionRecord=historical?use:named;
 const current=locateArtworkEvidence(c.mails,instructionRecord.source);
 if(!current||explicitSupplier(c.mails[current.index]))return null;
 const labels=[row.id,row.sku,...row.aliases].map(s=>s.trim().toLowerCase());
 const artworks=a.artworks||[];
 const owners=artworks.filter(r=>[r.sku,r.key?.slice(2),...(r.identityAliases||[])].some(x=>typeof x==='string'&&labels.includes(x.toLowerCase()))||labels.some(s=>hasName(r.sku,s)));
 const otherStyles=(c.artworkRead.reviewDraft?.rows||[]).filter(r=>!r.contextKind&&r.id!==row.id);
 const holdApplies=[...(a.lineHolds||new Map()).keys()].some(k=>{
  const style=k.slice(2).toLowerCase();
  return labels.includes(style)||!otherStyles.some(r=>[r.id,r.sku,...r.aliases].some(n=>n.toLowerCase()===style));
 });
 if(blockingStop(c,row,a,decisions)||holdApplies||owners.length>1||owners.some(r=>r.permit||r.check||['hold','sample','price'].includes(r.scope)||r.retired||r.active&&(historical||r.active!==named.value)))return null;
 // When an artwork is named against a different style, a review row cannot claim it for itself.
 if(!historical&&artworks.some(r=>r.active===named.value&&!owners.includes(r)))return null;
 const key=reviewFileKey(row.id),record=c.artworkFiles?.find(f=>f.key===key);
 const currentRecord=record?.archiveSource&&sameRead(c.mails,record)?record:null;
 const active=historical?(currentRecord?.signed.name||''):named.value;
 const plan={key,sku:row.sku,active,scope:'bulk',permit:true,historical,releaseLimit:owners[0]?.releaseLimit,current:{mailId:JSON.stringify(c.mails.map(m=>m.id)),quote:row.product},decision:current,check:null};
 if(currentRecord&&currentRecord.basis===evidenceKey(plan)){
  plan.check=currentRecord;
  plan.fileStatus=currentRecord.signed.digest!==currentRecord.factory.digest?'different':currentRecord.signed.name!==currentRecord.factory.name?'renamed':'same';
 }
 return plan;
}
export function recordReviewedFiles(c,plan,signed,factory,source,preview=null){
 if(!plan||typeof source!=='string'||!source.trim()||source.length>180)throw Error('请登记能查回这款买家签回件的邮件日期、档案号或记录位置。');
 if(!signed||!factory)throw Error('请选取买家签回参照件和本次工厂 PDF。');
 if(plan.check&&plan.check.archiveSource!==source.trim())throw Error('本次签回来源已登记，请使用相同的签回记录。');
 const record=bindFiles(c,{...plan,active:plan.active||signed.name},signed,factory,preview);
 Object.assign(record,{archiveSource:source.trim(),mailIds:c.mails.map(m=>m.id),mailTexts:c.mails.map(m=>m.text)});
 return record;
}
