# Design plan: Dharini Vastra store

**Idea:** a silk showroom where cloth is unfolded for you. Photographs are large and unboxed. Structure comes from the saree itself: body, border, pallu.

## Colour
CSS variables in `src/styles.css`, used through Tailwind (`bg-surface`, `text-ink`, `bg-primary`). No hex values in components.
Values are the ones in the brief. Additions, because the brief's pairs do not all pass AA as text:
- `accent`: links and small emphasis. Maroon on light, soft gold on dark (maroon on wine black is only about 2.5:1).
- `on-primary`: text on maroon fills. `danger`, `success`: messages.
- `line`: hairlines. Gold on light backgrounds is for borders, ornament and large shapes only, never small text.

## Type
Cormorant Garamond 500/600 for headings, set large and tight. Mulish variable for everything else. Both bundled.
Scale (fluid): hero 44-96, h1 36-60, h2 30-48, h3 22-28, body 16-17, small 14. Sentence case everywhere. No all-caps labels, no small label above headings.

## Shape
Corners are nearly square (3px), like a folded cloth. The one curve is the temple arch (`.arch`), used for category tiles and one lookbook picture only. No drop-shadow cards.

## Ornament (sparingly)
- `ZariLine`: double gold thread with small temple peaks. Divides major sections, at most three per page.
- `Lotus`: from the logo. Loader, empty states, order confirmation. Nowhere else.

## Layout
12 columns, 1360px container, 20px side padding on phones. Text aligned left; only the footer mark and empty states are centred.
Home alternates full-bleed photography with quiet lists: hero, two tall arches side by side, new arrivals rail, horizontal weaves, occasion strip, lookbook at uneven sizes, story (pinned picture with moving text), best sellers, care teaser, promises, newsletter.

## Motion
- Signature, once per visit: cloth panels slide off the hero like an unfurled pallu, a gold thread draws across, then the headline and buttons settle.
- Each home section has its own movement (parallax, sideways weaves, slow drift, pinned story). Not a repeated fade-up.
- Answers to actions: image to drape view, heart fill, item flying to the cart, drawer slide, timeline drawing.
- Only transform and opacity. 200-300 ms for controls, 700-1100 ms for cloth. Easing `cubic-bezier(.22,.8,.24,1)`.
- With reduced motion everything appears in place at once.

## Checked against the brief
Gold on ivory is about 2.7:1, so prices, stars and labels use ink or maroon. The brief's ivory plus serif could look like a common template, so it relies on full-bleed photography, solid maroon fields and the woven border instead of cream cards.
