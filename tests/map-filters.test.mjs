import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {matchesMapFilter} from "../lib/map-filters.ts";
import {landmarkItem,stationItem,tideItem,busItem} from "../lib/city-services.ts";
import {parseSearch} from "../lib/discovery.ts";
const read=name=>JSON.parse(fs.readFileSync(new URL(`../data/map/${name}.json`,import.meta.url)));
const coast=read("coast"),rail=read("rail");
const items=[...read("discovery").items,...coast.landmarks.map(landmarkItem),...rail.stations.map(stationItem),...coast.observations.map(tideItem),...read("buses").features.features.map(busItem),{id:"layer:park",kind:"nature",layerId:"parks",tags:[]},{id:"layer:school",kind:"place",layerId:"schools",tags:[]}];
test("each category shows only its own data, including independent live city layers",()=>{
  for(const kind of ["news","event","activity"]){const found=items.filter(i=>matchesMapFilter(i,{type:"interest",id:kind}));assert.ok(found.length>0);assert.ok(found.every(i=>i.kind===kind&&!i.serviceType));}
  for(const [id,type]of [["bus","bus"],["rail","rail"],["coast","tide"]]){const found=items.filter(i=>matchesMapFilter(i,{type:"service",id}));assert.ok(found.length>0);assert.ok(found.every(i=>i.serviceType===type));}
  const road=items.filter(i=>matchesMapFilter(i,{type:"service",id:"roads"}));assert.ok(road.length>0);assert.ok(road.every(i=>i.kind==="travel"&&!i.serviceType));
});
test("a specific dataset excludes all other datasets, today's updates and service overlays",()=>{
  assert.deepEqual(items.filter(i=>matchesMapFilter(i,{type:"layer",id:"parks"})).map(i=>i.id),["layer:park"]);
  assert.equal(items.filter(i=>matchesMapFilter(i,{type:"search"})).length,items.length);
});
test("search exposes one category rather than activating multiple category chips",()=>{
  assert.equal(parseSearch("news events today").kinds.length,1);
  assert.deepEqual(parseSearch("free events today").kinds,["event"]);
});

test("the calm default contains daily discovery and landmarks, with transport and facilities behind filters",()=>{
  const shown=items.filter(i=>matchesMapFilter(i,{type:"all"}));assert.ok(shown.length>0);assert.ok(shown.some(i=>i.kind==="event"));assert.ok(shown.some(i=>i.serviceType==="landmark"));assert.ok(shown.every(i=>i.serviceType==="landmark"||["news","event","activity","alert"].includes(i.kind)));assert.ok(!shown.some(i=>i.serviceType==="bus"||i.serviceType==="rail"||i.roadworksState));
});
test("searching for buses or trains activates the specific live category",()=>{
  assert.equal(parseSearch("buses 25 today").service,"bus");assert.equal(parseSearch("buses 25 today").text,"25");assert.equal(parseSearch("train times").service,"rail");assert.equal(parseSearch("sea level").service,"coast");assert.equal(parseSearch("meetups tonight").service,"community");
});
