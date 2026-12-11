import spendingData from "../data/resident-spending.json";
import projectData from "../data/resident-projects.json";
import type { EvidenceDate, ResidentProject, SpendingView } from "./resident";
const budgetSource="https://democracy.brighton-hove.gov.uk/documents/s212933/Appendix%201%20-%20Budget%20Allocations%20202627.html?CT=2";
export const outturnReport="https://democracy.brighton-hove.gov.uk/documents/s216088/Targeted%20Budget%20Management%20TBM%20Provisional%20Outturn%20202526.html?CT=2";
export const spendingViews:SpendingView[]=[...spendingData.views as SpendingView[],{
  id:"budget-2026-27",year:"2026/27",kind:"budget",total:333206000,totalLabel:"Original net revenue expenditure budget",
  scope:"The original General Fund net revenue expenditure budget. This is a narrower accounting view than the actual net service-spending return.",sourceUrl:budgetSource,sourceDate:"2026-02-26",periodStart:"2026-04-01",periodEnd:"2027-03-31",
  categories:[
    {id:"homes-adults-budget",title:"Homes & adult social care",publishedLabel:"Homes & Adult Social Care",amount:162314000,description:"The published directorate budget combines housing and adult social care; it is not the cost of either service on its own."},
    {id:"families-budget",title:"Children, families & wellbeing",publishedLabel:"Families, Children & Wellbeing",amount:91060000,description:"The original directorate allocation for family, children and wellbeing services. Separate ring-fenced education funding is not the same measure."},
    {id:"city-budget",title:"City services",publishedLabel:"City Operations",amount:47289000,description:"The council's City Operations directorate allocation. This table does not give separate costs for individual parks, bins or road schemes."},
    {id:"central-budget",title:"Council teams & support",publishedLabel:"Central Hub",amount:31518000,description:"The council's Central Hub directorate allocation. It is not a complete measure of all administration costs."},
    {id:"corporate-budget",title:"Other council-wide adjustments",publishedLabel:"Net corporate budget lines, calculated from the published table",amount:1025000,description:"The net of the published corporate lines between Total Directorate Spending and Net Revenue Expenditure: £333.206m minus £332.181m. Includes financing, grants and other adjustments; this is not an estimated service cost."}
  ],limitations:["Planned expenditure, not money already spent. This is the ORIGINAL budget, not a current forecast.","Its scope differs from the 2024/25 and 2025/26 net service-spending returns. The totals must not be used to claim a year-on-year spending cut.","The £341.476m budget requirement includes reserve movements and is another measure; it is not added to this budget."]
}];
function evidence(value:string|null|undefined,label:string|null|undefined,sourceUrl:string|null|undefined,note?:string):EvidenceDate|null{return value||label?{value:value||null,label:label||undefined,sourceUrl:sourceUrl||"",note}:null;}
export const projects:ResidentProject[]=projectData.projects.map((raw:any)=>({
  id:raw.id,name:raw.name,category:"culture",location:raw.location,description:raw.description,purpose:raw.purpose,purposeSourceUrl:raw.purposeSourceUrl,
  status:raw.status,statusLabel:raw.statusLabel,statusAsOf:raw.statusAsOf,statusEvidence:raw.statusEvidence,statusSourceUrl:raw.statusSourceUrl,
  projectBudget:typeof raw.budgetTotal==="number"?{amount:raw.budgetTotal,label:raw.budgetKind,asOf:raw.approvalDate,sourceUrl:raw.budgetSourceUrl}:null,
  councilContribution:typeof raw.councilContribution==="number"?{amount:raw.councilContribution,label:"Council contribution",asOf:raw.approvalDate,sourceUrl:raw.councilContributionSourceUrl}:null,
  spentSoFar:typeof raw.actualSpent==="number"?{amount:raw.actualSpent,label:"Actual spending",asOf:raw.actualSpentAsOf,sourceUrl:raw.actualSpentSourceUrl}:null,
  additionalAllocation:typeof raw.additionalBudgetApproved==="number"?{amount:raw.additionalBudgetApproved,label:"Additional budget approved",asOf:raw.additionalBudgetApprovalDate,sourceUrl:raw.approvalSourceUrl}:null,
  financialNote:raw.financialNote,approval:raw.approvedBy&&raw.approvalDate?{body:raw.approvedBy,date:raw.approvalDate,sourceUrl:raw.approvalSourceUrl}:null,
  plannedStart:evidence(raw.plannedStart,null,raw.plannedStartSourceUrl),actualStart:evidence(raw.actualStart,null,raw.actualStartSourceUrl),
  originalCompletion:evidence(raw.originalCompletion,raw.originalCompletionLabel,raw.originalCompletionSourceUrl),latestCompletion:evidence(raw.latestCompletion,raw.latestCompletionLabel,raw.latestCompletionSourceUrl),actualCompletion:evidence(raw.actualCompletion,null,raw.actualCompletionSourceUrl),
  publicOpening:evidence(raw.publicOpening||raw.openBy,raw.openBy?`By ${new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(raw.openBy+"T12:00:00Z"))}`:null,raw.statusSourceUrl),
  milestones:raw.milestones.map((m:any)=>({label:m.label,date:m.date,dateLabel:m.dateLabel,kind:m.dateType,detail:m.note,sourceUrl:m.sourceUrl})),changes:raw.completionDateChanges||[],
  plannedBenefits:[raw.description],deliveredBenefits:raw.status==="open"?["The skate plaza, pump track and roller area were reported open to the public by 13 September 2024."]:[],outcomesSourceUrl:raw.status==="open"?raw.statusSourceUrl:null,
  sources:raw.sources,checkedAt:projectData.checkedAt,limitations:raw.limitations
}));
export const serviceGuides:Record<string,{summary:string;context?:string;contextUrl?:string;contextDate?:string}>={
  education:{summary:"Council-reported education services, including grant-funded provision. This is not all education spending across the city.",context:"The council's year-end report discusses pressures in school transport and specialist provision. It does not reconcile those pressures to the full change in this education total.",contextUrl:outturnReport,contextDate:"2026-06-29"},
  "adult-care":{summary:"Care and support for adults who need help with everyday life.",context:"The council reports more complex care needs, pressure on hospital discharge support, workforce challenges and changes in eligibility for NHS-funded care. These are reported service pressures, not a full reconciliation of the year-on-year change.",contextUrl:outturnReport,contextDate:"2026-06-29"},
  children:{summary:"Care, protection and support for children and young people, separate from education.",context:"The council reports higher-cost specialist placements and difficulty finding enough foster carers. It says the number of children in care was relatively stable; complexity and care-provider costs increased pressure.",contextUrl:outturnReport,contextDate:"2026-06-29"},
  housing:{summary:"General Fund housing support, including homelessness services. The council-housing account is reported separately.",context:"The council attributes temporary accommodation overspending to greater demand and higher rents. It reports renegotiating accommodation arrangements and working to prevent homelessness. This explains service pressures, not the entire category change.",contextUrl:outturnReport,contextDate:"2026-06-29"},
  transport:{summary:"Highways and transport services after service income. A negative figure means income exceeded costs in this accounting group."},
  culture:{summary:"Cultural and related services. Individual parks, venues and projects need their own cost records."},
  environment:{summary:"Environmental and regulatory services. A separate verified breakdown is needed to identify the cost of bins or any one service."},
  "public-health":{summary:"The council's public-health services, including activity financed by public-health grants."},
  planning:{summary:"Planning and development services after relevant income from those services."},
  central:{summary:"The published central-services category. Support costs can also be allocated to frontline services, so this is not all administration.",context:"Government reporting of management and support costs changed in 2025/26. The increase in this category is not evidence, on its own, that administration became more expensive.",contextUrl:spendingData.views[0].sourceUrl,contextDate:"2026-09-28"},
  other:{summary:"Other service costs recorded in the published return. This is a reported category, not a balancing estimate."},
  police:{summary:"Policing is provided through a separate public body and is outside this council-only spending view."},fire:{summary:"Fire and rescue spending is reported by the separate fire authority, outside this council-only view."}
};
export const checkedAt=spendingData.checkedAt;
export const comparison=spendingData.comparison;
