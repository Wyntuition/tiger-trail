// Art styles (from crab-adventures-site js/styles.js). The art style is a setting, not baked in:
// the Style menu, ?style=pixel|lowfi|cartoon, or the T key. The choice is saved in the browser.
// Each style names the renderer the scenes use ('smooth' or 'lowres', see kit.js) and an optional
// post pass that runs on the finished frame. Styles change looks only, never rules or hitboxes.
// To add a style: add an entry here. It shows up in the menu and works with ?style=.

const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
let small=null,sx=null;
// Pixel: the whole frame (HUD too) at half size (480x270 for 16:9), 6 levels per colour channel with a light ordered dither,
// then scaled up with hard edges. Smooth light and glow turn into dithered bands.
const LEVELS=5,DITHER=0.45;
function pixelPost(cv,ctx,vw=960,vh=540){
 const W=Math.round(vw/2),H=Math.round(vh/2);
 if(!small){small=document.createElement('canvas');sx=small.getContext('2d',{willReadFrequently:true})}
 if(small.width!==W||small.height!==H){small.width=W;small.height=H}
 sx.imageSmoothingEnabled=true;sx.drawImage(cv,0,0,W,H);
 const img=sx.getImageData(0,0,W,H),d=img.data,step=255/LEVELS;
 for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=4){const t=((BAYER[(y&3)*4+(x&3)]+0.5)/16-0.5)*DITHER;
  for(let c=0;c<3;c++){const v=d[i+c]/step+t;d[i+c]=Math.max(0,Math.min(LEVELS,Math.round(v)))*step}}
 sx.putImageData(img,0,0);
 ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,cv.width,cv.height);ctx.imageSmoothingEnabled=true}

// Text stays sharp in the pixel style: while the scene draws, text calls are recorded instead of drawn,
// then drawn on top after the pixel pass (otherwise 480x270 plus dither makes words unreadable).
const TEXT_PROPS=['font','fillStyle','strokeStyle','lineWidth','lineJoin','textAlign','textBaseline','globalAlpha','shadowColor','shadowBlur'];
function holdText(ctx){const list=[],ff=ctx.fillText,sf=ctx.strokeText;
 const rec=(kind)=>function(t,x,y,mw){const st={};for(const k of TEXT_PROPS)st[k]=ctx[k];list.push({kind,t,x,y,mw,m:ctx.getTransform(),st})};
 ctx.fillText=rec('fill');ctx.strokeText=rec('stroke');
 return()=>{ctx.fillText=ff;ctx.strokeText=sf;ctx.save();
  for(const o of list){ctx.setTransform(o.m);Object.assign(ctx,o.st);
   if(o.kind==='fill'&&o.st.shadowBlur===0&&!list.some(p=>p.kind==='stroke'&&p.t===o.t&&p.x===o.x&&p.y===o.y)){
    // plain text with no outline of its own: add a dark edge so it reads on busy pixels
    ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='rgba(6,20,40,0.8)';ctx.strokeText(o.t,o.x,o.y,o.mw)}
   (o.kind==='fill'?ff:sf).call(ctx,o.t,o.x,o.y,o.mw)}
  ctx.restore()}}

export const STYLES={
 pixel:{label:'Pixel',draw:'lowres',post:pixelPost,pre:holdText},
 lowfi:{label:'HD low-fi',draw:'lowres'},
 cartoon:{label:'Cartoon',draw:'smooth'}
};
// other names people may type in the URL
const ALIAS={hd:'lowfi','hd-lowfi':'lowfi','low-fi':'lowfi',lofi:'lowfi',retro:'pixel','8bit':'pixel',toon:'cartoon'};
export const DEFAULT_STYLE='cartoon';
export function styleKey(s){s=String(s||'').toLowerCase();s=ALIAS[s]||s;return STYLES[s]?s:null}
// for a game that has a look of its own: only these styles are left (styles in js/game.js)
export function keepStyles(list){for(const k of Object.keys(STYLES))if(!list.includes(k))delete STYLES[k]}
export function nextStyle(s){const ks=Object.keys(STYLES);return ks[(ks.indexOf(s)+1)%ks.length]}
