import express from 'express';

export function migrationRouter({ need, migration, audit = null }) {
	const r = express.Router();
	r.use(need);
	r.get('/summary', async (req, res) => { try { res.json(await migration.summary()); } catch (e) { res.status(500).json({ error: e.message }); } });
	r.get('/list', async (req, res) => { try { res.json(await migration.list({ view: req.query.view || 'todo', q: req.query.q, limit: req.query.limit, offset: req.query.offset })); } catch (e) { res.status(400).json({ error: e.message }); } });
	r.post('/mark', async (req, res) => {
		try {
			const b = req.body || {};
			const out = await migration.mark(b.site, { migrated: typeof b.migrated === 'boolean' ? b.migrated : undefined, note: typeof b.note === 'string' ? b.note : undefined }, req.user?.email || '');
			await audit?.write({ user: req.user, action: 'migration.mark', target: out.site, status: 200, detail: { migrated: out.migrated, note: out.note }, ip: req.ip || '' });
			res.json(out);
		} catch (e) { res.status(400).json({ error: e.message }); }
	});
	r.post('/sync', async (req, res) => {
		if (migration.isRunning()) return res.status(409).json({ error: 'A DUDA sync is already running.' });
		if (!migration.available()) return res.status(400).json({ error: 'DUDA is not set up on this server (DUDA_MCP_TOKEN).' });
		migration.sync().catch((e) => console.error('duda sites sync:', e.message));
		res.json({ started: true });
	});
	return r;
}
