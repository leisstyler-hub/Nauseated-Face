import type {getEstablishmentProfile} from './locations';

export type RestaurantProfileData = NonNullable<Awaited<ReturnType<typeof getEstablishmentProfile>>>;
export type ProfileInspection = RestaurantProfileData['inspections'][number];
export interface PatchOccurrence {id:string;date:string;inspectionIds:string[];code?:string;issuedAt?:string;period?:string;placement?:number}
export interface HistoryPatch {id:string;name:string;sprite:number;occurrences:PatchOccurrence[]}
export interface PatchHistory {supported:boolean;available?:boolean;patches:HistoryPatch[]}

export function recordedFindingCount(inspection:ProfileInspection):number|null {
  if (inspection.rowCount < 1 || inspection.violations.some(v=>!v.description?.trim())) return null;
  return new Set(inspection.violations.map(v=>v.description?.trim()).filter(Boolean)).size;
}
