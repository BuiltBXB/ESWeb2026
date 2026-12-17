// Runs the real migration on an in-memory Postgres (PGlite) with a stand-in for
// Supabase's auth schema, then checks the privacy rules as each kind of user.
// Run: node supabase/tests/rls.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
process.on('uncaughtException', (e) => { console.error('FAILED:', e.message, e.query || ''); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error('FAILED:', e.message, e.query || ''); process.exit(1); });
// Storage policies need Supabase's storage schema, so that one file is not run here.
const migrations = ['20261217000000_init.sql', '20261217000200_column_privacy.sql', '20261217000300_chat_tools.sql']
  .map((f) => readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));

await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
for (const m of migrations) await db.exec(m);

let passed = 0;
const ok = (name) => { passed++; console.log('  ok  ' + name); };

// --- helpers -------------------------------------------------------------
const ids = {};
async function signUp(name, role, nickname) {
  const id = crypto.randomUUID();
  ids[name] = id;
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [id, { role, nickname }]);
  return id;
}
async function as(name, fn) {
  // Each block runs in a transaction as that user, like a Supabase request.
  return db.transaction(async (tx) => {
    if (name === 'anon') {
      await tx.exec(`set local role anon; select set_config('request.jwt.claim.sub', '', true);`);
    } else {
      await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${ids[name]}', true);`);
    }
    return fn(tx);
  });
}
async function fails(name, fn, label) {
  try {
    await as(name, fn);
  } catch (e) {
    ok(label + '  (' + e.message.split('\n')[0] + ')');
    return;
  }
  assert.fail('expected failure: ' + label);
}

// --- set up people -------------------------------------------------------
await signUp('admin', 'client', 'Liam');
await db.query(`update public.accounts set role = 'admin', id_status = 'approved' where id = $1`, [ids.admin]);
await signUp('sneaky', 'admin', 'Sneaky');
await signUp('client', 'client', 'James_B');
await signUp('client2', 'client', 'Marcus');
await signUp('sienna', 'companion', 'Sienna');
await signUp('agencyOwner', 'agency', 'GrandRoom');
await signUp('jade', 'companion', 'Jade');

console.log('\nSign-up');
{
  const r = await db.query(`select role from public.accounts where id = $1`, [ids.sneaky]);
  assert.equal(r.rows[0].role, 'client');
  ok('signing up as "admin" gives a client account');
}

console.log('\nAccounts stay private');
await fails('client', (tx) => tx.query(`update public.accounts set id_status = 'approved' where id = $1`, [ids.client]),
  'a client cannot mark themselves verified');
await fails('client', (tx) => tx.query(`update public.accounts set role = 'admin' where id = $1`, [ids.client]),
  'a client cannot make themselves admin');
await as('sienna', async (tx) => {
  const r = await tx.query(`select id from public.accounts`);
  assert.equal(r.rows.length, 1);
  ok('a user can only read their own account');
});
await fails('anon', (tx) => tx.query(`select * from public.accounts`), 'visitors cannot read accounts at all');

console.log('\nCompanion profile and verification');
await as('sienna', (tx) => tx.query(
  `insert into public.companions (account_id, display_name, slug, city, suburb, about_draft, age)
   values ($1, 'Sienna', 'sienna', 'Brisbane', 'Fortitude Valley', 'Hello', 27)`, [ids.sienna]));
await as('sienna', (tx) => tx.query(`update public.companions set is_published = true`));
await as('anon', async (tx) => {
  const r = await tx.query(`select slug from public.companions`);
  assert.equal(r.rows.length, 0);
  ok('a published profile stays hidden until the ID check is approved');
});
await fails('sienna', (tx) => tx.query(`update public.companions set about_live = 'unreviewed text'`),
  'a companion cannot publish their own text without review');
await fails('sienna', (tx) => tx.query(
  `insert into public.id_checks (account_id, document_path, selfie_path) values ($1, 'someone-else/doc.jpg', 'x/selfie.jpg')`, [ids.sienna]),
  'ID files must be in your own folder');
await as('sienna', (tx) => tx.query(
  `insert into public.id_checks (account_id, document_path, selfie_path) values ($1::uuid, $1::text || '/doc.jpg', $1::text || '/selfie.jpg')`, [ids.sienna]));
const siennaCheck = (await db.query(`select id from public.id_checks where account_id = $1`, [ids.sienna])).rows[0].id;
await fails('client', (tx) => tx.query(`select public.review_id_check($1, true)`, [siennaCheck]), 'only admins can approve ID checks');
await as('admin', (tx) => tx.query(`select public.review_id_check($1, true)`, [siennaCheck]));
await as('anon', async (tx) => {
  const r = await tx.query(`select display_name, about_live from public.companions`);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].about_live, null);
  ok('after approval the profile is public, but unreviewed text is not');
});
const siennaId = (await db.query(`select id from public.companions where slug = 'sienna'`)).rows[0].id;
await as('admin', (tx) => tx.query(`select public.review_text('companion', $1, true)`, [siennaId]));
await as('anon', async (tx) => {
  const r = await tx.query(`select about_live from public.companions`);
  assert.equal(r.rows[0].about_live, 'Hello');
  ok('approved text goes live');
});
await as('sienna', (tx) => tx.query(`update public.companions set about_draft = 'Changed'`));
await as('sienna', async (tx) => {
  const r = await tx.query(`select about_draft, about_status from public.my_companion_profile()`);
  assert.equal(r.rows[0].about_draft, 'Changed');
  ok('a companion can read their own draft and its review status');
});
await fails('anon', (tx) => tx.query(`select about_draft from public.companions`), 'visitors cannot read unreviewed text through the API');
await fails('client', (tx) => tx.query(`select about_draft from public.companions`), 'signed-in users cannot read unreviewed text either');
await fails('anon', (tx) => tx.query(`select account_id from public.companions`), "visitors cannot see a companion's private account id");
await as('admin', async (tx) => {
  const r = await tx.query(`select * from public.admin_pending_texts()`);
  assert.equal(r.rows.length, 1);
  ok('the admin review queue shows the waiting text');
});
await fails('client', (tx) => tx.query(`select * from public.admin_pending_texts()`), 'only admins can open the review queue');
{
  const r = await db.query(`select about_status, about_live from public.companions where id = $1`, [siennaId]);
  assert.equal(r.rows[0].about_status, 'pending');
  assert.equal(r.rows[0].about_live, 'Hello');
  ok('editing text sends it back for review and keeps the old approved text live');
}
await as('sienna', (tx) => tx.query(
  `insert into public.photos (companion_id, storage_path) values ($1, $2 || '/p1.jpg')`, [siennaId, ids.sienna]));
await as('anon', async (tx) => {
  assert.equal((await tx.query(`select * from public.photos`)).rows.length, 0);
  ok('photos are hidden until approved');
});

console.log('\nAgencies');
await as('agencyOwner', (tx) => tx.query(
  `insert into public.agencies (owner_id, name, slug, abn, city) values ($1, 'The Grand Room', 'the-grand-room', '12345678901', 'Brisbane')`,
  [ids.agencyOwner]));
const agencyId = (await db.query(`select id from public.agencies`)).rows[0].id;
await fails('agencyOwner', (tx) => tx.query(`update public.agencies set status = 'approved'`), 'an agency cannot approve itself');
await fails('anon', (tx) => tx.query(`select owner_id from public.agencies`), "visitors cannot see an agency owner's account");
await as('admin', async (tx) => {
  const r = await tx.query(`select name, abn, owner_nickname from public.admin_pending_agencies()`);
  assert.equal(r.rows[0].abn, '12345678901');
  ok('the admin agency queue shows the ABN to check');
});
await fails('jade', (tx) => tx.query(
  `insert into public.companions (account_id, agency_id, agency_consent_at, display_name, slug, city) values ($1, $2, now(), 'Jade', 'jade', 'Brisbane')`,
  [ids.jade, agencyId]), 'a companion cannot attach to an agency without an invite code');
await as('jade', (tx) => tx.query(
  `insert into public.companions (account_id, display_name, slug, city) values ($1, 'Jade', 'jade', 'Brisbane')`, [ids.jade]));
await as('agencyOwner', (tx) => tx.query(`insert into public.agency_invites (agency_id) values ($1)`, [agencyId]));
const code = (await db.query(`select code from public.agency_invites`)).rows[0].code;
await as('jade', (tx) => tx.query(`select public.join_agency($1)`, [code]));
await fails('client', (tx) => tx.query(`select public.join_agency($1)`, [code]), 'an invite code works once, and only for companions');
await as('jade', (tx) => tx.query(`update public.companions set is_published = true`));
await db.query(`update public.accounts set id_status = 'approved' where id in ($1, $2)`, [ids.jade, ids.agencyOwner]);
await as('anon', async (tx) => {
  const r = await tx.query(`select slug from public.companions order by slug`);
  assert.deepEqual(r.rows.map((x) => x.slug), ['sienna']);
  ok('an agency companion stays hidden until the agency itself is approved');
});
await as('admin', (tx) => tx.query(`select public.review_agency($1, true)`, [agencyId]));
await as('anon', async (tx) => {
  const r = await tx.query(`select slug from public.companions order by slug`);
  assert.deepEqual(r.rows.map((x) => x.slug), ['jade', 'sienna']);
  ok('once the agency is approved, its consenting companions are listed');
});

console.log('\nRequests and the board');
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
await fails('client', (tx) => tx.query(
  `insert into public.requests (client_id, booking_type, city, request_date, time_window) values ($1, 'Dinner date', 'Brisbane', $2, '7pm to 10pm')`,
  [ids.client, tomorrow]), 'an unverified client cannot post a request');
await db.query(`update public.accounts set id_status = 'approved' where id in ($1, $2)`, [ids.client, ids.client2]);
for (let i = 0; i < 7; i++) {
  await as('client', (tx) => tx.query(
    `insert into public.requests (client_id, booking_type, city, request_date, time_window, open_to, note_draft)
     values ($1, 'Dinner date', 'Brisbane', $2, '7pm to 10pm', $3, 'note ' || $4)`,
    [ids.client, tomorrow, i === 6 ? 'independents' : 'all', i]));
}
await as('sienna', async (tx) => {
  const r = await tx.query(`select * from public.board_requests('Brisbane')`);
  assert.equal(r.rows.length, 7);
  assert.ok(!('client_id' in r.rows[0]));
  assert.equal(r.rows[0].client_nickname, 'James_B');
  assert.equal(r.rows[0].note, null);
  ok('a verified companion sees requests with nickname only, no account id, no unreviewed note');
});
await fails('sienna', (tx) => tx.query(`select * from public.requests`).then((r) => { if (r.rows.length === 0) throw new Error('no rows visible'); }),
  'a companion cannot read the requests table directly');
await as('jade', async (tx) => {
  const r = await tx.query(`select * from public.board_requests('Brisbane')`);
  assert.equal(r.rows.length, 6);
  ok('an agency companion does not see "independents only" requests');
});
await as('client2', async (tx) => {
  assert.equal((await tx.query(`select * from public.board_requests('Brisbane')`)).rows.length, 0);
  assert.equal((await tx.query(`select * from public.requests`)).rows.length, 0);
  ok("clients cannot see other clients' requests");
});

console.log('\nInterests, daily limit, accepting, chat');
const reqIds = (await db.query(`select id from public.requests order by note_draft`)).rows.map((r) => r.id);
for (let i = 0; i < 5; i++) await as('sienna', (tx) => tx.query(`select public.send_interest($1)`, [reqIds[i]]));
await fails('sienna', (tx) => tx.query(`select public.send_interest($1)`, [reqIds[5]]), 'a 6th interest in one day is refused');
await fails('jade', (tx) => tx.query(`select public.send_interest($1)`, [reqIds[6]]), 'an agency companion cannot answer an independents-only request');
await fails('sienna', (tx) => tx.query(`insert into public.interests (request_id, companion_id) values ($1, $2)`, [reqIds[5], siennaId]),
  'interests cannot be inserted directly, bypassing the limit');
const interestId = (await db.query(`select id from public.interests where request_id = $1`, [reqIds[0]])).rows[0].id;
await fails('sienna', (tx) => tx.query(`insert into public.messages (conversation_id, sender_id, body) values (gen_random_uuid(), $1, 'hi')`, [ids.sienna]),
  'no one can message before the client accepts');
await fails('client2', (tx) => tx.query(`select public.respond_to_interest($1, true)`, [interestId]), "another client cannot accept someone else's interest");
const convId = await as('client', async (tx) => (await tx.query(`select public.respond_to_interest($1, true) as id`, [interestId])).rows[0].id);
await as('client', (tx) => tx.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Hi Sienna')`, [convId, ids.client]));
await as('sienna', async (tx) => {
  const r = await tx.query(`select body from public.messages where conversation_id = $1`, [convId]);
  assert.equal(r.rows[0].body, 'Hi Sienna');
  const c = await tx.query(`select * from public.my_conversations()`);
  assert.equal(c.rows[0].partner_name, 'James_B');
  ok('after accepting, both sides can chat; the companion sees the nickname only');
});
await as('client2', async (tx) => {
  assert.equal((await tx.query(`select * from public.messages`)).rows.length, 0);
  ok("outsiders cannot read the chat");
});
await as('jade', async (tx) => {
  assert.equal((await tx.query(`select * from public.messages`)).rows.length, 0);
  ok('other companions cannot read the chat');
});

console.log('\nBlocking and references');
await as('sienna', (tx) => tx.query(`insert into public.client_references (companion_id, client_id) values ($1, $2)`, [siennaId, ids.client]));
await fails('sienna', (tx) => tx.query(`insert into public.client_references (companion_id, client_id) values ($1, $2)`, [siennaId, ids.client2]),
  'a companion can only vouch for a client they have actually dealt with');
await as('sienna', async (tx) => {
  const r = await tx.query(`select client_reference_count from public.board_requests('Brisbane') limit 1`);
  assert.equal(r.rows[0].client_reference_count, 1);
  ok('references show on the board as a count');
});
await fails('client2', (tx) => tx.query(`select public.block_conversation_partner($1)`, [convId]), "outsiders cannot block from someone else's chat");
await fails('client', (tx) => tx.query(`select public.vouch_for_client($1)`, [convId]), 'clients cannot vouch for themselves');
await as('sienna', (tx) => tx.query(`select public.block_conversation_partner($1)`, [convId]));
await fails('client', (tx) => tx.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'hello?')`, [convId, ids.client]),
  'a blocked client cannot keep messaging');
await as('sienna', async (tx) => {
  assert.equal((await tx.query(`select * from public.board_requests('Brisbane')`)).rows.length, 0);
  ok("a blocked client's requests disappear from that companion's board");
});

console.log('\nReports');
await as('client', (tx) => tx.query(`insert into public.reports (reporter_id, target_type, target_id, reason) values ($1, 'message', $2, 'rude')`, [ids.client, convId]));
const reportId = (await db.query(`select id from public.reports`)).rows[0].id;
await fails('client', (tx) => tx.query(`select * from public.admin_report_messages($1)`, [reportId]), 'only admins can open a reported chat');
await as('admin', async (tx) => {
  const m = await tx.query(`select * from public.admin_report_messages($1)`, [reportId]);
  assert.equal(m.rows[0].body, 'Hi Sienna');
  const a = await tx.query(`select label from public.admin_report_accounts($1) order by label`, [reportId]);
  assert.deepEqual(a.rows.map((x) => x.label), ['Client', 'Companion', 'Reporter']);
  ok('an admin can read a chat only once it has been reported, and sees who is involved');
});
await as('admin', async (tx) => {
  assert.equal((await tx.query(`select * from public.messages`)).rows.length, 0);
  ok('admins cannot browse chats that have not been reported');
});

console.log('\nSuspension');
await as('admin', (tx) => tx.query(`select public.set_suspended($1, true)`, [ids.sienna]));
await as('anon', async (tx) => {
  const r = await tx.query(`select slug from public.companions`);
  assert.deepEqual(r.rows.map((x) => x.slug), ['jade']);
  ok('a suspended companion disappears from the site immediately');
});
{
  const r = await db.query(`select count(*)::int as n from public.audit_log`);
  assert.ok(r.rows[0].n >= 5);
  ok('admin actions are written to the audit log');
}

console.log(`\nAll ${passed} checks passed.`);
