import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {dateWindow,deduplicate,featureForItem,localDay,matchesItem,matchesTime,parseSearch,timingLabel} from "../lib/discovery.ts";
import {calendarTime,normalizeBnc,normalizeComeAlone,normalizeTickts} from "../lib/discovery-feeds.ts";
const data=JSON.parse(fs.readFileSync(new URL("../data/map/discovery.json",import.meta.url),"utf8"));
const now=new Date("2026-12-09T19:00:00Z");
const event={id:"event",kind:"event",title:"Music at a venue",summary:"",sourceName:"Organizer",sourceUrl:"https://example.org/event",checkedAt:now.toISOString(),startsAt:"2026-12-09T19:30:00Z",endsAt:null,locationName:"Brighton",geometry:null,tags:["music"],isFree:null};
test("Today uses event time independently of publication time and leaves regional news unpinned",()=>{
  const today=data.items.filter(i=>matchesTime(i,"today",now));assert.ok(today.length>=60);assert.ok(today.filter(i=>featureForItem(i)).length>=55);assert.ok(today.filter(i=>i.kind==="news").length>=4);
  assert.equal(matchesTime({...event,startsAt:"2027-01-10T19:00:00Z",publishedAt:now.toISOString()},"today",now),false);
  assert.equal(matchesTime({...event,kind:"news",publishedAt:now.toISOString(),startsAt:"2027-01-10T19:00:00Z"},"today",now),true);
  const regional=data.items.find(i=>i.id==="govuk-digital-devolution");assert.equal(featureForItem(regional),null);
});
test("UK day filters include British Summer Time, overlapping events and the next weekend",()=>{
  assert.equal(localDay("2026-07-08T23:30:00Z"),"2026-07-09");assert.deepEqual(dateWindow("weekend",now),["2026-12-12","2026-12-13"]);
  assert.equal(matchesTime({...event,startsAt:"2026-12-08T23:00Z",endsAt:"2026-12-09T02:00Z"},"today",now),true);
  assert.equal(matchesTime({...event,startsAt:"2026-12-09T10:00Z",endsAt:"2026-12-09T12:00Z"},"tonight",now),false);
});
test("search combines explicit free, category, time and keyword intent without inferring free entry",()=>{
  const intent=parseSearch("free events tonight music");assert.equal(intent.time,"tonight");assert.equal(intent.freeOnly,true);assert.deepEqual(intent.kinds,["event"]);assert.equal(intent.text,"music");
  assert.equal(matchesItem(event,intent),false);assert.equal(matchesItem({...event,isFree:true},intent),true);
});
test("unknown ends do not become On now, and stale alerts do not appear as current",()=>{
  assert.doesNotMatch(timingLabel({...event,startsAt:"2026-12-09T17:00Z"},now),/On now/);
  assert.equal(matchesTime({...event,kind:"alert",checkedAt:"2026-12-08T12:00Z"},"today",now),false);
  assert.equal(matchesTime({...event,status:"cancelled"},"today",now),false);
});
test("deduplication combines the same occurrence but retains other dates",()=>{
  const duplicate={...event,id:"other",checkedAt:"2026-12-09T18:10Z"};assert.equal(deduplicate([event,duplicate,{...event,startsAt:"2026-12-10T19:30Z"}]).length,2);
});
test("event feed normalization preserves unknown ends, explicit free prices and unlocated venues",()=>{
  const source=data.sources.find(s=>s.id==="tickts");const [i]=normalizeTickts({events:[{title:"Music",link:"https://tickts.co.uk/events/test",guid:"test",datetime:event.startsAt,venue:"Venue",price_from:0,lat:50.82,lng:-.14}]},source,[],now.toISOString());assert.equal(i.isFree,true);assert.equal(i.endsAt,null);assert.deepEqual(i.geometry.coordinates,[-.14,50.82]);
  const c=data.sources.find(s=>s.id==="come-alone");const [other]=normalizeComeAlone({events:[{id:"new",title:"Music",source_url:"https://example.org/event",start:event.startsAt,end:"2026-12-09T23:00Z",venue:"Unknown venue",category:"Music"}]},c,[],now.toISOString());assert.equal(other.geometry,null);assert.equal(other.endsAt,null);assert.equal(other.isFree,null);
});
test("organizer calendar uses timezone-aware times and honours cancellation",()=>{
  assert.equal(calendarTime("20260709T180000","Europe/London"),"2026-07-09T17:00:00.000Z");assert.equal(calendarTime("20261209T180000Z"),"2026-12-09T18:00:00.000Z");assert.equal(calendarTime("20261209T180000"),null);
  const source=data.sources.find(s=>s.id==="bnc");const ics="BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:test\nSUMMARY:Games\nDTSTART:20261209T180000Z\nDTEND:20261209T210000Z\nGEO:50.82;-0.14\nEND:VEVENT\nEND:VCALENDAR";
  const [i]=normalizeBnc(ics,source,[],now.toISOString());assert.equal(i.startsAt,"2026-12-09T18:00:00.000Z");assert.deepEqual(i.geometry.coordinates,[-.14,50.82]);assert.equal(normalizeBnc(ics.replace("SUMMARY:Games","STATUS:CANCELLED\nSUMMARY:Games"),source,[],now.toISOString()).length,0);
});
test("production sources exclude restricted publishers and carry reuse provenance",()=>{assert.equal(data.sources.some(s=>/brightonandhovenews/.test(s.feedUrl||"")),false);for(const s of data.sources){assert.ok(s.licence);assert.ok(s.checkedAt);}for(const i of data.items){assert.match(i.sourceUrl,/^https:\/\//);assert.ok(i.checkedAt);assert.ok(i.licence);}});
