import test from "node:test";
import assert from "node:assert/strict";
import {deflateRawSync} from "node:zlib";
import {parseBodsStream, parseBodsZip} from "../lib/buses.ts";

const CHECKED = "2026-12-09T18:47:34.454Z";
const sourceRecord = ({id = "201", at = "2026-12-09T18:47:18Z", lon = "-0.135281", lat = "50.849070", destination = "Southwick_Square", expiry = "2026-12-09T18:52:34Z"} = {}) => `<VehicleActivity><RecordedAtTime>${at}</RecordedAtTime><ValidUntilTime>${expiry}</ValidUntilTime><MonitoredVehicleJourney><LineRef>46</LineRef><PublishedLineName>46</PublishedLineName><OperatorRef>BHBC</OperatorRef><VehicleRef>${id}</VehicleRef><DestinationName>${destination}</DestinationName><VehicleLocation><Longitude>${lon}</Longitude><Latitude>${lat}</Latitude></VehicleLocation><Bearing>182</Bearing></MonitoredVehicleJourney></VehicleActivity>`;
const envelope = records => `<Siri xmlns="http://www.siri.org.uk/siri"><ServiceDelivery><ResponseTimestamp>${CHECKED}</ResponseTimestamp><VehicleMonitoringDelivery>${records}</VehicleMonitoringDelivery></ServiceDelivery></Siri>`;
function chunks(xml, size = 37) {
  const bytes = new TextEncoder().encode(xml);
  return new ReadableStream({start(controller) {for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size)); controller.close();}});
}
function zip(xml, {compressed = true, descriptor = true} = {}) {
  const name = Buffer.from("siri.xml"), plain = Buffer.from(xml), data = compressed ? deflateRawSync(plain) : plain;
  const flags = descriptor ? 8 : 0, method = compressed ? 8 : 0;
  const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(flags, 6); header.writeUInt16LE(method, 8); header.writeUInt16LE(name.length, 26);
  if (!descriptor) {header.writeUInt32LE(data.length, 18); header.writeUInt32LE(plain.length, 22);}
  const dd = Buffer.alloc(descriptor ? 16 : 0); if (descriptor) {dd.writeUInt32LE(0x08074b50); dd.writeUInt32LE(data.length, 8); dd.writeUInt32LE(plain.length, 12);}
  const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(flags, 8); directory.writeUInt16LE(method, 10); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(plain.length, 24); directory.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(directory.length + name.length, 12); end.writeUInt32LE(header.length + name.length + data.length + dd.length, 16);
  return Buffer.concat([header, name, data, dd, directory, name, end]);
}

test("stream parser preserves real vehicle identity, coordinates and observation time across chunk boundaries", async () => {
  const result = await parseBodsStream(chunks(envelope(sourceRecord({destination: "Brighton_&amp;_Hove"}))), CHECKED);
  const bus = result.features.features[0];
  assert.equal(result.nationalRecords, 1); assert.equal(result.responseTimestamp, CHECKED);
  assert.equal(bus.properties.id, "live-buses:BHBC:201"); assert.equal(bus.properties.vehicleRef, "201");
  assert.equal(bus.properties.route, "46"); assert.equal(bus.properties.bearing, 182); assert.equal(bus.properties.iconKind, "bus");
  assert.equal(bus.properties.destination, "Brighton & Hove"); assert.equal(bus.properties.observedAt, "2026-12-09T18:47:18Z");
  assert.deepEqual(bus.geometry.coordinates, [-0.135281, 50.84907]);
});

test("excludes stale, future, expired, invalid and non-local observations, keeping newest duplicate", async () => {
  const records = [sourceRecord({at: "2026-12-09T18:45:18Z"}), sourceRecord(), sourceRecord({id: "stale", at: "2026-12-09T18:42:00Z"}), sourceRecord({id: "future", at: "2026-12-09T19:00:00Z"}), sourceRecord({id: "expired", expiry: "2026-12-09T18:46:00Z"}), sourceRecord({id: "invalid", at: "invalid"}), sourceRecord({id: "outside", lon: "-1"}), sourceRecord({id: "missing", lon: ""}), sourceRecord({id: "saltdean", lon: "0.04"})].join("");
  const result = await parseBodsStream(chunks(envelope(records)), CHECKED);
  assert.equal(result.features.features.length, 2); assert.equal(result.staleCount, 4);
  assert.equal(result.features.features[0].properties.observedAt, "2026-12-09T18:47:18Z");
  const later = await parseBodsStream(chunks(envelope(sourceRecord())), "2026-12-09T19:00:00Z");
  assert.equal(later.features.features.length, 0);
});

test("ZIP central directory handles deflate with data descriptors and stored XML", async () => {
  for (const options of [{compressed: true, descriptor: true}, {compressed: false, descriptor: false}]) {
    const result = await parseBodsZip(zip(envelope(sourceRecord()), options), CHECKED);
    assert.equal(result.features.features.length, 1);
  }
});

test("rejects malformed archives, truncated XML and unbounded record buffers", async () => {
  await assert.rejects(parseBodsZip(new Uint8Array(25), CHECKED), /directory/);
  await assert.rejects(parseBodsStream(chunks(envelope(sourceRecord()).replace("</VehicleActivity>", "")), CHECKED), /incomplete/);
  await assert.rejects(parseBodsStream(chunks("x".repeat(140000), 20000), CHECKED), /bounded/);
});
