import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgliteDb, migrate } from '../portal/db.mjs';
import { createMigration, nextRenewal } from '../portal/migration.mjs';

const NOW = Date.UTC(2026, 11, 16, 15, 0, 0);
const site = (site_name, publish_status, site_domain, first, extra = {}) => ({ site_name, publish_status, site_domain, site_default_domain: site_name + '.multiscreensite.com', first_published_date: first, last_published_date: first, creation_date: first, store_status: 'NONE', editor: 'ADVANCED', ...extra });
async function env(sites) {
	const db = pgliteDb(new PGlite()); await migrate(db);
	const state = { sites, calls: [], fail: false, token: 'x' }; let clock = NOW;
	const duda = { available: () => !!state.token, call: async (name, args) => { state.calls.push([name, args]); if (state.fail) throw new Error('DUDA MCP HTTP 500'); assert.equal(name, 'list_sites'); const page = state.sites.slice(args.offset, args.offset + args.limit); return JSON.stringify({ results: page, has_more: args.offset + args.limit < state.sites.length }); } };
	const mig = createMigration({ db, duda, ownDomains: ['churchwebsupport.com'], now: () => clock, log: () => {} });
	return { db, mig, state, tick: (ms) => { clock += ms; } };
}

test('nextRenewal: the next anniversary of the first publish, today included, with 29 Feb handled', () => {
	assert.deepEqual(nextRenewal('2023-12-29T17:34:44', NOW), { date: '2026-12-29', days: 13 });
	assert.deepEqual(nextRenewal('2018-01-03T20:49:15', NOW), { date: '2027-01-03', days: 18 });
	assert.deepEqual(nextRenewal('2020-12-16T23:59:00', NOW), { date: '2026-12-16', days: 0 }, 'an anniversary today counts as today');
	assert.deepEqual(nextRenewal('2020-12-15T00:00:00', NOW), { date: '2027-12-15', days: 364 });
	assert.deepEqual(nextRenewal('2024-02-29T10:00:00', NOW), { date: '2027-02-28', days: 74 });
	assert.equal(nextRenewal(null, NOW), null); assert.equal(nextRenewal('nonsense', NOW), null);
});

test('migration: sync tracks published and unpublished sites, skips drafts, and lists soonest renewal first', async () => {
	const { db, mig, state } = await env([
		site('aaa', 'PUBLISHED', 'www.later.ca', '2019-06-15T05:55:20'), site('bbb', 'PUBLISHED', 'soon.ca', '2023-12-29T17:34:44', { store_status: 'ACTIVE' }),
		site('ccc', 'UNPUBLISHED', 'www.off.ca', '2018-02-02T00:00:00'), site('ddd', 'NOT_PUBLISHED_YET', '', null), site('eee', 'PUBLISHED', 'www.churchwebsupport.com', '2018-07-17T19:42:48'),
	]);
	await db.query("insert into hosted_domains (domain, in_hostinger, hostinger_site) values ('later.ca', true, 'later.churchwebglobal.com')");
	const r = await mig.sync();
	assert.equal(r.total, 5); assert.equal(r.tracked, 4); assert.equal(r.published, 3); assert.equal(r.deleted, 0); assert.deepEqual(state.calls[0][1].fields.includes('first_published_date'), true);
	const todo = await mig.list();
	assert.deepEqual(todo.rows.map((x) => [x.domain, x.renewal, x.days]), [['soon.ca', '2026-12-29', 13], ['later.ca', '2027-06-15', 181], ['churchwebsupport.com', '2027-07-17', 213]]);
	assert.equal(todo.rows[0].store_status, 'ACTIVE'); assert.equal(todo.rows[1].hostinger_site, 'later.churchwebglobal.com'); assert.equal(todo.rows[1].in_hostinger, true); assert.equal(todo.rows[2].own, true); assert.equal(todo.rows[0].own, false);
	const all = await mig.list({ view: 'all' }); assert.equal(all.total, 4); assert.equal(all.rows[3].domain, 'off.ca'); assert.equal(all.rows[3].days, null, 'an unpublished site has no renewal');
	assert.deepEqual((await mig.list({ view: 'all', q: 'OFF' })).rows.map((x) => x.site_name), ['ccc']);
	const s = await mig.summary(); assert.equal(s.published, 3); assert.equal(s.todo, 3); assert.equal(s.due60, 1); assert.equal(s.unpublished, 1); assert.equal(s.sync.ok, true);
});

test('migration: ticking a site records who and when, keeps it listed while DUDA still publishes it, and notes save on their own', async () => {
	const { mig } = await env([site('aaa', 'PUBLISHED', 'www.later.ca', '2019-06-15T05:55:20'), site('bbb', 'PUBLISHED', 'soon.ca', '2023-12-29T17:34:44')]);
	await mig.sync();
	assert.deepEqual(await mig.mark('bbb', { migrated: true }, 'wayne@x.com'), { site: 'bbb', migrated: true, note: '' });
	await mig.mark('bbb', { note: 'DNS cut over' });
	assert.deepEqual((await mig.list()).rows.map((x) => x.site_name), ['aaa'], 'ticked sites leave the to-do view');
	const pay = (await mig.list({ view: 'paying' })).rows; assert.equal(pay.length, 1); assert.equal(pay[0].migrated_by, 'wayne@x.com'); assert.equal(pay[0].note, 'DNS cut over'); assert.ok(pay[0].migrated_at);
	assert.equal((await mig.summary()).paying, 1);
	await mig.mark('bbb', { migrated: false }); const back = (await mig.list()).rows.find((x) => x.site_name === 'bbb'); assert.equal(back.migrated, false); assert.equal(back.migrated_by, ''); assert.equal(back.note, 'DNS cut over');
	await assert.rejects(mig.mark('zzz', { migrated: true }), /not on the list/); await assert.rejects(mig.mark('', {}), /Which site/);
});

test('migration: status follows DUDA — unpublished, deleted and back — and the tick survives every sync', async () => {
	const { db, mig, state, tick } = await env([site('aaa', 'PUBLISHED', 'www.later.ca', '2019-06-15T05:55:20'), site('bbb', 'PUBLISHED', 'soon.ca', '2023-12-29T17:34:44'), site('ddd', 'NOT_PUBLISHED_YET', '', null)]);
	await mig.sync(); await mig.mark('bbb', { migrated: true, note: 'done' }, 'chad@x.com');
	const since0 = (await db.query("select status_since from duda_sites where site_name = 'aaa'"))[0].status_since;
	tick(3600000); state.sites = [site('aaa', 'PUBLISHED', 'www.later.ca', '2019-06-15T05:55:20'), site('bbb', 'UNPUBLISHED', 'soon.ca', '2023-12-29T17:34:44')];
	const r2 = await mig.sync(); assert.deepEqual(r2.changed, [{ site: 'bbb', domain: 'soon.ca', from: 'published', to: 'unpublished' }]);
	const b = (await mig.list({ view: 'unpublished' })).rows[0]; assert.equal(b.site_name, 'bbb'); assert.equal(b.migrated, true); assert.equal(b.note, 'done'); assert.equal(b.days, null);
	assert.equal(new Date(b.status_since).getTime(), NOW + 3600000, 'the day the change was noticed');
	assert.equal(new Date((await db.query("select status_since from duda_sites where site_name = 'aaa'"))[0].status_since).getTime(), new Date(since0).getTime(), 'an unchanged site keeps its date');
	assert.equal((await mig.summary()).paying, 0);
	tick(3600000); state.sites = [site('aaa', 'PUBLISHED', 'www.later.ca', '2019-06-15T05:55:20')];
	const r3 = await mig.sync(); assert.equal(r3.deleted, 1); assert.deepEqual((await mig.list({ view: 'deleted' })).rows.map((x) => [x.site_name, x.migrated]), [['bbb', true]]);
	tick(3600000); state.sites.push(site('bbb', 'PUBLISHED', 'soon.ca', '2023-12-29T17:34:44'));
	await mig.sync(); assert.equal((await mig.list({ view: 'paying' })).rows[0].site_name, 'bbb', 'a site that comes back is published again');
});

test('migration: a failed or empty read deletes nothing, reports the failure, and pages through large accounts', async () => {
	const many = Array.from({ length: 230 }, (_, i) => site('s' + String(i).padStart(3, '0'), 'PUBLISHED', `c${i}.ca`, '2020-03-01T00:00:00'));
	const { mig, state, tick } = await env(many);
	const r = await mig.sync(); assert.equal(r.tracked, 230); assert.deepEqual(state.calls.map((c) => c[1].offset), [0, 100, 200]);
	assert.equal((await mig.list({ limit: 50, offset: 200 })).rows.length, 30);
	tick(1000); state.fail = true; await assert.rejects(mig.sync(), /HTTP 500/);
	let s = await mig.summary(); assert.equal(s.published, 230); assert.equal(s.deleted, 0); assert.equal(s.sync.ok, false); assert.match(s.sync.error, /HTTP 500/);
	tick(1000); state.fail = false; state.sites = []; await assert.rejects(mig.sync(), /no sites/);
	assert.equal((await mig.summary()).deleted, 0);
	state.token = ''; await assert.rejects(mig.sync(), /DUDA_MCP_TOKEN/); assert.equal((await mig.summary()).configured, false);
});
