// The DUDA migration tab: every DUDA site that is, or was, published, with its live status read from DUDA (published, unpublished, deleted),
// the estimated yearly renewal (the anniversary of its first publish) and a tick for "moved to WordPress". The order is soonest renewal first,
// so sites get moved before DUDA bills them again. The status always comes from DUDA; only the tick and the note are ours.
import { normHost } from './hosted.mjs';

const DAY = 86400000;
const FIELDS = ['site_name', 'site_domain', 'site_default_domain', 'publish_status', 'first_published_date', 'last_published_date', 'creation_date', 'store_status', 'editor'];
export const STATUSES = { PUBLISHED: 'published', UNPUBLISHED: 'unpublished', NOT_PUBLISHED_YET: 'draft' };
export const VIEWS = { todo: 'Still to migrate', published: 'Published in DUDA', migrated: 'Migrated', paying: 'Migrated, still published in DUDA', unpublished: 'Unpublished in DUDA', deleted: 'Deleted from DUDA', all: 'Everything' };
/** DUDA sends times without a zone; they are UTC. */
const when = (v) => { if (!v) return null; const s = String(v), d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z'); return Number.isNaN(d.getTime()) ? null : d; };
const dayStart = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

/** The next anniversary of the first publish, today included (29 Feb falls on 28 Feb in other years). Returns { date: 'YYYY-MM-DD', days } or null. */
export function nextRenewal(firstPublished, now = Date.now()) {
	const f = when(firstPublished instanceof Date ? firstPublished.toISOString() : firstPublished); if (!f) return null;
	const today = dayStart(now), y = new Date(today).getUTCFullYear();
	const on = (year) => { const m = f.getUTCMonth(), d = f.getUTCDate(), t = Date.UTC(year, m, d); return new Date(t).getUTCMonth() === m ? t : Date.UTC(year, m + 1, 0); };
	const t = on(y) >= today ? on(y) : on(y + 1);
	return { date: new Date(t).toISOString().slice(0, 10), days: Math.round((t - today) / DAY) };
}

export function createMigration({ db, duda, ownDomains = [], previewDomain = 'churchwebglobal.com', now = () => Date.now(), log = console.log }) {
	const own = new Set([previewDomain, ...ownDomains].map(normHost).filter(Boolean));
	const isOwn = (d) => !!d && [...own].some((o) => d === o || d.endsWith('.' + o));
	let running = false;
	const kv = async (k) => { const r = (await db.query('select value from kv where key = $1', [k]))[0]; return r ? ((typeof r.value === 'string' && /^[\[{"]/.test(r.value) ? JSON.parse(r.value) : r.value)) : null; };
	const putKv = (k, v) => db.query('insert into kv (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value, updated_at = now()', [k, JSON.stringify(v)]);

	/** Every tracked site with what the list and the summary need worked out. */
	async function load() {
		const rows = await db.query(`select d.site_name, d.domain, d.default_domain, d.status, d.status_since, d.first_published, d.last_published, d.created, d.store_status, d.editor, d.migrated, d.migrated_by, d.migrated_at, d.note, coalesce(h.in_hostinger, false) as in_hostinger, coalesce(h.hostinger_site, '') as hostinger_site from duda_sites d left join hosted_domains h on d.domain <> '' and h.domain = d.domain`);
		return rows.map((r) => { const n = r.status === 'published' ? nextRenewal(r.first_published, now()) : null; return { ...r, renewal: n ? n.date : null, days: n ? n.days : null, own: isOwn(r.domain) }; });
	}
	const inView = (r, view) => ({ todo: r.status === 'published' && !r.migrated, published: r.status === 'published', migrated: r.migrated, paying: r.status === 'published' && r.migrated, unpublished: r.status === 'unpublished', deleted: r.status === 'deleted', all: true }[view] ?? true);
	// soonest renewal first; sites with no renewal (not published any more) after them, by name
	const order = (a, b) => (a.days === null) - (b.days === null) || (a.days ?? 0) - (b.days ?? 0) || (a.domain || a.default_domain).localeCompare(b.domain || b.default_domain);

	const self = {
		VIEWS,
		available: () => duda.available(),
		isRunning: () => running,
		/**
		 * Reads every site from DUDA. Published and unpublished sites are tracked; a draft that never went live is not. A tracked site that DUDA
		 * no longer lists is marked deleted, but only after a complete read, so a failed or partial read never deletes anything.
		 */
		async sync() {
			if (running) throw new Error('A DUDA sync is already running.');
			running = true;
			const at = new Date(now()).toISOString();
			try {
				if (!duda.available()) throw new Error('DUDA is not set up (DUDA_MCP_TOKEN).');
				const sites = []; let complete = false;
				for (let offset = 0; offset < 10000; offset += 100) {
					const j = JSON.parse(await duda.call('list_sites', { limit: 100, offset, fields: FIELDS }));
					sites.push(...(j.results || [])); if (!j.has_more) { complete = true; break; }
				}
				if (!sites.length) throw new Error('DUDA returned no sites.');
				const known = new Map((await db.query('select site_name, status from duda_sites')).map((r) => [r.site_name, r.status]));
				const changed = []; let tracked = 0;
				for (const s of sites) {
					const name = String(s.site_name || ''), status = STATUSES[s.publish_status] || String(s.publish_status || '').toLowerCase();
					if (!name || (status !== 'published' && status !== 'unpublished' && !known.has(name))) continue;
					const was = known.get(name); if (was && was !== status) changed.push({ site: name, domain: normHost(s.site_domain), from: was, to: status });
					await db.query(`insert into duda_sites (site_name, domain, default_domain, status, status_since, first_published, last_published, created, store_status, editor, last_seen) values ($1, $2, $3, $4, $10, $5, $6, $7, $8, $9, $10)
						on conflict (site_name) do update set domain = excluded.domain, default_domain = excluded.default_domain, status_since = case when duda_sites.status <> excluded.status then excluded.status_since else duda_sites.status_since end, status = excluded.status,
						first_published = coalesce(excluded.first_published, duda_sites.first_published), last_published = coalesce(excluded.last_published, duda_sites.last_published), created = coalesce(excluded.created, duda_sites.created), store_status = excluded.store_status, editor = excluded.editor, last_seen = excluded.last_seen`,
					[name, normHost(s.site_domain), normHost(s.site_default_domain), status, when(s.first_published_date), when(s.last_published_date), when(s.creation_date), String(s.store_status || ''), String(s.editor || ''), at]);
					tracked++;
				}
				let deleted = [];
				if (complete) {
					deleted = await db.query("update duda_sites set status = 'deleted', status_since = $1 where status <> 'deleted' and last_seen < $1 returning site_name, domain", [at]);
					for (const d of deleted) changed.push({ site: d.site_name, domain: d.domain, from: known.get(d.site_name) || '', to: 'deleted' });
				}
				const out = { ok: true, at, total: sites.length, tracked, published: sites.filter((s) => s.publish_status === 'PUBLISHED').length, deleted: deleted.length, complete, changed: changed.slice(0, 50) };
				await putKv('duda_sites_sync', out);
				return out;
			} catch (e) { const out = { ok: false, at, error: String(e.message).slice(0, 300) }; await putKv('duda_sites_sync', out); log('duda sites sync failed:', e.message); throw e; }
			finally { running = false; }
		},
		async list({ view = 'todo', q = '', limit = 200, offset = 0 } = {}) {
			const needle = String(q || '').trim().toLowerCase();
			const rows = (await load()).filter((r) => inView(r, view) && (!needle || [r.domain, r.default_domain, r.site_name, r.note, r.hostinger_site].some((x) => String(x || '').toLowerCase().includes(needle)))).sort(order);
			const lim = Math.min(1000, Math.max(1, +limit || 200)), off = Math.max(0, +offset || 0);
			return { total: rows.length, rows: rows.slice(off, off + lim) };
		},
		async summary() {
			const rows = await load(), n = (f) => rows.filter(f).length;
			return { published: n((r) => r.status === 'published'), todo: n((r) => inView(r, 'todo')), due60: n((r) => inView(r, 'todo') && r.days !== null && r.days <= 60), migrated: n((r) => r.migrated), paying: n((r) => inView(r, 'paying')), unpublished: n((r) => r.status === 'unpublished'), deleted: n((r) => r.status === 'deleted'), tracked: rows.length, configured: duda.available(), running, sync: await kv('duda_sites_sync') };
		},
		/** Tick or untick "moved to WordPress", and keep a note. Leave a field out to leave it as it is. */
		async mark(site, { migrated, note } = {}, by = '') {
			const name = String(site || '').trim(); if (!name) throw new Error('Which site?');
			const cur = (await db.query('select migrated, note from duda_sites where site_name = $1', [name]))[0]; if (!cur) throw new Error('That DUDA site is not on the list.');
			const m = migrated === undefined ? cur.migrated : !!migrated, nt = note === undefined ? cur.note : String(note).slice(0, 500);
			if (m !== cur.migrated) await db.query('update duda_sites set migrated = $2, migrated_by = $3, migrated_at = $4, note = $5 where site_name = $1', [name, m, m ? String(by).slice(0, 120) : '', m ? new Date(now()).toISOString() : null, nt]);
			else await db.query('update duda_sites set note = $2 where site_name = $1', [name, nt]);
			return { site: name, migrated: m, note: nt };
		},
	};
	return self;
}
