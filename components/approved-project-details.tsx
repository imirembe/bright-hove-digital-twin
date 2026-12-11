"use client";
import {CalendarCheck,Clock3,ExternalLink} from "lucide-react";
import type {CityItem} from "../lib/discovery";
const date=(value:unknown)=>new Date(String(value)).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/London"});
export default function ApprovedProjectDetails({item}:{item:CityItem}){
 if(item.approvedProject!==true)return null;
 return <section className="cm-approved-detail"><div className={`cm-approved-status ${item.deliveryStatus==="paused"?"paused":""}`}><Clock3 size={23}/><strong>{String(item.statusLabel)}</strong></div><div className="cm-compact-facts"><div><CalendarCheck size={21}/><small>{String(item.approvalLabel)}</small><strong style={{fontSize:16}}>{date(item.approvalAt)}</strong></div><div><Clock3 size={21}/><small>Status evidence</small><strong style={{fontSize:16}}>{date(item.statusAsOf)}</strong></div></div><div className="cm-approved-links"><a href={String(item.approvalSourceUrl)} target="_blank" rel="noopener noreferrer">Approval decision<ExternalLink size={14}/></a><a href={String(item.statusSourceUrl)} target="_blank" rel="noopener noreferrer">Delivery update<ExternalLink size={14}/></a></div></section>;
}
