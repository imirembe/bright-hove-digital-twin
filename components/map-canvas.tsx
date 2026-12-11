"use client";
import {useEffect,useRef} from "react";
import {CITY_CENTRE,EMPTY_COLLECTION,geometryBounds,type FeatureCollection,type MapFeature} from "../lib/map";
import {requireMapRenderer,type MapRenderer} from "../lib/map-renderer";
import {iconSvg,iconKinds,markerImageExpression} from "../lib/map-icons";
import {groupVenueMarkers,pointKey} from "../lib/map-markers";
import {vehicleDisplay} from "../lib/map-vehicles";
import {specificMapSelection} from "../lib/city-selection";
import {selectionPanOffset} from "../lib/mobile-map";
import {observeElementSize} from "../lib/layout-observer";
import {installAttributionCollapse} from "../lib/map-attribution";
import type {NearbyOrigin} from "../lib/nearby";
import {applyCoastalMapTheme,transitionVehicleReports} from "../lib/map-experience";
const fc=(features:MapFeature[]):FeatureCollection=>({type:"FeatureCollection",features});
declare global {interface Window {maplibregl?:MapRenderer;}}
let libraryPromise:Promise<MapRenderer>|undefined;
async function mapLibrary():Promise<MapRenderer>{
  if(window.maplibregl)return requireMapRenderer(window.maplibregl);
  if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="/vendor/maplibre/maplibre-gl.js";script.onload=()=>{try{resolve(requireMapRenderer(window.maplibregl));}catch(error){libraryPromise=undefined;script.remove();reject(error);}};script.onerror=()=>{libraryPromise=undefined;script.remove();reject(new Error("The map renderer could not load."));};document.head.appendChild(script);});
  return libraryPromise;
}

export default function MapCanvas({features,overlays,boundary,selected,onSelect,onBounds,onStatus,command,followed,networkLines,networkStops,motion,selectionInset,nearbyOrigin}:{nearbyOrigin:NearbyOrigin|null;selectionInset:number;motion:boolean;networkLines:MapFeature[];networkStops:MapFeature[];features:MapFeature[];overlays:MapFeature[];boundary:FeatureCollection;selected:MapFeature|null;onSelect:(f:MapFeature[])=>void;onBounds:(b:[number,number,number,number])=>void;onStatus:(s:string)=>void;command:{action:string;id:number;feature?:MapFeature};followed:MapFeature|null}){
  const container=useRef<HTMLDivElement>(null),map=useRef<any>(null),ready=useRef(false);
  const vehicleFrame=useRef(0),vehicleData=useRef<MapFeature[]>([]),vehicleSignature=useRef(""),revealPending=useRef(false);
  function toolbarPadding(extra=20){const workspace=container.current?.parentElement;const bottom=workspace?parseFloat(getComputedStyle(workspace).getPropertyValue("--cm-toolbar-bottom")):NaN;return Math.min((Number.isFinite(bottom)?bottom:180)+extra,Math.max(110,(container.current?.clientHeight||600)-180));}
  const latest=useRef({features,overlays,boundary,selected,onSelect,onBounds,onStatus,followed,networkLines,networkStops,motion,selectionInset,nearbyOrigin});latest.current={features,overlays,boundary,selected,onSelect,onBounds,onStatus,followed,networkLines,networkStops,motion,selectionInset,nearbyOrigin};
  function drawVehicles(){
    const m=map.current;if(!m||!ready.current)return;const next=latest.current.overlays.filter(f=>f.geometry.type==="Point"&&f.properties.layerId==="city-service-bus"),tracked=latest.current.followed?.properties.id||next.find(f=>f.properties.id===latest.current.selected?.properties.id)?.properties.id;
    const signature=String(latest.current.motion)+":"+tracked+":"+next.map(f=>`${f.properties.id}:${f.properties.observedAt}:${f.geometry.coordinates}:${f.properties.operatorRef}:${f.properties.route}:${f.properties.routeColour}`).join("|");if(signature===vehicleSignature.current)return;vehicleSignature.current=signature;cancelAnimationFrame(vehicleFrame.current);
    const previous=vehicleData.current;const paint=(values:MapFeature[])=>{vehicleData.current=values;const groups=vehicleDisplay(values,tracked);m.getSource("city-buses")?.setData(fc(groups.normal));m.getSource("city-route-buses")?.setData(fc(groups.route));m.getSource("city-tracked")?.setData(fc(groups.focused));};
    if(!latest.current.motion||!previous.length||!next.length||document.visibilityState!=="visible"){paint(next);return;}
    const start=transitionVehicleReports(previous,next,0);if(!start.some((feature,index)=>feature!==next[index])){paint(next);return;}
    const started=performance.now();const animate=(time:number)=>{if(!ready.current)return;const progress=Math.min(1,(time-started)/650);paint(transitionVehicleReports(previous,next,progress));if(progress<1)vehicleFrame.current=requestAnimationFrame(animate);};vehicleFrame.current=requestAnimationFrame(animate);
  }
  function revealSelection(){
    const m=map.current,current=latest.current;if(!m||!ready.current||!current.selected||current.selectionInset<=0)return;
    if(m.isMoving()){if(!revealPending.current){revealPending.current=true;m.once("moveend",()=>{revealPending.current=false;revealSelection();});}return;}
    const bounds=geometryBounds(current.selected.geometry);if(!bounds)return;
    const point=m.project([(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2]),canvas=m.getCanvas();
    const offset=selectionPanOffset(point,canvas.clientWidth,canvas.clientHeight,toolbarPadding(0),current.selectionInset);
    if(offset)m.panBy(offset,{duration:current.motion?220:0});
  }
  function draw(){const m=map.current;if(!m||!ready.current)return;const origin=latest.current.nearbyOrigin;m.getSource("nearby-location")?.setData(fc(origin?.kind==="device"?[{type:"Feature",geometry:{type:"Point",coordinates:origin.coordinates},properties:{id:"device-location",layerId:"device-location",title:"Your approximate location",summary:"",sourceUrl:"",sourceDate:null,checkedAt:"",temporalKind:"context"}}]:[]));m.getSource("records-points")?.setData(fc(latest.current.features.filter(f=>f.geometry.type==="Point"&&!f.properties.layerId.startsWith("discover-"))));m.getSource("records-daily")?.setData(fc(groupVenueMarkers(latest.current.features.filter(f=>f.geometry.type==="Point"&&f.properties.layerId.startsWith("discover-")))));m.getSource("records-areas")?.setData(fc(latest.current.features.filter(f=>f.geometry.type!=="Point")));m.getSource("city-areas")?.setData(fc(latest.current.overlays.filter(f=>f.geometry.type!=="Point")));m.getSource("city-points")?.setData(fc(latest.current.overlays.filter(f=>f.geometry.type==="Point"&&f.properties.layerId!=="city-service-bus")));drawVehicles();m.getSource("bus-network-lines")?.setData(fc(latest.current.networkLines));m.getSource("bus-network-stops")?.setData(fc(latest.current.networkStops));m.getSource("selected")?.setData(fc(latest.current.selected?[latest.current.selected]:[]));}
  useEffect(()=>{
    let cancelled=false;let stopObservingSize:(()=>void)|undefined,removeAttributionBehaviour:(()=>void)|undefined;
    mapLibrary().then(gl=>{
      if(cancelled||!container.current)return;
      const m=new gl.Map({container:container.current,style:"https://tiles.openfreemap.org/styles/positron",center:[-0.142,50.8305],zoom:12.6,minZoom:9,maxZoom:19,maxBounds:[[-0.55,50.63],[0.3,51.1]],pitch:0,maxPitch:0,dragRotate:false,touchPitch:false,attributionControl:false,renderWorldCopies:false});map.current=m;stopObservingSize=observeElementSize(container.current,()=>m.resize());
      m.addControl(new gl.AttributionControl({compact:true,customAttribution:'© Crown copyright · ONS · <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank">Public data: OGL v3</a>'}),"bottom-right");
      m.addControl(new gl.ScaleControl({maxWidth:100,unit:"metric"}),"bottom-left");
      removeAttributionBehaviour=installAttributionCollapse(m);
      m.on("load",async()=>{
        if(cancelled)return;
        try{
        applyCoastalMapTheme(m);
        await Promise.all(iconKinds.flatMap(kind=>[false,true].map(highlight=>new Promise<void>((resolve,reject)=>{const img=new Image(highlight?96:64,highlight?96:64);img.onload=()=>{if(!cancelled)m.addImage(`interest-${kind}${highlight?"-popular":""}`,img,{pixelRatio:2});resolve();};img.onerror=()=>reject(new Error("Map icons could not load."));img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(iconSvg(kind,64,highlight));}))));
        if(cancelled)return;
        m.addSource("city-boundary",{type:"geojson",data:latest.current.boundary});
        m.addLayer({id:"city-outline",type:"line",source:"city-boundary",paint:{"line-color":"#48796d","line-width":1.8,"line-opacity":0.65}});
        m.addSource("records-areas",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"record-fill",type:"fill",source:"records-areas",filter:["==",["geometry-type"],"Polygon"],paint:{"fill-color":["get","colour"],"fill-opacity":["case",["in",["get","layerId"],["literal",["parks","playgrounds"]]],0.05,0.13]}});
        m.addLayer({id:"record-line",type:"line",source:"records-areas",paint:{"line-color":["get","colour"],"line-width":1.6,"line-opacity":0.7}});
        m.addSource("records-points",{type:"geojson",data:EMPTY_COLLECTION,cluster:true,clusterMaxZoom:14,clusterRadius:30});
        m.addLayer({id:"record-clusters",type:"circle",source:"records-points",filter:["has","point_count"],paint:{"circle-color":"#fff","circle-radius":["step",["get","point_count"],15,20,18,100,21],"circle-stroke-color":"#60776e","circle-stroke-width":1.5}});
        m.addLayer({id:"record-cluster-count",type:"symbol",source:"records-points",filter:["has","point_count"],layout:{"text-field":["get","point_count_abbreviated"],"text-font":["Noto Sans Regular"],"text-size":12},paint:{"text-color":"#294f42"}});
        m.addLayer({id:"record-points",type:"symbol",source:"records-points",filter:["!",["has","point_count"]],layout:{"icon-image":markerImageExpression,"icon-size":1,"icon-allow-overlap":true}});
        m.addSource("records-daily",{type:"geojson",data:EMPTY_COLLECTION,cluster:true,clusterMaxZoom:13,clusterRadius:48,clusterProperties:{totalUpdates:["+",["get","groupCount"]]}});
        m.addLayer({id:"record-daily-clusters",type:"circle",source:"records-daily",filter:["has","point_count"],paint:{"circle-color":"#fbfdfc","circle-radius":["step",["get","totalUpdates"],16,10,19,30,22],"circle-stroke-color":"#4e7967","circle-stroke-width":2}});
        m.addLayer({id:"record-daily-cluster-count",type:"symbol",source:"records-daily",filter:["has","point_count"],layout:{"text-field":["to-string",["get","totalUpdates"]],"text-font":["Noto Sans Regular"],"text-size":13},paint:{"text-color":"#315b49"}});
        m.addLayer({id:"record-daily",type:"symbol",source:"records-daily",filter:["!",["has","point_count"]],layout:{"icon-image":markerImageExpression,"icon-size":.82,"icon-allow-overlap":false}});
        m.addLayer({id:"record-daily-badge",type:"circle",source:"records-daily",filter:["all",["!",["has","point_count"]],[">",["get","groupCount"],1]],paint:{"circle-color":"#fff","circle-radius":8,"circle-stroke-color":"#385f48","circle-stroke-width":1,"circle-translate":[10,10]}});
        m.addLayer({id:"record-daily-count",type:"symbol",source:"records-daily",filter:["all",["!",["has","point_count"]],[">",["get","groupCount"],1]],layout:{"text-field":["to-string",["get","groupCount"]],"text-font":["Noto Sans Regular"],"text-size":10,"text-offset":[1,1],"text-allow-overlap":true},paint:{"text-color":"#234a36"}});
        m.addSource("city-areas",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"city-landmark-fill",type:"fill",source:"city-areas",paint:{"fill-color":"#356c72","fill-opacity":0.07}},"record-daily");
        m.addLayer({id:"city-landmark-line",type:"line",source:"city-areas",paint:{"line-color":["coalesce",["get","colour"],"#356c72"],"line-width":["case",["==",["get","layerId"],"city-service-cycle"],3.5,1.2]}},"record-daily");
        m.addLayer({id:"city-cycle-label",type:"symbol",source:"city-areas",filter:["==",["get","layerId"],"city-service-cycle"],minzoom:14,layout:{"symbol-placement":"line","text-field":["get","title"],"text-font":["Noto Sans Regular"],"text-size":11,"symbol-spacing":400,"text-optional":true},paint:{"text-color":"#136d79","text-halo-color":"white","text-halo-width":2}});
        m.addSource("bus-network-lines",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"bus-route-casing",type:"line",source:"bus-network-lines",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"#fff","line-width":["interpolate",["linear"],["zoom"],11,4,15,8],"line-opacity":.9}},"record-daily");
        m.addLayer({id:"bus-route-line",type:"line",source:"bus-network-lines",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":["get","colour"],"line-width":["interpolate",["linear"],["zoom"],11,2,15,4.5],"line-opacity":.85}},"record-daily");
        m.addSource("bus-network-stops",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"bus-stop-points",type:"circle",source:"bus-network-stops",minzoom:13.3,paint:{"circle-radius":["interpolate",["linear"],["zoom"],13,3,17,5],"circle-color":"#fff","circle-stroke-color":["get","colour"],"circle-stroke-width":2}},"record-daily");
        m.addLayer({id:"bus-stop-names",type:"symbol",source:"bus-network-stops",minzoom:15,layout:{"text-field":["get","title"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.3],"text-optional":true},paint:{"text-color":"#385d51","text-halo-color":"#fff","text-halo-width":2}},"record-daily");
        m.addSource("city-buses",{type:"geojson",data:EMPTY_COLLECTION,cluster:true,clusterMaxZoom:12,clusterRadius:25});
        m.addLayer({id:"city-bus-clusters",type:"circle",source:"city-buses",filter:["has","point_count"],paint:{"circle-color":"#1e6b87","circle-radius":13,"circle-stroke-color":"white","circle-stroke-width":2}},"record-daily");
        m.addLayer({id:"city-bus-cluster-count",type:"symbol",source:"city-buses",filter:["has","point_count"],layout:{"text-field":["get","point_count_abbreviated"],"text-size":12,"text-font":["Noto Sans Regular"]},paint:{"text-color":"white"}},"record-daily");
        m.addLayer({id:"city-bus-route-ring",type:"circle",source:"city-buses",filter:["all",["!",["has","point_count"]],["has","networkRoute"]],paint:{"circle-radius":13,"circle-color":"#fff","circle-stroke-color":["coalesce",["get","routeColour"],"#1e6b87"],"circle-stroke-width":2}},"record-daily");
        m.addLayer({id:"city-bus-heading",type:"symbol",source:"city-buses",filter:["all",["!",["has","point_count"]],["has","bearing"]],layout:{"icon-image":"interest-heading","icon-size":1.1,"icon-rotate":["get","bearing"],"icon-rotation-alignment":"map","icon-allow-overlap":true}},"record-daily");
        m.addLayer({id:"city-bus-points",type:"symbol",source:"city-buses",filter:["!",["has","point_count"]],layout:{"icon-image":"interest-bus","icon-size":.76,"icon-allow-overlap":false,"text-field":["get","shortLabel"],"text-font":["Noto Sans Regular"],"text-size":12,"text-offset":[0,1.5],"text-optional":true},paint:{"text-color":"#164b63","text-halo-color":"white","text-halo-width":2}},"record-daily");
        m.addSource("city-points",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"city-service-points",type:"symbol",source:"city-points",layout:{"icon-image":markerImageExpression,"icon-size":["case",["==",["get","iconKind"],"landmark"],.58,.85],"icon-allow-overlap":false,"text-field":["get","shortLabel"],"text-font":["Noto Sans Regular"],"text-size":12,"text-offset":[0,1.9],"text-optional":true},paint:{"text-color":"#244a48","text-halo-color":"white","text-halo-width":2.5}});
        m.addSource("city-route-buses",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"city-route-bus-ring",type:"circle",source:"city-route-buses",paint:{"circle-radius":17,"circle-color":"#fff","circle-opacity":.95,"circle-stroke-color":["coalesce",["get","routeColour"],"#176f89"],"circle-stroke-width":3}});
        m.addLayer({id:"city-route-bus-heading",type:"symbol",source:"city-route-buses",filter:["has","bearing"],layout:{"icon-image":"interest-heading","icon-size":1.3,"icon-rotate":["get","bearing"],"icon-rotation-alignment":"map","icon-allow-overlap":true}});
        m.addLayer({id:"city-route-bus-points",type:"symbol",source:"city-route-buses",layout:{"icon-image":"interest-bus","icon-size":.96,"icon-allow-overlap":true,"text-field":["get","shortLabel"],"text-font":["Noto Sans Regular"],"text-size":11,"text-offset":[0,1.5],"text-optional":true},paint:{"icon-opacity":1,"text-opacity":1,"text-color":"#164b63","text-halo-color":"white","text-halo-width":2}});
        m.addSource("city-tracked",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"city-tracked-heading",type:"symbol",source:"city-tracked",filter:["has","bearing"],layout:{"icon-image":"interest-heading","icon-size":1.4,"icon-rotate":["get","bearing"],"icon-rotation-alignment":"map","icon-allow-overlap":true}});
        m.addLayer({id:"city-tracked-points",type:"symbol",source:"city-tracked",layout:{"icon-image":"interest-bus","icon-size":1.1,"icon-allow-overlap":true,"text-field":["get","title"],"text-font":["Noto Sans Regular"],"text-size":13,"text-offset":[0,1.8],"text-allow-overlap":true},paint:{"text-color":"#164b63","text-halo-color":"white","text-halo-width":2}});
        m.addSource("selected",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"selected-line",type:"line",source:"selected",filter:["!=",["geometry-type"],"Point"],paint:{"line-color":"#163c55","line-width":3}});
        m.addLayer({id:"selected-pulse",type:"circle",source:"selected",filter:["==",["geometry-type"],"Point"],paint:{"circle-color":"#1786a2","circle-radius":18,"circle-opacity":0,"circle-stroke-width":0}});
        m.addLayer({id:"selected-point",type:"circle",source:"selected",filter:["==",["geometry-type"],"Point"],paint:{"circle-color":"#fff","circle-opacity":0,"circle-radius":20,"circle-stroke-color":"#163c55","circle-stroke-width":2.5}});
        m.addSource("nearby-location",{type:"geojson",data:EMPTY_COLLECTION});
        m.addLayer({id:"nearby-location-halo",type:"circle",source:"nearby-location",paint:{"circle-radius":15,"circle-color":"#2386d5","circle-opacity":.16}});
        m.addLayer({id:"nearby-location-point",type:"circle",source:"nearby-location",paint:{"circle-radius":6,"circle-color":"#197ac2","circle-stroke-width":2.5,"circle-stroke-color":"#fff"}});
        ready.current=true;draw();latest.current.onStatus("");
        const initialBounds=geometryBounds({type:"GeometryCollection",geometries:[...latest.current.features,...latest.current.overlays.filter(f=>f.properties.layerId!=="city-service-bus")].map(f=>f.geometry)});if(initialBounds)m.fitBounds([[initialBounds[0],initialBounds[1]],[initialBounds[2],initialBounds[3]]],{padding:{top:toolbarPadding(),bottom:105,left:40,right:65},maxZoom:13.3,duration:0});
        if(latest.current.followed?.geometry.type==="Point")m.jumpTo({center:latest.current.followed.geometry.coordinates,zoom:15.5});
        revealSelection();
        const bounds=()=>{const b=m.getBounds();latest.current.onBounds([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()]);};bounds();m.on("moveend",bounds);
        m.on("click",async(e:any)=>{
          const hits=m.queryRenderedFeatures([[e.point.x-5,e.point.y-5],[e.point.x+5,e.point.y+5]],{layers:["city-tracked-points","city-tracked-heading","city-route-bus-points","city-route-bus-heading","city-bus-heading","record-daily-clusters","city-service-points","city-bus-points","city-route-bus-points","city-bus-clusters","bus-stop-points","bus-route-line","city-landmark-fill","city-landmark-line","record-daily-count","record-daily-badge","record-daily","record-clusters","record-points","record-fill","record-line"]});
          const cluster=!hits.some((f:any)=>["record-daily","record-points","city-service-points","city-bus-points","city-tracked-points","city-tracked-heading","city-bus-heading","city-route-bus-points","city-route-bus-heading","bus-stop-points"].includes(f.layer.id))&&hits.find((f:any)=>["record-clusters","city-bus-clusters","record-daily-clusters"].includes(f.layer.id));
          if(cluster){try{const zoom=await m.getSource(cluster.layer.id==="city-bus-clusters"?"city-buses":cluster.layer.id==="record-daily-clusters"?"records-daily":"records-points").getClusterExpansionZoom(cluster.properties.cluster_id);m.easeTo({center:cluster.geometry.coordinates,zoom:Math.min(zoom,18)});}catch{latest.current.onStatus("This cluster could not expand. Try zooming in.");}return;}
          const all=[...latest.current.overlays,...latest.current.features,...latest.current.networkStops,...latest.current.networkLines];const found=specificMapSelection(hits,all);if(found.length)latest.current.onSelect(found);
        });
        const hover=new gl.Popup({closeButton:false,closeOnClick:false,offset:19,className:"city-map-tooltip"});
        for(const id of ["record-daily","record-points","city-service-points","city-bus-points","city-tracked-points","city-route-bus-points","bus-stop-points"])m.on("mouseenter",id,(e:any)=>{const f=e.features?.[0];if(f?.geometry?.type==="Point")hover.setLngLat(f.geometry.coordinates).setText([f.properties.title,f.properties.attentionLabel].filter(Boolean).join(" · ")).addTo(m);});
        for(const id of ["record-daily","record-daily-clusters","city-tracked-points","record-clusters","record-points","record-fill","city-service-points","city-bus-points","city-route-bus-points","city-bus-clusters","bus-stop-points","bus-route-line","city-landmark-fill"]){m.on("mouseenter",id,()=>{m.getCanvas().style.cursor="pointer";});m.on("mouseleave",id,()=>{m.getCanvas().style.cursor="";hover.remove();});}
        }catch(error){if(!cancelled)latest.current.onStatus(error instanceof Error?error.message:"Map layers could not load. The results list is still available.");}
      });
      m.on("error",()=>{if(!cancelled)latest.current.onStatus("Some map tiles are unavailable. You can still browse the records list.");});
      m.getCanvas().setAttribute("aria-label","Interactive Brighton and Hove map. Use arrow keys to pan, plus and minus to zoom. Use Browse updates to explore matching records in the details column with the keyboard.");
    }).catch(e=>{if(!cancelled)latest.current.onStatus(e.message||"The map is unavailable. Use the records list.");});
    return()=>{cancelled=true;ready.current=false;revealPending.current=false;cancelAnimationFrame(vehicleFrame.current);stopObservingSize?.();removeAttributionBehaviour?.();map.current?.remove();map.current=null;};
  },[]);
  useEffect(()=>{draw();},[features,overlays,selected,followed,networkLines,networkStops,motion,nearbyOrigin]);
  useEffect(()=>{revealSelection();},[selectionInset,selected?.properties.id]);
  useEffect(()=>{
    const restore=()=>{const m=map.current;if(m&&ready.current){m.setPaintProperty("selected-pulse","circle-opacity",0);}};
    if(!motion||selected?.geometry.type!=="Point"){restore();return;}
    const timer=setInterval(()=>{const m=map.current;if(!m||!ready.current)return;if(document.visibilityState!=="visible"){restore();return;}const time=performance.now();const phase=(time%2800)/2800;m.setPaintProperty("selected-pulse","circle-radius",18+phase*19);m.setPaintProperty("selected-pulse","circle-opacity",latest.current.selected?.geometry.type==="Point" ? 0.20*(1-phase) : 0);},80);
    return()=>{clearInterval(timer);restore();};
  },[motion,selected?.properties.id]);
  useEffect(()=>{
    const m=map.current;if(!m||!ready.current)return;
    if(command.action==="in")m.zoomIn();else if(command.action==="out")m.zoomOut();
    else if(command.action==="home")m.flyTo({center:CITY_CENTRE,zoom:11.7,bearing:0,pitch:0});
    else if(command.action==="nearby"&&command.feature){const b=geometryBounds(command.feature.geometry);if(b)m.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:{top:toolbarPadding(),bottom:80,left:24,right:55},maxZoom:14,duration:motion?350:0});}
    else if(command.action==="results"){const b=geometryBounds({type:"GeometryCollection",geometries:[...latest.current.features,...latest.current.overlays].map(f=>f.geometry)});if(b)m.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:{top:toolbarPadding(),bottom:85,left:40,right:70},maxZoom:14});}
    else if(command.action==="route"&&command.feature){const b=geometryBounds(command.feature.geometry);if(b)m.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:{top:toolbarPadding(25),bottom:window.innerWidth<=760?(latest.current.selectionInset||190)+16:100,left:45,right:window.innerWidth<=760?45:410},maxZoom:14.5});}
    else if(command.action==="feature"&&command.feature){const b=geometryBounds(command.feature.geometry);if(b){if(b[0]===b[2]&&b[1]===b[3])m.flyTo({center:[b[0],b[1]],zoom:15,padding:{top:toolbarPadding(),bottom:window.innerWidth<=760?(latest.current.selectionInset||190)+16:80,left:20,right:window.innerWidth>760?400:20}});else m.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:80,maxZoom:16});}}
  },[command]);
  useEffect(()=>{const m=map.current;if(!m||!ready.current||!followed||followed.geometry.type!=="Point")return;m.easeTo({center:followed.geometry.coordinates,zoom:Math.max(m.getZoom(),15.5),duration:motion?550:0});revealSelection();},[followed]);
  return <div className="cm-canvas" ref={container}/>;
}
