import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameTask,observeElementSize} from '../lib/layout-observer.ts';
function frames(){let n=0;const jobs=new Map();return{request(fn){jobs.set(++n,fn);return n;},cancel(id){jobs.delete(id);},flush(){const batch=[...jobs.values()];jobs.clear();for(const fn of batch)fn();},get size(){return jobs.size;}};}
test('resize-driven layout work waits for the next frame and coalesces duplicate notifications',()=>{
 const clock=frames();let writes=0;const task=createFrameTask(()=>writes++,clock);task.schedule();task.schedule();assert.equal(writes,0);assert.equal(clock.size,1);clock.flush();assert.equal(writes,1);task.schedule();task.cancel();clock.flush();assert.equal(writes,1);task.schedule();assert.equal(clock.size,0);
});
test('map resizing runs only for changed visible dimensions and stops after cleanup',t=>{
 const previous=globalThis.ResizeObserver;let notify,disconnected=false;
 globalThis.ResizeObserver=class{constructor(fn){notify=fn;}observe(){}disconnect(){disconnected=true;}};t.after(()=>{globalThis.ResizeObserver=previous;});
 const clock=frames(),element={clientWidth:390,clientHeight:700};let calls=0;const stop=observeElementSize(element,()=>{calls++;notify();},clock);
 assert.equal(calls,0);clock.flush();assert.equal(calls,1);clock.flush();assert.equal(calls,1,'a resize notification caused by map.resize settles when dimensions match');
 element.clientWidth=400;notify();notify();clock.flush();assert.equal(calls,2);element.clientHeight=0;notify();clock.flush();assert.equal(calls,2);element.clientHeight=600;notify();stop();clock.flush();assert.equal(calls,2);assert.equal(disconnected,true);
});
