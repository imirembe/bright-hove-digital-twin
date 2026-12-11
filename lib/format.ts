import type { Grant } from "./grants";
import { opportunityStatus, type Opportunity } from "./opportunities";
export const money = (amount:number|null, compact=false) => amount === null ? "Not published" : new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP", maximumFractionDigits:compact?1:2,minimumFractionDigits:0,...(compact?{notation:"compact" as const}:{})}).format(amount);
export const number = (value:number) => new Intl.NumberFormat("en-GB").format(value);
export const dateLabel = (value:string) => value ? new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value.slice(0,10)+"T12:00:00Z")) : "Not published";
export const sum = (records:Grant[]) => records.reduce((a,x)=>a+(x.currency==="GBP"?(x.amount??0):0),0);
export const matchText = (query:string, fields:unknown[]) => !query.trim() || fields.some(x=>String(x||"").toLowerCase().includes(query.trim().toLowerCase()));
export const safeLink = (url:string) => /^https?:\/\//i.test(url)?url:"https://grantnav.threesixtygiving.org/";
export const statusLabel = (o:Opportunity) => { const s=opportunityStatus(o); return s==="rolling"?"Open · rolling":s[0].toUpperCase()+s.slice(1); };
export function amountRange(o:Opportunity) { if(o.maxAmount!==null&&o.minAmount!==null)return `${money(o.minAmount,true)} – ${money(o.maxAmount,true)}`;if(o.maxAmount!==null)return `Up to ${money(o.maxAmount,true)}`;if(o.minAmount!==null)return `From ${money(o.minAmount,true)}`;return "Award varies"; }
export function dueLabel(o:Opportunity) { const s=opportunityStatus(o);if(s==="upcoming"&&o.opens)return `Opens ${dateLabel(o.opens)}`;if(o.deadline)return `${s==="closed"?"Closed":"Closes"} ${dateLabel(o.deadline)}`;return "Rolling applications"; }
export function csvDownload(filename:string, rows:(string|number|null)[][]) {
  const cell=(v:string|number|null)=>{let s=String(v??"");if(typeof v!=="number"&&/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const blob=new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
