# 03 · App Flow

## Screens
```
Boot ──> (no WebGL 2) ──> "needs WebGL 2" message
  │
  └─> Title ──New journey──> World (HUD)
          └──Continue─────> Away rewards (if you were gone) ──> World (HUD)

World (HUD)
  ├─ M / Menu button ───────> Menu: Party | Companions | Hearthstead | Bag | Settings ──Close / Esc──> World
  ├─ E / Use near a shrine ─> Shrine: list of companions + recipe ──Summon / Close──> World
  ├─ E / Use near a station > Menu opened on the Hearthstead tab
  ├─ R / Pulse (meter full) > Tactical Pulse: pick skills for each party member ──Resume──> World
  └─ Phone held upright ────> "Turn your phone sideways" overlay
```

## Every click on the HUD
| Control | Desktop | Phone | What happens |
|---|---|---|---|
| Move | WASD / arrows | Left-hand floating stick | Walk; camera-relative. |
| Look | Drag mouse | Drag on the right side | Turn the camera. |
| Zoom | Mouse wheel | Two-finger pinch | Closer or further; fully in = first person. |
| Attack | F or left click | Attack button | Basic attack (ranged for long-reach companions). |
| Skill | Q | Skill button (shows the skill name) | Active skill; button greys out during cooldown. |
| Roll | Shift | Roll | Quick dodge with a short invulnerable window. |
| Jump | Space | Jump | Jump. |
| Use | E | Use (only appears when something is near) | Gather a node, read a lore stone, open a shrine or station. |
| Pulse | R | Pulse (only appears when the meter is full) | Open Tactical Pulse. |
| Switch character | 1 to 4 | Tap a party card | Control another party member. |
| Camera | V | 3rd / 1st button | Switch camera mode. |
| Menu | M / Esc | Menu | Open the menu. |

## Menu tabs
- **Party:** your explorer's level; each companion with Join or Rest and Details (stats, passive, skill, idle bonus, bond and mastery).
- **Companions (the Book):** all 100 grouped by rarity. Found ones show their portrait; unfound ones show a dark silhouette and where they live.
- **Hearthstead:** 5 stations, assign companions, see per-hour output, upgrade with materials.
- **Bag:** every material and how many you hold.
- **Settings:** pixel size, look speed, invert Y, auto-follow camera, auto-skills for followers, reduced motion, high contrast, text size, volume, vibration, always show touch buttons, and export, import or reset your save.

## The first 15 minutes (the path a new player walks)
1. Start at the Hearthstead campfire with the explorer and Emberkit, Pebblet and Dewdrop.
2. A toast points to the first shrine; it is also on the map.
3. On the way, gather wood and stone and fight a Thornling camp.
4. Reach the Verdant shrine; it lights up and is "found".
5. Use the shrine; Mossling or Thistlepup's recipe is shown. Summon one.
6. With 4 companions the Glass Dunes barrier opens.
7. Back at Hearthstead, assign a resting companion to the Grove Camp so it gathers while you are away.
