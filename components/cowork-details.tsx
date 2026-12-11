"use client";
import {Clock3,ExternalLink,Laptop,Ticket,Accessibility} from "lucide-react";
import type {CityItem} from "../lib/discovery";
export default function CoworkDetails({item}:{item:CityItem}){
 if(item.serviceType!=="cowork")return null;
 return <section><div className="cm-compact-facts"><div><Ticket size={20}/><small>Day access</small><strong>{String(item.dayPassLabel||({"members-only":"Members only",tour:"Tour / enquire"} as Record<string,string>)[String(item.accessType)]||"Check price")}</strong></div><div><Clock3 size={20}/><small>Published hours</small><strong style={{fontSize:14}}>{String(item.openingHours||"Check venue")}</strong></div></div>{Array.isArray(item.amenities)&&<div className="cm-amenity-row">{item.amenities.slice(0,4).map(value=><span key={String(value)}><Laptop size={13}/>{String(value)}</span>)}</div>}{!!item.accessNote&&<p className="cm-source-mini"><Accessibility size={14}/> {String(item.accessNote)}</p>}<a className="cm-primary-action" href={String(item.bookingUrl||item.sourceUrl)} target="_blank" rel="noopener noreferrer">{item.accessType==="tour"?"Arrange a visit":"Venue & access details"}<ExternalLink size={15}/></a></section>;
}
