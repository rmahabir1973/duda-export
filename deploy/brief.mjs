// The design brief the AI Assistant gets when it builds a church's preview site from the exported ZIP.
// Pure text building (no I/O) so it can be tested. The mandate: build a modern, good-looking site on its own, choose the template and colours itself,
// and only ask a person when it truly cannot go on. A preview runs on its own; a full site may ask about duplicates and conflicts.

export const KEY_PAGES = ['Home', 'About', 'Worship or Services', 'Events', 'Contact', 'Ministries'];

/** Plain text of supporting documents, trimmed so the brief stays a sensible size. */
function docsBlock(docs) {
	const withText = (docs || []).filter((d) => d.text);
	const others = (docs || []).filter((d) => !d.text);
	const out = [];
	let room = 30000; // total characters of documents in one brief
	for (const d of withText) {
		const each = Math.max(1500, Math.min(12000, room));
		const t = String(d.text).slice(0, each);
		room -= t.length;
		out.push(`### ${d.name}\n${t}${String(d.text).length > t.length ? '\n[…shortened]' : ''}`);
	}
	if (others.length) out.push('Attached but could not be read (use only if the page text refers to them): ' + others.map((d) => d.name).join(', '));
	return out.length ? out.join('\n\n') : '';
}

export function buildBrief({ name, domain, platform, mode, notes, docs, existing, source = 'export', design = null, missing = [], plan = null }) {
	const preview = mode !== 'full';
	const extra = docsBlock(docs);
	if (source === 'new') return newSiteBrief({ name, notes, extra, existing, design, missing, plan });
	const lines = [
		`# Build the website for ${name}`,
		'',
		'## Your mandate',
		`Build a **modern, welcoming, well-designed church website** for ${name}${domain ? ` (currently at ${domain}${platform ? `, built on ${platform}` : ''})` : ''} from the exported content package.`,
		'Use everything you know about church websites, good design and accessibility. Decide for yourself:',
		'- which template and page layouts suit this church (size, tone, denomination, how they describe themselves);',
		'- a colour scheme and fonts that fit them (use their existing logo and brand colours if the package shows them, otherwise choose well);',
		'- how to arrange the content so a first-time visitor finds service times, location, who they are and how to get in touch within seconds.',
		'',
		'## How to work',
		'- Work on your own from start to finish. Make sensible judgement calls and keep going.',
		'- **Only ask a person a question when you cannot go on without their help.** If you do ask, ask one clear question at a time, in plain words, and offer a suggested answer so they can reply with one click.',
		'- Nobody is watching this build live, so the usual advice to "plan first and wait for answers" does not apply. Choose the design (cwai__design-list, then apply it with your own colours if the church\'s brand colours suit), apply it, then build the pages one at a time without waiting.',
		'- Never delete anything. Build new pages as drafts, then publish the finished ones when the site is complete so the preview shows them.',
		'- Keep every real fact exactly as the church wrote it: times, addresses, names, phone numbers, email addresses. Never invent content. Where something is missing, leave it out rather than guess.',
		'- Do not use photos of identifiable people (members, children) unless the package clearly marks them as public-facing. Write real alt text for every image.',
		'- The site must be hidden from search engines (Preview Mode stays on) and use the simple staff view.',
		'',
		'## What to build',
	];
	if (preview) {
		lines.push(
			`This is a **preview** to show the church what is possible. Build only the key pages: ${KEY_PAGES.join(', ')}. If the package has no page for one of them, skip it.`,
			'Do not stop to ask about duplicates, extra pages or minor gaps. Pick the best version of anything repeated and move on.',
		);
	} else {
		if (existing) lines.push('A preview of this site already exists on this WordPress site: the key pages are built, the design (template, colours, fonts) is chosen and the header and footer are in place. **Keep that design and those pages exactly as they are, and add the rest of the site in the same style.** Do not rebuild or duplicate the pages that exist (check the existing pages first, then update them only if the package has clearly fuller content).', '');
		lines.push(
			'This is the **full site**. Build every page in the package.',
			'You may ask about things only the church can settle: pages that look like duplicates, pages that look out of date, or content that contradicts itself. Group these into as few questions as you can.',
		);
	}
	if (notes) lines.push('', '## Notes from our team', String(notes).slice(0, 2000));
	if (extra) lines.push('', '## Extra information supplied by the team', extra);
	lines.push(
		'', '## How to talk to the team (important)',
		'- If you truly need an answer from a person, end your message with a line starting `QUESTION:` followed by one clear question. Optionally add a next line starting `OPTIONS:` with up to 4 short suggested answers separated by `|`. Then stop.',
		'- When the whole site is built, end your message with a line starting `DONE:` followed by a short summary: pages built, the template and colours you chose, and anything a person should check.',
		'- Any other message means "keep going".',
	);
	return lines.join('\n');
}

/** The brief for a brand-new site: there is no old site, the package holds facts and placeholders, and a design was (usually) chosen in the portal. */
function newSiteBrief({ name, notes, extra, existing, design, missing, plan }) {
	const lines = [
		`# Build the new website for ${name}`,
		'',
		'## Your mandate',
		`Build a **modern, welcoming, well-designed website** for ${name}. **There is no existing website.** The package you imported holds everything that is known: the facts the team entered (site-brief.md), one file per page in pages/ with the facts for that page, the logo and photos in images/, and the text of any documents they supplied.`,
		'Use everything you know about good church and community websites, design and accessibility. Decide for yourself how to arrange each page so a first-time visitor finds the key times, the location, who they are and how to get in touch within seconds.',
		'',
		...(plan ? ['## The plan (from the client\'s own brief document: it decides the site)', plan.summary || '', `Build exactly these pages, in this order: ${plan.pages.map((p) => `${p.title} (/${p.slug})`).join(', ')}. Each page file in pages/ says what it must include and which part of the documents it comes from; the documents\' own wording is the source for the copy.`, ...(plan.design?.notes?.length ? ['', 'Design, accessibility and policy rules from the documents. **These override the chosen design where they conflict**, and a policy rule (for example "no AI-generated content in section X", "do not publish without approval") is binding: keep such sections as drafts and say so in your DONE summary.', ...plan.design.notes.map((n) => `- ${n}`)] : []), ''] : []),
		'## The design',
		design?.id ? `The team chose the design **${design.name}** (id \`${design.id}\`). Apply it first with cwai__design-select${design.primary || design.accent ? `, passing primary ${design.primary || 'unset'} and accent ${design.accent || 'unset'}` : ''}, then follow its how_to_apply steps. Do not pick a different design.` : 'No design was chosen. Read the Design section of site-brief.md (the tone, the sites they like, the logo) and choose the best fit from cwai__design-list yourself, then apply it. Do not stop to ask which design to use.',
		'',
		'## The honesty rule (most important)',
		'- The site must contain **only the facts in the package**: names, times, addresses, phone numbers, email addresses, history, beliefs, people. Never invent any of these, and never fill a gap with something that sounds plausible.',
		'- Where a page file says `[TO CONFIRM: …]`, put a clearly visible placeholder on the page in its place (for example a short highlighted note: "Service times — to be confirmed") so the client sees exactly what they still need to send. Keep the wording of the placeholder short and polite.',
		missing.length ? `- Facts known to be missing: ${missing.join('; ')}.` : '- Every fact was supplied, so no placeholders should be needed.',
		'- Short connective copy is fine and expected: headings, a one-line welcome, section intros, calls to action ("Join us this Sunday", "Get in touch"). Facts are not.',
		'- Use only the images in the package. If a page has none, leave a neutral layout rather than adding photos of people.',
		'',
		'## How to work',
		'- Work on your own from start to finish. Make sensible judgement calls and keep going.',
		'- **Only ask a person a question when you cannot go on without their help.** A missing fact is never a reason to ask: use the placeholder.',
		'- Nobody is watching this build live. Apply the design, then build the pages one at a time without waiting: Home first, then the rest in the order of pages/.',
		'- Never delete anything. Build new pages as drafts, then publish the finished ones when the site is complete so the preview shows them. Build the main menu from data/nav.json.',
		'- Write real alt text for every image. The site must be hidden from search engines (Preview Mode stays on) and use the simple staff view.',
	];
	if (existing) lines.push('', 'A preview of this site already exists on this WordPress site: keep its design and pages exactly as they are and add or complete the rest in the same style.');
	if (notes) lines.push('', '## Notes from our team', String(notes).slice(0, 2000));
	if (extra) lines.push('', plan ? '## The documents (the primary source: structure, wording, rules and facts come from here)' : '## Documents supplied (use their facts; quote their wording where it fits)', extra);
	lines.push(
		'', '## How to talk to the team (important)',
		'- If you truly need an answer from a person, end your message with a line starting `QUESTION:` followed by one clear question. Optionally add a next line starting `OPTIONS:` with up to 4 short suggested answers separated by `|`. Then stop.',
		'- When the whole site is built, end your message with a line starting `DONE:` followed by a short summary: pages built, the design and colours applied, and the list of placeholders left on the site that the client must answer.',
		'- Any other message means "keep going".',
	);
	return lines.join('\n');
}
