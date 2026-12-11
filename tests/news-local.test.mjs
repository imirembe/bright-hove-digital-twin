import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalNewsUrl,combineNews,deduplicateNews,gdeltSeenDate,isLocalNews,newsTimingLabel,normalizeGdeltNews,selectNewsWindow,hasVerifiedNewsPoint,mapNewsToVerifiedPlace,mappedNews,selectMappedNewsWindow} from '../lib/local-news.ts';
import fs from 'node:fs';
const NOW='2026-12-10T14:00:00Z';
const article=(title,url='https://www.theargus.co.uk/news/1.brighton-local-report/',seendate='20261210T110000Z')=>({title,url,seendate,domain:new URL(url).hostname,sourcecountry:'United Kingdom'});
const item=(date,id='one')=>({id,kind:'news',title:'Royal Pavilion update in Brighton',summary:'',sourceName:'Source',sourceId:'test',sourceUrl:'https://example.co.uk/'+id,checkedAt:NOW,publishedAt:date,geometry:null,locationName:'Brighton & Hove',tags:[]});
test('only explicit verified named subjects are mapped; broad Hove school, city policy and foreign places have no pin',()=>{
 const result=normalizeGdeltNews({articles:[article('Hove school closes after water outage'),article('Royal Pavilion restoration in Brighton','https://bbc.co.uk/news/articles/123')]},NOW);
 assert.equal(result.length,1);assert.equal(result[0].publishedAt,null);assert.equal(result[0].discoveredAt,'2026-12-10T11:00:00Z');assert.ok(hasVerifiedNewsPoint(result[0]));assert.equal(result[0].newsPlaceId,'royal-pavilion');assert.match(newsTimingLabel(result[0],new Date(NOW)),/^Discovered 11:00/);
 assert.equal(gdeltSeenDate('not a date'),null);assert.equal(gdeltSeenDate('20260230T110000Z'),null);assert.equal(newsTimingLabel(item('2026-12-10'),new Date(NOW)),'Published 10 Dec');
 assert.equal(mappedNews([{...item(NOW),title:'Brighton receives climate leadership recognition'}]).length,0);
});
test('news selection rejects football-only and foreign Brighton matches while keeping civic infrastructure',()=>{
 assert.equal(isLocalNews('Brighton defeated by Arsenal','https://www.bbc.co.uk/sport/football/123','United Kingdom'),false);
 assert.equal(isLocalNews('Brighton & Hove Albion transfer news','https://example.co.uk/football/123','United Kingdom'),false);
 assert.equal(isLocalNews('Consultation opens on Brighton football stadium','https://www.bbc.co.uk/news/articles/123','United Kingdom'),true);
 assert.equal(isLocalNews('Brighton beach in Brooklyn is busy','https://www.bbc.co.uk/news/articles/123','United Kingdom'),false);
 assert.equal(isLocalNews('New Brighton Floral Pavilion show','https://example.co.uk/news/new-brighton','United Kingdom'),false);
 assert.equal(isLocalNews('Brighton Australia opens new station','https://www.bbc.co.uk/news/articles/123','United Kingdom'),false);
 assert.equal(normalizeGdeltNews({articles:[article('Royal Pavilion report in Brighton',undefined,'20261211T110000Z')]},NOW).length,0);
});
test('canonical links and reviewed alternate sources prevent duplicates while preserving source dates',()=>{
 const source=item('2026-12-09T10:00:00Z');source.sourceUrl='https://www.theargus.co.uk/news/1.brighton-local-report/?ref=rss';source.newsCollectionMode='manual-review';source.alternateSourceUrls=['https://bbc.co.uk/news/articles/123'];
 const indexed=normalizeGdeltNews({articles:[article('Royal Pavilion restoration in Brighton','https://bbc.co.uk/news/articles/123')]},NOW)[0];
 const result=deduplicateNews([source,indexed]);assert.equal(result.length,1);assert.equal(result[0].publishedAt,'2026-12-09T10:00:00Z');
 assert.equal(canonicalNewsUrl('https://x.co.uk/a?utm_campaign=a&story=2&ref=rss#test'),'https://x.co.uk/a?story=2');assert.equal(canonicalNewsUrl('javascript:alert(1)'),null);
 const reviewed={...source,sourceUrl:'https://news.google.com/rss/articles/story',publisherUrl:'https://bbc.co.uk',publishedAt:'2026-12-10T11:00:00Z',newsOriginalTitle:indexed.title};assert.equal(deduplicateNews([reviewed,indexed]).length,1);
});
test('empty Today widens only to older mapped reports and never changes their dates',()=>{
 const old=item('2026-12-09T10:00:00Z'),selection=selectMappedNewsWindow([old,{...item(NOW,'broad'),title:'New citywide climate plan'}],'today',new Date(NOW));assert.equal(selection.fallback,true);assert.match(selection.label,/Recent mapped reports/);assert.equal(selection.items.length,1);assert.equal(selection.items[0].publishedAt,old.publishedAt);
 const today=selectNewsWindow([old,item('2026-12-10T09:00:00Z','two')],'today',new Date(NOW));assert.equal(today.items.length,1);assert.equal(today.fallback,false);assert.equal(selectNewsWindow([old],'week',new Date(NOW)).label,'Latest 7 days');
});
test('ambiguous subjects, partial names, fabricated coordinates and publisher locations fail closed',()=>{
 assert.equal(mapNewsToVerifiedPlace({...item(NOW),title:'Royal Pavilion and the Prince Albert reports'}).geometry,null);
 assert.equal(mapNewsToVerifiedPlace({...item(NOW),title:'Royal Pavilion Road in another city',sourceUrl:'https://example.com/a'}).geometry,null);
 assert.equal(mapNewsToVerifiedPlace({...item(NOW),title:'Hove Park School receives award',sourceUrl:'https://www.theargus.co.uk/a'}).geometry,null);
 assert.equal(mapNewsToVerifiedPlace({...item(NOW),title:'Royal Pavilions to receive grants'}).geometry,null);
 assert.equal(hasVerifiedNewsPoint({...item(NOW),geometry:{type:'Point',coordinates:[0,0]},newsLocationVerified:true,locationSourceUrl:'https://example.com'}),false);
 assert.equal(hasVerifiedNewsPoint({...item(NOW),geometry:{type:'Point',coordinates:[-.14,50.82]},locationSourceUrl:'https://example.com'}),false);
});
test('specific verified sites can be evidenced by the original article slug without using RSS body text or query strings',()=>{
 const story={...item(NOW),title:'Christmas tree lights up the city',publisherUrl:'https://www.theargus.co.uk/',sourceUrl:'https://www.theargus.co.uk/news/123.christmas-tree-churchill-square-brighton/'};
 const mapped=mapNewsToVerifiedPlace(story);assert.ok(hasVerifiedNewsPoint(mapped));assert.equal(mapped.newsPlaceId,'churchill-square');assert.match(mapped.locationSourceUrl,/visitbrighton/);
 const pub=mapNewsToVerifiedPlace({...story,title:'Brighton North Star pub celebrates opening',sourceUrl:'https://www.theargus.co.uk/news/124/'});assert.equal(pub.newsPlaceId,'north-star-pub');
 assert.equal(mapNewsToVerifiedPlace({...story,sourceUrl:'https://www.theargus.co.uk/news/125.brighton-royal-pavilion-and-churchill-square/'}).geometry,null,'two sites do not get an arbitrary pin');
 assert.equal(mapNewsToVerifiedPlace({...story,title:'Brighton news update',sourceUrl:'https://www.theargus.co.uk/news/126/?venue=churchill-square'}).geometry,null,'query parameters are not location evidence');
});
test('failed refresh retains verified locations and source check dates; manual Google dates remain attributed',()=>{
 const seed=JSON.parse(fs.readFileSync(new URL('../data/map/news.json',import.meta.url),'utf8')),result=combineNews([],seed,'2026-12-10T15:00:00Z','Index delayed');assert.equal(result.items.length,7);assert.equal(result.mode,'partial');assert.equal(result.items[0].checkedAt,seed.items[0].checkedAt);assert.ok(result.items.every(hasVerifiedNewsPoint));
 assert.equal(result.sources.find(s=>s.id==='gdelt-local-news').checkedAt,null);const today=selectMappedNewsWindow(result.items,'today',new Date(NOW));assert.equal(today.items.length,6);assert.equal(today.items.filter(hasVerifiedNewsPoint).length,6);
 const google=seed.items.find(i=>i.sourceId==='google-news-reviewed');assert.match(newsTimingLabel(google,new Date(NOW)),/^Feed date/);assert.equal(seed.sources.find(s=>s.id==='google-news-reviewed').status,'restricted');
});
