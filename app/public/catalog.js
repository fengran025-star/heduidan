import {batchExample} from './batch-case.js';
import {recordedEmail} from './recorded-case.js';
export const fieldInfo = {
  total: ['订单总量', 'Order quantity', 'qty'],
  count: ['图稿款数', 'Number of designs', 'split'],
  size: ['成品尺寸', 'Finished dimensions', 'size'],
  sizeInner: ['成品内径', 'Internal carton dimensions', 'size'],
  sizeOuter: ['成品外径', 'External carton dimensions', 'size'],
  productSize: ['内装物尺寸', 'Product dimensions', 'size'],
  basis: ['尺寸基准', 'Measurement basis', 'size'],
  delivery: ['到货日期', 'Delivery date', 'timing'],
  dispatch: ['出货日期', 'Dispatch date', 'timing'],
  date: ['未指明节点的日期', 'Requested date', 'timing'],
  material: ['纸材', 'Board stock', 'finish'],
  finish: ['表面处理', 'Finish', 'finish'],
  print: ['印刷说明', 'Printing instructions', 'finish'],
  foil: ['烫印要求', 'Foil instruction', 'finish'],
  lidFoil: ['盒盖烫印', 'Lid foil instruction', 'finish'],
  sampleDate: ['样品节点', 'Sample milestone', 'timing'],
  artworkDate: ['图稿节点', 'Artwork milestone', 'timing']
};

export const colors = {
  blue:'蓝款', sand:'沙色款', navy:'海军蓝款', red:'红款', green:'绿款', black:'黑款',
  white:'白款', beige:'米色款', coral:'珊瑚款', amber:'琥珀款', teal:'青绿款',
  pink:'粉款', orange:'橙款', yellow:'黄款', grey:'灰款', gray:'灰款', olive:'橄榄款',
  lavender:'薰衣草款', mint:'薄荷款', cream:'奶油色款', purple:'紫款', pearl:'珍珠款'
};
export const basisNames = { inner:'盒内径', outer:'盒外径', product:'内装物尺寸' };
export function fieldName(key) {
  if (key.startsWith('v:')) return Object.hasOwn(colors,key.slice(2))?colors[key.slice(2)]:key.slice(2).toUpperCase()+' 款';
  return fieldInfo[key]?.[0] || key;
}
export function displayValue(key, value) {
  if (value == null || value === '') return '待确认';
  if (key === 'total' || key.startsWith('v:')) return Number(value).toLocaleString('en-US') + ' 只';
  if (key === 'count') return value + ' 款';
  if (key === 'basis') return basisNames[value] || value;
  return String(value);
}
export const topics = {
  split: {
    title:'为什么分款数量要单独确认？', query:'定制彩盒 不同图稿 分款数量 打样',
    note:'同一尺寸使用不同图稿时，可能需要分批生产。先向买家核实每款数量，再让工厂核价或打样。',
    links:[
      {title:'折叠彩盒按图稿计算生产批次',publisher:'PackMojo · 供应商说明',url:'https://packmojo.com/custom-packaging/folding-carton-boxes/'},
      {title:'小批量纸盒如何实现图案定制',publisher:'知乎 · 行业案例',url:'https://www.zhihu.com/tardis/bd/art/675134267'}
    ]
  },
  size:{
    title:'同一组尺寸为什么还要问内外径？',query:'包装盒 内径 外径 产品尺寸 打样 区别',
    note:'内装物、盒内腔和外轮廓对应不同测量对象。问清长宽高的单位与测量基准，避免把产品尺寸直接交给制盒人员。',
    links:[
      {title:'下单表如何区分内尺寸、外尺寸与实物',publisher:'广东印元 · 报价字段',url:'https://gdyinyuan.com/quote.html'},
      {title:'从产品尺寸到内腔、外轮廓与展开尺寸',publisher:'广州立捷 · 制作说明',url:'https://gzljpt.com/article-box-sizing.html'}
    ]
  },
  timing:{
    title:'买家写的日期指到货还是出厂？',query:'包装印刷 打样 确认 量产 交货日期',
    note:'打样确认、量产出厂和运输到达是不同节点。把买家要求的节点写清楚，工厂再评估自己的交付能力。',
    links:[
      {title:'打样确认与大货跟进涉及哪些环节',publisher:'知乎 · 从业回答',url:'https://www.zhihu.com/tardis/jm/ans/2036386445309523061'},
      {title:'纸盒生产与运输的计划信息',publisher:'FoldBridge · 供应商说明',url:'https://foldbridge.com/packaging/folding-cartons/'}
    ]
  },
  finish:{
    title:'打样前该再核对哪些工艺？',query:'彩盒 打样 印刷 表面处理 纸材 客户确认',
    note:'纸材、克重、印刷面和表面处理会改变工艺路线。公开资料可帮助提出追问，订单要求以买家原句和人工签核为准。',
    links:[
      {title:'印刷询价需要准备的规格资料',publisher:'广州立捷 · 业务 FAQ',url:'https://gzljpt.com/faq.html'},
      {title:'打样与量产怎样确认印刷品质',publisher:'知乎 · 从业回答',url:'https://www.zhihu.com/tardis/jm/ans/2036386445309523061'}
    ]
  }
};
// Public source metadata from the project's verified official API queries.
export function sourceAdvice(source){
  const u=new URL(source.url);
  const verified={
    'zhuanlan.zhihu.com/p/2084282342437400937':{type:'basis',topic:'size',basis:'作者区分了内径、制图所用尺寸和物流关心的外径。',applies:'可用于追问测量位置；材质和纸厚仍以本单为准。'},
    'zhuanlan.zhihu.com/p/2088637269951498119':{type:'fit',topic:'size',basis:'作者按最终装入方向试装，将袋、隔板或缓冲件包含在测量范围内。',applies:'适用于包装内还要装附件或保护件的情况。'},
    'zhuanlan.zhihu.com/p/2101330259144602314':{type:'leadtime',topic:'timing',basis:'作者指出，打款、图纸或样品签认对应不同的生产天数起算点。',applies:'用于核实计划起点和交货节点，不用于承诺具体天数。'},
    'www.zhihu.com/question/2020099922897154874/answer/2104530745066788549':{type:'spec',topic:'split',basis:'作者把需求、样品确认和生产分别留有书面记录。',applies:'可据此请买家把每版图稿与订数写在同一份确认记录里。'},
    'gdyinyuan.com/quote.html':{type:'basis',topic:'size',basis:'供应商将内尺寸、外尺寸和实物尺寸作为不同测量基准。',applies:'用于向买家确认尺寸口径，不照搬该供应商的纸厚。'}
  };
  return verified[u.hostname+u.pathname.replace(/\/$/,'')]||null;
}
export const archivedSearch={
  split:[
    {title:'包装彩盒定制流程是怎样的? - 知乎',author:'揭阳印刷包装',url:'https://www.zhihu.com/question/2020099922897154874/answer/2104530745066788549',captured:'2026-11-21'},
    {title:'小批量彩盒打样,真的不用开模! - 知乎',author:'吉辉电子设备',url:'https://zhuanlan.zhihu.com/p/2106781731797853891',captured:'2026-11-21'}
  ],
  size:[{title:'瓦楞纸箱尺寸标注有讲究:内径、外径、制造尺寸怎么区分 - 知乎',author:'谢丽君',url:'https://zhuanlan.zhihu.com/p/2084282342437400937',captured:'2026-11-21'},
    {title:'纸箱内尺寸和外尺寸有什么区别,选箱时该看哪个? - 知乎',author:'boxfit crew',url:'https://zhuanlan.zhihu.com/p/2088637269951498119',captured:'2026-11-21'}],
  timing:[{title:'包装盒大货一般多久能做完?为什么不同厂家报的天数差很多 - 知乎',author:'世纪金点包装印刷',url:'https://zhuanlan.zhihu.com/p/2101330259144602314',captured:'2026-11-21'}]
};
const proofExample={id:'artwork',name:'双款彩盒 · 大货签样',mails:[
    {label:'买家选定图稿',text:'Please quote 1,010 folding cartons in total. Two designs: 430 Moss and 580 Nerine. Inside dimensions: 91 x 62 x 31 mm. Deliver by 18 December 2026.\nThe current production file for Moss is Moss_P6.pdf. The current production file for Nerine is Final.pdf.'},
    {label:'买家分别签认',text:'You may use Moss_P6.pdf for a folded fit sample only. The full Nerine run may go to press with Final.pdf.'}
  ]};
export const examples = [
  {id:'revision',name:'双款彩盒改版', mails:[
    {label:'首次询盘',text:'Hi Lin,\n\nPlease quote 1,000 folding cartons in total across two designs: 600 blue and 400 sand.\nFinished inside dimensions: 80 x 45 x 30 mm.\nWe would like a matte finish.\nWe need them by 18 December.\n\nThanks,\nAlex'},
    {label:'买家改数',text:'Hi Lin,\n\nPlease change the sand version from 400 to 500 cartons. Keep the blue version unchanged.\n\nThank you,\nAlex'}
  ]},
  {id:'dimensions',name:'尺寸口径待确认',mails:[
    {label:'首次询盘',text:'Hello,\n\nWe need 2,400 folding cartons in total. One design only.\nThe measurements are 95 x 60 x 38. Please deliver by 12 January.\n\nRegards,\nMorgan'}
  ]},
  {id:'clean',name:'单款交接',mails:[
    {label:'买家确认',text:'Hello,\n\nWe confirm a total of 1,200 folding cartons. One design only.\nThe external dimensions are 110 x 70 x 40 mm. Use 350 gsm SBS board with matte lamination.\nPlease ship by 10 December and deliver by 18 December.\n\nBest,\nSam'}
  ]},
  {id:'semantic',name:'自由表述 · AI 补读',mails:[recordedEmail]},
  proofExample,
  batchExample
];
