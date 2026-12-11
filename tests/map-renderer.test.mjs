import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {requireMapRenderer} from "../lib/map-renderer.ts";

test("the actual pinned browser bundle satisfies the renderer contract without supported()",()=>{
  const context={console,URL,Blob,performance,setTimeout,clearTimeout,TextDecoder,TextEncoder};
  context.self=context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(new URL("../public/vendor/maplibre/maplibre-gl.js",import.meta.url),"utf8"),context,{timeout:10000});
  const renderer=requireMapRenderer(context.maplibregl);
  assert.equal(renderer,context.maplibregl);
  assert.equal(typeof renderer.Map,"function");
  assert.equal(typeof renderer.AttributionControl,"function");
  assert.equal(typeof renderer.ScaleControl,"function");
  assert.equal(typeof renderer.Popup,"function");
  assert.equal(typeof renderer.supported,"undefined");
});

test("a failed script load is reported before accessing missing map constructors",()=>{
  assert.throws(()=>requireMapRenderer(undefined),/renderer could not load/);
  assert.throws(()=>requireMapRenderer({}),/renderer could not load/);
});
