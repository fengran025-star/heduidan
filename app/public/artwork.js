import {buildReviewDraft} from './field-review.js';
import {checkedSemantics} from './order-semantics.js';
import {validPreview,previewText} from './pdf-summary.js';
import {sampleAmount,sampleChange,sampleSummary} from './sample-work.js';

import {keyForVariant,sourceParts} from './extract.js';
import {acceptedRun,balanceOnly,buyerScope,capacityOffer,declaredAliases,declaredIdentities,declinesPhysical,digitalProofRequest,explicitSupplier,fileAssignments,filenameNames,fileQuoted,hasPrintWork,isContinuation,isRestricted,nameKey,pdfMentions,printClauses,recurringNames,releaseLimit,renamedArtwork} from './artwork-language.js';

const sample=/\b(?:samples?|proofs?|fit check|mock[- ]?up)\b/i;
const price=/\b(?:price|pricing|quotation|estimate|costing)\b/i;
const designates=/\b(?:current|latest|supersed\w*|replac\w*|instead of|switch to|new (?:production )?(?:artwork|file)|production (?:file|artwork|master)|final artwork|active (?:artwork|file)|use .{1,80} (?:as|instead)|artwork pack|the pack has|files? attached|attached (?:files?|artwork)|use (?:the )?attached)\b/i;
const evidenceLimit=1000;
const category=new Set(['bulk','sample','price','hold','verify']);
const blank=(sku,key)=>({key,sku,active:'',current:null,decision:null,scope:'verify',permit:false,source:'rules'});
const spanCache=new WeakMap();

export function artworkFiles(text){
  return pdfMentions(text).map(f=>f.name);
}
function withoutFiles(text){
  const files=pdfMentions(text);if(!files.length)return text;
  let prose='',end=0;
  for(const f of files){prose+=text.slice(end,f.start)+' ';end=f.end;}
  return prose+text.slice(end);
}
export function hasName(text,name){
  const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9\u0080-\uffff]+/gu,' ').trim();
  return (' '+norm(text)+' ').includes(' '+norm(name)+' ');
}
export function currentMailSpans(mail,index){
  const cached=spanCache.get(mail);
  if(cached?.index===index&&cached.text===mail.text&&cached.id===mail.id&&cached.label===mail.label)return cached.result;
  const parts=sourceParts(mail.text),result=[];
  for(const seg of mail.text.matchAll(/[^\r\n]+/g)){
    if(!parts.some(p=>seg.index<=p.start&&p.start<seg.index+seg[0].length))continue;
    for(const m of seg[0].matchAll(/.+?(?:[.!?;。；！？]["”']?(?=\s|$)|$)/g)){
      const quote=m[0].trim(),start=seg.index+m.index+m[0].indexOf(quote),end=start+quote.length;
      if(!quote||!parts.some(p=>start<=p.start&&p.start<end))continue;
      result.push({index,mailId:mail.id,label:mail.label,start,end,quote});
    }
  }
  spanCache.set(mail,{index,text:mail.text,id:mail.id,label:mail.label,result});
  return result;
}
function mentionsName(text,row){
  const prose=withoutFiles(text);
  return [row.sku,...(row.aliases||[])].some(name=>hasName(prose,name));
}
function namedRows(text,known,withFiles=true){
  const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const prose=' '+normalize(withoutFiles(text))+' ';
  const hits=[];
  for(const row of known){
    for(const name of [row.sku,...(row.aliases||[])]){
      const phrase=' '+normalize(name)+' ';
      for(let i=prose.indexOf(phrase);i!==-1;i=prose.indexOf(phrase,i+1))hits.push({start:i+1,end:i+phrase.length-1,row});
    }
  }
  hits.sort((a,b)=>a.start-b.start||b.end-a.end);
  const namedSet=new Set();
  let lastStart=-1,lastEnd=-1;
  for(const hit of hits){
    if(hit.end<=lastEnd&&(hit.start!==lastStart||hit.end!==lastEnd))continue;
    namedSet.add(hit.row);lastStart=hit.start;lastEnd=hit.end;
  }
  const named=[...namedSet];
  if(named.length&&!/\band\b/i.test(prose))return named;
  const shorthand=new Set();
  for(const match of prose.matchAll(/\b([a-z]{3,})\s+(?:(?:retail|production|print)\s+)?(?:boxes|box|cartons?|sleeves?|packaging|press|run|job|order|stock)\b|\b(?:for|on) the ([a-z]{3,})\b/g)){
    const stem=s=>s.replace(/oes$/,'o').replace(/(?:es|s)$/,'');
    const noun=match[1]||match[2],token=stem(noun);
    if(/^(?:the|our|other|this|that|full|whole|entire|all|both|current|sample|bulk|new|production|print|retail|folding|printed|first|final|these|shop)$/.test(noun))continue;
    const eligible=known.filter(r=>[r.sku,...(r.aliases||[])].some(n=>normalize(n).split(' ').some(word=>stem(word)===token)));
    if(eligible.length===1)shorthand.add(eligible[0]);
  }
  if(shorthand.size||named.length)return [...new Set([...named,...shorthand])];
  if(!withFiles)return [];
  const files=artworkFiles(text);
  return known.filter(row=>row.active&&files.includes(row.active));
}
export function instructionOwner(mail,known,flag,includeFile=true){
  const named=q=>namedRows(q,known,includeFile);
  // Consider the complete buyer sentence before a clause that has lost its subject.
  const parts=currentMailSpans(mail,flag.index),pos=parts.findIndex(p=>p.start<=flag.start&&p.end>=flag.end);
  let candidates=named(flag.quote);
  if(candidates.length)return candidates.length===1?candidates[0]:null;
  if(pos<0)return null;
  candidates=named(parts[pos].quote);
  if(candidates.length)return candidates.length===1?candidates[0]:null;
  if(!pos){
    const next=parts[1];
    if(!includeFile&&next&&!/\n\s*\n/.test(mail.text.slice(parts[0].end,next.start))&&/\b(?:that|this|it)(?:['’]s| is) (?:the )?(?:artwork|file|master|PDF)\b/i.test(next.quote)){
      const target=namedRows(next.quote,known,false);if(target.length===1)return target[0];
    }
    return null;
  }
  const atLine=mail.text.lastIndexOf('\n',flag.start-1)+1;
  const heading=mail.text.slice(atLine,flag.start).match(/^\s*([^:;\n]{2,65}):/);
  if(heading){
    candidates=named(heading[1]);
    if(candidates.length===1)return candidates[0];
  }
  if(sharedInstruction(flag.quote)&&!/\b(?:for|from|using|on|of)\s+(?:the |this |that )?(?:[\w-]+ (?:file|cartons?|boxes)|this (?:file|line))\b/i.test(flag.quote))return null;
  const continuation=parts[pos-1].quote.endsWith(';')||/\b(?:from it|(?:this|that|its) (?:file|one|line|job|style|artwork|(?:production |print )?run|batch|lot|plates|(?:carton )?line)|its [\d,]+ (?:cartons?|boxes|units?)|on it|from (?:the|that) (?:file|proof)|on that basis)\b/i.test(flag.quote);
  if(continuation&&!/\n\s*\n/.test(mail.text.slice(parts[pos-1].end,parts[pos].start))){
    candidates=named(parts[pos-1].quote);
    if(candidates.length===1)return candidates[0];
  }
  let begin=pos,end=pos;
  while(begin>0&&!/\n[ \t\r]*\n/.test(mail.text.slice(parts[begin-1].end,parts[begin].start)))begin--;
  while(end+1<parts.length&&!/\n[ \t\r]*\n/.test(mail.text.slice(parts[end].end,parts[end+1].start)))end++;
  if(pos>begin){
    const prior=namedRows(parts[pos-1].quote,known,includeFile);
    const newFile=flag.quote.match(/\bfrom the (?:new|updated|replacement) ([\w-]+) file\b/i);
    if(prior.length===1&&newFile&&prior[0].active&&nameKey(prior[0].active).startsWith(nameKey(newFile[1])))return prior[0];
    if(prior.length===1&&digitalProofRequest(flag.quote)){
      const revision=prior[0].active?.match(/(?:^|[ ._-])((?:r|rev|v)\d+[a-z]?)\.pdf$/i)?.[1];
      if(revision&&new RegExp('\\b'+revision+'\\b','i').test(flag.quote))return prior[0];
    }
    if(prior.length===1&&/\b(?:it|that|this|its|please|go ahead|use|the .{1,24}(?:cartons?|boxes)|the .{1,15} file)\b/i.test(flag.quote))return prior[0];
  }
  const paragraph=mail.text.slice(parts[begin].start,parts[end].end);
  candidates=namedRows(paragraph,known,false);
  if(candidates.length===1)return candidates[0];
  return null;
}
export function locateArtworkEvidence(mails,proof){
  if(!proof||!Number.isInteger(proof.mail)||proof.mail<1||proof.mail>mails.length||typeof proof.quote!=='string'||proof.quote.trim().length<5||proof.quote.length>evidenceLimit)return null;
  const index=proof.mail-1,mail=mails[index];
  let quote=proof.quote.trim(),start=mail.text.indexOf(quote);
  if(start<0){
    const pattern=quote.split(/\s+/).map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('\\s+');
    const found=[...mail.text.matchAll(new RegExp(pattern,'g'))];
    if(found.length!==1)return null;
    start=found[0].index;quote=found[0][0];
  }
  const end=start+quote.length;
  if(mail.text.indexOf(quote,start+1)>=0)return null;
  const spans=currentMailSpans(mail,index).filter(p=>p.start<end&&start<p.end);
  if(!spans.length||spans[0].start>start||spans.at(-1).end<end)return null;
  if(spans.some((p,i)=>i>0&&mail.text.slice(spans[i-1].end,p.start).trim()))return null;
  const first=spans[0],last=spans.at(-1),context=mail.text.slice(first.start,last.end);
  return {index,mailId:mail.id,label:mail.label,start,end,quote,context};
}
function addNamed(map,sku,text){
  if(typeof sku!=='string'||sku.length>36||!hasName(text,sku))return;
  const key=keyForVariant(sku);if(!key||map.has(key))return;
  if(/^(?:current|latest|the|not|no|production|final|artwork|file|signed|rev|print|proof|bulk|approved|cartons?|units?|notes?|updates?|recap|confirmation|reminder|subject|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(sku))return;
  if(/^(?:I|We|You|They|Its|Their|Please|Just|One more|Regarding|On|For|To|Quick)\b/i.test(sku)||/\b(?:may|must|should|looks?|seems?|needs?|stays?|proceeds?|runs?|blocked|continues?|remains?|was|will|goes|can|confirmed|authorized)\b/.test(sku))return;
  map.set(key,blank(sku,key));
}
function owners(lines,file,quote){
  const candidates=[...lines.values()];
  const pairs=fileAssignments(quote,artworkFiles(quote)).filter(a=>a.file===file);
  if(pairs.length===2&&pairs.every(a=>a.folder&&lines.has(keyForVariant(a.sku))))return pairs.map(a=>lines.get(keyForVariant(a.sku)));
  const paired=pairs[0];
  // "two folded Rose samples using Rose.pdf" designates work for Rose; "samples" is the item counted.
  if(paired&&sampleChange(quote)?.kind==='physical'){
    const base=paired.sku.replace(/\s+(?:samples?|mock[- ]?ups?|dumm(?:y|ies))$/i,'');
    const known=base!==paired.sku&&lines.get(keyForVariant(base));
    if(known?.active===file&&!lines.get(keyForVariant(paired.sku))?.active)return [known];
  }
  if(paired&&lines.has(keyForVariant(paired.sku)))return [lines.get(keyForVariant(paired.sku))];
  if(paired){const aliases=candidates.filter(r=>r.aliases?.some(n=>nameKey(n)===nameKey(paired.sku)));if(aliases.length===1)return aliases;}
  const explicit=namedRows(quote,candidates,false);
  const existing=candidates.filter(r=>r.active===file&&file);
  const stem=file&&nameKey(file.slice(0,-4));
  const embedded=candidates.filter(r=>stem&&[r.sku,...(r.aliases||[])].some(n=>nameKey(n).length>=2&&stem.startsWith(nameKey(n))));
  if(explicit.length===1&&(artworkFiles(quote).length===1||namedFiles(quote).length===1))return explicit;
  if(embedded.length===1&&(!explicit.length||explicit.includes(embedded[0])))return embedded;
  if(existing.length===1&&(!explicit.length||explicit.includes(existing[0])))return existing;
  if(!explicit.length&&nominated(quote)){
    const family=s=>s?.match(/^(.+?)[ ._-](?:rev|r|v)?\d+[a-z]?\.pdf$/i)?.[1].toLowerCase();
    const stem=family(file),matches=stem&&candidates.filter(r=>family(r.active||r.retiredFile)===stem);
    if(matches?.length===1)return matches;
  }
  return [];
}
function namedFiles(quote){
  const files=artworkFiles(quote);
  if(files.length<2)return files;
  const rename=renamedArtwork(quote,files);if(rename)return [rename.to];
  const swap=quote.match(/\b(?:use|take|load)\s+([A-Za-z0-9][\w.-]*\.pdf)\s+(?:instead of|in place of|to replace)\b/i)||
    quote.match(/\breplace\s+[A-Za-z0-9][\w.-]*\.pdf\s+with\s+([A-Za-z0-9][\w.-]*\.pdf)/i);
  if(swap)return [swap[1]];
  const current=files.filter(file=>!retiredFile(quote,file));
  return current.length?current:files;
}
function retiredFile(quote,file){
  const pos=quote.indexOf(file),after=quote.slice(pos+file.length),before=quote.slice(0,pos);
  return /^\s+(?:is|was|has been|remains?)\s+(?:(?:now|already|the)\s+)*(?:superseded|retired|obsolete|withdrawn|no longer (?:the |an? )?(?:approved|current|valid))\b/i.test(after)||
    /\b(?:(?:superseded|obsolete|retired) (?:file|revision|version)[:\s]+|(?:instead of|in place of|replaces|supersedes|ignore|discard|delete|retire|withdraw)\s+(?:the old )?)$/i.test(before)||
    /\breplace\s*$/i.test(before)&&/^\s+with\b/i.test(after);
}
function splitFileInstructions(ref){
  // Different files sharing one verb stay together. Separate only independently worded scopes.
  for(const join of ref.quote.matchAll(/,\s*(?:(?:and|but|while|whereas)\s+)?|\s+(?:but|whereas|while)\s+/gi)){
    const left=ref.quote.slice(0,join.index),right=ref.quote.slice(join.index+join[0].length);
    const independent=buyerScope(left)&&buyerScope(right)&&/\b(?:but|while|whereas)\b/i.test(join[0]);
    if(!independent&&(!artworkFiles(left).length||!artworkFiles(right).length||!/\b(?:stays?|remains?|is|are|holds?|withdrawn|sample[- ]only|approved|cleared|use|proceeds?)\b/i.test(right)))continue;
    const next=ref.start+join.index+join[0].length;
    return [{...ref,quote:left,start:ref.start,end:ref.start+left.length},...splitFileInstructions({...ref,quote:right,start:next,end:next+right.length})];
  }
  return [ref];
}
function nominated(q){
  if(/\b(?:for pricing only|for costing only|hypothetical|possibly|not the current|was the current|no longer (?:the )?current)\b/i.test(q)||q.includes('?'))return false;
  if(/\bI(?:['’]ve| have) (?:now )?(?:attached|uploaded)\b[^?!]{0,100}\.pdf\b/i.test(q)||designates.test(q)||/\b(?:in place of|rename[ds]?|restore|(?:corrected|revised|updated) (?:artwork|master|file)|files? (?:are|is now)|current (?:artwork|file) is|signed file is now|new .{0,30}master is)\b/i.test(q))return true;
  if(/\.pdf (?:is now (?:in|at)|is (?:in|at) (?:the|our|that|this) (?:link|folder|directory) now)\b/i.test(q))return true;
  return /\buse\s+[\w.-]+\.pdf\b/i.test(q)&&!sample.test(q)&&!price.test(q);
}
function scopeOf(q){
  return buyerScope(q);
}
function setCurrent(row,file,ref,mail){
  const bridge=row.pending&&mail.text.slice(row.pending.end,ref.start);
  const referencedList=bridge&&/\b(?:files? (?:below|listed|as follows)|following (?:files?|artworks?)|see (?:the )?(?:files?|list) below)\b/i.test(bridge);
  const pending=!row.active&&row.pending&&row.pending.index===ref.index&&(!/\n\s*\n/.test(bridge)||referencedList);
  const rename=renamedArtwork(ref.quote,artworkFiles(ref.quote));
  const nextSentences=mail.text.slice(ref.end,ref.end+220).split(/\n/)[0];
  const sameContents=rename?.from===row.active&&rename.to===file&&
    /\b(?:exact(?:ly)? (?:the )?same (?:PDF|file|artwork)|(?:file|artwork|contents?|bytes?) (?:is |are |remain )?(?:identical|unchanged)|(?:no|without) (?:change to|changes to) (?:the )?(?:content|artwork)|name (?:change )?only)\b/i.test(ref.quote+' '+nextSentences);
  const replacesSame=row.current&&row.active===file&&/\b(?:replac\w*|revis\w*|updated|overwrit\w*|new copy|supersed\w*)\b/i.test(ref.quote);
  if(row.active!==file&&!sameContents||replacesSame){row.permit=false;row.scope='verify';row.decision=null;delete row.confirmedRelease;}
  row.active=file;row.current=ref;
  if(pending&&!replacesSame){row.permit=true;row.scope='bulk';row.decision=row.pending;}
  delete row.pending;
}
function applyScope(row,scope,file,ref){
  if(!scope)return;
  if(declinesPhysical(ref.quote)&&(row.permit||digitalProofOnly(row)))return;
  if(scope==='hold'&&row.active&&!artworkFiles(ref.quote).includes(row.active)&&/\b(?:hold|ignore|discard|set aside|withdraw)\s+(?:any |all |the )?(?:other|previous|superseded|obsolete)\s+(?:[\w-]+ ){0,2}(?:documents?|versions?|files?|revisions?|copies)\b/i.test(ref.quote))return;
  if(row.scope==='sample'&&scope==='hold'&&hasPrintWork(ref.quote)&&!/\b(?:samples?|proofs?|all work|entire order|all production)\b/i.test(ref.quote))return;
  if(file&&row.active&&row.active!==file){
    if(scope==='bulk'&&!row.permit){row.decision=ref;row.scope='verify';}
    return;
  }
  if(scope==='price'&&row.permit&&!/\b(?:only|withdraw|instead)\b/i.test(ref.quote))return;
  delete row.confirmedRelease;
  if(scope==='bulk'&&!row.active&&!file)row.pending=ref;
  else delete row.pending;
  row.scope=scope;row.decision=ref;row.permit=scope==='bulk'&&Boolean(row.active)&&file===row.active;
  if(scope==='bulk'&&!row.permit)row.scope='verify';
}
function sharedInstruction(q){
  return /\b(?:both|all|either|neither)\s+(?:(?:of )?(?:the|our|these) )?(?:[\w-]+ ){0,2}(?:lines?|designs?|cartons?|boxes|files?|versions?|artworks?|styles?|sizes?|SKUs?|runs?|lots?|jobs?|items?)\b|\b(?:whole|entire) order\b|\bboth of (?:them|these)\b/i.test(q);
}
// Full source text remains available in the mail. A shared approval is unsafe to quote as a
// current instruction if a sibling has since stopped, changed file or received a narrower release.
export function currentPrintQuote(ref,rows){
  if(!ref?.quote)return '';
  const q=ref.quote,files=artworkFiles(q),targets=sharedInstruction(q)?rows:namedRows(q,rows);
  if(files.length>1&&files.some(f=>!rows.some(r=>r.canHandOff&&r.active===f)))return '';
  if(targets.some(r=>!r.canHandOff||r.releaseLimit&&r.decision?.quote!==q))return '';
  if(targets.length>1&&targets.some(r=>r.decision&&(r.decision.index>ref.index||r.decision.index===ref.index&&r.decision.start>=ref.end)))return '';
  return q;
}
function scopedPassage(mails,ref,sku,active,known){
  if(!ref)return null;
  const mail=mails[ref.index];
  if(explicitSupplier(mail))return null;
  const parts=currentMailSpans(mail,ref.index).filter(p=>p.start<ref.end&&ref.start<p.end);
  const row=known.find(r=>r.key===keyForVariant(sku))||{sku,active};
  for(const part of parts){
    for(const q of printClauses(part.quote)){
      if(buyerScope(q)!=='bulk')continue;
      const files=artworkFiles(q);
      if(files.length&&!fileQuoted(q,active))continue;
      const targets=namedRows(q,known),candidate=locateArtworkEvidence(mails,{mail:ref.index+1,quote:q});
      if(!candidate)continue;
      if(targets.length?targets.includes(row):sharedInstruction(q)||instructionOwner(mail,known,candidate)===row)return candidate;
    }
  }
  return null;
}
// A printer may name files. An explicit buyer confirmation of the complete pair in
// the very next message can ratify that list. Production still needs its own buyer instruction.
function ratifiedFileList(mails,index,file){
  const reply=mails[index+1];
  if(!reply||explicitSupplier(reply))return false;
  const listed=currentMailSpans(mails[index],index).flatMap(s=>artworkFiles(s.quote));
  if(new Set(listed).size!==2||!listed.includes(file))return false;
  const clauses=currentMailSpans(reply,index+1).map(s=>s.quote);
  if(clauses.some(q=>/\b(?:except|only one|instead|not (?:both|the pair)|cancel|wrong|replace|withdraw|correction|proposed)\b/i.test(q)))return false;
  const confirmed=clauses.some(q=>/^(?:yes[, ]+)?(?:that['’]s the (?:correct )?pair|those (?:are the (?:two|correct) (?:files|drawings)|two (?:files|drawings) are correct)|I confirm both (?:files|drawings))[.!]?$/i.test(q.trim()));
  return confirmed&&clauses.some(q=>sharedInstruction(q)&&buyerScope(q)==='bulk');
}
function recoverFileEvidence(mails,row,known){
  for(let i=mails.length-1;i>=0;i--){
    const mail=mails[i];if(explicitSupplier(mail)&&!ratifiedFileList(mails,i,row.active))continue;
    const spans=currentMailSpans(mail,i);
    for(let n=spans.length-1;n>=0;n--){
      const s=spans[n];
      if(!fileQuoted(s.quote,row.active)||retiredFile(s.quote,row.active))continue;
      const related=owners(new Map(known.map(r=>[r.key,{...r,active:''}])),row.active,s.quote);
      const owner=instructionOwner(mail,known,s,false);
      if(related.length===1?related[0].key!==row.key:owner!==row)continue;
      let proof=locateArtworkEvidence(mails,{mail:i+1,quote:s.quote});
      if(!proof&&n>0)proof=locateArtworkEvidence(mails,{mail:i+1,quote:mail.text.slice(spans[n-1].start,s.end)});
      if(proof)return proof;
    }
  }
  return null;
}
function recoverRestriction(mails,row,known,scope){
  for(let i=mails.length-1;i>=0;i--){
    const mail=mails[i];if(explicitSupplier(mail))continue;
    for(const ref of [...currentMailSpans(mail,i)].reverse()){
      if(buyerScope(ref.quote)!==scope)continue;
      const owner=instructionOwner(mail,known,ref);
      if(owner!==row&&!(sharedInstruction(ref.quote)&&!namedRows(ref.quote,known,false).length))continue;
      const located=locateArtworkEvidence(mails,{mail:i+1,quote:ref.quote});if(located)return located;
    }
  }
  return null;
}
function buyerAliases(mails,known){
  const owners=new Map();
  const discard=new Set('a an the for that this our its it in with of one handed box boxes carton cartons kit kits product retail line design style item set packaging file artwork is takes called labelled named goes uses code sku has pdf'.split(' '));
  const terms=s=>s.toLowerCase().replace(/[-–]/g,' ').match(/[a-z]+/g)||[];
  const names=(phrase)=>{
    const words=terms(phrase).filter(w=>!discard.has(w));
    const tokens=terms(phrase),number=tokens.find((w,i)=>i<tokens.length-1&&/^(?:one|two|three|four|five|six|seven|eight|nine|ten)$/.test(w));
    const core=number?[number,...words.filter(w=>w!==number)]:words;
    return core.length&&core.length<=4?[...new Set(core)].join(' '):'';
  };
  for(const row of known){
    const code=row.sku.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
    for(const mail of mails){
      if(explicitSupplier(mail))continue;
      for(const span of currentMailSpans(mail,mails.indexOf(mail))){
        const q=span.quote;
        if(!hasName(q,row.sku)||/[?]|\b(?:former|previous|not|never|instead|except|obsolete|used to)\b/i.test(q))continue;
        const tests=[
          new RegExp('(?:^|[,;:]\\s*)(?:the |our )?([a-z][a-z -]{2,52}?)\\s+(?:is|means|is called|is coded)\\s+'+code+'(?=\\W|$)','i'),
          new RegExp(code+'\\s*[,:(]\\s*(?:the |our )?([a-z][a-z -]{2,36})(?=[.;,)]|$)','i'),
          new RegExp(code+'\\s+(?:means|is called|is named|refers to)\\s+(?:the )?([a-z][a-z -]{2,36})(?=[.;,]|$)','i')
        ];
        const match=tests.map(re=>q.match(re)).find(Boolean),alias=match&&names(match[1]);
        if(!alias||/^(?:single|pair|model|stock|first|second|last|full|order|print|run|red|blue|one|two|three)$/.test(alias))continue;
        if(known.some(r=>r!==row&&hasName(q,r.sku)))continue;
        const list=owners.get(alias)||new Set();list.add(row.key);owners.set(alias,list);
      }
    }
  }
  return owners;
}
function crossPassage(mails,decision,row,known,bridge){
  if(!decision||explicitSupplier(mails[decision.index]))return null;
  const parts=currentMailSpans(mails[decision.index],decision.index).filter(p=>p.start<decision.end&&decision.start<p.end).flatMap(p=>printClauses(p.quote));
  const aliases=buyerAliases(mails.slice(0,decision.index+1),known);
  for(const part of parts){
    if(buyerScope(part)!=='bulk'||isRestricted(part)||/\b(?:unless|if|except|subject to|provided that)\b/i.test(part))continue;
    const files=artworkFiles(part);
    if(files.length&&!fileQuoted(part,row.active))continue;
    const named=namedRows(part,known,false);
    if(named.length&&!named.includes(row))continue;
    const wording=part.toLowerCase().replace(/[^a-z0-9]+/g,' ');
    const hits=[...aliases].filter(([alias,owners])=>owners.size===1&&hasName(wording,alias));
    const forRow=hits.some(([,owners])=>owners.has(row.key));
    if(!forRow&&!bridge)continue;
    if(bridge&&!hasName(part,bridge.alias))continue;
    if(hits.some(([,owners])=>!owners.has(row.key))&&!/\band\b/i.test(part))continue;
    const ref=locateArtworkEvidence(mails,{mail:decision.index+1,quote:part});
    if(ref)return ref;
  }
  return null;
}
// A buyer can confirm a quoted partial quantity and explicitly reserve the rest in the next sentence.
function splitBatchPermission(mails,ref,row,known){
  if(!ref||explicitSupplier(mails[ref.index]))return null;
  const parts=currentMailSpans(mails[ref.index],ref.index);
  for(let i=0;i+1<parts.length;i++){
    const first=parts[i],next=parts[i+1];
    if(first.start<ref.start||first.start>=ref.end||!balanceOnly(next.quote)||/\n\s*\n/.test(mails[ref.index].text.slice(first.end,next.start)))continue;
    const booking=first.quote.match(/^(?:please )?book (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) for (\d[\d,]*) ([\w '-]+?) (?:cartons|boxes|units) from (.+\.pdf)[.!]?$/i);
    if(booking&&booking[4]===row.active){
      const target=namedRows(booking[3],known,false),balance=namedRows(next.quote,known,false);
      const prior=mails[ref.index-1];
      if(!prior||target.length!==1||target[0]!==row||balance.some(other=>other!==row))continue;
      const pressDay=new RegExp('\\b'+booking[1]+"(?:['’]s)? (?:press|print|production) run\\b",'i');
      if(currentMailSpans(prior,ref.index-1).some(p=>capacityOffer(p.quote)&&pressDay.test(p.quote)&&mentionsName(p.quote,row))){
        return locateArtworkEvidence(mails,{mail:ref.index+1,quote:mails[ref.index].text.slice(first.start,next.end)});
      }
      continue;
    }
    const accepted=acceptedRun(first.quote);
    if(accepted){
      const target=namedRows(accepted.sku,known,false),balance=namedRows(next.quote,known,false);
      if(target.length!==1||target[0]!==row||balance.length!==1||balance[0]!==row)continue;
      const qty=accepted.quantity.replaceAll(',',''),sku=accepted.sku.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
      const stated=new RegExp('\\b'+qty+'\\s+'+sku+'\\b','i');
      const prior=mails[ref.index-1];
      if(prior&&currentMailSpans(prior,ref.index-1).some(p=>capacityOffer(p.quote)&&stated.test(p.quote.replaceAll(',','')))){
        return locateArtworkEvidence(mails,{mail:ref.index+1,quote:mails[ref.index].text.slice(first.start,next.end)});
      }
      continue;
    }
    const initial=first.quote.match(/^(?:yes[, ]+)?(?:please|kindly)\s+(?:do|make|run|print|release)\s+(?:the |those )?([\d][\d,]*)\b/i);
    if(!initial||/[?]|\b(?:if|estimate|price|quote|sample|proof)\b/i.test(first.quote))continue;
    const rest=next.quote.match(/\b(?:other|remaining|balance of)\s+([\d][\d,]*)\b/i);
    const targets=namedRows(next.quote,known,false);
    if(!rest||targets.length!==1||targets[0]!==row||!/\b(?:off press|on hold|until|do not print|do not run)\b/i.test(next.quote))continue;
    // The prior mail must explicitly pair the first quantity with this same line.
    const amount=initial[1].replace(/,/g,'');
    const described=mails.slice(0,ref.index).some((m,j)=>currentMailSpans(m,j).some(span=>{
      const owners=namedRows(span.quote,known,false);
      return owners.length===1&&owners[0]===row&&new RegExp('\\b'+amount+'\\b').test(span.quote.replace(/,/g,''))&&/\b(?:cartons?|sleeves?|boxes|copies|packs?|units?)\b/i.test(span.quote);
    }));
    if(described)return locateArtworkEvidence(mails,{mail:ref.index+1,quote:mails[ref.index].text.slice(first.start,next.end)});
  }
  return null;
}
// A nickname is a link between two buyer passages. Never infer permission merely from matching words.
function verifiedBridge(mails,raw,row,known,decision){
  const proof=locateArtworkEvidence(mails,raw.aliasEvidence);
  if(!proof||!decision||proof.index>decision.index||explicitSupplier(mails[proof.index])||explicitSupplier(mails[decision.index]))return null;
  const alias=raw.aliasEvidence.alias||raw.alias;
  if(typeof alias!=='string'||alias.length<3||alias.length>55||!hasName(proof.quote,alias)||!hasName(decision.quote,alias))return null;
  if(/\b(?:not|never|formerly|previous|except|instead|if|unless|other)\b|\?/i.test(proof.context))return null;
  const clauses=proof.quote.split(/[;.!?\n]+/).filter(q=>hasName(q,row.sku)&&hasName(q,alias));
  if(clauses.length!==1||!/(?:\bis\b|\bmeans\b|\bcalled\b|\brefers to\b|\bknown as\b|\bnicknamed\b|\bgoes with\b|[(),:=])/i.test(clauses[0]))return null;
  const owners=namedRows(clauses[0],known,false);
  if(owners.length!==1||owners[0]!==row)return null;
  if(/^(?:the|a|that|it|one|current|other|both|all|full|first|second|release|order|single|carton|box|kit|line|run|sample|print|green light)$/i.test(alias.trim()))return null;
  if(!/[a-z]{3}/i.test(alias)||known.some(r=>r!==row&&(hasName(r.sku,alias)||(r.aliases||[]).some(n=>hasName(n,alias)))))return null;
  return {alias,mail:proof.index+1,quote:proof.quote};
}
function modelRow(mails,raw,known){
  if(!raw||typeof raw.sku!=='string'||!raw.sku.trim()||raw.sku.length>36||!category.has(raw.scope))return null;
  const sku=raw.sku.trim(),key=keyForVariant(sku),active=String(raw.active||'').trim();
  let current=locateArtworkEvidence(mails,raw.currentEvidence),decision=locateArtworkEvidence(mails,raw.decisionEvidence);
  if(!key||!active||active.length>105)return null;
  const row=known.find(r=>r.key===key);
  if(!row)return null;
  if(!current||explicitSupplier(mails[current.index])&&!ratifiedFileList(mails,current.index,active)||!fileQuoted(current.context,active)||retiredFile(current.context,active)){
    current=decision&&!explicitSupplier(mails[decision.index])&&fileQuoted(decision.context,active)&&nominated(decision.context)&&!retiredFile(decision.context,active)?decision:recoverFileEvidence(mails,row,known);
    if(!current)return null;
  }
  const originalContext=current.context;
  const fileSpans=currentMailSpans(mails[current.index],current.index).filter(s=>s.start<current.end&&current.start<s.end&&fileQuoted(s.quote,active)&&!retiredFile(s.quote,active));
  if(fileSpans.length===1&&fileSpans[0].quote!==current.quote&&mentionsName(fileSpans[0].quote,row)){
    const located=locateArtworkEvidence(mails,{mail:current.index+1,quote:fileSpans[0].quote});
    if(located)current=located;
  }
  const paired=fileAssignments(current.context,artworkFiles(current.context)).filter(a=>a.file===active);
  if(paired.length&&paired.every(a=>!mentionsName(a.sku,row))&&paired.some(a=>known.some(other=>other!==row&&mentionsName(a.sku,other))))return null;
  const provenance=mentionsName(originalContext,row)||mentionsName(current.context,row)||nameKey(active.slice(0,-4)).startsWith(nameKey(sku))||
    instructionOwner(mails[current.index],known,current,false)===row||
    mails.some((m,i)=>currentMailSpans(m,i).some(s=>mentionsName(s.quote,row)&&fileQuoted(s.quote,active)));
  if(!provenance)return null;
  let scope=raw.scope;
  const bridge=verifiedBridge(mails,raw,row,known,decision);
  let suggested=false;
  if(scope==='bulk'||raw.suggestedBulk===true&&scope==='verify'){
    const specific=scopedPassage(mails,decision,sku,active,known)||crossPassage(mails,decision,row,known,bridge)||splitBatchPermission(mails,decision,row,known);
    if(specific&&scope==='bulk')decision=specific;
    else {
      scope='verify';
      const targets=decision?namedRows(decision.context,known,false):[];
      suggested=Boolean(decision&&!explicitSupplier(mails[decision.index])&&buyerScope(decision.quote)==='bulk'&&(!targets.length||targets.includes(row)));
      if(decision){
        const own=printClauses(decision.quote).find(q=>mentionsName(q,row)&&isContinuation(q)&&!isRestricted(q));
        if(own)decision=locateArtworkEvidence(mails,{mail:decision.index+1,quote:own})||decision;
      }
    }
  }
  if(decision&&explicitSupplier(mails[decision.index]))decision=null;
  if(scope==='hold'&&decision){
    const mail=mails[decision.index],parts=currentMailSpans(mail,decision.index).filter(p=>p.start<decision.end&&p.end>decision.start);
    if(parts.length===2&&digitalProofRequest(parts[0].quote)&&buyerScope(parts[0].quote)==='sample'&&declinesPhysical(parts[1].quote)&&instructionOwner(mail,known,parts[0])===row){
      scope='sample';decision=locateArtworkEvidence(mails,{mail:decision.index+1,quote:parts[0].quote});
    }
  }
  if(scope==='sample'&&decision){
    const mail=mails[decision.index],parts=currentMailSpans(mail,decision.index).filter(p=>p.start<decision.end&&p.end>decision.start);
    const actual=parts.some(p=>buyerScope(p.quote)==='sample'&&(
      instructionOwner(mail,known,p)===row||sharedInstruction(p.quote)&&!namedRows(p.quote,known,false).length||
      namedRows(p.quote,known,false).includes(row)&&fileQuoted(p.quote,active)));
    if(!actual)decision=null;
  }
  if(decision&&scope!=='bulk'){
    const targets=namedRows(decision.context,known);
    if(targets.length&&!targets.includes(row)){scope='verify';decision=null;}
  }
  if(!decision&&['hold','sample','price'].includes(scope)){
    decision=recoverRestriction(mails,row,known,scope);
    if(!decision)scope='verify';
  }
  return {key,sku,active,current,decision,scope,permit:scope==='bulk',source:'model',aliases:row.aliases,...(suggested?{suggestedBulk:true}:{}),...(bridge?{aliasEvidence:bridge}:{})};
}
function canonize(raw,assignments,ids){
  return raw.map(r=>{
    if(typeof r?.sku!=='string')return r;
    const identifiers=ids.filter(id=>[id.primary,...id.aliases].some(n=>nameKey(n)===nameKey(r.sku))||[id.primary,...id.aliases].some(n=>n.includes('-')&&hasName(r.sku,n)));
    if(identifiers.length===1)return {...r,sku:identifiers[0].primary};
    const label=r.sku.trim().match(/^((?=[A-Z\d_-]*\d)[A-Z][A-Z\d_-]{1,24})\s*(?:\/|\()/)?.[1]||r.sku.replace(/\s+\([A-Za-z\d_-]{2,18}\)$/,'').replace(/\s+(?:gift |retail |folding )?(?:cartons|boxes)$/,'');
    const candidate=label.replace(/^(?:SKU|Style|Design|Line)\s+(?=[A-Z])/,'').replace(/\s+(?:cartons?|box(?:es)?|packaging|artwork|line|style)$/i,'');
    const match=assignments.find(a=>a.file===r.active&&nameKey(a.sku)===nameKey(candidate));
    return match?{...r,sku:match.sku}:label!==r.sku?{...r,sku:label}:r;
  });
}
function candidateNames(mails,raw,ids){
  const prose=mails.flatMap(currentMailSpans).map(p=>withoutFiles(p.quote)).join('\n'),lines=new Map();
  for(const r of raw)if(typeof r?.sku==='string'){
    addNamed(lines,r.sku.trim(),prose);
  }
  for(const row of lines.values()){
    row.aliases=[...new Set([...declaredAliases(row.sku,prose),...(ids.find(id=>id.primary===row.sku)?.aliases||[])])];
    const candidate=raw.find(r=>typeof r?.sku==='string'&&r.sku.trim()===row.sku);
    row.active=typeof candidate?.active==='string'?candidate.active:'';
  }
  return [...lines.values()];
}
function pendingArtwork(mails,value,known){
  if(!value||typeof value.sku!=='string'||typeof value.active!=='string'||value.active.length>105||!value.active.toLowerCase().endsWith('.pdf'))return null;
  const row=known.find(r=>r.key===keyForVariant(value.sku));
  if(!row||!mails.some((m,i)=>!explicitSupplier(m)&&currentMailSpans(m,i).some(p=>mentionsName(p.quote,row))))return null;
  let file=locateArtworkEvidence(mails,value.currentEvidence);
  if(!file||!fileQuoted(file.quote,value.active)){
    file=null;
    for(let i=mails.length-1;i>=0&&!file;i--){
      const found=currentMailSpans(mails[i],i).find(p=>fileQuoted(p.quote,value.active)&&!retiredFile(p.quote,value.active));
      if(found)file=locateArtworkEvidence(mails,{mail:i+1,quote:found.quote});
    }
  }
  if(!file)return null;
  const decision=locateArtworkEvidence(mails,value.decisionEvidence);
  const related=currentMailSpans(mails[file.index],file.index).find(p=>Math.abs(p.start-file.start)<350&&/\b(?:folders?|directories|subdirectories)\b/i.test(p.quote)&&!explicitSupplier(mails[file.index]));
  return {sku:row.sku,active:value.active,...(related?{folderEvidence:{mail:file.index+1,quote:related.quote}}:{}),currentEvidence:{mail:file.index+1,quote:file.quote},
    decisionEvidence:decision&&!explicitSupplier(mails[decision.index])?{mail:decision.index+1,quote:decision.quote}:null};
}
function checkedSampleInstructions(mails,items){
  if(!Array.isArray(items))return [];
  const candidates=[];
  for(const item of items.slice(0,24)){
    const sku=typeof item?.sku==='string'?item.sku.trim():'';
    if(sku.length<2||sku.length>64||/[\r\n<>]/.test(sku))continue;
    const action=locateArtworkEvidence(mails,item.evidence),owner=locateArtworkEvidence(mails,item.ownerEvidence||item.evidence);
    if(!action||!owner||action.index!==owner.index||!hasName(owner.quote,sku))continue;
    const sentence=s=>s.trim().replace(/[.!?;。！？；]+$/,'');
    if(sentence(action.quote)!==sentence(action.context))continue;
    const mail=mails[action.index],change=sampleChange(action.quote);
    if(explicitSupplier(mail)||!change||change.kind==='reference'||change.kind==='inventory')continue;
    const direct=hasName(action.quote,sku);
    if(!direct&&owner.start>action.start)continue;
    const passage=mail.text.slice(Math.min(action.start,owner.start),Math.max(action.end,owner.end));
    if(/\n[ \t\r]*\n/.test(passage))continue;
    const named=action.quote.match(/^(?:for|regarding)\s+([^,:;!?]{1,60})[:,]/i);
    if(named&&!hasName(named[1],sku))continue;
    candidates.push({sku,owner,action,passage});
  }
  const accepted=[];
  for(const c of candidates){
    const other=candidates.some(o=>o.sku!==c.sku&&hasName(c.passage,o.sku)&&!hasName(c.sku,o.sku));
    if(other||accepted.some(a=>a.sku===c.sku&&a.evidence.mail===c.action.index+1&&a.evidence.quote===c.action.quote))continue;
    accepted.push({sku:c.sku,ownerEvidence:{mail:c.owner.index+1,quote:c.owner.quote},evidence:{mail:c.action.index+1,quote:c.action.quote}});
  }
  return accepted;
}

export function checkedArtworkRead(mails,raw){
  const rows=[],keys=new Set();
  const spans=mails.flatMap(currentMailSpans),ids=declaredIdentities(spans.filter(p=>!explicitSupplier(mails[p.index])),Array.isArray(raw?.lines)?raw.lines:[]);
  const assignments=spans.flatMap(s=>fileAssignments(s.quote,artworkFiles(s.quote)));
  const candidates=canonize((Array.isArray(raw?.lines)?raw.lines:[]).slice(0,24),assignments,ids),known=candidateNames(mails,candidates,ids);
  const folderDirections=mails.some(m=>!explicitSupplier(m)&&/\b(?:folder|directory)\b/i.test(m.text));
  for(const value of candidates){
    const sameFile=candidates.filter(other=>other!==value&&other?.active===value?.active&&other?.sku!==value?.sku);
    if(sameFile.length&&folderDirections&&value?.active&&!/[\\/]/.test(value.active)&&![value,...sameFile].every(r=>assignments.some(a=>a.folder&&a.file===r.active&&nameKey(a.sku)===nameKey(r.sku))))continue;
    const row=modelRow(mails,value,known);if(!row||keys.has(row.key))continue;keys.add(row.key);
    const ref=v=>v?{mail:v.index+1,quote:v.quote}:null;
    rows.push({sku:row.sku,active:row.active,scope:row.scope,currentEvidence:ref(row.current),decisionEvidence:ref(row.decision),...(row.suggestedBulk?{suggestedBulk:true}:{}),...(row.aliasEvidence?{aliasEvidence:row.aliasEvidence}:{})});
  }
  const unresolved=[...candidates.filter(r=>!keys.has(keyForVariant(r?.sku||''))),...(Array.isArray(raw?.pending)?raw.pending.slice(0,24):[])];
  const pendingNames=candidateNames(mails,[...candidates,...unresolved],ids),pending=[];
  for(const r of unresolved){
    const item=pendingArtwork(mails,r,pendingNames);
    if(item&&!keys.has(keyForVariant(item.sku))&&!pending.some(p=>p.sku===item.sku)&&pending.length<24)pending.push(item);
  }
  const local=pending.length?artworkRows({mails},pending.map(p=>({key:keyForVariant(p.sku)}))):[];
  const outstanding=pending.filter(p=>!local.some(row=>row.key===keyForVariant(p.sku)&&row.active===p.active&&row.current&&row.decision&&row.scope!=='verify'&&(!p.folderEvidence||row.folder)));
  const semanticRows=checkedSemantics(mails,raw?.semanticRows);
  const reviewDraft=buildReviewDraft(mails,raw,semanticRows);
  const sampleInstructions=checkedSampleInstructions(mails,raw?.sampleInstructions);
  return {mailIds:mails.map(m=>m.id),...(reviewDraft?{mailTexts:mails.map(m=>m.text)}:{}),lines:rows,...(reviewDraft?{reviewDraft}:{}),...(semanticRows.length?{semanticRows}:{}),...(sampleInstructions.length?{sampleInstructions}:{}),...(outstanding.length?{pending:outstanding}:{}),...(typeof raw?.recordedAt==='string'&&/^\d{4}-\d\d-\d\dT/.test(raw.recordedAt)?{recordedAt:raw.recordedAt.slice(0,24)}:{})};
}
export function evidenceKey(row){
  return JSON.stringify([row.key,row.active,row.current?.mailId,row.current?.quote,row.decision?.mailId,row.decision?.quote,row.scope]);
}
export const sameRead=(mails,record)=>Boolean(record&&Array.isArray(record.mailIds)&&record.mailIds.length===mails.length&&mails.every((m,i)=>m.id===record.mailIds[i]&&(!record.mailTexts||m.text===record.mailTexts[i])));
export const proofLabels={bulk:'买家已准大货',sample:'仅准制样',hold:'大货暂缓',price:'仅确认报价',verify:'大货许可待核'};
export function artworkRows(c,variants){
  if(!c.mails.some(m=>/\.pdf\b/i.test(m.text)))return [];
  const spans=c.mails.flatMap(currentMailSpans),text=spans.map(p=>p.quote).join('\n'),prose=withoutFiles(text),lines=new Map();
  const assignments=spans.flatMap(s=>fileAssignments(s.quote,artworkFiles(s.quote)));
  const ids=declaredIdentities(spans.filter(p=>!explicitSupplier(c.mails[p.index])),sameRead(c.mails,c.artworkRead)?c.artworkRead.lines:[]);
  const raw=canonize(sameRead(c.mails,c.artworkRead)&&Array.isArray(c.artworkRead.lines)?c.artworkRead.lines:[],assignments,ids);
  const proposed=candidateNames(c.mails,raw,ids);
  const verified=raw.map(value=>modelRow(c.mails,value,proposed)).filter(Boolean);
  for(const r of verified)addNamed(lines,r.sku,prose);
  for(const a of assignments)addNamed(lines,a.sku,prose);
  for(const name of recurringNames(prose))addNamed(lines,name,prose);
  for(const name of filenameNames(artworkFiles(text),prose))addNamed(lines,name,prose);
  for(const row of [...lines.values()]){
    const bare=row.sku.replace(/\s+(?:samples?|mock[- ]?ups?|dummies)$/,'');
    if(bare!==row.sku&&lines.has(keyForVariant(bare))&&!variants.some(v=>v.key===row.key)&&
       assignments.filter(a=>keyForVariant(a.sku)===row.key).every(a=>nameKey(a.file).startsWith(nameKey(bare))))lines.delete(row.key);
  }
  for(const span of spans){
    const heading=span.quote.match(/^\s*([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,4})(?:\s*\([^():]{1,28}\))?\s*:\s*\S/);
    if(heading)addNamed(lines,heading[1],prose);
    if(/^[A-Z][\w'-]+(?: [A-Z][\w'-]+){1,3}$/.test(span.quote)){
      const next=c.mails[span.index].text.slice(span.end,span.end+135);
      if(/^\r?\n[ \t]*(?:artwork|file|PDF|production file)\s*[:=]/i.test(next))addNamed(lines,span.quote,prose);
    }
  }
  for(const v of variants){
    const name=v.key.slice(2),actual=text.match(new RegExp('(?:^|[^a-z0-9])('+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')(?=[^a-z0-9]|$)','i'))?.[1]||name;
    addNamed(lines,actual,prose);
  }
  for(const span of spans){
    if(!/\.pdf\b/i.test(span.quote))continue;
    for(const m of span.quote.matchAll(/(?:current (?:production )?(?:file|artwork) for|(?:file|artwork) (?:for|of))\s+([A-Z][\w-]*(?: [A-Z][\w-]*){0,3})\s+(?:is|will be|:)/gi))addNamed(lines,m[1],prose);
  }
  for(const r of lines.values())r.aliases=declaredAliases(r.sku,prose);
  for(const id of ids){
    addNamed(lines,id.primary,prose);
    const canonical=lines.get(keyForVariant(id.primary));
    if(!canonical)continue;
    canonical.aliases=[...new Set([...(canonical.aliases||[]),...id.aliases])];
    for(const alias of id.aliases)if(keyForVariant(alias)!==canonical.key)lines.delete(keyForVariant(alias));
    const combined=new Set(id.aliases.flatMap(n=>[nameKey(id.primary+n),nameKey(n+id.primary)]));
    for(const [key,r] of lines)if(key!==canonical.key&&combined.has(nameKey(r.sku)))lines.delete(key);
  }
  for(const short of [...lines.values()]){
    const longer=[...lines.values()].filter(r=>r!==short&&r.sku.length>short.sku.length&&
      (hasName(r.sku,short.sku)||nameKey(r.sku)===nameKey(short.sku)||r.aliases.some(n=>hasName(n,short.sku))));
    if(!longer.length)continue;
    const standalone=longer.reduce((s,r)=>s.replaceAll(new RegExp(r.sku.replace(/[.*+?^$()|[\]\\]/g,'\\$&'),'gi'),' '),prose);
    const full=longer.filter(r=>assignments.some(a=>keyForVariant(a.sku)===r.key)||verified.some(v=>v.key===r.key));
    const independent=assignments.some(a=>keyForVariant(a.sku)===short.key)||verified.some(r=>r.key===short.key);
    if(!hasName(standalone,short.sku)||longer.some(r=>r.aliases.some(a=>nameKey(a)===nameKey(short.sku)))||full.length===1&&!independent){
      if(full.length===1&&!independent&&hasName(standalone,short.sku))full[0].aliases.push(short.sku);
      lines.delete(short.key);
    }
  }
  let previous,orderedPair=[];
  for(const ref of spans.flatMap(splitFileInstructions)){
    if(explicitSupplier(c.mails[ref.index])){previous=null;continue;}
    const q=ref.quote,files=namedFiles(q),scope=scopeOf(q);
    const continued=previous?.index===ref.index&&previous.quote.endsWith(';')&&nominated(previous.quote)&&files.length===1&&/\bfor\b/i.test(q)&&!scope;
    const known=[...lines.values()],owner=()=>instructionOwner(c.mails[ref.index],known,ref);
    const namedInOrder=namedRows(q,known,false).sort((a,b)=>q.toLowerCase().indexOf(a.sku.toLowerCase())-q.toLowerCase().indexOf(b.sku.toLowerCase()));
    const continuation=q.match(/^(?:the )?([A-Z][\w'-]*(?: [A-Z][\w'-]*){0,3})(?: cartons?| boxes| line)? (?:can |may )?(?:go ahead|proceed|continue) as (?:agreed|approved|planned|booked)[.!]?$/i);
    if(continuation){
      const name=nameKey(continuation[1]);
      const targets=namedInOrder.length?namedInOrder:known.filter(r=>[r.sku,...r.aliases].some(n=>nameKey(n.split(' ')[0])===name));
      if(targets.length===1&&targets[0].permit&&!releaseLimit(c.mails,targets[0])){
        const row=targets[0];row.confirmedRelease=row.confirmedRelease||row.decision;row.decision=ref;
      }
    }
    let fileOrder=[];
    if(/\brespectively\b/i.test(q)&&files.length===2&&!namedInOrder.length&&previous?.index===ref.index&&
       !/\n\s*\n/.test(c.mails[ref.index].text.slice(previous.end,ref.start))){
      const previousNames=namedRows(previous.quote,known,false);
      if(previousNames.length===files.length&&previousNames.every(r=>hasName(previous.quote,r.sku))){
        fileOrder=previousNames.sort((a,b)=>previous.quote.toLowerCase().indexOf(a.sku.toLowerCase())-previous.quote.toLowerCase().indexOf(b.sku.toLowerCase()));
      }
    }
    if(acceptedRun(q)&&namedInOrder.length===1&&namedInOrder[0].active){
      const row=namedInOrder[0],release=splitBatchPermission(c.mails,ref,row,known);
      if(release)applyScope(row,'bulk',row.active,release);
    }
    if(namedInOrder.length===2)orderedPair=namedInOrder;
    const ordinal=q.match(/\b(?:strike|cross out|remove|withdraw|hold|exclude|pause|drop)\s+(?:the )?(first|second|former|latter) (?:of (?:the|those) )?(?:name|line|design|style|artwork|one)\b/i);
    if(ordinal&&orderedPair.length===2){
      const target=orderedPair[/first|former/i.test(ordinal[1])?0:1];
      applyScope(target,'hold',target.active,ref);previous=ref;continue;
    }
    for(const [fileIndex,file] of files.entries()){
      let linked=fileOrder.length?[fileOrder[fileIndex]]:owners(lines,file,q);
      if(!linked.length&&files.length===1){const single=owner();if(single)linked=[single];}
      for(const row of linked){
        if(retiredFile(q,file)){
          if(row.active===file){row.active='';row.current=null;row.retired=true;row.retiredFile=file;row.permit=false;row.scope='hold';row.decision=ref;}
          continue;
        }
        const pricedFile=q.includes('?')&&/\b(?:cost|quot[ea]|price)\b/i.test(q)&&fileAssignments(q,artworkFiles(q)).some(a=>a.file===file&&keyForVariant(a.sku)===row.key);
        const sampleFile=files.length===1&&linked.length===1&&sampleChange(q)?.kind==='physical'&&
          (mentionsName(q,row)||owner()===row||nameKey(file.replace(/(?:[ ._-](?:r|v|rev|ver|revision)?\d+[a-z]?)?\.pdf$/i,''))===nameKey(row.sku));
        const firstUse=!row.active&&!/\b(?:candidates?|options?|alternatives?|old|retired|previous|obsolete|superseded|earlier|used to|last order)\b/i.test(q)&&(!q.includes('?')||pricedFile||sampleFile)&&
          (sampleFile||scope==='bulk'||mentionsName(q,row)||owner()===row||/\b(?:artwork|art|file|signed file)\b/i.test(q));
        if(nominated(q)||continued||firstUse)setCurrent(row,file,ref,c.mails[ref.index]);
        if(/^(?:please )?book\b/i.test(q)&&files.length===1&&row.active===file){
          const batch=splitBatchPermission(c.mails,ref,row,known);
          if(batch)applyScope(row,'bulk',file,batch);
        }
        if(scope!=='bulk'||files.length===1||mentionsName(q,row))applyScope(row,scope,file,ref);
      }
    }
    if(!files.length&&scope){
      let named=[...namedInOrder];
      if(!named.length){
        const single=owner();
        if(single)named=[single];
        else if(sharedInstruction(q)&&(/\b(?:both|either|neither)\b/i.test(q)||!/\b(?:the |our )?[\w-]+\s+(?:cartons?|boxes) (?:to|for|on|from)\b/i.test(q)))named=known;
      }
      for(const row of named){
        const limit=row.permit&&scope==='hold'&&row.decision?.index===ref.index&&balanceOnly(ref.quote)&&releaseLimit(c.mails,row);
        if(limit&&ref.end<=row.decision.start+limit.quote.length)continue;
        applyScope(row,scope,row.active,ref);
      }
    }
    previous=ref;
  }
  if(verified.length){
    for(const next of verified){
      const local=lines.get(next.key);
      // A later verifiable replacement or restrictive instruction supersedes a candidate citing old mail.
      const newer=(a,b)=>a&&b&&(a.index>b.index||a.index===b.index&&a.start>b.end);
      if(local?.active&&local.active!==next.active&&(newer(local.current,next.current)||!nominated(next.current.context)))continue;
      if(local?.permit&&local.active===next.active&&!next.permit&&newer(local.decision,next.decision))continue;
      // A reservation on the balance does not rescind an explicit first-lot release.
      if(local?.permit&&local.active===next.active&&!next.permit&&next.decision?.index===local.decision?.index&&
        (buyerScope(next.decision.quote)==='bulk'||balanceOnly(next.decision.quote))&&releaseLimit(c.mails,local))continue;
      if(local?.permit&&local.active===next.active&&next.scope==='verify'&&
        (!next.decision||!isRestricted(next.decision.quote)||isContinuation(next.decision.quote)))continue;
      if(local?.active===next.active&&['sample','price','hold'].includes(local.scope)&&next.scope==='verify'&&!newer(next.decision,local.decision))continue;
      if(local?.active===next.active&&allWorkHeld(local)&&next.scope==='sample'&&!newer(next.decision,local.decision))continue;
      if(local?.active===next.active&&local.scope==='sample'&&next.scope==='sample'&&buyerScope(local.decision?.quote||'')==='sample'&&buyerScope(next.decision?.quote||'')!=='sample')continue;
      if(local?.current&&local.scope==='verify'&&next.permit&&newer(local.current,next.decision))continue;
      if(local?.decision&&['hold','sample','price'].includes(local.scope)&&next.permit&&newer(local.decision,next.decision))continue;
      lines.set(next.key,next);
    }
  }
  // Keep a locally unsupported but attributable candidate visible for human review, even when an
  // incomplete rules-only row would otherwise shadow it. It cannot authorize a factory handoff.
  for(const item of verified){
    const old=lines.get(item.key);
    if(!old||(!old.current&&!old.active&&item.current)){
      lines.set(item.key,{...item,scope:'verify',permit:false,source:'model',suggestedBulk:item.permit||item.suggestedBulk});
    }
  }
  const rows=[...lines.values()].filter(r=>r.current||r.retired||r.decision&&variants.some(v=>v.key===r.key));
  for(const row of rows){
    row.identityAliases=ids.find(id=>keyForVariant(id.primary)===row.key)?.aliases||[];
    const folders=row.current&&fileAssignments(row.current.quote,artworkFiles(row.current.quote)).filter(a=>a.folder&&a.file===row.active&&keyForVariant(a.sku)===row.key);
    if(folders?.length===1)row.folder=folders[0].folder;
    const keys=new Set([row.key,...(row.aliases||[]).map(keyForVariant)]);
    const saved=(c.artworkConfirmations||[]).findLast(v=>keys.has(v.key)&&v.active===row.active&&sameRead(c.mails,v));
    if(saved&&row.current){
      const ref=locateArtworkEvidence(c.mails,saved.proof);
      if(ref&&validConfirmation(c.mails,saved)&&saved.currentId===row.current.mailId){
        row.source='operator';row.scope=saved.scope;row.permit=saved.scope==='bulk';row.decision=ref;row.note=saved.note;
      }
    }
    const check=(c.artworkFiles||[]).findLast(x=>keys.has(x.key)&&x.basis===evidenceKey({...row,key:x.key}));
    row.check=check||null;
    row.fileStatus=check?(check.signed.digest!==check.factory.digest?'different':check.signed.name!==check.factory.name?'renamed':'same'):'unchecked';
    row.canHandOff=row.permit&&!['different','renamed'].includes(row.fileStatus);
    row.releaseLimit=releaseLimit(c.mails,row);
    if(row.scope==='sample'&&row.decision){
      const ref=row.decision,mail=c.mails[ref.index];
      const next=currentMailSpans(mail,ref.index).find(p=>p.start>=ref.end);
      if(next&&!/\n\s*\n/.test(mail.text.slice(ref.end,next.start))&&
         /^(?:please |could you )?(?:courier|send|ship|mail) (?:just |only )?(?:those|these|them|both)\b/i.test(next.quote)&&
         !namedRows(next.quote,rows,false).some(r=>r!==row)){
        row.decision=locateArtworkEvidence(c.mails,{mail:ref.index+1,quote:mail.text.slice(ref.start,next.end)})||ref;
      }
    }
  }
  return rows;
}
export function digitalProofOnly(row){
  if(row.scope==='sample'&&row.sampleMedium==='digital')return true;
  const q=row.decision?.quote||'';
  const positive=q.replace(/\b(?:no|without|do not (?:make|send)) (?:a |any )?(?:printed|physical|folded|press) (?:samples?|proofs?)/gi,'');
  return row.scope==='sample'&&digitalProofRequest(q)&&!/\b(?:printed|physical|folded|hard[- ]copy) (?:[\w'-]+ ){0,3}(?:samples?|proofs?)\b|\bpress proofs?\b|\b(?:and|also|plus) (?:a |one |two |the )?(?:hard cop(?:y|ies)|mock-?ups?|dumm(?:y|ies))\b/i.test(positive);
}
export const artworkPath=row=>row.folder?row.folder+'/'+row.active:row.active;
export function allWorkHeld(row){
  return row.scope==='hold'&&/\b(?:including (?:all |the |any )?(?:samples?|proofs?)|(?:hold|pause|stop|suspend) all work|no (?:samples?|proofs?) (?:either|yet))\b/i.test(row.decision?.quote||'');
}
function physicalSample(row){
  if(row.scope!=='sample')return null;
  const q=row.decision?.quote||'';
  const forms=/\b(?:folded|made[- ]up|physical|unprinted|white|printed|fit)\b/i;
  if(!forms.test(q)||/\b(?:no|without) (?:printed|physical|folded) samples?\b/i.test(q))return null;
  const quantity=sampleAmount(q);
  return quantity>0?{quantity,folded:/\b(?:folded|made[- ]up)\b/i.test(q),board:/\b(?:actual|production) (?:board|stock)\b/i.test(q),courier:/\bcourier\b/i.test(q)&&!/\b(?:do not|don't|no need to) courier\b/i.test(q)}:null;
}
export function fullOrderQuantity(row){
  if(!row.permit||row.releaseLimit||!row.current||!row.decision)return null;
  if(row.approvedQuantity)return row.approvedQuantity;
  if(!/\b(?:full|whole|entire) (?:PO|order|quantit(?:y|ies))\b/i.test(row.decision.quote))return null;
  const text=row.current.quote;
  if(artworkFiles(text).length!==1||!fileQuoted(text,row.active)||/\b(?:forecast|estimate|provisional|previous|samples?|proofs?)\b/i.test(text))return null;
  const amounts=[...text.matchAll(/\b(\d[\d,]*)\s+(?:pieces?|cartons?|sleeves?|collars?|boxes|units?)\b/gi)];
  return amounts.length===1?amounts[0][1]:null;
}
export function artworkStatus(row){
  if(row.fileStatus==='different'&&row.permit)return '文件已变，待复核';
  if(row.fileStatus==='renamed'&&row.permit)return '文件改名，待核对';
  if(row.cancelledLine)return '该款已取消';
  if(allWorkHeld(row))return '全款暂停，含大货、实物样及电子校样';
  if(row.scope==='sample'&&row.sampleWork)return sampleSummary(row.sampleWork)+'，大货暂缓';
  if(digitalProofOnly(row))return '仅发电子校样'+(row.sampleEmail?'（通过电邮）':'')+'，禁做实物样及大货';
  const sample=physicalSample(row);
  if(sample)return '仅准制样 '+sample.quantity+' 件'+(sample.folded?'折叠实物样':'实物样')+(sample.board?'，用实际纸板':'')+(sample.courier?'，按要求快递':'')+'，大货暂缓';
  if(row.scope==='bulk'&&row.releaseLimit)return row.releaseLimit.quantity?'本批仅准 '+row.releaseLimit.quantity+' 只':'仅准原信指定批次';
  return proofLabels[row.scope]||proofLabels.verify;
}
export function artworkText(row){
  const evidence=(p,mixed)=>p?p.label+' · '+(mixed?'该原句涉及多款，部分指令已变更。本款当前许可见上方。':p.quote):'待取得买家原句';
  const fileCheck=row.check?'签回件 '+row.check.signed.name+' · SHA-256 '+row.check.signed.digest+'\n车间件 '+row.check.factory.name+' · SHA-256 '+row.check.factory.digest:'车间实文件尚未比对';
  const blocked=['different','renamed'].includes(row.fileStatus)?'\n车间动作 · 本次待用件暂缓用于大货，确认适用的签认后再排印。':'';
  const limit=row.scope==='bulk'&&row.releaseLimit?'\n批次限制 · '+(row.releaseLimit.remaining?(row.releaseLimit.forecastBalance?'按预测数量，剩余 ':'剩余 ')+row.releaseLimit.remaining+' 只':'其余数量')+'仍待批准。'+(row.mixedRelease?'多款原句见'+row.decision.label+'。':'买家原句 · '+row.releaseLimit.quote):'';
  const aliases=row.identityAliases?.length?'\n买家使用的名称或代号 · '+row.identityAliases.join(' / '):'';
  const fileSource=row.supersededSampleEvidence?row.current.label+' · 该信指定了图稿，样品要求以后续买家指令为准。':evidence(row.current,row.mixedDesignation);
  return row.sku+' · '+(artworkPath(row)||'当前文件待核')+' · '+artworkStatus(row)+(fullOrderQuantity(row)?'（该款 '+fullOrderQuantity(row)+' 只）':'')+blocked+aliases+'\n指定图稿 · '+fileSource+'\n授权范围 · '+evidence(row.decision,row.mixedRelease)+limit+(row.note?'\n跟单员核阅依据 · '+row.note:'')+'\n'+fileCheck+(row.check?.preview?'\n本机页面比对 · '+previewText(row.check.preview):'');
}
export function validConfirmation(mails,item){
  if(!item||typeof item.key!=='string'||!item.key.startsWith('v:')||typeof item.active!=='string'||item.active.length>105||
    !category.has(item.scope)||typeof item.note!=='string'||!item.note.trim()||item.note.length>280||!sameRead(mails,item)||!mails.some(m=>m.id===item.currentId))return false;
  const ref=locateArtworkEvidence(mails,item.proof);if(!ref||explicitSupplier(mails[ref.index]))return false;
  if(item.scope!=='bulk')return true;
  const terms=artworkFiles(ref.quote);
  const sku=item.key.slice(2),registry=new Map();
  for(const span of mails.flatMap(currentMailSpans)){
    for(const a of fileAssignments(span.quote,artworkFiles(span.quote))){
      const key=keyForVariant(a.sku);registry.set(key,{key,sku:a.sku,active:a.file});
    }
  }
  registry.set(item.key,{key:item.key,sku,active:item.active,aliases:declaredAliases(sku,mails[ref.index].text)});
  const known=[...registry.values()];
  const positive=scopedPassage(mails,ref,sku,item.active,known);
  const words=positive?.quote||ref.context;
  const names=namedRows(words,known,false);
  const targeted=names.length?names.some(row=>row.key===item.key):artworkFiles(words).includes(item.active)||sharedInstruction(words);
  return targeted&&(!terms.length||fileQuoted(ref.quote,item.active))&&!isRestricted(words)&&!['sample','price','hold'].includes(buyerScope(words))&&!/\b(?:sample[- ]only|sign (?:that|the|this) file|pricing only|quote only)\b/i.test(words)&&hasPrintWork(words);
}
export function confirmArtwork(c,row,scope,proof,note){
  const decision=locateArtworkEvidence(c.mails,proof);
  if(!row?.current||!decision)throw Error('请选取本款已指定图稿和可在买家来信中定位的完整原句。');
  const item={key:row.key,active:row.active,scope,proof:{mail:proof.mail,quote:decision.quote},note:String(note||'').trim(),currentId:row.current.mailId,mailIds:c.mails.map(m=>m.id)};
  if(!validConfirmation(c.mails,item))throw Error('请核对作业范围、当前文件和核阅依据。准印须有买家关于大货的原句。');
  if(scope==='bulk'&&row.decision&&['sample','hold'].includes(row.scope)&&
     (decision.index<row.decision.index||decision.index===row.decision.index&&decision.end<=row.decision.start))throw Error('后续已有范围限制，应选择买家较新的授权。');
  c.artworkConfirmations=[...(c.artworkConfirmations||[]).filter(x=>x.key!==row.key),item];
  return item;
}
export const maxFileBytes=32*1024*1024;
export async function digestPdf(file){
  if(!file||!file.size||file.size>maxFileBytes||!file.name||file.name.length>160||!/\.pdf$/i.test(file.name))throw Error('请选择不超过 32 MiB 的 PDF。');
  if(!globalThis.crypto?.subtle)throw Error('本机文件核验需要 localhost 或 HTTPS。');
  const bytes=await file.arrayBuffer();if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('文件内容未识别为 PDF。');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  return {name:file.name,digest,bytes:file.size};
}
export function validFileRecord(r){
  if(r?.key?.startsWith?.('v:review/')&&r.archiveSource!==undefined&&
     (typeof r.archiveSource!=='string'||!r.archiveSource.trim()||r.archiveSource.length>180||
      !Array.isArray(r.mailIds)||!Array.isArray(r.mailTexts)||r.mailIds.length>12||r.mailIds.length!==r.mailTexts.length||
      !r.mailIds.every(id=>typeof id==='string'&&id.length<=80)||!r.mailTexts.every(t=>typeof t==='string'&&t.length<=36000)))return false;
  const file=f=>f&&typeof f.name==='string'&&f.name.length<=160&&/\.pdf$/i.test(f.name)&&/^[a-f0-9]{64}$/.test(f.digest)&&Number.isInteger(f.bytes)&&f.bytes>0&&f.bytes<=maxFileBytes;
  return r&&typeof r.key==='string'&&r.key.startsWith('v:')&&typeof r.basis==='string'&&r.basis.length<=4000&&file(r.signed)&&file(r.factory)&&(r.reviewRevision===undefined||typeof r.reviewRevision==='string'&&r.reviewRevision.length<=48)&&(!r.preview||validPreview(r.preview));
}
export function bindFiles(c,row,signed,factory,preview=null){
  if(!row?.permit||!row.active||!row.decision)throw Error('请先取得对应图稿的大货签认。');
  if(signed.name!==row.active)throw Error('签回参照件须与买家签认的文件名 '+row.active+' 一致。');
  const saved={key:row.key,basis:evidenceKey(row),signed,factory,...(preview?{preview}:{})};
  if(!validFileRecord(saved))throw Error('文件摘要无效。');
  const previous=(c.artworkFiles||[]).find(x=>x.key===row.key&&x.basis===saved.basis);
  if(previous&&previous.signed.digest!==signed.digest)throw Error('本次买家签认的参照件已登记。请使用原参照件，或先录入买家对新稿的签认。');
  const previousFile=(c.artworkFiles||[]).find(x=>x.key===row.key);
  if(previousFile){
    const replaced=previousFile.basis!==saved.basis||previousFile.factory.digest!==factory.digest||previousFile.factory.name!==factory.name;
    if(replaced)saved.reviewRevision=crypto.randomUUID();
    else if(previousFile.reviewRevision)saved.reviewRevision=previousFile.reviewRevision;
  }
  c.artworkFiles=[...(c.artworkFiles||[]).filter(x=>x.key!==row.key),saved];
  return saved;
}
