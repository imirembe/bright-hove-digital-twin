import test from "node:test";
import assert from "node:assert/strict";
import {normalizePublicCalendar,feedEventLinks} from "../lib/public-calendar.ts";
import {feedsOpml,subscriptionFeeds} from "../lib/feed-subscriptions.ts";
const source={id:"community",title:"Local groups",url:"https://example.org/events/",feedUrl:"https://example.org/calendar.ics",feedType:"ical",checkedAt:"2026-12-09T19:00:00Z",licence:"Public subscription feed",coverage:"Public dated sessions"};
const calendar=lines=>`BEGIN:VCALENDAR\r\n${lines.map(block=>`BEGIN:VEVENT\r\n${block}\r\nEND:VEVENT\r\n`).join("")}END:VCALENDAR`;
test("public calendars preserve London times, known venue coordinates and explicit occurrence dates",()=>{
  const known=[{sourceUrl:"https://example.org/games",startsAt:"2026-07-15T09:00:00Z",endsAt:null,locationName:"Games Cafe",geometry:{type:"Point",coordinates:[-.14,50.83]},tags:["board games"]}];
  const rows=normalizePublicCalendar(calendar(["UID:one\r\nDTSTART;TZID=Europe/London:20260715T100000\r\nDTEND;TZID=Europe/London:20260715T110000\r\nSUMMARY:Board games\r\nLOCATION:Games Cafe\\, Brighton\r\nURL:https://example.org/games\r\nDESCRIPTION:Do not republish this long description"]),source,known,source.checkedAt);
  assert.equal(rows[0].startsAt,"2026-07-15T09:00:00.000Z");assert.equal(rows[0].endsAt,null);assert.equal(rows[0].communityActivity,true);assert.deepEqual(rows[0].geometry,known[0].geometry);assert.ok(!JSON.stringify(rows).includes("Do not republish"));
});
test("cancelled, ambiguous floating, foreign and unexpanded recurring sessions never fill Today",()=>{
  const events=["UID:cancel\r\nDTSTART:20261209T100000Z\r\nSUMMARY:Cancelled games\r\nSTATUS:CANCELLED","UID:floating\r\nDTSTART:20261209T100000\r\nSUMMARY:Ambiguous zone","UID:repeat\r\nDTSTART:20261209T100000Z\r\nSUMMARY:Weekly games\r\nRRULE:FREQ=WEEKLY","UID:foreign\r\nDTSTART:20261209T100000Z\r\nSUMMARY:Wrong Brighton\r\nGEO:42.35;-71.16"];
  assert.deepEqual(normalizePublicCalendar(calendar(events),source,[],source.checkedAt),[]);
});
test("all-day exclusive calendar ends stay the correct day and conflicting duplicate ends become unknown",()=>{
  const entries=["UID:day\r\nDTSTART;VALUE=DATE:20261209\r\nDTEND;VALUE=DATE:20261210\r\nSUMMARY:Exhibition","UID:a\r\nDTSTART:20261209T200000Z\r\nDTEND:20261209T210000Z\r\nSUMMARY:The Farm\r\nLOCATION:Pub","UID:b\r\nDTSTART:20261209T200000Z\r\nDTEND:20261209T230000Z\r\nSUMMARY:The Farm\r\nLOCATION:Pub"];
  const rows=normalizePublicCalendar(calendar(entries),source,[],source.checkedAt);assert.equal(rows[0].endsAt,"2026-12-09");assert.equal(rows.length,2);assert.equal(rows.find(i=>i.title==="The Farm").endsAt,null);
});
test("RSS event links are bounded, same-origin and do not convert publication dates into event dates",()=>{
  const xml='<rss><channel><item><title>Event</title><pubDate>Wed, 9 Dec 2026</pubDate><link>https://example.org/event?a=1&amp;b=2</link></item><item><link>https://other.test/event</link></item><item><link>javascript:alert(1)</link></item></channel></rss>';
  assert.deepEqual(feedEventLinks(xml,"https://example.org/feed/",4),["https://example.org/event?a=1&b=2"]);assert.throws(()=>feedEventLinks("not a feed",source.url));
});
test("OPML export includes only valid RSS URLs and escapes source titles",()=>{
  const sources=[{...source,title:'Games & crafts "today"',rssUrl:"https://example.org/feed?a=1&b=2",calendarUrl:"https://example.org/events.ics"},{...source,id:"unsafe",feedType:undefined,feedUrl:undefined,rssUrl:"javascript:alert(1)"}];
  const xml=feedsOpml(sources);assert.equal(subscriptionFeeds(sources).length,1);assert.ok(xml.includes('Games &amp; crafts &quot;today&quot;'));assert.ok(xml.includes('a=1&amp;b=2'));assert.ok(!xml.includes("javascript:"));
});
