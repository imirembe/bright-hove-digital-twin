"use client";
import {isSnapshotPreview} from "../lib/snapshot-preview";
import {useCallback,useEffect,useRef,useState} from "react";
import {canRecordInterest,interestKey,validInterestKey,parseInterestSnapshot,INTEREST_WINDOW_MS,type InterestSnapshot} from "../lib/map-interest";
import type {CityItem} from "../lib/discovery";
const SAVED="brighton-map-saved-v1",VISITOR="brighton-map-interest-visitor-v1";
function visitorId():string|null{try{const stored=JSON.parse(localStorage.getItem(VISITOR)||"null");if(stored?.expiresAt>Date.now()&&typeof stored.id==="string"){localStorage.setItem(VISITOR,JSON.stringify({id:stored.id,expiresAt:Date.now()+INTEREST_WINDOW_MS}));return stored.id;}const id=crypto.randomUUID();localStorage.setItem(VISITOR,JSON.stringify({id,expiresAt:Date.now()+INTEREST_WINDOW_MS}));return id;}catch{return null;}}
export function useMapInterest(){
 const [interest,setInterest]=useState<InterestSnapshot|null>(null),[saved,setSaved]=useState<Set<string>>(new Set()),savedRef=useRef(new Set<string>()),sent=useRef(new Map<string,number>()),queues=useRef(new Map<string,Promise<void>>());
 const refresh=useCallback(async()=>{if(isSnapshotPreview())return;try{const response=await fetch("/api/map-interest",{cache:"no-store",signal:AbortSignal.timeout(6000)});if(!response.ok)return;const data=parseInterestSnapshot(await response.json());if(data)setInterest(data);}catch{}},[]);
 useEffect(()=>{try{const values=JSON.parse(localStorage.getItem(SAVED)||"[]");if(Array.isArray(values)){savedRef.current=new Set(values.filter(validInterestKey).slice(-200));setSaved(new Set(savedRef.current));}}catch{}if(isSnapshotPreview())return;void refresh();const timer=setInterval(()=>{if(document.visibilityState==="visible")void refresh();},60000);return()=>clearInterval(timer);},[refresh]);
 const record=useCallback(async(item:CityItem,action:"view"|"save",value?:boolean)=>{
  if(isSnapshotPreview()||!canRecordInterest(item)||navigator.doNotTrack==="1"||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl)return;
  const visitor=visitorId();if(!visitor)return;const key=interestKey(item);
  const task=(queues.current.get(key)||Promise.resolve()).then(async()=>{try{const response=await fetch("/api/map-interest",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key,visitor,action,...(action==="save"?{saved:value}:{})}),signal:AbortSignal.timeout(6000)});if(response.ok)void refresh();}catch{}});
  queues.current.set(key,task);await task;if(queues.current.get(key)===task)queues.current.delete(key);
 },[refresh]);
 const trackView=useCallback((item:CityItem)=>{if(!canRecordInterest(item))return;const key=interestKey(item),last=sent.current.get(key)||0;if(Date.now()-last<60000)return;sent.current.set(key,Date.now());void record(item,"view");},[record]);
 const toggleSaved=useCallback((item:CityItem)=>{if(!canRecordInterest(item))return;const key=interestKey(item),next=new Set(savedRef.current),value=!next.has(key);if(value)next.add(key);else next.delete(key);savedRef.current=next;setSaved(next);try{localStorage.setItem(SAVED,JSON.stringify([...next].slice(-200)));}catch{}void record(item,"save",value);},[record]);
 return {interest,saved,trackView,toggleSaved};
}
