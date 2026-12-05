export function brandMark(canvas) {
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,40,40);
  const g=ctx.createLinearGradient(0,0,40,40);g.addColorStop(0,'#0f172a');g.addColorStop(1,'#1e3a8a');
  ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(1,1,38,38,9);ctx.fill();
  ctx.lineWidth=1.8;ctx.strokeStyle='#f8fafc';ctx.lineJoin='round';
  ctx.beginPath();ctx.moveTo(8,15);ctx.lineTo(20,9);ctx.lineTo(32,15);ctx.lineTo(32,27);ctx.lineTo(20,33);ctx.lineTo(8,27);ctx.closePath();ctx.moveTo(8,15);ctx.lineTo(20,21);ctx.lineTo(32,15);ctx.moveTo(20,21);ctx.lineTo(20,33);ctx.stroke();
  ctx.strokeStyle='#60a5fa';ctx.lineWidth=2.1;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(14,12);ctx.lineTo(26,18);ctx.stroke();
}
export function drawCarton(canvas,size){
  if(!canvas)return;const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
  const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(box.width*dpr);canvas.height=Math.round(box.height*dpr);
  const ctx=canvas.getContext('2d'),w=box.width,h=box.height;ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
  const dims=String(size||'').match(/\d+(?:\.\d+)?/g)?.slice(0,3).map(Number)||[];
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const X=1,Y=dims.length===3?clamp(dims[1]/dims[0],.32,1.15):.59,Z=dims.length===3?clamp(dims[2]/dims[0],.24,1.05):.48;
  const zScale=Math.min(w/(2.1+Y*.65),h/(1.02+Y*.37+Z));
  const point=(x,y,z)=>[(x-.52)*zScale*.96-(y-Y*.5)*zScale*.76+w*.51,(x-.52)*zScale*.27+(y-Y*.5)*zScale*.36-z*zScale+h*.56+Z*zScale*.60];
  function poly(v,fill,stroke='#c5d8bd'){ctx.beginPath();v.forEach(([x,y,z],i)=>{const [a,b]=point(x,y,z);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b);});ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  function line(a,b,color,width=1,dash=[]){ctx.save();ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.restore();}
  poly([[0,0,Z],[1,0,Z],[1,Y,Z],[0,Y,Z]],'#bca47a','#e5d4a9');
  poly([[0,Y,0],[1,Y,0],[1,Y,Z],[0,Y,Z]],'#e3cc9e','#fff2d1');
  poly([[1,0,0],[1,Y,0],[1,Y,Z],[1,0,Z]],'#a88d62','#dfcda2');
  poly([[0,0,Z],[1,0,Z],[.98,-Y*.44,Z+.10],[.02,-Y*.44,Z+.10]],'#ebd8ac','#fff1d0');
  poly([[0,0,Z],[0,Y,Z],[-.20,Y*.91,Z+.18],[-.20,Y*.06,Z+.18]],'#cfb889','#f8e9c4');
  poly([[1,Y,Z],[1,0,Z],[1.15,Y*.06,Z+.14],[1.15,Y*.92,Z+.14]],'#c7af83','#e4d0a8');
  line(point(0,0,Z),point(1,0,Z),'#826a42',1,[4,3]);
  line(point(.11,Y,Z*.55),point(.55,Y,Z*.55),'#63745a',2);
  line(point(.11,Y,Z*.39),point(.40,Y,Z*.39),'#8a947a',1);
  const a=point(0,Y,0),b=point(1,Y,0),offset=10;
  line([a[0],a[1]+offset],[b[0],b[1]+offset],'#8aa990',1);
  for(const e of [a,b])line([e[0]+2,e[1]+offset-3],[e[0]-2,e[1]+offset+3],'#b1c8ac',1);
}
