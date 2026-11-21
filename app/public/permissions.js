// Keep commercial quantities, permission to print, and permission to dispatch separate.
export function reviewPermissions(flags,total,count,variants){
  let production=null,wholeRelease=null,dispatchHold=null,dispatchRelease=null,residualHold=null;
  const lineHolds=new Map(),lineReleases=new Map(),samplePermissions=new Map(),reservations=new Map(),reservationWithdrawals=new Map();
  const reissuedAfter=event=>total.history.some(f=>f.index>=event.index&&f.value&&!f.withdrawn)||
    Boolean(total.manual?.stamp?.split('/').some(s=>s.startsWith(event.mailId+':')));

  for(const event of flags){
    if(event.kind==='slotReservation'){
      const key=event.key||'*';
      if(event.action==='withdraw'){reservations.delete(key);reservationWithdrawals.set(key,event);}
      else{reservations.set(key,event);reservationWithdrawals.delete(key);}
      continue;
    }
    if(event.kind==='samplePermission'){samplePermissions.set(event.key||'*',event);continue;}
    if(event.kind==='lineGroupInstruction'){
      const known=variants.filter(row=>Number(row.history.filter(h=>h.index<event.index||(h.index===event.index&&h.start<=event.start)).at(-1)?.value)>0);
      const complete=known.length>0&&(!event.expectedCount||event.expectedCount===known.length);
      if(event.action==='resume'){
        if(!complete)continue;
        for(const row of known){lineHolds.delete(row.key);lineReleases.set(row.key,{...event,key:row.key,kind:'lineInstruction'});}
        residualHold=null;
        continue;
      }
      for(const row of known){
        lineReleases.delete(row.key);
        lineHolds.set(row.key,{...event,key:row.key,kind:'lineInstruction'});
      }
      if(!complete)residualHold=event;
      continue;
    }
    if(event.kind==='dispatchInstruction'){
      if(event.action==='resume'){dispatchHold=null;dispatchRelease=event;}
      else{dispatchHold=event;dispatchRelease=null;}
      continue;
    }
    if(event.kind==='lineInstruction'){
      if(event.action==='resume'){
        lineHolds.delete(event.key);lineReleases.set(event.key,event);
        if(samplePermissions.get(event.key)?.kind==='lineInstruction')samplePermissions.delete(event.key);
      }
      else{lineReleases.delete(event.key);lineHolds.set(event.key,event);}
      if(event.samplesOnly&&!samplePermissions.has(event.key))samplePermissions.set(event.key,event);
      continue;
    }
    if(event.kind!=='production')continue;
    if(event.action==='resume'){
      if(production?.action==='cancel'&&!reissuedAfter(event)){production={...event,action:'reauthorize'};continue;}
      if(production?.action==='reauthorize'&&!reissuedAfter(production))continue;
      production=null;wholeRelease=event;
      if(samplePermissions.get('*')?.kind==='production')samplePermissions.delete('*');
      if(event.allLines||/\b(?:all|both|every)\s+(?:the\s+)?(?:artworks?|designs?|skus?|versions?|lines?|print runs?)\b/i.test(event.quote)){lineHolds.clear();residualHold=null;}
    }else{
      wholeRelease=null;lineReleases.clear();
      if(event.action==='cancel'){production=event;samplePermissions.clear();reservations.clear();reservationWithdrawals.clear();}
      else if(production?.action!=='cancel'&&(event.action==='hold'||production?.action!=='hold'))production=event;
      for(const [key,allowed] of samplePermissions){
        if(allowed.index<event.index||/\bincluding (?:all |the )?(?:samples?|proofs?)\b/i.test(event.quote))samplePermissions.delete(key);
      }
      if(event.samplesOnly&&!samplePermissions.has('*'))samplePermissions.set('*',event);
    }
  }
  if(production?.action==='reauthorize'&&reissuedAfter(production)){wholeRelease=production;production=null;}
  if(production&&['hold','verifyStop'].includes(production.action)&&lineReleases.size){
    const original=production,active=variants.filter(r=>Number(r.value)>0);
    for(const row of active){
      if(!lineReleases.has(row.key)&&!lineHolds.has(row.key))lineHolds.set(row.key,{...original,key:row.key,kind:'lineInstruction'});
    }
    const assigned=active.reduce((n,r)=>n+Number(r.value),0);
    const complete=count.value?Number(count.value)===active.length:Boolean(total.value)&&assigned===Number(total.value);
    if(!complete)residualHold=original;
    production=null;
  }
  if(production?.action==='cancel')samplePermissions.clear();
  return {production,wholeRelease,lineHolds,lineReleases,residualHold,dispatchHold,dispatchRelease,samplePermissions,reservations,reservationWithdrawals};
}
