"use client";
import {ExternalLink,Route,TriangleAlert} from "lucide-react";
import type {BusNetwork,BusRoute} from "../lib/bus-network";
import type {BusDisruption,BusDisruptionSnapshot} from "../lib/bus-disruptions";
import type {CityItem} from "../lib/discovery";
import {sourceDateLabel} from "../lib/map";
export function BusNetworkDetails({item,network,route,notices,disruptions,onRoute}:{item:CityItem;network:BusNetwork;route:BusRoute|undefined;notices:BusDisruption[];disruptions:BusDisruptionSnapshot;onRoute:(name:string)=>void}){
 if(!["bus","bus-route","bus-stop"].includes(String(item.serviceType)))return null;
 const operator=String(item.operatorRef||route?.operatorRef||""),stagecoach=operator==="SCSO";
 return <section className="cm-bus-network-details">
  {item.serviceType==="bus-stop"&&<><div className="cm-stop-routes">{network.routes.filter(r=>((item.routeIds||[]) as string[]).includes(r.id)).map(r=><button key={r.id} title={r.operatorName} onClick={()=>onRoute(r.id)}>{r.name}</button>)}</div><small className="cm-source-mini">Published routes · {sourceDateLabel(network.serviceDate)}</small></>}
  {item.serviceType==="bus"&&!route&&<p className="cm-source-mini">Scheduled route line unavailable for this service.</p>}{route&&<p className="cm-source-mini"><Route size={13}/> {route.sourceKind==="operator-txc-snapshot"?"Published":"Scheduled"} route {route.name} shown · diversions may differ</p>}
  {notices.map(notice=><details className="cm-bus-notice" key={notice.id}><summary><TriangleAlert size={17}/><strong>{notice.title}</strong></summary><p>{notice.summary}</p>{notice.sourcePeriodText&&<small>{notice.sourcePeriodText}</small>}<a href={notice.sourceUrl} target="_blank" rel="noopener noreferrer">Read operator notice<ExternalLink size={13}/></a><small>{notice.mode==="manual-review"?"Reviewed operator notice":"Reported disruption"} · {sourceDateLabel(notice.checkedAt)}</small></details>)}
  <a className="cm-service-link" href={stagecoach?"https://www.stagecoachbus.com/service-updates":"https://www.buses.co.uk/service-updates"} target="_blank" rel="noopener noreferrer">Check service updates<ExternalLink size={14}/></a>{(stagecoach||disruptions.bhbcRecords===0)&&<small className="cm-source-mini">Notice coverage is incomplete.</small>}
 </section>;
}
