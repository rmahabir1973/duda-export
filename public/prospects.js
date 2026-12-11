// Prospects: a dashboard of every church, with one simple five-stage flow per church. No popups.
const $ = (id) => document.getElementById(id), H = { 'Content-Type': 'application/json', 'X-Requested-With': 'duda-export' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (path, opts = {}) => {
	const r = await fetch(path, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
	if (r.status === 401) { location.reload(); return new Promise(() => {}); }
	const j = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(j.error || 'Something went wrong.');
	return j;
};
const ICON = { done: '✔', working: '●', failed: '!', needs_input: '?', blocked: '⏸', waiting: '○' };
const WORDS = { done: 'Done', working: 'Working', failed: 'Stopped', needs_input: 'Needs you', blocked: 'Waiting', waiting: '' };
let custOpen = null, custForm = { dns: '', email: false }, seen = false, rows = [], costs = null, me = null, openCards = new Set(), confirmDel = null, confirmFull = null, confirmRestart = null, answers = {}, adminShown = {}, timer = null, typing = false;

const stageHtml = (s) => `<li class="st ${s.state}" title="${esc(s.message || '')}"><span class="ic">${ICON[s.state] || '○'}</span><span class="tt">${esc(s.title)}</span>${WORDS[s.state] ? `<small>${WORDS[s.state]}</small>` : ''}</li>`;
const fmtDate = (t) => t ? new Date(t).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
const who = (e) => String(e || '').replace(/@.*/, '');
const curOf = (c) => c.stages.find((s) => s.key === c.currentStage) || c.stages[0];
const needsYou = (c) => c.runState === 'needs_input';
const isOpen = () => true; // every church always shows its stages; no Details toggle

function daysCell(c) {
	if (!c.previewUrl || c.daysLeft == null) return '<span class="hint">—</span>';
	const n = c.daysLeft, cls = n <= 2 ? 'bad' : n <= 7 ? 'soon' : 'ok';
	return `<span class="days ${cls}"><b>${n > 0 ? n : 0}</b> day${n === 1 ? '' : 's'}</span><small>${n > 0 ? 'until deleted' : 'past its 30 days'}</small>`;
}
const usd = (n) => '$' + Number(n || 0).toFixed(2);
const big = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n || 0);
function costCell(c) {
	const k = c.cost; if (!k) return '<span class="hint">—</span>';
	const part = (label, e) => !e ? '' : e.state === 'unavailable' ? `<div class="cost"><small class="cost-note" title="${esc(e.note)}">${label}: no reading</small></div>` : `<div class="cost"><b>${usd(e.usd)}</b><small>${label}${e.state === 'running' ? ' · so far' : ''}${e.estimated ? ' · estimate' : ''}</small></div>`;
	return part('preview', k.preview) + part('full site', k.full) || (k.tracked ? '<span class="hint">—</span>' : '<small>Not tracked</small>');
}
function costDetail(c) {
	const k = c.cost; if (!k) return '';
	return [['preview', k.preview], ['full site', k.full]].map(([label, e]) => {
		if (!e) return '';
		if (e.state === 'unavailable') return `<div class="hint cost-note">AI cost for the ${label}: not measured. ${esc(e.note)}</div>`;
		const t = e.tokens || {}, m = (e.byModel || []).map((x) => `${esc(x.model.replace('claude-', ''))} ${usd(x.usd)}`).join(', ');
		return `<div class="hint"><b>AI cost for the ${label}: ${usd(e.usd)}</b>${e.state === 'running' ? ' so far' : ''} · ${e.calls} AI calls · ${big(t.input)} new input, ${big(t.output)} output, ${big(t.cacheWrite)} cache writes, ${big(t.cacheRead)} cache reads${m ? ' · ' + m : ''}${e.estimated ? ' · Haiku is priced at its lower rate, so treat this as a minimum' : ''}</div>`;
	}).join('');
}
function statusCell(c) {
	const cur = curOf(c), label = c.runState === 'done' ? 'Ready' : needsYou(c) ? 'Needs you' : c.runState === 'failed' ? 'Stopped' : c.runState === 'idle' ? 'Not started' : `${cur.title} · ${c.overallPct}%`;
	return `<span class="chip ${c.runState}">${esc(label)}</span><small>${esc(c.headline || '')}</small>`;
}
function actions(c) {
	const out = [];
	if (c.canRetry) out.push(`<button class="primary sm2" data-run="${c.id}">Try again</button>`);
	if (c.canStart && !c.canRetry && c.runState === 'idle') out.push(`<button class="primary sm2" data-run="${c.id}">Start</button>`);
	if (c.canPlan) out.push(`<button class="sm2" data-replan="${c.id}" ${c.planning ? 'disabled' : ''}>${c.planning ? 'Reading the brief…' : c.plan ? 'Re-plan from brief' : 'Plan from brief'}</button>`);
	if (c.previewUrl && c.runState === 'done') out.push(`<a class="btn sm" href="${esc(c.previewUrl)}" target="_blank" rel="noopener">Preview</a>`);
	if (c.canRestart) out.push(confirmRestart === c.id ? `<button class="sm primary" data-restart2="${c.id}">Yes, stop and restart</button> <button class="sm" data-restartno="1">Cancel</button>` : `<button class="sm" data-restart="${c.id}" title="Stop the build and start it again">Stop &amp; restart</button>`);
	if (c.canLogin) out.push(`<button class="sm" data-login="${c.id}" title="Sign in to this site's WordPress admin">WP-Admin</button>`);
	if (c.canFull) out.push(confirmFull === c.id ? `<button class="sm primary" data-full2="${c.id}">Yes, build the full site</button> <button class="sm" data-fullno="1">Cancel</button>` : `<button class="sm" data-full="${c.id}" title="Keep this site and build every page">Build full site</button>`);
	if (c.previewUrl && c.daysLeft != null) out.push(`<button class="sm" data-ext="${c.id}" ${c.daysLeft >= 30 ? 'disabled title="Already at the 30-day maximum"' : ''}>+7 days</button>`);
	if (c.previewUrl && c.runState === 'done') out.push(`<button class="sm" data-lic="${c.id}" title="Apply the Oxygen licence to this site">Oxygen licence</button>`);
	if (c.runState === 'done' && !c.customer) out.push(`<button class="sm" data-cust="${c.id}" title="Move this church to Customers">Make customer</button>`);
	if (c.canDelete) out.push(confirmDel === c.id ? `<button class="sm danger" data-del2="${c.id}">Yes, delete the site</button> <button class="sm" data-delno="1">Cancel</button>` : `<button class="sm danger" data-del="${c.id}">Delete</button>`);
	return out.join(' ');
}
function custFormHtml(c) {
	const dom = answers['cust:domain'] ?? c.domain ?? '', contact = answers['cust:contact'] ?? c.contactEmail ?? '';
	return `<div class="cu-set cu-inline"><b>Make ${esc(c.name)} a customer</b>
		<label>Website address <input type="text" data-answer="cust:domain" value="${esc(dom)}"></label>
		<fieldset><legend>Who will manage their DNS?</legend>
			<label class="pr-opt"><input type="radio" name="cd" data-custdns="ours" ${custForm.dns === 'ours' ? 'checked' : ''}><span><b>We will</b><small>They move their nameservers to us.</small></span></label>
			<label class="pr-opt"><input type="radio" name="cd" data-custdns="theirs" ${custForm.dns === 'theirs' ? 'checked' : ''}><span><b>The church will</b><small>We send them the records to add.</small></span></label></fieldset>
		<label class="cu-chk"><input type="checkbox" data-custemail="1" ${custForm.email ? 'checked' : ''}> Email is hosted with us</label>
		<label>Contact email <input type="text" data-answer="cust:contact" value="${esc(contact)}" placeholder="office@church.ca"></label>
		<div class="btns"><button class="primary sm2" data-cust2="${c.id}" ${custForm.dns ? '' : 'disabled title="Choose who manages the DNS first"'}>Make customer</button> <button class="sm" data-cust="${c.id}">Cancel</button></div><p class="err" id="custErr"></p></div>`;
}
function detail(c) {
	const cur = curOf(c);
	const live = ['running', 'needs_input'].includes(c.runState);
	const bar = live ? `<div class="prog"><div class="prog-top"><span>${c.stepNo ? `Step ${c.stepNo} of 3 · ` : ''}${esc(cur.title)}${c.stepPct != null ? ` ${c.stepPct}%` : ''}</span><b>${c.overallPct}% overall</b></div>
		<div class="bar${cur.state === 'working' && cur.pct == null ? ' ind' : ''}"><i style="width:${cur.state === 'working' && cur.pct == null ? '' : c.overallPct + '%'}"></i></div></div>` : '';
	const mail = live && c.emailsTo?.length ? `<div class="hint">You can close this page. An email goes to <b>${c.emailsTo.map(esc).join(', ')}</b> when the staging site is created, when the preview is ready, and if the AI needs an answer.</div>` : '';
	const q = c.question ? `<div class="qbox"><b>The AI has a question</b><p>${esc(c.question.text)}</p>
		${(c.question.options || []).map((o) => `<button class="sm" data-ans="${c.id}" data-q="${esc(c.question.id)}" data-v="${esc(o)}">${esc(o)}</button>`).join(' ')}
		<div class="qrow"><input type="text" data-answer="${c.id}" placeholder="Type your answer" value="${esc(answers[c.id] || '')}"><button class="primary sm2" data-send="${c.id}" data-q="${esc(c.question.id)}">Send</button></div></div>` : '';
	const blocked = cur.state === 'blocked' ? `<div class="hint">Until then you can do the last step by hand: <a href="/api/prospects/${c.id}/package">download the ZIP</a>, open <a href="${esc(c.previewUrl)}/wp-admin" target="_blank" rel="noopener">the site</a>, then Site Assistant → Import.</div>` : '';
	const adm = adminShown[c.id] ? `<div class="hint">Admin login: <code>${esc(adminShown[c.id].login)}</code> / <code>${esc(adminShown[c.id].password)}</code></div>` : '';
	const docs = c.docs.length ? `<ul class="pr-docs">${c.docs.map((d) => `<li class="${d.readable ? '' : 'bad'}">${esc(d.name)} <small>${esc(d.note || '')}</small></li>`).join('')}</ul>` : '';
	const fresh = c.source === 'new' ? `<div class="hint"><b>New website${c.plan ? ' (planned from ' + esc(c.plan.docs.join(', ')) + (c.plan.editedAt ? ', edited' : '') + ')' : ''}:</b> ${esc(c.pages.join(', '))}. Design: ${c.design ? `<b>${esc(c.design.name)}</b>${c.design.primary || c.design.accent ? ` (${[c.design.primary, c.design.accent].filter(Boolean).map(esc).join(' / ')})` : ''}` : 'the AI chooses'}.${c.likes?.length ? ` Style references: ${c.likes.map(esc).join(', ')}.` : ''}</div>
		${c.plan?.designNotes?.length ? `<details class="pr-more"><summary>Design and policy rules from the brief (${c.plan.designNotes.length})</summary><ul class="pr-docs">${c.plan.designNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
		${c.assets?.length ? `<div class="hint">Images: ${c.assets.map((a) => `<span class="w-img">${esc(a.name)} <small>(${esc(a.roleLabel)})</small></span>`).join(', ')}</div>` : '<div class="hint">No logo or photos were supplied.</div>'}
		${c.missing?.length ? `<div class="hint"><b>Needs the client's answer</b> (shown on the site as "to be confirmed"):</div><ul class="pr-missing">${c.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}` : '';
	return `${custOpen === c.id ? custFormHtml(c) : ''}<ol class="stages">${c.stages.map(stageHtml).join('')}</ol>
		<div class="status ${cur.state}"><span>${esc(c.headline)}</span></div>${bar}${mail}${q}${blocked}
		<div class="pr-det">
			<div class="hint">Staff login on the preview: <code>churchweb</code> with the standard staff password. ${me?.user?.role === 'admin' && c.previewUrl ? `<a href="#" data-adm="${c.id}">Show admin login</a>` : ''}</div>${adm}
			${costDetail(c)}
			${fresh}${c.tidy && c.tidy.state !== 'done' ? `<div class="hint">Hostinger plugins: ${esc(c.tidy.message)}</div>` : ''}${c.notes ? `<div class="hint"><b>Notes:</b> ${esc(c.notes)}</div>` : ''}${docs}
			<div class="hint">${c.exported ? `${c.source === 'new' ? 'Package' : 'Export'}: ${c.exported.pages ?? '?'} pages, ${c.exported.images ?? '?'} images. ` : ''}${c.zipReady ? `<a href="/api/prospects/${c.id}/package">Download the ZIP</a>` : ''}</div>
		</div>`;
}
function row(c) {
	const open = isOpen(c);
	return `<tr class="${c.runState}${open ? ' open' : ''}" data-id="${c.id}">
		<td class="c-name"><b>${esc(c.name)}</b><small>${c.source === 'new' ? 'New website' + (c.type && c.type !== 'church' ? ' · ' + esc(c.type === 'org' ? 'ministry / non-profit' : 'business') : '') : esc(c.domain) + (c.platform ? ' · ' + esc(c.platform) : '')}</small>${c.contactEmail ? `<small>${esc(c.contactEmail)}</small>` : ''}${c.warning ? `<small class="bad">${esc(c.warning)}</small>` : ''}</td>
		<td><span class="pill">${c.source === 'new' ? 'NEW SITE' : c.mode === 'full' ? 'FULL SITE' : 'PREVIEW'}</span></td>
		<td class="c-status">${statusCell(c)}</td>
		<td class="c-days">${daysCell(c)}</td>
		<td class="c-cost">${costCell(c)}</td>
		<td class="c-added">${fmtDate(c.createdAt)}<small>${esc(who(c.createdBy))}</small>${c.exported ? `<small>${c.exported.pages ?? '?'} pages</small>` : ''}</td>
		<td class="c-act">${actions(c)}</td>
	</tr>${open ? `<tr class="drow"><td colspan="7">${detail(c)}</td></tr>` : ''}`;
}
function summary(list) {
	const n = (f) => list.filter(f).length;
	const cells = [['Prospects', list.length], ['Building', n((c) => c.runState === 'running')], ['Need you', n(needsYou)], ['Stopped', n((c) => c.runState === 'failed')], ['Ready', n((c) => c.runState === 'done')], ['Deleted within 7 days', n((c) => c.previewUrl && c.daysLeft != null && c.daysLeft <= 7)]];
	if (costs && costs.total > 0) cells.push(['AI cost, last 30 days', usd(costs.last30)], ['Average preview', costs.preview.n ? usd(costs.preview.avg) : '—'], ['Average full site', costs.full.n ? usd(costs.full.avg) : '—']);
	return cells.map(([k, v]) => `<div class="tile${v && (k === 'Need you' || k === 'Stopped' || k.startsWith('Deleted')) ? ' hot' : ''}"><b>${v}</b><span>${k}</span></div>`).join('');
}
function render() {
	if (typing) return;
	const mine = rows.filter((r) => !r.legacy && !r.customer);
	const f = $('fFind')?.value.trim().toLowerCase() || '', shown = f ? mine.filter((c) => `${c.name} ${c.domain} ${c.contactEmail} ${c.source === 'new' ? 'new website' : ''}`.toLowerCase().includes(f)) : mine;
	$('sum').innerHTML = mine.length ? summary(mine) : '';
	$('dash').hidden = !mine.length;
	$('rows').innerHTML = shown.map(row).join('') || `<tr><td colspan="7" class="hint">Nothing matches.</td></tr>`;
	$('empty').hidden = mine.length > 0; if (!mine.length) $('newBox').open = true; else if (!seen) { $('newBox').open = !!new URLSearchParams(location.search).get('url'); } seen = true;
}
async function load() {
	try { rows = await api('/api/prospects'); try { costs = await api('/api/prospects/costs'); } catch { /* the tiles just stay away */ } render(); } catch (e) { $('nErr').textContent = e.message; }
	clearTimeout(timer);
	timer = setTimeout(load, rows.some((r) => ['running', 'needs_input'].includes(r.runState)) ? 4000 : 30000);
}
const act = async (fn) => { try { await fn(); } catch (e) { alert(e.message); } await load(); };

document.addEventListener('focusin', (e) => { if (e.target.matches('[data-answer]')) typing = true; });
document.addEventListener('focusout', (e) => { if (e.target.matches('[data-answer]')) { typing = false; } });
document.addEventListener('input', (e) => { if (e.target.matches('[data-answer]')) answers[e.target.dataset.answer] = e.target.value; });
document.addEventListener('click', async (e) => {
	const t = e.target.closest('[data-more],[data-run],[data-restart],[data-restart2],[data-restartno],[data-ext],[data-cust],[data-cust2],[data-custdns],[data-custemail],[data-lic],[data-login],[data-full],[data-full2],[data-fullno],[data-del],[data-del2],[data-delno],[data-adm],[data-ans],[data-send]'); if (!t) return;
	e.preventDefault();
	const d = t.dataset;
	if (d.more) { openCards.has(d.more) ? openCards.delete(d.more) : openCards.add(d.more); return render(); }
	if (d.run) return act(() => api(`/api/prospects/${d.run}/run`, { method: 'POST', body: '{}' }));
	if (d.lic) return act(async () => { t.disabled = true; const r = await api(`/api/prospects/${d.lic}/license`, { method: 'POST', body: '{}' }); alert(r.state === 'ok' ? 'Oxygen is licensed on this site.' : (r.detail || 'The licence could not be applied.')); });
	if (d.cust) { custOpen = custOpen === d.cust ? null : d.cust; custForm = { dns: '', email: false }; delete answers['cust:domain']; delete answers['cust:contact']; typing = false; return render(); }
	if (d.custdns) { custForm.dns = d.custdns; return render(); }
	if (d.custemail) { custForm.email = t.checked; return; }
	if (d.cust2) { try { await api(`/api/customers/${d.cust2}/convert`, { method: 'POST', body: JSON.stringify({ domain: answers['cust:domain'] ?? rows.find((r) => r.id === d.cust2)?.domain, dns: custForm.dns, email: custForm.email, contactEmail: answers['cust:contact'] ?? rows.find((r) => r.id === d.cust2)?.contactEmail }) }); location.href = '/customers'; } catch (err) { $('custErr').textContent = err.message; } return; }
	if (d.ext) return act(() => api(`/api/prospects/${d.ext}/extend`, { method: 'POST', body: JSON.stringify({ days: 7 }) }));
	if (d.login) {
		const w = window.open('about:blank', '_blank'); // opened first so the browser doesn't block it
		try { const r = await api(`/api/prospects/${d.login}/login`, { method: 'POST', body: '{}' }); if (w) w.location.href = r.url; else location.href = r.url; }
		catch (x) { if (w) w.close(); alert(x.message); }
		return;
	}
	if (d.restart) { confirmRestart = d.restart; return render(); }
	if (d.restartno) { confirmRestart = null; return render(); }
	if (d.restart2) { confirmRestart = null; return act(() => api(`/api/prospects/${d.restart2}/restart`, { method: 'POST', body: '{}' })); }
	if (d.full) { confirmFull = d.full; return render(); }
	if (d.fullno) { confirmFull = null; return render(); }
	if (d.full2) { confirmFull = null; openCards.add(d.full2); return act(() => api(`/api/prospects/${d.full2}/full`, { method: 'POST', body: '{}' })); }
	if (d.del) { confirmDel = d.del; return render(); }
	if (d.delno) { confirmDel = null; return render(); }
	if (d.del2) { confirmDel = null; return act(() => api(`/api/prospects/${d.del2}`, { method: 'DELETE' })); }
	if (d.adm) { adminShown[d.adm] = await api(`/api/prospects/${d.adm}/admin-login`).catch((x) => ({ login: 'error', password: x.message })); return render(); }
	if (d.ans) { typing = false; return act(() => api(`/api/prospects/${d.ans}/answer`, { method: 'POST', body: JSON.stringify({ questionId: d.q, answer: d.v }) })); }
	if (d.send) { const v = (answers[d.send] || '').trim(); if (!v) return; typing = false; answers[d.send] = ''; return act(() => api(`/api/prospects/${d.send}/answer`, { method: 'POST', body: JSON.stringify({ questionId: d.q, answer: v }) })); }
});

/* ---- the form */
let detectTimer = null, nameTouched = false;
$('nName').addEventListener('input', () => { nameTouched = true; });
async function detect() {
	const u = $('nUrl').value.trim(); if (!u) return;
	$('nDetect').textContent = 'Looking at the website…';
	try { const d = await api('/api/prospects/detect?url=' + encodeURIComponent(u)); if (!nameTouched) $('nName').value = d.name; $('nDetect').textContent = d.platform ? `Looks like a ${d.platform} site. The portal handles that on its own.` : 'Got it.'; }
	catch (e) { $('nDetect').textContent = e.message; }
}
$('nUrl').addEventListener('change', detect);
$('newForm').addEventListener('submit', async (e) => {
	e.preventDefault(); $('nErr').textContent = ''; $('nGo').disabled = true;
	try {
		const files = [...$('nFiles').files];
		const c = await api('/api/prospects', { method: 'POST', body: JSON.stringify({ url: $('nUrl').value, name: $('nName').value, contactEmail: $('nEmail').value, mode: document.querySelector('input[name=mode]:checked').value, notes: $('nNotes').value, start: !files.length }) });
		for (const f of files) {
			const r = await fetch(`/api/prospects/${c.id}/docs`, { method: 'POST', headers: { 'X-Requested-With': 'duda-export', 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(f.name) }, body: f });
			if (!r.ok) { const j = await r.json().catch(() => ({})); $('nErr').textContent = `${f.name}: ${j.error || 'could not upload'}`; }
		}
		if (files.length) await api(`/api/prospects/${c.id}/run`, { method: 'POST', body: '{}' });
		const dirId = new URLSearchParams(location.search).get('dir');
		if (dirId) fetch('/api/directory/' + encodeURIComponent(dirId), { method: 'PATCH', headers: H, body: JSON.stringify({ status: 'to contact' }) }).catch(() => {});
		$('newForm').reset(); nameTouched = false; $('nDetect').textContent = ''; $('newBox').open = false; openCards.add(c.id);
		history.replaceState(null, '', '/prospects');
	} catch (x) { $('nErr').textContent = x.message; }
	$('nGo').disabled = false; await load();
});

$('fFind').addEventListener('input', () => render());

/* ---- start */
(async () => {
	me = await fetch('/api/me', { headers: H }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
	const p = new URLSearchParams(location.search);
	if (p.get('url')) { $('nUrl').value = p.get('url'); if (p.get('name')) { $('nName').value = p.get('name'); nameTouched = true; } if (p.get('email')) $('nEmail').value = p.get('email'); $('newBox').open = true; if (!p.get('name')) detect(); else api('/api/prospects/detect?url=' + encodeURIComponent(p.get('url'))).then((d) => { $('nDetect').textContent = d.platform ? `Looks like a ${d.platform} site.` : ''; }).catch(() => {}); }
	load();
})();

/* ---- a new website (no site to export): the brief, the design, the pictures */
let cat = null, wDesign = '', wFam = '', photoFiles = [];
const kindOf = () => document.querySelector('input[name=kind]:checked')?.value || 'export';
function showKind() {
	const fresh = kindOf() === 'new';
	$('newForm').hidden = fresh; $('newSiteForm').hidden = !fresh;
	if (fresh && !cat) loadCatalogue();
}
async function loadCatalogue() {
	try { cat = await api('/api/prospects/catalogue'); } catch (e) { $('wErr').textContent = e.message; return; }
	$('wType').innerHTML = Object.entries(cat.types).map(([k, t], i) => `<label class="pr-opt"><input type="radio" name="wtype" value="${k}" ${i === 0 ? 'checked' : ''}><span><b>${esc(t.label)}</b></span></label>`).join('');
	$('wFam').innerHTML = `<button type="button" class="sm ${wFam ? '' : 'on'}" data-fam="">All 25</button>` + Object.entries(cat.families).map(([k, f]) => `<button type="button" class="sm" data-fam="${k}" title="${esc(f.bestFor)}">${esc(f.name)}</button>`).join('');
	renderType(); renderDesigns();
}
const wType = () => document.querySelector('input[name=wtype]:checked')?.value || 'church';
function renderType() {
	const t = cat.types[wType()];
	$('wNameLabel').textContent = t.name; $('wKindLabel').textContent = t.kind; $('wTimesLabel').textContent = t.times; $('wAboutLabel').textContent = t.about;
	$('wPages').innerHTML = cat.pages.map((p) => `<label class="w-page ${p.always ? 'always' : ''}" title="${esc(p.desc)}"><input type="checkbox" name="wpage" value="${p.key}" ${p.always ? 'checked disabled' : p.on.includes(wType()) ? 'checked' : ''}> ${esc(p.title)}</label>`).join('');
}
function renderDesigns() {
	const list = cat.designs.filter((d) => !wFam || d.family === wFam);
	$('wDesigns').innerHTML = list.map((d) => `<button type="button" class="w-design ${wDesign === d.id ? 'on' : ''}" data-design="${d.id}" title="${esc(d.summary)}"><span class="w-sw" style="background:${d.bg}"><i style="background:${d.primary}"></i><i style="background:${d.accent}"></i></span><b>${esc(d.name)}</b><small>${esc(cat.families[d.family].name)}</small></button>`).join('');
	for (const b of $('wFam').querySelectorAll('[data-fam]')) b.classList.toggle('on', b.dataset.fam === wFam);
}
function renderPhotoRoles() {
	if (!cat) return;
	$('wPhotoRoles').innerHTML = photoFiles.map((f, i) => `<div class="w-photo"><span>${esc(f.name)}</span><select data-role="${i}">${Object.entries(cat.roles).filter(([k]) => k !== 'logo').map(([k, v]) => `<option value="${k}" ${(f.role || 'other') === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><input type="text" data-caption="${i}" maxlength="160" placeholder="What it shows (optional)" value="${esc(f.caption || '')}"></div>`).join('');
}
document.addEventListener('change', (e) => {
	if (e.target.matches('input[name=kind]')) showKind();
	if (e.target.matches('input[name=wtype]')) renderType();
	if (e.target.matches('[data-role]')) photoFiles[Number(e.target.dataset.role)].role = e.target.value;
	if (e.target === $('wPhotos')) { photoFiles = [...e.target.files].map((file, i) => ({ file, name: file.name, role: i === 0 ? 'hero' : 'other', caption: '' })); renderPhotoRoles(); }
});
document.addEventListener('input', (e) => { if (e.target.matches('[data-caption]')) photoFiles[Number(e.target.dataset.caption)].caption = e.target.value; });
document.addEventListener('click', (e) => {
	const f = e.target.closest('[data-fam]'); if (f) { wFam = f.dataset.fam; renderDesigns(); return; }
	const d = e.target.closest('[data-design]'); if (d) { wDesign = wDesign === d.dataset.design ? '' : d.dataset.design; renderDesigns(); }
});
const upload = async (id, kind, file, extra = {}) => {
	const r = await fetch(`/api/prospects/${id}/${kind}`, { method: 'POST', headers: { 'X-Requested-With': 'duda-export', 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name), ...extra }, body: file });
	if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(`${file.name}: ${j.error || 'could not upload'}`); }
};
/* the plan review: the AI's proposal from the brief document, editable before anything is built */
let planFor = null;
function renderPlan(c) {
	const box = $('planBox'); planFor = c.id; box.hidden = false; $('newForm').hidden = true; $('newSiteForm').hidden = true; document.querySelector('.pr-kind').hidden = true;
	const pl = c.plan;
	box.innerHTML = `<h3>Proposed website for ${esc(c.name)}</h3>
		<p class="hint">Read from ${esc((pl.docs || []).join(', ') || 'the brief')}. Fix anything that is wrong or missing, then build. Titles and the one-line purpose can be edited; drag is not supported, so re-order by renumbering.</p>
		${pl.summary ? `<p>${esc(pl.summary)}</p>` : ''}
		${pl.designNotes.length ? `<details class="pr-more" open><summary>Design and policy rules found in the brief (${pl.designNotes.length})</summary><ul class="pr-docs">${pl.designNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
		<table class="w-plan-pages"><thead><tr><th>#</th><th>Page</th><th>Purpose and what it must include</th><th></th></tr></thead><tbody>
		${pl.pages.map((pg, i) => `<tr data-i="${i}"><td><input type="number" class="w-ord" value="${i + 1}" min="1" max="99"></td><td><input type="text" class="w-title" value="${esc(pg.title)}" maxlength="80"></td><td><input type="text" class="w-purpose" value="${esc(pg.purpose)}" maxlength="300">${pg.must_include?.length ? `<small>${esc(pg.must_include.join(' · '))}</small>` : ''}${pg.source ? `<small class="muted">Source: ${esc(pg.source)}</small>` : ''}</td><td><button type="button" class="sm w-drop" title="Leave this page out">×</button></td></tr>`).join('')}
		</tbody></table>
		<p><button type="button" class="sm" id="wAddPage">+ Add a page</button></p>
		${pl.missing.length ? `<p class="hint"><b>The brief does not supply:</b> ${esc(pl.missing.join('; '))}. These will show as "to be confirmed".</p>` : ''}
		<div class="btns"><button type="button" class="primary" id="wBuild">Build this website</button> <button type="button" id="wReplan">Read the brief again</button> <button type="button" id="wLater">Keep for later</button> <span class="hint" id="wPlanBusy"></span></div>
		<p class="err" id="wPlanErr"></p>`;
}
const planPages = () => [...$('planBox').querySelectorAll('tbody tr')].map((tr) => ({ ord: Number(tr.querySelector('.w-ord').value) || 999, title: tr.querySelector('.w-title').value, purpose: tr.querySelector('.w-purpose').value, must_include: planFor && cur(planFor)?.plan?.pages[Number(tr.dataset.i)]?.must_include || [], source: cur(planFor)?.plan?.pages[Number(tr.dataset.i)]?.source || '' })).sort((x, y) => x.ord - y.ord).filter((x) => x.title.trim());
const cur = (id) => rows.find((r) => r.id === id);
document.addEventListener('click', async (e) => {
	if (e.target.matches('.w-drop')) { e.target.closest('tr').remove(); return; }
	if (e.target.id === 'wAddPage') { const tb = $('planBox').querySelector('tbody'), n = tb.children.length + 1; tb.insertAdjacentHTML('beforeend', `<tr data-i="-1"><td><input type="number" class="w-ord" value="${n}" min="1" max="99"></td><td><input type="text" class="w-title" value="" maxlength="80" placeholder="Page title"></td><td><input type="text" class="w-purpose" value="" maxlength="300" placeholder="What it is for"></td><td><button type="button" class="sm w-drop">×</button></td></tr>`); return; }
	if (e.target.id === 'wLater') { $('planBox').hidden = true; planFor = null; document.querySelector('.pr-kind').hidden = false; showKind(); return; }
	if (e.target.id === 'wReplan' && planFor) { await withBusy('wPlanBusy', 'wPlanErr', 'Reading the brief again (up to a minute)…', async () => { const c = await api(`/api/prospects/${planFor}/plan`, { method: 'POST', body: '{}' }); rows = rows.map((r) => (r.id === c.id ? c : r)); renderPlan(c); }); return; }
	if (e.target.id === 'wBuild' && planFor) { await withBusy('wPlanBusy', 'wPlanErr', 'Saving the plan and starting…', async () => { await api(`/api/prospects/${planFor}/plan`, { method: 'PUT', body: JSON.stringify({ pages: planPages() }) }); await api(`/api/prospects/${planFor}/run`, { method: 'POST', body: '{}' }); openCards.add(planFor); $('planBox').hidden = true; $('newBox').open = false; planFor = null; document.querySelector('.pr-kind').hidden = false; showKind(); await load(); }); return; }
	const rp = e.target.closest('[data-replan]'); if (rp) { rp.disabled = true; rp.textContent = 'Reading the brief…'; try { const c = await api(`/api/prospects/${rp.dataset.replan}/plan`, { method: 'POST', body: '{}' }); rows = rows.map((r) => (r.id === c.id ? c : r)); $('newBox').open = true; renderPlan(c); $('planBox').scrollIntoView({ behavior: 'smooth' }); } catch (x) { alert(x.message); } await load(); }
});
async function withBusy(busyId, errId, text, fn) { $(busyId).textContent = text; $(errId).textContent = ''; try { await fn(); } catch (x) { $(errId).textContent = x.message; } $(busyId).textContent = ''; }
$('newSiteForm').addEventListener('submit', async (e) => {
	e.preventDefault(); $('wErr').textContent = ''; $('wGo').disabled = true;
	try {
		const body = {
			type: wType(), name: $('wName').value, tagline: $('wTagline').value, kind: $('wKind').value, address: $('wAddress').value, city: $('wCity').value, phone: $('wPhone').value, email: $('wEmail').value, contactEmail: $('wContact').value || $('wEmail').value, tone: $('wTone').value,
			times: $('wTimes').value, about: $('wAbout').value, extra: $('wExtra').value, pages: [...document.querySelectorAll('input[name=wpage]:checked')].map((x) => x.value), customPages: $('wCustom').value,
			design: { id: wDesign, primary: $('wPrimary').value, accent: $('wAccent').value }, likes: $('wLikes').value, start: false,
		};
		$('wBusy').textContent = 'Saving…';
		let c = await api('/api/prospects/new', { method: 'POST', body: JSON.stringify(body) });
		const errs = [];
		const tryUp = async (fn) => { try { await fn(); } catch (x) { errs.push(x.message); } };
		if ($('wLogo').files[0]) await tryUp(() => upload(c.id, 'assets', $('wLogo').files[0], { 'X-Role': 'logo' }));
		for (const p of photoFiles) await tryUp(() => upload(c.id, 'assets', p.file, { 'X-Role': p.role || 'other', 'X-Caption': encodeURIComponent(p.caption || '') }));
		const docs = [...$('wDocs').files];
		for (const f of docs) { $('wBusy').textContent = `Reading ${f.name}…`; await tryUp(() => upload(c.id, 'docs', f)); }
		if (errs.length) $('wErr').textContent = errs.join(' · ');
		$('newSiteForm').reset(); photoFiles = []; wDesign = ''; renderPhotoRoles(); renderDesigns(); renderType();
		if (docs.length) {
			$('wBusy').textContent = 'The AI is reading the brief and proposing the pages (up to a minute)…';
			try { c = await api(`/api/prospects/${c.id}/plan`, { method: 'POST', body: '{}' }); await load(); renderPlan(c); $('planBox').scrollIntoView({ behavior: 'smooth' }); }
			catch (x) { $('wErr').textContent = `${x.message} The prospect is saved: press "Plan from brief" on its row to try again, or Start to build from the form.`; await load(); }
		} else { await api(`/api/prospects/${c.id}/run`, { method: 'POST', body: '{}' }); $('newBox').open = false; openCards.add(c.id); await load(); }
	} catch (x) { $('wErr').textContent = x.message; }
	$('wBusy').textContent = ''; $('wGo').disabled = false;
});
