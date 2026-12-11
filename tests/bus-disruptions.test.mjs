import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deflateRawSync} from "node:zlib";
import {combineBusDisruptions, disruptionMatchesRoute, filterDisruptionsForRoute, parseBodsDisruptionsStream, parseBodsDisruptionsZip, reviewedBusDisruptions, visibleBusDisruptions} from "../lib/bus-disruptions.ts";

const CHECKED = "2026-12-10T08:00:00Z";
const validity = (start = "2026-12-10T07:00:00Z", end = "2026-12-10T10:00:00Z") => `<ValidityPeriod><StartTime>${start}</StartTime>${end ? `<EndTime>${end}</EndTime>` : ""}</ValidityPeriod>`;
const line = (operator = "BHBC", route = "27") => `<AffectedLine><AffectedOperator><OperatorRef>${operator}</OperatorRef></AffectedOperator><LineRef>${route}</LineRef><PublishedLineName>${route}</PublishedLineName><Direction><DirectionRef>inboundTowardsTown</DirectionRef></Direction></AffectedLine>`;
const stop = (ref = "149000007", lon = "-0.14", lat = "50.83") => `<AffectedStopPoint><StopPointRef>${ref}</StopPointRef><StopPointName>Stop &amp; Place</StopPointName><Location><Longitude>${lon}</Longitude><Latitude>${lat}</Latitude></Location></AffectedStopPoint>`;
const consequence = ({lines = line(), stops = "", condition = "unknown", blocking = "false", period = "", all = false} = {}) => `<Consequence>${period}<Condition>${condition}</Condition><Severity>normal</Severity><Affects>${all ? "<Operators><AllOperators/></Operators>" : ""}<Networks><AffectedNetwork><VehicleMode>bus</VehicleMode>${all ? "<AllLines/>" : lines}</AffectedNetwork></Networks><StopPoints>${stops}</StopPoints></Affects><Advice><Details><![CDATA[Divert via A & B; no path geometry is supplied.]]></Details></Advice><Blocking><JourneyPlanner>${blocking}</JourneyPlanner></Blocking></Consequence>`;
const situation = ({id = "notice", participant = "BrightonPublisher", periods = validity(), consequences = consequence(), progress = "open", publication = "", reason = "routeDiversion", title = "Diversion &amp; stops", version = "1"} = {}) => `<PtSituationElement><CreationTime>2025-01-01T00:00:00Z</CreationTime><ParticipantRef>${participant}</ParticipantRef><SituationNumber>${id}</SituationNumber><Version>${version}</Version><VersionedAtTime>2025-01-01T00:00:00Z</VersionedAtTime><Progress>${progress}</Progress>${periods}${publication}<MiscellaneousReason>${reason}</MiscellaneousReason><Planned>true</Planned><Summary>${title}</Summary><Description>Use operator advice.</Description><Consequences>${consequences}</Consequences></PtSituationElement>`;
const envelope = (records = "", timestamp = CHECKED) => `<?xml version="1.0"?><Siri xmlns="http://www.siri.org.uk/siri" version="2.0"><ServiceDelivery><ResponseTimestamp>${timestamp}</ResponseTimestamp><ProducerRef>DepartmentForTransport</ProducerRef><SituationExchangeDelivery version="2.0"><ResponseTimestamp>${timestamp}</ResponseTimestamp><Situations>${records}</Situations></SituationExchangeDelivery></ServiceDelivery></Siri>`;
const stream = (xml, size = 29) => {const data = new TextEncoder().encode(xml); let cursor = 0; return new ReadableStream({pull(controller) {if (cursor >= data.length) return controller.close(); controller.enqueue(data.slice(cursor, cursor + size)); cursor += size;}});};

function crc32(data) {let crc = 0xffffffff; for (const byte of data) {crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ crc >>> 1 : crc >>> 1;} return (crc ^ 0xffffffff) >>> 0;}
function zip(xml, {compressed = true, descriptor = true, name = "sirisx.xml", badCrc = false} = {}) {
  const filename = Buffer.from(name), plain = Buffer.from(xml), data = compressed ? deflateRawSync(plain) : plain;
  const method = compressed ? 8 : 0, flags = descriptor ? 8 : 0, crc = badCrc ? 123 : crc32(plain);
  const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(flags, 6); header.writeUInt16LE(method, 8); header.writeUInt16LE(filename.length, 26);
  if (!descriptor) {header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(plain.length, 22);}
  const dd = Buffer.alloc(descriptor ? 16 : 0); if (descriptor) {dd.writeUInt32LE(0x08074b50); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(data.length, 8); dd.writeUInt32LE(plain.length, 12);}
  const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(flags, 8); directory.writeUInt16LE(method, 10); directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(plain.length, 24); directory.writeUInt16LE(filename.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(directory.length + filename.length, 12); end.writeUInt32LE(header.length + filename.length + data.length + dd.length, 16);
  return Buffer.concat([header, filename, data, dd, directory, filename, end]);
}

test("parses namespace-prefixed chunked SIRI-SX with scoped routes, stops and original provenance", async () => {
  const xml = envelope(situation({consequences: consequence({stops: stop(), blocking: "true"})})).replace('xmlns="http://www.siri.org.uk/siri"', 'xmlns:s="http://www.siri.org.uk/siri"').replace(/<(\/?)([A-Za-z][\w]*)(?=[\s/>])/g, "<$1s:$2");
  const result = await parseBodsDisruptionsStream(stream(xml, 7), CHECKED);
  assert.equal(result.status, "live"); assert.equal(result.nationalRecords, 1); assert.equal(result.bhbcRecords, 1);
  const record = result.records[0]; assert.equal(record.title, "Diversion & stops"); assert.equal(record.id, "siri-sx:BrightonPublisher:notice");
  assert.deepEqual(record.routes, ["27"]); assert.equal(record.temporalStatus, "active"); assert.equal(record.mode, "live-siri-sx");
  assert.equal(record.consequences[0].stops[0].ref, "149000007"); assert.deepEqual(record.consequences[0].stops[0].coordinates, [-.14, 50.83]);
  assert.equal(record.consequences[0].blockingJourneyPlanner, true); assert.deepEqual(record.conditions, ["unknown"]); assert.equal(record.reason, "routeDiversion");
  assert.match(record.consequences[0].advice, /A & B/); assert.equal("geometry" in record, false);
  assert.equal(record.sourceTimestamp, "2025-01-01T00:00:00Z", "old incident updates can remain valid in a fresh envelope");
});

test("keeps validity windows separate, preserves future periods, and respects publication and closure", async () => {
  const periods = validity("2026-12-10T06:00:00Z", "2026-12-10T07:00:00Z") + validity("2026-12-10T09:00:00Z", "2026-12-10T10:00:00Z");
  const hidden = "<PublicationWindow><StartTime>2026-12-11T00:00:00Z</StartTime></PublicationWindow>";
  const result = await parseBodsDisruptionsStream(stream(envelope(situation({periods}) + situation({id: "closed", progress: "closed"}) + situation({id: "hidden", publication: hidden}) + situation({id: "expired", periods: validity("2026-12-09T00:00:00Z", "2026-12-10T08:00:00Z")}) + situation({id: "future", periods: validity("2026-12-11T09:00:00Z", "2026-12-11T10:00:00Z")}) + situation({id: "indefinite", periods: validity("2025-01-01T00:00:00Z", "")}))), CHECKED);
  assert.deepEqual(result.records.map(r => [r.situationNumber, r.temporalStatus]), [["notice", "between-periods"], ["future", "upcoming"], ["indefinite", "active"]]);
  assert.equal(result.records[0].periods.length, 2);
  assert.equal(visibleBusDisruptions(result.records, "2026-12-10T09:30:00Z")[0].temporalStatus, "active");
  assert.equal(visibleBusDisruptions([result.records[0]], "2026-12-10T10:00:00Z").length, 0);
});

test("preserves consequence/operator associations and local unspecified-operator notices", async () => {
  const mixed = consequence({lines: line("BHBC", "5")}) + consequence({lines: line("OTHER", "27"), condition: "cancelled"});
  const result = await parseBodsDisruptionsStream(stream(envelope(situation({consequences: mixed}) + situation({id: "local-stop", consequences: consequence({all: true, stops: stop()})}) + situation({id: "elsewhere", consequences: consequence({lines: line("OTHER", "27"), stops: stop("0001", "-3", "53")})}))), CHECKED);
  assert.equal(result.records.length, 2); const [mixedRecord, scopedLocal] = result.records;
  assert.equal(disruptionMatchesRoute(mixedRecord, "27", "BHBC"), false);
  assert.equal(disruptionMatchesRoute(mixedRecord, "5", "BHBC"), true);
  assert.equal(disruptionMatchesRoute(mixedRecord, "27", "OTHER"), true);
  assert.equal(disruptionMatchesRoute(scopedLocal, "all", "BHBC"), true);
  assert.equal(disruptionMatchesRoute(scopedLocal, "27", "BHBC"), true);
  assert.equal(scopedLocal.scope, "local-stops");
  assert.equal(filterDisruptionsForRoute(result.records, "27").length, 1);
});

test("zero records and missing BHBC are coverage uncertainty; stale envelopes withhold live records", async () => {
  const empty = await parseBodsDisruptionsStream(stream(envelope()), CHECKED);
  assert.equal(empty.status, "partial"); assert.equal(empty.records.length, 0); assert.match(empty.coverageNote, /does not mean/);
  const stale = await parseBodsDisruptionsStream(stream(envelope(situation(), "2026-12-10T07:00:00Z")), CHECKED);
  assert.equal(stale.status, "stale"); assert.equal(stale.records.length, 0);
});

test("ZIP supports stored and deflate entries with descriptors and checks integrity and filename", async () => {
  for (const opts of [{compressed: true, descriptor: true}, {compressed: false, descriptor: false}]) assert.equal((await parseBodsDisruptionsZip(zip(envelope(situation()), opts), CHECKED)).records.length, 1);
  await assert.rejects(parseBodsDisruptionsZip(zip(envelope(), {badCrc: true}), CHECKED), /integrity/);
  await assert.rejects(parseBodsDisruptionsZip(zip(envelope(), {name: "siri.xml"}), CHECKED), /no sirisx/);
  await assert.rejects(parseBodsDisruptionsZip(new Uint8Array(25), CHECKED), /directory/);
});

test("rejects malformed/truncated XML, external entities, unsupported constraints and unbounded tokens", async () => {
  for (const xml of [envelope(situation()).replace("</Consequence>", ""), envelope().slice(0, -7), envelope().replace("<Situations>", "<Situations><Status>false</Status>"), envelope().replace("<Siri ", '<!DOCTYPE Siri [<!ENTITY x SYSTEM "https://example.org">]><Siri '), envelope(situation({title: "&unknown;"})), envelope(situation({periods: validity().replace("</ValidityPeriod>", "<DayType>Monday</DayType></ValidityPeriod>")}))]) await assert.rejects(parseBodsDisruptionsStream(stream(xml), CHECKED));
  await assert.rejects(parseBodsDisruptionsStream(stream(" ".repeat(140000), 10000), CHECKED), /limit/);
  await assert.rejects(parseBodsDisruptionsStream(stream(envelope(situation({title: "<x>".repeat(80) + "</x>".repeat(80)}))), CHECKED), /depth/);
  await assert.rejects(parseBodsDisruptionsStream(stream(envelope(situation({title: ("<!--" + "x".repeat(100) + "-->").repeat(5100)})), 16384), CHECKED), /record exceeded/);
});

test("reviewed fallback is separately labelled, date bounded, and expires while the client remains open", async () => {
  const reviewed = JSON.parse(await readFile(new URL("../data/map/bus-disruptions.json", import.meta.url), "utf8"));
  assert.equal(reviewed.records.length, 2); assert.equal(reviewed.omittedNotices.length, 2);
  const records = reviewedBusDisruptions(reviewed, CHECKED); assert.equal(records.length, 2);
  assert.equal(filterDisruptionsForRoute(records, "27")[0].id, "reviewed:bhbc:lustrells-crescent:2026-12-07");
  assert.equal(filterDisruptionsForRoute(records, "7", "OTHER").length, 0);
  assert.ok(records.every(r => r.mode === "manual-review" && r.sourceTimestamp === null && r.provenance.label.includes("reviewed")));
  assert.equal(visibleBusDisruptions(records, "2026-12-11T23:59:59Z").length, 2);
  assert.equal(visibleBusDisruptions(records, "2026-12-12T00:00:00Z").length, 0);
  assert.equal(reviewedBusDisruptions(reviewed, "2026-12-12T00:00:00Z").length, 0);
  assert.equal(visibleBusDisruptions([{...records[0], progress: "closed"}], CHECKED).length, 0);
  const fallback = combineBusDisruptions(null, reviewed, CHECKED);
  assert.equal(fallback.status, "unavailable"); assert.equal(fallback.responseTimestamp, null); assert.equal(fallback.manualRecords, 2); assert.match(fallback.coverageNote, /does not confirm normal service/);
});
