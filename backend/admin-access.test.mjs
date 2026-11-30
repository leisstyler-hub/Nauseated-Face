import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {ACCESS_SCHEMA,authorizedNeonSession,inviteAdministrator} from './admin-neon.mjs';
import {CONTROL_SCHEMA} from './admin-controls.mjs';
import {getMigrations} from 'better-auth/db/migration';
import {createAdminAuth,ownerSession} from './admin-auth.mjs';
import {deleteAdministrator,deleteAccessRequest,listAdministratorAccess} from './admin-access.mjs';
async function fixture(run){
 const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE "user"(id text PRIMARY KEY,name text,email text,role text);
   CREATE TABLE session(id text,"userId" text);
   ${ACCESS_SCHEMA} ${CONTROL_SCHEMA}
   INSERT INTO "user" VALUES('owner','Owner','owner@example.test','owner'),('target','Target','target@example.test','owner');
   INSERT INTO session VALUES('target-session','target');
   INSERT INTO admin_access_grants(email,name,invited_by,neon_user_id,accepted_at) VALUES('target@example.test','Target','owner','neon-target',now());`);
  const client={query:(sql,args)=>db.query(sql,args),release(){}};
  await run(db,{query:client.query,connect:async()=>client});
 }finally{await db.close();}
}
const actor={id:'owner',email:'owner@example.test',role:'owner'};
test('delete removes legacy sessions and list entry, blocks Neon, preserves audit and permits explicit reinvite',()=>fixture(async(db,database)=>{
 const values={database,actor,email:'target@example.test'};
 assert.equal((await deleteAdministrator(values)).status,200);
 assert.equal((await db.query('SELECT role FROM "user" WHERE id=$1',['target'])).rows[0].role,'removed');
 assert.equal((await db.query('SELECT * FROM session')).rows.length,0);
 assert.equal((await listAdministratorAccess(database)).some(a=>a.email==='target@example.test'),false);
 assert.equal(await authorizedNeonSession(database,{user:{id:'neon-target',email:'target@example.test',emailVerified:true}}),null);
 assert.equal((await db.query("SELECT * FROM admin_control_runs WHERE action='admin-access-deleted'")).rows.length,1);
 await db.exec("UPDATE admin_access_grants SET last_sent_at=null");
 assert.equal((await inviteAdministrator({database,actor:actor.id,email:values.email,name:'Target Again',origin:'https://example.test',baseURL:'https://provider.test',send:async()=>{}})).status,200);
 assert.equal((await listAdministratorAccess(database)).filter(a=>a.email===values.email).length,1);
 assert.equal((await db.query("SELECT count(*)::int n FROM admin_control_runs WHERE action='admin-access-deleted'")).rows[0].n,1);
}));
test('self deletion and deletion of last active owner are rejected',()=>fixture(async(db,database)=>{
 assert.equal((await deleteAdministrator({database,actor,email:actor.email})).status,409);
 await db.exec(`UPDATE "user" SET role='removed' WHERE id='owner'`);
 assert.equal((await deleteAdministrator({database,actor,email:'target@example.test'})).status,403);
 assert.equal((await db.query('SELECT * FROM session')).rows.length,1);
}));
test('pending and expired invitations can be deleted without changing other people',()=>fixture(async(db,database)=>{
 await db.exec(`INSERT INTO admin_access_grants(email,name,invited_by,expires_at) VALUES('pending@example.test','Pending','owner',now()-interval '1 day')`);
 assert.equal((await deleteAdministrator({database,actor,email:'pending@example.test'})).status,200);
 assert.equal((await listAdministratorAccess(database)).some(a=>a.email==='pending@example.test'),false);
 assert.equal((await listAdministratorAccess(database)).some(a=>a.email===actor.email),true);
 assert.equal((await deleteAdministrator({database,actor,email:'missing@example.test'})).status,404);
}));
test('deletion API requires owner, same origin and explicit email confirmation',async()=>{
 const request=(origin='https://example.test',confirmation='target@example.test')=>new Request('https://example.test/api/admin/access',{method:'DELETE',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'target@example.test',confirmation})});
 const remove=()=>assert.fail('must not mutate');
 assert.equal((await deleteAccessRequest(request(),null,remove)).status,401);
 assert.equal((await deleteAccessRequest(request('https://evil.test'),{user:actor},remove)).status,403);
 assert.equal((await deleteAccessRequest(request(undefined,'wrong'),{user:actor},remove)).status,400);
});

test('a deleted actor cannot restore access using a previously authorized invitation',()=>fixture(async(db,database)=>{
 await deleteAdministrator({database,actor,email:'target@example.test'});
 let sent=false;
 const result=await inviteAdministrator({database,actor:'target',email:'target@example.test',name:'Target',origin:'https://example.test',baseURL:'https://provider.test',send:async()=>{sent=true;}});
 assert.equal(result.status,403);assert.equal(sent,false);
 assert.equal((await listAdministratorAccess(database)).some(a=>a.email==='target@example.test'),false);
}));

test('failed audit insertion rolls back roles, grant revocation and session deletion',()=>fixture(async(db,database)=>{
 const original=database.connect;
 database.connect=async()=>{const client=await original();return {...client,query:async(sql,args)=>{
  if(sql.includes("VALUES($1,$2,'admin-access-deleted'"))throw Error('audit unavailable');
  return client.query(sql,args);
 }};};
 assert.equal((await deleteAdministrator({database,actor,email:'target@example.test'})).status,503);
 assert.equal((await db.query('SELECT role FROM "user" WHERE id=$1',['target'])).rows[0].role,'owner');
 assert.equal((await db.query('SELECT revoked_at FROM admin_access_grants')).rows[0].revoked_at,null);
 assert.equal((await db.query('SELECT * FROM session')).rows.length,1);
}));

test('deletion audit orders after an invitation committed after deletion transaction began',()=>fixture(async(db,database)=>{
 const original=database.connect;
 database.connect=async()=>{const client=await original();return {...client,query:async(sql,args)=>{
  const result=await client.query(sql,args);
  if(sql==='BEGIN'){
   await new Promise(resolve=>setTimeout(resolve,25));
   await client.query(`INSERT INTO admin_control_runs(id,actor_id,action,started_at,status,summary)
    VALUES('prior-invite','owner','admin-invitation',clock_timestamp(),'success','{"email":"target@example.test"}')`);
   await new Promise(resolve=>setTimeout(resolve,25));
  }
  return result;
 }};};
 assert.equal((await deleteAdministrator({database,actor,email:'target@example.test'})).status,200);
 assert.equal((await listAdministratorAccess(database)).some(a=>a.email==='target@example.test'),false);
}));

test('deletion invalidates a real legacy owner session using the generated auth schema',async()=>{
 const db=new PGlite();
 const client={query:async(sql,args)=>{const result=await db.query(sql,args);return {...result,rowCount:result.affectedRows};},release(){}};
 const database={...client,connect:async()=>client,end:async()=>{}};
 try{
  const auth=createAdminAuth({database,secret:'synthetic-test-secret-of-at-least-32-bytes',baseURL:'http://localhost:3000',provision:true});
  await(await getMigrations(auth.options)).runMigrations();await db.exec(`${ACCESS_SCHEMA} ${CONTROL_SCHEMA}`);
  const owner=(await auth.api.signUpEmail({body:{name:'Owner',email:'owner@example.test',password:'synthetic-password-123456'}})).user;
  const target=(await auth.api.signUpEmail({body:{name:'Target',email:'target@example.test',password:'synthetic-password-123456'}})).user;
  await db.exec(`UPDATE "user" SET role='owner'`);
  const login=await auth.api.signInEmail({body:{email:target.email,password:'synthetic-password-123456'},asResponse:true});
  const headers=new Headers({cookie:login.headers.get('set-cookie').split(';')[0]});
  assert.equal((await ownerSession(auth,headers)).user.id,target.id);
  assert.equal((await deleteAdministrator({database,actor:{...owner,role:'owner'},email:target.email})).status,200);
  assert.equal(await ownerSession(auth,headers),null);
 }finally{await db.close();}
});

test('revoke denies access and sessions but keeps a visible person who can explicitly be invited again',()=>fixture(async(db,database)=>{
 const result=await deleteAdministrator({database,actor,email:'target@example.test',revoke:true});
 assert.equal(result.status,200);assert.equal(result.body.revoked,true);
 const person=(await listAdministratorAccess(database)).find(a=>a.email==='target@example.test');
 assert.equal(person?.role,'Revoked');
 assert.equal((await db.query('SELECT * FROM session')).rows.length,0);
 assert.equal(await authorizedNeonSession(database,{user:{id:'neon-target',email:'target@example.test',emailVerified:true}}),null);
 await db.exec('UPDATE admin_access_grants SET last_sent_at=null');
 assert.equal((await inviteAdministrator({database,actor:actor.id,email:'target@example.test',name:'Target',origin:'https://example.test',baseURL:'https://provider.test',send:async()=>{}})).status,200);
 assert.match((await listAdministratorAccess(database)).find(a=>a.email==='target@example.test').role,/pending/);
}));

test('PATCH revocation requires owner, origin and selected-person confirmation',async()=>{
 const request=origin=>new Request('https://example.test/api/admin/access',{method:'PATCH',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'target@example.test',confirmation:'target@example.test'})});
 assert.equal((await deleteAccessRequest(request('https://evil.test'),{user:actor},()=>assert.fail())).status,403);
 const response=await deleteAccessRequest(request('https://example.test'),{user:actor},async values=>{assert.equal(values.revoke,true);return {status:200,body:{revoked:true}};});
 assert.equal(response.status,200);
});
