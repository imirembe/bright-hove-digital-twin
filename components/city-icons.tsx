import {iconPaths,type MapIconKind} from "../lib/map-icons";
export default function InterestIcon({kind,size=20}:{kind:MapIconKind;size?:number}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{__html:iconPaths[kind]}}/>;}
