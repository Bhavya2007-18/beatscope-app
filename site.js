const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- The nine styles -------------------------------------------------------
const STYLES = {
  1: ['Relic', 'Sad songs, indie and folk. Carved figures over torn posters, annotated like a museum plate.'],
  2: ['Riot', 'Rock, punk and metal. A screen-printed gig poster that shatters with every line.'],
  3: ['Ember', 'Love songs. Drawn memories that change on the beat, and golden lyrics that grow roses.'],
  4: ['Cypher', 'Hip-hop and rap. One city at night, with lyrics sprayed on as fat graffiti.'],
  5: ['Neon', 'Pop, synthwave and disco. A strip in the eighties, with lyrics lit like signs.'],
  6: ['Drift', 'Lo-fi, jazz and R&B. A quiet evening, with lyrics written by pen.'],
  7: ['Carnival', 'Latin, reggae, Afrobeats and Punjabi. A street party from noon to night.'],
  8: ['Aria', 'Classical, sufi and soundtracks. A concert house, with lyrics in gold leaf.'],
  9: ['Pulse', 'EDM, house and techno. A rave from the queue to the sunrise.'],
};
const film = $('film');
const tiles = [...document.querySelectorAll('#tiles button')];
let wanted = !still; // whether the visitor wants the film to run
let visible = true;

const run = () => (wanted && visible && !$('intro').open ? film.play().catch(() => {}) : film.pause());

function choose(n) {
  if (root.dataset.style === String(n)) return;
  root.dataset.style = n;
  [$('name').textContent, $('about').textContent] = STYLES[n];
  tiles.forEach((t) => t.setAttribute('aria-pressed', t.dataset.n === String(n)));
  film.poster = `media/${n}.webp`;
  film.src = `media/${n}.mp4`;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  run();
}
tiles.forEach((t) => t.addEventListener('click', () => choose(t.dataset.n)));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || $('intro').open) return;
  if (/^[1-9]$/.test(e.key)) choose(e.key);
});

const label = () => ($('pause').textContent = film.paused && !wanted ? 'Play' : 'Pause');
$('pause').addEventListener('click', () => { wanted = !wanted; run(); label(); });
$('sound').addEventListener('click', () => {
  film.muted = !film.muted;
  $('sound').setAttribute('aria-pressed', !film.muted);
  $('sound').textContent = film.muted ? 'Turn sound on' : 'Turn sound off';
  if (!film.muted) { wanted = true; run(); label(); }
});
new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(film);
label();

// ---- Introduction ----------------------------------------------------------
const intro = $('intro');
$('watch').addEventListener('click', () => { intro.showModal(); run(); intro.querySelector('video').play().catch(() => {}); });
$('close-intro').addEventListener('click', () => intro.close());
intro.addEventListener('click', (e) => { if (e.target === intro) intro.close(); });
intro.addEventListener('close', () => { intro.querySelector('video').pause(); run(); });

// ---- The right download first ----------------------------------------------
const ua = navigator.userAgent;
const phone = /Android|iPhone|iPad|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
const os = phone ? '' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'macos' : /Linux|X11/.test(ua) ? 'linux' : '';
const mine = os && document.querySelector(`[data-os=${os}]`);
if (mine) {
  mine.classList.add('mine');
  const file = mine.querySelector('.button');
  $('get').textContent = file.textContent;
  $('get').href = file.getAttribute('href');
  $('get').setAttribute('download', '');
  // The steps to install it come into view while the file is on its way.
  $('get').addEventListener('click', () => setTimeout(() => $('download').scrollIntoView(), 300));
}

// ---- The magnifier: a real frame, cell by cell -----------------------------
{
  const { cols, rows, text } = CELLS;
  const chars = [...text];
  Object.assign(chars, CELLS.joined); // cells that hold a letter with its vowel sign
  const rgb = Uint8Array.from(atob(CELLS.rgb), (c) => c.charCodeAt(0));
  const colour = (i) => `rgb(${rgb[i]},${rgb[i + 1]},${rgb[i + 2]})`;
  // Block characters as quarters: 1 upper left, 2 upper right, 4 lower left, 8 lower right.
  const QUARTERS = { '▀': 3, '▄': 12, '█': 15, '▌': 5, '▐': 10, '▖': 4, '▗': 8, '▘': 1, '▙': 13, '▚': 9, '▛': 7, '▜': 11, '▝': 2, '▞': 6, '▟': 14 };

  const cell = (g, i, x, y, w, h) => {
    const c = chars[i], q = QUARTERS[c];
    g.fillStyle = colour(i * 6 + 3);
    g.fillRect(x, y, w, h);
    if (c === ' ') return;
    g.fillStyle = colour(i * 6);
    if (q) {
      for (let k = 0; k < 4; k++) if (q >> k & 1) g.fillRect(x + (k % 2) * w / 2, y + (k >> 1) * h / 2, w / 2, h / 2);
    } else {
      g.font = `${h * 0.8}px "Cascadia Mono",Menlo,Consolas,monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(c, x + w / 2, y + h / 2);
    }
  };

  const whole = $('whole').getContext('2d');
  for (let i = 0; i < chars.length; i++) cell(whole, i, i % cols * 8, Math.floor(i / cols) * 16, 8, 16);

  const near = $('close').getContext('2d');
  const W = 22, H = 11, SIZE = 28; // cells shown, and the width of one
  const mark = $('mark'), frame = $('frame');
  let at = [28, 20];
  const look = (x, y) => {
    at = [Math.min(cols - 1, Math.max(0, x)), Math.min(rows - 1, Math.max(0, y))];
    const left = Math.min(cols - W, Math.max(0, at[0] - W / 2)), top = Math.min(rows - H, Math.max(0, at[1] - (H >> 1)));
    near.fillStyle = '#000';
    near.fillRect(0, 0, 616, 616);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) cell(near, (top + r) * cols + left + c, c * SIZE + 1, r * SIZE * 2 + 1, SIZE - 2, SIZE * 2 - 2);
    near.strokeStyle = '#ffc043';
    near.lineWidth = 3;
    near.strokeRect((at[0] - left) * SIZE, (at[1] - top) * SIZE * 2, SIZE, SIZE * 2);
    Object.assign(mark.style, { left: `${left / cols * 100}%`, top: `${top / rows * 100}%`, width: `${W / cols * 100}%`, height: `${H / rows * 100}%` });
    const c = chars[at[1] * cols + at[0]];
    $('readout').textContent = `Column ${at[0] + 1}, row ${at[1] + 1}: ${c === ' ' ? 'a space' : c}  (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`;
  };
  const point = (e) => {
    const b = frame.getBoundingClientRect();
    look(Math.floor((e.clientX - b.left) / b.width * cols), Math.floor((e.clientY - b.top) / b.height * rows));
  };
  frame.addEventListener('pointermove', point);
  frame.addEventListener('pointerdown', point);
  frame.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    look(at[0] + step[0], at[1] + step[1]);
  });
  look(...at);
}
