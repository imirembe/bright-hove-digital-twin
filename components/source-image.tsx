"use client";
import {useState} from "react";
import type {CityItem} from "../lib/discovery";
import {sourceImageFor,type SourceImage} from "../lib/source-images";
function CreditedImage({image,compact}:{image:SourceImage;compact:boolean}){
 const [attempt,setAttempt]=useState(0);if(attempt>1)return null;
 const label=image.scope==="venue"||image.scope==="location"?`${image.scope==="venue"?"Venue":"Location"} photo${image.capturedAt?` · ${image.capturedAt.slice(0,4)}`:""}`:image.type==="illustration"?"Illustration":image.type==="poster"?"Event poster":"Photo";
 return <figure className={`cm-source-image${compact?" cm-source-thumbnail":""}`}><a href={image.originalUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${image.type}: ${image.alt}`} draggable={false}><img src={attempt?image.originalUrl:image.url} alt={image.alt} loading={compact?"eager":"lazy"} decoding="async" draggable={false} referrerPolicy="no-referrer" onError={()=>setAttempt(old=>image.url===image.originalUrl?2:old+1)}/></a><figcaption><span>{label} · </span><a href={image.creditUrl} target="_blank" rel="noopener noreferrer">{image.credit}</a><span> · </span><a href={image.licenceUrl} target="_blank" rel="noopener noreferrer">{image.licence}</a></figcaption></figure>;
}
export default function SourceImageMedia({item,compact=false}:{item:CityItem;compact?:boolean}){const image=sourceImageFor(item);return image?<CreditedImage key={image.url} image={image} compact={compact}/>:null;}
