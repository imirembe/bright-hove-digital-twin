import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRoadworks} from "../lib/roadworks.ts";

const GENERATED = "2026-12-09T19:06:08.288839Z";
const CHECKED = "2026-12-09T19:15:33Z";
const fields = ["lat_e5", "lon_e5", "label", "promoter", "phase", "street", "area", "start", "end", "overdue"];
const record = overrides => ({lat_e5: 5085154, lon_e5: -20261, label: 0, promoter: 0, phase: 0, street: "DOWNSVIEW", area: "HOVE", start: "2026-12-07", end: "2026-12-18", overdue: 0, ...overrides});
function feed(records, order = fields) {
  return {generated: GENERATED, fields: order, labels: ["Road closure", "Lane closure"], tm: ["road_closure", "lane_closure"], promoters: ["SOUTHERN GAS NETWORKS PLC"], phases: ["ongoing", "upcoming"], items: records.map(row => order.map(field => row[field]))};
}

test("decodes documented positional field map and preserves source date and published work point", () => {
  const result = normalizeRoadworks(feed([record()], [...fields].reverse()), CHECKED);
  const work = result.active[0];
  assert.equal(result.dataAsOf, GENERATED); assert.equal(work.checkedAt, CHECKED); assert.equal(work.sourceUpdatedAt, GENERATED);
  assert.equal(work.recordUpdatedAt, null); assert.equal(work.publishedAt, null);
  assert.equal(work.trafficManagementType, "road_closure"); assert.equal(work.promoter, "SOUTHERN GAS NETWORKS PLC");
  assert.equal(work.sourceRecordIdAvailable, false); assert.equal(work.activeAtCheck, true);
  assert.equal(work.geometry.type, "Point"); assert.deepEqual(work.geometry.coordinates, [-0.20261, 50.85154]);
  assert.equal(result.counts.activeClosures, 1);
  assert.equal(work.trafficCategory, "closure");
});

test("overdue finish never becomes active closure, and an unconfirmed start remains planned", () => {
  const result = normalizeRoadworks(feed([
    record({street: "STEINE STREET", end: "2026-09-27", overdue: 1}),
    record({street: "CROSS STREET", end: "2026-12-09", overdue: 1}),
    record({street: "OLD ROAD", end: "2026-12-08"}),
    record({street: "QUEENS PARK ROAD", phase: 1, start: "2026-11-30", end: "2027-04-05"}),
    record({street: "ELM DRIVE", phase: 1, start: "2026-12-12", end: "2026-12-13"}),
  ]), CHECKED);
  assert.equal(result.active.length, 0); assert.equal(result.completionUnknown.length, 3); assert.equal(result.planned.length, 2);
  assert.equal(result.items.length, 2); assert.ok(result.items.every(item => item.discoveryEligible === true));
  assert.equal(result.planned.find(item => item.locationName.includes("QUEENS PARK")).startUnconfirmed, true);
  assert.ok(result.completionUnknown.every(item => item.activeAtCheck === false && item.status === "Completion unconfirmed"));
});

test("collapses identical plan/ongoing duplicates, excludes invalid and outside-city points and plans beyond source horizon", () => {
  const result = normalizeRoadworks(feed([
    record({phase: 1}), record(), record(), record({street: "OUTSIDE", lon_e5: -100000}),
    record({street: "INVALID DATE", start: "2026-02-30"}), record({street: "UNKNOWN STATUS", phase: 8}),
    record({street: "MISSING COORDINATE", lat_e5: null}),
    record({street: "TOO FAR AHEAD", phase: 1, start: "2026-12-17", end: "2026-12-17"}),
  ]), CHECKED);
  assert.equal(result.items.length, 1); assert.equal(result.items[0].sourcePhase, "ongoing");
});

test("retrieving an old source does not make ongoing records fresh", () => {
  const result = normalizeRoadworks(feed([record()]), "2026-12-09T20:00:00Z");
  assert.equal(result.sourceFresh, false); assert.equal(result.active.length, 0); assert.equal(result.counts.activeClosures, 0);
  assert.equal(result.items.length, 0); assert.equal(result.planned.length, 0); assert.equal(result.stale.length, 1);
  assert.equal(result.stale[0].activeAtCheck, false); assert.match(result.stale[0].status, /delayed/);
  assert.equal(result.stale[0].checkedAt, GENERATED);
  assert.equal(result.dataAsOf, GENERATED);
});

test("retains lane closures and temporary signals as separate traffic categories", () => {
  const raw = feed([record({street: "LANE", label: 1}), record({street: "SIGNALS", label: 2})]);
  raw.labels.push("Temporary lights"); raw.tm.push("two_way_signals");
  const result = normalizeRoadworks(raw, CHECKED);
  assert.deepEqual(result.items.map(item => item.trafficCategory), ["lane-closure", "signals"]);
  assert.equal(result.counts.activeClosures, 0);
});

test("rejects schema drift or invalid source timestamps instead of presenting a newly checked empty live result", () => {
  assert.throws(() => normalizeRoadworks({...feed([]), fields: ["different"]}, CHECKED), /schema/);
  assert.throws(() => normalizeRoadworks({...feed([]), generated: "invalid"}, CHECKED), /dated/);
  assert.throws(() => normalizeRoadworks({...feed([]), generated: "2026-12-10T00:00:00Z"}, CHECKED), /timestamp/);
});
