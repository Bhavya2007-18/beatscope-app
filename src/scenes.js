// The three 3D scenes. Bundled with three.js into ../scenes.js:
//   npm install
//   npm run build
//
// Everything moves to `music`, which site.js fills from the measured spectrum
// and kicks of the recording that is playing.
import {
  AmbientLight, BoxGeometry, Color, DataTexture, DirectionalLight, ExtrudeGeometry, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, PerspectiveCamera, Plane, Raycaster,
  RedFormat, RepeatWrapping, Scene, ShaderMaterial, Shape, Vector2, Vector3, VideoTexture, WebGLRenderer,
} from 'three';

const { music, film, colours } = window.beatscope;
const small = matchMedia('(max-width: 820px)').matches;
const pointer = { x: 0, y: 0, px: -1e4, py: -1e4, at: -1e9 };
addEventListener('pointermove', (e) => {
  Object.assign(pointer, { x: e.clientX / innerWidth * 2 - 1, y: e.clientY / innerHeight * 2 - 1, px: e.clientX, py: e.clientY, at: performance.now() });
}, { passive: true });

const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));

/** Unit boxes standing on z = 0, one for each cell of a grid. */
function cells(cols, rows) {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const g = new InstancedBufferGeometry();
  g.index = box.index;
  g.attributes.position = box.attributes.position;
  g.attributes.normal = box.attributes.normal;
  const at = new Float32Array(cols * rows * 2);
  for (let i = 0; i < cols * rows; i++) at.set([i % cols, Math.floor(i / cols)], i * 2);
  g.setAttribute('cell', new InstancedBufferAttribute(at, 2));
  g.instanceCount = cols * rows;
  return g;
}

/** A canvas with its renderer, drawn only while it is on the screen. */
class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(30, 1, 0.1, 200);
    this.seen = false;
    new IntersectionObserver(([e]) => (this.seen = e.isIntersecting), { rootMargin: '80px' }).observe(canvas);
    new ResizeObserver(() => this.fit()).observe(canvas);
  }
  fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.resize?.(w, h);
    this.camera.updateProjectionMatrix();
  }
}

// ---- 1. The screen: the film as a relief of blocks -------------------------
const W = 20.8, H = 10;

class Screen extends View {
  constructor(canvas, box) {
    super(canvas);
    this.box = box;
    const cols = small ? 104 : 208, rows = cols / 2.08;
    const map = new VideoTexture(film);
    map.colorSpace = NoColorSpace; // the shader hands the colours through as they are
    map.generateMipmaps = false;
    map.minFilter = LinearFilter;
    this.u = {
      map: { value: map }, grid: { value: new Vector2(cols, rows) }, lift: { value: 0 }, gone: { value: 0 }, mode: { value: 0 },
      mouse: { value: new Vector2(99, 99) }, push: { value: 0 }, kick: { value: 0 }, ring: { value: new Vector3(0, 0, 9) }, time: { value: 0 },
    };
    this.mesh = new Mesh(cells(cols, rows), new ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec2 cell;
        uniform sampler2D map; uniform vec2 grid, mouse; uniform vec3 ring;
        uniform float lift, gone, push, kick, time; uniform int mode;
        varying vec2 at; varying float shade;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 turn(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
        void main() {
          vec2 size = vec2(${W.toFixed(1)}, ${H.toFixed(1)}), step = 1. / grid, uv = (cell + .5) * step;
          vec3 c = texture2D(map, uv).rgb * .4 + .15 * (texture2D(map, uv + step * vec2(1.2, 0)).rgb + texture2D(map, uv - step * vec2(1.2, 0)).rgb
            + texture2D(map, uv + step * vec2(0, 1.2)).rgb + texture2D(map, uv - step * vec2(0, 1.2)).rgb);
          float light = max(dot(c, vec3(.3, .55, .15)), max(c.r, max(c.g, c.b)) * .72);
          vec2 home = (uv - .5) * size;
          // Bright things stand out; the pointer lifts what is under it, and a kick runs outwards as a ring.
          float high = light * (.85 + .3 * kick);
          high += push * 1.1 * exp(-dot(home - mouse, home - mouse) * .45);
          float far = distance(home, ring.xy) - ring.z * 11.;
          high += .75 * exp(-far * far * 2.2) * exp(-ring.z * 2.4);
          high = .02 + high * lift;

          float r1 = hash(cell), r2 = hash(cell + 17.), r3 = hash(cell + 41.);
          float late = mode == 1 ? hash(vec2(floor(cell.y / 5.), 3.)) : mode == 2 ? 1. - uv.y : mode == 3 ? length(home) / 12. : r1;
          float g = smoothstep(late * .45, late * .45 + .55, gone);
          vec3 off = vec3(normalize(home + .001) * (3. + 9. * r2), (r3 - .25) * 13.);                             // bursts outwards
          if (mode == 1) off = vec3((hash(vec2(floor(cell.y / 5.), 7.)) > .5 ? 1. : -1.) * (13. + 6. * r2), 0., r3 * 3.);      // slides away in slices
          if (mode == 2) off = vec3((r2 - .5) * 3. + sin(time + r1 * 6.) * .6, -3. - r3 * 6., (r1 - .3) * 9.);     // falls like petals
          if (mode == 3) off = turn(vec3(home, 0.), vec3(0., 0., 1.), 2.6) - vec3(home, 0.) + vec3(0., 0., 4. + 9. * r3); // turns into a whirl
          float bend = sin(g * 3.1416) * .8;
          vec3 body = vec3(position.xy * size * step * (1. - .55 * g), position.z * mix(high, size.x * step.x, min(1., g * 5.)));
          body = turn(body, normalize(vec3(r1, r2, r3) - .5), g * (4. + 5. * r2));
          vec3 p = body + vec3(home, 0.) + off * g + vec3(r2 - .5, r3 - .5, 1.) * bend;

          bool front = normal.z > .5;
          at = front ? (cell + position.xy + .5) * step : uv;
          shade = front ? 1. : normal.y > .5 ? .8 : normal.y < -.5 ? .34 : .54;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec2 at; varying float shade;
        void main() { gl_FragColor = vec4(texture2D(map, at).rgb * shade, 1.); }`,
    }));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.ray = new Raycaster();
    this.plane = new Plane(new Vector3(0, 0, 1), 0);
    this.goal = 0; // 1 while the blocks fly
    box.addEventListener('pointerdown', (e) => {
      const p = this.under(e.clientX, e.clientY);
      if (p) this.u.ring.value.set(p.x, p.y, 0);
    });
  }

  /** At rest the picture lies exactly over the video it replaces. */
  resize(w, h) {
    this.camera.position.z = 26;
    const units = H / this.box.clientHeight * h;
    this.camera.fov = 2 * Math.atan(units / 2 / 26) * 180 / Math.PI;
  }

  /** The place on the picture under a point of the window. */
  under(x, y) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.camera);
    const hit = this.ray.ray.intersectPlane(this.plane, new Vector3());
    return hit && this.mesh.worldToLocal(hit);
  }

  /** Breaks the picture up, lets `swap` change the film, and builds the new one. */
  change(style, swap) {
    this.u.mode.value = { 2: 0, 9: 1, 5: 1, 6: 2, 3: 2, 1: 2, 8: 3, 4: 3, 7: 0 }[style];
    this.goal = 1;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      swap();
      const back = () => { clearTimeout(this.timer); film.removeEventListener('loadeddata', back); this.goal = 0; };
      film.addEventListener('loadeddata', back);
      this.timer = setTimeout(back, 4000);
    }, this.seen ? 620 : 0);
  }

  draw(t, dt) {
    const u = this.u, b = this.box.getBoundingClientRect();
    const ready = film.readyState >= 2;
    if (!ready && !this.shown) return;
    if (!this.shown) { this.shown = true; this.box.classList.add('live'); }
    u.time.value = t;
    u.lift.value = ease(u.lift.value, 1, 1.6, dt);
    u.gone.value += Math.sign(this.goal - u.gone.value) * Math.min(Math.abs(this.goal - u.gone.value), dt * (this.goal ? 1.7 : 1));
    u.kick.value = music.kick;
    if (music.hit) u.ring.value.set(0, 0, 0); else u.ring.value.z += dt;
    const over = pointer.py > b.top && pointer.py < b.bottom && performance.now() - pointer.at < 2500;
    u.push.value = ease(u.push.value, over ? 1 : 0, 5, dt);
    if (over) {
      const p = this.under(pointer.px, pointer.py);
      if (p) u.mouse.value.lerp(p, u.push.value < 0.1 ? 1 : 1 - Math.exp(-12 * dt));
    }
    // Leans towards the pointer, sways a little on its own and tips back when the page is scrolled.
    const away = Math.min(1.2, Math.max(-0.4, -b.top / innerHeight)), live = u.lift.value, m = this.mesh;
    m.rotation.y = ease(m.rotation.y, live * (pointer.x * 0.2 + Math.sin(t * 0.5) * 0.05), 4, dt);
    m.rotation.x = ease(m.rotation.x, live * (pointer.y * 0.1 - 0.1 - Math.max(0, away) * 0.5 + Math.sin(t * 0.37) * 0.025), 4, dt);
    m.scale.setScalar(1 - 0.09 * live + 0.008 * music.kick * live);
    m.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }
}

// ---- 2. The sound as a landscape -------------------------------------------
class Land extends View {
  constructor(canvas) {
    super(canvas);
    this.cols = small ? 41 : 65;
    this.rows = small ? 48 : 76;
    this.u = {
      spec: { value: null }, frames: { value: 1 }, now: { value: 0 }, grid: { value: new Vector2(this.cols, this.rows) },
      high: { value: 0 }, low: { value: new Color() }, top: { value: new Color() }, ink: { value: new Color() }, time: { value: 0 }, kick: { value: 0 },
    };
    this.mesh = new Mesh(cells(this.cols, this.rows), new ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      vertexShader: /* glsl */ `
        attribute vec2 cell;
        uniform sampler2D spec; uniform vec2 grid; uniform float frames, now, high, time;
        varying float v, shade, fade;
        void main() {
          // Bass in the middle, treble at the sides; each row is a little older than the one before.
          float band = abs((cell.x + .5) / grid.x * 2. - 1.);
          v = texture2D(spec, vec2(band * .97 + .015, fract((now - cell.y * .9) / frames))).r;
          v = pow(v, 3.) * (1. - .25 * band);
          float wave = .06 + .05 * sin(cell.x * .35 + time) * sin(cell.y * .3 - time * .7);
          float h = wave + v * 7.5 * high * mix(1., .55, cell.y / grid.y);
          vec3 p = vec3((cell.x + .5 - grid.x * .5 + position.x * .78), position.z * h, -cell.y + position.y * .78);
          shade = normal.z > .5 ? 1. : abs(normal.x) > .5 ? .5 : .72;
          shade *= .55 + .45 * position.z;
          fade = 1. - smoothstep(.45, 1., cell.y / grid.y);
          fade *= 1. - smoothstep(.8, 1., band) * .8;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 low, top, ink; uniform float kick; varying float v, shade, fade;
        void main() {
          vec3 c = mix(mix(low, top, .16), top, smoothstep(.01, .5, v));
          c = mix(c, ink, smoothstep(.72, 1., v) * (.45 + .35 * kick));
          gl_FragColor = vec4(mix(low, c, shade), fade);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.maps = {};
  }

  resize(w, h) {
    this.camera.fov = w / h > 1.6 ? 34 : 46;
  }

  /** The spectrum of a recording, as a picture of bands by frames. */
  map(n) {
    return this.maps[n] ??= (() => {
      const { spec, frames, bands } = music.of(n);
      const t = new DataTexture(spec, bands, frames, RedFormat);
      t.minFilter = t.magFilter = LinearFilter;
      t.wrapT = RepeatWrapping;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      return t;
    })();
  }

  draw(t, dt) {
    const u = this.u;
    if (this.style !== music.style) {
      // Sinks, takes the new song and rises again.
      u.high.value = ease(u.high.value, 0, 9, dt);
      if (u.high.value < 0.06 || !this.style) {
        this.style = music.style;
        u.spec.value = this.map(this.style);
        u.frames.value = u.spec.value.image.height;
      }
    } else u.high.value = ease(u.high.value, 1, 3, dt);
    u.now.value = music.frame;
    u.time.value = t;
    u.kick.value = music.kick;
    u.low.value.setRGB(...colours.bg);
    u.top.value.setRGB(...colours.acc);
    u.ink.value.setRGB(...colours.ink);
    const c = this.camera;
    c.position.set(ease(c.position.x, pointer.x * 7 + Math.sin(t * 0.2) * 2, 2, dt), 9.5 - 0.35 * music.kick, small ? 17 : 15);
    c.lookAt(0, 0.4, -14);
    this.renderer.render(this.scene, c);
  }
}

// ---- 3. The logo, solid ----------------------------------------------------
class Logo extends View {
  constructor(canvas) {
    super(canvas);
    const slab = (w, h, r) => {
      const s = new Shape(), x = w / 2, y = h / 2;
      s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2)
        .lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
      return s;
    };
    const solid = (shape, depth, colour, bevel = 0.05) =>
      new Mesh(new ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 }), new MeshStandardMaterial({ color: colour, roughness: 0.34, metalness: 0.05 }));
    this.all = new Group();
    this.all.add(solid(slab(5.2, 5.2, 1), 0.5, 0x14151f, 0.12));
    // The prompt: two strokes that meet.
    this.prompt = new Group();
    for (const s of [1, -1]) {
      const stroke = solid(slab(1.5, 0.46, 0.22), 0.34, 0xff4fb0);
      stroke.rotation.z = -s * 0.785;
      stroke.position.set(-1.56, s * 0.44, 0);
      this.prompt.add(stroke);
    }
    this.prompt.position.z = 0.75;
    this.all.add(this.prompt);
    this.bars = [[-0.22, 1.9, 0xff8a70], [0.44, 4, 0xffc531], [1.1, 2.7, 0x45dfa0], [1.76, 1.3, 0x64a2ff]].map(([x, h, c]) => {
      const bar = solid(slab(0.42, h, 0.2), 0.34, c);
      bar.position.set(x, 0, 0.75);
      this.all.add(bar);
      return { bar, v: 0 };
    });
    const sun = new DirectionalLight(0xffffff, 3.2);
    sun.position.set(-4, 6, 9);
    this.scene.add(this.all, sun, new AmbientLight(0xffffff, 1.5));
  }
  resize() {
    this.camera.position.z = 15;
  }
  draw(t, dt) {
    const b = this.canvas.getBoundingClientRect(), near = performance.now() - pointer.at < 4000;
    const x = near ? (pointer.px - b.left - b.width / 2) / innerWidth : Math.sin(t * 0.7) * 0.4, y = near ? (pointer.py - b.top - b.height / 2) / innerHeight : Math.sin(t * 0.5) * 0.15;
    this.all.rotation.y = ease(this.all.rotation.y, x * 1.5, 4, dt);
    this.all.rotation.x = ease(this.all.rotation.x, y * 0.9, 4, dt);
    this.all.position.y = Math.sin(t * 1.1) * 0.12;
    this.bars.forEach((o, i) => {
      o.v = ease(o.v, music.group(i, 4), 14, dt);
      o.bar.scale.y = 0.45 + 0.65 * o.v;
      o.bar.position.z = 0.75 + 0.5 * o.v;
    });
    this.prompt.position.x = 0.16 * music.kick;
    this.renderer.render(this.scene, this.camera);
  }
}

// ---- One clock for all -----------------------------------------------------
const views = [];
const add = (make) => {
  try { const v = make(); views.push(v); return v; } catch (e) { console.info('beatscope: a 3D scene is off,', e.message); }
};
// Opened as a file, a page may not read its own video, so the film stays flat there.
const screen = location.protocol === 'file:' ? null : add(() => new Screen(document.getElementById('relief'), document.getElementById('screen')));
if (screen) window.beatscope.change = (style, swap) => screen.change(style, swap);
add(() => new Land(document.getElementById('land')));
add(() => new Logo(document.getElementById('logo')));
if (views.length) document.documentElement.classList.add('three');

let last = performance.now(), slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // On a computer that cannot keep up, fewer pixels make up for it.
  slow = Math.max(Math.min(slow, 0), slow + (dt > 0.028 && dt < 0.1 ? dt : -dt));
  if (slow > 1.5) {
    slow = -2;
    for (const v of views) { v.renderer.setPixelRatio(Math.max(0.6, v.renderer.getPixelRatio() * 0.7)); v.fit(); }
  }
  window.beatscope.tick(dt);
  for (const v of views) if (v.seen) v.draw(now / 1000, dt);
}
requestAnimationFrame(frame);
