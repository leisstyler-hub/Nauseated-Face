import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {storageVersion,sourceWriteTable} from './normalized-storage.mjs';
import { PostgresStore, importPostgres } from './postgres-store.mjs';

const SEED = 20261129;
function random(seed) { let state = seed >>> 0; return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }; }
function stats(samples) { const sorted = [...samples].sort((a,b)=>a-b); return { samplesMs:samples, medianMs:sorted[Math.floor(sorted.length/2)], p95Ms:sorted[Math.ceil(sorted.length*.95)-1] }; }
async function compare(a,b,{warmups,repetitions,rng}) {
  const samples=[[],[]]; let expected;
  for(let round=0;round<warmups+repetitions;round++) {
    for(const index of rng()<.5?[0,1]:[1,0]) {
      const start=performance.now(), value=await [a,b][index](), elapsed=performance.now()-start;
      const serialized=JSON.stringify(value);
      if(expected===undefined)expected=serialized;
      assert.equal(serialized,expected,'Benchmark alternatives must return identical outputs');
      if(round>=warmups)samples[index].push(elapsed);
    }
  }
  const baseline=stats(samples[0]), candidate=stats(samples[1]);
  const medianReductionPercent=100*(baseline.medianMs-candidate.medianMs)/baseline.medianMs;
  return {outputsEqual:true,baseline,candidate,medianReductionPercent,p95NoRegression:candidate.p95Ms<=baseline.p95Ms,passesDuplicationGate:medianReductionPercent>18&&candidate.p95Ms<=baseline.p95Ms};
}
function fixture(locations) {
  const rows=[];
  for(let b=0;b<locations;b++)for(let event=0;event<3;event++)for(let violation=0;violation<2;violation++)rows.push({
    ':id':`row-${b}-${event}-${violation}`, business_id:`B${String(b).padStart(6,'0')}`,
    inspection_serial_num:`I${b}-${event}`,inspection_date:`2026-0${event+1}-15`,
    name:`Restaurant ${String(b).padStart(6,'0')}`,address:`${100+b} Market Street`,city:b%2?'Seattle':'Bellevue',zip_code:'09801',
    latitude:String(47.5+(b%100)/1000),longitude:String(-122.2-(b%100)/1000),
    inspection_score:'05.00',inspection_result:'Satisfactory',violation_type:'Red',violation_description:`Observed violation ${violation}`,violation_points:'05',
    ':original':{record:`original-${b}-${event}-${violation}`,score:'05.00',explanation:'Synthetic official record retained verbatim'},
  });
  return rows;
}
async function environment(rows) {
  const db=new PGlite();
  const client={query:async(sql,params)=>params?db.query(sql,params):(await db.exec(sql)).at(-1),release(){}};
  const pool={...client,connect:async()=>client,end:async()=>db.close()};
  const store=new PostgresStore(pool);await store.migrate();
  await importPostgres(store,{snapshot:async scope=>({scope,rows,revision:`synthetic-${SEED}`,urls:[]})},{type:'all'});
  // Import wall-clock metadata must be identical for output parity comparisons.
  await pool.query("UPDATE nf_preview.refresh_runs SET started_at='2026-11-29T12:00:00.000Z',finished_at='2026-11-29T12:01:00.000Z'");
  return {db,pool,store};
}
async function footprint(pool) {
  const physical=(await pool.query("SELECT coalesce(sum(pg_total_relation_size(c.oid)),0)::text AS bytes FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='nf_preview' AND c.relkind='r'")).rows[0].bytes;
  const logical=(await pool.query('SELECT sum(octet_length(raw_json))::text AS bytes FROM nf_preview.row_revisions')).rows[0].bytes;
  const current=(await pool.query('SELECT sum(octet_length(raw_json))::text AS bytes FROM nf_preview.source_rows')).rows[0].bytes;
  const version=await storageVersion(pool);return {physicalSchemaBytes:physical,authoritativePayloadBytes:logical,currentLogicalPayloadBytes:current,duplicatedCurrentPayloadBytes:version===4?current:'0'};
}

/** In-memory synthetic measurement only; never opens a network/database URL. */
export async function runNormalizedBenchmark({locations=1500,warmups=5,repetitions=25,seed=SEED}={}) {
  if(!Number.isInteger(locations)||locations<1||locations>3000||warmups<5||repetitions<25)throw Error('Require 1–3000 locations, >=5 warmups and >=25 repetitions');
  const {normalizeStorage,restoreLegacyStorage}=await import('./normalized-storage.mjs');
  const rows=fixture(locations),legacy=await environment(rows);let normalized;
  try {
    // Force the control to v4 even when future bootstrap defaults change.
    await restoreLegacyStorage(legacy.pool);
    normalized=await environment(rows);await normalizeStorage(normalized.pool);
    const rng=random(seed), options={warmups,repetitions,rng};
    const [business]=await legacy.store.searchEstablishments({q:'Restaurant',limit:1});
    const profile=await legacy.store.establishmentBySlug('WA',business.slug),event=profile.inspections[0].id;
    const cases={
      counts:store=>store.inspectionCounts(),
      search:store=>store.searchEstablishments({q:'Restaurant',limit:20}),
      profile:store=>store.establishmentBySlug('WA',business.slug),
      detail:store=>store.detail(event),
      importKeyScan:async store=>{const table=sourceWriteTable(await storageVersion(store.pool));return (await store.pool.query(`SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.${table} WHERE jurisdiction_id=$1 ORDER BY source_id`,['wa-king'])).rows;},
    };
    const comparisons={};
    for(const [name,run]of Object.entries(cases))comparisons[name]=await compare(()=>run(legacy.store),()=>run(normalized.store),options);
    const projection="SELECT official_id,name,city,inspection_count::int AS inspection_count,latest_inspection_date FROM nf_preview.establishments WHERE jurisdiction_id='wa-king' ORDER BY official_id";
    const canonical=`WITH records AS (SELECT raw_json::jsonb AS raw,event_id FROM nf_preview.source_rows WHERE active AND jurisdiction_id='wa-king') SELECT raw->>'business_id' AS official_id,min(raw->>'name') AS name,min(raw->>'city') AS city,count(DISTINCT event_id)::int AS inspection_count,max(raw->>'inspection_date') AS latest_inspection_date FROM records GROUP BY raw->>'business_id' ORDER BY official_id`;
    const retainedCatalogProjection=await compare(async()=>(await normalized.pool.query(canonical)).rows,async()=>(await normalized.pool.query(projection)).rows,options);
    const plans={canonical:(await normalized.pool.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+canonical)).rows,projection:(await normalized.pool.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+projection)).rows};
    return {plans,localSyntheticOnly:true,caveat:'In-memory PGlite CPU and storage measurements do not establish hosted Neon/Vercel latency or production speed gains. Projection gate applies only to the measured equivalent catalog summary outputs.',seed,locations,inspections:locations*3,sourceRows:rows.length,warmups,repetitions,comparisons,retainedCatalogProjection,bytes:{schema4:await footprint(legacy.pool),schema5:await footprint(normalized.pool)}};
  }finally{await legacy.db.close();if(normalized)await normalized.db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const report=await runNormalizedBenchmark();
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(!report.retainedCatalogProjection.passesDuplicationGate)process.exitCode=1;
}
