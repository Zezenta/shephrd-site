# shephrd-site

Design exploration for the Shephrd website: a landing page whose hero is a vertical plank of
wood, revealed through vertical clip-path slats, that widens with scroll until it fills the screen.

The wood grows under the pointer. The grain is a slice of a 3D pattern; where the pointer passes,
the slice moves forward only there, so cream and brown streaks merge, split and reconnect in place,
keeping their width, and flow into the new shape over a fraction of a second. The change depends on
the distance covered, not the speed, and it stays. Scrolling moves the whole slice a little, and
back. The ASCII art lives in the "how it works" diagram.

Open `index.html` in a browser; no build step.

`nordic.html` is a Scandinavian variant on the same wood. The interface is white with black ink in
alpha steps, one sans (Albert Sans) and no decoration; colour lives only in what the page shows: the
teak slat panel on felt with the afternoon sun through a window on the wall and the wood, a band of
Norwegian knitting for the agents, with the logo knitted where a Selbu star would be, the chat and terminal mockups, and the brand mark.
How it works reads as flat-pack assembly instructions (the agents are the sheep in the parts list),
and the platforms are compared side by side as three finishes.
It opens in dark mode (near-black canvas, white ink, the teak a little in shadow, the knitting
turned into the one light band, dark stars on white); a button in the nav switches to light and
the choice is remembered.

- `wood.js`: the grain, the brush field and the shading (WebGL2). Tunables at the end (`Wood.UNIT`, `Wood.BRUSH`, `Wood.GROWTH`, `Wood.FLOW`…).
- `main.js`: the slat reveals and the scroll-driven hero.
- `ascii.js`: the animated ASCII diagram.
- `nordic.html`, `nordic.css`, `nordic.js`: the Scandinavian variant (it shares `wood.js` and `ascii.js`).
