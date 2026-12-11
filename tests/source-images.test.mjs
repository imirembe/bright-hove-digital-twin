import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire,Module} from 'node:module';
import {comeAloneImage,sourceImageFor} from '../lib/source-images.ts';
import {normalizeComeAlone} from '../lib/discovery-feeds.ts';
const require=createRequire(import.meta.url),reviewed=JSON.parse(fs.readFileSync(new URL('../data/map/source-images.json',import.meta.url)));
test('only explicitly licensed publisher covers or exact reviewed occurrences acquire source images',()=>{
 const r=reviewed.images[0],item={id:r.itemId,sourceUrl:r.sourceUrl,startsAt:r.startsAt,title:r.title},image=sourceImageFor(item);assert.equal(image.url,r.localUrl);assert.equal(image.type,'illustration');assert.equal(image.credit,'Come Alone / Meet & Mint');
 assert.equal(sourceImageFor({...item,id:'different',startsAt:'2027-01-10T19:30:00Z'}),null);
 for(const url of ['https://example.com/photo.jpg','javascript:alert(1)','//covers.comealone.app/a.webp','https://covers.comealone.app/m/test.webp?redirect=elsewhere'])assert.equal(comeAloneImage(url,'Test'),null);
 assert.equal(sourceImageFor({...item,id:'unknown',sourceUrl:'https://example.com/event',sourceId:'newsroom',sourceImage:image}),null,'ordinary news or social metadata does not imply permission');
 const source={id:'come-alone',licence:'CC BY 4.0'},event={id:'test',title:'Test',start:'2026-12-12T18:00:00Z',source_url:'https://example.com/event',venue:'Venue',cover_url:r.imageUrl};
 const normalized=normalizeComeAlone({events:[event]},source,[],'2026-12-10T18:00:00Z')[0];assert.equal(sourceImageFor(normalized).originalUrl,r.imageUrl);
});
test('selected source images show their nature, credit and licence without creating blank placeholders',async()=>{
 const {build}=require(require.resolve('esbuild',{paths:[new URL('../node_modules/wrangler',import.meta.url).pathname]})),r=reviewed.images[0],item={id:r.itemId,sourceUrl:r.sourceUrl,startsAt:r.startsAt,title:r.title};
 const result=await build({stdin:{contents:`import React from 'react';import{renderToString}from'react-dom/server';import Image from './components/source-image';export const show=(item,compact=false)=>renderToString(React.createElement(Image,{item,compact}));`,resolveDir:new URL('..',import.meta.url).pathname,loader:'tsx'},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const module=new Module(new URL('../.source-image-test.cjs',import.meta.url).pathname);module.filename=module.id;module.paths=Module._nodeModulePaths(new URL('..',import.meta.url).pathname);module._compile(result.outputFiles[0].text,module.filename);
 const html=module.exports.show(item);assert.match(html,/Illustration/);assert.match(html,/Come Alone \/ Meet &amp; Mint/);assert.match(html,/CC BY 4.0/);assert.match(html,/loading="lazy"/);assert.match(html,/referrerPolicy="no-referrer"/i);assert.match(html,/alt="Cover illustration supplied/);assert.equal(module.exports.show({id:'no-image',title:'No image',sourceUrl:'https://example.com'}),'');
 const gift={id:'the-gift',title:'The Gift',sourceUrl:'https://www.theoldmarket.com/the-gift/',locationName:'The Old Market, Hove'};
 for(const compact of [false,true]){const photo=module.exports.show(gift,compact);assert.match(photo,/old-market-venue.jpg/);assert.match(photo,/Venue photo · 2019/);assert.match(photo,/Hassocks5489/);assert.match(photo,/CC0/);if(compact){assert.match(photo,/cm-source-thumbnail/);assert.match(photo,/loading="eager"/);}}
});
test('The Gift receives the actual Old Market venue photograph and richer duplicate event listings retain their exact licensed cover',()=>{
 const discovery=JSON.parse(fs.readFileSync(new URL('../data/map/discovery.json',import.meta.url))),gift=discovery.items.filter(i=>i.title==='The Gift');assert.ok(gift.length>=5);
 for(const item of gift){const image=sourceImageFor(item);assert.equal(image.scope,'venue');assert.equal(image.type,'photo');assert.equal(image.licence,'CC0');assert.equal(image.capturedAt,'2019-05-05');assert.match(image.alt,/theatre exterior/);}
 assert.equal(sourceImageFor({...gift[0],sourceUrl:'https://example.com/old-market'}),null);assert.equal(sourceImageFor({...gift[0],locationName:'Different venue'}),null);
 const peter=reviewed.images.find(i=>i.title.startsWith('Peter Pan'));assert.ok(peter);const richer={id:'native-programme:peter-pan',sourceId:'native-programme',sourceUrl:peter.sourceUrl,startsAt:new Date(peter.startsAt).toISOString(),title:'Peter Pan',locationName:'Brighton Little Theatre'};assert.equal(sourceImageFor(richer).type,'illustration');
 assert.equal(reviewed.images.length,18);for(const image of reviewed.images){const bytes=fs.readFileSync(new URL('../public'+image.localUrl,import.meta.url));assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');}
});
