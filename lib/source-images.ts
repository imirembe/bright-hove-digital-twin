import reviewed from "../data/map/source-images.json" with {type:"json"};
import locations from "../data/map/news-location-images.json" with {type:"json"};
import {pointDistance} from "./nearby.ts";
import type {CityItem} from "./discovery.ts";
export type SourceImage={url:string;originalUrl:string;alt:string;credit:string;creditUrl:string;licence:string;licenceUrl:string;rightsUrl:string;type:"illustration"|"photo"|"poster";scope?:"event"|"venue"|"location";capturedAt?:string};
const secure=(v:unknown):v is string=>{try{return typeof v==="string"&&new URL(v).protocol==="https:";}catch{return false;}};
const canonical=(v:string)=>{try{const u=new URL(v);return u.hostname.replace(/^www\./,"")+u.pathname.replace(/\/$/,"");}catch{return v;}};
/** Only the publisher's explicitly licensed cover CDN is enabled for this feed. */
export function comeAloneImage(url:unknown,title:string):SourceImage|null{
 if(!secure(url))return null;const u=new URL(url);if(!["covers.comealone.app","mm-covers.pages.dev"].includes(u.hostname)||!/^\/m\/[a-z0-9-]+\.webp$/i.test(u.pathname)||u.search||u.hash)return null;
 return {url:u.href,originalUrl:u.href,alt:`Cover illustration for ${title}`,credit:"Come Alone / Meet & Mint",creditUrl:"https://comealone.app/",licence:"CC BY 4.0",licenceUrl:"https://creativecommons.org/licenses/by/4.0/",rightsUrl:"https://comealone.app/open-events-data/",type:"illustration"};
}
export function sourceImageFor(item:CityItem):SourceImage|null{
 const stored=reviewed.images.find(i=>(i.itemId===item.id||canonical(i.sourceUrl)===canonical(item.sourceUrl))&&Date.parse(i.startsAt)===Date.parse(item.startsAt||""));
 if(stored){const image=comeAloneImage(stored.imageUrl,item.title);return image?{...image,url:stored.localUrl,alt:stored.imageAlt}:null;}
 const supplied=item.sourceImage as SourceImage|undefined;
 if(item.sourceId==="come-alone"&&supplied){const image=comeAloneImage(supplied.originalUrl,item.title);if(image)return image;}
 let host="";try{host=new URL(item.sourceUrl).hostname.replace(/^www\./,"");}catch{}
 const venue=reviewed.venues.find(v=>host===v.sourceHost&&v.locationNames.some(name=>name.toLowerCase()===item.locationName?.toLowerCase()));
 if(venue)return {url:venue.localUrl,originalUrl:venue.imageUrl,alt:venue.imageAlt,credit:venue.credit,creditUrl:venue.creditUrl,licence:venue.licence,licenceUrl:venue.licenceUrl,rightsUrl:venue.rightsUrl,type:"photo",scope:"venue",capturedAt:venue.capturedAt};
 const named=locations.locations.find(place=>place.locationNames.some(name=>name.toLowerCase()===item.locationName?.toLowerCase())&&item.geometry?.type==="Point"&&pointDistance(item.geometry.coordinates,place.coordinates)<=place.maxDistanceM);
 return named?{url:named.localUrl,originalUrl:named.imageUrl,alt:named.imageAlt,credit:named.credit,creditUrl:named.creditUrl,licence:named.licence,licenceUrl:named.licenceUrl,rightsUrl:named.rightsUrl,type:"photo",scope:"location",capturedAt:named.capturedAt}:null;
}
