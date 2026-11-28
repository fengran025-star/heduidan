import {balanceOnly} from './artwork-language.js';
import {quantityValue} from './order-semantics.js';

// A remainder and the current run can both have a decision in the same buyer email.
export function isBalance(candidate) {
  if (!candidate) return false;
  if (candidate.appliesTo === 'balance') return true;
  if (candidate.appliesTo || !candidate.located[0] || candidate.located[0].supplier) return false;
  const text = candidate.evidence[0]?.quote || '';
  return balanceOnly(text) || /^\s*(?:the\s+)?(?:rest|balance|remainder|remaining)\b/i.test(text);
}

export function currentCandidates(row) {
  const current = new Map();
  const grouped = new Map();
  for (const event of row.candidates) {
    if (event.appliesTo === 'superseded'||event.field==='artworkFile'&&event.artworkRole==='superseded') continue;
    if (event.appliesTo === 'disputed' && !['question','ownerQuestion','bulkQuestion'].includes(event.field)) {
      const doubt = grouped.get('ownerQuestion') || [];
      doubt.push({...event,field:'ownerQuestion',status:'owner',value:'请核实 '+row.sku+' 的候选值“'+event.value+'”适用于哪一款或哪个批次？'});
      grouped.set('ownerQuestion',doubt);
      continue;
    }
    if (event.field === 'artworkFile' && row.candidates.some(other =>
      other.field === event.field && other.value === event.value &&
      (other.appliesTo === 'superseded'||other.artworkRole==='superseded') && mailOf(other) >= mailOf(event))) continue;
    const field = event.field === 'bulkStatus' && event.value === 'hold' && isBalance(event) ? 'balanceStatus' : event.field;
    const list = grouped.get(field) || [];
    list.push(field === event.field ? event : {...event,field});
    grouped.set(field,list);
  }
  for (const [field, events] of grouped) {
    let choices = events;
    if(field==='orderQty'&&events.some(e=>e.status!=='historical'))choices=events.filter(e=>e.status!=='historical');
    if (field === 'artworkFile') {
      const attested = events.filter(e => e.located.some(r => !r.supplier && r.mail === mailOf(e) &&
        r.quote.toLowerCase().includes(String(e.value).toLowerCase())));
      // An older explicit designation can outweigh an indirect mention only if the buyer's
      // active-file nomination still names that designation. Otherwise keep the conflict open.
      const designation = attested.filter(e => e.nomination).sort((a,b)=>mailOf(b)-mailOf(a))[0];
      if (designation && events.every(e => e.value === designation.value ||
        (!attested.includes(e) && e.appliesTo !== 'current'))) choices = [designation];
    }
    if(field==='artworkFile'){
      const positive=choices.filter(e=>e.artworkRole==='bulk'&&e.located.some(r=>!r.supplier&&r.context.includes(e.value)));
      if(positive.length){
        const newest=Math.max(...positive.map(mailOf));
        choices=choices.filter(e=>!(e.artworkRole==='hold'&&mailOf(e)<=newest));
      }
    }
    const latest = Math.max(...choices.map(mailOf));
    const peers = choices.filter(e => mailOf(e) === latest);
    const primary = peers.at(-1);
    const alternatives = peers.filter(e => e.value !== primary.value);
    if(field==='sampleDestination'&&alternatives.length&&peers.length<=16&&
       peers.every(e=>typeof e.value==='string'&&e.numberText&&e.numberRoleQuote&&
         e.evidence[0]?.quote.includes(e.numberRoleQuote)&&e.numberRoleQuote.includes(e.value)&&e.numberRoleQuote.includes(e.numberText)&&
         e.located.some(s=>!s.supplier&&s.mail===mailOf(e)&&s.quote===e.evidence[0].quote))){
      const dispatches=peers.map(e=>{
        const token=e.numberText.trim().replace(/\s+(?:samples?|pcs\.?|pieces?|units?|copies|sets?)$/i,'');
        return {destination:e.value,qty:quantityValue(token),numberText:token,evidence:e.evidence[0]};
      });
      if(dispatches.every(d=>d.qty>0)&&new Set(dispatches.map(d=>d.destination.toLowerCase())).size===dispatches.length){
        current.set(field,{...primary,value:dispatches.map(d=>d.destination).join('; '),status:'needs_review',
          dispatches,dispatchEvidence:peers.flatMap(e=>e.located),alternatives:peers.map(e=>[e.value,e.evidence])});continue;
      }
    }
    if (field === 'artworkFile' && alternatives.length) {
      current.set(field,{...primary,value:'待确认当前图稿',status:'multiple',alternatives:peers.map(e=>[e.value,e.evidence])});
      continue;
    }
    current.set(field, alternatives.length ? {...primary,status:'multiple',
      alternatives:alternatives.map(e=>[e.value,e.evidence])} : primary);
  }
  const file=current.get('artworkFile'),role=current.get('artworkRole');
  if(file&&role?.forFile&&role.forFile!==file.value&&file.status!=='multiple'){
    const matching=(grouped.get('artworkRole')||[]).filter(e=>e.forFile===file.value||!e.forFile);
    if(matching.length)current.set('artworkRole',matching.sort((a,b)=>mailOf(a)-mailOf(b)).at(-1));
    else current.delete('artworkRole');
  }
  return current;
}
function mailOf(e) { return e.evidence[0]?.mail || 0; }

// Older saved responses sometimes cite the same unassigned quantity against multiple held
// products. Keep the number at order level and ask for its owner; never allocate it here.
export function markSharedQuantity(rows,mails,locate) {
  const shared = new Map();
  for (const row of rows) {
    for (const event of currentCandidates(row).values()) {
      if (event.field !== 'bulkStatus' || !['hold','pending'].includes(event.value) ||
          !event.numberText || !event.numberRoleQuote?.includes(event.numberText)) continue;
      const mail = mailOf(event);
      const source = locate(mails, {mail,quote:event.numberRoleQuote});
      if (!source || source.supplier) continue;
      const key = JSON.stringify([mail,source.start,event.numberText]);
      const entry = shared.get(key) || {rows:new Set(),source,amount:event.numberText};
      entry.rows.add(row);
      shared.set(key,entry);
    }
  }
  for (const {rows:owners,source,amount} of shared.values()) {
    if (owners.size < 2) continue;
    const names = [...owners].map(r=>r.sku).join(' / ');
    for (const row of owners) {
      if (row.candidates.some(e=>e.field==='ownerQuestion')) continue;
      row.candidates.push({field:'ownerQuestion',value:'请确认 '+amount+' 只对应哪个款号（'+names+'）？',
        evidence:[{mail:source.mail,quote:source.quote}],located:[source],status:'owner',binding:'uncertain'});
    }
  }
}
