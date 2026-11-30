import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {resetAdministratorPassword} from './admin-reset.mjs';
import {ACCESS_SCHEMA} from './admin-neon.mjs';

async function fixture(run) {
  const db = new PGlite();
  try {
    await db.exec(`CREATE SCHEMA neon_auth;
      CREATE TABLE neon_auth."user"(id text PRIMARY KEY,email text,"emailVerified" boolean DEFAULT false,"updatedAt" timestamptz);
      CREATE TABLE neon_auth.verification(identifier text PRIMARY KEY,value text,"expiresAt" timestamptz);
      CREATE TABLE "user"(id text,email text,role text);
      ${ACCESS_SCHEMA}
      INSERT INTO neon_auth."user"(id,email) VALUES('provider-one','invited@example.test');
      INSERT INTO neon_auth.verification VALUES('reset-password:valid-token','provider-one',now()+interval '1 hour');
      INSERT INTO admin_access_grants(email,name,invited_by) VALUES('invited@example.test','Invited','owner');`);
    const database = {query:(sql,args)=>db.query(sql,args)};
    await run(db,database);
  } finally {await db.close();}
}
const request = (token='valid-token',origin='https://example.test') => new Request('https://example.test/api/auth/neon/reset-password', {
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({token,newPassword:'long-example-password'})
});

test('successful provider reset verifies only its eligible identity; replay fails',()=>fixture(async(db,database)=>{
  let forwarded=0;
  const forward=async()=>{forwarded++;await db.exec('DELETE FROM neon_auth.verification');return Response.json({status:true});};
  assert.equal((await resetAdministratorPassword({request:request(),database,forward})).status,200);
  assert.equal((await db.query('SELECT "emailVerified" FROM neon_auth."user"')).rows[0].emailVerified,true);
  assert.equal((await db.query('SELECT accepted_at FROM admin_access_grants')).rows[0].accepted_at,null);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward})).status,400);
  assert.equal(forwarded,1);
}));

test('invalid, expired, revoked and differently pinned reset identities cannot verify',()=>fixture(async(db,database)=>{
  const forward=async()=>{assert.fail('must not forward');};
  assert.equal((await resetAdministratorPassword({request:request('wrong'),database,forward})).status,400);
  await db.exec(`UPDATE neon_auth.verification SET "expiresAt"=now()-interval '1 hour'`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward})).status,400);
  await db.exec(`UPDATE neon_auth.verification SET "expiresAt"=now()+interval '1 hour'; UPDATE admin_access_grants SET revoked_at=now()`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward})).status,400);
  await db.exec(`UPDATE admin_access_grants SET revoked_at=null,neon_user_id='another-provider'`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward})).status,400);
  assert.equal((await db.query('SELECT "emailVerified" FROM neon_auth."user"')).rows[0].emailVerified,false);
}));

test('provider rejection or non-success payload never verifies email',()=>fixture(async(db,database)=>{
  for(const response of [Response.json({error:'invalid'},{status:400}),Response.json({status:false})]) {
    await resetAdministratorPassword({request:request(),database,forward:async()=>response});
    assert.equal((await db.query('SELECT "emailVerified" FROM neon_auth."user"')).rows[0].emailVerified,false);
  }
}));

test('expired invitations fail while accepted invitations and eligible legacy owners can reset',()=>fixture(async(db,database)=>{
  await db.exec(`UPDATE admin_access_grants SET expires_at=now()-interval '1 day'`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward:async()=>assert.fail()})).status,400);
  await db.exec(`UPDATE admin_access_grants SET accepted_at=now(),neon_user_id='provider-one'`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward:async()=>Response.json({status:true})})).status,200);
  await db.exec(`UPDATE neon_auth."user" SET "emailVerified"=false; DELETE FROM admin_access_grants;
    INSERT INTO "user" VALUES('legacy','invited@example.test','owner')`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward:async()=>Response.json({status:true})})).status,200);
  await db.exec(`INSERT INTO admin_access_grants(email,name,invited_by,revoked_at) VALUES('invited@example.test','Invited','owner',now())`);
  assert.equal((await resetAdministratorPassword({request:request(),database,forward:async()=>assert.fail()})).status,400);
}));

test('reset does not verify a changed email or grant public signup access',()=>fixture(async(db,database)=>{
  const response=await resetAdministratorPassword({request:request(),database,forward:async()=>{
    await db.exec(`UPDATE neon_auth."user" SET email='changed@example.test'`);return Response.json({status:true});
  }});
  assert.equal(response.status,503);
  assert.equal((await db.query('SELECT "emailVerified" FROM neon_auth."user"')).rows[0].emailVerified,false);
  await db.exec('DELETE FROM admin_access_grants');
  assert.equal((await resetAdministratorPassword({request:request(),database,forward:async()=>assert.fail()})).status,400);
}));

test('reset rejects cross-origin requests before reading tokens',async()=>{
  const response=await resetAdministratorPassword({request:request('valid-token','https://evil.test'),database:{query:()=>assert.fail()},forward:()=>assert.fail()});
  assert.equal(response.status,403);
});
