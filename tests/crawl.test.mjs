import test from "node:test";
import assert from "node:assert/strict";
import {extractPublicMetadata,eventLinks} from "../lib/public-crawl.ts";
import {deduplicate,matchesTime,timingLabel,featureForItem} from "../lib/discovery.ts";
import {groupVenueMarkers} from "../lib/map-markers.ts";
import {normalizeTribe} from "../lib/discovery-feeds.ts";
const now=new Date("2026-12-09T19:00:00Z"),source={id:"venue-programme",title:"Venue",url:"https://example.org/events/",licence:"Factual metadata only",checkedAt:now.toISOString(),coverage:"Selected public programme"};
const sample={id:"e",kind:"event",title:"Music",summary:"",sourceName:"Venue",sourceId:"venue-programme",sourceUrl:"https://example.org/events/music",checkedAt:now.toISOString(),startsAt:"2026-12-09T19:30:00Z",endsAt:null,locationName:"Venue",geometry:{type:"Point",coordinates:[-.14,50.82]},tags:[]};
const html=e=>`<script type="application/ld+json">${JSON.stringify(e)}</script>`;
test("public structured crawl retains only factual metadata and rejects erroneous multi-day performances",()=>{
  const event={"@type":"MusicEvent",name:"Music",startDate:sample.startsAt,endDate:"2026-12-09T21:30Z",url:sample.sourceUrl,description:"Copyrighted source prose",image:"https://example.org/photo.jpg",location:{name:"Venue",geo:{latitude:50.82,longitude:-.14}}};
  const [item]=extractPublicMetadata(html(event),source.url,source,[],now.toISOString());assert.equal(item.title,"Music");assert.deepEqual(item.geometry.coordinates,[-.14,50.82]);assert.doesNotMatch(JSON.stringify(item),/Copyrighted source prose|photo.jpg/);assert.equal(item.crawlDerived,true);
  assert.equal(extractPublicMetadata(html({...event,endDate:"2026-12-11T21:30Z"}),source.url,source,[],now.toISOString()).length,0);
  assert.equal(extractPublicMetadata(html({...event,startDate:"2026-12-09T19:30:00-08:00"}),source.url,source,[],now.toISOString()).length,0);
  assert.equal(extractPublicMetadata(html({...event,eventStatus:"https://schema.org/EventCancelled"}),source.url,source,[],now.toISOString()).length,0);
});
test("crawl stays on the registered origin and never uses a news publisher office as a story location",()=>{
  const links=eventLinks('<a href="/events/a">A</a><a href="https://elsewhere.org/events/b">B</a><a href="/privacy">P</a><a href="/events/c">C</a>',source.url,2);assert.deepEqual(links,["https://example.org/events/a","https://example.org/events/c"]);
  const [item]=extractPublicMetadata(html({"@type":"NewsArticle",headline:"New announcement",datePublished:"2026-12-09T12:00Z",publisher:{name:"Publisher",location:{geo:{latitude:50.82,longitude:-.14}}}}),source.url,source,[],now.toISOString());assert.equal(item.geometry,null);
});
test("closed exhibition weekdays and published holiday closures do not fill Today",()=>{
  const item={...sample,kind:"activity",datePrecision:"day",startsAt:"2026-11-01",endsAt:"2027-01-20",scheduleWeekdays:[0,4,5,6]};assert.equal(matchesTime(item,"today",now),false);assert.equal(matchesTime({...item,scheduleWeekdays:[3]},"today",now),true);assert.equal(matchesTime({...item,scheduleWeekdays:[3],excludedDates:["2026-12-09"]},"today",now),false);
  assert.equal(matchesTime({...item,scheduleWeekdays:[3],closingTime:"17:00"},"tonight",now),false);assert.equal(matchesTime({...item,scheduleWeekdays:[3],closingTime:"21:00"},"tonight",now),true);
});
test("current ongoing notices retain old validity starts without becoming a fabricated event",()=>{
  const item={...sample,id:"bus",kind:"travel",startsAt:"2026-06-24",endsAt:null,activeAtCheck:true,validFrom:"2026-06-24"};assert.equal(matchesTime(item,"today",now),true);assert.equal(matchesTime({...item,checkedAt:"2026-12-07T12:00Z"},"today",now),false);assert.equal(matchesTime({...item,validFrom:"2026-12-12",validThrough:"2026-12-13"},"today",now),false);assert.match(timingLabel(item,now),/Notice checked/);
});
test("distinct performances and operator notices sharing one source URL survive deduplication",()=>{
  assert.equal(deduplicate([sample,{...sample,id:"late",startsAt:"2026-12-09T21:00Z"}]).length,2);
  assert.equal(deduplicate([{...sample,kind:"travel",id:"rail-a"},{...sample,kind:"travel",id:"rail-b"}]).length,2);
  assert.equal(deduplicate([sample,{...sample,id:"copy",title:"Music with a different publisher headline"}]).length,1);
});
test("one venue marker keeps a badge count instead of hiding coincident records",()=>{
  const points=[sample,{...sample,id:"e2"}].map(featureForItem);const [marker]=groupVenueMarkers(points);assert.equal(marker.properties.groupCount,2);assert.equal(groupVenueMarkers([...points,featureForItem({...sample,id:"other",geometry:{type:"Point",coordinates:[-.2,50.84]}})]).length,2);
});
test("public calendar uses UTC fields, omits hidden listings and rejects excessive class ends",()=>{
  const s={...source,id:"brighton-buddhist-calendar"};const raw={events:[{id:1,status:"publish",title:"Meditation",url:sample.sourceUrl,utc_start_date:"2026-07-09 12:00:00",utc_end_date:"2026-07-10 02:00:00",venue:{venue:"Venue"}},{id:2,status:"publish",hide_from_listings:true,utc_start_date:"2026-07-09 12:00:00",url:sample.sourceUrl}]};const items=normalizeTribe(raw,s,[sample],now.toISOString());assert.equal(items.length,1);assert.equal(items[0].startsAt,"2026-07-09T12:00:00Z");assert.equal(items[0].endsAt,null);
});
