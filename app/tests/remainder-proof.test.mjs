import assert from 'node:assert/strict';
import test from 'node:test';
import {createCase,reviewCase,composeHandover,composeReply} from '../public/reconcile.js';
import {checkedArtworkRead} from '../public/artwork.js';
import {reviewProducts,currentDecisions,decideField} from '../public/field-review.js';
import {proofPlan,recordReviewedFiles} from '../public/review-proof.js';
const sku='Juniper Brush',book='Our order for Juniper Brush is 990 cartons.',release='Please print the first 340 Juniper Brush cartons using our previously approved artwork.';
const remainder='The remaining 650 of the order must wait, so keep those cartons on hold.';
const second='For Iris Tray, stop printing.';
const ref=quote=>({mail:1,quote});
function setup(stop=remainder,other=false,extra='',approval=release){
 const body=[book,approval,stop,other?second:'',extra].filter(Boolean).join(' ');
 const c=createCase('scope',[{text:'From: Buyer\n\n'+body}]);
 const event=(field,value,quote,scope)=>({field,value,evidence:ref(quote),...(scope?{appliesTo:scope}:{})});
 const events=[event('orderQty',990,book),event('approvedQty',340,approval),event('bulkStatus','partial',approval),event('artworkUse','existing',approval),event('balanceStatus','hold',stop,'balance')];
 const rows=[{sku,events}];if(other)rows.push({sku:'Iris Tray',events:[event('bulkStatus','hold',second)]});
 c.reviewWorkflow=true;c.artworkRead=checkedArtworkRead(c.mails,{lines:[],semanticRows:rows});
 for(const r of reviewProducts(c))for(const [f,e] of r.fields)decideField(c,r.id,f,'accept',null,e.evidence[0],'已逐项查回买家原句');
 return c;
}
const item=c=>reviewProducts(c).find(r=>r.sku===sku);
const plan=c=>proofPlan(c,item(c),reviewCase(c),currentDecisions(c,item(c)));
const held=c=>assert.doesNotMatch(composeHandover(c,reviewCase(c)),/本次签核准印上限/);
const pdf={name:'Original.pdf',digest:'a'.repeat(64),bytes:100};
test('余量的旧版整单疑点保留，签核后仅放行本批；缺件、异稿和改大数量继续暂停',()=>{
 const c=setup();assert.equal(reviewCase(c).production.action,'verifyStop');held(c);assert.ok(plan(c));
 recordReviewedFiles(c,plan(c),pdf,pdf,'买家签回归档 52');
 assert.match(composeHandover(c,reviewCase(c)),/准印上限 340.*\n余下 650/);
 assert.match(composeReply(c,reviewCase(c),new Set()),/signed print cap 340.*\nThe remaining 650/);
 decideField(c,item(c).id,'approvedQty','correct',990,ref(release),'复核测试');held(c);
 decideField(c,item(c).id,'approvedQty','accept',null,ref(release),'按原句恢复');
 recordReviewedFiles(c,plan(c),pdf,{...pdf,digest:'b'.repeat(64)},'买家签回归档 52');held(c);
});
test('对同样标记为余量的候选仍检查原句；整单暂停、撤销及另一条未消除的整单停令均阻断',()=>{
 for(const stop of ['The whole order is on hold.','The remaining 650 are on hold and stop all printing.','The order is on hold pending a decision about the balance.','The remaining 400 of the order must wait, so keep those cartons on hold.']){
   const c=setup(stop);assert.ok(reviewCase(c).production,stop);assert.equal(plan(c),null,stop);
 }
 const older=setup(remainder,false,'Cancel the entire order.');assert.equal(plan(older),null);
 const c=setup();recordReviewedFiles(c,plan(c),pdf,pdf,'Signed 52');c.mails.push(createCase('revoke',[{text:'From: Buyer\n\nI revoke our earlier print release. Stop all printing.'}]).mails[0]);held(c);
 const conflict=setup('Stop all printing. '+remainder);assert.equal(plan(conflict),null);
 const proposal=setup(remainder,false,'','We might print the first 340 Juniper Brush cartons using our previously approved artwork.');
 assert.equal(plan(proposal),null);held(proposal);
});
test('多款订单，余量属于有首批许可的款，另一款独立停印；未签核余量仍拦住当前批',()=>{
 const c=setup(remainder,true);const a=reviewCase(c),p=plan(c);assert.ok(p,JSON.stringify(a.production));recordReviewedFiles(c,p,pdf,pdf,'Signed 52');
 const zh=composeHandover(c,reviewCase(c));assert.match(zh,/Juniper Brush[\s\S]*准印上限 340/);assert.match(zh,/Iris Tray[\s\S]*暂不排印/);
 c.fieldReviews=c.fieldReviews.filter(d=>d.field!=='balanceStatus');assert.equal(plan(c),null);
});
