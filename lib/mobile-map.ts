import type {CityItem} from "./discovery.ts";
import {timingLabel} from "./discovery.ts";
import {newsTimingLabel} from "./local-news.ts";
import {sourceDateLabel} from "./map.ts";
import {timeOfDay} from "./city-services.ts";

export type SelectionSheetState="peek"|"expanded";
export function selectionSwipeOffset(dx:number,dy:number):-1|0|1{
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.4)return 0;
 return dx<0?1:-1;
}
export function sheetAfterGesture(state:SelectionSheetState,dx:number,dy:number):SelectionSheetState{
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dy)<40||Math.abs(dy)<Math.abs(dx)*1.3)return state;
 return dy<0?"expanded":"peek";
}
/** Pan only when the selection is obscured; preserve the user's zoom and visible selections. */
export function selectionPanOffset(point:{x:number;y:number},width:number,height:number,toolbarBottom:number,selectionInset:number):[number,number]|null{
 if(![point.x,point.y,width,height,toolbarBottom,selectionInset].every(Number.isFinite)||selectionInset<=0||width<100||height<150)return null;
 const top=Math.max(16,toolbarBottom+12),bottom=height-selectionInset-16;
 if(bottom-top<36)return null;
 const x=Math.max(24,Math.min(width-24,point.x)),y=Math.max(top,Math.min(bottom,point.y)),dx=point.x-x,dy=point.y-y;
 return Math.abs(dx)>2||Math.abs(dy)>2?[dx,dy]:null;
}
export function selectionTimeLabel(item:CityItem,now:Date,serviceDate:string):string{
 if(item.serviceType==="cycle")return "Mapped cycling infrastructure";
 if(item.serviceType==="swim")return "Beach conditions";
 if(item.serviceType==="cowork")return "Day passes & workspace";
 if(item.serviceType==="landmark")return "Permanent landmark";
 if(item.serviceType==="rail")return "Arrivals & departures";
 if(item.serviceType==="tide")return "Observed sea level";
 if(item.serviceType==="bus")return `Position observed ${timeOfDay(String(item.observedAt))}`;
 if(item.serviceType==="bus-route"||item.serviceType==="bus-stop")return `Timetable · ${sourceDateLabel(serviceDate)}`;
 if(item.approvedProject===true)return "Approved site · pre-construction record";
 if(item.kind==="project")return `Source ${sourceDateLabel(String(item.publishedAt||item.checkedAt))}`;
 if(item.kind==="news")return newsTimingLabel(item,now);
 return timingLabel(item,now);
}
