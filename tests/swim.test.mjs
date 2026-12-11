import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeWaterQuality, normalizeWeather, normalizeMarine, normalizeEaCollection,
  isLocalSwimRequest, eaDateTime, bathingSeason, withSwimAdvice, datedSwimFallback,
} from '../lib/swim.ts';
const saved=JSON.parse(fs.readFileSync(new URL('../data/map/swim.json',import.meta.url),'utf8'));
const checked='2026-07-01T12:00:00Z';
const quality=(risk='normal',expires='2026-07-02T08:29:00')=>({
 latestComplianceAssessment:{_about:'https://environment.data.gov.uk/data/bathing-water-quality/compliance-rBWD/point/14950/year/2025',complianceClassification:{name:{_value:'Excellent'}}},
 latestSampleAssessment:'https://environment.data.gov.uk/data/bathing-water-quality/in-season/sample/point/14950/date/20260625/time/111600/recordDate/20260625',
 latestRiskPrediction:{riskLevel:{_about:'http://environment.data.gov.uk/def/bwq-stp/'+risk},expiresAt:{_value:expires},predictedAt:{_value:'2026-07-01T08:30:00'},prfOriginType:'NON_PRF_SITE'},
});
const weather=()=>({properties:{meta:{updated_at:'2026-07-01T10:00:00Z',units:{wind_speed:'m/s',wind_from_direction:'degrees',air_temperature:'celsius'}},timeseries:[{time:'2026-07-01T12:00:00Z',data:{instant:{details:{wind_speed:10,wind_from_direction:270,air_temperature:20}}}}]}});

test('historical excellent water quality never turns an expired/out-of-season notice into permission',()=>{
 const data=quality('normal','2026-10-02T08:29:00');
 const result=normalizeWaterQuality(data,'2026-12-10T12:00:00Z','official');
 assert.equal(result.status,'out-of-season'); assert.equal(result.annualClass,'Excellent'); assert.equal(result.annualYear,2025);
 assert.equal(result.lastSampleAt,'2026-06-25T10:16:00.000Z');
 assert.equal(result.riskExpiresAt,'2026-10-02T07:29:00.000Z');
 assert.doesNotMatch(result.reason,/safe|clean|low risk/i);
});
test('current non-PRF normal record means no issued incident warning, never a pollution forecast',()=>{
 const result=normalizeWaterQuality(quality(),checked,'official');
 assert.equal(result.status,'no-warning-issued'); assert.equal(result.riskOrigin,'NON_PRF_SITE');
 assert.match(result.reason,/incident warning/); assert.doesNotMatch(result.reason,/safe|forecast|low risk/i);
});
test('current increased-risk advice takes precedence, expired and future notices do not',()=>{
 assert.equal(normalizeWaterQuality(quality('increased'),checked,'official').status,'warning');
 assert.equal(normalizeWaterQuality(quality('increased','2026-07-01T09:00:00'),checked,'official').status,'unavailable');
 const future=quality('increased');future.latestRiskPrediction.predictedAt._value='2026-07-02T08:30:00';
 assert.equal(normalizeWaterQuality(future,checked,'official').status,'unavailable');
});
test('explicit open incident or suspension supersedes normal, ended records do not',()=>{
 const data=quality();data.latestActiveSuspension={startOfSuspension:{_value:'2026-06-30T09:00:00'}};
 assert.equal(normalizeWaterQuality(data,checked,'official').status,'advice-against-bathing');
 data.latestActiveSuspension.endOfSuspension={_value:'2026-06-30T12:00:00'};
 assert.equal(normalizeWaterQuality(data,checked,'official').status,'no-warning-issued');
 data.latestOpenIncident={startOfIncident:{_value:'2026-07-01T10:00:00'}};
 assert.equal(normalizeWaterQuality(data,checked,'official').status,'warning');
});
test('EA local timestamps and monitoring season use London calendar and daylight saving',()=>{
 assert.equal(eaDateTime({_value:'2026-07-01T12:00:00'}),'2026-07-01T11:00:00.000Z');
 assert.equal(eaDateTime('2026-12-01T12:00:00'),'2026-12-01T12:00:00.000Z');
 assert.equal(bathingSeason('2026-04-30T23:01:00Z'),true);
 assert.equal(bathingSeason('2026-09-30T23:01:00Z'),false);
});
test('wind keeps the meteorological FROM direction and absent gust remains absent',()=>{
 const result=normalizeWeather(weather(),'central',checked);
 assert.equal(result.windSpeedMph,22.4); assert.equal(result.windFromDegrees,270); assert.equal(result.gustMph,null);
 assert.equal(result.status,'forecast'); assert.equal(result.updatedAt,'2026-07-01T10:00:00.000Z');
 assert.equal(result.validAt,'2026-07-01T12:00:00.000Z');
 assert.equal(normalizeWeather(weather(),'central','2026-07-02T12:00:00Z').status,'stale');
 const bad=weather();bad.properties.meta.units.wind_speed='km/h';
 assert.throws(()=>normalizeWeather(bad,'central',checked),/units/);
});
test('free marine prototype is gated by exact loopback hostname, never query strings or suffixes',()=>{
 for(const url of ['http://localhost:3000/api/swim','http://127.0.0.1/api/swim','http://[::1]:3000/api/swim'])assert.equal(isLocalSwimRequest(url),true);
 for(const url of ['https://example.com/api/swim?localhost=1','https://localhost.example.com/api/swim','https://example.com@localhost.example/api/swim','https://127.0.0.1.example/api/swim','invalid'])assert.equal(isLocalSwimRequest(url),false);
 assert.equal(normalizeMarine({secretPrototypeData:42},checked,false).waveHeightM,null);
});
test('cold-water caution never becomes a safe-swimming state, including warmer modelled water',()=>{
 const raw={latitude:50.8,longitude:-.13,current_units:{wave_height:'m',sea_surface_temperature:'°C'},current:{time:'2026-07-01T12:00',wave_height:.1,wave_direction:180,wave_period:4,sea_surface_temperature:12}};
 const base={...saved.beaches[0],weather:normalizeWeather(weather(),'central',checked),marine:normalizeMarine(raw,checked,true)};
 const cold=withSwimAdvice(base);assert.ok(cold.cautions.includes('cold-water'));assert.equal(cold.advice,'check-locally');assert.equal(cold.flags,'unknown');
 raw.current.sea_surface_temperature=19;
 const warm=withSwimAdvice({...base,marine:normalizeMarine(raw,checked,true)});
 assert.equal(warm.cautions.includes('cold-water'),false);assert.equal(warm.advice,'check-locally');assert.equal(warm.flags,'unknown');
});
test('public fallback strips prototype marine values and ages live fields without changing evidence dates',()=>{
 const input=structuredClone(saved),beach=input.beaches[0];
 beach.waterQuality.status='warning';beach.waterQuality.checkedAt='2026-06-30T12:00:00Z';
 beach.marine={...beach.marine,status:'local-prototype',waveHeightM:1,seaTemperatureC:12};
 const result=datedSwimFallback(input,checked,true),out=result.beaches[0];
 assert.equal(result.mode,'public');assert.equal(out.waterQuality.status,'unavailable');
 assert.equal(out.waterQuality.checkedAt,'2026-06-30T12:00:00Z');
 assert.equal(out.marine.status,'unavailable');assert.equal(out.marine.waveHeightM,null);assert.equal(out.marine.seaTemperatureC,null);
 assert.equal(result.checkedAt,saved.checkedAt);assert.equal(result.lastAttemptAt,checked);
});
test('saved coast coverage contains five official points and separately sourced named areas without borrowed quality',()=>{
 assert.equal(saved.beaches.filter(b=>b.eaId).length,5);assert.ok(saved.beaches.length>=11);
 assert.ok(saved.beaches.some(b=>b.title==='West Hove / Lagoon'));assert.ok(saved.beaches.some(b=>b.title==='Ovingdean'));
 for(const b of saved.beaches){
  assert.equal(b.flags,'unknown');assert.notEqual(b.advice,'safe');assert.equal(b.marine.waveHeightM,null);
  assert.ok(b.geometry.coordinates[0]>=-.24&&b.geometry.coordinates[0]<=0);
  if(!b.eaId){assert.equal(b.waterQuality.annualClass,null);assert.equal(b.waterQuality.status,'unavailable');assert.match(b.coordinateMeaning,/Approximate/);assert.match(b.geometrySourceUrl,/openstreetmap/);}
 }
 assert.equal(saved.mode,'public');
});
test('malformed EA response fails explicitly instead of creating a checked empty result',()=>{
 assert.throws(()=>normalizeEaCollection({result:{items:[]}}),/invalid/);
 assert.throws(()=>normalizeEaCollection({error:'unavailable'}),/invalid/);
});

test('actual route separates public/prototype caches and shares source caches through Expires',async()=>{
 const ts=(await import('typescript')).default;
 let source=fs.readFileSync(new URL('../app/api/swim/route.ts',import.meta.url),'utf8');
 source=source.replace('import saved from "../../../data/map/swim.json";',`const saved=${JSON.stringify(saved)};`)
  .replace('from "../../../lib/swim"','from '+JSON.stringify(new URL('../lib/swim.ts',import.meta.url).href));
 const javascript=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const calls=[],original=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  calls.push({url:String(url),headers:options?.headers});
  const now=new Date().toISOString(),forecast=weather();
  forecast.properties.meta.updated_at=now;forecast.properties.timeseries[0].time=now;
  const body=String(url).includes('environment.data.gov.uk')?{result:{items:saved.beaches.filter(b=>b.eaId).map(b=>({...quality(),eubwidNotation:b.eaId}))}}:
   String(url).includes('api.met.no')?forecast:
   {longitude:-.13,latitude:50.79,current_units:{wave_height:'m',sea_surface_temperature:'°C'},current:{time:now,wave_height:1.5,wave_direction:240,wave_period:6,sea_surface_temperature:12}};
  return Response.json(body,{headers:{Expires:new Date(Date.now()+3600_000).toUTCString(),'Last-Modified':new Date().toUTCString()}});
 };
 try{
  const route=await import('data:text/javascript;base64,'+Buffer.from(javascript).toString('base64'));
  const first=await(await route.GET(new Request('https://city.example/api/swim'))).json();
  assert.equal(first.mode,'public');assert.ok(first.beaches.every(b=>b.marine.status==='unavailable'&&b.marine.waveHeightM===null));
  assert.equal(calls.length,4);assert.ok(calls.every(c=>!c.url.includes('open-meteo')));
  assert.ok(calls.filter(c=>c.url.includes('api.met.no')).every(c=>c.headers['User-Agent'].includes('BrightonHoveCityMap')));
  const local=await(await route.GET(new Request('http://127.0.0.1:4173/api/swim'))).json();
  assert.equal(local.mode,'local-prototype');assert.ok(local.beaches.every(b=>b.marine.status==='local-prototype'));
  assert.equal(calls.length,7);assert.equal(calls.filter(c=>c.url.includes('api.met.no')).length,3);
  const second=await(await route.GET(new Request('https://city.example/api/swim'))).json();
  assert.equal(second.mode,'public');assert.ok(second.beaches.every(b=>b.marine.waveHeightM===null));assert.equal(calls.length,7);
 }finally{globalThis.fetch=original;}
});
