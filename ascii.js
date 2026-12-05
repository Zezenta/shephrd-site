// The ASCII diagram, built here so every column lines up: a prompt travels
// phone → shephrd → herdr, then the reply comes back.

(() => {
  const pre = document.getElementById('diagram');
  if (!pre) return;
  const W = 25, WIRE = 14;
  const boxes = [
    ['your phone', ['', '# api . claude', '# web . codex', '# docs . opencode', '']],
    ['shephrd', ['', 'voice    -> text', 'prompts  -> panes', 'dialogs  -> numbers', '']],
    ['herdr', ['', '> claude    ~/api', '> codex     ~/web', '> opencode  ~/docs', '']],
  ];
  const top = (t) => `┌─ ${t} ${'─'.repeat(W - t.length - 3)}┐`;
  const row = (t) => `│ ${t.padEnd(W - 1)}│`;
  const bottom = () => `└${'─'.repeat(W)}┘`;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // wire(row, gap) is drawn between box `gap` and box `gap + 1`
  const wire = (dir, pos) => {
    const d = Array.from({ length: WIRE - 1 }, (_, i) => (i === pos ? '●' : '─')).join('');
    return `<b>${dir > 0 ? d + '▶' : '◀' + d}</b>`;
  };

  const render = (pulse) => {
    const lines = [];
    for (let r = 0; r < 7; r++) {
      const parts = boxes.map(([title, rows]) => (r === 0 ? top(title) : r === 6 ? bottom() : row(rows[r - 1])));
      let line = esc(parts[0]);
      for (let g = 0; g < 2; g++) {
        const dir = r === 2 ? 1 : r === 4 ? -1 : 0;
        const pos = pulse && pulse.gap === g && pulse.dir === dir ? pulse.pos : -1;
        line += dir ? `  ${wire(dir, pos)}  ` : ' '.repeat(WIRE + 4);
        line += esc(parts[g + 1]);
      }
      lines.push(line);
    }
    pre.innerHTML = lines.join('\n');
  };

  render(null);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const legs = [[0, 1], [1, 1], [1, -1], [0, -1]];     // [gap, direction]
  const STEPS = WIRE - 1, PAUSE = 5;
  let step = 0;
  setInterval(() => {
    const leg = Math.floor(step / (STEPS + PAUSE)) % legs.length;
    const k = step % (STEPS + PAUSE);
    const [gap, dir] = legs[leg];
    render(k < STEPS ? { gap, dir, pos: dir > 0 ? k : STEPS - 1 - k } : null);
    step++;
  }, 55);
})();
