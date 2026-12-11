// A brand-new website (no existing site to export): the team fills in a brief, uploads documents, a logo and photos,
// and picks a design. This turns that into the same kind of package the exporter makes (site-brief.md, pages/*.md,
// images/, data/), so Create site → Build site → Ready run exactly as they do for an exported site.
// Pure functions (no I/O) except buildPackage, which only zips in memory, so everything here can be tested.
import { zipSync, strToU8 } from 'fflate';
import { designById, cleanHex } from './designs.mjs';

export const TYPES = {
	church: { label: 'Church', name: 'Church name', kind: 'Denomination or tradition', times: 'Service times', about: 'About the church: its story, values and who it serves' },
	org: { label: 'Ministry or non-profit', name: 'Organization name', kind: 'What the organization does (one line)', times: 'Opening hours or meeting times', about: 'About the organization: mission, programs and who it serves' },
	business: { label: 'Business', name: 'Business name', kind: 'Industry or what they sell (one line)', times: 'Opening hours', about: 'About the business: what they do, who they serve and what makes them different' },
};
export const TONES = ['warm', 'formal', 'contemporary', 'plain'];
/** The pages a new site can have. `on` lists the types that get the page ticked by default; Home and Contact are always built. */
export const PAGES = [
	{ key: 'home', title: 'Home', slug: 'home', desc: 'The front page: welcome, key times and ways to connect.', on: ['church', 'org', 'business'], always: true },
	{ key: 'about', title: 'About us', slug: 'about', desc: 'Who we are, our story and values.', on: ['church', 'org', 'business'] },
	{ key: 'worship', title: 'Worship and service times', slug: 'worship', desc: 'When and where we gather and what to expect.', on: ['church'] },
	{ key: 'visit', title: 'Plan your visit', slug: 'visit', desc: 'Directions, parking, what to expect, accessibility.', on: ['church'] },
	{ key: 'beliefs', title: 'What we believe', slug: 'what-we-believe', desc: 'Beliefs, denomination, statement of faith.', on: [] },
	{ key: 'ministries', title: 'Ministries and groups', slug: 'ministries', desc: 'Ministries, groups and programs.', on: ['church'] },
	{ key: 'children', title: 'Children and youth', slug: 'children-and-youth', desc: 'Sunday school, youth group and family programs.', on: [] },
	{ key: 'music', title: 'Music and arts', slug: 'music', desc: 'Choir, band, organ and special music.', on: [] },
	{ key: 'outreach', title: 'Outreach and mission', slug: 'outreach', desc: 'Community service, missions and social action.', on: [] },
	{ key: 'sermons', title: 'Sermons and media', slug: 'sermons', desc: 'Sermon archive with audio or video.', on: [] },
	{ key: 'events', title: 'Events and calendar', slug: 'events', desc: 'Upcoming events and regular gatherings.', on: ['church', 'org'] },
	{ key: 'give', title: 'Give', slug: 'give', desc: 'Ways to give or donate.', on: ['church', 'org'] },
	{ key: 'team', title: 'Our team and leadership', slug: 'our-team', desc: 'Clergy, staff and leaders.', on: [] },
	{ key: 'news', title: 'News and blog', slug: 'news', desc: 'Posts and announcements.', on: [] },
	{ key: 'programs', title: 'Programs', slug: 'programs', desc: 'What the organization offers.', on: ['org'] },
	{ key: 'involved', title: 'Get involved', slug: 'get-involved', desc: 'Volunteer, partner and join.', on: ['org'] },
	{ key: 'services', title: 'Services', slug: 'services', desc: 'What the business offers.', on: ['business'] },
	{ key: 'faq', title: 'FAQ', slug: 'faq', desc: 'Common questions and answers.', on: ['business'] },
	{ key: 'gallery', title: 'Photo gallery', slug: 'gallery', desc: 'A gallery of the uploaded photos.', on: [] },
	{ key: 'contact', title: 'Contact', slug: 'contact', desc: 'Address, phone, email, map and a contact form.', on: ['church', 'org', 'business'], always: true },
];
export const ROLES = { logo: 'Logo', hero: 'Top banner (wide photo)', building: 'Building or place', people: 'People or community', activity: 'Activity or ministry', other: 'Other' };
export const MAX_LIKES = 3;

const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const area = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const url = (v) => {
	let s = String(v || '').trim(); if (!s) return '';
	if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s)) return '';
	if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
	try { const u = new URL(s); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return ''; return u.href.slice(0, 300); } catch { return ''; }
};

/** Check and tidy what the form sent. Throws a plain-words error for anything that cannot be used. */
export function cleanBrief(input = {}) {
	const type = TYPES[input.type] ? input.type : 'church';
	const name = txt(input.name, 120);
	if (name.length < 2) throw new Error(`Type the ${TYPES[type].name.toLowerCase()} first.`);
	const email = txt(input.email, 120);
	if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email address does not look right.');
	const social = {};
	for (const k of ['facebook', 'instagram', 'youtube', 'x']) { const v = url(input.social?.[k]); if (v) social[k] = v; }
	const likes = [...new Set((Array.isArray(input.likes) ? input.likes : String(input.likes || '').split(/[\s,]+/)).map(url).filter(Boolean))].slice(0, MAX_LIKES);
	const want = new Set(Array.isArray(input.pages) ? input.pages.map(String) : PAGES.filter((p) => p.on.includes(type)).map((p) => p.key));
	const pages = PAGES.filter((p) => p.always || want.has(p.key)).map((p) => p.key);
	const custom = [...new Set((Array.isArray(input.customPages) ? input.customPages : String(input.customPages || '').split(/\n|,/)).map((x) => txt(x, 60)).filter(Boolean))].slice(0, 6);
	const dId = String(input.design?.id || input.designId || '').trim().toLowerCase();
	if (dId && !designById(dId)) throw new Error('That design is not in the library.');
	for (const k of ['primary', 'accent']) { const raw = String(input.design?.[k] ?? input[k] ?? '').trim(); if (raw && !cleanHex(raw)) throw new Error(`The ${k} colour must be a 6-digit hex code like #1F4E79.`); }
	return {
		type, name, tagline: txt(input.tagline, 160), kind: txt(input.kind, 160), tone: TONES.includes(input.tone) ? input.tone : 'warm',
		about: area(input.about, 4000), address: txt(input.address, 200), city: txt(input.city, 100), phone: txt(input.phone, 40), email, times: area(input.times, 1500), extra: area(input.extra, 4000),
		social, pages, customPages: custom, likes,
		design: { id: dId, primary: cleanHex(input.design?.primary ?? input.primary), accent: cleanHex(input.design?.accent ?? input.accent) },
	};
}

/* ------------------------------------------------------------ "sites they like": style only, never content */
const hexOf = (s) => { const h = String(s).replace('#', ''); return '#' + (h.length === 3 ? h.split('').map((c) => c + c).join('') : h).toUpperCase(); };
const sat = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
/** What can be read about a site's look from its HTML: fonts and the colours it leans on. Nothing about its words. */
export function styleFromHtml(html) {
	const h = String(html || '').slice(0, 600000);
	const css = [...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n') + '\n' + [...h.matchAll(/style="([^"]*)"/gi)].map((m) => m[1]).join('\n');
	const fonts = new Map();
	for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) { const f = m[1].split(',')[0].replace(/["']/g, '').trim(); if (f && !/^(inherit|initial|sans-serif|serif|monospace|system-ui|-apple-system|var\()/i.test(f)) fonts.set(f, (fonts.get(f) || 0) + 1); }
	for (const m of h.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'>]*)/gi)) for (const q of m[1].split('&')) { if (!/^family=/.test(q)) continue; for (const f of decodeURIComponent(q.slice(7)).split('|')) { const n = f.split(':')[0].replace(/\+/g, ' ').trim(); if (n) fonts.set(n, (fonts.get(n) || 0) + 3); } }
	const colours = new Map();
	for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) { const x = hexOf(m[1]); if (sat(x) >= 0.25) colours.set(x, (colours.get(x) || 0) + 1); }
	const theme = /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{3,6})["']/i.exec(h)?.[1];
	if (theme) colours.set(hexOf(theme), (colours.get(hexOf(theme)) || 0) + 5);
	const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
	const feel = [];
	if (/hero|banner|jumbotron/i.test(h)) feel.push('large photo banner at the top');
	if ((h.match(/<video/gi) || []).length) feel.push('video on the page');
	if (/serif/i.test(css) && !/sans-serif/i.test(css.replace(/serif/gi, (s, i) => (css.slice(i - 5, i).includes('sans') ? 'x' : s)))) feel.push('serif typefaces');
	return { fonts: top(fonts, 3), colours: top(colours, 5), feel };
}

/* ------------------------------------------------------------ the package */
const yq = (v) => JSON.stringify(v ?? '');
const slugOf = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
const words = (s) => (String(s).match(/\S+/g) || []).length;
/** Every fact the brief holds, and the facts it is missing. The missing ones become visible placeholders, never guesses. */
export function factsOf(b) {
	const t = TYPES[b.type];
	const have = [], missing = [];
	const add = (label, v) => { if (v) have.push(`- ${label}: ${v}`); else missing.push(label); };
	add(`${t.label} name`, b.name);
	if (b.tagline) have.push(`- Tagline: ${b.tagline}`);
	add(b.type === 'church' ? 'Denomination or tradition' : 'What they do', b.kind);
	add('Address', [b.address, b.city].filter(Boolean).join(', '));
	add('Phone', b.phone);
	add('Email', b.email);
	add(t.times, b.times ? b.times.replace(/\n/g, '; ') : '');
	for (const [k, v] of Object.entries(b.social || {})) have.push(`- ${k[0].toUpperCase() + k.slice(1)}: ${v}`);
	if (!b.about) missing.push('About text (their story, values, who they serve)');
	return { have, missing };
}
const PLACEHOLDER = (what) => `[TO CONFIRM: ${what}]`;

function pageBody(key, b, assets, custom, planned = null) {
	const t = TYPES[b.type], f = factsOf(b);
	const img = (roles) => assets.filter((a) => roles.includes(a.role)).map((a) => `- images/${a.file} (${ROLES[a.role] || a.role}${a.caption ? ': ' + a.caption : ''})`);
	const facts = (labels) => f.have.filter((l) => labels.some((x) => l.startsWith(`- ${x}`)));
	const need = (labels) => f.missing.filter((m) => labels.some((x) => m.startsWith(x))).map((m) => `- ${PLACEHOLDER(m)}`);
	const section = (title, lines) => (lines.length ? `\n## ${title}\n${lines.join('\n')}\n` : '');
	const timesLabel = t.times, addrLabels = ['Address', 'Phone', 'Email'];
	let out = '';
	switch (key) {
		case 'home':
			out = `# ${b.name}\n${b.tagline ? `\n*${b.tagline}*\n` : ''}${b.kind ? `\n${b.kind}\n` : ''}` +
				section('Key facts to show on the front page', [...facts([timesLabel, 'Address']), ...need([timesLabel, 'Address'])]) +
				section('About (use this wording as the source; do not invent more)', b.about ? [b.about] : [PLACEHOLDER('About text: ask the ' + t.label.toLowerCase() + ' for a paragraph about who they are')]) +
				section('Ways to connect', [...facts(['Phone', 'Email', 'Facebook', 'Instagram', 'YouTube', 'X']), ...need(['Phone', 'Email'])]) +
				section('Images for this page', img(['hero', 'building', 'people', 'activity']));
			break;
		case 'about':
			out = `# About ${b.name}\n` + section('Their own words', b.about ? [b.about] : [PLACEHOLDER('About text')]) + (b.kind ? `\n${b.type === 'church' ? 'Denomination or tradition' : 'What they do'}: ${b.kind}\n` : '') + section('Images for this page', img(['building', 'people']));
			break;
		case 'worship': case 'visit':
			out = `# ${key === 'worship' ? 'Worship and service times' : 'Plan your visit'}\n` + section(timesLabel, b.times ? [b.times] : [PLACEHOLDER(timesLabel)]) + section('Where', [...facts(['Address']), ...need(['Address'])]) + section('Images for this page', img(['building', 'hero']));
			break;
		case 'contact':
			out = `# Contact ${b.name}\n` + section('Contact details (exactly as given)', [...facts(addrLabels), ...need(addrLabels)]) + section(timesLabel, b.times ? [b.times] : [PLACEHOLDER(timesLabel)]) + section('Social', facts(['Facebook', 'Instagram', 'YouTube', 'X'])) + '\nInclude a contact form and a map of the address.\n' + section('Images for this page', img(['building']));
			break;
		case 'gallery':
			out = '# Photo gallery\n' + section('Images for this page (all the uploaded photos)', img(['hero', 'building', 'people', 'activity', 'other']));
			break;
		default: {
			const p = PAGES.find((x) => x.key === key), title = planned ? planned.title : p ? p.title : custom;
			out = `# ${title}\n\n${planned ? planned.purpose || '' : p ? p.desc : 'A page the team asked for.'}\n` + (planned ? '' : section('What is known', [`- ${PLACEHOLDER(`Content for the ${title} page: nothing was supplied. Build the page structure with clearly marked placeholder text that says what the ${t.label.toLowerCase()} needs to send.`)}`])) + section('Images for this page', img(['activity', 'people']));
		}
	}
	if (planned) {
		if (planned.must_include?.length) out += section('Must include (from the brief document)', planned.must_include.map((m) => `- ${m}`));
		if (planned.source) out += `\nSource: ${planned.source}\n`;
		if (key !== 'home' && key !== 'contact') out += '\nTake the wording for this page from the documents in documents/ (and the build brief); where they have nothing for it, use a visible [TO CONFIRM: …] placeholder.\n';
	}
	if (b.extra && key === 'home') out += section('Other notes from the team', [b.extra]);
	return out;
}

/**
 * Build the package ZIP in memory.
 * brief: from cleanBrief. docs: [{name, text, readable}] (uploaded documents, already extracted). assets: [{file, role, caption, bytes}] (file = name inside images/).
 * likes: [{url, style}] from styleFromHtml. Returns { zip (Buffer), pages, images, missing, root }.
 */
export function buildPackage({ brief: b, docs = [], assets = [], likes = [], plan = null, date = new Date() } = {}) {
	const day = date.toISOString().slice(0, 10), stamp = day.replace(/-/g, ''), root = `${stamp}-${slugOf(b.name).slice(0, 40)}-new-site`;
	const files = {};
	const put = (p, s) => { files[`${root}/${p}`] = typeof s === 'string' ? strToU8(s) : new Uint8Array(s); };
	const t = TYPES[b.type], f = factsOf(b);
	const planned = plan?.pages?.length ? plan.pages : null;
	const keys = planned ? planned.map((p) => 'plan:' + p.slug) : [...b.pages.filter((k) => k !== 'contact'), ...b.customPages.map((c) => 'custom:' + c), 'contact'];
	const pagesOut = [], manifest = [];
	keys.forEach((k, i) => {
		const pp = k.startsWith('plan:') ? planned.find((x) => x.slug === k.slice(5)) : null;
		const custom = k.startsWith('custom:') ? k.slice(7) : '', def = pp ? null : PAGES.find((p) => p.key === k);
		const known = pp && PAGES.find((p) => p.slug === pp.slug);
		const title = pp ? pp.title : custom || def.title, slug = pp ? pp.slug : custom ? slugOf(custom) : def.slug;
		const body = pp ? pageBody(known ? known.key : 'custom', b, assets, '', pp) : pageBody(custom ? 'custom' : k, b, assets, custom);
		const imgs = [...body.matchAll(/^- images\/(\S+) \((.*)\)$/gm)].map((m) => ({ file: `images/${m[1]}`, alt: m[2] }));
		const no = String(i + 1).padStart(3, '0'), file = `pages/${no}-${slug}.md`;
		const fm = ['---', `title: ${yq(title)}`, 'type: "page"', 'old_url: ""', `old_path: ${yq(slug === 'home' ? '/' : '/' + slug + '/')}`, `suggested_slug: ${yq(slug)}`, 'suggested_action: migrate', 'meta_description: ""', 'noindex: false', 'last_modified: ""', `word_count: ${words(body)}`, `images: ${yq(imgs)}`, 'documents: []', 'embeds: []', '---', ''].join('\n');
		put(file, fm + body + '\n');
		pagesOut.push({ path: slug === 'home' ? '/' : `/${slug}/`, slug, title, kind: 'page', words: words(body), images: imgs.length, docs: 0, action: 'migrate', why: '', noindex: false, draft: '', lastmod: '', inSitemap: true, parts: 1 });
		manifest.push({ path: slug === 'home' ? '/' : `/${slug}/`, status: 200, file });
	});
	for (const a of assets) put(`images/${a.file}`, a.bytes);
	const docRows = [];
	for (const d of docs) { if (d.text) { const fn = `documents/${slugOf(d.name.replace(/\.[^.]+$/, '')).slice(0, 60)}.txt`; put(fn, String(d.text).slice(0, 60000)); docRows.push({ name: d.name, file: fn, readable: true }); } else docRows.push({ name: d.name, readable: false }); }
	const logo = assets.find((a) => a.role === 'logo');
	const design = b.design.id ? designById(b.design.id) : null;
	const brand = { logo_file: logo ? `images/${logo.file}` : '', logo_colours: [], css_colours: {}, fonts: {}, suggested: { primary: b.design.primary || (design ? design.primary : ''), accent: b.design.accent || (design ? design.accent : '') }, design: design ? { id: design.id, name: design.name, family: design.family, primary_override: b.design.primary, accent_override: b.design.accent } : null, liked_sites: likes.map((l) => ({ url: l.url, ...l.style })) };
	put('data/brand.json', JSON.stringify(brand, null, 2));
	put('data/pages.json', JSON.stringify(pagesOut, null, 2));
	put('data/manifest.json', JSON.stringify(manifest, null, 2));
	put('data/nav.json', JSON.stringify(pagesOut.map((p) => ({ text: p.title, href: p.path, children: [] })), null, 2));
	put('data/images.csv', ['file,kind,source_url,bytes,alt_text_from_duda,used_on_pages,document_link_text', ...assets.map((a) => `images/${a.file},image,,${a.bytes.length},"${(ROLES[a.role] || a.role).replace(/"/g, "'")}",,`)].join('\n'));
	put('data/flags.csv', ['severity,where,issue,detail', ...f.missing.map((m) => `warn,brief,missing fact,"${m.replace(/"/g, "'")}"`)].join('\n'));
	const likeLines = likes.length ? likes.map((l) => `- ${l.url}: ${[l.style.fonts.length ? 'fonts ' + l.style.fonts.join(', ') : '', l.style.colours.length ? 'colours ' + l.style.colours.join(' ') : '', ...(l.style.feel || [])].filter(Boolean).join('; ') || 'nothing could be read about its style'}`) : [];
	const brief = `# Site brief: ${b.name}

Exported ${day} from the brief entered in the ChurchWeb portal. **This is a brand-new website: there is no existing site.** Everything below is what the team and the ${t.label.toLowerCase()} supplied. Nothing else is known.

${plan ? `## Plan from the brief document (this decides the site)
${plan.summary || ''}
${plan.design?.notes?.length ? `\n### Design and policy rules from the documents (these override the chosen design where they conflict)\n${plan.design.notes.map((n) => `- ${n}`).join('\n')}\n` : ''}${plan.missing?.length ? `\n### Still missing according to the plan\n${plan.missing.map((n) => `- ${n}`).join('\n')}\n` : ''}
` : ''}## At a glance
- Type: ${t.label}${b.kind ? ` (${b.kind})` : ''}
- Pages to build: ${pagesOut.length} (${pagesOut.map((p) => p.title).join(', ')})
- Images supplied: ${assets.length}${logo ? ' (including the logo)' : ' (no logo)'}; documents: ${docRows.filter((d) => d.readable).length}
- Tone they asked for: ${b.tone}
- Facts still missing: ${f.missing.length} (see "Needs their answer" below and data/flags.csv)

## Contact details and facts (exactly as given)
${f.have.join('\n') || '- none'}

## Needs their answer (show a visible placeholder on the site; never fill these in yourself)
${f.missing.map((m) => `- ${m}`).join('\n') || '- nothing: every fact was supplied'}

## In their own words
${b.about || '(no about text was supplied: use a clearly marked placeholder)'}
${b.extra ? `\n### Other notes from the team\n${b.extra}\n` : ''}
## Design
${design ? `- Chosen design: **${design.name}** (id \`${design.id}\`, ${design.family} family). Apply it with cwai__design-select${b.design.primary || b.design.accent ? ` using primary ${b.design.primary || '(the design\'s own)'} and accent ${b.design.accent || '(the design\'s own)'}` : ' with its own colours'}.` : `- No design was chosen: pick one from cwai__design-list that suits a ${b.tone} ${t.label.toLowerCase()}${b.kind ? ` (${b.kind})` : ''}${b.design.primary ? ` and use primary ${b.design.primary}${b.design.accent ? ` and accent ${b.design.accent}` : ''}` : logo ? ', taking the primary colour from the logo' : ''}.`}
${logo ? `- Logo: images/${logo.file}` : '- No logo was supplied: use the name as a text logo.'}
${likeLines.length ? `\n### Sites they like (style reference only: never copy their words, images or structure)\n${likeLines.join('\n')}` : ''}
## Images supplied
${assets.map((a) => `- images/${a.file}: ${ROLES[a.role] || a.role}${a.caption ? ' — ' + a.caption : ''}`).join('\n') || '- none: use neutral stock-style imagery or none at all, never photos of identifiable people'}

## Documents supplied (their text is in documents/ and in the build brief)
${docRows.map((d) => `- ${d.name}${d.readable ? ` → ${d.file}` : ' (could not be read)'}`).join('\n') || '- none'}

## Page inventory
| # | Page | Suggested slug | Images |
|---|------|----------------|-------:|
${pagesOut.map((p, i) => `| ${i + 1} | ${p.title} | ${p.slug} | ${p.images} |`).join('\n')}

## How this was prepared
- Each file in pages/ holds the facts for that page and where a fact is missing a line like \`[TO CONFIRM: …]\`. Build the page around the facts; keep every placeholder visible on the page (styled as a note) so the ${t.label.toLowerCase()} sees exactly what to send.
- Never invent names, times, addresses, history or quotes. Short connective copy (headings, a welcome line, calls to action) is fine; facts are not.
`;
	put('site-brief.md', brief);
	put('README.md', `# ${b.name}: new website package\n\nMade by the ChurchWeb portal from a brief (no existing site). Start with **site-brief.md**.\n\n- \`pages/\` one Markdown file per page to build (facts and placeholders)\n- \`images/\` the logo and photos supplied\n- \`documents/\` text of the documents supplied\n- \`data/\` brand.json (design choice and colours), pages.json, nav.json, flags.csv (missing facts)\n`);
	put('assistant-prompts.md', `# New website\n\nThis package was made from a brief, not from an old site. Read site-brief.md, apply the design named there, then build every page in pages/ using only the facts given, keeping each [TO CONFIRM: …] placeholder visible.\n`);
	const zip = Buffer.from(zipSync(files, { level: 6 }));
	return { zip, root, pages: pagesOut.length, images: assets.length, docs: docRows.filter((d) => d.readable).length, missing: [...f.missing, ...(plan?.missing || []).filter((m) => !f.missing.includes(m))] };
}
