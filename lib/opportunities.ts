export type Opportunity = {
  id: string; title: string; funder: string; funderType: string; applicantTypes: string[];
  sectors: string[]; geography: string; minAmount: number | null; maxAmount: number | null;
  opens?: string | null; deadline?: string | null; status: string; summary: string; eligibility: string;
  sourceUrl: string; checkedAt: string; classificationNote?: string; caveats?: string[] | string;
  [key: string]: unknown;
};
export function opportunityStatus(o: Opportunity, now = new Date().toISOString()): string {
  const today = now.slice(0,10);
  if (o.deadline?.includes("T") && now.includes("T") && Date.parse(o.deadline) < Date.parse(now)) return "closed";
  if (o.deadline && o.deadline.slice(0,10) < today) return "closed";
  if (o.opens && o.opens.slice(0,10) > today) return "upcoming";
  if (o.status === "upcoming" && o.opens && o.opens.slice(0,10) <= today) return "open";
  return o.status;
}
export function isStale(o: Opportunity, today = new Date().toISOString().slice(0,10)): boolean {
  return (Date.parse(today) - Date.parse(o.checkedAt.slice(0,10))) / 86400000 > 30;
}
