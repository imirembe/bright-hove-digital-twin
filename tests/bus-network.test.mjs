import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {activeServices,buildBusNetwork,csvRows,matchesNetworkBus,routeForVehicle,networkDay,parseGtfsZip} from '../lib/bus-network.ts';

const DAY='2026-12-10',CHECKED=DAY+'T08:00:00Z';
const tables={
 'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nweekday,1,1,1,1,1,0,0,20261201,20261231\nremoved,1,1,1,1,1,0,0,20261201,20261231\nfuture,1,1,1,1,1,0,0,20270101,20270131\n',
 'calendar_dates.txt':'service_id,date,exception_type\nremoved,20261210,2\nadded,20261210,1\n',
 'routes.txt':'route_id,agency_id,route_short_name,route_type,route_color\nBH:7,BH,7,3,FFFFFF\nBH:27,BH,27,3,176f89\nBH:99,BH,99,3,FFFFFF\nOTHER:7,XX,7,3,FFFFFF\n',
 'trips.txt':'route_id,service_id,trip_id,shape_id,trip_headsign\nBH:7,weekday,trip7,shape7,Brighton Marina\nBH:27,added,trip27,shape27,Saltdean\nBH:99,removed,removedtrip,removedshape,Removed\nBH:99,future,futuretrip,futureshape,Future\nOTHER:7,weekday,othertrip,shape7,Other operator\n',
 'stop_times.txt':'trip_id,stop_id,pickup_type,drop_off_type\ntrip7,001,0,0\ntrip7,002,0,0\ntrip7,003,0,0\ntrip7,004,1,1\ntrip27,002,0,0\nremovedtrip,005,0,0\n',
 'stops.txt':'stop_id,stop_name,stop_lat,stop_lon\n001,"Station, north",50.83,-0.14\n002,Old Steine,50.82,-0.13\n003,Outside area,51,-0.13\n004,Not served,50.84,-0.14\n005,Removed,50.85,-0.14\n',
 'shapes.txt':'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nshape7,50.82,-0.13,2\nshape7,50.83,-0.14,1\nshape7,50.84,-0.15,0\nshape7,51,-0.2,3\nshape7,50.83,-0.12,4\nshape7,50.84,-0.11,5\nshape27,50.83,-0.14,0\nshape27,50.82,-0.13,1\n'
};
function zip(files){let offset=0;const data=[],directory=[];for(const [filename,text] of Object.entries(files)){const name=Buffer.from(filename),plain=Buffer.from(text),compressed=deflateRawSync(plain),h=Buffer.alloc(30),d=Buffer.alloc(46);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(8,8);h.writeUInt32LE(compressed.length,18);h.writeUInt32LE(plain.length,22);h.writeUInt16LE(name.length,26);d.writeUInt32LE(0x02014b50);d.writeUInt16LE(8,10);d.writeUInt32LE(compressed.length,20);d.writeUInt32LE(plain.length,24);d.writeUInt16LE(name.length,28);d.writeUInt32LE(offset,42);data.push(h,name,compressed);directory.push(d,name);offset+=h.length+name.length+compressed.length;}const dir=Buffer.concat(directory),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...data,dir,end]);}

test('service calendars honour dates, weekdays, additions and removals; London day handles DST',()=>{
 assert.deepEqual([...activeServices(tables['calendar.txt'],tables['calendar_dates.txt'],DAY)].sort(),['added','weekday']);
 assert.equal(networkDay(new Date('2026-06-10T23:30:00Z')),'2026-06-11');
 assert.equal(networkDay(new Date('2026-12-10T23:30:00Z')),'2026-12-10');
});
test('CSV preserves stop names, escaped quotes and quoted newlines',()=>{
 assert.deepEqual([...csvRows('\uFEFFid,name\r\n001,"The ""Old""\nStation, east"\r\n')],[{id:'001',name:'The "Old"\nStation, east'}]);
 assert.throws(()=>[...csvRows('id,name\n1,"unfinished')],/Truncated/);
});
test('published network contains only scheduled operator routes and real served stops',async()=>{
 const n=await buildBusNetwork(async name=>tables[name],CHECKED,DAY);
 assert.deepEqual(n.routes.map(r=>r.name),['7','27']);assert.equal(n.routes[0].scheduledTrips,1);assert.notEqual(n.routes[0].colour,'#FFFFFF');
 assert.equal(n.stops.features.length,2);assert.equal(n.stops.features[0].properties.stopId,'001');
 assert.deepEqual(n.stops.features.find(f=>f.properties.stopId==='002').properties.routeNames,['7','27']);
 const coordinates=n.lines.features[0].geometry.coordinates;assert.equal(coordinates.length,2,'outside excursion must not create a false connecting route');
 assert.deepEqual(coordinates[0][0],[-.15,50.84]);assert.deepEqual(coordinates[0].at(-1),[-.13,50.82]);
 assert.equal(matchesNetworkBus({operatorRef:'BHBC',route:'7'},n.routes[0]),true);
 assert.equal(matchesNetworkBus({operatorRef:'OTHER',route:'7'},n.routes[0]),false);
});
test('GTFS compressed ZIP parses and rejects truncated archives and missing files',async()=>{
 const n=await parseGtfsZip(zip(tables),CHECKED,DAY);assert.equal(n.routes.length,2);
 await assert.rejects(parseGtfsZip(zip(tables).subarray(0,200),CHECKED,DAY),/directory/i);
 const missing={...tables};delete missing['shapes.txt'];await assert.rejects(parseGtfsZip(zip(missing),CHECKED,DAY),/Missing GTFS shapes/);
 const tampered=zip(tables);tampered.writeUInt32LE(1,18); // Directory metadata is authoritative; local data descriptors may omit sizes.
 const result=await parseGtfsZip(tampered,CHECKED,DAY);assert.equal(result.routes.length,2);
});

test('Compass and Metrobus routes match the vehicle operator and route switching replaces the line set',async()=>{
 const multi={...tables,
 'routes.txt':tables['routes.txt']+'COMT:52,COMT,52,3,FFFFFF\nMB:271,MB,271,3,FFFFFF\nCOMT:7,COMT,7,3,FFFFFF\n',
 'trips.txt':tables['trips.txt']+'COMT:52,weekday,compass52,shape27,Patcham\nMB:271,weekday,metro271,shape7,Brighton\nCOMT:7,weekday,compass7,shape27,Other seven\n',
 'stop_times.txt':tables['stop_times.txt']+'compass52,001,0,0\nmetro271,002,0,0\ncompass7,001,0,0\n'};
 const network=await buildBusNetwork(async name=>multi[name],CHECKED,DAY);
 const seven=routeForVehicle(network,{route:'7',operatorRef:'BHBC'}),fiftyTwo=routeForVehicle(network,{route:'52',operatorRef:'COMT'}),metro=routeForVehicle(network,{route:'271',operatorRef:'METR'});
 assert.equal(seven.id,'BH:7');assert.equal(fiftyTwo.id,'COMT:52');assert.equal(metro.id,'MB:271');assert.equal(routeForVehicle(network,{route:'7',operatorRef:'COMT'}).id,'COMT:7');
 const lines=route=>network.lines.features.filter(f=>f.properties.routeId===route.id);
 assert.ok(lines(seven).length);assert.ok(lines(fiftyTwo).length);assert.ok(lines(fiftyTwo).every(f=>f.properties.routeId!=='BH:7'&&f.properties.operatorRef==='COMT'));
 assert.equal(routeForVehicle(network,{route:'52',operatorRef:'BHBC'}),undefined);assert.equal(routeForVehicle(network,{route:'52',operatorRef:'unknown'}),undefined);
});
test('saved official network includes the photographed Compass 52 service and its scheduled geometry',()=>{
 const network=JSON.parse(fs.readFileSync(new URL('../data/map/bus-network.json',import.meta.url))),route=routeForVehicle(network,{route:'52',operatorRef:'COMT'});
 assert.ok(route);assert.equal(route.id,'COMT:52');assert.notEqual(route.colour.toUpperCase(),'#FFFFFF');assert.ok(network.lines.features.some(f=>f.properties.routeId===route.id&&f.geometry.coordinates.length));assert.ok(network.stops.features.some(f=>f.properties.routeIds.includes(route.id)));
});
