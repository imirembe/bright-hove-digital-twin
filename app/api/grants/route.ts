import snapshot from "../../../data/grants.json";
import { GRANT_SOURCE, normalizeGrant, HISTORY_FROM, streamGrants, type Grant, type GrantPayload } from "../../../lib/grants";

const CACHE_KEY = "https://brighton-funding.internal/grants-v1";
function edgeCache(): Cache | undefined { return (globalThis.caches as any)?.default; }
export async function GET() {
  const cached = await edgeCache()?.match(CACHE_KEY);
  if (cached) return new Response(cached.body, { headers:{ "Content-Type":"application/json", "Cache-Control":"private, no-cache" } });
  return Response.json(snapshot, {headers:{"Cache-Control":"private, no-cache"}});
}
export async function POST() {
  const retrievedAt = new Date().toISOString(), to = retrievedAt.slice(0,10);
  try {
    const response = await fetch(GRANT_SOURCE, { headers:{ Accept:"application/json" }, signal:AbortSignal.timeout(85000) });
    if (!response.ok || !response.body) throw new Error(`GrantNav returned ${response.status}.`);
    const records = new Map<string, Grant>(); let duplicates = 0;
    const historicalRows = await streamGrants(response.body, raw => {
      const grant = normalizeGrant(raw, to); if (!grant) return;
      const old = records.get(grant.id);
      if (old) { duplicates++; if (old.datasetModified > grant.datasetModified) return; }
      records.set(grant.id, grant);
    });
    if (records.size < snapshot.grants.length * 0.5) throw new Error("Source coverage dropped unexpectedly; the previous data has been kept for review.");
    const grants = [...records.values()].sort((a,b) => b.awardDate.localeCompare(a.awardDate) || a.id.localeCompare(b.id));
    const payload: GrantPayload = { grants, audit:{retrievedAt,from:HISTORY_FROM,to,sourceUrl:GRANT_SOURCE,historicalRows,uniqueRecords:grants.length,duplicateIdsRemoved:duplicates,publishers:new Set(grants.map(x=>x.publisher)).size,recipients:new Set(grants.filter(x=>x.recipientKind === "organisation" && !x.recipientId.startsWith("unidentified:")).map(x=>x.recipientId)).size,mode:"refreshed"} };
    const result = Response.json(payload,{headers:{"Cache-Control":"public, max-age=86400"}});
    await edgeCache()?.put(CACHE_KEY,result.clone());
    return result;
  } catch(error) {
    return Response.json({error:"Grant refresh was unavailable. Your existing records have been kept.",detail:error instanceof Error ? error.message : "Source unavailable"},{status:503});
  }
}
