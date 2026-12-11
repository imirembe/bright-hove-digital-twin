import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {collectNewsRss,parseNewsRss,personalReaderMode,rssEnabled,rssSubscriptions,visibleRssItems} from '../lib/news-rss.ts';
import {hasVerifiedNewsPoint,newsTimingLabel} from '../lib/local-news.ts';
import {feedsOpml} from '../lib/feed-subscriptions.ts';
const NOW='2026-12-10T15:30:00Z';
const source={id:'public-test-rss',title:'Local publisher',siteUrl:'https://www.theargus.co.uk/',feedUrl:'https://www.theargus.co.uk/news/rss/',scope:'Local reporting',usage:'public-metadata',termsUrl:'https://www.theargus.co.uk/rss/',evidence:'Test fixture',lastPublishedAt:null,itemCount:0,checkedAt:NOW,enabled:true};
const rss=`<?xml version="1.0"?><rss version="2.0"><channel><title>Channel</title><lastBuildDate>Thu, 10 Dec 2026 15:20:00 GMT</lastBuildDate><item><title><![CDATA[Brighton Royal Pavilion &amp; its restoration]]></title><link>https://www.theargus.co.uk/news/1/?ref=rss</link><pubDate>Thu, 10 Dec 2026 15:00:00 +0000</pubDate><description>ARTICLE BODY MUST NOT BE COPIED</description><enclosure url="https://example.org/photo.jpg"/></item><item><title>Brighton citywide finance</title><link>https://www.theargus.co.uk/news/2/</link><pubDate>Thu, 10 Dec 2026 15:01:00 GMT</pubDate></item><item><title>Brighton Royal Pavilion old article</title><link>https://www.theargus.co.uk/news/3/</link></item></channel></rss>`;
test('RSS uses original item dates and factual headline/link fields, with no channel-date substitution or article bodies',()=>{
 const r=parseNewsRss(rss,source,NOW);assert.equal(r.readItems,3);assert.equal(r.items.length,3);assert.equal(r.items[0].title,'Brighton Royal Pavilion & its restoration');assert.equal(r.items[0].publishedAt,'2026-12-10T15:00:00.000Z');assert.equal(r.items[2].publishedAt,null);assert.match(newsTimingLabel(r.items[0],new Date(NOW)),/^Feed date 15:00/);assert.doesNotMatch(JSON.stringify(r),/ARTICLE BODY|photo.jpg/);
});
test('Atom selects alternate article links; missing, foreign and future links/dates fail closed',()=>{
 const atom=`<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Royal Pavilion</title><link rel="self" href="https://www.theargus.co.uk/feed/item"/><link rel="alternate" href="/news/atom/"/><published>2026-12-10T10:00:00Z</published></entry><entry><title>Missing link</title></entry><entry><title>Foreign link</title><link href="https://evil.example/"/></entry><entry><title>Future</title><link href="/future"/><published>2027-01-01T10:00:00Z</published></entry></feed>`;
 const r=parseNewsRss(atom,source,NOW);assert.equal(r.items.length,1);assert.equal(r.items[0].sourceUrl,'https://www.theargus.co.uk/news/atom/');assert.equal(r.items[0].publishedAt,'2026-12-10T10:00:00.000Z');
 for(const bad of ['<html>not XML</html>','<rss><channel>','<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss></rss>'])assert.throws(()=>parseNewsRss(bad,source,NOW));
});
test('personal reader mode is exact loopback only and never authorises restricted or disabled feeds',()=>{
 for(const url of ['http://localhost:5173','http://127.0.0.1:5173','http://[::1]:5173'])assert.ok(personalReaderMode(url));
 for(const url of ['https://localhost.evil.org','https://example.org/?host=localhost','https://brighton.example','bad'])assert.equal(personalReaderMode(url),false);
 assert.equal(rssEnabled({...source,usage:'personal-reader'},false),false);assert.equal(rssEnabled({...source,usage:'personal-reader'},true),true);assert.equal(rssEnabled({...source,usage:'permission-needed'},true),false);assert.equal(rssEnabled({...source,enabled:false},true),false);assert.equal(rssEnabled({...source,kind:'events'},true),false);
 assert.equal(visibleRssItems([{rssUsage:'personal-reader'},{rssUsage:'public-metadata'}],false).length,1);
});
test('collector polls permitted sources, retains only verified places, and public mode never requests personal feeds',async()=>{
 const calls=[],feeds=[source,{...source,id:'personal-test-rss',usage:'personal-reader'},{...source,id:'restricted-test-rss',usage:'permission-needed'}];
 const fetcher=async url=>{calls.push(url);return new Response(rss,{headers:{'Content-Type':'application/rss+xml','Cache-Control':'max-age=3900'}});};
 const publicResult=await collectNewsRss(feeds,false,NOW,fetcher);assert.equal(calls.length,1);assert.equal(publicResult.enabledFeeds,1);assert.ok(publicResult.items.every(hasVerifiedNewsPoint));assert.equal(publicResult.items.length,2);assert.equal(publicResult.sources.find(s=>s.id==='personal-test-rss').status,'manual');
 const personal=await collectNewsRss(feeds,true,NOW,fetcher);assert.equal(calls.length,2,'public source was cached through its upstream TTL');assert.equal(personal.enabledFeeds,2);assert.ok(personal.items.every(hasVerifiedNewsPoint));
 const again=await collectNewsRss(feeds,false,NOW,fetcher);assert.equal(calls.length,2);assert.ok(again.items.every(i=>i.rssUsage!=='personal-reader'));
});
test('registry records working feed endpoints and OPML excludes HTML impostors without implying ingestion permission',()=>{
 const registry=JSON.parse(fs.readFileSync(new URL('../data/map/rss-feeds.json',import.meta.url))).sources;
 assert.ok(registry.length>=12);assert.equal(registry.find(s=>s.id==='argus-local-rss').usage,'personal-reader');assert.equal(registry.find(s=>s.id==='argus-local-rss').minimumCacheSeconds,3900);assert.equal(registry.find(s=>s.id==='brighton-hove-news-rss').usage,'permission-needed');assert.equal(registry.find(s=>s.id==='sussex-its-rss').usage,'public-metadata');
 const opml=feedsOpml(rssSubscriptions(registry));assert.match(opml,/studentnewsandevents\/feed/);assert.match(opml,/theargus.co.uk\/news\/rss/);assert.doesNotMatch(opml,/brightonjournal.co.uk\/feed/);
});

test('news API keeps local-reader responses private and public caches separate even when the news index fails',async()=>{
 const ts=(await import('typescript')).default;
 const seed=JSON.parse(fs.readFileSync(new URL('../data/map/news.json',import.meta.url)));
 const registry=JSON.parse(fs.readFileSync(new URL('../data/map/rss-feeds.json',import.meta.url)));
 let sourceText=fs.readFileSync(new URL('../app/api/news/route.ts',import.meta.url),'utf8');
 sourceText=sourceText.replace('import saved from "../../../data/map/news.json";',`const saved=${JSON.stringify(seed)};`).replace('import registry from "../../../data/map/rss-feeds.json";',`const registry=${JSON.stringify(registry)};`).replace('from "../../../lib/local-news"','from '+JSON.stringify(new URL('../lib/local-news.ts',import.meta.url).href)).replace('from "../../../lib/news-rss"','from '+JSON.stringify(new URL('../lib/news-rss.ts',import.meta.url).href));
 const javascript=ts.transpileModule(sourceText,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const calls=[],original=globalThis.fetch,oldCaches=globalThis.caches,edgeWrites=[];
 globalThis.caches={default:{match:async()=>undefined,put:async(key,response)=>edgeWrites.push({key,body:await response.json()})}};
 globalThis.fetch=async url=>{
  calls.push(String(url));if(String(url).includes('api.gdeltproject.org'))return new Response('rate limited',{status:429});
  const feed=registry.sources.find(f=>f.feedUrl===String(url));assert.ok(feed);
  return new Response(`<rss><channel><item><title>Brighton and Hove Royal Pavilion update</title><link>${feed.siteUrl.replace(/\/$/,'')}/news/royal-pavilion-test/</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,{headers:{'Content-Type':'application/rss+xml'}});
 };
 try{
  const route=await import('data:text/javascript;base64,'+Buffer.from(javascript).toString('base64'));
  const localResponse=await route.GET(new Request('http://127.0.0.1:5173/api/news')),local=await localResponse.json();
  assert.equal(local.rss.mode,'local-reader');assert.match(localResponse.headers.get('cache-control'),/^private/);assert.equal(edgeWrites.length,0);
  assert.ok(local.items.some(i=>i.rssUsage==='personal-reader'));assert.equal(local.mode,'partial');assert.ok(local.items.every(hasVerifiedNewsPoint));
  const localOnly=registry.sources.filter(f=>rssEnabled(f,true)&&!rssEnabled(f,false));assert.ok(localOnly.every(f=>calls.includes(f.feedUrl)));
  calls.length=0;
  const publicResponse=await route.GET(new Request('https://city.example/api/news?localhost=1')),publicResult=await publicResponse.json();
  assert.equal(publicResult.rss.mode,'public');assert.match(publicResponse.headers.get('cache-control'),/^public/);
  assert.ok(publicResult.items.every(i=>i.rssUsage!=='personal-reader'));assert.ok(localOnly.every(f=>!calls.includes(f.feedUrl)));
  assert.ok(publicResult.items.some(i=>i.rssUsage==='public-metadata'),'a failed index does not block working RSS');
  assert.equal(edgeWrites.length,1);assert.ok(edgeWrites[0].body.items.every(i=>i.rssUsage!=='personal-reader'));
  assert.ok(registry.sources.filter(f=>f.usage==='permission-needed').every(f=>!calls.includes(f.feedUrl)));
 }finally{globalThis.fetch=original;globalThis.caches=oldCaches;}
});
