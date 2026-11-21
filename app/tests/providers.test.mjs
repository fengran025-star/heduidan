import test from 'node:test';
import assert from 'node:assert/strict';
import {searchTopic,analyse,modelStatus,deepSeekBase,approvedModel} from '../lib/providers.mjs';
const cfg={ollama:'http://127.0.0.1:11434',model:'test-model',cloud:'',cloudKey:'',cloudModel:'',zhihu:'test-token-only'};
test('知乎 HTTP 200 中的 30002 准确映射为额度耗尽',async()=>{
  const upstream=async()=>Response.json({Code:30002,Message:'quota exceeded',Data:null});
  await assert.rejects(searchTopic('split',{config:cfg,request:upstream}),e=>e.status===429&&e.serviceCode==='zhihu_quota'&&e.message.includes('额度已用尽'));
});
test('无凭证时如实返回配置状态，不耗用外部服务',async()=>{
  const r=await searchTopic('split',{config:{...cfg,zhihu:''},request:()=>assert.fail()});assert.equal(r.state,'unconfigured');
});
test('知乎官方协议仅发送主题词，保留作者和原文，过滤外站',async()=>{
  const r=await searchTopic('split',{config:cfg,request:async(url,init)=>{
    assert.equal(url.hostname,'developer.zhihu.com');assert.equal(url.searchParams.get('Count'),'6');assert.ok(url.searchParams.get('Query').includes('彩盒'));
    assert.match(init.headers['X-Request-Timestamp'],/^\d{10}$/);
    return Response.json({Code:0,Data:{Items:[{Title:'<em>彩盒</em>分款',Url:'https://www.zhihu.com/question/1',AuthorName:'测试作者',ContentText:'包装图稿'},
      {Title:'包装',Url:'https://example.org/',ContentText:'彩盒'},{Title:'旅行日记',Url:'https://www.zhihu.com/question/2',ContentText:'徒步'}]}});
  }});assert.equal(r.state,'live');assert.equal(r.items.length,1);assert.equal(r.items[0].title,'彩盒分款');
});
test('无结果、网络失败与限额有不同反馈',async()=>{
  const empty=await searchTopic('size',{config:cfg,request:async()=>Response.json({Code:0,Data:{Items:[]}})});assert.equal(empty.state,'empty');
  await assert.rejects(searchTopic('size',{config:cfg,request:async()=>new Response('',{status:429})}),/额度/);
  await assert.rejects(searchTopic('size',{config:cfg,request:async()=>{throw Error('offline');}}),/未连接/);
  await assert.rejects(searchTopic('no-such-topic',{config:cfg}),/未知/);
});
test('模型不可用和返回异常不会形成伪造候选',async()=>{
  const down=()=>assert.fail('缺少云凭证时应在网络请求前返回。');assert.equal((await modelStatus(cfg,down)).available,false);
  await assert.rejects(analyse('Hello',{config:cfg,request:down}),/未就绪/);
  const remote={...cfg,cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'fixture-only'};
  await assert.rejects(analyse('Hello',{config:remote,request:async()=>Response.json({model:approvedModel,choices:[{message:{content:'invalid'}}]})}),/结构化/);
});
test('解码模型结果后丢弃无引文候选',async()=>{
  const email='The entire order amounts to 840 cartons.';
  const remote={...cfg,cloud:deepSeekBase,cloudModel:approvedModel,cloudKey:'fixture-only'};
  const result=await analyse(email,{config:remote,request:async()=>Response.json({model:approvedModel,choices:[{message:{content:JSON.stringify({facts:[
    {key:'total',value:'840',quote:email},{key:'total',value:'950',quote:'missing evidence'}]})}}]})});
  assert.equal(result.proposals.length,1);assert.equal(result.rejected,1);assert.equal(result.proposals[0].quote,email);
});
