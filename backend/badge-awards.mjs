import {buildProfilePatches} from './profile-patches.mjs';
import {withTransaction} from './postgres-pilot.mjs';

export const BADGE_START='2026-11-01';
export const BADGE_RULE='2026-11-v1';
const localDate=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(now);
export const badgeCheckAllowed=({now=new Date(),bootstrap=false}={})=>localDate(now)>='2026-12-01'||(bootstrap&&localDate(now)>=BADGE_START);
/** @type {Record<string,[string,number]>} */
const definitions={clean:['Clean Plate Award',6],comebacks:['Recent Comebacks',5],red:['Red Violation Report',1],repeats:['Repeat Offenders',2],closures:['Closed Kitchen Watch',3],monthly:['Monthly Hall of Shame',0],violations:['Most Violations',4]};
export const BADGE_SCHEMA=`
CREATE TABLE IF NOT EXISTS nf_preview.badge_reports(jurisdiction_id TEXT NOT NULL,period TEXT NOT NULL,rule_version TEXT NOT NULL,source_run BIGINT NOT NULL,finalized_at TEXT NOT NULL,evidence JSONB NOT NULL,PRIMARY KEY(jurisdiction_id,period));
CREATE TABLE IF NOT EXISTS nf_preview.badge_awards(business_id TEXT NOT NULL,jurisdiction_id TEXT NOT NULL,badge_id TEXT NOT NULL,occurrence_key TEXT NOT NULL,inspection_date TEXT NOT NULL,issued_at TEXT NOT NULL,updated_at TEXT NOT NULL,rule_version TEXT NOT NULL,evidence JSONB NOT NULL,active BOOLEAN NOT NULL DEFAULT true,PRIMARY KEY(business_id,badge_id,occurrence_key));
CREATE TABLE IF NOT EXISTS nf_preview.badge_award_changes(id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,changed_at TEXT NOT NULL,business_id TEXT NOT NULL,badge_id TEXT NOT NULL,occurrence_key TEXT NOT NULL,action TEXT NOT NULL,evidence JSONB NOT NULL);
CREATE INDEX IF NOT EXISTS badge_business_active ON nf_preview.badge_awards(business_id,active);
`;
const number=value=>String(value??'').trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
export function monthlyBadgeCandidates(businesses,{today,complete,period}) {
  const first=today.slice(0,7)+'-01';
  const previous=period??new Date(Date.parse(first+'T12:00:00Z')-86400000).toISOString().slice(0,7);
  if(!complete||previous<'2026-10'||previous>=today.slice(0,7))return [];
  const cohorts={monthly:[],violations:[]};
  for(const business of businesses){
    const dates=(a,b)=>b.inspectionDate.localeCompare(a.inspectionDate)||a.id.localeCompare(b.id);
    const grouped=new Map();
    for(const event of business.events.filter(e=>e.inspectionDate?.slice(0,7)===previous&&e.fields.inspection_type==='Routine Inspection/Field Review'&&e.rowCount>0).sort(dates)){
      const day=event.inspectionDate.slice(0,10),prior=grouped.get(day);
      const chosen=!prior||(number(event.fields.inspection_score)??-1)>(number(prior.fields.inspection_score)??-1)?event:prior;
      grouped.set(day,{...chosen,inspectionIds:[...(prior?.inspectionIds??[]),event.id],violations:[...(prior?.violations??[]),...event.violations]});
    }
    const routines=[...grouped.values()];
    const scored=routines.map(e=>({...e,score:number(e.fields.inspection_score)})).filter(e=>e.score!==null&&e.score>0).sort((a,b)=>b.score-a.score||dates(a,b));
    const counted=routines.map(e=>({...e,count:new Set(e.violations.map(v=>v.description).filter(Boolean)).size})).filter(e=>e.count>0).sort((a,b)=>b.count-a.count||dates(a,b));
    if(scored[0])cohorts.monthly.push({businessId:business.id,name:business.name??business.id,event:scored[0],value:scored[0].score});
    if(counted[0])cohorts.violations.push({businessId:business.id,name:business.name??business.id,event:counted[0],value:counted[0].count});
  }
  return Object.entries(cohorts).flatMap(([badgeId,rows])=>rows.sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)||a.businessId.localeCompare(b.businessId)).slice(0,20).map((row,index)=>({businessId:row.businessId,badgeId,key:previous,date:row.event.inspectionDate.slice(0,10),inspectionIds:badgeId==='violations'?row.event.inspectionIds:[row.event.id],period:previous,placement:index+1,value:row.value})));
}

export async function checkBadgeAwards(store,{now=new Date(),bootstrap=false}={}) {
  if(!badgeCheckAllowed({now,bootstrap}))return {deferred:true,reason:'Scheduled checks begin December 1, 2026 (Pacific)'};
  const today=localDate(now),at=now.toISOString();
  return withTransaction(store.pool,async tx=>{
    await tx.query("SET LOCAL statement_timeout='120s'");
    await tx.query("SET LOCAL lock_timeout='1500ms'");
    // Same lock as source imports. Evidence and awards share one stable snapshot.
    const {rows:[lock]}=await tx.query('SELECT pg_try_advisory_xact_lock(78623491) AS locked');
    if(!lock.locked)throw Error('Source import active; badge check deferred');
    await tx.query(BADGE_SCHEMA);
    const {rows:[source]}=await tx.query(`SELECT r.id,r.finished_at FROM nf_preview.refresh_runs r JOIN nf_preview.jurisdictions j ON j.id=r.jurisdiction_id
      WHERE r.id=(SELECT max(id) FROM nf_preview.refresh_runs WHERE jurisdiction_id='wa-king' AND status='success' AND scope->>'type'='all')
      AND j.enabled AND j.coverage_status IN ('available','limited') AND r.rejected_count=0
      AND NOT EXISTS(SELECT 1 FROM nf_preview.quarantined_rows q WHERE q.jurisdiction_id=j.id AND q.active)
      ORDER BY r.id DESC LIMIT 1`);
    if(!source||localDate(new Date(source.finished_at))!==today)return {deferred:true,reason:'A fresh complete King County source snapshot is required'};
    const {rows}=await tx.query(`WITH findings AS MATERIALIZED (
      SELECT v.event_id,json_agg(json_build_object('description',v.description,'type',v.type,'points',v.points)) AS findings
      FROM nf_preview.violations v JOIN nf_preview.inspections i ON i.id=v.event_id WHERE i.jurisdiction_id='wa-king' GROUP BY v.event_id
    ) SELECT e.id AS business_id,e.name,e.slug,i.id,i.serial,i.inspection_date,i.row_count,
      json_build_object('inspection_type',i.fields_json::jsonb->>'inspection_type','inspection_score',i.fields_json::jsonb->>'inspection_score','inspection_result',i.fields_json::jsonb->>'inspection_result','inspection_closed_business',i.fields_json::jsonb->>'inspection_closed_business') AS fields,
      coalesce(v.findings,'[]'::json) AS violations
      FROM nf_preview.establishments e JOIN nf_preview.inspections i ON i.establishment_id=e.id
      LEFT JOIN findings v ON v.event_id=i.id
      WHERE e.jurisdiction_id='wa-king' ORDER BY e.id,i.inspection_date,i.id`);
    const businesses=new Map();
    for(const row of rows){const business=businesses.get(row.business_id)??{id:row.business_id,name:row.name,slug:row.slug,jurisdictionId:'wa-king',events:[]};business.events.push({id:row.id,serial:row.serial,inspectionDate:row.inspection_date,rowCount:Number(row.row_count),fields:row.fields,violations:row.violations});businesses.set(business.id,business);}
    const candidates=[];
    for(const business of businesses.values())for(const patch of buildProfilePatches({...business,inspections:business.events},{today}).patches)for(const occurrence of patch.occurrences)candidates.push({businessId:business.id,badgeId:patch.id,key:occurrence.id,...occurrence});
    const {rows:reports}=await tx.query('SELECT period,evidence FROM nf_preview.badge_reports WHERE jurisdiction_id=$1',['wa-king']);
    // A corrected source may withdraw a placement without rewriting or filling
    // slots in the immutable original report.
    for(const report of reports)for(const award of report.evidence){
      const events=award.inspectionIds.map(id=>businesses.get(award.businessId)?.events.find(e=>e.id===id));
      if(events.some(event=>!event||event.inspectionDate.slice(0,10)!==award.date||event.fields.inspection_type!=='Routine Inspection/Field Review'))continue;
      const value=award.badgeId==='monthly'?number(events[0].fields.inspection_score):new Set(events.flatMap(e=>e.violations.map(v=>v.description)).filter(Boolean)).size;
      if(value===award.value)candidates.push(award);
    }
    const completed=new Set(reports.map(r=>r.period));
    const finalized=[];
    for(let month='2026-10';month<today.slice(0,7);){
      if(!completed.has(month)){
      const monthly=monthlyBadgeCandidates([...businesses.values()],{today,complete:true,period:month});
      candidates.push(...monthly);
      await tx.query('INSERT INTO nf_preview.badge_reports(jurisdiction_id,period,rule_version,source_run,finalized_at,evidence) VALUES($1,$2,$3,$4,$5,$6)',['wa-king',month,BADGE_RULE,source.id,at,JSON.stringify(monthly)]);
      finalized.push(month);
      }
      const next=new Date(month+'-01T12:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);month=next.toISOString().slice(0,7);
    }
    // Reconcile inspection awards after source corrections, preserving every old
    // ledger entry and recording withdrawals. Finalized monthly reports stay fixed.
    await tx.query('CREATE TEMP TABLE badge_candidates(business_id TEXT,badge_id TEXT,occurrence_key TEXT,inspection_date TEXT,evidence JSONB) ON COMMIT DROP');
    for(let n=0;n<candidates.length;n+=500)await tx.query(`INSERT INTO badge_candidates SELECT business_id,badge_id,occurrence_key,inspection_date,evidence FROM jsonb_to_recordset($1::jsonb) AS x(business_id TEXT,badge_id TEXT,occurrence_key TEXT,inspection_date TEXT,evidence JSONB)`,[JSON.stringify(candidates.slice(n,n+500).map(c=>({business_id:c.businessId,badge_id:c.badgeId,occurrence_key:c.key,inspection_date:c.date,evidence:{...c,sourceRun:String(source.id)}})))]);
    await tx.query(`INSERT INTO nf_preview.badge_award_changes(changed_at,business_id,badge_id,occurrence_key,action,evidence)
      SELECT $1,a.business_id,a.badge_id,a.occurrence_key,'withdrawn',a.evidence FROM nf_preview.badge_awards a WHERE a.jurisdiction_id='wa-king' AND a.active AND NOT EXISTS(SELECT 1 FROM badge_candidates c WHERE c.business_id=a.business_id AND c.badge_id=a.badge_id AND c.occurrence_key=a.occurrence_key)`,[at]);
    await tx.query(`UPDATE nf_preview.badge_awards a SET active=false,updated_at=$1 WHERE a.jurisdiction_id='wa-king' AND a.active AND NOT EXISTS(SELECT 1 FROM badge_candidates c WHERE c.business_id=a.business_id AND c.badge_id=a.badge_id AND c.occurrence_key=a.occurrence_key)`,[at]);
    const result=await tx.query(`INSERT INTO nf_preview.badge_awards(business_id,jurisdiction_id,badge_id,occurrence_key,inspection_date,issued_at,updated_at,rule_version,evidence)
      SELECT business_id,'wa-king',badge_id,occurrence_key,inspection_date,$1,$1,$2,evidence FROM badge_candidates
      ON CONFLICT(business_id,badge_id,occurrence_key) DO UPDATE SET evidence=excluded.evidence,inspection_date=excluded.inspection_date,updated_at=excluded.updated_at,active=true
      WHERE (nf_preview.badge_awards.evidence-'sourceRun') IS DISTINCT FROM (excluded.evidence-'sourceRun') OR NOT nf_preview.badge_awards.active
      RETURNING business_id,badge_id,occurrence_key,evidence`,[at,BADGE_RULE]);
    for(let n=0;n<result.rows.length;n+=500)await tx.query(`INSERT INTO nf_preview.badge_award_changes(changed_at,business_id,badge_id,occurrence_key,action,evidence) SELECT $1,business_id,badge_id,occurrence_key,'issued_or_updated',evidence FROM jsonb_to_recordset($2::jsonb) AS x(business_id TEXT,badge_id TEXT,occurrence_key TEXT,evidence JSONB)`,[at,JSON.stringify(result.rows.slice(n,n+500))]);
    const categoryCounts=Object.fromEntries(Object.keys(definitions).map(id=>[id,candidates.filter(c=>c.badgeId===id).length]));
    const examples=[...new Set(candidates.map(c=>c.businessId))].slice(0,4).map(id=>({profilePath:`/restaurants/washington/${businesses.get(id).slug}`}));
    return {deferred:false,sourceRun:String(source.id),candidates:candidates.length,changed:result.rows.length,categoryCounts,examples,monthlyFinalized:finalized.length>0,period:finalized.at(-1)??null,finalizedPeriods:finalized,sourceRecordsChanged:false};
  });
}

export async function readProfilePatchHistory(store,profile) {
  if(profile.jurisdictionId!=='wa-king')return {supported:false,available:false,patches:[]};
  let rows;
  try{({rows}=await store.pool.query('SELECT * FROM nf_preview.badge_awards WHERE business_id=$1 AND active ORDER BY inspection_date DESC,occurrence_key',[profile.id]));}
  catch(error){if(error.code==='42P01')return {supported:true,available:false,patches:[]};throw error;}
  const patches=[];
  for(const [id,[name,sprite]] of Object.entries(definitions)){
    const occurrences=rows.filter(r=>r.badge_id===id).map(r=>({...r.evidence,id:r.occurrence_key,date:r.inspection_date,issuedAt:r.issued_at}));
    if(occurrences.length)patches.push({id,name,sprite,occurrences});
  }
  return {supported:true,available:true,patches};
}
