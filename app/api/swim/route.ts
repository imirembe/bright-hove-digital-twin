import saved from "../../../data/map/swim.json";
import {
  SWIM_CACHE_MS, SWIM_EA_URL, SWIM_MET_URL, SWIM_MARINE_URL, SWIM_REGIONS,
  datedSwimFallback, isLocalSwimRequest, normalizeEaCollection, normalizeMarine,
  normalizeWaterQuality, normalizeWeather, unavailableMarine, withSwimAdvice,
  type SwimSnapshot, type SwimWeather, type SwimMarine,
} from "../../../lib/swim";

const snapshot = saved as unknown as SwimSnapshot;
const memory = new Map<string, {until: number; value: SwimSnapshot}>();
const pending = new Map<string, Promise<SwimSnapshot>>();
type SourceCache = {raw: unknown; until: number; checkedAt: string; lastModified: string | null};
const sourceMemory = new Map<string, SourceCache>();
const edge = (): Cache | undefined => (globalThis.caches as any)?.default;
const responseHeaders = {"Content-Type": "application/json", "Cache-Control": "public, max-age=1800", "Vary": "Host"};

async function sourceJson(url: string, headers: Record<string, string> = {}): Promise<SourceCache> {
  const key = new Request(url), store = edge();
  let old = sourceMemory.get(url);
  if (!old && store) {
    const cached = await store.match(key);
    if (cached) { try { old = await cached.json() as SourceCache; } catch { /* fetch a new value */ } }
  }
  if (old && Date.now() < old.until) return old;
  const response = await fetch(url, {headers: {Accept: "application/json", ...headers, ...(old?.lastModified ? {"If-Modified-Since": old.lastModified} : {})}, signal: AbortSignal.timeout(10_000)});
  if (!response.ok && !(response.status === 304 && old)) throw new Error("Source request failed");
  const expires = Date.parse(response.headers.get("Expires") || "");
  // MET requires reuse until Expires; this shared source cache also survives API mode changes.
  const until = Number.isFinite(expires) && expires > Date.now() ? expires : Date.now() + SWIM_CACHE_MS;
  let raw: unknown = old?.raw;
  if (response.status !== 304) {
    const text = await response.text(); if (text.length > 1_000_000) throw new Error("Source response exceeded limit");
    raw = JSON.parse(text);
  }
  const result: SourceCache = {raw, until, checkedAt: new Date().toISOString(), lastModified: response.headers.get("Last-Modified") || old?.lastModified || null};
  sourceMemory.set(url, result);
  if (store) await store.put(key, new Response(JSON.stringify(result), {headers: {"Content-Type": "application/json", "Cache-Control": "public, max-age=86400"}}));
  return result;
}
async function refresh(requestUrl: string): Promise<SwimSnapshot> {
  const local = isLocalSwimRequest(requestUrl), now = new Date().toISOString();
  const fallback = datedSwimFallback(memory.get(local ? "local-prototype" : "public")?.value || snapshot, now, !local);
  const result: SwimSnapshot = {...fallback, checkedAt: now, lastAttemptAt: now, errors: []};
  const weather = new Map<string, SwimWeather>(), marine = new Map<string, SwimMarine>();
  const eaState: {items: ReturnType<typeof normalizeEaCollection> | null; checkedAt: string} = {items: null, checkedAt: ""};
  // Application/website identifies this server, never a visitor. No direct browser requests.
  const origin = new URL(requestUrl).origin;
  const userAgent = `BrightonHoveCityMap/1.0 (${origin}; weather data attribution: MET Norway)`;
  const tasks = [
    async () => {
      try { const value = await sourceJson(SWIM_EA_URL); eaState.items = normalizeEaCollection(value.raw); eaState.checkedAt = value.checkedAt; }
      catch { result.errors.push("Current Environment Agency water-quality update unavailable; saved dates retained."); }
    },
    ...SWIM_REGIONS.map(region => async () => {
      try {
        const url = `${SWIM_MET_URL}?lat=${region.coordinates[1]}&lon=${region.coordinates[0]}`;
        const value = await sourceJson(url, {"User-Agent": userAgent});
        weather.set(region.id, {...normalizeWeather(value.raw, region.id, now), checkedAt: value.checkedAt});
      } catch { result.errors.push(`${region.id} coast wind forecast unavailable; saved forecast date retained.`); }
    }),
    ...(local ? SWIM_REGIONS.map(region => async () => {
      try {
        const fields = "wave_height,wave_direction,wave_period,sea_surface_temperature";
        const url = `${SWIM_MARINE_URL}?latitude=${region.coordinates[1] - .02}&longitude=${region.coordinates[0]}&current=${fields}&forecast_days=1&timezone=GMT`;
        const value = await sourceJson(url);
        marine.set(region.id, {...normalizeMarine(value.raw, now, true), checkedAt: value.checkedAt});
      } catch { result.errors.push(`${region.id} coast prototype marine forecast unavailable.`); }
    }) : []),
  ];
  // A small bounded queue avoids bursts to upstream providers.
  let next = 0;
  await Promise.all(Array.from({length: 3}, async () => { while (next < tasks.length) await tasks[next++](); }));
  const byId = new Map<string, Record<string, any>>((eaState.items || []).map(item => [item.eubwidNotation, item]));
  result.beaches = fallback.beaches.map(beach => {
    const official = beach.eaId ? byId.get(beach.eaId) : null;
    const quality = official ? {...normalizeWaterQuality(official, now, beach.waterQuality.sourceUrl), checkedAt: eaState.checkedAt} : beach.waterQuality;
    return withSwimAdvice({...beach, waterQuality: quality, weather: weather.get(beach.weatherRegionId) || beach.weather,
      marine: local ? marine.get(beach.weatherRegionId) || unavailableMarine(beach.marine.checkedAt, "Prototype marine forecast unavailable") : unavailableMarine(now, "Commercial marine service not configured"),
    });
  });
  return result;
}
export async function GET(request: Request): Promise<Response> {
  const mode = isLocalSwimRequest(request.url) ? "local-prototype" : "public";
  const key = `https://brighton-public-data.internal/swim-v1-${mode}`;
  const store = edge(), cached = memory.get(mode);
  if (cached && cached.until > Date.now()) return Response.json(cached.value, {headers: responseHeaders});
  const stored = await store?.match(key);
  if (stored) return new Response(stored.body, {headers: responseHeaders});
  if (!pending.has(mode)) pending.set(mode, refresh(request.url));
  try {
    const value = await pending.get(mode)!;
    memory.set(mode, {until: Date.now() + SWIM_CACHE_MS, value});
    const response = Response.json(value, {headers: responseHeaders});
    await store?.put(key, response.clone());
    return response;
  } finally { pending.delete(mode); }
}
