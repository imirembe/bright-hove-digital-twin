import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {sheetAfterGesture,selectionSwipeOffset,selectionPanOffset,selectionTimeLabel} from '../lib/mobile-map.ts';
const require=createRequire(import.meta.url);
test('mobile sheets expand with an upward gesture and collapse with a downward gesture, ignoring jitter and horizontal pans',()=>{
 assert.equal(sheetAfterGesture('peek',3,-70),'expanded');assert.equal(sheetAfterGesture('expanded',2,70),'peek');
 assert.equal(sheetAfterGesture('peek',2,-10),'peek');assert.equal(sheetAfterGesture('expanded',90,45),'expanded');assert.equal(sheetAfterGesture('expanded',NaN,100),'expanded');
});
test('left swipes advance results and right swipes go back, while vertical scrolling and diagonal drags do not navigate',()=>{
 assert.equal(selectionSwipeOffset(-90,10),1);assert.equal(selectionSwipeOffset(90,10),-1);
 for(const [x,y]of [[20,0],[0,90],[60,100],[80,60],[NaN,0],[0,Infinity]])assert.equal(selectionSwipeOffset(x,y),0);
 assert.equal(sheetAfterGesture('expanded',-90,10),'expanded');
});
test('a selected pin is moved only far enough to clear the actual bottom card and toolbar',()=>{
 assert.deepEqual(selectionPanOffset({x:195,y:700},390,784,170,210),[0,142]);
 assert.equal(selectionPanOffset({x:195,y:400},390,784,170,210),null);
 assert.deepEqual(selectionPanOffset({x:195,y:150},390,784,170,210),[0,-32]);
 assert.deepEqual(selectionPanOffset({x:10,y:700},390,784,170,210),[-14,142]);
 assert.equal(selectionPanOffset({x:195,y:700},390,784,170,0),null,'desktop cards never shift the map');
 assert.equal(selectionPanOffset({x:150,y:200},320,330,190,150),null,'impossible/short viewports do not trigger wild camera moves');
});
test('compact and expanded summaries share the same source timing labels',()=>{
 const now=new Date('2026-12-10T13:00:00Z');
 assert.equal(selectionTimeLabel({serviceType:'bus',observedAt:'2026-12-10T12:59:00Z'},now,'2026-12-10'),'Position observed 12:59');
 assert.equal(selectionTimeLabel({kind:'news',publishedAt:'2026-12-10T09:00:00Z',newsDateKind:'feed-date'},now,'2026-12-10'),'Feed date 09:00');
 assert.equal(selectionTimeLabel({serviceType:'swim'},now,'2026-12-10'),'Beach conditions');
});
test('selection card starts compact with accessible expand/save/close controls and useful bus information',async()=>{
 const {build}=require(require.resolve('esbuild',{paths:[new URL('../node_modules/wrangler',import.meta.url).pathname]}));
 const entry=`import React from 'react';import{renderToString}from'react-dom/server';import Card,{SelectionPeek}from'./components/map-selection-card';
 export function card(){const item={title:'Bus 700',serviceType:'bus',destination:'Worthing',bearing:270,locationName:'Old Steine'};return renderToString(React.createElement(Card,{category:React.createElement('span',{className:'cm-detail-category'},'Bus position'),preview:React.createElement(SelectionPeek,{item,timeLabel:'Position observed 13:00'}),saved:false,onSave:()=>{},onClose:()=>{},onInset:()=>{}},React.createElement('div',{className:'cm-detail-scroll'},'Full route details')));}`;
 const result=await build({stdin:{contents:entry,resolveDir:new URL('..',import.meta.url).pathname,loader:'tsx'},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const module=new Module(new URL('../.mobile-map-test.cjs',import.meta.url).pathname);module.filename=module.id;module.paths=Module._nodeModulePaths(new URL('..',import.meta.url).pathname);module._compile(result.outputFiles[0].text,module.filename);
 const html=module.exports.card().replace(/<!--.*?-->/g,'');assert.match(html,/cm-selection-card is-peek/);assert.match(html,/aria-expanded="false"/);assert.match(html,/aria-controls="selected-result-detail"/);assert.match(html,/Expand details/);assert.match(html,/Save this result/);assert.match(html,/Close result/);assert.match(html,/Bus 700/);assert.match(html,/Towards/);assert.match(html,/Worthing/);assert.match(html,/>W</);assert.match(html,/Position observed 13:00/);assert.doesNotMatch(html,/aria-modal|role="dialog"/);
});
