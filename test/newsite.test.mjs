import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { createStore } from '../deploy/store.mjs';
import { createProspects } from '../deploy/prospects.mjs';
import { cleanBrief, buildPackage, styleFromHtml, factsOf, PAGES, TYPES } from '../deploy/newsite.mjs';
import { DESIGNS, FAMILIES, designById, cleanHex } from '../deploy/designs.mjs';
import { buildBrief } from '../deploy/brief.mjs';
import { cleanPlan, planSite, mergeFacts } from '../deploy/plan.mjs';

const OK = new Set(['ok', 'info', 'warn']);
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201e2b1f8a90000000049454e44ae426082', 'hex');

test('the design catalogue mirrors the plugin: 25 designs in 5 families', () => {
	assert.equal(DESIGNS.length, 25);
	assert.equal(Object.keys(FAMILIES).length, 5);
	for (const d of DESIGNS) { assert.ok(FAMILIES[d.family], d.id); assert.match(d.primary, /^#[0-9A-F]{6}$/); assert.match(d.accent, /^#[0-9A-F]{6}$/); }
	assert.equal(designById('Modern-1').name, 'Clear Sky');
	assert.equal(designById('nope'), null);
	assert.equal(cleanHex('1f4e79'), '#1F4E79'); assert.equal(cleanHex('#zzz'), ''); assert.equal(cleanHex(''), '');
});

test('cleanBrief: tidies the form, picks default pages by type, rejects what cannot be used', () => {
	const b = cleanBrief({ type: 'church', name: '  St. Mark\'s   United ', tagline: 'A warm welcome', kind: 'United Church of Canada', about: 'We are a small church.\r\n\r\n\r\nFounded long ago.', address: '12 Main St', city: 'Hamilton, ON', phone: '905 555 0100', email: 'office@stmarks.ca', times: 'Sundays 10:30', social: { facebook: 'facebook.com/stmarks', x: 'javascript:alert(1)' }, likes: 'https://a.example.org, b.example.org, not a url, https://c.example.org, https://d.example.org', design: { id: 'Community-2', primary: '#aa3344' } });
	assert.equal(b.name, "St. Mark's United");
	assert.equal(b.about, 'We are a small church.\n\nFounded long ago.');
	assert.deepEqual(b.social, { facebook: 'https://facebook.com/stmarks' });
	assert.deepEqual(b.likes, ['https://a.example.org/', 'https://b.example.org/', 'https://c.example.org/']); // three at most, bad ones dropped
	assert.deepEqual(b.design, { id: 'community-2', primary: '#AA3344', accent: '' });
	assert.ok(b.pages.includes('home') && b.pages.includes('worship') && b.pages.includes('contact') && !b.pages.includes('services'));
	const biz = cleanBrief({ type: 'business', name: 'Brown Roofing', pages: ['faq'] });
	assert.deepEqual(biz.pages, ['home', 'faq', 'contact']); // Home and Contact are always built
	assert.equal(cleanBrief({ type: 'org', name: 'Food Bank', customPages: 'Volunteers\nDonors, Volunteers' }).customPages.join('|'), 'Volunteers|Donors');
	assert.throws(() => cleanBrief({ name: 'X' }), /Type the church name/);
	assert.throws(() => cleanBrief({ name: 'Grace', email: 'nope' }), /email/);
	assert.throws(() => cleanBrief({ name: 'Grace', design: { id: 'modern-9' } }), /not in the library/);
	assert.throws(() => cleanBrief({ name: 'Grace', design: { id: 'modern-1', accent: 'red' } }), /accent colour/);
	assert.equal(cleanBrief({ type: 'nonsense', name: 'Grace' }).type, 'church');
});

test('factsOf: what is known and what is missing, never guessed', () => {
	const f = factsOf(cleanBrief({ name: 'Grace', phone: '555', about: 'hi' }));
	assert.ok(f.have.some((l) => l === '- Phone: 555'));
	assert.ok(f.missing.includes('Address') && f.missing.includes('Email') && f.missing.includes('Service times') && !f.missing.includes('Phone'));
	assert.ok(!f.missing.some((m) => /About/.test(m)));
});

test('styleFromHtml reads fonts and colours, nothing else', () => {
	const s = styleFromHtml('<html><head><meta name="theme-color" content="#123456"><link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400&family=Lato"><style>h1{font-family:"Playfair Display",serif;color:#8a1c2b}.btn{background:#8a1c2b}p{color:#333;font-family:Lato}</style></head><body><div class="hero">Welcome to Our Church, service 10am</div></body></html>');
	assert.deepEqual(s.fonts.slice(0, 2), ['Playfair Display', 'Lato']);
	assert.equal(s.colours[0], '#123456');
	assert.ok(s.colours.includes('#8A1C2B') && !s.colours.includes('#333333')); // grey is not a brand colour
	assert.ok(s.feel.includes('large photo banner at the top'));
	assert.deepEqual(styleFromHtml(''), { fonts: [], colours: [], feel: [] });
});

test('buildPackage makes a package the plugin can import: site-brief.md, pages with front matter, images, data', () => {
	const brief = cleanBrief({ type: 'church', name: 'Grace United Church', kind: 'United', about: 'We meet weekly.', address: '1 Church St', city: 'Hamilton', email: 'office@grace.ca', times: 'Sundays 10 am', pages: ['about', 'worship', 'gallery'], customPages: ['Thrift shop'], design: { id: 'classic-2', accent: '#C0A060' } });
	const out = buildPackage({ brief, docs: [{ name: 'History.docx', text: 'Founded 1902 by settlers.' }, { name: 'scan.pdf' }], assets: [{ file: 'logo-01-logo.png', role: 'logo', bytes: PNG }, { file: 'hero-02-front.jpg', role: 'hero', caption: 'The front of the church', bytes: PNG }], likes: [{ url: 'https://x.org/', style: { fonts: ['Lato'], colours: ['#112233'], feel: [] } }], date: new Date('2026-12-10T12:00:00Z') });
	assert.equal(out.pages, 6); // home, about, worship, gallery, Thrift shop, contact
	assert.equal(out.images, 2);
	assert.ok(out.missing.includes('Phone'));
	const files = unzipSync(new Uint8Array(out.zip)), names = Object.keys(files);
	const root = names[0].split('/')[0];
	assert.match(root, /^20261210-grace-united-church-new-site$/);
	const get = (p) => strFromU8(files[`${root}/${p}`]);
	const sb = get('site-brief.md');
	assert.match(sb, /^# Site brief: Grace United Church/m); // the plugin's import reads the name from this line
	assert.match(sb, /Exported 2026-12-10/); // and the date from this one
	assert.match(sb, /brand-new website/);
	assert.match(sb, /Cathedral Navy.*classic-2.*accent #C0A060/);
	assert.match(sb, /Needs their answer[\s\S]*- Phone/);
	assert.match(sb, /Sites they like[\s\S]*x\.org.*fonts Lato.*colours #112233/);
	assert.match(sb, /History\.docx → documents\/history\.txt/);
	assert.match(sb, /scan\.pdf \(could not be read\)/);
	assert.equal(get('documents/history.txt'), 'Founded 1902 by settlers.');
	const pages = names.filter((n) => n.includes('/pages/')).map((n) => n.split('/pages/')[1]).sort();
	assert.deepEqual(pages, ['001-home.md', '002-about.md', '003-worship.md', '004-gallery.md', '005-thrift-shop.md', '006-contact.md']);
	const home = get('pages/001-home.md');
	assert.match(home, /^---\ntitle: "Home"\ntype: "page"\n/); assert.match(home, /\n# Grace United Church\n/);
	assert.match(home, /\nsuggested_slug: "home"\n/);
	assert.match(home, /\nimages: \[\{"file":"images\/hero-02-front.jpg","alt":"Top banner \(wide photo\): The front of the church"\}\]\n/);
	assert.match(home, /\[TO CONFIRM: Phone\]/);
	assert.match(home, /Sundays 10 am/);
	assert.doesNotMatch(home, /TO CONFIRM: Address/);
	const contact = get('pages/006-contact.md');
	assert.match(contact, /- Email: office@grace.ca/); assert.match(contact, /\[TO CONFIRM: Phone\]/); assert.match(contact, /contact form and a map/);
	assert.match(get('pages/005-thrift-shop.md'), /# Thrift shop[\s\S]*TO CONFIRM: Content for the Thrift shop page/);
	assert.ok(files[`${root}/images/logo-01-logo.png`].length === PNG.length);
	const brand = JSON.parse(get('data/brand.json'));
	assert.equal(brand.logo_file, 'images/logo-01-logo.png');
	assert.deepEqual(brand.suggested, { primary: '#1F3A5F', accent: '#C0A060' }); // the design's own primary, the accent the team typed
	assert.equal(brand.design.id, 'classic-2');
	assert.equal(JSON.parse(get('data/pages.json')).length, 6);
	assert.equal(JSON.parse(get('data/nav.json'))[0].href, '/');
	assert.match(get('data/flags.csv'), /missing fact,"Phone"/);
	for (const f of ['README.md', 'assistant-prompts.md', 'data/manifest.json', 'data/images.csv']) assert.ok(files[`${root}/${f}`], f);
});

test('buildPackage with nothing but a name still makes a usable package with placeholders', () => {
	const out = buildPackage({ brief: cleanBrief({ type: 'business', name: 'Brown Roofing' }) });
	assert.equal(out.pages, 5); // home, about, services, faq, contact
	const files = unzipSync(new Uint8Array(out.zip)), root = Object.keys(files)[0].split('/')[0];
	const sb = strFromU8(files[`${root}/site-brief.md`]);
	assert.match(sb, /No design was chosen/); assert.match(sb, /No logo was supplied/); assert.match(sb, /Opening hours/);
});

test('the build brief for a new site names the design, the honesty rule and the missing facts', () => {
	const b = buildBrief({ name: 'Grace', source: 'new', design: { id: 'modern-1', name: 'Clear Sky', primary: '#112233', accent: '' }, missing: ['Phone', 'Service times'], docs: [{ name: 'a.txt', text: 'Rev. Smith is the minister' }], notes: 'Keep it calm.' });
	assert.match(b, /There is no existing website/);
	assert.match(b, /chose the design \*\*Clear Sky\*\* \(id `modern-1`\)/); assert.match(b, /primary #112233 and accent unset/); assert.match(b, /Do not pick a different design/);
	assert.match(b, /Facts known to be missing: Phone; Service times/);
	assert.match(b, /A missing fact is never a reason to ask/);
	assert.match(b, /Rev\. Smith/); assert.match(b, /Keep it calm/); assert.match(b, /DONE:/);
	assert.match(buildBrief({ name: 'G', source: 'new', docs: [] }), /No design was chosen[\s\S]*Do not stop to ask which design/);
	assert.doesNotMatch(buildBrief({ name: 'G', source: 'export', domain: 'g.ca', mode: 'preview', docs: [] }), /no existing website/);
});

/* ------------------------------------------------------------ the runner, end to end with fakes */
function rig() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'newsite-')), store = createStore(path.join(dir, 'deploy'));
	const clock = { t: 1_800_000_000_000 }, mail = [], bg = [], fetched = [];
	const st = { a: 'no' };
	const engine = {
		STAGES: [{ key: 'preview', reqs: [{ id: 'a', label: 'a', fix: true }, { id: 'oxygen', label: 'Oxygen', manual: true }] }],
		reqsFor: (s) => s.reqs, isSatisfied: (x) => OK.has(x),
		testStage: async (ctx, ch) => ({ a: { state: st.a }, oxygen: { state: ch.stages?.preview?.manual?.oxygen ? 'ok' : 'no' } }),
		fixReq: async () => { st.a = 'ok'; return { ok: true, detail: 'done' }; },
		applyOxygenLicense: async () => ({ state: 'ok', detail: 'licensed' }),
		runWp: async (ctx, ch, args) => (/^help cwai portal-build/.test(args) ? { code: 0, out: '', err: '' } : { code: 1, out: '', err: '' }),
		runWpBackground: async (ctx, ch, args) => { bg.push(args); return { code: 0, out: 'started', err: '' }; },
	};
	const clients = {
		cfg: { previewDomain: 'churchwebglobal.com', templateSlug: 'build2' },
		http: { get: async (u) => { fetched.push(u); return { status: 200, text: '<style>h1{font-family:Merriweather;color:#7B1E3A}</style><div class="hero">x</div>' }; } },
		hostinger: { available: () => true, websites: async () => [{ domain: 'grace-united.churchwebglobal.com' }], deleteWebsite: async () => {} },
		gateway: { available: () => false },
	};
	const exporter = { enqueue: async () => { throw new Error('the exporter must not run for a new site'); }, get: () => null };
	const p = createProspects({ store, clients, exporter, dataDir: dir, notify: async (m) => { mail.push(m); }, secret: 'k', now: () => clock.t, alertTo: ['boss@x.ca'], baseUrl: 'https://portal.test', engine, log: () => {} });
	return { p, store, dir, mail, bg, fetched, clock };
}

test('a new-site prospect: created from a brief, images added, packaged without the exporter, then built like any other', async () => {
	const r = rig();
	const c = await r.p.createNew({ type: 'church', name: 'Grace United', about: 'A friendly church.', times: 'Sundays 10:30', address: '1 Main St', city: 'Hamilton', likes: ['https://nice.example.org'], design: { id: 'community-1' } }, 'staff@x.ca');
	assert.equal(c.slug, 'grace-united-2'); // grace-united is taken on Hostinger
	assert.equal(c.domain, ''); assert.equal(c.prospect.source, 'new');
	r.p.addAsset(c.id, 'Logo (final).PNG', 'logo', '', PNG);
	r.p.addAsset(c.id, 'front door.jpg', 'hero', 'Front door', PNG);
	assert.throws(() => r.p.addAsset(c.id, 'notes.txt', 'other', '', PNG), /JPG, PNG/);
	assert.throws(() => r.p.addAsset(c.id, 'e.png', 'other', '', Buffer.alloc(0)), /empty/);
	let v = r.p.view(r.store.get(c.id));
	assert.equal(v.source, 'new'); assert.equal(v.design.name, 'Sunrise'); assert.deepEqual(v.assets.map((a) => a.roleLabel), ['Logo', 'Top banner (wide photo)']);
	assert.deepEqual(v.pages.slice(0, 2), ['Home', 'About us']); assert.equal(v.stages[1].title, 'Package'); assert.equal(v.canFull, false);
	assert.equal(v.stages[0].message, 'New website from a brief');
	r.p.removeAsset(c.id, 2); r.p.addAsset(c.id, 'front door.jpg', 'hero', 'Front door', PNG);
	r.p.start(c.id); await r.p.tick(c.id);
	let ch = r.store.get(c.id);
	assert.equal(ch.run.steps.export.state, 'done');
	assert.match(ch.run.steps.export.message, /Packaged 8 pages and 2 images\. 3 facts still to confirm\./);
	assert.deepEqual(ch.prospect.missing, ['Denomination or tradition', 'Phone', 'Email']);
	assert.deepEqual(r.fetched, ['https://nice.example.org/']);
	assert.equal(ch.prospect.likesSeen[0].style.fonts[0], 'Merriweather');
	assert.ok(fs.existsSync(path.join(r.dir, 'prospects', c.id, 'export.zip')));
	assert.throws(() => r.p.addAsset(c.id, 'late.png', 'other', '', PNG), /already built/);
	const files = unzipSync(new Uint8Array(fs.readFileSync(path.join(r.dir, 'prospects', c.id, 'export.zip'))));
	assert.ok(Object.keys(files).some((n) => /\/images\/hero-02-front-door\.jpg$/.test(n)));
	// the site and the build carry on exactly as for an exported site
	await r.p.tick(c.id); await r.p.tick(c.id); ch = r.store.get(c.id);
	assert.equal(ch.run.steps.site.state, 'done');
	assert.match(r.mail.find((m) => /Staging site created/.test(m.subject)).text, /The package for the new website is ready/);
	await r.p.tick(c.id); ch = r.store.get(c.id);
	assert.equal(ch.run.steps.build.state, 'working');
	assert.ok(r.bg[0].includes('cwai portal-build'));
	const brief = r.p.briefFor(ch);
	assert.match(brief, /chose the design \*\*Sunrise\*\* \(id `community-1`\)/); assert.match(brief, /Facts known to be missing: Denomination or tradition; Phone; Email/);
	v = r.p.view(ch); assert.equal(v.missing.length, 3); assert.equal(v.exported.pages, 8);
	assert.equal(r.p.catalogue().designs.length, 25); assert.equal(r.p.catalogue().pages.find((x) => x.key === 'home').always, true);
	await assert.rejects(r.p.createNew({ name: 'X' }), /Type the church name/);
});

/* ------------------------------------------------------------ planning from a brief document */
test('cleanPlan: keeps what can be built from, drops the rest, always has a home page', () => {
	const p = cleanPlan('```json\n' + JSON.stringify({ summary: 'A cluster site.', pages: [{ title: 'Front page', slug: 'index', purpose: 'x' }, { title: 'Little Current', slug: 'Little Current!', must_include: ['Service 10 am', 7], source: 'brief §2' }, { title: 'Little Current', slug: 'little-current' }, { title: '' }], facts: { phone: '705 555', email: 'bad', about: 'Five charges.' }, design: { notes: ['Arial only', ''], design_id: 'MODERN-2' }, missing: ['Address', ''] }) + '\n```');
	assert.deepEqual(p.pages.map((x) => x.slug), ['home', 'little-current', 'little-current-2']);
	assert.deepEqual(p.pages[1].must_include, ['Service 10 am', '7']);
	assert.deepEqual(p.facts, { phone: '705 555', about: 'Five charges.' });
	assert.deepEqual(p.design, { notes: ['Arial only'], design_id: 'modern-2' });
	assert.deepEqual(p.missing, ['Address']);
	assert.equal(cleanPlan({ pages: [{ title: 'About', slug: 'about' }] }).pages[0].slug, 'home'); // a home page is added when the model forgot it
	assert.throws(() => cleanPlan('not json at all'), /usable plan/);
	assert.deepEqual(mergeFacts({ name: 'A', phone: '', about: 'typed' }, { facts: { name: 'B', phone: '1', about: 'doc' } }), { name: 'A', phone: '1', about: 'typed' });
});

const PLAN_JSON = JSON.stringify({ summary: 'Cluster site for five pastoral charges.', pages: [{ title: 'Home', slug: 'home', purpose: 'Represents all five charges', must_include: ['Little Current', 'Western Manitoulin', 'Lyons Memorial (Gore Bay)', 'Trinity Manitoulin (Mindemoya)', 'Manitowaning'], source: 'brief §1' }, { title: 'Lyons Memorial', slug: 'lyons-memorial', purpose: 'The Gore Bay congregation', must_include: ['Service times from §4'], source: 'brief §4' }, { title: 'Contact', slug: 'contact', purpose: 'Reach the cluster office' }], facts: { phone: '705 555 0100', times: 'Sundays 10 am (Gore Bay)' }, design: { notes: ['Arial, high contrast', 'Lite and Full versions for low bandwidth', 'No AI-generated content on the history page without approval'] }, missing: ['Address of the cluster office'] });

test('planSite sends the form and the documents to the model and returns a clean plan', async () => {
	const calls = [];
	const complete = async (sys, user, opts) => { calls.push({ sys, user, opts }); return PLAN_JSON; };
	const brief = cleanBrief({ type: 'church', name: 'Manitoulin United Churches', pages: ['about'] });
	const out = await planSite({ brief, docs: [{ name: 'Brief.docx', text: 'x'.repeat(70000) }, { name: 'scan.pdf' }], complete });
	assert.equal(out.pages.length, 3); assert.equal(out.chars, 60000); assert.deepEqual(out.docs, ['Brief.docx']);
	assert.match(calls[0].sys, /documents are the primary source/); assert.match(calls[0].user, /<form>\ntype: church\nname: Manitoulin United Churches/); assert.match(calls[0].user, /<document name="Brief.docx">/);
	assert.equal(calls[0].opts.maxTokens, 4000);
	await assert.rejects(planSite({ brief, docs: [{ name: 'scan.pdf' }], complete }), /no readable document/);
	await assert.rejects(planSite({ brief, docs: [{ name: 'a.txt', text: 'hi' }], complete: async () => '{"pages":[]}' }), /did not propose any pages/);
});

test('a document-led new site: the plan decides the package and the brief; the form pages are ignored', () => {
	const brief = cleanBrief({ type: 'church', name: 'Manitoulin United Churches', pages: ['about', 'worship'] });
	const plan = cleanPlan(PLAN_JSON);
	const out = buildPackage({ brief: mergeFacts(brief, plan), plan, docs: [{ name: 'Brief.docx', text: 'The brief.' }], date: new Date('2026-12-10T12:00:00Z') });
	assert.equal(out.pages, 3);
	assert.ok(out.missing.includes('Address') && out.missing.includes('Address of the cluster office') && !out.missing.includes('Phone')); // the phone came from the document
	const files = unzipSync(new Uint8Array(out.zip)), root = Object.keys(files)[0].split('/')[0], get = (p) => strFromU8(files[`${root}/${p}`]);
	const names = Object.keys(files).filter((n) => n.includes('/pages/')).map((n) => n.split('/pages/')[1]).sort();
	assert.deepEqual(names, ['001-home.md', '002-lyons-memorial.md', '003-contact.md']);
	assert.match(get('pages/001-home.md'), /Must include \(from the brief document\)[\s\S]*- Lyons Memorial \(Gore Bay\)/);
	assert.match(get('pages/001-home.md'), /Sundays 10 am \(Gore Bay\)/);
	assert.match(get('pages/002-lyons-memorial.md'), /# Lyons Memorial\n\nThe Gore Bay congregation[\s\S]*Source: brief §4[\s\S]*Take the wording for this page from the documents/);
	assert.match(get('site-brief.md'), /## Plan from the brief document[\s\S]*Cluster site for five[\s\S]*- Arial, high contrast[\s\S]*Still missing according to the plan\n- Address of the cluster office/);
	const b = buildBrief({ name: 'Manitoulin', source: 'new', plan, design: null, missing: out.missing, docs: [{ name: 'Brief.docx', text: 'The brief.' }] });
	assert.match(b, /Build exactly these pages, in this order: Home \(\/home\), Lyons Memorial \(\/lyons-memorial\), Contact \(\/contact\)/);
	assert.match(b, /These override the chosen design where they conflict[\s\S]*- No AI-generated content on the history page without approval/);
	assert.match(b, /## The documents \(the primary source/);
});

test('runner: with a brief document the plan is read, can be edited, re-packages, and is read on its own if a run starts without it', async () => {
	const r = rig(); let calls = 0;
	r.ai = { configured: () => true, complete: async () => { calls++; return PLAN_JSON; } };
	const p2 = createProspects({ store: r.store, clients: { cfg: { previewDomain: 'churchwebglobal.com' }, http: { get: async () => ({ status: 200, text: '' }) }, hostinger: { available: () => false }, gateway: { available: () => false } }, exporter: { enqueue: async () => { throw new Error('no'); }, get: () => null }, dataDir: r.dir, secret: 'k', now: () => r.clock.t, log: () => {}, ai: () => r.ai });
	const c = await p2.createNew({ type: 'church', name: 'Manitoulin United Churches' });
	await assert.rejects(p2.plan(c.id), /Upload a brief/);
	await p2.addDoc(c.id, 'Brief.txt', Buffer.from('Five pastoral charges. Arial only.'));
	let v = p2.view(r.store.get(c.id)); assert.equal(v.canPlan, true); assert.equal(v.plan, null);
	await p2.plan(c.id); v = p2.view(r.store.get(c.id));
	assert.equal(calls, 1); assert.deepEqual(v.pages, ['Home', 'Lyons Memorial', 'Contact']); assert.equal(v.plan.designNotes.length, 3);
	await p2.setPlan(c.id, [{ title: 'Home', slug: 'home' }, { title: 'Contact', slug: 'contact' }, { title: 'Lyons Memorial', slug: 'lyons-memorial', purpose: 'Gore Bay' }, { title: 'Manitowaning', slug: 'manitowaning' }]);
	v = p2.view(r.store.get(c.id)); assert.deepEqual(v.pages, ['Home', 'Contact', 'Lyons Memorial', 'Manitowaning']); assert.ok(v.plan.editedAt);
	await assert.rejects(p2.setPlan(c.id, []), /at least one page/);
	p2.start(c.id); await p2.tick(c.id);
	let ch = r.store.get(c.id); assert.equal(ch.run.steps.export.state, 'done'); assert.match(ch.run.steps.export.message, /Packaged 4 pages/); assert.equal(calls, 1); // the plan was already there: not read again
	const files = unzipSync(new Uint8Array(fs.readFileSync(path.join(r.dir, 'prospects', c.id, 'export.zip'))));
	assert.ok(Object.keys(files).some((n) => /\/pages\/004-manitowaning\.md$/.test(n)));
	// re-planning after the package exists rebuilds it; once the build has started it is refused
	await p2.plan(c.id); assert.equal(calls, 2); assert.match(r.store.get(c.id).run.steps.export.message, /Packaged 3 pages/);
	await assert.rejects(p2.plan(c.id).then(() => { r.store.update(c.id, (x) => { x.run.steps.build.state = 'working'; }); return p2.plan(c.id); }), /build has started/);
	// a run started straight away with a document reads the plan by itself
	const d = await p2.createNew({ type: 'church', name: 'Direct' }); await p2.addDoc(d.id, 'b.txt', Buffer.from('brief'));
	p2.start(d.id); await p2.tick(d.id); assert.deepEqual(p2.view(r.store.get(d.id)).pages, ['Home', 'Lyons Memorial', 'Contact']);
	// and when the AI is down, the form's pages are used and the run carries on
	r.ai = { configured: () => true, complete: async () => { throw new Error('down'); } };
	const e = await p2.createNew({ type: 'church', name: 'Fallback', pages: ['about'] }); await p2.addDoc(e.id, 'b.txt', Buffer.from('brief'));
	p2.start(e.id); await p2.tick(e.id); const ev = p2.view(r.store.get(e.id)); assert.equal(ev.stages[1].state, 'done'); assert.deepEqual(ev.pages, ['Home', 'About us', 'Contact']);
	assert.match(ev.notes?.map?.((n) => n.text || n).join(' ') || JSON.stringify(r.store.get(e.id)), /Could not plan from the document/);
});
