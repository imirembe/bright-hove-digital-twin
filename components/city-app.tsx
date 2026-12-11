"use client";
import {lazy,Suspense,useEffect,useState} from "react";
import CityMap from "./city-map";
const ResidentDashboard=lazy(()=>import("./resident-dashboard"));

export default function CityApp(){
  const [map,setMap]=useState(true);
  useEffect(()=>{const change=()=>{const h=window.location.hash; if(["#city-content","#resident-content","#main"].includes(h))return;setMap(!h||h==="#map");};change();window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change);},[]);
  return map?<CityMap/>:<Suspense fallback={<div className="cm-view-loading" role="status">Loading the spending and research views…</div>}><ResidentDashboard/></Suspense>;
}
