export const BODS_DISRUPTIONS_URL = "https://data.bus-data.dft.gov.uk/disruptions/download/bulk_archive";
export const BUS_DISRUPTIONS_SOURCE_URL = "https://data.bus-data.dft.gov.uk/disruptions/";
export const BUS_OPERATOR_UPDATES_URL = "https://www.buses.co.uk/service-updates";
export const BUS_DISRUPTIONS_MAX_AGE_MS = 10 * 60_000;
const XML_NS = "http://www.siri.org.uk/siri";
const MAX_ZIP_BYTES = 8 * 1024 * 1024, MAX_XML_BYTES = 32 * 1024 * 1024;
const MAX_RECORD_CHARS = 512 * 1024, MAX_TOKEN_CHARS = 128 * 1024, MAX_RECORDS = 20_000;
const BBOX = [-.3, 50.79, .1, 50.93];

export type BusDisruptionPeriod = {start: string; end: string | null};
export type BusDisruptionLine = {operatorRefs: string[]; lineRef: string; publishedLineName: string; directions: string[]};
export type BusDisruptionStop = {ref: string; name: string; coordinates: [number, number] | null};
export type BusDisruptionConsequence = {
  operatorRefs: string[]; routes: string[]; lines: BusDisruptionLine[];
  allOperators: boolean; allLines: boolean; stops: BusDisruptionStop[]; advice: string;
  conditions: string[]; period: BusDisruptionPeriod | null; blockingJourneyPlanner: boolean | null;
  severity: string;
};
export type BusDisruption = {
  id: string; title: string; summary: string; operatorRefs: string[]; routes: string[];
  periods: BusDisruptionPeriod[]; publicationWindow: BusDisruptionPeriod | null;
  temporalStatus: "active" | "upcoming" | "between-periods"; progress: string;
  planned: boolean | null; reason: string; conditions: string[]; consequences: BusDisruptionConsequence[];
  mode: "live-siri-sx" | "manual-review"; sourceUrl: string; checkedAt: string;
  sourceTimestamp: string | null;
  provenance: {label: string; sourceUrl: string; checkedAt: string; sourceTimestamp: string | null};
  scope: "operator" | "routes" | "local-stops" | "local-area";
  participantRef?: string; situationNumber?: string; version?: string; sourcePeriodText?: string;
};
export type BusDisruptionSnapshot = {
  checkedAt: string; responseTimestamp: string | null;
  status: "live" | "partial" | "stale" | "unavailable";
  coverageNote: string; sourceUrl: string; feedUrl: string;
  nationalRecords: number; bhbcRecords: number; manualRecords: number; records: BusDisruption[];
};

type XmlNode = {name: string; text: string; children: XmlNode[]};
type Frame = {qname: string; node: XmlNode; namespaces: Record<string, string>; siri: boolean};
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
const children = (node: XmlNode | undefined, name: string) => node?.children.filter(x => x.name === name) || [];
const child = (node: XmlNode | undefined, name: string) => children(node, name)[0];
const value = (node: XmlNode | undefined, name: string) => child(node, name)?.text.trim() || "";
const bool = (text: string): boolean | null => text === "true" || text === "1" ? true : text === "false" || text === "0" ? false : null;
const validTime = (text: string) => /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(text) && Number.isFinite(Date.parse(text));
const normalRoute = (text: string) => text.trim().replace(/_/g, " ").replace(/\s+/g, " ").toUpperCase();
const localPoint = (point: [number, number] | null) => !!point && point[0] >= BBOX[0] && point[0] <= BBOX[2] && point[1] >= BBOX[1] && point[1] <= BBOX[3];

function decodeXml(text: string): string {
  return text.replace(/&([^;\s<&]*);|&/g, (entity, code: string | undefined) => {
    const named: Record<string, string> = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'"};
    if (code && Object.hasOwn(named, code)) return named[code];
    if (!code || !/^#(?:\d+|x[\da-fA-F]+)$/.test(code)) throw new Error("Unsupported XML entity in disruption feed.");
    const number = code[1] === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    if (!(number === 9 || number === 10 || number === 13 || number >= 32 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) && number !== 0xfffe && number !== 0xffff)) throw new Error("Invalid XML character.");
    return String.fromCodePoint(number);
  });
}

function period(node: XmlNode | undefined): BusDisruptionPeriod | null {
  if (!node) return null;
  const start = value(node, "StartTime"), end = value(node, "EndTime");
  if (!validTime(start) || end && (!validTime(end) || Date.parse(end) < Date.parse(start))) throw new Error("Invalid disruption period.");
  // Unsupported recurrence must never silently become a continuous disruption.
  if (node.children.some(x => !["StartTime", "EndTime"].includes(x.name))) throw new Error("Unsupported disruption period constraint.");
  return {start, end: end || null};
}

export function disruptionTemporalStatus(periods: BusDisruptionPeriod[], now: number): BusDisruption["temporalStatus"] | null {
  if (periods.some(p => Date.parse(p.start) <= now && (!p.end || Date.parse(p.end) > now))) return "active";
  const future = periods.filter(p => Date.parse(p.start) > now);
  if (!future.length) return null;
  return periods.some(p => Date.parse(p.start) <= now) ? "between-periods" : "upcoming";
}

function affectedOperators(node: XmlNode | undefined): string[] {
  return unique(children(node, "AffectedOperator").map(x => value(x, "OperatorRef")));
}

function consequence(node: XmlNode, inherited: XmlNode | undefined): BusDisruptionConsequence {
  const affects = child(node, "Affects") || inherited, operators = child(affects, "Operators");
  const globalOperators = affectedOperators(operators), lines: BusDisruptionLine[] = [];
  let allLines = false;
  for (const network of children(child(affects, "Networks"), "AffectedNetwork")) {
    const mode = value(network, "VehicleMode");
    if (mode && mode !== "bus" && mode !== "coach") continue;
    const inheritedOperators = affectedOperators(network);
    const networkOperators = inheritedOperators.length ? inheritedOperators : globalOperators;
    allLines ||= !!child(network, "AllLines");
    for (const line of children(network, "AffectedLine")) {
      const ownOperators = affectedOperators(line);
      lines.push({operatorRefs: ownOperators.length ? ownOperators : networkOperators, lineRef: value(line, "LineRef"), publishedLineName: value(line, "PublishedLineName"), directions: children(line, "Direction").map(x => value(x, "DirectionRef")).filter(Boolean)});
    }
  }
  const stops: BusDisruptionStop[] = [];
  for (const stop of children(child(affects, "StopPoints"), "AffectedStopPoint")) {
    const modes = children(child(stop, "AffectedModes"), "Mode").map(x => value(x, "VehicleMode"));
    if (modes.length && !modes.some(x => x === "bus" || x === "coach")) continue;
    const location = child(stop, "Location"), lon = value(location, "Longitude"), lat = value(location, "Latitude");
    const coordinates: [number, number] | null = lon && lat && Number.isFinite(Number(lon)) && Number.isFinite(Number(lat)) && Math.abs(Number(lon)) <= 180 && Math.abs(Number(lat)) <= 90 ? [Number(lon), Number(lat)] : null;
    stops.push({ref: value(stop, "StopPointRef"), name: value(stop, "StopPointName"), coordinates});
  }
  return {
    operatorRefs: unique([...globalOperators, ...lines.flatMap(x => x.operatorRefs)]),
    routes: unique(lines.map(x => x.publishedLineName || x.lineRef)), lines,
    allOperators: !!child(operators, "AllOperators"), allLines, stops,
    advice: value(child(node, "Advice"), "Details"), conditions: children(node, "Condition").map(x => x.text.trim()),
    period: period(child(node, "Period")), blockingJourneyPlanner: bool(value(child(node, "Blocking"), "JourneyPlanner")), severity: value(node, "Severity"),
  };
}

function situation(node: XmlNode, checkedAt: string): BusDisruption | null {
  const participantRef = value(node, "ParticipantRef"), situationNumber = value(node, "SituationNumber");
  if (!participantRef || !situationNumber) return null;
  const progress = value(node, "Progress");
  if (progress && !["open", "published", "closing"].includes(progress)) return null;
  const now = Date.parse(checkedAt), publicationWindow = period(child(node, "PublicationWindow"));
  if (publicationWindow && (Date.parse(publicationWindow.start) > now || publicationWindow.end && Date.parse(publicationWindow.end) <= now)) return null;
  const periods = children(node, "ValidityPeriod").map(x => period(x)!);
  const temporalStatus = disruptionTemporalStatus(periods, now);
  if (!temporalStatus) return null;
  const inherited = child(node, "Affects");
  let consequences = children(child(node, "Consequences"), "Consequence").map(x => consequence(x, inherited));
  if (!consequences.length && inherited) consequences = [consequence(node, inherited)];
  consequences = consequences.filter(x => !x.period || disruptionTemporalStatus([x.period], now));
  const operatorRefs = unique(consequences.flatMap(x => x.operatorRefs)), routes = unique(consequences.flatMap(x => x.routes));
  const localStops = consequences.some(x => x.stops.some(s => localPoint(s.coordinates)));
  const scopes = [inherited, ...children(child(node, "Consequences"), "Consequence").map(x => child(x, "Affects"))];
  const localArea = scopes.some(x => children(child(x, "Places"), "AffectedPlace").some(p => value(p, "PlaceName").toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "") === "brightonandhove"));
  if (!operatorRefs.includes("BHBC") && !localStops && !localArea) return null;
  const sourceUrl = children(child(node, "InfoLinks"), "InfoLink").map(x => value(x, "Uri")).find(x => /^https?:\/\//i.test(x)) || BUS_DISRUPTIONS_SOURCE_URL;
  const sourceTimestamp = value(node, "VersionedAtTime") || value(node, "CreationTime") || null;
  return {
    id: `siri-sx:${participantRef}:${situationNumber}`, title: value(node, "Summary") || "Reported bus disruption", summary: value(node, "Description"),
    operatorRefs, routes, periods, publicationWindow, temporalStatus, progress: progress || "open", planned: bool(value(node, "Planned")),
    reason: ["MiscellaneousReason", "EquipmentReason", "PersonnelReason", "EnvironmentReason"].map(name => value(node, name)).find(Boolean) || "unknown",
    conditions: unique(consequences.flatMap(x => x.conditions)), consequences,
    mode: "live-siri-sx", sourceUrl, checkedAt, sourceTimestamp,
    provenance: {label: "DfT BODS SIRI-SX", sourceUrl, checkedAt, sourceTimestamp},
    scope: routes.length ? "routes" : operatorRefs.includes("BHBC") ? "operator" : localStops ? "local-stops" : "local-area",
    participantRef, situationNumber, version: value(node, "Version"),
  };
}

/** A bounded pull tokenizer; no DOM, Node APIs, DTDs or external entities. */
export async function parseBodsDisruptionsStream(stream: ReadableStream<Uint8Array>, checkedAt = new Date().toISOString()): Promise<BusDisruptionSnapshot> {
  if (!validTime(checkedAt)) throw new Error("Invalid disruption check time.");
  const reader = stream.getReader(), decoder = new TextDecoder("utf-8", {fatal: true}), stack: Frame[] = [];
  const records = new Map<string, BusDisruption>();
  let buffer = "", bytes = 0, recordChars = 0, inRecord = false, rootSeen = false, rootClosed = false, situationsSeen = false;
  let responseTimestamp = "", nationalRecords = 0, bhbcRecords = 0;
  const path = () => stack.map(x => x.node.name).join("/");
  function content(text: string, cdata = false) {
    if (!stack.length) {if (text.replace(/^\uFEFF/, "").trim()) throw new Error("Text outside disruption XML root."); return;}
    const top = stack[stack.length - 1];
    if (inRecord || top.node.name === "ResponseTimestamp" || top.node.name === "Status") {
      top.node.text += cdata ? text : decodeXml(text);
      if (top.node.text.length > MAX_TOKEN_CHARS) throw new Error("Disruption XML text exceeded its limit.");
    } else if (text.trim()) decodeXml(text);
  }
  function close(qname: string) {
    const frame = stack.pop();
    if (!frame || frame.qname !== qname) throw new Error("Mismatched disruption XML element.");
    const fullPath = [...stack.map(x => x.node.name), frame.node.name].join("/");
    if (frame.siri && fullPath === "Siri/ServiceDelivery/ResponseTimestamp") responseTimestamp = frame.node.text.trim();
    if (frame.siri && frame.node.name === "Status" && bool(frame.node.text.trim()) === false) throw new Error("SIRI-SX returned an unsuccessful status.");
    if (inRecord && frame.node.name === "PtSituationElement" && fullPath === "Siri/ServiceDelivery/SituationExchangeDelivery/Situations/PtSituationElement") {
      inRecord = false;
      if (++nationalRecords > MAX_RECORDS) throw new Error("Disruption record count exceeded its limit.");
      const record = situation(frame.node, checkedAt);
      if (record) {
        if (record.operatorRefs.includes("BHBC")) bhbcRecords++;
        const previous = records.get(record.id);
        if (!previous || Number(record.version) > Number(previous.version) || Date.parse(record.sourceTimestamp || "") > Date.parse(previous.sourceTimestamp || "")) records.set(record.id, record);
      }
    } else if (inRecord && stack.length && frame.siri) stack[stack.length - 1].node.children.push(frame.node);
    if (!stack.length) rootClosed = true;
  }
  function token(text: string) {
    if (inRecord) {recordChars += text.length; if (recordChars > MAX_RECORD_CHARS) throw new Error("Disruption record exceeded its limit.");}
    if (!text.startsWith("<")) {content(text); return;}
    if (text.startsWith("<!--")) {if (text.slice(4, -3).includes("--")) throw new Error("Malformed XML comment."); return;}
    if (text.startsWith("<![CDATA[")) {if (!stack.length) throw new Error("CDATA outside XML root."); content(text.slice(9, -3), true); return;}
    if (text.startsWith("<?")) {if (!/^<\?xml\s[^?]*\?>$/.test(text) || rootSeen) throw new Error("Unsupported XML processing instruction."); return;}
    if (text.startsWith("<!")) throw new Error("DTD and entity declarations are not supported.");
    const end = /^<\/([A-Za-z_][\w.:-]*)\s*>$/.exec(text);
    if (end) {close(end[1]); return;}
    const start = /^<([A-Za-z_][\w.:-]*)([\s\S]*?)(\/?)>$/.exec(text);
    if (!start) throw new Error("Malformed disruption XML element.");
    const attrs: Record<string, string> = {}, rest = start[2]; let cursor = 0;
    while (cursor < rest.length) {
      const attr = /^\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/.exec(rest.slice(cursor));
      if (!attr) {if (rest.slice(cursor).trim()) throw new Error("Malformed XML attribute."); break;}
      if (Object.hasOwn(attrs, attr[1])) throw new Error("Duplicate XML attribute.");
      attrs[attr[1]] = decodeXml(attr[2] ?? attr[3]); cursor += attr[0].length;
    }
    const namespaces = {...stack[stack.length - 1]?.namespaces};
    for (const [key, val] of Object.entries(attrs)) {if (key === "xmlns") namespaces[""] = val; else if (key.startsWith("xmlns:")) namespaces[key.slice(6)] = val;}
    const parts = start[1].split(":"), prefix = parts.length === 2 ? parts[0] : "", name = parts[parts.length - 1];
    if (parts.length > 2 || prefix && !namespaces[prefix]) throw new Error("Invalid XML namespace prefix.");
    const siri = namespaces[prefix] === XML_NS;
    if (!stack.length) {if (rootSeen || rootClosed || name !== "Siri" || !siri) throw new Error("Invalid SIRI-SX XML root."); rootSeen = true;}
    if (stack.length >= 64) throw new Error("Disruption XML depth exceeded its limit.");
    const fullPath = `${path()}/${name}`;
    if (siri && fullPath === "Siri/ServiceDelivery/SituationExchangeDelivery/Situations") situationsSeen = true;
    if (siri && fullPath === "Siri/ServiceDelivery/SituationExchangeDelivery/Situations/PtSituationElement") {inRecord = true; recordChars = text.length;}
    stack.push({qname: start[1], node: {name: siri ? name : `foreign:${name}`, text: "", children: []}, namespaces, siri});
    if (start[3]) close(start[1]);
  }
  function drain(final = false) {
    while (buffer) {
      if (buffer[0] !== "<") {const at = buffer.indexOf("<"); if (at < 0 && !final) break; const size = at < 0 ? buffer.length : at; token(buffer.slice(0, size)); buffer = buffer.slice(size); continue;}
      let end = -1;
      if (buffer.startsWith("<!--")) {const at = buffer.indexOf("-->", 4); if (at >= 0) end = at + 3;}
      else if (buffer.startsWith("<![CDATA[")) {const at = buffer.indexOf("]]>", 9); if (at >= 0) end = at + 3;}
      else if (buffer.startsWith("<?")) {const at = buffer.indexOf("?>", 2); if (at >= 0) end = at + 2;}
      else {let quote = ""; for (let i = 1; i < buffer.length; i++) {const char = buffer[i]; if (quote) {if (char === quote) quote = "";} else if (char === '"' || char === "'") quote = char; else if (char === ">") {end = i + 1; break;}}}
      if (end < 0) break;
      token(buffer.slice(0, end)); buffer = buffer.slice(end);
    }
    if (buffer.length > MAX_TOKEN_CHARS) throw new Error("Disruption XML token exceeded its limit.");
    if (final && buffer) throw new Error("Incomplete disruption XML token.");
  }
  try {
    while (true) {const next = await reader.read(); if (next.done) break; bytes += next.value.byteLength; if (bytes > MAX_XML_BYTES) throw new Error("Disruption XML exceeded its size limit."); buffer += decoder.decode(next.value, {stream: true}); drain();}
    buffer += decoder.decode(); drain(true);
    if (stack.length || !rootClosed || !situationsSeen || !validTime(responseTimestamp)) throw new Error("Incomplete or invalid SIRI-SX feed.");
    const age = Date.parse(checkedAt) - Date.parse(responseTimestamp), stale = age > BUS_DISRUPTIONS_MAX_AGE_MS || age < -120_000;
    return {checkedAt, responseTimestamp, status: stale ? "stale" : bhbcRecords ? "live" : "partial",
      coverageNote: stale ? "The BODS disruption snapshot is stale; live records are withheld. Check the operator before travelling." : bhbcRecords ? "BODS reports Brighton & Hove operator notices. Reporting is incomplete; an empty route result does not confirm normal service." : "No Brighton & Hove operator notices were present in this BODS snapshot. Live operator coverage is unverified; this does not mean there are no disruptions.",
      sourceUrl: BUS_DISRUPTIONS_SOURCE_URL, feedUrl: BODS_DISRUPTIONS_URL, nationalRecords, bhbcRecords, manualRecords: 0, records: stale ? [] : [...records.values()]};
  } finally {await reader.cancel().catch(() => {}); reader.releaseLock();}
}

const CRC_TABLE = Array.from({length: 256}, (_, index) => {let crc = index; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ crc >>> 1 : crc >>> 1; return crc >>> 0;});

/** Private ZIP extraction: SX uses sirisx.xml, independently of the VM parser. */
export async function parseBodsDisruptionsZip(input: ArrayBuffer | Uint8Array, checkedAt = new Date().toISOString()): Promise<BusDisruptionSnapshot> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 22 || bytes.length > MAX_ZIP_BYTES) throw new Error("Disruption archive size was invalid.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  for (const min = Math.max(0, bytes.length - 65557); end >= min && view.getUint32(end, true) !== 0x06054b50; end--);
  if (end < Math.max(0, bytes.length - 65557) || end + 22 + view.getUint16(end + 20, true) !== bytes.length) throw new Error("Invalid disruption ZIP directory.");
  const count = view.getUint16(end + 10, true), dirSize = view.getUint32(end + 12, true), dirStart = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || count !== view.getUint16(end + 8, true) || count > 100 || dirStart + dirSize > end) throw new Error("Unsupported disruption ZIP directory.");
  let cursor = dirStart, entry: {data: Uint8Array; method: number; plain: number; crc: number} | undefined;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > dirStart + dirSize || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Invalid disruption ZIP entry.");
    const flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true), crc = view.getUint32(cursor + 16, true);
    const compressed = view.getUint32(cursor + 20, true), plain = view.getUint32(cursor + 24, true), names = view.getUint16(cursor + 28, true);
    const next = cursor + 46 + names + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true), local = view.getUint32(cursor + 42, true);
    if (next > dirStart + dirSize) throw new Error("Invalid disruption ZIP filename.");
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + names)); cursor = next;
    if (name !== "sirisx.xml") continue;
    if (entry || flags & 1 || ![0, 8].includes(method) || plain > MAX_XML_BYTES || local + 30 > dirStart || view.getUint32(local, true) !== 0x04034b50 || view.getUint16(local + 8, true) !== method || view.getUint16(local + 6, true) !== flags) throw new Error("Unsupported disruption ZIP XML entry.");
    const localNameSize = view.getUint16(local + 26, true), dataStart = local + 30 + localNameSize + view.getUint16(local + 28, true);
    if (new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + localNameSize)) !== name || !compressed || dataStart + compressed > dirStart) throw new Error("Truncated disruption ZIP entry.");
    entry = {data: bytes.subarray(dataStart, dataStart + compressed), method, plain, crc};
  }
  if (cursor !== dirStart + dirSize || !entry) throw new Error("Disruption ZIP contained no sirisx.xml.");
  let offset = 0;
  const data = entry.data, plainSize = entry.plain, expectedCrc = entry.crc;
  const inflated = entry.method === 0
    ? new ReadableStream<Uint8Array>({start(controller) {controller.enqueue(data); controller.close();}})
    : new ReadableStream<BufferSource>({pull(controller) {if (offset >= data.length) {controller.close(); return;} const next = Math.min(offset + 16384, data.length); controller.enqueue(new Uint8Array(data.subarray(offset, next))); offset = next;}}).pipeThrough(new DecompressionStream("deflate-raw"));
  let size = 0, crc = 0xffffffff;
  const verified = inflated.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({transform(chunk, controller) {size += chunk.length; if (size > MAX_XML_BYTES || size > plainSize) throw new Error("Inflated disruption XML exceeded its size limit."); for (const byte of chunk) crc = CRC_TABLE[(crc ^ byte) & 255] ^ crc >>> 8; controller.enqueue(chunk);}, flush() {if (size !== plainSize || (crc ^ 0xffffffff) >>> 0 !== expectedCrc) throw new Error("Disruption ZIP integrity check failed.");}}));
  return parseBodsDisruptionsStream(verified, checkedAt);
}

export function disruptionMatchesRoute(record: BusDisruption, route = "all", operatorRef = "BHBC"): boolean {
  const operator = operatorRef.toUpperCase(), selected = normalRoute(route);
  if (record.operatorRefs.length && !record.operatorRefs.includes(operator)) return false;
  if (selected === "ALL") return true;
  if (!record.routes.length) return record.scope !== "routes";
  if (record.consequences.length) return record.consequences.some(c => c.lines.some(line => (!line.operatorRefs.length || line.operatorRefs.includes(operator)) && [line.lineRef, line.publishedLineName].some(name => normalRoute(name) === selected)));
  return record.routes.some(name => normalRoute(name) === selected);
}

export const filterDisruptionsForRoute = (records: BusDisruption[], route = "all", operatorRef = "BHBC") => records.filter(record => disruptionMatchesRoute(record, route, operatorRef));

/** Re-evaluate on the client as time passes, including while a map stays open. */
export function visibleBusDisruptions(records: BusDisruption[], now: Date | string | number = new Date()): BusDisruption[] {
  const instant = now instanceof Date ? now.getTime() : typeof now === "number" ? now : Date.parse(now);
  if (!Number.isFinite(instant)) return [];
  return records.flatMap(record => {
    if (record.progress && !["open", "published", "closing"].includes(record.progress)) return [];
    const window = record.publicationWindow;
    if (window && (Date.parse(window.start) > instant || window.end && Date.parse(window.end) <= instant)) return [];
    const temporalStatus = disruptionTemporalStatus(record.periods, instant);
    if (!temporalStatus) return [];
    const consequences = record.consequences.filter(c => !c.period || disruptionTemporalStatus([c.period], instant));
    if (record.consequences.length && !consequences.length) return [];
    return [{...record, temporalStatus, consequences,
      ...(record.consequences.length ? {operatorRefs: unique(consequences.flatMap(c => c.operatorRefs)), routes: unique(consequences.flatMap(c => c.routes)), conditions: unique(consequences.flatMap(c => c.conditions))} : {})}];
  });
}

/** These records are hand-reviewed facts, not a scrape or a substitute live feed. */
export function reviewedBusDisruptions(input: unknown, checkedAt = new Date().toISOString()): BusDisruption[] {
  if (!validTime(checkedAt)) throw new Error("Invalid disruption check time.");
  const source = input as {records?: unknown[]};
  if (!source || !Array.isArray(source.records)) return [];
  return source.records.flatMap(item => {
    const raw = item as Partial<BusDisruption>;
    if (raw.mode !== "manual-review" || raw.sourceUrl !== BUS_OPERATOR_UPDATES_URL || typeof raw.id !== "string" || typeof raw.title !== "string" || typeof raw.summary !== "string" || !raw.checkedAt || !validTime(raw.checkedAt) || !Array.isArray(raw.periods) || !raw.periods.length || !Array.isArray(raw.routes) || !raw.routes.every(x => typeof x === "string") || !Array.isArray(raw.operatorRefs) || !raw.operatorRefs.every(x => typeof x === "string")) return [];
    if (raw.periods.some(p => !p || !validTime(p.start) || !p.end || !validTime(p.end) || Date.parse(p.end) <= Date.parse(p.start))) return [];
    const temporalStatus = disruptionTemporalStatus(raw.periods, Date.parse(checkedAt));
    if (!temporalStatus) return [];
    const record: BusDisruption = {id: raw.id, title: raw.title, summary: raw.summary, operatorRefs: raw.operatorRefs, routes: raw.routes, periods: raw.periods, publicationWindow: null, temporalStatus, progress: "open", planned: raw.planned ?? null, reason: raw.reason || "unknown", conditions: Array.isArray(raw.conditions) ? raw.conditions : [], consequences: [], mode: "manual-review", sourceUrl: raw.sourceUrl, checkedAt: raw.checkedAt, sourceTimestamp: null, provenance: {label: "Operator notice · manually reviewed", sourceUrl: raw.sourceUrl, checkedAt: raw.checkedAt, sourceTimestamp: null}, scope: raw.routes.length ? "routes" : "local-area", ...(raw.sourcePeriodText ? {sourcePeriodText: raw.sourcePeriodText} : {})};
    return [record];
  });
}

export function combineBusDisruptions(live: BusDisruptionSnapshot | null, reviewed: unknown, checkedAt = new Date().toISOString()): BusDisruptionSnapshot {
  const manual = reviewedBusDisruptions(reviewed, checkedAt);
  const snapshot: BusDisruptionSnapshot = live || {checkedAt, responseTimestamp: null, status: "unavailable", coverageNote: "The live BODS disruption feed could not refresh. This does not confirm normal service.", sourceUrl: BUS_DISRUPTIONS_SOURCE_URL, feedUrl: BODS_DISRUPTIONS_URL, nationalRecords: 0, bhbcRecords: 0, manualRecords: 0, records: []};
  return {...snapshot, checkedAt, manualRecords: manual.length, records: [...snapshot.records, ...manual], coverageNote: `${snapshot.coverageNote}${manual.length ? " Separately labelled operator notices are manually reviewed and expire at the end of their published date range; check the operator for changes." : " Check the operator’s service updates before travelling."}`};
}
