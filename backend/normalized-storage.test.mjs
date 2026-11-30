import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {PostgresStore,importPostgres} from './postgres-store.mjs';
import {normalizeStorage,restoreLegacyStorage} from './normalized-storage.mjs';
import {productionPool} from './production.mjs';
const row=(id,extra={})=>({':id':id,business_id:'EXACT-0001.00',inspection_serial_num:'01.00',inspection_date:'2026-11-01',inspection_score:'05.00',violation_points:'05',name:'Exact Place',address:'12 Test Street',city:'Seattle',...extra});
const source=rows=>({snapshot:async scope=>({scope,rows,revision:'fixture',urls:[]})});
async function fixture(run,production=false){const db=new PGlite();const client={query:(sql,args)=>args?db.query(sql,args):db.exec(sql).then(r=>r.at(-1)),release(){}};const base={...client,connect:async()=>client,end:async()=>{}};const pool=production?productionPool(base):base;const store=new PostgresStore(pool);try{await store.migrate();await run({db,pool,store});}finally{await db.close();}}
async function logical(pool){return (await pool.query('SELECT to_jsonb(s) AS record FROM nf_preview.source_rows s ORDER BY source_id')).rows;}
test('populated v4 normalization retains exact current, inactive and historical records and supports post-cutover import/recovery',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1'),row('2')]),{type:'all'});
 await importPostgres(store,source([row('1',{violation_points:'10'})]),{type:'all'});
 const before=await logical(pool),counts=await store.inspectionCounts(),[event]=await store.latest(10,0),detail=await store.detail(event.id);
 const report=await normalizeStorage(pool);assert.equal(report.changed,true);assert.equal(report.version,5);
 assert.deepEqual(await logical(pool),before);assert.deepEqual(await store.inspectionCounts(),counts);
 assert.deepEqual(await store.detail(event.id),detail);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='nf_preview' AND table_name='source_row_heads' AND column_name='raw_json'")).rows[0].n,0);
 assert.equal((await normalizeStorage(pool)).changed,false);await store.migrate();
 assert.equal((await importPostgres(store,source([row('1',{violation_points:'10'})]),{type:'all'})).changedCount,0);
 await importPostgres(store,source([row('1',{violation_points:'15'}),row('2')]),{type:'all'});
 assert.equal((await store.detail(event.id)).rows[0].violation_points,'15');
 const afterNew=await logical(pool),afterCounts=await store.inspectionCounts();
 assert.equal((await restoreLegacyStorage(pool)).changed,true);assert.deepEqual(await logical(pool),afterNew);assert.deepEqual(await store.inspectionCounts(),afterCounts);
 assert.equal((await restoreLegacyStorage(pool)).changed,false);await store.migrate();
 assert.equal((await importPostgres(store,source([row('1',{violation_points:'15'}),row('2')]),{type:'all'})).changedCount,0);
}));
test('mismatched canonical payload aborts all schema changes and keeps legacy readable',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});
 await pool.query("UPDATE nf_preview.row_revisions SET raw_json='{}'");
 const before=await logical(pool);await assert.rejects(normalizeStorage(pool),/canonical|payload/i);
 assert.deepEqual(await logical(pool),before);assert.equal((await pool.query('SELECT max(version) AS version FROM nf_preview.schema_migrations')).rows[0].version,4);
 assert.equal((await pool.query("SELECT to_regclass('nf_preview.source_row_heads') AS heads")).rows[0].heads,null);
}));
test('new pointer integrity rejects nonexistent version and retains original relation FK connections',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});await normalizeStorage(pool);
 await assert.rejects(pool.query("UPDATE nf_preview.source_row_heads SET hash='missing'"),/foreign key/i);
 await assert.rejects(pool.query('DELETE FROM nf_preview.row_revisions'),/foreign key/i);
 assert.equal((await logical(pool)).length,1);
}));
test('production migration isolates preview and preserves literal source values',()=>fixture(async({db,pool,store})=>{
 await db.exec('CREATE SCHEMA nf_preview; CREATE TABLE nf_preview.untouched(value text); INSERT INTO nf_preview.untouched VALUES(\'safe\')');
 await importPostgres(store,source([row('1',{name:'nf_preview.78623491 exact'})]),{type:'all'});
 const before=await logical(pool);await normalizeStorage(pool);assert.deepEqual(await logical(pool),before);
 assert.equal((await db.query('SELECT value FROM nf_preview.untouched')).rows[0].value,'safe');
 assert.equal((await db.query("SELECT to_regclass('nf_preview.source_row_heads') AS heads")).rows[0].heads,null);
 assert.ok((await db.query("SELECT to_regclass('nf_production.source_row_heads') AS heads")).rows[0].heads);
},true));

test('compatibility view retains PUBLIC read access and original owner',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});
 await pool.query('GRANT SELECT ON nf_preview.source_rows TO PUBLIC');
 await normalizeStorage(pool);
 const acl=(await pool.query(`SELECT privilege_type FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid='nf_preview.source_rows'::regclass AND a.grantee=0`)).rows;
 assert.ok(acl.some(a=>a.privilege_type==='SELECT'));
}));
test('schema migration still upgrades a valid schema1 installation',()=>fixture(async({pool,store})=>{
 await pool.query('DELETE FROM nf_preview.schema_migrations WHERE version>1');
 await store.migrate();assert.equal((await pool.query('SELECT max(version) AS version FROM nf_preview.schema_migrations')).rows[0].version,4);
}));
test('failure after metadata rename rolls back the whole cutover',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});const before=await logical(pool);
 const broken={connect:async()=>{const c=await pool.connect();return {...c,query:async(sql,args)=>{if(sql.startsWith('CREATE VIEW'))throw Error('synthetic view failure');return c.query(sql,args);}};}};
 await assert.rejects(normalizeStorage(broken),/view failure/);
 assert.deepEqual(await logical(pool),before);assert.equal((await pool.query('SELECT max(version) AS version FROM nf_preview.schema_migrations')).rows[0].version,4);
}));

test('column-level grants and readers added after cutover survive canonical recovery',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});
 await pool.query('CREATE ROLE fixture_reader');
 await pool.query('GRANT SELECT(raw_json) ON nf_preview.source_rows TO fixture_reader');
 await normalizeStorage(pool);
 assert.equal((await pool.query("SELECT has_column_privilege('fixture_reader','nf_preview.source_rows','raw_json','SELECT') AS allowed")).rows[0].allowed,true);
 await pool.query('GRANT SELECT ON nf_preview.source_rows TO fixture_reader');
 await restoreLegacyStorage(pool);
 assert.equal((await pool.query("SELECT has_table_privilege('fixture_reader','nf_preview.source_rows','SELECT') AS allowed")).rows[0].allowed,true);
}));

test('normalized reconciliation reads narrow physical keys while retaining raw evidence in detail',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});await normalizeStorage(pool);
 const queries=[];const traced={...pool,connect:async()=>{const c=await pool.connect();return {...c,query:async(sql,args)=>{queries.push(sql);return c.query(sql,args);}};}};
 await importPostgres(new PostgresStore(traced),source([row('1')]),{type:'all'});
 assert.ok(queries.some(sql=>sql.startsWith('SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_row_heads WHERE jurisdiction_id')));
 const [event]=await store.latest(1,0);assert.equal((await store.detail(event.id)).rows[0].violation_points,'05');
}));

test('normalized latest/window/business reconciliation retains complete out-of-window history and removal evidence',()=>fixture(async({pool,store})=>{
 const old=row('old',{inspection_serial_num:'old',inspection_date:'2025-01-01'}),current=row('current'),other=row('other',{business_id:'OTHER',inspection_serial_num:'other',inspection_date:'2026-10-10'});
 await importPostgres(store,source([old,current,other]),{type:'all'},'il-chicago');await normalizeStorage(pool);
 const window={type:'window',start:'2026-11-01',end:'2026-12-01'};
 await importPostgres(store,source([]),window,'il-chicago');
 assert.equal((await store.latest(100,0)).length,2);
 const retired=(await pool.query("SELECT event_id FROM nf_preview.source_rows WHERE source_id='il-chicago:current'")).rows[0].event_id;
 assert.equal((await store.detail(retired)).active,false);
 const business={type:'business',businessId:'EXACT-0001.00'};
 await importPostgres(store,source([old,current]),business,'il-chicago');
 assert.equal((await store.latest(100,0)).length,3);
 assert.equal((await importPostgres(store,source([current]),{type:'latest',limit:1},'il-chicago')).changedCount,0);
 assert.equal((await store.detail(retired)).rows[0].inspection_score,'05.00');
}));
test('migration defers on importer contention and never attempts a partial rename',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});const before=await logical(pool);let ddl=false;
 const busy={connect:async()=>{const c=await pool.connect();return {...c,query:async(sql,args)=>{if(sql.includes('pg_try_advisory_xact_lock'))return {rows:[{locked:false}]};if(sql.startsWith('ALTER TABLE'))ddl=true;return c.query(sql,args);}};}};
 await assert.rejects(normalizeStorage(busy),/Importer active/);assert.equal(ddl,false);assert.deepEqual(await logical(pool),before);
}));
test('cutover rolls back if the whole exclusive lock budget is exceeded',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});const before=await logical(pool);
 const slow={connect:async()=>{const c=await pool.connect();return {...c,query:async(sql,args)=>{const result=await c.query(sql,args);if(sql.startsWith('CREATE VIEW'))await new Promise(resolve=>setTimeout(resolve,2600));return result;}};}};
 await assert.rejects(normalizeStorage(slow),/lock budget/);assert.deepEqual(await logical(pool),before);
}));

test('unexpected saved columns abort before any data is removed',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});
 await pool.query("ALTER TABLE nf_preview.source_rows ADD COLUMN custom_saved_value text DEFAULT 'preserve me'");
 await assert.rejects(normalizeStorage(pool),/columns/);
 assert.equal((await pool.query('SELECT custom_saved_value FROM nf_preview.source_rows')).rows[0].custom_saved_value,'preserve me');
}));
test('repeated normalize/recover cycles preserve keys and relationships',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1',{violation_description:'Preserved violation'})]),{type:'all'});const before=await logical(pool);
 await normalizeStorage(pool);await restoreLegacyStorage(pool);await normalizeStorage(pool);
 assert.deepEqual(await logical(pool),before);assert.equal((await pool.query('SELECT count(*)::int AS n FROM nf_preview.violations')).rows[0].n,1);
}));

test('custom constraints are not silently discarded by compact replacement',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row('1')]),{type:'all'});
 await pool.query("ALTER TABLE nf_preview.source_rows ADD CONSTRAINT custom_rule CHECK (source_id<>'blocked')");
 await assert.rejects(normalizeStorage(pool),/dependencies/);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname='custom_rule'")).rows[0].n,1);
}));
