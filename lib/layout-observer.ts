export type FrameScheduler={request:(callback:()=>void)=>number;cancel:(id:number)=>void};
const browserFrames:FrameScheduler={request:callback=>requestAnimationFrame(callback),cancel:id=>cancelAnimationFrame(id)};
/** Coalesce layout work outside the ResizeObserver delivery cycle. */
export function createFrameTask(callback:()=>void,scheduler:FrameScheduler=browserFrames){
 let frame:number|null=null,disposed=false;
 return {schedule(){if(disposed||frame!==null)return;frame=scheduler.request(()=>{frame=null;if(!disposed)callback();});},cancel(){disposed=true;if(frame!==null)scheduler.cancel(frame);frame=null;}};
}
/** Ignore duplicate dimensions and never mutate map layout inside observer delivery. */
export function observeElementSize(element:HTMLElement,onChange:()=>void,scheduler:FrameScheduler=browserFrames):()=>void{
 let width=-1,height=-1;
 const task=createFrameTask(()=>{const w=element.clientWidth,h=element.clientHeight;if(w<=0||h<=0||w===width&&h===height)return;width=w;height=h;onChange();},scheduler);
 const observer=new ResizeObserver(task.schedule);observer.observe(element);task.schedule();
 return()=>{observer.disconnect();task.cancel();};
}
