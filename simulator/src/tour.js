import {scenes} from './scenarios.js';
import {moreScenes} from './extended.js';
// Synthetic guided tours; never start until explicitly requested.
export const tours={overview:{title:'Architecture overview',chapters:[['access','dynamic'],['checkout','accepted'],['orders','success'],['scale','spike'],['disaster','snapshot']]},technical:{title:'Full technical walkthrough',chapters:[['access','dynamic'],['product','miss'],['auth','valid'],['checkout','accepted'],['orders','success'],['failure','unknown'],['scale','spike'],['security','finding'],['az','failover'],['release','rollback'],['observe','canaryFail'],['disaster','snapshot']]}};
tours.complete={title:'Complete coverage · all variants',chapters:Object.entries({...scenes,...moreScenes}).flatMap(([id,d])=>Object.keys(d.variants).map(branch=>[id,branch]))};
export class Tour {
  constructor({open,play,notify=()=>{},schedule=(fn,ms)=>globalThis.setTimeout(fn,ms),unschedule=id=>globalThis.clearTimeout(id),delay=1200}){Object.assign(this,{open,play,notify,schedule,unschedule,delay});this.generation=0;this.status='idle';this.timer=null;this.index=0;this.id=null;}
  get active(){return ['running','waiting','held'].includes(this.status)}
  snapshot(){return {id:this.id,index:this.index,count:this.id?tours[this.id].chapters.length:0,status:this.status,active:this.active}}
  update(){this.notify(this.snapshot())}
  clear(){this.generation++;if(this.timer!==null)this.unschedule(this.timer);this.timer=null;}
  start(id){if(!tours[id])throw Error('Unknown tour');this.clear();this.id=id;this.index=0;this.enter();}
  enter(){this.status='running';this.update();this.open(...tours[this.id].chapters[this.index]);this.play();}
  complete(){if(this.status!=='running')return;if(this.index===tours[this.id].chapters.length-1){this.status='complete';this.update();return;}this.status='waiting';this.arm();}
  arm(){this.clear();const token=this.generation;this.status='waiting';this.update();this.timer=this.schedule(()=>{if(token!==this.generation||this.status!=='waiting')return;this.timer=null;this.index++;this.enter();},this.delay);}
  hold(){if(this.status!=='waiting')return false;this.clear();this.status='held';this.update();return true;}
  resume(){if(this.status!=='held')return false;this.arm();return true;}
  stop(){this.clear();this.status='idle';this.id=null;this.index=0;this.update();}
}
