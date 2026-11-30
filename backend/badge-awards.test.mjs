import {test} from 'node:test';
import assert from 'node:assert/strict';
import {badgeCheckAllowed,monthlyBadgeCandidates} from './badge-awards.mjs';
import {checkBadgeAwards,readProfilePatchHistory} from './badge-awards.mjs';
import {PGlite} from '@electric-sql/pglite';
import {PostgresStore,importPostgres} from './postgres-store.mjs';
import {productionPool} from './production.mjs';
import {buildInspectionDesk} from './inspection-desk.mjs';
test('scheduled checks start December 1 Pacific; authorized November bootstrap is distinct',()=>{
 assert.equal(badgeCheckAllowed({now:new Date('2026-12-01T07:59:59Z')}),false);
 assert.equal(badgeCheckAllowed({now:new Date('2026-12-01T08:00:00Z')}),true);
 assert.equal(badgeCheckAllowed({now:new Date('2026-11-30T16:00:00Z'),bootstrap:true}),true);
 assert.equal(badgeCheckAllowed({now:new Date('2026-10-31T16:00:00Z'),bootstrap:true}),false);
});
const business=(id,score,count=1)=>({id,name:id,events:[{id:`${id}-event`,inspectionDate:'2026-11-10',fields:{inspection_type:'Routine Inspection/Field Review',inspection_score:String(score)},rowCount:count,violations:Array.from({length:count},(_,n)=>({description:`${n} - finding`,type:'RED'}))}]});
test('monthly awards cannot finalize November before local month closes or without a fresh complete snapshot',()=>{
 const rows=[business('a',20)];
 assert.deepEqual(monthlyBadgeCandidates(rows,{today:'2026-11-30',complete:true}),[]);
 assert.deepEqual(monthlyBadgeCandidates(rows,{today:'2026-12-01',complete:false}),[]);
 assert.equal(monthlyBadgeCandidates(rows,{today:'2026-12-01',complete:true}).length,2);
});
test('monthly rankings are jurisdiction-wide, distinct-month keys, exclude clean slots and deterministically cap at 20',()=>{
 const rows=[business('clean',0,0),...Array.from({length:24},(_,n)=>business(`biz-${String(n).padStart(2,'0')}`,10,2))];
 const result=monthlyBadgeCandidates(rows,{today:'2026-12-01',complete:true});
 assert.equal(result.filter(r=>r.badgeId==='monthly').length,20);
 assert.equal(result.filter(r=>r.badgeId==='violations').length,20);
 assert.equal(result[0].period,'2026-11');
 assert.equal(result[0].key,'2026-11');
 assert.ok(result.every(r=>r.businessId!=='clean'));
});

test('real SQL ledger is idempotent, retains actual issue times, freezes monthly reports, audits withdrawals and preserves raw source records',async()=>{
 const db=new PGlite();const client={query:(sql,p)=>p?db.query(sql,p):db.exec(sql).then(r=>r.at(-1)),release(){}};
 const store=new PostgresStore(productionPool({...client,connect:async()=>client,end:async()=>{}}));
 const row=(id,date,score,description)=>({':id':id,business_id:'TEST',inspection_serial_num:id,inspection_date:date,name:'Fixture Cafe',city:'Seattle',inspection_type:'Routine Inspection/Field Review',inspection_result:'Satisfactory',inspection_score:score,...(description?{violation_description:description,violation_type:'RED',violation_points:'5'}:{})});
 const rows=[row('first','2026-11-01','10','01 - Finding'),row('second','2026-11-15','5','01 - Finding'),row('third','2026-11-29','0'),row('historical-clean','2026-07-20','0')];
 const run=async(data,at)=>{await importPostgres(store,{snapshot:async scope=>({rows:data,scope,revision:at,urls:[]})},{type:'all'});await store.pool.query("UPDATE nf_preview.refresh_runs SET finished_at=$1 WHERE id=(SELECT max(id) FROM nf_preview.refresh_runs)",[at]);};
 try{
   await store.migrate();await run(rows,'2026-11-30T13:00:00Z');
   const before=await store.pool.query('SELECT source_id,raw_json FROM nf_preview.source_rows ORDER BY source_id');
   const first=await checkBadgeAwards(store,{now:new Date('2026-11-30T16:00:00Z'),bootstrap:true});assert.equal(first.deferred,false);assert.equal(first.period,'2026-10');
   const {rows:[business]}=await store.pool.query('SELECT id FROM nf_preview.establishments');
   const profile={id:business.id,jurisdictionId:'wa-king'};
   const history=await readProfilePatchHistory(store,profile);assert.equal(history.patches.find(p=>p.id==='clean').occurrences.length,2);
   const historical=history.patches.find(p=>p.id==='clean').occurrences.find(o=>o.date==='2026-07-20');
   assert.equal(historical.issuedAt,'2026-11-30T16:00:00.000Z');
   assert.equal(history.patches.find(p=>p.id==='clean').occurrences[0].issuedAt,'2026-11-30T16:00:00.000Z');
   const second=await checkBadgeAwards(store,{now:new Date('2026-11-30T17:00:00Z'),bootstrap:true});assert.equal(second.changed,0);
   assert.deepEqual((await store.pool.query('SELECT source_id,raw_json FROM nf_preview.source_rows ORDER BY source_id')).rows,before.rows);
   assert.equal((await checkBadgeAwards(store,{now:new Date('2026-12-01T16:00:00Z')})).deferred,true);
   await run(rows,'2026-12-01T13:00:00Z');
   const monthly=await checkBadgeAwards(store,{now:new Date('2026-12-01T16:00:00Z')});assert.equal(monthly.monthlyFinalized,true);
   const issued=(await readProfilePatchHistory(store,profile)).patches.find(p=>p.id==='monthly');assert.equal(issued.occurrences[0].period,'2026-11');
   const frozen=(await store.pool.query('SELECT evidence FROM nf_preview.badge_reports')).rows;
   await run(rows.slice(0,2),'2026-12-01T17:00:00Z');
   await checkBadgeAwards(store,{now:new Date('2026-12-01T18:00:00Z')});
   assert.equal((await readProfilePatchHistory(store,profile)).patches.some(p=>p.id==='clean'),false);
   assert.deepEqual((await store.pool.query('SELECT evidence FROM nf_preview.badge_reports')).rows,frozen);
   assert.ok((await store.pool.query("SELECT * FROM nf_preview.badge_award_changes WHERE action='withdrawn'")).rows.length>0);
   await run([rows[0],rows[1],{...rows[2],inspection_date:'2026-11-28'}],'2026-12-01T19:00:00Z');
   await checkBadgeAwards(store,{now:new Date('2026-12-01T20:00:00Z')});
   const restored=(await readProfilePatchHistory(store,profile)).patches.find(p=>p.id==='clean').occurrences[0];
   assert.equal(restored.date,'2026-11-28');assert.equal(restored.issuedAt,'2026-11-30T16:00:00.000Z');
   await run([rows[0],rows[1],{...rows[2],inspection_date:'2026-11-27'}],'2026-12-01T21:00:00Z');
   await checkBadgeAwards(store,{now:new Date('2026-12-01T22:00:00Z')});
   assert.equal((await readProfilePatchHistory(store,profile)).patches.find(p=>p.id==='clean').occurrences[0].date,'2026-11-27');
 }finally{await db.close();}
});

test('late first check catches up every completed month and never duplicates finalized reports',async()=>{
 const db=new PGlite();const client={query:(sql,p)=>p?db.query(sql,p):db.exec(sql).then(r=>r.at(-1)),release(){}};const store=new PostgresStore({...client,connect:async()=>client});
 try{
   await store.migrate();
   const rows=['2026-11-15','2026-12-15'].map((date,n)=>({':id':String(n),business_id:'TEST',inspection_serial_num:String(n),inspection_date:date,name:'Fixture',inspection_type:'Routine Inspection/Field Review',inspection_score:'10',violation_description:'01 - Finding',violation_type:'RED'}));
   await importPostgres(store,{snapshot:async scope=>({rows,scope,revision:'fresh',urls:[]})},{type:'all'});
   await store.pool.query('UPDATE nf_preview.refresh_runs SET finished_at=$1',['2027-01-01T13:00:00Z']);
   const result=await checkBadgeAwards(store,{now:new Date('2027-01-01T16:00:00Z')});
   assert.deepEqual(result.finalizedPeriods,['2026-10','2026-11','2026-12']);
   assert.equal((await store.pool.query("SELECT * FROM nf_preview.badge_awards WHERE badge_id='monthly'")).rows.length,2);
   assert.equal((await checkBadgeAwards(store,{now:new Date('2027-01-01T17:00:00Z')})).changed,0);
 }finally{await db.close();}
});

test('the October completed report can issue during the November launch and ties follow published name ordering',()=>{
 const a=business('z',82);a.name='LA RUSTICA';a.events[0].inspectionDate='2026-10-06';
 const b=business('a',82);b.name='SHAWARMA TIME';b.events[0].inspectionDate='2026-10-13';
 const rows=monthlyBadgeCandidates([b,a],{today:'2026-11-30',complete:true});
 assert.equal(rows[0].period,'2026-10');assert.equal(rows[0].businessId,'z');assert.equal(rows[0].placement,1);
});

test('monthly badge membership matches published same-day aggregation and retains every supporting finding record',()=>{
 const rows=Array.from({length:21},(_,n)=>business(`other-${n}`,10,5));
 for(const b of rows)b.events[0].inspectionDate='2026-10-10';
 const combined=business('combined',10,4);combined.events[0].inspectionDate='2026-10-11';
 combined.events.push({...combined.events[0],id:'second',violations:Array.from({length:4},(_,n)=>({description:`different-${n}`,type:'RED'}))});rows.push(combined);
 const source=buildInspectionDesk(rows.map(b=>({...b,slug:b.id,stateCode:'WA',events:b.events.map(e=>({...e,date:e.inspectionDate}))})),{strategy:'king_county_points',today:'2026-11-30'}).categories.find(c=>c.id==='violations').items;
 const awards=monthlyBadgeCandidates(rows,{today:'2026-11-30',complete:true}).filter(c=>c.badgeId==='violations');
 assert.deepEqual(awards.map(a=>a.businessId),source.map(b=>b.id));
 assert.equal(awards[0].value,8);assert.deepEqual(awards[0].inspectionIds,['combined-event','second']);
});
