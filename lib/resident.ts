export type EvidenceDate={value:string|null;label?:string;note?:string;sourceUrl:string};
export type ProjectMoney={amount:number;label:string;asOf:string;sourceUrl:string;note?:string};
export type ResidentProject={
  id:string;name:string;category:string;location:string;description:string;purpose:string;purposeSourceUrl:string;
  status:"underway"|"open"|"planned"|"completed"|"unknown";statusLabel:string;statusAsOf:string;statusSourceUrl:string;
  projectBudget:ProjectMoney|null;councilContribution:ProjectMoney|null;spentSoFar:ProjectMoney|null;additionalAllocation:ProjectMoney|null;financialNote:string;statusEvidence:string;
  approval:{body:string;date:string;sourceUrl:string}|null;
  plannedStart:EvidenceDate|null;actualStart:EvidenceDate|null;originalCompletion:EvidenceDate|null;latestCompletion:EvidenceDate|null;actualCompletion:EvidenceDate|null;publicOpening:EvidenceDate|null;
  milestones:{label:string;date:string|null;dateLabel?:string;kind:"actual"|"planned"|"reported";detail:string;sourceUrl:string}[];
  changes:{date:string;text:string;sourceUrl:string}[];
  plannedBenefits:string[];deliveredBenefits:string[];outcomesSourceUrl:string|null;
  sources:{title:string;url:string;date:string}[];checkedAt:string;limitations:string[];
};
export type SpendingCategory={id:string;title:string;publishedLabel:string;amount:number;description:string;previousAmount?:number|null};
export type SpendingView={id:string;year:string;kind:"actual"|"budget";total:number;totalLabel:string;scope:string;sourceUrl:string;sourceDate:string;periodStart?:string;periodEnd?:string;categories:SpendingCategory[];limitations:string[];previousTotal?:number;comparisonNote?:string;netExplanation?:string;status?:string};
export function preciseDate(value:string|null|undefined,label?:string):string{
  if(label)return label;if(!value)return "Not published";
  if(/^\d{4}$/.test(value))return value;
  if(/^\d{4}-\d{2}$/.test(value)){const [y,m]=value.split("-").map(Number);if(m<1||m>12)return "Not published";return new Intl.DateTimeFormat("en-GB",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(y,m-1,1)));}
  if(/^\d{4}-\d{2}-\d{2}/.test(value)){const d=new Date(value.slice(0,10)+"T12:00:00Z");return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(d):"Not published";}
  return value;
}
export function completionDate(project:ResidentProject){return project.actualCompletion||project.latestCompletion;}
export function projectCompletionText(project:ResidentProject):{label:string;date:string}{
  if(project.actualCompletion)return{label:"Completed",date:preciseDate(project.actualCompletion.value,project.actualCompletion.label)};
  if(project.status==="open"&&project.publicOpening)return{label:"Reported open",date:preciseDate(project.publicOpening.value,project.publicOpening.label)};
  if(project.latestCompletion)return{label:"Expected completion",date:preciseDate(project.latestCompletion.value,project.latestCompletion.label)};
  return{label:"Expected completion",date:"Not verified"};
}
export function hasRevisedTarget(project:ResidentProject):boolean{
  const a=project.originalCompletion,b=project.latestCompletion;
  return !!(a&&b&&(a.value||a.label)&&(b.value||b.label)&&preciseDate(a.value,a.label)!==preciseDate(b.value,b.label));
}
export function reconciles(view:SpendingView):boolean{return view.categories.length>0&&Math.abs(view.categories.reduce((s,c)=>s+c.amount,0)-view.total)<0.01;}
export function comparable(a:SpendingView,b:SpendingView):boolean{return a.kind===b.kind&&a.totalLabel===b.totalLabel&&a.scope===b.scope;}
