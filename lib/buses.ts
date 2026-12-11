import type {FeatureCollection, MapFeature, MapLayer} from "./map.ts";

export const BODS_BULK_URL = "https://data.bus-data.dft.gov.uk/avl/download/bulk_archive";
export const BUS_BBOX: [number, number, number, number] = [-.3, 50.79, .10, 50.93];
export const BUS_MAX_AGE_MS = 5 * 60_000;
const MAX_ZIP_BYTES = 16 * 1024 * 1024;
const MAX_XML_BYTES = 80 * 1024 * 1024;
const MAX_RECORD_CHARS = 128 * 1024;
const LICENCE_URL = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";

export type BusSnapshot = {
  checkedAt: string;
  responseTimestamp: string;
  features: FeatureCollection;
  layer: MapLayer;
  nationalRecords: number;
  staleCount: number;
};

function unescapeXml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, entity => {
    const named: Record<string, string> = {"&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'"};
    if (named[entity]) return named[entity];
    const hex = entity.startsWith("&#x");
    const code = parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  }).trim();
}

function tag(xml: string, name: string): string {
  const prefix = "(?:[A-Za-z_][\\w.-]*:)?";
  const match = new RegExp(`<${prefix}${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${prefix}${name}\\s*>`).exec(xml);
  return match ? unescapeXml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")) : "";
}

function busFeature(xml: string, checkedAt: string, responseTimestamp: string): {feature?: MapFeature; stale?: boolean} {
  const longitudeText = tag(xml, "Longitude"), latitudeText = tag(xml, "Latitude");
  if (!longitudeText || !latitudeText) return {};
  const lon = Number(longitudeText), lat = Number(latitudeText);
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < BUS_BBOX[0] || lon > BUS_BBOX[2] || lat < BUS_BBOX[1] || lat > BUS_BBOX[3]) return {};
  const observedAt = tag(xml, "RecordedAtTime"), validUntil = tag(xml, "ValidUntilTime");
  const observed = Date.parse(observedAt), now = Date.parse(checkedAt), expiry = Date.parse(validUntil);
  const age = now - observed;
  if (!Number.isFinite(observed) || age > BUS_MAX_AGE_MS || age < -120_000 || (Number.isFinite(expiry) && expiry < now)) return {stale: true};
  const operatorRef = tag(xml, "OperatorRef"), vehicleRef = tag(xml, "VehicleRef");
  const route = tag(xml, "PublishedLineName") || tag(xml, "LineRef");
  if (!operatorRef || !vehicleRef || !route) return {};
  const id = `live-buses:${operatorRef}:${vehicleRef}`;
  const origin = tag(xml, "OriginName").replace(/_/g, " "), destination = tag(xml, "DestinationName").replace(/_/g, " ");
  const bearingText = tag(xml, "Bearing"), rawBearing = Number(bearingText);
  const bearing = bearingText && Number.isFinite(rawBearing) && rawBearing >= 0 && rawBearing <= 360 ? rawBearing : null;
  const operator = operatorRef === "BHBC" ? "Brighton & Hove Buses" : operatorRef;
  return {feature: {
    type: "Feature", id, geometry: {type: "Point", coordinates: [lon, lat]},
    properties: {
      id, layerId: "live-buses", title: `Bus ${route}${destination ? ` · ${destination}` : ""}`,
      summary: `${operator} vehicle ${vehicleRef}${origin ? ` from ${origin}` : ""}. Position reported by the operator through BODS.`,
      sourceUrl: "https://www.gov.uk/guidance/find-and-use-bus-open-data", sourceDate: observedAt, checkedAt,
      status: "Reported bus position", temporalKind: "monitoring", colour: "#326f85",
      locationNote: "Real operator-reported location. Positions disappear after five minutes without a fresh observation; movement is never simulated.",
      operatorRef, vehicleRef, operator, route, lineRef: tag(xml, "LineRef"), bearing, iconKind: "bus",
      direction: tag(xml, "DirectionRef"), origin, destination, observedAt, validUntil: validUntil || null,
      responseTimestamp, feedUrl: BODS_BULK_URL, licence: "Open Government Licence v3.0", licenceUrl: LICENCE_URL,
      facts: [{label: "Route", value: route}, {label: "Vehicle", value: vehicleRef}, {label: "Operator", value: operator}, {label: "Position reported (UTC)", value: observedAt}, ...(destination ? [{label: "Towards", value: destination}] : [])],
    },
  }};
}

/** Parse incrementally: retain one VehicleActivity, rather than the national XML string. */
export async function parseBodsStream(stream: ReadableStream<Uint8Array>, checkedAt = new Date().toISOString()): Promise<BusSnapshot> {
  if (!Number.isFinite(Date.parse(checkedAt))) throw new Error("Invalid bus check time.");
  const reader = stream.getReader(), decoder = new TextDecoder();
  const vehicles = new Map<string, MapFeature>();
  let buffer = "", byteCount = 0, responseTimestamp = "", nationalRecords = 0, staleCount = 0;
  const open = /<(?:[A-Za-z_][\w.-]*:)?VehicleActivity(?:\s[^>]*)?>/;
  const close = /<\/(?:[A-Za-z_][\w.-]*:)?VehicleActivity\s*>/;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      byteCount += chunk.value.byteLength;
      if (byteCount > MAX_XML_BYTES) throw new Error("Bus XML exceeded its size limit.");
      buffer += decoder.decode(chunk.value, {stream: true});
      if (!responseTimestamp) responseTimestamp = tag(buffer, "ResponseTimestamp");
      let start: RegExpExecArray | null;
      while ((start = open.exec(buffer))) {
        if (start.index > 0) buffer = buffer.slice(start.index);
        const end = close.exec(buffer);
        if (!end) break;
        const xml = buffer.slice(0, end.index + end[0].length);
        if (xml.length > MAX_RECORD_CHARS) throw new Error("Bus record exceeded its size limit.");
        buffer = buffer.slice(xml.length);
        nationalRecords++;
        const result = busFeature(xml, checkedAt, responseTimestamp);
        if (result.stale) staleCount++;
        if (result.feature) {
          const id = result.feature.properties.id, previous = vehicles.get(id);
          if (!previous || Date.parse(previous.properties.sourceDate || "") < Date.parse(result.feature.properties.sourceDate || "")) vehicles.set(id, result.feature);
        }
      }
      if (buffer.length > MAX_RECORD_CHARS) throw new Error("Bus XML did not contain bounded records.");
    }
    buffer += decoder.decode();
    if (open.test(buffer)) throw new Error("Bus XML ended in an incomplete record.");
    if (!responseTimestamp || !Number.isFinite(Date.parse(responseTimestamp)) || !nationalRecords) throw new Error("BODS did not return a valid vehicle feed.");
    const features: FeatureCollection = {type: "FeatureCollection", features: [...vehicles.values()]};
    const layer: MapLayer = {
      id: "live-buses", title: "Bus positions", group: "Travel & alerts", description: "Actual operator-reported bus positions from the DfT Bus Open Data Service.",
      colour: "#326f85", count: features.features.length, defaultOn: false, kind: "monitoring", sourceUrl: "https://www.gov.uk/guidance/find-and-use-bus-open-data",
      downloadUrls: [BODS_BULK_URL], licence: "Open Government Licence v3.0", licenceUrl: LICENCE_URL,
      attribution: "Contains public sector information licensed under the Open Government Licence v3.0. Source: DfT Bus Open Data Service.",
      checkedAt, sourceDate: responseTimestamp, updateFrequency: "Refresh centrally every 60 seconds; source vehicle observations vary.",
      coverageNote: "Brighton & Hove and nearby approaches. Only vehicles observed within five minutes are included. Coverage depends on operator reporting; no simulated positions.",
    };
    return {checkedAt, responseTimestamp, features, layer, nationalRecords, staleCount};
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Locate siri.xml via the ZIP central directory (data descriptors are supported). */
export async function parseBodsZip(input: ArrayBuffer | Uint8Array, checkedAt = new Date().toISOString()): Promise<BusSnapshot> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_ZIP_BYTES) throw new Error("Bus archive size was invalid.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.byteLength - 22;
  const minimum = Math.max(0, bytes.byteLength - 65557);
  for (; end >= minimum && view.getUint32(end, true) !== 0x06054b50; end--);
  if (end < minimum || end + 22 + view.getUint16(end + 20, true) !== bytes.byteLength) throw new Error("Bus ZIP directory was invalid.");
  const entries = view.getUint16(end + 10, true), directorySize = view.getUint32(end + 12, true);
  let cursor = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || entries > 1000 || cursor + directorySize > end) throw new Error("Unsupported bus ZIP directory.");
  for (let index = 0; index < entries; index++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Bus ZIP entry was invalid.");
    const flags = view.getUint16(cursor + 8, true), compression = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true), plainSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true);
    const local = view.getUint32(cursor + 42, true), next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > end) throw new Error("Bus ZIP filename was invalid.");
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor = next;
    if (name !== "siri.xml") continue;
    if ((flags & 1) || (compression !== 0 && compression !== 8) || plainSize > MAX_XML_BYTES || local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new Error("Unsupported bus XML archive entry.");
    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (dataStart + compressedSize > bytes.length || !compressedSize) throw new Error("Bus ZIP entry was truncated.");
    const data = new Uint8Array(bytes.subarray(dataStart, dataStart + compressedSize));
    if (compression === 0) {
      return parseBodsStream(new ReadableStream<Uint8Array>({start(controller) {controller.enqueue(data); controller.close();}}), checkedAt);
    }
    let offset = 0;
    const stream = new ReadableStream<BufferSource>({pull(controller) {
      if (offset >= data.length) {controller.close(); return;}
      const next = Math.min(offset + 16_384, data.length);
      controller.enqueue(data.subarray(offset, next)); offset = next;
    }});
    return parseBodsStream(stream.pipeThrough(new DecompressionStream("deflate-raw")), checkedAt);
  }
  throw new Error("Bus ZIP contained no siri.xml.");
}
