import type {MapFeature,MapLayer} from "./map";
export const FLOOD_URL="https://environment.data.gov.uk/flood-monitoring/id/floods?lat=50.83&long=-0.14&dist=20";
export const RAIN_URL="https://environment.data.gov.uk/flood-monitoring/id/stations/E8743";
export function normalizeFloodAlerts(raw:any,areas:MapFeature[],layer:MapLayer,checkedAt:string):MapFeature[]{
  if(!Array.isArray(raw?.items))throw new Error("Flood feed did not return a valid records collection.");
  const records:MapFeature[]=[];
  for(const r of raw.items){
    const code=r.floodAreaID||r.floodArea?.notation||String(r.floodArea?.["@id"]||"").split("/").pop();
    const area=areas.find(a=>a.properties.areaCode===code);if(!area||Number(r.severityLevel)===4)continue;
    const rawId=String(r["@id"]||`${code}-${r.timeRaised}`),id=`flood-alerts:${rawId}`;
    const sourceDate=r.timeMessageChanged||r.timeSeverityChanged||r.timeRaised||null;
    records.push({type:"Feature",id,geometry:area.geometry,properties:{id,layerId:layer.id,title:r.description||area.properties.title,summary:r.message||"See the Environment Agency warning for the latest advice.",sourceUrl:`https://check-for-flooding.service.gov.uk/target-area/${encodeURIComponent(code)}`,sourceDate,checkedAt,status:r.severity||"Published flood alert",locationNote:"Official Environment Agency warning-area polygon. A warning covers an area; it does not confirm flooding at every property.",temporalKind:"alert",areaCode:code,colour:layer.colour,facts:[{label:"Severity",value:String(r.severity||r.severityLevel||"Not supplied")},{label:"Message changed",value:sourceDate||"Not supplied"},{label:"Area code",value:code}]}});
  }return records;
}
export function normalizeRainfall(raw:any,previous:MapFeature,checkedAt:string):MapFeature{
  const station=Array.isArray(raw?.items)?raw.items[0]:raw?.items;
  if(!station||station.stationReference!=="E8743")throw new Error("Rainfall station response was invalid.");
  const measures=Array.isArray(station.measures)?station.measures:[station.measures];
  const measure=measures.find((m:any)=>m?.parameter==="rainfall"),reading=measure?.latestReading;
  if(!reading||typeof reading.value!=="number"||!Number.isFinite(reading.value)||!Number.isFinite(Date.parse(reading.dateTime)))throw new Error("Rainfall observation was unavailable.");
  const observation={parameter:"Rainfall",unit:String(measure.unitName||"mm"),periodSeconds:Number(measure.period)||900,value:reading.value,observedAt:reading.dateTime,sourceUrl:String(measure["@id"]||RAIN_URL).replace(/^http:/,"https:")};
  return{...previous,properties:{...previous.properties,checkedAt,sourceDate:reading.dateTime,temporalKind:"monitoring",observations:[observation],facts:[{label:"Rainfall",value:`${observation.value} ${observation.unit} / ${observation.periodSeconds/60} min`},{label:"Observed at (UTC)",value:reading.dateTime}]}};
}
