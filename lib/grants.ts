export type FundingType = "government" | "lottery" | "charitable" | "unknown";
export type Grant = {
  id: string; title: string; description: string; amount: number | null; currency: string;
  awardDate: string; financialYear: string; funder: string; funderId: string;
  fundingType: FundingType; recipient: string; recipientId: string; recipientType: string; recipientKind: "organisation" | "individual" | "unknown";
  postcode: string; ward: string; beneficiaryArea: string; localBenefit: boolean;
  programme: string; grantType: string; sourceUrl: string; originalSourceUrl: string;
  publisher: string; dataset: string; datasetModified: string; licenceUrl: string;
};
export type GrantPayload = {
  grants: Grant[];
  audit: { retrievedAt: string; from: string; to: string; sourceUrl: string; historicalRows: number;
    uniqueRecords: number; duplicateIdsRemoved: number; publishers: number; recipients: number;
    mode: "snapshot" | "refreshed"; };
};
export const GRANT_SOURCE = "https://grantnav.threesixtygiving.org/district/Brighton%20and%20Hove.json";
export const HISTORY_FROM = "2023-04-01";
export const FUNDING_LABELS: Record<FundingType, string> = {
  government: "Government", lottery: "Lottery distributors", charitable: "Charitable & other", unknown: "Unclassified"
};
export function financialYear(date: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  if (!match || +match[2] < 1 || +match[2] > 12) return "Unknown";
  const start = +match[1] - (+match[2] < 4 ? 1 : 0);
  return `${start}/${String(start + 1).slice(-2)}`;
}
function displayName(value: unknown): string {
  const s = String(value || "Not published");
  if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(And|Of|The|For|In|To)\b/g, (s) => s.toLowerCase()).replace(/^(the|of)/, (s) => s[0].toUpperCase()+s.slice(1)).replace(/\b(Uk|Nhs|Bbc|Ymca|Cic)\b/g, (s) => s.toUpperCase());
}
export function normalizeGrant(raw: any, to: string): Grant | null {
  const date = String(raw.awardDateDateOnly || raw.awardDate || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < HISTORY_FROM || date > to || !raw.id) return null;
  const extra = raw.additional_data || {};
  const district = extra.recipientDistrictGeoCode || extra.GNRecipientOrgDistrictGeoCode || extra.recipientOrganizationLocation?.laua;
  if (district && district !== "E06000043") return null;
  const funder = raw.fundingOrganization?.[0] || {};
  const recipient = raw.recipientOrganization?.[0] || raw.recipientIndividual || {};
  const recipientKind = raw.recipientIndividual ? "individual" : raw.recipientOrganization?.length ? "organisation" : "unknown";
  const sourceType = String(extra.TSGFundingOrgType || "").toLowerCase();
  const fundingType: FundingType = sourceType.includes("government") ? "government" : sourceType.includes("lottery") ? "lottery" : sourceType.includes("grantmaking") ? "charitable" : "unknown";
  const beneficiary = raw.beneficiaryLocation || [];
  const areas = beneficiary.map((x: any) => x.name || x.geographicCode || "").filter(Boolean);
  const declaredDistrict = String(extra.GNBeneficiaryDistrictName || "");
  const localBenefit = declaredDistrict.toLowerCase() === "brighton and hove" || beneficiary.some((x: any) => (x.geographicCode || x.geoCode) === "E06000043" || /^brighton\s*(and|&)\s*hove$/i.test(x.name || ""));
  const numeric = raw.amountAwarded === null || raw.amountAwarded === undefined || raw.amountAwarded === "" ? null : Number(raw.amountAwarded);
  return {
    id: String(raw.id), title: String(raw.title || "Untitled published grant"), description: String(raw.description || "No description published."),
    amount: numeric !== null && Number.isFinite(numeric) ? numeric : null, currency: String(raw.currency || "Unknown"),
    awardDate: date, financialYear: financialYear(date), funder: displayName(extra.GNCanonicalFundingOrgName || funder.name), funderId: String(extra.GNCanonicalFundingOrgId || funder.id || ""),
    fundingType, recipient: recipientKind === "individual" ? "Individual recipient (anonymised)" : displayName(extra.GNCanonicalRecipientOrgName || recipient.name), recipientId: String(extra.GNCanonicalRecipientOrgId || recipient.id || `unidentified:${raw.id}`),
    recipientKind, recipientType: recipientKind === "individual" ? "Individual" : String(extra.recipientOrgInfos?.[0]?.organisationTypePrimary || "Not published"), postcode: String(recipient.postalCode || ""),
    ward: String(extra.recipientWardName || "Not published"), beneficiaryArea: areas.join("; ") || (declaredDistrict && declaredDistrict !== "Undetermined" ? declaredDistrict : "Not specified"), localBenefit,
    programme: (raw.grantProgramme || []).map((x: any) => x.title).filter(Boolean).join("; "), grantType: String(raw.simple_grant_type || "Grant award"),
    sourceUrl: `https://grantnav.threesixtygiving.org/grant/${encodeURIComponent(raw.id)}`,
    originalSourceUrl: String(raw.dataset?.distribution?.[0]?.accessURL || raw.dataSource || raw.dataset?.publisher?.website || "https://grantnav.threesixtygiving.org/"),
    publisher: String(raw.dataset?.publisher?.name || funder.name || "Not published"), dataset: String(raw.dataset?.title || "Published 360Giving data"),
    datasetModified: String(raw.dataset?.modified || raw.dateModified || "").slice(0, 10), licenceUrl: String(raw.dataset?.license || extra.metadata?.source_license || "")
  };
}
export function buildPayload(raw: any[], retrievedAt: string, historicalRows = raw.length, mode: "snapshot" | "refreshed" = "snapshot"): GrantPayload {
  const to = retrievedAt.slice(0,10);
  const records = new Map<string, Grant>(); let duplicates = 0;
  for (const row of raw) {
    const grant = normalizeGrant(row, to); if (!grant) continue;
    const old = records.get(grant.id);
    if (old) { duplicates++; if (old.datasetModified > grant.datasetModified) continue; }
    records.set(grant.id, grant);
  }
  const grants = [...records.values()].sort((a,b) => b.awardDate.localeCompare(a.awardDate) || a.id.localeCompare(b.id));
  return { grants, audit: { retrievedAt, from: HISTORY_FROM, to, sourceUrl: GRANT_SOURCE, historicalRows, uniqueRecords: grants.length, duplicateIdsRemoved: duplicates,
    publishers: new Set(grants.map(x => x.publisher)).size, recipients: new Set(grants.filter(x=>x.recipientKind === "organisation" && !x.recipientId.startsWith("unidentified:")).map(x=>x.recipientId)).size, mode } };
}
// Consume one grant at a time: the historical source is larger than a Worker can safely JSON.parse in full.
export async function streamGrants(body: ReadableStream<Uint8Array>, onGrant: (grant: any) => void): Promise<number> {
  const reader = body.getReader(), decoder = new TextDecoder();
  let prefix = "", started = false, ended = false, inString = false, escaped = false, depth = 0;
  let parts: string[] = [], count = 0, totalBytes = 0, objectLength = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 120_000_000) throw new Error("The source download exceeded the safe size limit.");
      let chunk = decoder.decode(value, { stream: true });
      if (!started) {
        prefix += chunk;
        const match = /"grants"\s*:\s*\[/.exec(prefix);
        if (!match) { if (prefix.length > 262144) throw new Error("The source has no grants array."); continue; }
        chunk = prefix.slice(match.index + match[0].length); prefix = ""; started = true;
      }
      let segment = depth ? 0 : -1;
      for (let i = 0; i < chunk.length && !ended; i++) {
        const char = chunk[i];
        if (depth === 0) {
          if (char === "]") { ended = true; break; }
          if (char === "{") { depth = 1; segment = i; inString = false; escaped = false; objectLength = 0; }
          else if (!/[\s,]/.test(char)) throw new Error("Unexpected data in the source grants array.");
          continue;
        }
        if (inString) { if (escaped) escaped = false; else if (char === "\\") escaped = true; else if (char === '"') inString = false; }
        else if (char === '"') inString = true;
        else if (char === "{" || char === "[") depth++;
        else if (char === "}" || char === "]") {
          depth--;
          if (depth === 0) {
            parts.push(chunk.slice(segment, i+1));
            onGrant(JSON.parse(parts.join(""))); count++; parts = []; segment = -1;
            if (count > 25000) throw new Error("Too many records in the source download.");
          }
        }
      }
      if (segment !== -1 && depth) { const part = chunk.slice(segment); parts.push(part); objectLength += part.length; if (objectLength > 2_000_000) throw new Error("A source record exceeded the safe size limit."); }
      if (ended) { await reader.cancel(); break; }
    }
    if (!started || !ended || depth !== 0) throw new Error("The source download was incomplete.");
    return count;
  } finally { reader.releaseLock(); }
}
