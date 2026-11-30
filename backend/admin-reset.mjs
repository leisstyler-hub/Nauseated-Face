// A successful reset proves possession of the link delivered to this exact inbox.
// Never infer proof from a browser-supplied email or from merely opening the link.
export async function resetAdministratorPassword({ request, database, forward }) {
  const reply = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return reply(405, 'Method not allowed');
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403, 'Invalid origin');
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(400, 'Invalid request');
    const raw = await request.clone().text();
    if (raw.length > 2048) return reply(400, 'Invalid request');
    const body = JSON.parse(raw);
    if (Object.keys(body).some(key => !['token', 'newPassword'].includes(key)) ||
      typeof body.token !== 'string' || !body.token || body.token.length > 512 ||
      typeof body.newPassword !== 'string' || body.newPassword.length < 16 || body.newPassword.length > 128) return reply(400, 'Invalid reset link or password');
    const proof = await database.query(`SELECT u.id,u.email FROM neon_auth.verification v
      JOIN neon_auth."user" u ON u.id::text=v.value
      WHERE v.identifier=$1 AND v."expiresAt">now()
      AND (EXISTS(SELECT 1 FROM admin_access_grants g WHERE g.email=lower(u.email)
        AND g.revoked_at IS NULL AND (g.accepted_at IS NOT NULL OR g.expires_at>now())
        AND (g.neon_user_id IS NULL OR g.neon_user_id=u.id::text))
      OR EXISTS(SELECT 1 FROM "user" legacy WHERE lower(legacy.email)=lower(u.email) AND legacy.role='owner'
        AND NOT EXISTS(SELECT 1 FROM admin_access_grants g WHERE g.email=lower(u.email))))`, [`reset-password:${body.token}`]);
    if (proof.rows.length !== 1) return reply(400, 'This setup link is invalid or expired. Request a new password link.');
    const identity = proof.rows[0];
    const response = await forward();
    if (!response.ok) return response;
    if ((await response.clone().json()).status !== true) return reply(503, 'Password setup could not be confirmed. Request a new link.');
    // The provider validates and consumes the reset token. Only then record mailbox proof.
    const verified = await database.query(`UPDATE neon_auth."user" SET "emailVerified"=true,"updatedAt"=now()
      WHERE id::text=$1 AND email=$2 RETURNING id`, [identity.id, identity.email]);
    if (verified.rows.length !== 1) return reply(503, 'Account changed during setup. Request a new password link.');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return reply(503, 'Password setup is temporarily unavailable. Request a new link and try again.');
  }
}
