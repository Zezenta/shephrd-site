# shephrd-site

Design exploration for the Shephrd website: a landing page whose hero is a vertical plank of
wood, revealed through vertical clip-path slats, that widens with scroll until it fills the screen.

The wood is a liquid you can stir. A stable-fluids simulation (velocity, vorticity, pressure)
carries the board itself: each pixel remembers which point of the original grain it holds, so
what the pointer mixes stays mixed and is still wood, only bent and curled. A click spins a vortex
that grows a knot; scrolling drags it a little; it relaxes back over about half a minute. The grain
is procedural and crisp in two tones. The ASCII
art lives in the "how it works" diagram.

Open `index.html` in a browser; no build step.

- `wood.js`: the fluid simulation, the grain and its shading (WebGL2). Tunables at the end (`Wood.UNIT`, `Wood.BRUSH`, `Wood.RELAX`…).
- `main.js`: the slat reveals and the scroll-driven hero.
- `ascii.js`: the animated ASCII diagram.
