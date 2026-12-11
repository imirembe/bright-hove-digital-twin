import test from 'node:test';
import assert from 'node:assert/strict';
import {collapseMapAttribution,installAttributionCollapse} from '../lib/map-attribution.ts';
function mapStub(){
 let expanded=true,clicks=0;const events=new Map(),listeners=new Set();
 const button={click(){expanded=!expanded;clicks++;for(const fn of listeners)fn();},addEventListener(_,fn){listeners.add(fn);},removeEventListener(_,fn){listeners.delete(fn);}};
 const control={classList:{contains(){return expanded;}},querySelector(){return button;}};
 return {get expanded(){return expanded;},get clicks(){return clicks;},button,events,listeners,getContainer(){return {querySelector(selector){return selector.endsWith('-button')?button:control;}};},on(type,fn){events.set(type,fn);},off(type,fn){if(events.get(type)===fn)events.delete(type);}};
}
test('credits collapse after five seconds and remain available to reopen',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const map=mapStub(),dispose=installAttributionCollapse(map);
 t.mock.timers.tick(4999);assert.equal(map.expanded,true);t.mock.timers.tick(1);assert.equal(map.expanded,false);
 map.button.click();assert.equal(map.expanded,true);t.mock.timers.tick(10000);assert.equal(map.expanded,true);dispose();assert.equal(map.events.size,0);assert.equal(map.listeners.size,0);
});
test('manual opening cancels the initial timeout, while map interaction still dismisses credits',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const map=mapStub(),dispose=installAttributionCollapse(map);
 map.button.click();map.button.click();t.mock.timers.tick(6000);assert.equal(map.expanded,true);
 map.events.get('dragstart')();assert.equal(map.expanded,false);const before=map.clicks;collapseMapAttribution(map.getContainer());assert.equal(map.clicks,before);dispose();
});
