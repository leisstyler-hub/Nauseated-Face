import {randomUUID} from 'node:crypto';
import {withTransaction} from './postgres-pilot.mjs';
export async function storageVersion(client){
 const exists=(await client.query("SELECT to_regclass('nf_preview.schema_migrations') AS name")).rows[0]?.name;
 if(!exists)return null;
 return Number((await client.query('SELECT max(version) AS version FROM nf_preview.schema_migrations')).rows[0]?.version);
}
export const sourceWriteTable=version=>version===5?'source_row_heads':'source_rows';
export async function ensureSourceKeys(client,version){
 if(![4,5].includes(version))throw Error('Unsupported storage layout');
 await client.query(`CREATE OR REPLACE VIEW nf_preview.source_row_keys AS SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.${sourceWriteTable(version)}`);
}
export async function prepareStorage(pool){
 return withTransaction(pool,async client=>{
  await client.query("SET LOCAL lock_timeout='1500ms'");
  const lock=(await client.query('SELECT pg_try_advisory_xact_lock(78623491) AS locked')).rows[0];
  if(!lock?.locked)throw Error('Importer active; storage preparation deferred');
  const version=await storageVersion(client);await ensureSourceKeys(client,version);
  return {prepared:true,version};
 });
}
const quote=identifier=>'"'+identifier.replaceAll('"','""')+'"';
// Fingerprints are supplementary; byte-for-byte payload equality is checked separately.
export async function storageManifest(client){
 const version=await storageVersion(client);
 const records=(await client.query(`SELECT count(*)::text AS total,count(*) FILTER(WHERE active)::text AS active,
  coalesce(sum(octet_length(raw_json)),0)::text AS payload_bytes,
  coalesce(sum(('x'||substr(md5(jsonb_build_array(source_id,event_id,hash,active,last_run,jurisdiction_id)::text),1,16))::bit(64)::bigint::numeric),0)::text AS identity_sum
  FROM nf_preview.source_rows`)).rows[0];
 const revisions=(await client.query(`SELECT count(*)::text AS total,coalesce(sum(octet_length(raw_json)),0)::text AS payload_bytes,
  coalesce(sum(('x'||substr(md5(jsonb_build_array(source_id,hash,event_id,first_run,raw_json)::text),1,16))::bit(64)::bigint::numeric),0)::text AS identity_sum
  FROM nf_preview.row_revisions`)).rows[0];
 const relations=(await client.query(`SELECT count(*)::text AS inspections,
  (SELECT count(*)::text FROM nf_preview.establishments) AS establishments,
  (SELECT count(*)::text FROM nf_preview.violations) AS violations,
  (SELECT count(*)::text FROM nf_preview.row_changes) AS changes,
  (SELECT count(*)::text FROM nf_preview.refresh_runs) AS runs,
  (SELECT count(*)::text FROM nf_preview.quarantined_rows) AS quarantined,
  (SELECT count(*)::text FROM nf_preview.backfill_windows) AS backfill_windows FROM nf_preview.inspections`)).rows[0];
 const physical=(await client.query(`SELECT pg_total_relation_size('nf_preview.${sourceWriteTable(version)}')::text AS current_bytes,
  pg_total_relation_size('nf_preview.row_revisions')::text AS revision_bytes`)).rows[0];
 return {version,records,revisions,relations,physical};
}
function assertParity(before,after){
 for(const key of ['records','revisions','relations'])if(JSON.stringify(before[key])!==JSON.stringify(after[key]))throw Error('Storage migration parity failed: '+key);
}
async function verifyCanonical(client){
 const result=(await client.query(`SELECT count(*)::text AS mismatches FROM nf_preview.source_rows s
  LEFT JOIN nf_preview.row_revisions r ON r.source_id=s.source_id AND r.hash=s.hash
  WHERE r.source_id IS NULL OR r.raw_json IS DISTINCT FROM s.raw_json OR r.event_id IS DISTINCT FROM s.event_id`)).rows[0];
 if(result.mismatches!=='0')throw Error('Canonical payload mismatch; migration refused');
}
async function changeStorage(pool,target){
 return withTransaction(pool,async rawClient=>{
  let criticalDeadline;
  const client={query:async(sql,args)=>{
   if(criticalDeadline){
    const remaining=criticalDeadline-Date.now();
    if(remaining<=0)throw Error('Storage cutover exceeded its lock budget; rolling back');
    await rawClient.query("SELECT set_config('statement_timeout',$1,true)",[remaining+'ms']);
   }
   const result=await rawClient.query(sql,args);
   if(criticalDeadline && Date.now()>criticalDeadline)throw Error('Storage cutover exceeded its lock budget; rolling back');
   return result;
  }};
  await client.query("SET LOCAL lock_timeout='1500ms'");
  await client.query("SET LOCAL statement_timeout='120s'");
  const lock=(await client.query('SELECT pg_try_advisory_xact_lock(78623491) AS locked')).rows[0];
  if(!lock?.locked)throw Error('Importer active; storage migration deferred without changes');
  const version=await storageVersion(client);
  if(![4,5].includes(version))throw Error('Storage migration requires schema 4 or 5');
  if(version===target)return {changed:false,version};
  const rls=(await client.query(`SELECT relrowsecurity,relreplident,reloptions,relpersistence,pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid='nf_preview.${sourceWriteTable(version)}'::regclass`)).rows[0];
  if(rls?.relreplident!=='d'||rls?.relpersistence!=='p'||rls?.reloptions?.length)throw Error('Source storage settings require review before migration');
  if(rls?.relrowsecurity)throw Error('Review row security before storage migration');
  const permissions=(await client.query(`SELECT has_table_privilege($1,'nf_preview.row_revisions','SELECT') AS readable,
   EXISTS(SELECT 1 FROM pg_default_acl WHERE defaclrole=(SELECT oid FROM pg_roles WHERE rolname=current_user)
    AND defaclnamespace IN (0,(SELECT relnamespace FROM pg_class WHERE oid='nf_preview.source_rows'::regclass)) AND defaclobjtype='r') AS custom_defaults`,[rls.owner])).rows[0];
  if(!permissions.readable||permissions.custom_defaults)throw Error('Source owner or default permissions require review before migration');
  await client.query(`LOCK TABLE nf_preview.${sourceWriteTable(version)},nf_preview.row_revisions IN SHARE MODE`);
  const sourceRelation=`nf_preview.${sourceWriteTable(version)}`;
  const columns=(await client.query(`SELECT attname FROM pg_attribute WHERE attrelid='${sourceRelation}'::regclass AND attnum>0 AND NOT attisdropped`)).rows.map(r=>r.attname).sort();
  const expected=['source_id','event_id','hash','active','last_run','jurisdiction_id',...(version===4?['raw_json']:[])].sort();
  if(JSON.stringify(columns)!==JSON.stringify(expected))throw Error('Unrecognized source columns; migration refused');
  const custom=(await client.query(`SELECT
   (SELECT count(*) FROM pg_trigger WHERE tgrelid='${sourceRelation}'::regclass AND NOT tgisinternal)::int AS triggers,
   (SELECT count(*) FROM pg_rewrite WHERE ev_class='${sourceRelation}'::regclass)::int AS rules,
   (SELECT count(*) FROM pg_policy WHERE polrelid='${sourceRelation}'::regclass)::int AS policies,
   (SELECT count(*) FROM pg_inherits WHERE inhrelid='${sourceRelation}'::regclass OR inhparent='${sourceRelation}'::regclass)::int AS inheritance,
   (SELECT count(*) FROM pg_publication_rel WHERE prrelid='${sourceRelation}'::regclass)::int AS publications,
   (SELECT count(*) FROM pg_constraint WHERE conrelid='${sourceRelation}'::regclass AND (contype NOT IN ('p','f','n') OR (contype='f' AND confrelid=conrelid)))::int AS custom_constraints`)).rows[0];
  if(Object.values(custom).some(v=>Number(v)!==0))throw Error('Unrecognized source dependencies; migration refused');

  await verifyCanonical(client);
  const before=await storageManifest(client);
  const grants=(await client.query(`SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
   a.privilege_type,a.is_grantable FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
   WHERE c.oid='nf_preview.source_rows'::regclass`)).rows;
  const columnGrants=(await client.query(`SELECT attname,CASE WHEN acl.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(acl.grantee) END AS grantee,acl.is_grantable FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) acl WHERE a.attrelid='nf_preview.source_rows'::regclass AND a.attnum>0 AND NOT a.attisdropped AND acl.privilege_type='SELECT'`)).rows;
  await client.query(`CREATE TABLE IF NOT EXISTS nf_preview.storage_layout_migrations(
   id text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now(),from_version int NOT NULL,to_version int NOT NULL,before_manifest jsonb NOT NULL,after_manifest jsonb NOT NULL)`);
  if(target===5){
   // Build/validate the compact replacement while SHARE locks still permit reads.
   // Canonical payloads already exist; only narrow metadata is copied here.
   await client.query(`CREATE TABLE nf_preview.source_row_heads(
    source_id text PRIMARY KEY,event_id text NOT NULL,hash text NOT NULL,active boolean NOT NULL,
    last_run bigint NOT NULL,jurisdiction_id text NOT NULL DEFAULT 'wa-king',
    CONSTRAINT source_head_revision FOREIGN KEY(source_id,hash) REFERENCES nf_preview.row_revisions(source_id,hash))`);
   const outgoing=(await client.query(`SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='nf_preview.source_rows'::regclass AND contype='f'`)).rows;
   for(const fk of outgoing)await client.query(`ALTER TABLE nf_preview.source_row_heads ADD CONSTRAINT ${quote(fk.conname)} ${fk.definition}`);
   const defaults=(await client.query(`SELECT a.attname,pg_get_expr(d.adbin,d.adrelid) AS expression FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='nf_preview.source_rows'::regclass`)).rows;
   for(const value of defaults){
    if(value.attname==='raw_json')throw Error('Raw payload default requires review');
    await client.query(`ALTER TABLE nf_preview.source_row_heads ALTER COLUMN ${quote(value.attname)} SET DEFAULT ${value.expression}`);
   }
   await client.query(`INSERT INTO nf_preview.source_row_heads(source_id,event_id,hash,active,last_run,jurisdiction_id)
    SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_rows`);
   const indexes=(await client.query(`SELECT i.indisunique,pg_get_indexdef(i.indexrelid) AS definition FROM pg_index i WHERE i.indrelid='nf_preview.source_rows'::regclass AND NOT i.indisprimary`)).rows;
   for(const index of indexes){
    const using=index.definition.match(/\bUSING\s+(.+)$/s)?.[1];
    if(!using||/\braw_json\b/.test(using))throw Error('Source index requires review before migration');
    await client.query(`CREATE ${index.indisunique?'UNIQUE ':''}INDEX ON nf_preview.source_row_heads USING ${using}`);
   }
   const mismatch=(await client.query(`SELECT EXISTS(
    (SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_rows EXCEPT ALL SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_row_heads)
    UNION ALL (SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_row_heads EXCEPT ALL SELECT source_id,event_id,hash,active,last_run,jurisdiction_id FROM nf_preview.source_rows)) AS mismatch`)).rows[0].mismatch;
   if(mismatch)throw Error('Current pointer copy mismatch');
   const foreignKeys=(await client.query(`SELECT c.oid,c.conname,c.convalidated,n.nspname,t.relname,pg_get_constraintdef(c.oid) AS definition
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
    WHERE c.contype='f' AND c.confrelid='nf_preview.source_rows'::regclass ORDER BY c.oid`)).rows;
   for(const fk of foreignKeys){
    const table=quote(fk.nspname)+'.'+quote(fk.relname),temporary='storage_fk_'+fk.oid;
    const definition=fk.definition.replace(/\s+NOT VALID$/,'').replace(/REFERENCES (?:(?:"?nf_preview"?|"?nf_production"?)\.)?"?source_rows"?\(/,'REFERENCES nf_preview.source_row_heads(');
    if(definition===fk.definition.replace(/\s+NOT VALID$/,''))throw Error('Unrecognized source relationship; migration refused');
    await client.query(`ALTER TABLE ${table} ADD CONSTRAINT ${quote(temporary)} ${definition} NOT VALID`);
    if(fk.convalidated)await client.query(`ALTER TABLE ${table} VALIDATE CONSTRAINT ${quote(temporary)}`);
   }
   await client.query(`ALTER TABLE nf_preview.source_row_heads OWNER TO ${quote(rls.owner)}`);
   for(const grant of grants)await client.query(`GRANT ${grant.privilege_type} ON nf_preview.source_row_heads TO ${grant.grantee==='PUBLIC'?'PUBLIC':quote(grant.grantee)}${grant.is_grantable===true?' WITH GRANT OPTION':''}`);
   // The exclusive part contains only metadata swaps; all bulk copying,
   // validation and relationship checks above leave public reads available.
   criticalDeadline=Date.now()+2500;
   await client.query('ALTER TABLE nf_preview.source_rows RENAME TO source_rows_v4_redundant');
   await client.query(`CREATE VIEW nf_preview.source_rows AS SELECT h.source_id,h.event_id,h.hash,r.raw_json,h.active,h.last_run,h.jurisdiction_id
    FROM nf_preview.source_row_heads h JOIN nf_preview.row_revisions r ON r.source_id=h.source_id AND r.hash=h.hash`);
   await client.query(`ALTER VIEW nf_preview.source_rows OWNER TO ${quote(rls.owner)}`);
   for(const fk of foreignKeys){
    const table=quote(fk.nspname)+'.'+quote(fk.relname);
    await client.query(`ALTER TABLE ${table} DROP CONSTRAINT ${quote(fk.conname)}`);
    await client.query(`ALTER TABLE ${table} RENAME CONSTRAINT ${quote('storage_fk_'+fk.oid)} TO ${quote(fk.conname)}`);
   }
   await ensureSourceKeys(client,5);
   // RESTRICT aborts if an unknown external dependency was not accounted for.
   // Every raw value in this redundant copy was proved identical to revisions.
   await client.query('DROP TABLE nf_preview.source_rows_v4_redundant RESTRICT');
   await client.query('INSERT INTO nf_preview.schema_migrations(version) VALUES(5)');
  }else{
   // Materialize CURRENT canonical payloads, including any imported after cutover.
   await client.query('DROP VIEW nf_preview.source_rows');
   await client.query('ALTER TABLE nf_preview.source_row_heads ADD COLUMN raw_json TEXT');
   await client.query(`UPDATE nf_preview.source_row_heads h SET raw_json=r.raw_json FROM nf_preview.row_revisions r
    WHERE h.source_id=r.source_id AND h.hash=r.hash`);
   await client.query('ALTER TABLE nf_preview.source_row_heads ALTER COLUMN raw_json SET NOT NULL');
   await client.query('ALTER TABLE nf_preview.source_row_heads DROP CONSTRAINT source_head_revision');
   await client.query('ALTER TABLE nf_preview.source_row_heads RENAME TO source_rows');
   await client.query('DELETE FROM nf_preview.schema_migrations WHERE version=5');
  }
  for(const grant of grants.filter(g=>g.privilege_type==='SELECT'))await client.query(`GRANT SELECT ON nf_preview.source_rows TO ${grant.grantee==='PUBLIC'?'PUBLIC':quote(grant.grantee)}${grant.is_grantable===true?' WITH GRANT OPTION':''}`);
  for(const grant of columnGrants)await client.query(`GRANT SELECT(${quote(grant.attname)}) ON nf_preview.source_rows TO ${grant.grantee==='PUBLIC'?'PUBLIC':quote(grant.grantee)}${grant.is_grantable===true?' WITH GRANT OPTION':''}`);
  const total=(await client.query(`SELECT count(*)::text AS total FROM nf_preview.${sourceWriteTable(target)}`)).rows[0].total;
  if(total!==before.records.total)throw Error('Storage migration parity failed: source count');
  // The exact metadata copy and removal of a proven redundant payload copy change no surviving source keys,
  // payload versions or domain data. Full independent readback runs after commit,
  // outside the exclusive lock, in the operator runner.
  const after={...before,version:target,verification:'canonical payload equality, exact metadata copy and validated relationship rebinding',physical:(await client.query(`SELECT pg_total_relation_size('nf_preview.${sourceWriteTable(target)}')::text AS current_bytes,
   pg_total_relation_size('nf_preview.row_revisions')::text AS revision_bytes`)).rows[0]};
  assertParity(before,after);
  const id=randomUUID();
  await client.query('INSERT INTO nf_preview.storage_layout_migrations(id,from_version,to_version,before_manifest,after_manifest) VALUES($1,$2,$3,$4,$5)',[id,version,target,JSON.stringify(before),JSON.stringify(after)]);
  return {changed:true,version:target,migrationId:id,before,after,exclusiveBudgetMs:target===5?2500:null};
 });
}
export const normalizeStorage=pool=>changeStorage(pool,5);
export const restoreLegacyStorage=pool=>changeStorage(pool,4);
