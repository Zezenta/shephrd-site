# shephrd-site

Design exploration for the Shephrd website: a landing page whose hero is a vertical plank of
wood, revealed through vertical clip-path slats, that widens with scroll until it fills the screen.

The wood grows under the pointer. The grain is a slice of a 3D pattern; where the pointer passes,
the slice moves forward only there, so cream and brown streaks merge, split and reconnect in place,
keeping their width, and flow into the new shape over a fraction of a second. The change depends on
the distance covered, not the speed, and it stays. Scrolling moves the whole slice a little, and
back. The ASCII art lives in the "how it works" diagram.

Open `index.html` in a browser; no build step.

- `wood.js`: the grain, the brush field and the shading (WebGL2). Tunables at the end (`Wood.UNIT`, `Wood.BRUSH`, `Wood.GROWTH`, `Wood.FLOW`…).
- `main.js`: the slat reveals and the scroll-driven hero.
- `ascii.js`: the animated ASCII diagram.
