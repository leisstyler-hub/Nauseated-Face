import {randomUUID} from 'node:crypto';

// A deletion remains in the audit, but not in the people list. A later explicit
// invitation restores visibility without erasing the earlier deletion history.
const latestAccessAction = alias => `(SELECT action FROM admin_control_runs r
  WHERE r.action IN ('admin-access-deleted','admin-access-revoked','admin-invitation') AND r.summary->>'email'=lower(${alias}.email)
  ORDER BY r.started_at DESC,r.id DESC LIMIT 1)`;

export async function currentAdministrator(client,actorId) {
  if (actorId.startsWith('neon:')) return (await client.query(`SELECT email FROM admin_access_grants
    WHERE neon_user_id=$1 AND revoked_at IS NULL AND accepted_at IS NOT NULL`,[actorId.slice(5)])).rows[0];
  return (await client.query(`SELECT email FROM "user" u WHERE id=$1 AND role='owner'
    AND NOT EXISTS(SELECT 1 FROM admin_access_grants g WHERE g.email=lower(u.email) AND g.accepted_at IS NOT NULL)`,[actorId])).rows[0];
}

export async function listAdministratorAccess(database) {
  const accounts = (await database.query(`SELECT id,name,email,CASE WHEN ${latestAccessAction('u')}='admin-access-revoked' THEN 'Revoked' ELSE role END AS role FROM "user" u WHERE role<>'removed'
    AND coalesce(${latestAccessAction('u')},'')<>'admin-access-deleted' ORDER BY email`)).rows;
  const grants = (await database.query(`SELECT email,name,accepted_at,expires_at,revoked_at FROM admin_access_grants g
    WHERE coalesce(${latestAccessAction('g')},'')<>'admin-access-deleted' ORDER BY invited_at DESC`)).rows;
  for (const grant of grants) {
    const role = grant.revoked_at ? 'Revoked' : grant.accepted_at ? 'Owner · Neon' : new Date(grant.expires_at) < new Date() ? 'Invitation expired' : 'Invitation pending · Owner';
    const existing = accounts.find(account => account.email.toLowerCase() === grant.email);
    if (existing) existing.role = role;
    else accounts.push({id:`invite:${grant.email}`,email:grant.email,name:grant.name,role});
  }
  return accounts;
}

export async function deleteAdministrator({database,actor,email,revoke=false}) {
  if (actor.role !== 'owner') return {status:401,body:{error:'Unauthorized'}};
  if (actor.email.toLowerCase() === email) return {status:409,body:{error:'You cannot delete your own administrator access.'}};
  const client = await database.connect();
  const stop = async(status,error) => {await client.query('ROLLBACK');return {status,body:{error}};};
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['nf-admin-access']);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`nf-invite:${email}`]);
    const current=await currentAdministrator(client,actor.id);
    if (!current || current.email.toLowerCase()!==actor.email.toLowerCase()) return await stop(403,'Your administrator access changed. Sign in again.');
    const active = (await client.query(`SELECT lower(u.email) AS email FROM "user" u WHERE role='owner'
      AND NOT EXISTS(SELECT 1 FROM admin_access_grants g WHERE g.email=lower(u.email) AND g.accepted_at IS NOT NULL)
      UNION SELECT email FROM admin_access_grants WHERE revoked_at IS NULL AND accepted_at IS NOT NULL`)).rows;
    if (!active.some(account => account.email === actor.email.toLowerCase())) return await stop(403,'Your administrator access changed. Sign in again.');
    if (active.some(account => account.email === email) && active.length <= 1) return await stop(409,'The last administrator cannot be deleted.');
    const people = await client.query(`SELECT name FROM "user" WHERE lower(email)=$1 AND role<>'removed'
      UNION ALL SELECT name FROM admin_access_grants WHERE email=$1 LIMIT 1`,[email]);
    if (!people.rows.length) return await stop(404,'Access entry not found.');
    await client.query(`UPDATE admin_access_grants SET revoked_at=coalesce(revoked_at,now()) WHERE email=$1`,[email]);
    await client.query(`DELETE FROM session WHERE "userId" IN (SELECT id FROM "user" WHERE lower(email)=$1)`,[email]);
    await client.query(`UPDATE "user" SET role=$2 WHERE lower(email)=$1`,[email,revoke?'revoked':'removed']);
    await client.query(`INSERT INTO admin_control_runs(id,actor_id,action,started_at,finished_at,status,summary)
      VALUES($1,$2,'${revoke?'admin-access-revoked':'admin-access-deleted'}',clock_timestamp(),clock_timestamp(),'success',$3)`,[randomUUID(),actor.id,JSON.stringify({email,name:people.rows[0].name})]);
    await client.query('COMMIT');
    return {status:200,body:revoke?{revoked:true}:{deleted:true}};
  } catch {
    await client.query('ROLLBACK');
    return {status:503,body:{error:'Unable to delete access. No changes were saved.'}};
  } finally {client.release();}
}

export async function deleteAccessRequest(request,session,remove) {
  const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if (session?.user?.role !== 'owner') return reply(401,{error:'Unauthorized'});
  if (!['DELETE','PATCH'].includes(request.method)) return reply(405,{error:'Method not allowed'});
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403,{error:'Invalid origin'});
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(400,{error:'Invalid request'});
    const raw=await request.text();if(raw.length>2048)return reply(400,{error:'Invalid request'});
    const body=JSON.parse(raw);
    if (Object.keys(body).length!==2 || typeof body.email!=='string' || body.email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.confirmation!==body.email) return reply(400,{error:'Confirm the email address to delete access.'});
    const result=await remove({actor:session.user,email:body.email.trim().toLowerCase(),...(request.method==='PATCH'?{revoke:true}:{})});
    return reply(result.status,result.body);
  } catch {return reply(503,{error:'Access deletion is temporarily unavailable.'});}
}
