"use client";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { FUNDING_LABELS, type FundingType } from "../lib/grants";
import { safeLink } from "../lib/format";
export function TypeBadge({type}:{type:string}) { return <span className={`type-badge ${["government","lottery","charitable"].includes(type)?type:"unknown"}`}><span/>{FUNDING_LABELS[type as FundingType]||"Unclassified"}</span>; }
export function SourceLink({url,children="View original source"}:{url:string;children?:ReactNode}) { return <a className="source-link" href={safeLink(url)} target="_blank" rel="noreferrer">{children}<ExternalLink size={14}/></a>; }
export function Select({value,onChange,label,children}:{value:string;onChange:(v:string)=>void;label:string;children:ReactNode}) { return <label className="select-wrap"><span className="sr-only">{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{children}</select><ChevronDown size={15}/></label>; }
