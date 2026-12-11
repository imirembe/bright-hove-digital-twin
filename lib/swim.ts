/** Swimming context, never a swimming permission or a local flag observation. */
export const SWIM_EA_URL = "https://environment.data.gov.uk/doc/bathing-water.json?district.gssCode=E06000043&_pageSize=20&_properties=latestRiskPrediction.prfOriginType,latestRiskPrediction.predictedAt";
export const SWIM_MET_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
export const SWIM_MARINE_URL = "https://marine-api.open-meteo.com/v1/marine";
export const SWIM_CACHE_MS = 30 * 60_000;
export const SWIM_REGIONS = [
  {id: "west", coordinates: [-0.19, 50.82] as [number, number]},
  {id: "central", coordinates: [-0.13, 50.81] as [number, number]},
  {id: "east", coordinates: [-0.05, 50.80] as [number, number]},
];
export type WaterQualityStatus = "warning" | "advice-against-bathing" | "no-warning-issued" | "out-of-season" | "unavailable";
export type SwimWaterQuality = {
  status: WaterQualityStatus; annualClass: string | null; annualYear: number | null;
  lastSampleAt: string | null; riskExpiresAt: string | null; riskIssuedAt: string | null;
  riskOrigin: string | null; checkedAt: string; sourceUrl: string; reason: string;
};
export type SwimWeather = {
  status: "forecast" | "stale" | "unavailable"; windSpeedMph: number | null;
  windFromDegrees: number | null; gustMph: number | null; airTempC: number | null;
  validAt: string | null; updatedAt: string | null; checkedAt: string; sourceUrl: string;
  forecastPoint: [number, number]; regionId: string; reason: string;
};
export type SwimMarine = {
  status: "local-prototype" | "stale" | "unavailable"; waveHeightM: number | null;
  waveFromDegrees: number | null; wavePeriodS: number | null; seaTemperatureC: number | null;
  validAt: string | null; checkedAt: string; sourceUrl: string;
  modelPoint: [number, number] | null; reason: string;
};
export type SwimBeach = {
  id: string; title: string; geometry: {type: "Point"; coordinates: [number, number]};
  areaKind: "designated-bathing-water" | "named-coastal-area"; eaId: string | null;
  coordinateMeaning: string; geometrySourceUrl: string; nameSourceUrl: string;
  sourceUrl: string; checkedAt: string; weatherRegionId: string;
  waterQuality: SwimWaterQuality; weather: SwimWeather; marine: SwimMarine;
  advice: "warning" | "check-locally" | "unknown"; flags: "unknown"; cautions: string[];
};
export type SwimSource = {id: string; title: string; url: string; licence: string; attribution: string; serviceUse: string};
export type SwimSnapshot = {
  checkedAt: string; lastAttemptAt?: string; mode: "local-prototype" | "public";
  beaches: SwimBeach[]; sources: SwimSource[]; errors: string[];
};
type Obj = Record<string, any>;
const obj = (value: unknown): Obj => value && typeof value === "object" && !Array.isArray(value) ? value as Obj : {};
function literal(value: unknown): string | null {
  if (typeof value === "string") return value;
  const x = obj(value); return typeof x._value === "string" ? x._value : null;
}
function uri(value: unknown): string | null { return typeof value === "string" ? value : typeof obj(value)._about === "string" ? obj(value)._about : null; }
function finite(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }
const round = (value: number, places = 1): number => Number(value.toFixed(places));

/** EA local date-times have no offset. Interpret explicitly in Europe/London, including BST. */
export function eaDateTime(value: unknown): string | null {
  const text = literal(value); if (!text) return null;
  if (/Z$|[+-]\d\d:\d\d$/.test(text)) return Number.isFinite(Date.parse(text)) ? new Date(text).toISOString() : null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text)) return null;
  const initial = Date.parse(text + "Z"); if (!Number.isFinite(initial)) return null;
  const london = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/London", timeZoneName: "longOffset"}).formatToParts(new Date(initial)).find(p => p.type === "timeZoneName")?.value || "GMT";
  const offset = /GMT([+-])(\d{2}):(\d{2})/.exec(london);
  const minutes = offset ? (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === "+" ? 1 : -1) : 0;
  return new Date(initial - minutes * 60_000).toISOString();
}
export function bathingSeason(at: string): boolean {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London", month: "2-digit", day: "2-digit"}).formatToParts(new Date(at));
  const month = Number(parts.find(p => p.type === "month")?.value);
  return month >= 5 && month <= 9;
}
export function unavailableQuality(checkedAt: string, sourceUrl: string, reason = "No beach-specific official water-quality update"): SwimWaterQuality {
  return {status: "unavailable", annualClass: null, annualYear: null, lastSampleAt: null, riskExpiresAt: null, riskIssuedAt: null, riskOrigin: null, checkedAt, sourceUrl, reason};
}
export function normalizeWaterQuality(raw: unknown, checkedAt: string, sourceUrl: string): SwimWaterQuality {
  const item = obj(raw), result = unavailableQuality(checkedAt, sourceUrl);
  const annual = obj(item.latestComplianceAssessment), classification = obj(annual.complianceClassification);
  result.annualClass = literal(classification.name);
  const year = /\/year\/(\d{4})/.exec(uri(annual) || ""); result.annualYear = year ? Number(year[1]) : null;
  const sample = /\/date\/(\d{4})(\d{2})(\d{2})\/time\/(\d{2})(\d{2})(\d{2})/.exec(uri(item.latestSampleAssessment) || "");
  if (sample) result.lastSampleAt = eaDateTime(`${sample[1]}-${sample[2]}-${sample[3]}T${sample[4]}:${sample[5]}:${sample[6]}`);
  const risk = obj(item.latestRiskPrediction);
  result.riskExpiresAt = eaDateTime(risk.expiresAt); result.riskIssuedAt = eaDateTime(risk.predictedAt);
  result.riskOrigin = literal(risk.prfOriginType);
  const now = Date.parse(checkedAt);
  // Explicitly open official incidents/suspensions take priority over normal/expired forecasts.
  const suspension = obj(item.latestActiveSuspension), incident = obj(item.latestOpenIncident);
  const isOpen = (record: Obj, startField: string, endField: string): boolean => {
    if (!Object.keys(record).length) return false;
    const start = eaDateTime(record[startField]), end = eaDateTime(record[endField]);
    return !!start && Date.parse(start) <= now && (!end || Date.parse(end) > now);
  };
  if (isOpen(suspension, "startOfSuspension", "endOfSuspension")) {
    result.status = "advice-against-bathing"; result.reason = "Environment Agency bathing advice in force"; return result;
  }
  if (isOpen(incident, "startOfIncident", "endOfIncident")) {
    result.status = "warning"; result.reason = "Environment Agency pollution incident reported"; return result;
  }
  const freshRisk = !!result.riskExpiresAt && Date.parse(result.riskExpiresAt) > now && !!result.riskIssuedAt && Date.parse(result.riskIssuedAt) <= now && now - Date.parse(result.riskIssuedAt) < 48 * 3600_000;
  const riskName = uri(risk.riskLevel)?.split("/").pop() || literal(obj(risk.riskLevel).name)?.toLowerCase();
  if (freshRisk && riskName === "increased") { result.status = "warning"; result.reason = "Environment Agency advises against bathing"; }
  else if (!bathingSeason(checkedAt)) { result.status = "out-of-season"; result.reason = "Outside the May–September monitoring season"; }
  else if (freshRisk && riskName === "normal") { result.status = "no-warning-issued"; result.reason = result.riskOrigin === "NON_PRF_SITE" ? "No official incident warning in the current update" : "No increased pollution-risk warning in the current update"; }
  else { result.reason = "No current official pollution update"; }
  return result;
}
export function normalizeEaCollection(raw: unknown): Obj[] {
  const items = obj(obj(raw).result).items;
  const expected = ["ukj2100-14800", "ukj2100-14850", "ukj2100-14900", "ukj2100-14950", "ukj2100-15000"];
  if (!Array.isArray(items) || expected.some(id => !items.some(item => obj(item).eubwidNotation === id))) throw new Error("Environment Agency bathing-water collection was invalid");
  return items.map(obj);
}
export function unavailableWeather(regionId: string, checkedAt: string, reason = "Weather forecast unavailable"): SwimWeather {
  const region = SWIM_REGIONS.find(p => p.id === regionId) || SWIM_REGIONS[1];
  return {status: "unavailable", windSpeedMph: null, windFromDegrees: null, gustMph: null, airTempC: null, validAt: null, updatedAt: null, checkedAt, regionId: region.id, forecastPoint: region.coordinates, sourceUrl: `${SWIM_MET_URL}?lat=${region.coordinates[1]}&lon=${region.coordinates[0]}`, reason};
}
export function normalizeWeather(raw: unknown, regionId: string, checkedAt: string): SwimWeather {
  const weather = unavailableWeather(regionId, checkedAt), properties = obj(obj(raw).properties), meta = obj(properties.meta);
  const series = properties.timeseries, now = Date.parse(checkedAt);
  if (!Array.isArray(series) || !Number.isFinite(Date.parse(meta.updated_at || ""))) throw new Error("MET Norway forecast was invalid");
  const rows = series.filter(row => Number.isFinite(Date.parse(row.time || ""))).sort((a,b) => Date.parse(a.time) - Date.parse(b.time));
  const row = rows.filter(row => Date.parse(row.time) <= now).at(-1) || rows[0];
  if (!row) throw new Error("MET Norway forecast had no dated periods");
  const details = obj(obj(obj(row.data).instant).details), speed = finite(details.wind_speed);
  weather.updatedAt = new Date(meta.updated_at).toISOString(); weather.validAt = new Date(row.time).toISOString();
  weather.windSpeedMph = speed === null ? null : round(speed * 2.2369362921);
  const gust = finite(details.wind_speed_of_gust); weather.gustMph = gust === null ? null : round(gust * 2.2369362921);
  weather.windFromDegrees = finite(details.wind_from_direction); weather.airTempC = finite(details.air_temperature);
  if (speed === null || speed < 0 || weather.windFromDegrees === null || weather.windFromDegrees < 0 || weather.windFromDegrees > 360 || meta.units?.wind_speed !== "m/s" || meta.units?.wind_from_direction !== "degrees" || meta.units?.air_temperature !== "celsius") throw new Error("MET Norway units or wind fields changed");
  weather.status = Math.abs(now - Date.parse(weather.validAt)) > 2 * 3600_000 || now - Date.parse(weather.updatedAt) > 12 * 3600_000 ? "stale" : "forecast";
  weather.reason = "Regional model forecast · wind direction is from";
  return weather;
}
/** The free hosted Open-Meteo service excludes ad-supported/commercial use. */
export function isLocalSwimRequest(url: string): boolean {
  try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname.toLowerCase()); } catch { return false; }
}
export function unavailableMarine(checkedAt: string, reason = "Marine forecast unavailable on this service"): SwimMarine {
  return {status: "unavailable", waveHeightM: null, waveFromDegrees: null, wavePeriodS: null, seaTemperatureC: null, validAt: null, checkedAt, sourceUrl: "https://open-meteo.com/en/docs/marine-weather-api", modelPoint: null, reason};
}
export function normalizeMarine(raw: unknown, checkedAt: string, localPrototype: boolean): SwimMarine {
  if (!localPrototype) return unavailableMarine(checkedAt, "Commercial marine service not configured");
  const data = obj(raw), current = obj(data.current), units = obj(data.current_units);
  if (units.wave_height !== "m" || units.sea_surface_temperature !== "°C" || typeof current.time !== "string") throw new Error("Marine forecast units or fields changed");
  // API request uses timezone=GMT, so source's offset-free timestamp is UTC.
  const validAt = Date.parse(current.time + (/Z$|[+-]\d\d:\d\d$/.test(current.time) ? "" : "Z"));
  if (!Number.isFinite(validAt)) throw new Error("Marine forecast date was invalid");
  return {status: Math.abs(Date.parse(checkedAt) - validAt) > 2 * 3600_000 ? "stale" : "local-prototype", waveHeightM: finite(current.wave_height), waveFromDegrees: finite(current.wave_direction), wavePeriodS: finite(current.wave_period), seaTemperatureC: finite(current.sea_surface_temperature), validAt: new Date(validAt).toISOString(), checkedAt, sourceUrl: SWIM_MARINE_URL, modelPoint: finite(data.longitude) !== null && finite(data.latitude) !== null ? [data.longitude, data.latitude] : null, reason: "Local non-commercial prototype · modelled offshore conditions"};
}
export function withSwimAdvice(beach: SwimBeach): SwimBeach {
  const warning = ["warning", "advice-against-bathing"].includes(beach.waterQuality.status);
  const unknown = beach.weather.status !== "forecast" && beach.waterQuality.status === "unavailable";
  const cold = beach.marine.status === "local-prototype" && beach.marine.seaTemperatureC !== null && beach.marine.seaTemperatureC < 15;
  return {...beach, flags: "unknown", advice: warning ? "warning" : unknown ? "unknown" : "check-locally", cautions: [...(cold ? ["cold-water"] : []), "check-beach-flags", ...(beach.waterQuality.status === "out-of-season" ? ["water-quality-out-of-season"] : [])]};
}
/** Saved values retain their evidence dates; a failed refresh never makes a warning current. */
export function datedSwimFallback(snapshot: SwimSnapshot, now: string, publicMode = true): SwimSnapshot {
  return {...snapshot, mode: publicMode ? "public" : "local-prototype", lastAttemptAt: now, beaches: snapshot.beaches.map(beach => {
    const water = {...beach.waterQuality};
    if (Date.parse(now) - Date.parse(water.checkedAt) > SWIM_CACHE_MS) {
      water.status = bathingSeason(now) ? "unavailable" : "out-of-season";
      water.reason = bathingSeason(now) ? "Saved official result · current update unavailable" : "Outside the May–September monitoring season";
    }
    const weather = {...beach.weather};
    if (weather.validAt && Math.abs(Date.parse(now) - Date.parse(weather.validAt)) > 2 * 3600_000) weather.status = "stale";
    return withSwimAdvice({...beach, waterQuality: water, weather, marine: publicMode ? unavailableMarine(beach.marine.checkedAt, "Commercial marine service not configured") : {...beach.marine, status: beach.marine.status === "unavailable" ? "unavailable" : "stale"}});
  })};
}
