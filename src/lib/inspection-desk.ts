import {cacheLife,cacheTag} from 'next/cache';
import {getHomeArea} from '@/lib/home-area';
import type {DeskReport} from '@/components/CategoryReport';
import {openSiteStore,savedStorageEnabled} from '../../backend/production.mjs';
import {buildInspectionDesk,deskStrategy,pacificDate} from '../../backend/inspection-desk.mjs';
import {JURISDICTIONS} from '../../backend/jurisdictions.mjs';
import {getSourceCoverage,getStates} from './locations';
import {connection} from 'next/server';
import {resolveHomeArea} from '../../backend/home-area.mjs';
async function cachedReport(jurisdictionId:string,stateCode:string,city:string,today:string,offset:number){
 'use cache: remote';
 cacheLife({stale:0,revalidate:60,expire:300});cacheTag('inspection-desk');
 const store=openSiteStore();
 try{return buildInspectionDesk(await store.inspectionDeskHistory({jurisdictionId,stateCode,city}),{strategy:deskStrategy(JURISDICTIONS.find(j=>j.id===jurisdictionId)),today,offset}) as DeskReport;}
 finally{await store.close();}
}
export async function loadInspectionDesk(offset=0,requestedArea?:string){
 // Availability is intentionally checked outside the report cache on every
 // request. A disabled source never gets a cached report through this loader.
 const area=requestedArea===undefined?await getHomeArea():resolveHomeArea(await getStates(),requestedArea),today=pacificDate(new Date(),area.jurisdictionId==='ny-nyc'?'America/New_York':'America/Los_Angeles');
 let report:DeskReport={supported:false,categories:[],today};let unavailable=false;
 const strategy=deskStrategy(JURISDICTIONS.find(j=>j.id===area.jurisdictionId));
 if(area.selected&&strategy&&area.covered&&savedStorageEnabled()){
  try{report=await cachedReport(area.jurisdictionId,area.stateCode,area.city,today,offset);}
  catch(error){console.error('Inspection Desk read failed',error instanceof Error?error.name:'Unknown error');unavailable=true;}
 }else if(strategy){unavailable=true;}
 return {area,report,unavailable};
}

// Public discovery has an explicit scope and never changes the visitor's city.
export async function loadKingCountyDiscovery(city='') {
 await connection();
 const today=pacificDate();
 try{
  const source=(await getSourceCoverage()).find(source=>source.id==='wa-king');
  if(!source?.enabled||!source.inspectionCount||!savedStorageEnabled())return {report:null,unavailable:false};
  return {report:await cachedReport('wa-king','WA',city,today,0),unavailable:false};
 }
 catch {return {report:null,unavailable:true};}
}

export async function loadNycDiscovery() {
 await connection();
 const today=pacificDate(new Date(),'America/New_York');
 try{
  const source=(await getSourceCoverage()).find(source=>source.id==='ny-nyc');
  if(!source?.enabled||!source.inspectionCount||!savedStorageEnabled())return {report:null,unavailable:false};
  return {report:await cachedReport('ny-nyc','NY','',today,0),unavailable:false};
 }catch{return {report:null,unavailable:true};}
}

