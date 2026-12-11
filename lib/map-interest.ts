import type {CityItem} from "./discovery.ts";
import {canonicalNewsUrl,newsDate} from "./local-news.ts";
import evidence from "../data/map/popularity-evidence.json" with {type:"json"};

export const INTEREST_WINDOW_MS=7*86400000;
export type InterestRecord={key:string;visitors:number;views:number;saves:number;score:number};
export type InterestSnapshot={checkedAt:string;items:InterestRecord[]};
export type MarkerAttention={kind:"popular"|"widely-reported";label:string;reason:string;sourceUrls:string[]};
export function parseInterestSnapshot(value:unknown):InterestSnapshot|null{const v=value as Partial<InterestSnapshot>|null;if(!v||typeof v.checkedAt!=="string"||!Number.isFinite(Date.parse(v.checkedAt))||!Array.isArray(v.items)||v.items.length>30)return null;const valid=v.items.every(r=>r&&validInterestKey(r.key)&&Number.isSafeInteger(r.visitors)&&r.visitors>=5&&Number.isSafeInteger(r.views)&&r.views>=0&&r.views<=r.visitors&&Number.isSafeInteger(r.saves)&&r.saves>=0&&r.saves<=r.visitors&&Number.isFinite(r.score)&&r.score>=10&&r.score<=r.visitors*4);return valid?v as InterestSnapshot:null;}
export function canRecordInterest(item:CityItem):boolean{return !["alert","travel"].includes(item.kind)&&!["bus","rail","tide","swim","cycle","coverage","bus-stop","bus-route"].includes(String(item.serviceType));}
export function interestKey(item:CityItem):string{return `${item.kind}:${item.kind==="news"?canonicalNewsUrl(item.sourceUrl)||item.id:item.id}`;}
export function validInterestKey(value:unknown):value is string{return typeof value==="string"&&value.length<=1200&&/^(?:news|event|activity|nature|place|heritage|food|health|project|funding):[^\x00-\x1f\x7f]+$/.test(value);}
export function sourceAttention(item:CityItem,now=new Date()):MarkerAttention|null{
 const reviewed=evidence.items.find(r=>r.itemId===item.id&&canonicalNewsUrl(r.sourceUrl)===canonicalNewsUrl(item.sourceUrl));
 if(reviewed&&Date.parse(reviewed.checkedAt)<=now.getTime()&&now.getTime()-Date.parse(reviewed.checkedAt)<=INTEREST_WINDOW_MS&&Date.parse(reviewed.expiresAt)>now.getTime())return {kind:"popular",label:reviewed.label,reason:reviewed.reason,sourceUrls:[reviewed.sourceUrl]};
 if(item.kind!=="news"||item.newsCollectionMode!=="manual-review")return null;
 const date=newsDate(item),age=now.getTime()-Date.parse(date||"");if(!Number.isFinite(age)||age< -300000||age>INTEREST_WINDOW_MS)return null;
 const links=[item.sourceUrl,...(Array.isArray(item.alternateSourceUrls)?item.alternateSourceUrls:[])].map(canonicalNewsUrl).filter(Boolean) as string[];
 const publishers=new Map<string,string>();for(const link of links){const host=new URL(link).hostname.replace(/^www\./,"");if(["news.google.com","feeder.co","feedly.com"].includes(host))continue;publishers.set(host,link);}
 if(publishers.size<2)return null;
 return {kind:"widely-reported",label:"Widely reported",reason:`Reported by ${publishers.size} news outlets`,sourceUrls:[...publishers.values()]};
}
export function markerAttention(item:CityItem,snapshot:InterestSnapshot|null,now=new Date()):MarkerAttention|null{
 if(!canRecordInterest(item))return null;
 const age=now.getTime()-Date.parse(snapshot?.checkedAt||"");
 const record=age>=0&&age<=5*60000?snapshot?.items.find(r=>r.key===interestKey(item)):undefined;
 if(record&&record.visitors>=5&&record.score>=10)return {kind:"popular",label:"Popular this week",reason:`${record.views} visitors opened this · ${record.saves} saved it in the last 7 days`,sourceUrls:[]};
 return sourceAttention(item,now);
}
