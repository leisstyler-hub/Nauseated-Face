import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {PostgresStore,importPostgres} from './postgres-store.mjs';
import {normalizeStorage,restoreLegacyStorage} from './normalized-storage.mjs';
import {productionPool} from './production.mjs';
import {GUEST_SCHEMA,GuestStore} from './guests.mjs';
import {captureBackfillBackup} from './backfill-backup.mjs';
import {sourceExportResponse} from './source-export.mjs';
import {runStorageMigration} from './storage-migration-run.mjs';
async function fixture(run){const db=new PGlite();const c={query:(sql,args)=>args?db.query(sql,args):db.exec(sql).then(r=>r.at(-1)),release(){}};const pool=productionPool({...c,connect:async()=>c,end:async()=>{}});const store=new PostgresStore(pool);try{await store.migrate();await run({db,pool,store});}finally{await db.close();}}
const row={':id':'1',business_id:'00001.00',inspection_serial_num:'00002.10',inspection_date:'2026-11-01',name:'Exact Business',address:'10 Example Street',city:'Seattle',inspection_score:'05.00',':original':{score:'05.00',official_id:'00001.00'}};
const source=rows=>({snapshot:async scope=>({scope,rows,revision:'fixture',urls:[]})});

test('production operator prepares, applies and recovers with independent committed readback',()=>fixture(async({store})=>{
 await importPostgres(store,source([row]),{type:'all'});
 const execute=action=>runStorageMigration({store,servingSha:'a'.repeat(40),action,verifyServing:async()=>true});
 assert.equal((await execute('prepare')).prepared,true);
 const normalized=await execute('apply');assert.equal(normalized.readback.version,5);assert.equal(normalized.independentReadback,true);
 assert.deepEqual(normalized.readback.records,normalized.before.records);
 await importPostgres(store,source([{...row,inspection_score:'10.00'}]),{type:'all'});
 const recovered=await execute('recover');assert.equal(recovered.readback.version,4);assert.deepEqual(recovered.before.revisions,recovered.readback.revisions);
}));
test('guest saved links, admin sentinel, source switches and existing backups survive normalization and a fresh import',()=>fixture(async({db,pool,store})=>{
 await importPostgres(store,source([row]),{type:'all'});
 await db.exec(GUEST_SCHEMA);await db.exec("CREATE SCHEMA nf_admin_production;CREATE TABLE nf_admin_production.sentinel(value text);INSERT INTO nf_admin_production.sentinel VALUES('unchanged')");
 const guest=new GuestStore(db);await guest.profile('guest',{displayName:'Guest',homeCity:'Seattle',sort:'name',emailAlerts:false});
 await guest.save('guest',{jurisdictionId:'wa-king',officialId:row.business_id,favorite:true,watch:true});
 const before=await guest.dashboard('guest');const [location]=await store.searchEstablishments({q:'Exact Business'});
 await captureBackfillBackup(store,'prior','wa-king');const backup=(await pool.query('SELECT * FROM nf_preview.backfill_backup_rows')).rows;
 await normalizeStorage(pool);assert.deepEqual(await guest.dashboard('guest'),before);
 await importPostgres(store,source([{...row,inspection_score:'10.00'}]),{type:'all'});
 assert.equal((await guest.dashboard('guest')).saved.length,1);assert.equal((await store.establishmentBySlug('WA',location.slug)).id,location.id);
 assert.deepEqual((await pool.query('SELECT * FROM nf_preview.backfill_backup_rows')).rows,backup);
 assert.equal((await db.query('SELECT value FROM nf_admin_production.sentinel')).rows[0].value,'unchanged');
 await store.setJurisdictionEnabled('wa-king',false);assert.equal((await guest.dashboard('guest')).saved[0].available,false);
 await restoreLegacyStorage(pool);assert.equal((await guest.dashboard('guest')).saved[0].available,false);
}));
test('licensed export and original literal strings remain intact through the compatibility view',()=>fixture(async({pool,store})=>{
 await importPostgres(store,source([row]),{type:'all'},'ca-marin');
 await pool.query("UPDATE nf_preview.jurisdictions SET enabled=true,coverage_status='limited' WHERE id='ca-marin'");
 await normalizeStorage(pool);
 const response=await sourceExportResponse(store,'ca-marin');assert.equal(response.status,200);
 const records=(await response.text()).trim().split('\n').map(JSON.parse);assert.equal(records[1].row[':original'].score,'05.00');assert.equal(records[1].row.business_id,'00001.00');
}));
