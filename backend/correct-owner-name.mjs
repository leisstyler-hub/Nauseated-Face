import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {directPilotUrl} from './postgres-store.mjs';
const email='leiss.tyler@gmail.com',name='Tyler LEiss';
// One-time operator utility, never called by application requests or normal builds.
export async function correctOwnerDisplayName(client){
 await client.query('BEGIN');
 try{
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['nf-admin-access']);
  const users=(await client.query('SELECT id,email,name,role FROM "user" WHERE lower(email)=$1 FOR UPDATE',[email])).rows;
  const grants=(await client.query('SELECT email,name FROM admin_access_grants WHERE email=$1 FOR UPDATE',[email])).rows;
  const all=[...users,...grants];
  if(!all.length||users.length>1||grants.length>1)throw Error('Unexpected account count; no changes saved');
  if(all.some(row=>!['Nauseated Face Owner',name].includes(row.name)))throw Error('Unexpected existing name; no changes saved');
  const changed=all.some(row=>row.name!==name);
  if(changed){
   await client.query(`INSERT INTO admin_control_runs(id,actor_id,action,status,finished_at,summary) VALUES($1,$2,'admin-name-corrected','success',now(),$3)`,[randomUUID(),'operator:Gaia',JSON.stringify({email,name,before:{users,grants},requestEvent:'97db1e10c20bf6e879a12f75bab2a70a7ac2a3ad6b2b783b3a53d5f68ce80e6b'})]);
   await client.query('UPDATE "user" SET name=$2 WHERE lower(email)=$1',[email,name]);
   await client.query('UPDATE admin_access_grants SET name=$2 WHERE email=$1',[email,name]);
  }
  const after=(await client.query('SELECT name FROM "user" WHERE lower(email)=$1 UNION ALL SELECT name FROM admin_access_grants WHERE email=$1',[email])).rows;
  if(after.length!==all.length||after.some(row=>row.name!==name))throw Error('Name readback failed');
  await client.query('COMMIT');
  return {email,name,changed,matchedRecords:all.length};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.VERCEL_ENV!=='production'||!process.argv.includes('--apply-request-97db1e10'))throw Error('Explicit production correction required');
 const client=new pg.Client({connectionString:directPilotUrl(process.env),options:'-c search_path=nf_admin_production',connectionTimeoutMillis:10000});
 try{await client.connect();console.log(JSON.stringify(await correctOwnerDisplayName(client)));}catch{console.error('Owner name correction failed; inspect the account through authorized controls.');process.exitCode=1;}finally{await client.end();}
}
