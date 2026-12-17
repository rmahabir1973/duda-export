const $ = (id) => document.getElementById(id), H = { 'Content-Type': 'application/json', 'X-Requested-With': 'duda-export' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PAGE = 100; let offset = 0, timer = null, poll = null;
const api = async (path, opts = {}) => { const r = await fetch(path, { ...opts, headers: { ...H, ...(opts.headers || {}) } }); if (r.status === 401) return location.reload(); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j; };
const fmt = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—');
const daysCls = (d) => (d <= 14 ? 'exp-past' : d <= 60 ? 'exp-soon' : 'hint');
const ST = { published: ['Published', 'st-pub'], unpublished: ['Unpublished', 'st-unpub'], deleted: ['Deleted', 'st-del'], draft: ['Draft', 'st-unpub'] };
async function summary() {
	const s = await api('/api/migration/summary');
	$('stats').innerHTML = [['Published in DUDA', s.published], ['Still to migrate', s.todo], ['Renewing within 60 days', s.due60], ['Migrated, still published', s.paying]].map(([l, n]) => `<div class="stat"><small>${l.toUpperCase()}</small><b>${Number(n || 0).toLocaleString()}</b></div>`).join('');
	const y = s.sync;
	$('banner').innerHTML = !s.configured ? '<p class="err">DUDA is not set up on this server (DUDA_MCP_TOKEN).</p>' : s.running ? '<p class="hint">Reading the sites from DUDA…</p>' : !y ? '<p class="hint">DUDA has not been read yet. Press Sync from DUDA now.</p>' : y.ok ? `<p class="hint">DUDA read ${new Date(y.at).toLocaleString()} · ${y.total} sites in the account, ${y.published} published · ${s.migrated} ticked as migrated · ${s.unpublished} unpublished · ${s.deleted} deleted${y.changed && y.changed.length ? ` · ${y.changed.length} changed status in that read` : ''}</p>` : `<p class="err">The last DUDA read failed (${new Date(y.at).toLocaleString()}): ${esc(y.error)}. The statuses below are from the read before it.</p>`;
	if (s.running && !poll) poll = setInterval(async () => { const t = await api('/api/migration/summary'); if (!t.running) { clearInterval(poll); poll = null; $('msg').textContent = ''; summary(); load(); } }, 4000);
}
async function load() {
	try {
		const p = new URLSearchParams({ q: $('q').value.trim(), view: $('view').value, limit: PAGE, offset }); if (!p.get('q')) p.delete('q');
		const j = await api('/api/migration/list?' + p);
		$('rows').innerHTML = j.rows.map((x) => {
			const [label, cls] = ST[x.status] || [x.status, 'st-unpub'], host = x.domain || x.default_domain;
			const tags = [x.own ? '<span class="pill">our own</span>' : '', x.store_status === 'ACTIVE' ? '<span class="pill">store</span>' : x.store_status === 'SUSPENDED' ? '<span class="pill">store, suspended</span>' : '', /2\.0/.test(x.editor) ? '<span class="pill">Editor 2.0</span>' : ''].filter(Boolean).join(' ');
			const since = x.status === 'published' ? '' : `<br><span class="hint">seen ${fmt(x.status_since)}</span>`;
			const warn = x.migrated && x.status === 'published' ? '<br><span class="exp-soon">still published: unpublish it in DUDA</span>' : '';
			const renew = x.days === null ? '<span class="dash">—</span>' : `<b class="${daysCls(x.days)}">${x.days === 0 ? 'today' : x.days + ' day' + (x.days === 1 ? '' : 's')}</b><br><span class="hint">${fmt(x.renewal)}</span>`;
			const wp = x.in_hostinger ? `<span class="cust">${esc(x.hostinger_site || 'on Hostinger')}</span>` : '<span class="dash">—</span>';
			const by = x.migrated && x.migrated_by ? `<br><span class="hint">${esc(x.migrated_by.split('@')[0])} · ${fmt(x.migrated_at)}</span>` : '';
			return `<tr data-s="${esc(x.site_name)}" class="${x.migrated ? 'mig-done' : ''}"><td><label class="cu-chk"><input type="checkbox" class="mig"${x.migrated ? ' checked' : ''}> Migrated</label>${by}</td><td class="nm">${host ? `<a href="https://${esc(host)}" target="_blank" rel="noopener">${esc(host)}</a>` : '<span class="dash">no domain</span>'}<br><span class="hint">${esc(x.site_name)}</span> ${tags}</td><td><span class="pill ${cls}">${esc(label)}</span>${since}${warn}</td><td>${renew}</td><td class="hint">first ${fmt(x.first_published)}<br>last ${fmt(x.last_published)}</td><td>${wp}</td><td><input class="note" value="${esc(x.note)}" placeholder="Note" style="width:100%;min-width:140px"></td></tr>`;
		}).join('') || '<tr><td colspan="7" class="hint" style="padding:24px;text-align:center">Nothing in this view.</td></tr>';
		$('page').textContent = j.total ? `${offset + 1}–${Math.min(offset + PAGE, j.total)} of ${j.total.toLocaleString()}` : ''; $('prev').disabled = offset === 0; $('next').disabled = offset + PAGE >= j.total;
	} catch (e) { $('err').textContent = e.message; }
}
async function save(tr, body) {
	const site = tr.dataset.s; $('err').textContent = '';
	try { await api('/api/migration/mark', { method: 'POST', body: JSON.stringify({ site, ...body }) }); $('msg').textContent = 'Saved.'; setTimeout(() => { if ($('msg').textContent === 'Saved.') $('msg').textContent = ''; }, 2500); if ('migrated' in body) { await summary(); await load(); } } catch (e) { $('err').textContent = e.message; load(); }
}
$('rows').addEventListener('change', (e) => { const tr = e.target.closest('tr'); if (e.target.classList.contains('mig')) save(tr, { migrated: e.target.checked }); else if (e.target.classList.contains('note')) save(tr, { note: e.target.value.trim() }); });
$('rows').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('note')) { e.preventDefault(); e.target.blur(); } });
$('sync').onclick = async () => { $('err').textContent = ''; try { await api('/api/migration/sync', { method: 'POST', body: '{}' }); $('msg').textContent = 'Reading DUDA… this takes a few seconds.'; await summary(); } catch (e) { $('err').textContent = e.message; } };
$('view').onchange = () => { offset = 0; load(); }; $('q').oninput = () => { clearTimeout(timer); timer = setTimeout(() => { offset = 0; load(); }, 250); };
$('prev').onclick = () => { offset = Math.max(0, offset - PAGE); load(); }; $('next').onclick = () => { offset += PAGE; load(); };
summary().then(load).catch((e) => { $('err').textContent = e.message; });
