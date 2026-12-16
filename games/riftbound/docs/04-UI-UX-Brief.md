# 04 · UI and UX Brief

## Feel in three words
Cosy, readable, calm.

## Design read (from the taste-skill rules)
- **Dials:** design variance 4 (familiar game layout, little surprise), motion 3 (short, purposeful), density 5 (dense menus, sparse HUD).
- **One accent colour:** amber `#e0a43a`, used only for "this is important or selected": the active character, the primary button, the Pulse button. Never for decoration.
- **Surfaces:** dark green-slate panels (`rgb(17 25 27)` and `rgb(32 44 46)`) at 90 to 92% opacity so the world still shows through. Text is warm bone `#ece6d2`, never pure white. No pure black anywhere.
- **Type:** the rounded system stack (`ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", system-ui`). No Inter, no web font to download. Body 15 px; the text-size setting scales everything.
- **One radius rule:** panels 14 px, buttons 10 px, action buttons perfect circles.
- **Copy:** short, friendly, plain words. No em or en dashes in any text the player sees (a unit test checks the companion data for them).
- **Layers:** z-index lives in CSS variables (`--z-hud`, `--z-screen`, `--z-top`) so nothing fights.

## The HUD
- **Top left:** party cards (portrait + health bar + number key). The active one has an amber ring.
- **Top centre:** biome name, and below it the "Use" prompt when something is near.
- **Top right:** round minimap, Pulse meter, camera and menu buttons.
- **Bottom right (touch):** Attack (biggest), Skill, Roll, Jump, plus Use and Pulse when they apply. Hidden on mouse devices unless "Always show touch buttons" is on.
- **Bottom left (touch):** the stick appears wherever your thumb lands.
- Phones shorter than 420 px shrink the map and the button cluster so nothing overlaps.

## Pixel art direction
- Render at 270, 360 or 540 rows and scale up with crisp pixels.
- Low-poly, flat-shaded models with hand-picked vertex colours. Each element has a main and accent colour (Flame orange, Tide blue, Stone grey, Nature green, ...).
- Rarity reads at a glance: Rare and above wear a crest gem; Legendary and Mythic add a gold halo and are larger.
- Each biome has its own ground palette and fog colour, and the fog blends as you cross between them.

## Accessibility
| Need | What the game does |
|---|---|
| Motion sensitivity | Reduced motion (follows the system setting): no camera shake, no slow-motion in Pulse, no toast slide. |
| Low vision | Text size setting, high-contrast mode, enemy attacks shown as red ground circles that fill up. |
| One hand or limited dexterity | Auto-skills for followers, Pulse lets you plan without time pressure, large touch targets (54 px minimum). |
| Hearing | Every sound has a visual: floating numbers, toasts, flashes. |
| Colour blindness | Enemy intent uses shape and a text label as well as colour. |
