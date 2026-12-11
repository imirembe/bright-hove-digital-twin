"use client";
import {Bike,Route,MoveRight,ExternalLink} from "lucide-react";
import type {CityItem} from "../lib/discovery";
import {sourceDateLabel} from "../lib/map";
export default function CycleDetails({item}:{item:CityItem}){
 if(item.serviceType!=="cycle")return null;
 const length=Number(item.lengthM),surface=item.facts?.find(f=>f.label==="Mapped surface")?.value;
 return <section className="cm-cycle-detail"><div className={`cm-cycle-facility ${String(item.facilityType)}`}><Bike size={25}/><strong>{String(item.facilityLabel)}</strong></div><div className="cm-compact-facts"><div><Route size={21}/><small>Mapped segment</small><strong>{length>=1000?`${(length/1000).toFixed(1)} km`:`${length} m`}</strong></div><div><MoveRight size={21}/><small>Direction</small><strong style={{fontSize:14}}>{String(item.direction||"Not specified")}</strong></div></div>{surface&&<div className="cm-amenity-row"><span>{surface}</span></div>}<p className="cm-source-mini">Mapped {sourceDateLabel(String(item.sourceDate))} · current closures unverified</p><a className="cm-primary-action" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">View mapped section<ExternalLink size={15}/></a></section>;
}
