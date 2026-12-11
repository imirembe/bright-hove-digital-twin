import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {canRecordInterest,interestKey,markerAttention,sourceAttention,parseInterestSnapshot} from '../lib/map-interest.ts';
import {recordMapInterest,readMapInterest,hashInterestVisitor} from '../lib/map-interest-store.ts';
import {iconSvg,markerShape,iconPaths,markerImageExpression} from '../lib/map-icons.ts';
import {featureForItem} from '../lib/discovery.ts';
import {groupVenueMarkers} from '../lib/map-markers.ts';
import {specificMapSelection} from '../lib/city-selection.ts';
const NOW=new Date('2026-12-10T17:00:00Z'),at=NOW.getTime();
const item={id:'event:one',kind:'event',title:'A local session',summary:'',sourceName:'Organiser',sourceUrl:'https://example.org/event/one',checkedAt:NOW.toISOString(),geometry:{type:'Point',coordinates:[-.14,50.82]},locationName:'Venue',tags:[]};
function database(){const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../drizzle/0000_map_interest.sql',import.meta.url),'utf8'));function prepare(sql,args=[]){return{bind:(...values)=>prepare(sql,values),first:async()=>sqlite.prepare(sql).get(...args)||null,all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>({meta:{changes:sqlite.prepare(sql).run(...args).changes}})};}return{sqlite,prepare,batch:async statements=>{sqlite.exec('BEGIN');try{const result=[];for(const s of statements)result.push(await s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};}
test('source evidence highlights the exact upcoming session and reviewed multi-outlet story, with expiry',()=>{
 const discovery=JSON.parse(fs.readFileSync(new URL('../data/map/discovery.json',import.meta.url))),meditation=discovery.items.find(i=>i.id==='programme:plot22-meditation:2026-12-13T09:30');
 const badge=sourceAttention(meditation,NOW);assert.equal(badge.label,'Popular session');assert.match(badge.reason,/organiser/);assert.equal(sourceAttention(meditation,new Date('2026-12-13T10:31:00Z')),null);assert.equal(sourceAttention({...meditation,id:'next-week'},NOW),null);
 const news=JSON.parse(fs.readFileSync(new URL('../data/map/news.json',import.meta.url))).items.find(i=>i.alternateSourceUrls?.length);
 assert.equal(sourceAttention(news,NOW).label,'Widely reported');assert.match(sourceAttention(news,NOW).reason,/2 news outlets/);
 assert.equal(sourceAttention({...news,alternateSourceUrls:[news.sourceUrl,news.sourceUrl+'?ref=rss','https://news.google.com/search?q=school']},NOW),null);
 assert.equal(sourceAttention(news,new Date('2026-12-19T12:00:00Z')),null);
 assert.equal(sourceAttention({...item,groupCount:30,views:5000},NOW),null,'unverified fields and co-located counts are not popularity');
});
test('visitor badges require five distinct browsers, real scores and fresh aggregate data',()=>{
 const key=interestKey(item),stats={checkedAt:NOW.toISOString(),items:[{key,visitors:5,views:5,saves:2,score:11}]};
 assert.equal(markerAttention(item,stats,NOW).label,'Popular this week');assert.equal(markerAttention(item,{...stats,items:[{key,visitors:1,views:500,saves:20,score:500}]},NOW),null);
 assert.equal(markerAttention(item,stats,new Date(at+300001)),null);assert.equal(canRecordInterest({...item,kind:'alert'}),false);assert.equal(canRecordInterest({...item,serviceType:'bus'}),false);
 assert.ok(parseInterestSnapshot(stats));assert.equal(parseInterestSnapshot({...stats,items:[{key,visitors:5,views:900,saves:2,score:11}]}),null);assert.equal(parseInterestSnapshot({checkedAt:'bad',items:[]}),null);
});
test('badge adds to the existing symbol without changing category and grouped markers keep the clicked highlight first',()=>{
 const attention={kind:'popular',label:'Popular this week',reason:'Recent visitor interest',sourceUrls:[]};
 for(const kind of ['event','activity','meetup','news','cowork','nature']){const ordinary=iconSvg(kind),highlight=iconSvg(kind,64,true);assert.ok(highlight.includes(markerShape(kind)));assert.ok(highlight.includes(iconPaths[kind]));assert.match(highlight,/data-map-badge="popular"/);assert.match(highlight,/width="96"/);assert.match(ordinary,/width="64"/);assert.doesNotMatch(ordinary,/data-map-badge/);}
 assert.ok(JSON.stringify(markerImageExpression).includes('markerBadge'));
 const one=featureForItem(item),two=featureForItem({...item,id:'two'},attention),grouped=groupVenueMarkers([one,two]);assert.equal(grouped.length,1);assert.equal(grouped[0].properties.id,'two');assert.equal(grouped[0].properties.groupCount,2);assert.equal(grouped[0].properties.iconKind,'event');assert.equal(grouped[0].properties.markerBadge,'popular');
 assert.deepEqual(specificMapSelection([grouped[0]],[one,two]).map(f=>f.properties.id),['two',item.id]);
 assert.equal(featureForItem(item).properties.markerBadge,undefined);
});
test('SQLite aggregation deduplicates repeated opens/toggles, weights saves, decays and expires without fake initial counts',async()=>{
 const db=database(),key=interestKey(item),first=await hashInterestVisitor('browser-one');assert.match(first,/^[a-f0-9]{64}$/);assert.notEqual(first,'browser-one');
 assert.deepEqual((await readMapInterest(db,at)).items,[]);
 for(let n=0;n<20;n++){await recordMapInterest(db,key,first,'view',false,at);await recordMapInterest(db,key,first,'save',true,at);}
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM map_interest').get().n,1);assert.deepEqual((await readMapInterest(db,at)).items,[]);
 for(let n=2;n<=5;n++){const hash=await hashInterestVisitor('browser-'+n);await recordMapInterest(db,key,hash,'view',false,at);if(n===2)await recordMapInterest(db,key,hash,'save',true,at);}
 const result=(await readMapInterest(db,at)).items[0];assert.equal(result.visitors,5);assert.equal(result.views,5);assert.equal(result.saves,2);assert.equal(result.score,11);assert.equal('visitor_hash' in result,false);
 assert.deepEqual((await readMapInterest(db,at+3*86400000)).items,[],'old interactions lose weight');
 await recordMapInterest(db,key,first,'save',false,at);assert.deepEqual((await readMapInterest(db,at)).items,[],'unsaving removes its contribution');
 assert.deepEqual((await readMapInterest(db,at+7*86400000+1)).items,[]);
 await recordMapInterest(db,'event:new',first,'view',false,at+8*86400000);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM map_interest').get().n,1,'old rows are purged');db.sqlite.close();
});
test('actual interest route validates same-origin bounded posts and keeps low counts and identifiers private',async()=>{
 const ts=(await import('typescript')).default,db=database();globalThis.__interestTestDb=db;
 let source=fs.readFileSync(new URL('../app/api/map-interest/route.ts',import.meta.url),'utf8').replace('import {env} from "cloudflare:workers";','const env={get MAP_INTEREST(){return globalThis.__interestTestDb}};').replace('from "../../../lib/map-interest"','from '+JSON.stringify(new URL('../lib/map-interest.ts',import.meta.url).href)).replace('from "../../../lib/map-interest-store"','from '+JSON.stringify(new URL('../lib/map-interest-store.ts',import.meta.url).href));
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText,route=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const post=(body,origin='https://city.example')=>route.POST(new Request('https://city.example/api/map-interest',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)}));
 try{
  assert.equal((await post({key:'event:one',visitor:crypto.randomUUID(),action:'view'},'https://other.example')).status,403);
  assert.equal((await post({key:'alert:one',visitor:crypto.randomUUID(),action:'view'})).status,400);assert.equal((await post({key:'event:one',visitor:'bad',action:'view'})).status,400);assert.equal((await post({key:'event:one',visitor:crypto.randomUUID(),action:'save'})).status,400);
  const visitor=crypto.randomUUID();for(let n=0;n<10;n++)assert.equal((await post({key:'event:one',visitor,action:'view',views:100000})).status,200);
  const response=await route.GET(),body=await response.json();assert.deepEqual(body.items,[]);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM map_interest').get().n,1);
  assert.doesNotMatch(JSON.stringify(body),/visitor_hash|viewed_at/);globalThis.__interestTestDb=undefined;assert.equal((await route.GET()).status,503);
 }finally{delete globalThis.__interestTestDb;db.sqlite.close();}
});
