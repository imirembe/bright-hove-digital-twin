"use client";
import {useState} from "react";
export default function CityResultSummary({text}:{text:string}){
  const [expanded,setExpanded]=useState(false),long=text.length>210;
  return <div className="cm-result-summary"><p className={`cm-detail-summary ${!expanded&&long?"is-condensed":""}`}>{text}</p>{long&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?"Show less":"Read more"}</button>}</div>;
}
