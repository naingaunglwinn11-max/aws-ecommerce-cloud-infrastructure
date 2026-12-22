// Pure camera math. The same virtual timeline drives the viewBox; no extra RAF.
export const HOME={x:0,y:0,w:1100,h:700};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function targetBox(bounds,home=HOME){
 if(!bounds.length)return {...home};
 const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y)),r=Math.max(...bounds.map(b=>b.x+b.width)),b=Math.max(...bounds.map(b=>b.y+b.height));
 const ratio=home.w/home.h; const w=clamp(Math.max(r-x+200,(b-y+180)*ratio),home===HOME?650:home.w*.62,home.w),h=w/ratio;
 return {x:clamp((x+r-w)/2,0,home.w-w),y:clamp((y+b-h)/2,0,home.h-h),w,h};
}
export function interpolateBox(from,to,f,reduced=false){const t=reduced?1:clamp(f*2,0,1),ease=t*t*(3-2*t);return Object.fromEntries(Object.keys(HOME).map(k=>[k,from[k]+(to[k]-from[k])*ease]));}
