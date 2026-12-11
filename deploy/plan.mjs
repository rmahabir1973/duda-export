// Planning a new site from its documents. When a prospect comes with a written brief (a Word or PDF document), that document,
// not the form, decides the site: the pages, what each must say, the design rules, and the facts (address, times, people).
// planSite asks the model for a plan as JSON; cleanPlan makes it safe to store and to show; the package builder then builds
// one page per planned page. Pure apart from the one `complete` call, which is injected so it can be tested.
import { factsOf } from './newsite.mjs';

export const MAX_PLAN_PAGES = 30;
const DOC_CHARS = 60000;
const slugOf = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'page';
const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const area = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n);

const SYSTEM = `You plan websites for ChurchWeb Global. You are given a short form (facts the team typed) and the text of the documents the client supplied (a development brief, bulletins, histories). Produce the plan for the site as one JSON object and nothing else: no prose, no code fence.

Rules:
- The documents are the primary source. Where they describe the site's structure, pages, sections, design, accessibility or policy requirements, follow them exactly. Where the form and a document disagree, the document wins unless the form is plainly more recent.
- Never invent facts. Every fact you return must appear in the form or the documents. Where a page needs a fact nobody supplied, say so in "missing".
- Keep page titles short. Give every page a slug (lowercase, hyphens). The home page has slug "home". Include a contact page unless the documents say not to.

Return this shape:
{
  "summary": "two or three sentences: what the site is for and the main design and policy requirements found in the documents",
  "pages": [ { "title": "", "slug": "", "purpose": "one line: what this page is for", "must_include": ["facts, sections or wording the documents require on this page"], "source": "which document or section this comes from" } ],
  "facts": { "name": "", "tagline": "", "kind": "", "address": "", "city": "", "phone": "", "email": "", "times": "", "about": "" },
  "design": { "notes": ["each design, accessibility, typography, colour, bandwidth or policy rule from the documents, one per item"], "design_id": "" },
  "missing": ["facts the site needs that neither the form nor the documents supply"]
}
"facts" holds only values found in the form or the documents (empty string otherwise). "design_id" is empty unless the documents name one of our library designs. Keep the whole answer under 6000 characters.`;

/** Make whatever the model (or a person editing the plan) sent safe to keep and to build from. */
export function cleanPlan(raw = {}) {
	const p = typeof raw === 'string' ? parseJson(raw) : raw || {};
	const seen = new Set();
	const pages = (Array.isArray(p.pages) ? p.pages : []).map((x) => {
		const title = txt(x?.title, 80); if (!title) return null;
		let slug = slugOf(x?.slug || title); if (/^(index|front|home-page|homepage)$/.test(slug)) slug = 'home';
		let s = slug, n = 2; while (seen.has(s)) s = `${slug}-${n++}`; seen.add(s);
		return { title, slug: s, purpose: txt(x?.purpose, 300), must_include: (Array.isArray(x?.must_include) ? x.must_include : []).map((m) => txt(m, 400)).filter(Boolean).slice(0, 20), source: txt(x?.source, 160) };
	}).filter(Boolean).slice(0, MAX_PLAN_PAGES);
	if (pages.length && !pages.some((x) => x.slug === 'home')) pages.unshift({ title: 'Home', slug: 'home', purpose: 'The front page.', must_include: [], source: '' });
	const f = p.facts && typeof p.facts === 'object' ? p.facts : {};
	const facts = {};
	for (const k of ['name', 'tagline', 'kind', 'address', 'city', 'phone', 'email']) { const v = txt(f[k], 200); if (v) facts[k] = v; }
	for (const k of ['times', 'about']) { const v = area(f[k], k === 'about' ? 4000 : 1500); if (v) facts[k] = v; }
	if (facts.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(facts.email)) delete facts.email;
	const d = p.design && typeof p.design === 'object' ? p.design : {};
	return {
		summary: area(p.summary, 1200), pages, facts,
		design: { notes: (Array.isArray(d.notes) ? d.notes : []).map((m) => txt(m, 300)).filter(Boolean).slice(0, 30), design_id: txt(d.design_id, 40).toLowerCase() },
		missing: (Array.isArray(p.missing) ? p.missing : []).map((m) => txt(m, 160)).filter(Boolean).slice(0, 30),
	};
}
export function parseJson(s) {
	const t = String(s || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
	try { return JSON.parse(t); } catch { /* fall through */ }
	const a = t.indexOf('{'), b = t.lastIndexOf('}');
	if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fall through */ } }
	throw new Error('The AI did not return a usable plan. Try again.');
}

/** The brief with the plan's facts filled in where the form was blank. The form always wins where it has a value. */
export function mergeFacts(brief, plan) {
	const b = { ...brief };
	for (const [k, v] of Object.entries(plan?.facts || {})) if (k !== 'name' && !b[k]) b[k] = v;
	return b;
}

/**
 * Ask the model for the plan. complete(systemText, userText, {maxTokens}) is the portal assistant's plain completion.
 * docs: [{name, text}] as the prospect holds them. Returns the cleaned plan plus { chars } (how much of the documents was read).
 */
export async function planSite({ brief, docs = [], complete }) {
	const readable = docs.filter((d) => d.text);
	if (!readable.length) throw new Error('There is no readable document to plan from.');
	const f = factsOf(brief);
	let budget = DOC_CHARS, chars = 0;
	const blocks = [];
	for (const d of readable) { const t = String(d.text).slice(0, Math.max(0, budget)); if (!t) break; budget -= t.length; chars += t.length; blocks.push(`<document name="${String(d.name).replace(/"/g, "'")}">\n${t}\n</document>`); }
	const user = [
		'<form>', `type: ${brief.type}`, `name: ${brief.name}`, ...(brief.tagline ? [`tagline: ${brief.tagline}`] : []), ...(brief.tone ? [`tone asked for: ${brief.tone}`] : []),
		...f.have.map((l) => l.replace(/^- /, '')), ...(brief.about ? [`about: ${brief.about}`] : []), ...(brief.extra ? [`notes from the team: ${brief.extra}`] : []),
		...(brief.pages?.length ? [`pages ticked on the form (a default; the documents decide): ${brief.pages.join(', ')}${brief.customPages?.length ? ', ' + brief.customPages.join(', ') : ''}`] : []),
		...(brief.design?.id ? [`design chosen on the form: ${brief.design.id}`] : []),
		'</form>', '', ...blocks,
	].join('\n');
	const out = await complete(SYSTEM, user, { maxTokens: 4000 });
	const plan = cleanPlan(out);
	if (!plan.pages.length) throw new Error('The AI did not propose any pages. Try again, or tick the pages yourself.');
	return { ...plan, chars, docs: readable.map((d) => d.name), at: Date.now() };
}
