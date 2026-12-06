# shephrd-site

Design exploration for the Shephrd website: a landing page whose hero is a vertical plank of
wood, revealed through vertical clip-path slats, that widens with scroll until it fills the screen.

The wood grows under the pointer. The grain is a slice of a 3D pattern; where the pointer passes,
the slice moves forward only there, so cream and brown streaks merge, split and reconnect in place,
keeping their width, and flow into the new shape over a fraction of a second. The change depends on
the distance covered, not the speed, and it stays. Scrolling moves the whole slice a little, and
back. The ASCII art lives in the "how it works" diagram.

Open `index.html` in a browser; no build step.

`nordic.html` is a Scandinavian variant on the same wood: a light room where the hero plank is a
teak slat panel on felt, with afternoon sun through a window falling on the wall and the wood;
how it works as flat-pack assembly instructions (the agents are the sheep in the parts list); the
agents on a band of Norwegian knitting (Selbu stars); the platforms as three finishes.

- `wood.js`: the grain, the brush field and the shading (WebGL2). Tunables at the end (`Wood.UNIT`, `Wood.BRUSH`, `Wood.GROWTH`, `Wood.FLOW`…).
- `main.js`: the slat reveals and the scroll-driven hero.
- `ascii.js`: the animated ASCII diagram.
- `nordic.html`, `nordic.css`, `nordic.js`: the Scandinavian variant (it shares `wood.js` and `ascii.js`).
