# Design plan: Dharini Vastra store

**Idea:** burgundy silk, cream paper and gold thread, following two reference designs supplied by the owner. Nothing moves.

## Colour
CSS variables in `src/styles.css`, used through Tailwind (`bg-surface`, `text-ink`, `bg-primary`). No hex values in components. The store opens in light; dark and "same as device" can be chosen.
- `bg` cream page, `surface` panels, `sunken` blush for product cards and the lookbook.
- `deep` and `on-deep`: burgundy header, story band and footer, in both themes.
- `primary`: main buttons and chosen filters. `accent`: links and prices. `gold`: borders and line drawings, never small text. `soft-gold`: headings on burgundy.

## Type
Playfair Display 500 for headings, Mulish for everything else, Great Vibes for two words in the lookbook heading only. All bundled. Sentence case everywhere.

## Ornament
In `components/ornament.tsx`: `Title` (lotus and gold threads around a section heading), `Lotus`, `LotusStem`, `Leaves`. All drawn in one thin line.

## Home
Hero photo behind the menu, four occasion cards, round category and fabric pictures, picture banner, new arrivals, store introduction with a temple arch and promises, tilted lookbook prints, more products, burgundy band, newsletter, footer.
The burgundy band shows the newest approved customer reviews. Until there are any it shows how the cloth is woven.

## Filters
Pictures and tick boxes for category, rounded buttons for fabric and occasion, swatches for colour. Each is a real checkbox.

## Motion
None. `styles.css` switches transitions off for the whole store. Hero slides change only when a button is pressed.
