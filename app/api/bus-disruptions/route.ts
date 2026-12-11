import reviewed from "../../../data/map/bus-disruptions.json";
import {BODS_DISRUPTIONS_URL, combineBusDisruptions, parseBodsDisruptionsZip} from "../../../lib/bus-disruptions";

const KEY = "https://brighton-public-data.internal/bus-disruptions-v1";
const LIMIT = 8 * 1024 * 1024;
const edge = (): Cache | undefined => (globalThis.caches as any)?.default;
let memory: {at: number; body: string} | undefined, pending: Promise<string> | undefined;

async function boundedArchive(response: Response): Promise<Uint8Array> {
  if (!response.body || Number(response.headers.get("content-length")) > LIMIT) throw new Error("Disruption archive unavailable.");
  const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {while (true) {const next = await reader.read(); if (next.done) break; size += next.value.length; if (size > LIMIT) throw new Error("Disruption archive exceeded its limit."); chunks.push(next.value);}}
  finally {await reader.cancel().catch(() => {}); reader.releaseLock();}
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) {bytes.set(chunk, offset); offset += chunk.length;} return bytes;
}

async function update(): Promise<string> {
  const checkedAt = new Date().toISOString();
  let live = null;
  try {
    const response = await fetch(BODS_DISRUPTIONS_URL, {signal: AbortSignal.timeout(18_000), headers: {Accept: "application/zip"}, cache: "no-store"});
    if (!response.ok) throw new Error("Disruption feed unavailable.");
    live = await parseBodsDisruptionsZip(await boundedArchive(response), checkedAt);
  } catch { /* An unavailable feed must never become an assertion of zero disruptions. */ }
  const body = JSON.stringify(combineBusDisruptions(live, reviewed, checkedAt));
  memory = {at: Date.now(), body}; return body;
}

export async function GET() {
  const headers = {"Content-Type": "application/json", "Cache-Control": "public,max-age=60"};
  const cached = await edge()?.match(KEY).catch(() => undefined); if (cached) return new Response(cached.body, {headers});
  if (memory && Date.now() - memory.at < 60_000) return new Response(memory.body, {headers});
  if (!pending) pending = update().finally(() => {pending = undefined;});
  const body = await pending, response = new Response(body, {headers});
  await edge()?.put(KEY, response.clone()).catch(() => {}); return response;
}
