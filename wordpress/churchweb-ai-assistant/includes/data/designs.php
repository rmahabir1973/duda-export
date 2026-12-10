<?php
/**
 * Design library data: 5 families (layout language) x 5 variants (palette + fonts) = 25 designs.
 * A "design" is a build spec the assistant follows, not a theme: colours, type, shape, header/footer/hero rules, section recipes.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$serif = 'Georgia, "Times New Roman", serif';
$sans  = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

$families = array(
	'classic'   => array(
		'name'    => 'Traditional & stately',
		'mood'    => 'Dignified, reverent and established. Serif headings, thin gold or stone rules, a large photo hero and a calm, ordered layout.',
		'best_for' => 'Established congregations, heritage buildings, liturgical or formal worship.',
		'dark'    => false,
		'radius'  => 4, 'radius_lg' => 6, 'shadow' => '0 1px 2px rgba(0,0,0,.06)',
		'section_y' => 'clamp(56px, 8vw, 104px)', 'container' => 1140,
		'heading' => array( 'weight' => 600, 'case' => 'none', 'tracking' => '0', 'serif' => true ),
		'button'  => 'square',
		'header'  => 'Centered logo or church name on top, main menu in a single row underneath, thin accent rule below. A slim top bar with service times and phone is optional. Sticky on scroll is not needed.',
		'hero'    => 'Full-width photo of the building or congregation with a dark primary-tinted overlay (about 55%), centred serif headline, a one-line welcome and two buttons (Plan your visit, Service times). 70vh tall.',
		'page_header' => 'Narrow band in the primary colour with the page title centred in the on-primary colour and a short accent rule beneath it.',
		'footer'  => 'Dark primary-dark footer, four columns: about and address, service times, quick links, contact and social. Thin accent rule above the copyright line.',
		'sections' => array(
			'Welcome: centred serif intro paragraph with a short accent rule above it.',
			'Service times band: three evenly spaced columns on the surface colour (day, time, place).',
			'Ministries: three cards with image on top, serif title, two lines of text and a text link.',
			'Scripture or pastor quote band: primary background, large italic serif quote.',
			'Upcoming events: list of three with date block on the left.',
			'Visit us: address, map and a Plan your visit button.',
		),
		'features' => array( 'Serif headings', 'Photo hero', 'Gold rules', 'Four-column footer' ),
	),
	'modern'    => array(
		'name'    => 'Modern & clean',
		'mood'    => 'Fresh, open and confident. Sans-serif type, generous whitespace, soft shadows and rounded corners.',
		'best_for' => 'Growing or newer congregations, families and young adults, churches wanting a current look.',
		'dark'    => false,
		'radius'  => 12, 'radius_lg' => 20, 'shadow' => '0 6px 24px rgba(16,24,40,.08)',
		'section_y' => 'clamp(64px, 9vw, 120px)', 'container' => 1180,
		'heading' => array( 'weight' => 700, 'case' => 'none', 'tracking' => '-0.01em', 'serif' => false ),
		'button'  => 'pill',
		'header'  => 'Logo on the left, menu on the right, a primary pill button (Plan your visit) as the last item. White background, sticky with a soft shadow after scrolling.',
		'hero'    => 'Split layout: headline, short text and two buttons on the left; a large rounded photo on the right. Small eyebrow label above the headline with the service time.',
		'page_header' => 'Left-aligned page title on the surface colour with a one-line intro and breadcrumbs. Generous padding.',
		'footer'  => 'Light surface footer with a large logo and short blurb, three link columns and a newsletter or contact button. Small copyright row with a hairline above.',
		'sections' => array(
			'Hero with service time eyebrow.',
			'Three feature cards on the surface colour: Visit, Worship, Get involved, each with a simple line icon.',
			'About: image left, text right, with a text link.',
			'Latest sermon: large rounded video or image card with title, speaker and a listen button.',
			'Events: horizontal three-card row with date chips.',
			'Call to action: full-width primary band with one headline and one button.',
		),
		'features' => array( 'Pill buttons', 'Split hero', 'Soft shadows', 'Sticky header' ),
	),
	'community' => array(
		'name'    => 'Warm & welcoming',
		'mood'    => 'Friendly, inclusive and homely. Rounded shapes, warm colours, big smiling photos and a clear "come as you are" tone.',
		'best_for' => 'Family-oriented, neighbourhood and multigenerational congregations; churches that want to feel approachable.',
		'dark'    => false,
		'radius'  => 20, 'radius_lg' => 28, 'shadow' => '0 8px 28px rgba(60,40,20,.10)',
		'section_y' => 'clamp(60px, 8vw, 108px)', 'container' => 1160,
		'heading' => array( 'weight' => 700, 'case' => 'none', 'tracking' => '0', 'serif' => false ),
		'button'  => 'pill',
		'header'  => 'Logo left, menu right, a warm accent button for "I\'m new". Rounded bar on a cream background, not sticky.',
		'hero'    => 'Large community photo with a soft warm overlay; a white rounded card overlapping the bottom with "Join us this Sunday", the time and a Plan your visit button.',
		'page_header' => 'Soft rounded banner in a light tint of the primary colour with the title and a friendly one-line intro; a gentle curved bottom edge.',
		'footer'  => 'Cream footer with a curved top edge, address and times on the left, links in the middle, social icons and a warm "Say hello" button on the right.',
		'sections' => array(
			'Hero with the overlapping welcome card.',
			'"New here?" row of three rounded icon cards: What to expect, Kids and youth, Find us.',
			'Our story: photo collage (two or three rounded images) with a short heartfelt paragraph.',
			'Ministries and groups: four rounded tiles on tinted backgrounds.',
			'This week: upcoming events as rounded cards with date badges.',
			'Words from the community: one short testimonial in a large rounded quote card.',
		),
		'features' => array( 'Rounded shapes', 'Overlapping welcome card', 'Warm tints', 'Friendly tone' ),
	),
	'bold'      => array(
		'name'    => 'Bold & contemporary',
		'mood'    => 'Striking, high-contrast and energetic. Big uppercase headlines, solid colour blocks and full-bleed imagery.',
		'best_for' => 'Contemporary worship, youth and young adult ministries, churches that want to stand out.',
		'dark'    => true,
		'radius'  => 4, 'radius_lg' => 8, 'shadow' => 'none',
		'section_y' => 'clamp(64px, 9vw, 128px)', 'container' => 1240,
		'heading' => array( 'weight' => 800, 'case' => 'uppercase', 'tracking' => '0.02em', 'serif' => false ),
		'button'  => 'square',
		'header'  => 'Transparent over the hero with logo left and menu right in light text; becomes solid on scroll. A bright accent button as the last item.',
		'hero'    => 'Full-bleed, full-height photo or video with a dark gradient; a huge uppercase headline (clamp up to 7rem), a single line below and one accent button. Service time bar pinned to the bottom.',
		'page_header' => 'Tall dark band with a very large uppercase page title and an accent underline bar.',
		'footer'  => 'Near-black footer with a giant church name, link columns in small caps and an accent button. Minimal copyright row.',
		'sections' => array(
			'Full-bleed hero with the service time bar.',
			'Big statement: one huge sentence about the church mission on a solid primary block.',
			'Watch: latest sermon as a large 16:9 card with a play button, plus two smaller cards.',
			'Get connected: four large tiles with uppercase labels and arrows, alternating primary and surface blocks.',
			'Events: bold horizontal rows with large date numerals.',
			'Give / Plan a visit: split accent and surface blocks.',
		),
		'features' => array( 'Uppercase headlines', 'Full-bleed hero', 'Solid colour blocks', 'High contrast' ),
	),
	'minimal'   => array(
		'name'    => 'Minimal & editorial',
		'mood'    => 'Quiet, thoughtful and literary. Lots of white space, refined type, hairline borders and no decoration.',
		'best_for' => 'Contemplative, reflective or arts-minded congregations; churches with strong writing or music programmes.',
		'dark'    => false,
		'radius'  => 0, 'radius_lg' => 2, 'shadow' => 'none',
		'section_y' => 'clamp(72px, 10vw, 144px)', 'container' => 1040,
		'heading' => array( 'weight' => 500, 'case' => 'none', 'tracking' => '-0.005em', 'serif' => true ),
		'button'  => 'outline',
		'header'  => 'Church name in the serif at the left, menu on the right in small sentence-case text, a hairline rule underneath. White background, no button.',
		'hero'    => 'Text-led: a large serif headline and one short paragraph on the left two-thirds, one modest photo below or beside it. No overlay, no full-bleed image.',
		'page_header' => 'Just the page title in large serif with a small grey intro line, a hairline rule beneath. No background colour.',
		'footer'  => 'Plain footer with a hairline rule above, address and times in two quiet columns, a short link row and the copyright.',
		'sections' => array(
			'Text hero with one photo.',
			'Intro paragraph in a narrow column, large type.',
			'This Sunday: a quiet two-column block with time, place and the sermon title.',
			'From the pastor: a short essay excerpt with a read-more link.',
			'Events and sermons as plain lists with dates, separated by hairlines.',
			'Contact: address, email and a simple link, no form decoration.',
		),
		'features' => array( 'Serif type', 'Hairline borders', 'Lots of whitespace', 'Text-led hero' ),
	),
);

$fonts = array(
	'Playfair Display' => $serif, 'Libre Baskerville' => $serif, 'Lora' => $serif, 'Cormorant Garamond' => $serif, 'Merriweather' => $serif,
	'Newsreader' => $serif, 'DM Serif Display' => $serif, 'Fraunces' => $serif, 'Libre Caslon Text' => $serif,
	'Source Sans 3' => $sans, 'Lato' => $sans, 'Open Sans' => $sans, 'Montserrat' => $sans, 'Nunito Sans' => $sans, 'Inter' => $sans, 'Poppins' => $sans,
	'DM Sans' => $sans, 'Manrope' => $sans, 'Work Sans' => $sans, 'Nunito' => $sans, 'Quicksand' => $sans, 'Oswald' => $sans, 'Archivo' => $sans, 'Barlow Condensed' => $sans, 'Barlow' => $sans,
);

// id => [name, primary, accent, bg, surface, text, heading font, body font, short description]
$variants = array(
	'classic' => array(
		array( 'Heritage Burgundy', '#7B1E3A', '#B8893B', '#FBF8F3', '#FFFFFF', '#2B2226', 'Playfair Display', 'Source Sans 3', 'Deep burgundy with antique gold on warm paper.' ),
		array( 'Cathedral Navy', '#1F3A5F', '#B8964F', '#F7F6F2', '#FFFFFF', '#1E2530', 'Libre Baskerville', 'Lato', 'Navy and brass: classic, calm and trustworthy.' ),
		array( 'Evergreen Chapel', '#2F5D46', '#A8803F', '#F8F7F1', '#FFFFFF', '#1F2A24', 'Lora', 'Open Sans', 'Forest green with bronze accents.' ),
		array( 'Stone & Gold', '#4A4A55', '#B8860B', '#F5F3EE', '#FFFFFF', '#26262B', 'Cormorant Garamond', 'Montserrat', 'Warm grey stone with a rich gold highlight.' ),
		array( 'Advent Purple', '#5B2A7D', '#B8860B', '#FAF7FB', '#FFFFFF', '#261A2E', 'Merriweather', 'Nunito Sans', 'Liturgical purple with gold.' ),
	),
	'modern' => array(
		array( 'Clear Sky', '#1D6FD1', '#E2631F', '#FFFFFF', '#F4F7FB', '#14202E', 'Inter', 'Inter', 'Bright blue with a warm orange spark.' ),
		array( 'Teal Fresh', '#0E7C86', '#C98A0B', '#FFFFFF', '#F1F8F8', '#10272A', 'Poppins', 'DM Sans', 'Fresh teal and amber.' ),
		array( 'Indigo Light', '#4B4FD1', '#0F8F83', '#FFFFFF', '#F5F5FD', '#1A1B3A', 'Manrope', 'Manrope', 'Modern indigo with a mint-teal accent.' ),
		array( 'Forest Modern', '#2E7D5B', '#D4552D', '#FCFCFA', '#F0F5F2', '#17261F', 'DM Sans', 'DM Sans', 'Natural green with a terracotta accent.' ),
		array( 'Berry Bright', '#C2255C', '#1F7A8C', '#FFFFFF', '#FBF3F6', '#2A1A22', 'Work Sans', 'Work Sans', 'Berry pink with deep teal.' ),
	),
	'community' => array(
		array( 'Sunrise', '#C2501B', '#2F7F79', '#FFF9F2', '#FFFFFF', '#3A2A20', 'Fraunces', 'Nunito', 'Warm sunrise orange with teal.' ),
		array( 'Harvest', '#A55A14', '#4F7942', '#FBF6EC', '#FFFFFF', '#33261A', 'Lora', 'Nunito', 'Autumn amber with leaf green.' ),
		array( 'Meadow', '#2F7D4B', '#C47F12', '#F6FBF5', '#FFFFFF', '#1F3326', 'Quicksand', 'Nunito', 'Fresh meadow green and honey.' ),
		array( 'Ocean Breeze', '#217A9E', '#C23A22', '#F3FAFC', '#FFFFFF', '#17303A', 'Poppins', 'Nunito', 'Sea blue with coral.' ),
		array( 'Blossom', '#B83B68', '#2F7A6D', '#FFF7F9', '#FFFFFF', '#3A1F2A', 'Fraunces', 'Quicksand', 'Soft blossom pink with sage teal.' ),
	),
	'bold' => array(
		array( 'Midnight', '#6A9BFF', '#FFC933', '#0F1420', '#1A2133', '#F2F4F8', 'Montserrat', 'Inter', 'Midnight navy with electric blue and gold.' ),
		array( 'Ember', '#FF5A36', '#FFD166', '#17120F', '#241B16', '#F6EFE9', 'Oswald', 'Inter', 'Charcoal with ember orange.' ),
		array( 'Electric Violet', '#A58BFA', '#22D3A6', '#120E22', '#1E1836', '#F3F0FF', 'Archivo', 'Inter', 'Deep violet with neon mint.' ),
		array( 'Concrete', '#111111', '#E63946', '#F2F2F0', '#FFFFFF', '#111111', 'Barlow Condensed', 'Barlow', 'Light concrete, black blocks and a red signal.' ),
		array( 'Citrus', '#0B6E4F', '#E8A200', '#FFFFFF', '#F4F4EA', '#0E1A0E', 'Archivo', 'Inter', 'Deep green and bright citrus yellow on white.' ),
	),
	'minimal' => array(
		array( 'Paper', '#1F2937', '#9A5B3C', '#FFFFFF', '#F7F5F2', '#1F2937', 'Newsreader', 'Inter', 'Ink on white with a copper note.' ),
		array( 'Linen', '#3F4B3C', '#8F6A3F', '#FAF9F6', '#F1EFE9', '#232820', 'Cormorant Garamond', 'Work Sans', 'Olive and linen, understated and natural.' ),
		array( 'Ink & Rose', '#222222', '#B4506B', '#FFFFFF', '#F6F1F2', '#222222', 'DM Serif Display', 'DM Sans', 'Black ink with a single rose accent.' ),
		array( 'Slate Blue', '#34506B', '#A8742A', '#FCFCFB', '#F0F3F6', '#1D2733', 'Fraunces', 'Inter', 'Slate blue with a brass note.' ),
		array( 'Sandstone', '#7A5C45', '#3E6B6B', '#FDFBF7', '#F3EDE4', '#2C241E', 'Libre Caslon Text', 'Work Sans', 'Warm sandstone with muted teal.' ),
	),
);

$out = array();
foreach ( $variants as $fam => $rows ) {
	foreach ( $rows as $i => $v ) {
		$id        = $fam . '-' . ( $i + 1 );
		$out[ $id ] = array(
			'id'        => $id,
			'family'    => $fam,
			'name'      => $v[0],
			'summary'   => $v[8],
			'palette'   => array( 'primary' => $v[1], 'accent' => $v[2], 'bg' => $v[3], 'surface' => $v[4], 'text' => $v[5] ),
			'fonts'     => array(
				'heading' => array( 'family' => $v[6], 'stack' => '"' . $v[6] . '", ' . $fonts[ $v[6] ] ),
				'body'    => array( 'family' => $v[7], 'stack' => '"' . $v[7] . '", ' . $fonts[ $v[7] ] ),
			),
		);
	}
}

return array( 'families' => $families, 'designs' => $out );
