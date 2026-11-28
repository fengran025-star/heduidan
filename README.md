# 盒对单

盒对单帮外贸跟单员从买家的多封英文邮件里核实每款彩盒准印多少、用哪份稿，并把原话留给工厂查验。

本次公开的应用源码对应项目修订 `449cfb3`。新建询盘并录入脱敏买家邮件，在「图稿签样」同意联读，打开「交接输出」查看中文草稿和英文确认信。分寄安排不明确时，草稿会保留买家原话并请买家确认。历史翻单可以登记签回出处，在本机比对签回原件与工厂 PDF。买家只批首批时，核对总订数、本批许可和余量暂停依据并签核后，工厂交接卡才列出本批准印上限。

## 体验镜片礼盒的首批授权

[打开免登录工作台](https://heduidan-s3.pages.dev/?demo=proof)。工厂说一托盘可装 600 只，买家订了 1,200 只 LW-4X 彩盒。联读后可以跳回买家只放首批的原句，比对实际 PDF 的条码和文字，再把内衬试装依据写成英文追问，打印中文交接卡。早期的 Moss、Nerine [双款彩盒示例](https://heduidan-s3.pages.dev/?demo=classic)也可单独打开。

## 本机运行

安装 Node.js 24 或更高版本后，在仓库根目录运行 `npm start`，打开终端显示的本机地址，推荐路径为 `/?demo=proof`。访客打开样例、图稿比对、原句核对和双语导出都可以直接操作。首选在浏览器中使用 HTTPS 或本机地址，以便使用 PDF 指纹校验。

## 免费托管

网页资产通过 Cloudflare Workers Static Assets 提供，受保护的实时调用在 Worker 内执行，D1 保存匿名计数。无需为访客创建账号。部署者可使用 Cloudflare Workers Free，并领取平台自带的 `workers.dev` 地址。

```sh
npm ci
npm test
npm run login
npm run deploy
```

`npm run login` 会打开 Cloudflare 官方网页让部署者授权 Wrangler。部署脚本在自己的账号创建或复用 `heduidan-usage` 数据库，先应用迁移，再发布 Worker。生成的账号绑定文件 `wrangler.local.jsonc` 仅保存在本机。[Wrangler 登录](https://developers.cloudflare.com/workers/wrangler/commands/general/#login) · [Workers 免费额度](https://developers.cloudflare.com/workers/platform/pricing/)

正式体验地址使用同一账号的 Cloudflare Pages。网页和试件由 Pages 提供，`/api/` 请求通过 Service Binding 交给同一个盒对单 Worker，共用模型、搜索和总预算。自行部署时，在 `pages/wrangler.jsonc` 填入自己的 Pages 项目名及 Worker 名。首次运行 `npx wrangler pages project create <自己的项目名> --cwd pages --production-branch main --force` 创建带 `pages.dev` 地址的 Pages 项目。之后运行 `npm run build` 和 `npx wrangler pages deploy --cwd pages --branch main` 更新网页。[Pages 服务绑定](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings)

在 Cloudflare 控制台依次进入 **Workers & Pages → heduidan → Settings → Variables and Secrets**，将 `DEEPSEEK_API_KEY` 和 `ZHIHU_ACCESS_SECRET` 各自作为 **Secret** 添加，并使其部署生效。前者供 DeepSeek 官方 Flash 补读，后者供知乎开放平台搜索。也可从项目目录运行以下命令，按安全输入提示分别填写。

```sh
npx wrangler secret put DEEPSEEK_API_KEY --config wrangler.local.jsonc
npx wrangler secret put ZHIHU_ACCESS_SECRET --config wrangler.local.jsonc
```

静态页面、本地 PDF 比对及导出不消耗模型额度。余额不足、外部服务暂时不可用时，签样示例显示注明日期的真实模型留档，新邮件保留规则核对结果。知乎查询按工艺主题缓存，留档结果明确标注。[Cloudflare 管理密钥](https://developers.cloudflare.com/workers/configuration/secrets/)

## 镜片礼盒示例

打开 `/?demo=proof` 体验镜片礼盒首批授权。Cloudflare 服务端仅在确认后调用 DeepSeek 官方接口。样例的真实联读留档与实时来源分开标注。可继续用同一单的买家原句、两份 PDF、知乎工艺资料、英文回信和可打印交接卡。`/?demo=classic` 可打开早期双款彩盒示例。

用户的 PDF 在浏览器加载本地分发的 Mozilla PDF.js 5.6.205，图像与文本预览覆盖的页码均可见。第三方库和字库保留随附许可，本项目原创代码由作者保留版权。

## 次数和预算

- 每个浏览器滚动 24 小时最多发起 30 次真实模型请求。每个来源 IP 滚动 10 分钟最多接受 60 次实时接口访问。每个浏览器同时最多有 2 个在途外部请求。
- 服务端在派发请求前用 D1 的原子写入预留额度，合并同一浏览器短时间内重复的操作。上游超时且用量不明时保留这次预留。静态展示与样例下载不受这些次数限制。
- 本站模型预算初始为人民币 8 元，在已占用预算达到 6.40 元时生成一条持久预警，在预算不足以覆盖下一次请求时拦截该次调用。完成后按官方报告的输入、输出 token 和当前高峰未命中单价保守结算。此上限适用于本部署经此后台发起的调用，同一账户的其他应用各自计费。运营者可通过 `npm run usage` 或 Cloudflare 的 D1 控制台查看 `demo_budget_status` 和 `budget_notices`，Workers 日志中的事件名为 `heduidan_budget`。[DeepSeek 官方计费](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)
- 浏览器使用第一方匿名 Cookie。限流记录中 IP 以站点专属 HMAC 保存，记录不包含买家邮件、上传的 PDF、模型正文或明文 IP。研发用的虚构演示订单随源码提供。

## 源码

`app/` 包含工作台、文本核对、买家引文校验、浏览器文件比对、本机 Node 服务及回归测试。`worker.mjs` 提供公网 API，`budget.mjs` 和 `migrations/` 实现次数与预算控制，`fixtures/` 是经原信核验的虚构示例及历史知乎检索摘录。运行 `npm run preview` 可用本机 Cloudflare 模拟环境验证公网版。

© 2026 风然。原创代码公开供查看，保留版权。引用的知乎资料归原作者所有，保留原文署名与链接。
