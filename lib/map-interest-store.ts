import {INTEREST_WINDOW_MS,type InterestSnapshot} from "./map-interest.ts";
export async function hashInterestVisitor(visitor:string):Promise<string>{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("brighton-map-interest-v1:"+visitor));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");}
/** One row per browser/item: repeated opens and save toggles cannot multiply visitors. */
export async function recordMapInterest(db:D1Database,key:string,visitorHash:string,action:"view"|"save",saved:boolean,now=Date.now()):Promise<boolean>{
 const limit=await db.prepare("SELECT COUNT(*) AS n FROM map_interest WHERE visitor_hash = ? AND updated_at >= ?").bind(visitorHash,now-86400000).first<{n:number}>();
 if((limit?.n||0)>=200&&!await db.prepare("SELECT 1 AS present FROM map_interest WHERE item_key = ? AND visitor_hash = ?").bind(key,visitorHash).first())return false;
 const statement=action==="view"?db.prepare("INSERT INTO map_interest (item_key,visitor_hash,viewed_at,saved_at,updated_at) VALUES (?,?,?,NULL,?) ON CONFLICT(item_key,visitor_hash) DO UPDATE SET viewed_at=excluded.viewed_at,updated_at=excluded.updated_at").bind(key,visitorHash,now,now):
  db.prepare("INSERT INTO map_interest (item_key,visitor_hash,viewed_at,saved_at,updated_at) VALUES (?,?,NULL,?,?) ON CONFLICT(item_key,visitor_hash) DO UPDATE SET saved_at=excluded.saved_at,updated_at=excluded.updated_at").bind(key,visitorHash,saved?now:null,now);
 await db.batch([statement,db.prepare("DELETE FROM map_interest WHERE updated_at < ?").bind(now-INTEREST_WINDOW_MS)]);return true;
}
export async function readMapInterest(db:D1Database,now=Date.now()):Promise<InterestSnapshot>{
 const since=now-INTEREST_WINDOW_MS,recent=now-2*86400000;
 const result=await db.prepare(`SELECT item_key AS key, COUNT(*) AS visitors,
 SUM(CASE WHEN viewed_at >= ? THEN 1 ELSE 0 END) AS views,
 SUM(CASE WHEN saved_at >= ? THEN 1 ELSE 0 END) AS saves,
 SUM((CASE WHEN viewed_at >= ? THEN 1.0 WHEN viewed_at >= ? THEN 0.35 ELSE 0 END) +
 (CASE WHEN saved_at >= ? THEN 3.0 WHEN saved_at >= ? THEN 1.0 ELSE 0 END)) AS score
 FROM map_interest WHERE viewed_at >= ? OR saved_at >= ? GROUP BY item_key
 HAVING COUNT(*) >= 5 AND score >= 10 ORDER BY score DESC, item_key LIMIT 30`).bind(since,since,recent,since,recent,since,since,since).all<{key:string;visitors:number;views:number;saves:number;score:number}>();
 return {checkedAt:new Date(now).toISOString(),items:result.results||[]};
}
