# shephrd-site

The website of [Shephrd](https://github.com/Zezenta/Shephrd), which gives every AI coding agent running in [Herdr](https://herdr.dev) its own chat on WhatsApp, Telegram or Discord.

Plain HTML, CSS and JavaScript: no framework, no dependencies, no build step. Open `index.html` in a browser, or serve the folder with any static host.

## What is where

- `index.html`: the landing page.
- `style.css`: its styles. It opens in dark mode; the button in the nav switches to light and remembers the choice.
- `main.js`: the scroll-driven hero, the knitted band, the recorded session on the wood, the footer.
- `wood.js`: the teak, drawn with WebGL2. The grain grows under the pointer. Tunables at the end (`Wood.UNIT`, `Wood.BRUSH`, `Wood.GROWTH`, `Wood.FLOW`…).
- `media/`: the recorded session, a phone and a terminal filmed at the same time (WebM and MP4, with posters).
- `logo/final/`: the mark, the icon and the favicons. The other pages in `logo/` are design explorations.

The only thing loaded from elsewhere is the fonts, Albert Sans and JetBrains Mono, from Google Fonts.
