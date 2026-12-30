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

// With the sound on, the music goes on while the visitor reads further down.
const run = () => (wanted && (visible || !film.muted) && !document.hidden && !$('intro').open ? film.play().catch(() => {}) : film.pause());

function choose(n) {
  n = String(n);
  if (root.dataset.style === n) return;
  root.dataset.style = n;
  [$('name').textContent, $('about').textContent] = STYLES[n];
  tiles.forEach((t) => t.setAttribute('aria-pressed', t.dataset.n === n));
  const swap = () => {
    film.poster = `media/${n}.webp`;
    film.src = `media/${n}.mp4`;
    run();
  };
  window.beatscope.change ? window.beatscope.change(n, swap) : swap();
  setTimeout(() => (document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor), 900);
}
tiles.forEach((t) => t.addEventListener('click', () => choose(t.dataset.n)));

// The keys on the page go down with the keys on the keyboard.
const keys = [...document.querySelectorAll('kbd')];
const press = (key, down) => keys.forEach((k) => k.textContent === key && k.classList.toggle('down', down));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || $('intro').open) return;
  press(e.key, true);
  if (/^[1-9]$/.test(e.key)) choose(e.key);
});
addEventListener('keyup', (e) => press(e.key, false));
addEventListener('blur', () => keys.forEach((k) => k.classList.remove('down')));

const label = () => ($('pause').textContent = wanted ? 'Pause' : 'Play');
$('pause').addEventListener('click', () => { wanted = !wanted; run(); label(); });
const sounds = [...document.querySelectorAll('[data-sound]')];
sounds.forEach((s) => s.addEventListener('click', () => {
  film.muted = !film.muted;
  sounds.forEach((b) => {
    b.setAttribute('aria-pressed', !film.muted);
    b.textContent = film.muted ? 'Turn sound on' : 'Turn sound off';
  });
  if (!film.muted) wanted = true;
  run();
  label();
}));
new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe($('screen'));
document.addEventListener('visibilitychange', run);
label();

// ---- The music, for everything that moves -----------------------------------
const music = { style: '', frame: 0, kick: 0, hit: false, bands: new Float32Array(BEATS.bands), group: (i, n) => {
  const from = Math.floor(i * BEATS.bands / n), to = Math.floor((i + 1) * BEATS.bands / n);
  return Math.max(...music.bands.subarray(from, to));
}, of: (n) => (loaded[n] ??= (() => {
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const spec = bytes(BEATS.spec[n]);
  return { spec, kick: bytes(BEATS.kick[n]), bands: BEATS.bands, frames: spec.length / BEATS.bands };
})()) };
const loaded = {};
const colours = { bg: [0, 0, 0], ink: [1, 1, 1], acc: [1, 1, 1] };
const pulse = []; // called with the music on every frame
{
  let clock = 0, strong = 0, since = 9;
  const read = getComputedStyle(root);
  const parse = (s) => {
    const m = s.trim();
    return m[0] === '#' ? [1, 3, 5].map((i) => parseInt(m.slice(i, i + 2), 16) / 255) : m.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);
  };
  const tick = (dt) => {
    music.style = root.dataset.style;
    const song = music.of(music.style), length = song.frames / BEATS.fps;
    // The film sets the time; out of sight and silent it rests, and the clock runs on without it.
    clock = film.paused ? (wanted ? (clock + dt) % length : clock) : film.currentTime % length;
    music.frame = clock * BEATS.fps;
    const f = Math.min(song.frames - 1, Math.floor(music.frame));
    for (let b = 0; b < BEATS.bands; b++) music.bands[b] = wanted ? song.spec[f * BEATS.bands + b] / 255 : music.bands[b] * 0.9;
    music.kick = wanted ? song.kick[f] / 255 : 0;
    since += dt;
    music.hit = music.kick > 0.6 && strong <= 0.6 && since > 0.4;
    if (music.hit) since = 0;
    strong = music.kick;
    for (const k of ['bg', 'ink', 'acc']) colours[k] = parse(read.getPropertyValue(`--${k}`));
    pulse.forEach((p) => p(dt));
  };
  window.beatscope = { music, film, colours, tick };
}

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
  let own = false;
  const point = (e) => {
    own = true;
    const b = frame.getBoundingClientRect();
    look(Math.floor((e.clientX - b.left) / b.width * cols), Math.floor((e.clientY - b.top) / b.height * rows));
  };
  frame.addEventListener('pointermove', point);
  frame.addEventListener('pointerdown', point);
  frame.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    own = true;
    look(at[0] + step[0], at[1] + step[1]);
  });
  look(...at);
  // Until someone takes it, the magnifier wanders over the picture by itself.
  let near_ = false, t = 0;
  new IntersectionObserver(([e]) => (near_ = e.isIntersecting)).observe(frame);
  pulse.push((dt) => {
    if (own || !near_ || !wanted) return;
    t += dt;
    const x = Math.round(66 - 40 * Math.cos(t * 0.31)), y = Math.round(24 + 9 * Math.sin(t * 0.53));
    if (x !== at[0] || y !== at[1]) look(x, y);
  });
}

// ---- Titles, cards and beats -------------------------------------------------
if (!still) {
  // Every letter of a title on its own. Which way they come in depends on the style, see site.css.
  const letters = (el) => {
    el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    let i = 0;
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 1) return walk(n);
      const out = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((word) => {
        if (!word) return;
        if (/^\s/.test(word)) return out.append(' ');
        const w = document.createElement('span');
        w.className = 'word';
        w.ariaHidden = 'true';
        [...word].forEach((c) => {
          const s = document.createElement('span');
          s.className = 'letter';
          s.textContent = c;
          s.style.setProperty('--i', i);
          s.style.setProperty('--r', (Math.sin(++i * 12.9898) * 43758.5453 % 1).toFixed(2));
          w.append(s);
        });
        out.append(w);
      });
      n.replaceWith(out);
    });
    walk(el);
  };
  document.querySelectorAll('h1,h2,.systems h3,.phones h3').forEach(letters);

  // Things come in as they are scrolled to, one after the other within a group.
  const groups = ['.hero>div>*', '.caption', '.tiles button', '.hint', '#follow .prose p', '.land p', '#sync .split p', '.bars>div', '.loupe>*', '.systems article', '.commands>div', '.keys>div', '.answers details', 'footer .split>*'];
  groups.forEach((g) => document.querySelectorAll(g).forEach((el, i) => { el.classList.add('come'); el.style.setProperty('--n', i % 9); }));
  const seen = new IntersectionObserver((all) => all.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('here');
    seen.unobserve(e.target);
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.come,h1,h2,.systems h3,.phones h3').forEach((el) => seen.observe(el));

  // Cards lean towards the pointer, with a shine that follows it.
  document.querySelectorAll('.tiles button,.systems article').forEach((card) => {
    const lean = card.matches('article') ? 5 : 16;
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = card.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      card.style.setProperty('--ry', `${(x - 0.5) * lean}deg`);
      card.style.setProperty('--rx', `${(0.5 - y) * lean}deg`);
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
    });
    card.addEventListener('pointerleave', () => ['--rx', '--ry'].forEach((p) => card.style.removeProperty(p)));
  });

  // The words of this title light up as the page is scrolled, like lyrics.
  const sung = [...document.querySelectorAll('.sung .word')];
  const progress = () => {
    const b = sung[0].closest('h2').getBoundingClientRect();
    const part = (innerHeight * 0.92 - b.top) / (innerHeight * 0.42);
    sung.forEach((w, i) => w.classList.toggle('lit', part * sung.length > i + 0.5));
    const all = document.documentElement.scrollHeight - innerHeight;
    $('song').style.transform = `scaleX(${all > 0 ? scrollY / all : 0})`;
  };
  addEventListener('scroll', progress, { passive: true });
  addEventListener('resize', progress);
  progress();

  // The big title is an equalizer, and the marks keep the beat.
  const eq = [...document.querySelectorAll('h1 .letter')].map((el) => ({ el, v: 0 }));
  const marks = document.querySelectorAll('.top .brand img,#tiles [data-n] kbd');
  pulse.push((dt) => {
    if (scrollY > innerHeight) return;
    eq.forEach((o, i) => {
      const to = music.bands[Math.floor(i / eq.length * 26)] ** 2;
      o.v += (to - o.v) * (1 - Math.exp(-(to > o.v ? 26 : 7) * dt));
      o.el.style.translate = `0 ${(-0.13 * o.v).toFixed(3)}em`;
    });
    marks.forEach((m) => {
      if (m.tagName === 'IMG') m.style.scale = (1 + 0.16 * music.kick).toFixed(3);
      else m.style.translate = m.closest('[aria-pressed=true]') ? `0 ${(3 * music.kick).toFixed(1)}px` : '';
    });
  });
}
