// The AI Assistant plugin's design library (includes/data/designs.php), mirrored here so the portal can offer the same 25 designs when a new site is set up.
// Keep the two in step: the id is what the build applies (cwai__design-select), the colours are only for the swatches on screen.
export const FAMILIES = {
	classic: { name: "Traditional & stately", bestFor: "Established congregations, heritage buildings, liturgical or formal worship." },
	modern: { name: "Modern & clean", bestFor: "Growing or newer congregations, families and young adults, churches wanting a current look." },
	community: { name: "Warm & welcoming", bestFor: "Family-oriented, neighbourhood and multigenerational congregations; churches that want to feel approachable." },
	bold: { name: "Bold & contemporary", bestFor: "Contemporary worship, youth and young adult ministries, churches that want to stand out." },
	minimal: { name: "Minimal & editorial", bestFor: "Contemplative, reflective or arts-minded congregations; churches with strong writing or music programmes." },
};
export const DESIGNS = [
	{ id: "classic-1", family: "classic", name: "Heritage Burgundy", summary: "Deep burgundy with antique gold on warm paper.", primary: "#7B1E3A", accent: "#B8893B", bg: "#FBF8F3" },
	{ id: "classic-2", family: "classic", name: "Cathedral Navy", summary: "Navy and brass: classic, calm and trustworthy.", primary: "#1F3A5F", accent: "#B8964F", bg: "#F7F6F2" },
	{ id: "classic-3", family: "classic", name: "Evergreen Chapel", summary: "Forest green with bronze accents.", primary: "#2F5D46", accent: "#A8803F", bg: "#F8F7F1" },
	{ id: "classic-4", family: "classic", name: "Stone & Gold", summary: "Warm grey stone with a rich gold highlight.", primary: "#4A4A55", accent: "#B8860B", bg: "#F5F3EE" },
	{ id: "classic-5", family: "classic", name: "Advent Purple", summary: "Liturgical purple with gold.", primary: "#5B2A7D", accent: "#B8860B", bg: "#FAF7FB" },
	{ id: "modern-1", family: "modern", name: "Clear Sky", summary: "Bright blue with a warm orange spark.", primary: "#1D6FD1", accent: "#E2631F", bg: "#FFFFFF" },
	{ id: "modern-2", family: "modern", name: "Teal Fresh", summary: "Fresh teal and amber.", primary: "#0E7C86", accent: "#C98A0B", bg: "#FFFFFF" },
	{ id: "modern-3", family: "modern", name: "Indigo Light", summary: "Modern indigo with a mint-teal accent.", primary: "#4B4FD1", accent: "#0F8F83", bg: "#FFFFFF" },
	{ id: "modern-4", family: "modern", name: "Forest Modern", summary: "Natural green with a terracotta accent.", primary: "#2E7D5B", accent: "#D4552D", bg: "#FCFCFA" },
	{ id: "modern-5", family: "modern", name: "Berry Bright", summary: "Berry pink with deep teal.", primary: "#C2255C", accent: "#1F7A8C", bg: "#FFFFFF" },
	{ id: "community-1", family: "community", name: "Sunrise", summary: "Warm sunrise orange with teal.", primary: "#C2501B", accent: "#2F7F79", bg: "#FFF9F2" },
	{ id: "community-2", family: "community", name: "Harvest", summary: "Autumn amber with leaf green.", primary: "#A55A14", accent: "#4F7942", bg: "#FBF6EC" },
	{ id: "community-3", family: "community", name: "Meadow", summary: "Fresh meadow green and honey.", primary: "#2F7D4B", accent: "#C47F12", bg: "#F6FBF5" },
	{ id: "community-4", family: "community", name: "Ocean Breeze", summary: "Sea blue with coral.", primary: "#217A9E", accent: "#C23A22", bg: "#F3FAFC" },
	{ id: "community-5", family: "community", name: "Blossom", summary: "Soft blossom pink with sage teal.", primary: "#B83B68", accent: "#2F7A6D", bg: "#FFF7F9" },
	{ id: "bold-1", family: "bold", name: "Midnight", summary: "Midnight navy with electric blue and gold.", primary: "#6A9BFF", accent: "#FFC933", bg: "#0F1420" },
	{ id: "bold-2", family: "bold", name: "Ember", summary: "Charcoal with ember orange.", primary: "#FF5A36", accent: "#FFD166", bg: "#17120F" },
	{ id: "bold-3", family: "bold", name: "Electric Violet", summary: "Deep violet with neon mint.", primary: "#A58BFA", accent: "#22D3A6", bg: "#120E22" },
	{ id: "bold-4", family: "bold", name: "Concrete", summary: "Light concrete, black blocks and a red signal.", primary: "#111111", accent: "#E63946", bg: "#F2F2F0" },
	{ id: "bold-5", family: "bold", name: "Citrus", summary: "Deep green and bright citrus yellow on white.", primary: "#0B6E4F", accent: "#E8A200", bg: "#FFFFFF" },
	{ id: "minimal-1", family: "minimal", name: "Paper", summary: "Ink on white with a copper note.", primary: "#1F2937", accent: "#9A5B3C", bg: "#FFFFFF" },
	{ id: "minimal-2", family: "minimal", name: "Linen", summary: "Olive and linen, understated and natural.", primary: "#3F4B3C", accent: "#8F6A3F", bg: "#FAF9F6" },
	{ id: "minimal-3", family: "minimal", name: "Ink & Rose", summary: "Black ink with a single rose accent.", primary: "#222222", accent: "#B4506B", bg: "#FFFFFF" },
	{ id: "minimal-4", family: "minimal", name: "Slate Blue", summary: "Slate blue with a brass note.", primary: "#34506B", accent: "#A8742A", bg: "#FCFCFB" },
	{ id: "minimal-5", family: "minimal", name: "Sandstone", summary: "Warm sandstone with muted teal.", primary: "#7A5C45", accent: "#3E6B6B", bg: "#FDFBF7" },
];
export const designById = (id) => DESIGNS.find((d) => d.id === String(id || "").trim().toLowerCase()) || null;
export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const cleanHex = (v) => { const s = String(v || "").trim(); if (!s) return ""; const h = s.startsWith("#") ? s : "#" + s; return HEX_RE.test(h) ? h.toUpperCase() : ""; };
