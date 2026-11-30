import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {CONTROL_SCHEMA} from './admin-controls.mjs';
import {correctOwnerDisplayName} from './correct-owner-name.mjs';
async function fixture(run){const db=new PGlite();try{await db.exec(`CREATE TABLE "user"(id text,name text,email text,role text);CREATE TABLE admin_access_grants(email text,name text,accepted_at timestamptz,revoked_at timestamptz);${CONTROL_SCHEMA}
INSERT INTO "user" VALUES('tyler','Nauseated Face Owner','leiss.tyler@gmail.com','owner'),('other','Other','tyler.leiss@gmail.com','owner');INSERT INTO admin_access_grants VALUES('leiss.tyler@gmail.com','Nauseated Face Owner',now(),null);`);await run(db);}finally{await db.close();}}
test('correct only requested display names, preserve permissions, audit before values and allow idempotent rerun',()=>fixture(async db=>{
 const before=await db.query('SELECT accepted_at,revoked_at FROM admin_access_grants');
 assert.equal((await correctOwnerDisplayName(db)).changed,true);
 assert.equal((await db.query('SELECT name FROM "user" WHERE id=$1',['tyler'])).rows[0].name,'Tyler LEiss');
 assert.equal((await db.query('SELECT name FROM "user" WHERE id=$1',['other'])).rows[0].name,'Other');
 assert.equal((await db.query('SELECT role FROM "user" WHERE id=$1',['tyler'])).rows[0].role,'owner');
 assert.deepEqual((await db.query('SELECT accepted_at,revoked_at FROM admin_access_grants')).rows,before.rows);
 assert.equal((await correctOwnerDisplayName(db)).changed,false);
 assert.equal((await db.query('SELECT * FROM admin_control_runs')).rows.length,1);
}));
test('unexpected name aborts without overwriting or partial updates',()=>fixture(async db=>{
 await db.exec(`UPDATE "user" SET name='Custom Name' WHERE id='tyler'`);
 await assert.rejects(correctOwnerDisplayName(db),/Unexpected/);
 assert.equal((await db.query('SELECT name FROM admin_access_grants')).rows[0].name,'Nauseated Face Owner');
 assert.equal((await db.query('SELECT * FROM admin_control_runs')).rows.length,0);
}));
