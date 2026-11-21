export const limits = Object.freeze({
  browserPer24h: 30, ipPer10min: 60, concurrent: 2,
  inputBodyBytes: 16_384, outputTokens: 4_000,
  // CNY millionths per token. Use peak uncached pricing for all requests.
  inputPrice: 2, outputPrice: 8
});
const minute = 60_000;
const utf8 = new TextEncoder();
const salts = new WeakMap();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2,'0')).join('');
const unpack = text => Uint8Array.from(text.match(/../g), pair => Number.parseInt(pair,16));

async function siteKey(db) {
  if (!db) throw Error('Missing accounting database');
  let key = salts.get(db);
  if (!key) {
    const row = await db.prepare('SELECT privacy_key FROM guard_config WHERE id=1').first();
    if (!row || !/^[a-f0-9]{64}$/.test(row.privacy_key)) throw Error('Accounting database is not initialized');
    key = await crypto.subtle.importKey('raw', unpack(row.privacy_key), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
    salts.set(db,key);
  }
  return key;
}
export async function sign(key, value) {
  return hex(await crypto.subtle.sign('HMAC',key,utf8.encode(value)));
}
export async function identity(req, db) {
  const key = await siteKey(db);
  // Production ingress is Cloudflare. Only use its canonical client-IP header.
  const ip = (req.headers.get('CF-Connecting-IP') || 'address-unavailable').trim().toLowerCase();
  const ipTag = await sign(key, 'ip:'+ip);
  const match = (req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-box_visit=([a-f0-9-]{36})\.([a-f0-9]{64})(?:;|$)/);
  if (match && await crypto.subtle.verify('HMAC',key,unpack(match[2]),utf8.encode('visit:'+match[1]))) {
    return {actor:match[1],ipTag,key};
  }
  const id = crypto.randomUUID();
  const cookie = '__Host-box_visit='+id+'.'+await sign(key,'visit:'+id)+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3888000';
  // A direct API request without a usable cookie shares the source's fallback bucket.
  return {actor:'guest-'+ipTag,ipTag,key,cookie};
}
export async function acceptIp(db, ipTag, now=Date.now()) {
  const cutoff=now-10*minute;
  const results=await db.batch([
    db.prepare('DELETE FROM api_hits WHERE at_ms<=?').bind(cutoff),
    db.prepare(`INSERT INTO api_hits(id,ip_tag,at_ms)
      SELECT ?,?,? WHERE (SELECT COUNT(*) FROM api_hits WHERE ip_tag=? AND at_ms>?)<?
      RETURNING id`).bind(crypto.randomUUID(),ipTag,now,ipTag,cutoff,limits.ipPer10min)
  ]);
  return results[1].results.length===1;
}

export function maxCharge(bytes, tokens) {
  if (!Number.isSafeInteger(bytes)||bytes<1||bytes>limits.inputBodyBytes||
      !Number.isSafeInteger(tokens)||tokens<1||tokens>limits.outputTokens) throw Error('request_size');
  return (bytes+2048)*limits.inputPrice + tokens*limits.outputPrice;
}
export function reportedCharge(usage) {
  const p=usage?.prompt_tokens, c=usage?.completion_tokens;
  if (!Number.isSafeInteger(p)||p<=0||!Number.isSafeInteger(c)||c<0||
      p>10_000_000||c>10_000_000) return null;
  return p*limits.inputPrice+c*limits.outputPrice;
}
function emitNew(rows) {
  if (rows?.length) {
    const row=rows[0];
    console.warn(JSON.stringify({event:'heduidan_budget',level:row.kind,held_yuan:row.held_micro/1_000_000}));
  }
}
function warning(db, type, at, amount=0) {
  const condition=type==='warning'?'spent_micro>=warn_micro':'spent_micro+?>cap_micro';
  const sql=`INSERT OR IGNORE INTO budget_notices(kind,at_ms,held_micro)
    SELECT ?,?,spent_micro FROM guard_config
    WHERE id=1 AND ${condition} RETURNING kind,held_micro`;
  return db.prepare(sql).bind(...(type==='warning'?[type,at]:[type,at,amount]));
}
export async function reserve(db, {kind,actor,fingerprint,micros=0,now=Date.now()}) {
  const model=kind==='model';
  const args=[crypto.randomUUID(),kind,actor,fingerprint,now,now+(model?180:20)*1000,micros];
  // D1 batches are atomic. No balance or lease is checked in a separate read before this insert.
  const sql=`INSERT INTO calls(id,kind,actor,fingerprint,at_ms,lease_until,held_micro)
    SELECT ?,?,?,?,?,?,? WHERE
      (SELECT COUNT(*) FROM calls WHERE actor=? AND lease_until>?)<?
      AND (?='search' OR (SELECT COUNT(*) FROM calls WHERE actor=? AND kind='model' AND at_ms>?)<?)
      AND NOT EXISTS(SELECT 1 FROM calls WHERE kind=? AND fingerprint=?
        AND (?='search' OR actor=?) AND (lease_until>? OR at_ms>?))
      AND (?='search' OR ? <= (SELECT cap_micro-spent_micro FROM guard_config WHERE id=1))
    RETURNING id`;
  const stmt=db.prepare(sql).bind(...args,actor,now,limits.concurrent,kind,actor,now-1440*minute,
    limits.browserPer24h,kind,fingerprint,kind,actor,now,now-(model?3000:15000),kind,micros);
  const ops=[stmt];if(model)ops.push(warning(db,'warning',now));
  const out=await db.batch(ops);
  emitNew(out[1]?.results);
  if(out[0].results.length) return out[0].results[0].id;
  if(model) emitNew((await warning(db,'budget_block',now,micros).all()).results);
  return null;
}
export async function finish(db,id,ok,usage,now=Date.now()) {
  const cost=reportedCharge(usage);
  const stmt=db.prepare(`UPDATE calls SET settled_ms=?,lease_until=0,ok=?,reported=?,
    held_micro=COALESCE(?,held_micro) WHERE id=? AND settled_ms IS NULL`)
    .bind(now,ok?1:0,cost===null?0:1,cost,id);
  const result=await db.batch([stmt,warning(db,'warning',now)]);
  emitNew(result[1].results);
}
export async function recordOpen(db,now=new Date()) {
  const day=new Date(+now+8*3600_000).toISOString().slice(0,10);
  await db.prepare(`INSERT INTO daily_opens(day,opens,last_at) VALUES(?,1,?)
    ON CONFLICT(day) DO UPDATE SET opens=opens+1,last_at=MAX(last_at,excluded.last_at)`).bind(day,now.toISOString()).run();
}
