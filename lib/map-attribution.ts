/** Keep the map's own attribution links intact, then fold the panel after reading time. */
export function collapseMapAttribution(container:HTMLElement):void{
 const control=container.querySelector<HTMLElement>(".maplibregl-ctrl-attrib"),button=control?.querySelector<HTMLElement>(".maplibregl-ctrl-attrib-button");
 if(control?.classList.contains("maplibregl-compact-show"))button?.click();
}
export function installAttributionCollapse(map:{getContainer:()=>HTMLElement;on:(type:string,listener:()=>void)=>void;off:(type:string,listener:()=>void)=>void}):()=>void{
 const container=map.getContainer(),button=container.querySelector<HTMLElement>(".maplibregl-ctrl-attrib-button");
 const collapse=()=>collapseMapAttribution(container),timer=setTimeout(collapse,5000),manual=()=>clearTimeout(timer),events=["dragstart","click","wheel"];
 button?.addEventListener("click",manual);for(const event of events)map.on(event,collapse);
 return()=>{clearTimeout(timer);button?.removeEventListener("click",manual);for(const event of events)map.off(event,collapse);};
}
