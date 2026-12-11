import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import fs from 'node:fs';
import {sourceImageFor} from '../lib/source-images.ts';
const require=createRequire(import.meta.url);
const school={id:'school-closure',kind:'news',title:'Hove school closes following loss of water supply',sourceUrl:'https://www.theargus.co.uk/news/26805125.one-citys-largest-schools-forced-close-major-water-outage/',locationName:'Blatchington Mill School, Hove',geometry:{type:'Point',coordinates:[-0.1825657338059771,50.84514385]}};
test('news images match the verified named location and point, independent of publisher, without inventing an incident photo',()=>{
 const image=sourceImageFor(school);assert.equal(image.scope,'location');assert.equal(image.type,'photo');assert.equal(image.capturedAt,'2009-01-18');assert.equal(image.credit,'Simon Carey / Geograph');assert.equal(image.licence,'CC BY-SA 2.0');
 assert.ok(sourceImageFor({...school,sourceUrl:'https://another-publisher.example/verified-story'}));
 assert.equal(sourceImageFor({...school,geometry:null}),null);assert.equal(sourceImageFor({...school,geometry:{type:'Point',coordinates:[-0.14,50.82]}}),null);assert.equal(sourceImageFor({...school,locationName:'A different school'}),null);
 assert.equal(fs.readFileSync(new URL('../public'+image.url,import.meta.url)).subarray(0,2).toString('hex'),'ffd8');
});
test('the actual news card renders its photo in both compact and expanded views, with credit and swipe navigation controls',async()=>{
 const {build}=require(require.resolve('esbuild',{paths:[new URL('../node_modules/wrangler',import.meta.url).pathname]}));
 const entry=`import React from 'react';import{renderToString}from'react-dom/server';import Card,{SelectionPeek}from'./components/map-selection-card';import Image from './components/source-image';export const show=item=>renderToString(React.createElement(Card,{category:'News',selectionId:item.id,onNavigate:()=>{},preview:React.createElement(SelectionPeek,{item,timeLabel:'Published09:05'}),saved:false,onClose:()=>{},onInset:()=>{}},React.createElement(Image,{item})));`;
 const result=await build({stdin:{contents:entry,resolveDir:new URL('..',import.meta.url).pathname,loader:'tsx'},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const module=new Module(new URL('../.news-images-test.cjs',import.meta.url).pathname);module.filename=module.id;module.paths=Module._nodeModulePaths(new URL('..',import.meta.url).pathname);module._compile(result.outputFiles[0].text,module.filename);
 const html=module.exports.show(school);assert.equal((html.match(/<img /g)||[]).length,2);assert.match(html,/cm-source-thumbnail/);assert.match(html,/Location photo · 2009/);assert.match(html,/Simon Carey/);assert.match(html,/CC BY-SA 2.0/);assert.match(html,/blatchington-mill-school.jpg/);assert.match(html,/Swipe left for the next result/);assert.match(html,/aria-keyshortcuts="ArrowLeft ArrowRight"/);
});
