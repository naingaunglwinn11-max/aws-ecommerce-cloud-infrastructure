// Presentation seconds only; virtual scenario positions and state indices stay fixed.
export const VIRTUAL_STEP=1.6;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function profile(length,tone='request'){
  if(!Number.isFinite(length)||length<0)throw Error('Invalid path length');
  const travel=clamp(length/185,2.0,3.8);
  const hold=['reject','warning','retry','success'].includes(tone)?.85:.55;
  return {travel,hold,total:travel+hold};
}
export function packetProgress(fraction,p){
  return p?clamp(fraction*p.total/p.travel,0,1):clamp(fraction,0,1);
}
// Consume presentation-clock seconds while preserving normalized virtual step boundaries.
export function advance(pos,seconds,profiles,count,unit=VIRTUAL_STEP){
 const end=count*unit;
 let remaining=Math.max(0,seconds), cursor=clamp(pos,0,end);
 while(remaining>1e-9&&cursor<end-1e-9){
   const i=Math.min(count-1,Math.floor(cursor/unit+1e-8)),edge=(i+1)*unit;
   const rate=unit/(profiles[i]?.total??unit), needed=Math.max(0,(edge-cursor)/rate);
   if(remaining>=needed-1e-9){cursor=edge;remaining=Math.max(0,remaining-needed);}
   else{cursor+=remaining*rate;remaining=0;}
 }
 return end-cursor<1e-8?end:cursor;
}
