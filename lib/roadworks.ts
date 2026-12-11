import type {CityItem, FeedSource} from "./discovery.ts";

export const ROADWORKS_URL = "https://cheapfuelnearme.uk/street-manager/app.json";
export const ROADWORKS_FEED_URL = ROADWORKS_URL;
export const ROADWORKS_DOCUMENTATION = "https://cheapfuelnearme.uk/api/#roadworks";
export const ROADWORKS_BBOX: [number, number, number, number] = [-.3, 50.79, .1, 50.93];
export const ROADWORKS_SOURCE_ID = "street-manager-open-data";
export const ROADWORKS_FRESH_MS = 30 * 60_000;
const LICENCE = "Open Government Licence v3.0";
const ATTRIBUTION = "Contains public sector information licensed under the Open Government Licence v3.0. Source: DfT Street Manager open data, via Cheap Fuel Near Me.";

export type RoadworkState = "active" | "planned" | "completion-unknown";
export type RoadworksSnapshot = {
  checkedAt: string;
  dataAsOf: string;
  sourceAgeSeconds: number;
  sourceFresh: boolean;
  source: FeedSource;
  items: CityItem[];
  active: CityItem[];
  planned: CityItem[];
  completionUnknown: CityItem[];
  stale: CityItem[];
  counts: {active: number; planned: number; completionUnknown: number; activeClosures: number; plannedClosures: number};
  coverage: string[];
};

function day(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date(value));
}
function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = Date.parse(value + "T12:00:00Z");
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === value;
}
function hash(value: string): string {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++) result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return (result >>> 0).toString(36);
}
function dictionary(value: unknown, index: unknown): string | null {
  if (!Array.isArray(value) || typeof index !== "number" || !Number.isInteger(index) || index < 0) return null;
  return typeof value[index] === "string" ? value[index] : null;
}

/** Read the documented positional field map; no guessing field order or active status. */
export function normalizeRoadworks(raw: unknown, checkedAt = new Date().toISOString()): RoadworksSnapshot {
  if (!raw || typeof raw !== "object") throw new Error("Roadworks feed was invalid.");
  const data = raw as Record<string, unknown>;
  if (!Array.isArray(data.fields) || !Array.isArray(data.items) || typeof data.generated !== "string" || !Number.isFinite(Date.parse(data.generated))) throw new Error("Roadworks feed did not contain a dated records collection.");
  const checked = Date.parse(checkedAt), generated = Date.parse(data.generated);
  if (!Number.isFinite(checked) || generated > checked + 5 * 60_000) throw new Error("Roadworks feed timestamp was invalid.");
  const required = ["lat_e5", "lon_e5", "label", "promoter", "phase", "street", "area", "start", "end", "overdue"];
  const fields = data.fields as string[];
  if (required.some(field => !fields.includes(field)) || !Array.isArray(data.labels) || !Array.isArray(data.promoters) || !Array.isArray(data.phases) || !Array.isArray(data.tm)) throw new Error("Roadworks feed schema changed.");
  const today = day(checkedAt), sourceAgeSeconds = Math.max(0, (checked - generated) / 1000);
  const sourceWeekEnd = new Date(Date.parse(day(data.generated) + "T12:00:00Z") + 7 * 86400_000).toISOString().slice(0, 10);
  const sourceFresh = checked - generated <= ROADWORKS_FRESH_MS;
  const records = new Map<string, CityItem>();
  for (const row of data.items) {
    if (!Array.isArray(row)) continue;
    const value = (field: string): unknown => row[fields.indexOf(field)];
    const rawLat = value("lat_e5"), rawLon = value("lon_e5");
    if (typeof rawLat !== "number" || typeof rawLon !== "number" || !Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;
    const lat = rawLat / 100000, lon = rawLon / 100000;
    if (lon < ROADWORKS_BBOX[0] || lon > ROADWORKS_BBOX[2] || lat < ROADWORKS_BBOX[1] || lat > ROADWORKS_BBOX[3]) continue;
    const label = dictionary(data.labels, value("label")), management = dictionary(data.tm, value("label"));
    const promoter = dictionary(data.promoters, value("promoter")), phase = dictionary(data.phases, value("phase"));
    const street = value("street"), area = value("area"), start = value("start"), end = value("end");
    if (!label || !management || !promoter || !["ongoing", "upcoming"].includes(phase || "") || typeof street !== "string" || !street.trim() || !validDay(start) || !validDay(end)) continue;
    if (phase === "upcoming" && start > sourceWeekEnd) continue;
    const overdueValue = value("overdue");
    if (![0, 1, false, true].includes(overdueValue as number | boolean)) continue;
    const overdue = overdueValue === 1 || overdueValue === true || end < today || end < start;
    const state: RoadworkState = overdue ? "completion-unknown" : phase === "ongoing" && start <= today ? "active" : "planned";
    const startUnconfirmed = state === "planned" && start <= today;
    const isClosure = management === "road_closure";
    const trafficCategory = isClosure ? "closure" : management === "lane_closure" ? "lane-closure" : ["multi_way_signals", "two_way_signals"].includes(management) ? "signals" : "other";
    // The compact public feed has no permit/work references. This is our identity, not an official permit ID.
    const id = "streetworks:" + hash(JSON.stringify([rawLat, rawLon, street, promoter, management, start, end]));
    const status = state === "completion-unknown" ? "Completion unconfirmed" : state === "planned" ? startUnconfirmed ? "Planned · start unconfirmed" : "Planned" : sourceFresh ? "Recorded ongoing" : "Saved ongoing record · source delayed";
    const explanation = state === "completion-unknown" ? "The planned finish has passed or the source marks this record overdue; no completion confirmation is supplied. This is not a confirmed current closure." : state === "planned" ? startUnconfirmed ? "A planned record remains in the source, but its start has not been confirmed. Restrictions may operate only during part of the published work window." : "Planned street work. Restrictions may operate only during part of the published work window." : "The source records this work as ongoing. Dates are the published work window, and do not establish that a restriction operates continuously.";
    const item: CityItem = {
      id, kind: "travel", title: `${label} · ${street}`, summary: `${promoter}. ${explanation}`,
      sourceName: "DfT Street Manager · via Cheap Fuel Near Me", sourceId: ROADWORKS_SOURCE_ID,
      sourceUrl: "https://cheapfuelnearme.uk/street-manager/", checkedAt: sourceFresh ? checkedAt : data.generated, retrievedAt: checkedAt, publishedAt: null,
      startsAt: start, endsAt: end, datePrecision: "day", locationName: [street, typeof area === "string" ? area : ""].filter(Boolean).join(", "),
      geometry: {type: "Point", coordinates: [lon, lat]},
      locationNote: "Published work point from the downstream Street Manager file, rounded to five decimal places. It is not an exact closure footprint or a verified road segment.",
      locationSourceUrl: ROADWORKS_URL, tags: ["roadworks", label, management, promoter, state, ...(isClosure ? ["road closure"] : [])],
      status, licence: LICENCE, attribution: ATTRIBUTION, layerId: "roadworks",
      roadworksState: state, sourcePhase: phase, trafficManagementType: management, trafficManagementLabel: label, trafficCategory,
      promoter, isRoadClosure: isClosure, startUnconfirmed, overdue, activeAtCheck: state === "active" && sourceFresh,
      dataAsOf: data.generated, sourceUpdatedAt: data.generated, updatedAt: data.generated, sourceAgeSeconds,
      recordUpdatedAt: null, sourceFresh, discoveryEligible: sourceFresh && state !== "completion-unknown", feedUrl: ROADWORKS_URL, validFrom: start, validThrough: end,
      sourceRecordIdAvailable: false,
      facts: [{label: "Traffic management", value: label}, {label: "Recorded status", value: status}, {label: "Source phase", value: phase!}, {label: "Organisation", value: promoter}, {label: "Published work window", value: `${start}–${end}`}, {label: "Whole file updated (UTC)", value: data.generated}, {label: "Completion confirmed", value: "Not supplied in this file"}],
    };
    const previous = records.get(id);
    // Collapse identical phase duplicates; an explicit ongoing record takes priority over its plan.
    if (!previous || (previous.sourcePhase !== "ongoing" && phase === "ongoing")) records.set(id, item);
  }
  const allItems = [...records.values()];
  const active = allItems.filter(item => item.roadworksState === "active" && sourceFresh);
  const planned = allItems.filter(item => item.roadworksState === "planned" && sourceFresh);
  const completionUnknown = allItems.filter(item => item.roadworksState === "completion-unknown");
  const stale = sourceFresh ? [] : allItems;
  const items = allItems.filter(item => item.discoveryEligible);
  const source: FeedSource = {id: ROADWORKS_SOURCE_ID, title: "Street Manager roadworks · downstream open file", url: ROADWORKS_DOCUMENTATION, feedUrl: ROADWORKS_URL, licence: LICENCE, checkedAt, sourceUpdatedAt: data.generated, refreshMinutes: 10, autoRefreshAllowed: true, coverage: "Carriageway-affecting works in England, recorded ongoing or starting within seven days. File omits per-record update times and permit IDs. Coordinates are published work points."};
  return {
    checkedAt, dataAsOf: data.generated, sourceAgeSeconds, sourceFresh, source, items, active, planned, completionUnknown, stale,
    counts: {active: active.length, planned: planned.length, completionUnknown: completionUnknown.length, activeClosures: active.filter(item => item.isRoadClosure).length, plannedClosures: planned.filter(item => item.isRoadClosure).length},
    coverage: ["DfT Street Manager open data, republished by Cheap Fuel Near Me under OGL v3.0; incomplete downstream carriageway subset.", "Point locations supplied by the source; no invented road footprints or geocoding.", "Ongoing, planned and overdue completion-unconfirmed records remain separate. A planned window is not proof a road is closed at every moment.", "Refresh once centrally every 10–15 minutes and share the cache. Show dataAsOf separately from checkedAt; no direct browser CORS access was observed.", "A source older than 30 minutes is not described as fresh. Overdue works are never classified as active closures."],
  };
}
