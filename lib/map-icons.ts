export const interestKinds=["news","event","activity","travel","alert","project","nature","place","heritage","food","health","funding"] as const;
export type IconKind=typeof interestKinds[number];
export const iconKinds=[...interestKinds,"train","bus","tide","landmark","roadworks","meetup","cowork","swim","closure","travel-notice","heading","cycle","project-approved"] as const;
export type MapIconKind=typeof iconKinds[number];
export const iconColours:Record<MapIconKind,string>={news:"#3670b4",event:"#7851ae",activity:"#3c8056",travel:"#9e6214",alert:"#d12c32",project:"#287f7c",nature:"#497749",place:"#526e87",heritage:"#8c6b47",food:"#a56838",health:"#9c5478",funding:"#327a75",train:"#355a83",bus:"#1e6b87",tide:"#147a91",landmark:"#26758c",roadworks:"#df7900",meetup:"#ad4398",cowork:"#7050c4",swim:"#db7b00",closure:"#d12c32","travel-notice":"#e78c0c",heading:"#0b3c5a",cycle:"#087d83","project-approved":"#3c56a0"};
// Shared 24px line drawings keep filter, map and card symbols identical.
export const iconPaths:Record<MapIconKind,string>={
 heading:'',
 "project-approved":'<path d="M4 21V7h10v14M14 11h6v10M2 21h20M7 10h4M7 13h4M7 16h4m9-14-3 3-2-2"/>',
 cycle:'<circle cx="5.5" cy="17.5" r="4"/><circle cx="18.5" cy="17.5" r="4"/><path d="m5.5 17.5 5-9 5 9h-10m5-9h4l4 9M8 5h4m3 0h3l2 4"/>',
 meetup:'<circle cx="8" cy="7" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2 21v-3a6 6 0 0 1 12 0v3M14 13a5 5 0 0 1 8 4v4"/>',
 cowork:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M1 21h22M8 17l-1 4M16 17l1 4M8 9h8M8 12h5"/>',
 swim:'<path d="M5 20V3l13 3-13 4M2 21c3-3 5 3 8 0s5 3 8 0h4"/>',
 closure:'<path d="M3 6h18v12H3zM3 6l6 6M10 6l6 6M17 6l4 4M3 12h18M6 18v4M18 18v4"/>',
 "travel-notice":'<path d="M12 4v10M12 19h.01"/>',
 roadworks:'<path d="M3 21h18M7 18l4-15h2l4 15M9 9h6M8 14h8M5 18h14v3H5z"/>',
 train:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M12 3v7M8 18l-3 4M16 18l3 4M7 21h10"/><circle cx="8.5" cy="14.5" r=".7"/><circle cx="15.5" cy="14.5" r=".7"/>',
 bus:'<rect x="4" y="4" width="16" height="15" rx="3"/><path d="M4 11h16M8 19v2M16 19v2M9 7h6"/><circle cx="8" cy="15" r=".8"/><circle cx="16" cy="15" r=".8"/>',
 tide:'<path d="M3 8c3-4 5 4 9 0s6 4 9 0M3 14c3-4 5 4 9 0s6 4 9 0M3 20c3-4 5 4 9 0s6 4 9 0"/>',
 landmark:'<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="1"/><path d="M12 3v14M5 10h14M7 5l10 10M17 5 7 15M8 22l4-12 4 12M5 22h14"/>',
 news:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h4v4H8zM15 8h2M15 11h2M8 16h9"/>',
 event:'<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM15 6v3M15 12v1M15 16v2"/>',
 activity:'<circle cx="14" cy="4" r="2"/><path d="m7 21 3-6 1-7 4 3h4M5 12l5-4M10 15l6 6"/>',
 travel:'<rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 11h14M8 19v2M16 19v2M9 6h6"/><circle cx="8.5" cy="15.5" r=".7"/><circle cx="15.5" cy="15.5" r=".7"/>',
 alert:'<path d="m12 3 10 17H2zM12 9v5M12 17h.01"/>',
 project:'<path d="M3 21h18M7 21V4h3M3 7l14-4 4 4H3M17 7v5h3v3h-4M10 7v14M7 12h3M7 17h3"/>',
 nature:'<path d="m12 3 7 8h-3l5 6H3l5-6H5zM12 17v4"/>',
 place:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>',
 heritage:'<path d="m3 9 9-6 9 6H3M3 21h18M6 11v7M12 11v7M18 11v7"/>',
 food:'<path d="M5 3v7M8 3v7M2 3v7h6M5 10v11M18 21V3c-4 2-5 8 0 9"/>',
 health:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
 funding:'<circle cx="12" cy="12" r="9"/><path d="M15 7c-4-3-7 2-4 5v5M8 12h7M8 17h8"/>'
};
export function markerShape(kind:MapIconKind):string{
 if(kind==="alert"||kind==="travel-notice")return '<path d="M20 2 39 36H1Z"';
 if(kind==="project-approved")return '<path d="M20 1 39 20 20 39 1 20Z"';
 if(kind==="closure")return '<path d="M12 2h16l10 10v16L28 38H12L2 28V12Z"';
 if(kind==="activity")return '<path d="M20 39 7 25A17 17 0 1 1 33 25Z"';
 if(kind==="event")return '<path d="M5 4h30v10a6 6 0 0 0 0 12v10H5V26a6 6 0 0 0 0-12Z"';
 if(kind==="meetup"||kind==="nature")return '<path d="M20 1 37 10v20L20 39 3 30V10Z"';
 if(kind==="swim")return '<path d="M5 2h30v29L20 39 5 31Z"';
 if(kind==="bus")return '<rect x="6" y="2" width="28" height="36" rx="7"';
 if(kind==="train"||kind==="news"||kind==="roadworks"||kind==="cowork"||kind==="project"||kind==="cycle")return '<rect x="3" y="3" width="34" height="34" rx="5"';
 return '<circle cx="20" cy="20" r="17"';
}
export const markerImageExpression=["concat","interest-",["coalesce",["get","iconKind"],"place"],["case",["==",["get","markerBadge"],"popular"],"-popular",""]];
export function iconSvg(kind:MapIconKind,size=64,highlight=false):string{if(kind==="heading")return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><path d="M20 1 27 11 20 8 13 11Z" fill="#073b60" stroke="white" stroke-width="1.4"/></svg>`;const symbol=kind==="alert"||kind==="travel-notice"?'<path d="M12 8v7M12 19h.01"/>':iconPaths[kind],badge=highlight?'<g data-map-badge="popular"><path d="m33 -4 9 9-9 9-9-9Z" fill="#f9bb36" stroke="white" stroke-width="1.4"/><path d="M33 -.5c.6 2.5-2.2 3-1.5 5.1.9-.2 1.4-1 1.6-1.7 1.8 1.2 3.1 3 2.6 5.1-.3 1.6-1.5 2.6-3.1 2.6-2.1 0-3.5-1.4-3.5-3.2 0-2.9 3.1-3.9 3.9-7.9Z" fill="#78370d"/></g>':"";return `<svg xmlns="http://www.w3.org/2000/svg" width="${highlight?size*1.5:size}" height="${highlight?size*1.5:size}" viewBox="${highlight?"-10 -10 60 60":"0 0 40 40"}">${markerShape(kind)} fill="${iconColours[kind]}" stroke="white" stroke-width="2"/><g transform="translate(9 ${kind==="alert"||kind==="travel-notice"?11:8}) scale(.92)" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${symbol}</g>${badge}</svg>`;}
