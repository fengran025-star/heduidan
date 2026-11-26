import {topics} from './catalog.js';
export const craftFocus={
  fit:{topic:'size',label:'袋子与内衬试装',query:'纸箱 内尺寸 外尺寸 区别 选箱 试装 内衬'},
  dimension:{topic:'size',label:'尺寸的测量口径',query:'纸盒 内径 外径 制造尺寸 测量基准'},
  foil:{topic:'finish',label:'烫金打样',query:'彩盒 烫金 图文 细线 印刷 打样 核对'},
  touch:{topic:'finish',label:'触感覆膜',query:'包装盒 触感膜 覆膜 色差 耐磨 打样'},
  lead:{topic:'timing',label:'签样与交期',query:'包装印刷 签样 量产 排期 到货 出厂 确认'}
};
export function relevantFocus(c,a){
  const text=c.mails.map(m=>m.text).join(' ');
  if(a.fit?.included?.length&&!a.fit.excluded)return 'fit';
  if(/soft[- ]touch/i.test(text))return 'touch';
  if(/\bfoil(?:ing)?\b/i.test(text))return 'foil';
  if(a.issues.some(i=>i.topic==='size'))return 'dimension';
  if(a.issues.some(i=>i.topic==='timing'))return 'lead';
  return '';
}
export function craftQuery(topic,focus=''){
  if(!Object.hasOwn(topics,topic))return null;
  if(!focus)return {key:topic,query:topics[topic].query};
  return Object.hasOwn(craftFocus,focus)&&craftFocus[focus].topic===topic?{key:topic+'|'+focus,query:craftFocus[focus].query}:null;
}

const supportTerms={fit:/试装|内衬|隔板|缓冲|内装物|净空|测量|内尺寸|内径|余量/,dimension:/内径|外径|内尺寸|外尺寸|测量|制造尺寸/,foil:/烫金|烫印|金箔/,touch:/触感|覆膜|耐磨|膜层/,lead:/交期|交货|起算|生产周期|排期/};
const buyerTerms={fit:/\b(?:inserts?|bags?|clearance|measurements?|dimensions?|liners?|padding|packing|interior|interiors|fit|inside)\b/i,
  dimension:/\b(?:measurements?|dimensions?|internal|external|inside|outside|units?)\b/i,foil:/\b(?:foil|stamp(?:ing)?|lines?|proof|finish)\b/i,
  touch:/\b(?:laminat\w*|film|finish|sample|scuff|wear)\b/i,lead:/\b(?:date|arriv\w*|dispatch|lead time|schedule|start|deadline)\b/i};
export function supportedSummary(text,focus){return !focus||Boolean(Object.hasOwn(supportTerms,focus)&&supportTerms[focus].test(text||''));}
export function usefulQuestion(quote,question,focus){
  return !/\b(?:stated|provided|agreed|confirmed|specified|given) (?:internal|external|inside|outside) dimensions?\b/i.test(question)&&supportedSummary(quote,focus)&&(!focus||buyerTerms[focus]?.test(question))&&!/\b(?:people|customers|buyers|companies) (?:often|typically|usually)|what (?:are|is) the (?:difference|meaning|two|definition)/i.test(question);
}
