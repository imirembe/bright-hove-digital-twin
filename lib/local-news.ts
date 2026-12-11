import type {CityItem} from "./discovery.ts";

export const GDELT_SOURCE="https://www.gdeltproject.org/";
export const GOOGLE_NEWS_SEARCH="https://news.google.com/search?q=Brighton%20Hove&hl=en-GB&gl=GB&ceid=GB%3Aen";
export const GOOGLE_NEWS_RSS="https://news.google.com/rss/search?q=%22Brighton%22%20OR%20%22Hove%22%20when%3A1d&hl=en-GB&gl=GB&ceid=GB%3Aen";
export const GDELT_TERMS="https://www.gdeltproject.org/about.html#termsofuse";
export const NEWS_QUERY='("Brighton and Hove" OR "Brighton & Hove" OR domain:brightonandhovenews.org OR domain:theargus.co.uk OR domain:brightonsource.co.uk OR domain:brightonjournal.co.uk OR domain:sussexexpress.co.uk) sourcelang:english';
export const GDELT_NEWS_URL="https://api.gdeltproject.org/api/v2/doc/doc?"+new URLSearchParams({query:NEWS_QUERY,mode:"artlist",format:"json",maxrecords:"150",timespan:"7d",sort:"datedesc"});
export type NewsOutlet={id:string;title:string;url:string;scope:string;automatic:boolean;termsUrl?:string};
export type NewsSourceState={id:string;title:string;url:string;status:"connected"|"manual"|"delayed"|"restricted";checkedAt:string|null;lastAttemptAt?:string;itemCount:number;note:string};
export type NewsSnapshot={checkedAt:string;items:CityItem[];sources:NewsSourceState[];outlets:NewsOutlet[];errors:string[];mode:"refreshed"|"snapshot"|"partial";rss?:{mode:string;enabledFeeds:number;checkedFeeds:number;readItems:number;mappedItems:number};coverage:string[]};
export const NEWS_OUTLETS:NewsOutlet[]=[
 {id:"brighton-hove-news",title:"Brighton & Hove News",url:"https://www.brightonandhovenews.org/",scope:"Local reporting, council, community and culture",automatic:false,termsUrl:"https://www.brightonandhovenews.org/terms-conditions/"},
 {id:"the-argus",title:"The Argus",url:"https://www.theargus.co.uk/news/local/brighton_hove/",scope:"Brighton & Hove and wider Sussex reporting",automatic:false,termsUrl:"https://www.theargus.co.uk/terms/"},
 {id:"sussexworld",title:"SussexWorld",url:"https://www.sussexexpress.co.uk/",scope:"Local Sussex reporting; each story needs a verified city location",automatic:false},
 {id:"brighton-source",title:"Brighton Source",url:"https://brightonsource.co.uk/",scope:"Local arts, music and city culture",automatic:false},
 {id:"google-news",title:"Google News",url:GOOGLE_NEWS_SEARCH,scope:"Reader search link; automatic RSS collection disabled by robots instructions",automatic:false,termsUrl:"https://policies.google.com/terms"},
 {id:"bbc-sussex",title:"BBC Sussex",url:"https://www.bbc.co.uk/news/england/sussex",scope:"Regional reporting; local relevance must be verified",automatic:false},
 {id:"council-news",title:"Brighton & Hove City Council",url:"https://www.brighton-hove.gov.uk/news",scope:"Council announcements and services",automatic:false},
 {id:"brighton-journal",title:"Brighton Journal",url:"https://brightonjournal.co.uk/",scope:"Local culture, lifestyle and community",automatic:false},
 {id:"brighton-university",title:"University of Brighton",url:"https://www.brighton.ac.uk/news/index.aspx",scope:"University, research and city partnerships",automatic:false},
 {id:"sussex-university",title:"University of Sussex",url:"https://www.sussex.ac.uk/news/",scope:"University, research and city partnerships",automatic:false}
];
const MAX_ITEMS=150,DAY=86400000;
const day=(v:string|Date)=>{const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(v));return `${p.find(x=>x.type==="year")?.value}-${p.find(x=>x.type==="month")?.value}-${p.find(x=>x.type==="day")?.value}`;};
function clean(v:unknown):string{if(typeof v!=="string")return "";return v.replace(/<[^>]*>/g," ").replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[0-9a-f]+);/gi,match=>{const named:Record<string,string>={"&amp;":"&","&quot;":'"',"&apos;":"'","&lt;":"<","&gt;":">","&nbsp;":" "};if(named[match])return named[match];const n=parseInt(match.slice(match.startsWith("&#x")?3:2,-1),match.startsWith("&#x")?16:10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):"";}).replace(/\s+/g," ").trim().slice(0,280);}
export function canonicalNewsUrl(value:unknown):string|null{if(typeof value!=="string")return null;try{const u=new URL(value);if(!["http:","https:"].includes(u.protocol)||u.username||u.password||!u.hostname.includes(".")||/^(?:localhost|127\.|10\.|192\.168\.)/.test(u.hostname))return null;u.hash="";for(const key of [...u.searchParams.keys()])if(/^(?:utm_.+|ref|at_campaign|at_medium|fbclid|gclid|rss)$/i.test(key))u.searchParams.delete(key);return u.href.replace(/\?$/,"");}catch{return null;}}
export function gdeltSeenDate(value:unknown):string|null{if(typeof value!=="string")return null;const m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);if(!m)return null;const date=`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;const parsed=new Date(date);return Number.isFinite(parsed.getTime())&&parsed.toISOString().replace(".000","")===date?date:null;}
export function isLocalNews(title:string,url:string,sourceCountry=""):boolean{
  const text=(title+" "+new URL(url).pathname).toLowerCase();
  const civic=/stadium|consultation|planning|community|council|travel|strike|bus\b|rail\b|station|transport|charit|polic|court|school|college|universit|hospital|beach|seafront|environment|housing|jobs|workers|redundan/.test(text);
  if(/\b(?:football|soccer|uefa|conference league|premier league|arsenal|chelsea|liverpool|manchester united|newcastle|tottenham|west ham|transfer|kick-off|goalkeeper|midfielder|striker|scoreline|match preview|match report|albion)\b/.test(text)&&!civic)return false;
  if(/new brighton|brighton.*(?:colorado|michigan|massachusetts|adelaide|melbourne|australia)|brighton beach.*(?:brooklyn|new york)/.test(text))return false;
  const host=new URL(url).hostname.replace(/^www\./,"");
  if(["brightonandhovenews.org","brightonjournal.co.uk","brightonsource.co.uk","brighton-hove.gov.uk","brighton.ac.uk","sussex.ac.uk"].includes(host))return true;
  const explicit=/brighton[ -](?:and|&)\s?hove|brighton-hove|\bhove\b|portslade|rottingdean|saltdean|whitehawk|moulsecoomb|hollingbury|blatchington|withdean/.test(text);
  return explicit||(/\bbrighton\b/.test(text)&&(host.endsWith(".co.uk")||/united kingdom|uk|england/i.test(sourceCountry)));
}
export function normalizeGdeltNews(raw:unknown,checkedAt=new Date().toISOString()):CityItem[]{
  const response=raw as {articles?:unknown[]};if(!response||!Array.isArray(response.articles))throw new Error("News index response is invalid");
  const now=Date.parse(checkedAt),items:CityItem[]=[];
  for(const record of response.articles.slice(0,MAX_ITEMS)){
    const a=record as Record<string,unknown>,url=canonicalNewsUrl(a.url),title=clean(a.title),seen=gdeltSeenDate(a.seendate);if(!url||!title||!seen||Date.parse(seen)>now+5*60000||Date.parse(seen)<now-8*DAY||!isLocalNews(title,url,clean(a.sourcecountry)))continue;
    const domain=new URL(url).hostname.replace(/^www\./,""),outlet=NEWS_OUTLETS.find(o=>new URL(o.url).hostname.replace(/^www\./,"")===domain);
    items.push({id:`news-index:${url}`,kind:"news",title,summary:"Local reporting found in the GDELT news index. Open the original publisher for the report.",sourceName:outlet?.title||domain,sourceId:"gdelt-local-news",sourceUrl:url,newsSourceCountry:clean(a.sourcecountry),checkedAt,publishedAt:null,updatedAt:seen,discoveredAt:seen,newsDateKind:"indexed",newsCollectionMode:"metadata-index",locationName:"Brighton & Hove · citywide",geometry:null,locationNote:"The index establishes city relevance, not a precise incident location. No arbitrary city-centre pin is used.",tags:["local news","GDELT index"],licence:"GDELT metadata: unrestricted academic, commercial and governmental use with attribution. Original publisher content retains its rights.",attribution:"Metadata index: The GDELT Project (https://www.gdeltproject.org/). Original publisher linked; no article body or image reproduced."});
  }
  return mappedNews(items);
}

export type NewsPlace={id:string;title:string;aliases:string[];coordinates:[number,number];sourceUrl:string;attribution:string};
/** A small, reviewed gazetteer. Generic city/ward names and publishers' offices are deliberately absent. */
export const NEWS_PLACES:NewsPlace[]=[
 {id:"royal-pavilion",title:"Royal Pavilion",aliases:["royal pavilion"],coordinates:[-.13764,50.822356],sourceUrl:"https://www.planning.data.gov.uk/entity/31836327",attribution:"Historic England; contains OS data © Crown copyright and database right 2026"},
 {id:"prince-albert",title:"The Prince Albert · Trafalgar Street",aliases:["the prince albert","prince albert pub"],coordinates:[-.140678,50.828439],sourceUrl:"https://www.planning.data.gov.uk/entity/31836682",attribution:"Historic England; contains OS data © Crown copyright and database right 2026"},
 {id:"brighthelm",title:"Brighthelm Centre · North Road",aliases:["brighthelm centre","brighthelm church"],coordinates:[-.141977,50.82578],sourceUrl:"https://www.planning.data.gov.uk/entity/31836260",attribution:"Historic England; contains OS data © Crown copyright and database right 2026"},
 {id:"alphabet",title:"Alphabet · 11 Dyke Road",aliases:["alphabet music venue","alphabet objects"],coordinates:[-.145107,50.824184],sourceUrl:"https://www.planning.data.gov.uk/entity/31836097",attribution:"Historic England; contains OS data © Crown copyright and database right 2026"},
 {id:"blatchington-mill",title:"Blatchington Mill School, Hove",aliases:["blatchington mill school","blatchington mill"],coordinates:[-.1825657338059771,50.84514385],sourceUrl:"https://www.openstreetmap.org/way/92729581",attribution:"© OpenStreetMap contributors, ODbL"},
 {id:"green-door-store",title:"Green Door Store · Brighton station arches",aliases:["green door store"],coordinates:[-.139421,50.829271],sourceUrl:"https://ratings.food.gov.uk/business/479285",attribution:"Food Standards Agency open data, OGL v3"},
 {id:"livingwell",title:"LivingWell · DoubleTree Brighton Metropole",aliases:["livingwell"],coordinates:[-.14886,50.822191],sourceUrl:"https://ratings.food.gov.uk/business/208181",attribution:"Food Standards Agency open data, OGL v3"},
 {id:"withdean-sports",title:"Withdean Sports Complex",aliases:["withdean sports complex","withdean community pool","withdean swimming pool"],coordinates:[-.16056530469353994,50.85278905],sourceUrl:"https://www.openstreetmap.org/way/19785241",attribution:"© OpenStreetMap contributors, ODbL"},
 {id:"hove-park",title:"Hove Park",aliases:["hove park"],coordinates:[-.1726457338524437,50.84419945],sourceUrl:"https://www.openstreetmap.org/way/4400078",attribution:"© OpenStreetMap contributors, ODbL"},
 {id:"saltdean-lido",title:"Saltdean Lido",aliases:["saltdean lido"],coordinates:[-.042087,50.801627],sourceUrl:"https://www.planning.data.gov.uk/entity/31836552",attribution:"Historic England; contains OS data © Crown copyright and database right 2026"},
 {id:"north-star-pub",title:"The North Star · Pavilion Buildings",aliases:["north star pub"],coordinates:[-.138219,50.821994],sourceUrl:"https://ratings.food.gov.uk/business/1888844",attribution:"Food Standards Agency open data, OGL v3; venue identity confirmed by Team Domenica"},
 {id:"churchill-square",title:"Churchill Square shopping centre",aliases:["churchill square"],coordinates:[-.145429998636246,50.8235816955566],sourceUrl:"https://www.visitbrighton.com/shopping/churchill-square-p340511",attribution:"VisitBrighton official venue/site marker; representative centre point, not an individual shop or installation"},
 {id:"meat-room",title:"The Meat Room · 104 Western Road",aliases:["the meat room"],coordinates:[-.15385,50.824905],sourceUrl:"https://ratings.food.gov.uk/business/2022347",attribution:"Food Standards Agency open data, OGL v3; venue identity confirmed by the operator"},
 {id:"theatre-royal",title:"Theatre Royal Brighton · New Road",aliases:["theatre royal brighton"],coordinates:[-.139851,50.823348],sourceUrl:"https://www.planning.data.gov.uk/entity/31835751",attribution:"Historic England; contains OS data © Crown copyright and database right 2026; venue identity confirmed by ATG"}
];
const placeText=(value:string)=>value.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim();
/** Match the report's named subject; this never geocodes the publisher or the query's city name. */
export function mapNewsToVerifiedPlace(item:CityItem):CityItem{
 if(hasVerifiedNewsPoint(item))return item;
 const publisher=canonicalNewsUrl(item.publisherUrl)||canonicalNewsUrl(item.sourceUrl);if(!publisher||!isLocalNews(item.title,canonicalNewsUrl(item.sourceUrl)||publisher,String(item.newsSourceCountry||"")))return {...item,geometry:null,newsLocationVerified:false};
 let articlePath="";try{articlePath=decodeURIComponent(new URL(item.sourceUrl).pathname);}catch{}
 const text=" "+placeText(String(item.newsOriginalTitle||item.title)+" "+articlePath)+" ";
 const matches=NEWS_PLACES.filter(p=>p.aliases.some(alias=>{const needle=" "+placeText(alias)+" ",at=text.indexOf(needle);return at>=0&&!/^(?:road|street|avenue|school|ward|station)\b/.test(text.slice(at+needle.length));}));
 if(matches.length!==1)return {...item,geometry:null,newsLocationVerified:false};
 const place=matches[0];return {...item,geometry:{type:"Point",coordinates:place.coordinates},locationName:place.title,locationSourceUrl:place.sourceUrl,locationNote:`Verified named subject: ${place.title}. Representative venue/site point, not the exact incident or works boundary. ${place.attribution}.`,newsLocationVerified:true,newsPlaceId:place.id,newsLocationEvidence:"The report headline or original article URL explicitly names this verified place."};
}
export function hasVerifiedNewsPoint(item:CityItem):boolean{
 const c=item.geometry?.coordinates;return item.newsLocationVerified===true&&item.geometry?.type==="Point"&&Array.isArray(c)&&c.length===2&&typeof c[0]==="number"&&typeof c[1]==="number"&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&c[0]>=-.3&&c[0]<=.06&&c[1]>=50.79&&c[1]<=50.93&&!!canonicalNewsUrl(item.locationSourceUrl);
}
export function mappedNews(items:CityItem[]):CityItem[]{return deduplicateNews(items.map(mapNewsToVerifiedPlace)).filter(hasVerifiedNewsPoint);}
export function selectMappedNewsWindow(items:CityItem[],choice:string="today",now=new Date(),selectedDate?:string){
 const selection=selectNewsWindow(mappedNews(items),choice,now,selectedDate);return {...selection,label:selection.fallback?"Recent mapped reports · source dates shown":choice==="today"?"Today’s mapped reports":selection.label};
}
export function newsDate(item:CityItem):string|null{const value=item.publishedAt||item.discoveredAt||item.updatedAt;return typeof value==="string"&&Number.isFinite(Date.parse(value))?value:null;}
export function deduplicateNews(items:CityItem[]):CityItem[]{
  const aliases=new Map<string,string>(),records=new Map<string,CityItem>();
  for(const item of items){const url=canonicalNewsUrl(item.sourceUrl);if(!url)continue;const links=[url,...(Array.isArray(item.alternateSourceUrls)?item.alternateSourceUrls.map(canonicalNewsUrl).filter(Boolean) as string[]:[])];const publisher=canonicalNewsUrl(item.publisherUrl)||url,host=new URL(publisher).hostname.replace(/^www\./,"").replace(/bbc\.com$/,"bbc.co.uk"),headline=placeText(String(item.newsOriginalTitle||item.title)),date=newsDate(item),contentKey=`headline:${host}:${headline}:${date?day(date):"unknown"}`;const key=[...links,contentKey].map(x=>aliases.get(x)).find(Boolean)||url,old=records.get(key);const prefer=!old||(!!item.publishedAt&&!old.publishedAt)||item.newsCollectionMode==="manual-review"&&old.newsCollectionMode!=="manual-review";if(prefer)records.set(key,item);for(const link of [...links,contentKey])aliases.set(link,key);}
  return [...records.values()].sort((a,b)=>Date.parse(newsDate(b)||"")-Date.parse(newsDate(a)||""));
}
export function newsTimingLabel(item:CityItem,now=new Date()):string{const value=newsDate(item);if(!value)return "Source date unavailable";const label=item.newsDateKind==="feed-date"?"Feed date":item.publishedAt?"Published":"Discovered",at=!/^\d{4}-\d{2}-\d{2}$/.test(value)&&day(value)===day(now)?new Date(value).toLocaleTimeString("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit"}):new Date(value).toLocaleDateString("en-GB",{timeZone:"Europe/London",day:"numeric",month:"short"});return `${label} ${at}`;}
export function selectNewsWindow(items:CityItem[],choice:string="today",now=new Date(),selectedDate?:string):{items:CityItem[];label:string;fallback:boolean}{
  const sorted=deduplicateNews(items).filter(i=>{const at=newsDate(i);return at&&Date.parse(at)<=now.getTime()+5*60000;});
  if(choice==="all")return{items:sorted.slice(0,80),label:"Latest checked reports",fallback:false};
  const target=choice==="date"&&selectedDate?selectedDate:day(now),recent=sorted.filter(i=>Date.parse(newsDate(i)!)>=now.getTime()-7*DAY);
  const exact=choice==="week"||choice==="weekend"?recent:sorted.filter(i=>day(newsDate(i)!)===target);
  if(exact.length)return{items:exact.slice(0,80),label:choice==="week"||choice==="weekend"?"Latest 7 days":target===day(now)?"Today’s reporting":`Reporting from ${target}`,fallback:false};
  return{items:(recent.length?recent:sorted).slice(0,24),label:recent.length?"Latest local reports · none verified for this day":"Latest checked reports · source dates shown",fallback:true};
}
export function combineNews(live:CityItem[],seed:NewsSnapshot,checkedAt=new Date().toISOString(),error?:string):NewsSnapshot{
  const items=mappedNews([...seed.items,...live]),sources=seed.sources.filter(s=>s.id!=="gdelt-local-news");
  sources.unshift({id:"gdelt-local-news",title:"GDELT Project news metadata index",url:GDELT_SOURCE,status:error?"delayed":"connected",checkedAt:error?seed.sources.find(s=>s.id==="gdelt-local-news")?.checkedAt||null:checkedAt,lastAttemptAt:checkedAt,itemCount:live.length,note:error?"Index refresh unavailable; original dated, reviewed reports retained.":"Headline and link discovery only. Discovered time is the index timestamp, not publication time."});
  return{checkedAt,items,sources,outlets:NEWS_OUTLETS,errors:error?[error]:[],mode:error?"partial":"refreshed",coverage:seed.coverage};
}
