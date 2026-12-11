import test from "node:test";
import assert from "node:assert/strict";
import {createSnapshotFetch,isSnapshotPreview} from "../lib/snapshot-preview.ts";

const map={layers:[{id:"parks"}],features:{type:"FeatureCollection",features:[{type:"Feature",properties:{id:"park",layerId:"parks"}},{type:"Feature",properties:{id:"school",layerId:"schools"}}]}};

test("static Pages handles root and project-path layers without a server, preserving saved records",async()=>{
  const calls=[];const original=async(...args)=>{calls.push(args);return new Response("external");};
  const fetch=createSnapshotFetch(original,{checkedAt:"2026-12-09",grants:[]},map,"https://example.github.io/twin/");
  for(const input of ["/map-data/parks.geojson",new URL("https://example.github.io/twin/map-data/parks.geojson"),new Request("https://example.github.io/map-data/parks.geojson")]){
    const response=await fetch(input);assert.equal(response.status,200);assert.deepEqual((await response.json()).features,[map.features.features[0]]);
  }
  assert.equal((await fetch("/map-data/unknown.geojson")).status,404);assert.equal(calls.length,0);
});

test("static preview blocks all same-origin server APIs and writes while keeping the saved grant download",async()=>{
  const calls=[];const fetch=createSnapshotFetch(async(...args)=>{calls.push(args);return new Response("unexpected");},{checkedAt:"2026-12-09",grants:[]},map,"https://example.github.io/twin/");
  for(const path of ["/api/buses","/api/news","/api/map-interest","/api/future-feed","/twin/api/rail?station=BTN"]){const response=await fetch(path);assert.equal(response.status,503);assert.match((await response.json()).error,/Snapshot preview/);}
  assert.deepEqual(await (await fetch("/api/grants")).json(),{checkedAt:"2026-12-09",grants:[]});
  assert.equal((await fetch("/api/grants",{method:"POST"})).status,503);
  assert.equal((await fetch(new Request("https://example.github.io/twin/api/grants",{method:"POST"}))).status,503);
  assert.equal(calls.length,0);
});

test("map tiles, source links and unrelated origins are delegated unchanged",async()=>{
  const calls=[];const original=async(...args)=>{calls.push(args);return new Response("external");};const fetch=createSnapshotFetch(original,{},map,"https://example.github.io/twin/");
  const input=new Request("https://publisher.example/api/source");const init={cache:"no-store"};assert.equal(await (await fetch(input,init)).text(),"external");assert.equal(calls[0][0],input);assert.equal(calls[0][1],init);
});

test("snapshot mode is explicit on Pages, detected for local files, and absent during server rendering",t=>{
  const previousWindow=globalThis.window,previousDocument=globalThis.document;t.after(()=>{if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;});
  delete globalThis.window;assert.equal(isSnapshotPreview(),false);
  globalThis.window={location:{protocol:"https:"}};globalThis.document={documentElement:{dataset:{preview:"snapshot"}}};assert.equal(isSnapshotPreview(),true);
  globalThis.document.documentElement.dataset={};assert.equal(isSnapshotPreview(),false);globalThis.window.location.protocol="file:";assert.equal(isSnapshotPreview(),true);
});
