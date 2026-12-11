export type Position = number[];
export type Geometry = {type:string;coordinates?:any;geometries?:Geometry[]};
export type MapFact = {label:string;value:string};
export type MapProperties = {
  id:string;layerId:string;title:string;summary:string;sourceUrl:string;sourceDate:string|null;
  checkedAt:string;status?:string;locationNote?:string;temporalKind:"context"|"historical"|"reported"|"monitoring"|"alert";
  projectId?:string;facts?:MapFact[];colour?:string;[key:string]:unknown;
};
export type MapFeature = {type:"Feature";id?:string|number;geometry:Geometry;properties:MapProperties};
export type FeatureCollection = {type:"FeatureCollection";features:MapFeature[]};
export type MapLayer = {
  id:string;title:string;group:string;description:string;colour:string;count:number;defaultOn:boolean;
  kind:MapProperties["temporalKind"];sourceUrl:string;downloadUrls:string[];licence:string;licenceUrl:string;
  attribution:string;checkedAt:string;sourceDate?:string;updateFrequency:string;coverageNote?:string;
};
export type MapSnapshot = {checkedAt:string;layers:MapLayer[];features:FeatureCollection;boundary:FeatureCollection;gaps:string[]};
export type MapPeriod = "all"|"month"|"year"|string;
export const CITY_CENTRE:[number,number]=[-0.142,50.839];
export const EMPTY_COLLECTION:FeatureCollection={type:"FeatureCollection",features:[]};

// A month or year is an interval, never an invented observation day.
export function dateInterval(value:string|null|undefined):[number,number]|null {
  if(!value)return null;
  const m=/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?:T.*)?$/.exec(value);
  if(!m)return null;
  const y=Number(m[1]),month=m[2]?Number(m[2]):null,day=m[3]?Number(m[3]):null;
  if(month!==null&&(month<1||month>12))return null;
  const endDay=month?new Date(Date.UTC(y,month,0)).getUTCDate():31;
  if(day!==null&&(day<1||day>endDay))return null;
  const first=Date.UTC(y,month?month-1:0,day||1);
  const last=Date.UTC(y,month?month-1:11,day||endDay,23,59,59,999);
  return[first,last];
}
export function withinPeriod(feature:MapFeature,period:MapPeriod,now=new Date()):boolean {
  if(period==="all")return true;
  const interval=dateInterval(feature.properties.sourceDate);if(!interval)return false;
  const target=period==="month"?[now.getTime()-30*86400000,now.getTime()]:period==="year"?[now.getTime()-365*86400000,now.getTime()]:dateInterval(period);
  return !!target&&interval[1]>=target[0]&&interval[0]<=target[1];
}
export function geometryBounds(geometry:Geometry):[number,number,number,number]|null {
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
  function visit(c:any){if(!Array.isArray(c))return;if(typeof c[0]==="number"&&typeof c[1]==="number"){if(!Number.isFinite(c[0])||!Number.isFinite(c[1]))return;west=Math.min(west,c[0]);east=Math.max(east,c[0]);south=Math.min(south,c[1]);north=Math.max(north,c[1]);}else c.forEach(visit);}
  function walk(g:Geometry){visit(g.coordinates);g.geometries?.forEach(walk);}walk(geometry);
  return Number.isFinite(west)?[west,south,east,north]:null;
}
export function intersectsBounds(feature:MapFeature,bounds:[number,number,number,number]):boolean {
  const b=geometryBounds(feature.geometry);return !!b&&b[0]<=bounds[2]&&b[2]>=bounds[0]&&b[1]<=bounds[3]&&b[3]>=bounds[1];
}
export function searchable(feature:MapFeature):string {
  const p=feature.properties;return[p.title,p.summary,p.status,...(p.facts||[]).map(f=>`${f.label} ${f.value}`)].join(" ").toLowerCase();
}
export function matchesSearch(feature:MapFeature,query:string):boolean {return query.trim().toLowerCase().split(/\s+/).filter(Boolean).every(term=>searchable(feature).includes(term));}
export function validFeature(feature:MapFeature):boolean {
  const b=geometryBounds(feature.geometry);return !!b&&b[0]>=-180&&b[2]<=180&&b[1]>=-90&&b[3]<=90&&!!feature.properties.id&&!!feature.properties.layerId;
}
export function sourceDateLabel(value:string|null|undefined):string {
  if(!value)return "Date not supplied";
  const i=dateInterval(value);if(!i)return "Date not supplied";
  if(/^\d{4}$/.test(value))return value;
  if(/^\d{4}-\d{2}$/.test(value))return new Date(i[0]).toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
  return new Date(value.length===10?value+"T12:00:00Z":value).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
}
export function ageLabel(value:string,now=new Date()):string {
  const age=now.getTime()-new Date(value).getTime();if(!Number.isFinite(age))return "Check date unavailable";
  if(age<0)return sourceDateLabel(value);if(age<3600000)return `${Math.max(1,Math.floor(age/60000))} min ago`;
  if(age<86400000)return `${Math.floor(age/3600000)} hr ago`;return sourceDateLabel(value);
}
