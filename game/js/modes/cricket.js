// BACKYARD CRICKET — Chirag bats in his garden. His friends Adi and Siddhu, both left-arm bowlers, take an
// over each; whoever isn't bowling fields. Two overs, three wickets.
// Timing sets the power (on time = six, a touch off = four or a couple, way off = top edge or bowled);
// the shot goes where you aim: click / tap the field, or hold the arrow keys (screen directions) and press space.
// BOWL mode flips it: you are Chirag bowling right-arm at Adi then Siddhu (right-handed batters, the other one
// fields). You pick where each ball pitches and its pace; they chase TARGET. Straight yorkers and good-length
// balls are hard to hit, a change of pace fools them, loose balls go for six.
import * as THREE from 'three';
import { scene, camera, setLights, mesh, std, toon, particles, sfx, store, isTouch, toast, banner, setHud, setScore, setLives, audio, $ } from '../core.js';
import { chirag, Pose, makeCharacter, CHIRAG } from '../character.js';
import * as W from '../world.js';
import { say, sound } from '../commentary.js';

const G = 9.8;
const BALL_R = 0.11;
const BAT_X = 0.25;
const CONTACT_Z = 1.0;   // where the bat meets the ball
const STUMPS_Z = -0.45;
const CREASE_Z = 15.2;   // popping crease at the bowler's end: the no-ball line
const GATHER_Z = CREASE_Z + 1.6; // delivery stride starts here so the front foot lands behind the line
const RUNUP_Z = 20.5;
const TARGET = 20;       // bowl mode: Adi & Siddhu need this many off 2 overs, one wicket each
const AI_SPREAD = 3.4;   // bowl mode: how badly the batters mistime hard balls (tuned so good bowling wins ~70%)
const PACES = [ // bowl mode: your choice of pace; faster is harder to time, but loose fast balls still fly
  { name: 'slow', v: 10.5, diff: 0.8 },
  { name: 'medium', v: 14, diff: 1 },
  { name: 'fast', v: 18, diff: 1.25 },
];
const FENCE_R = 22;
const OVERS = 2;
const WICKETS = 3;
const FIELD_SPOT = new THREE.Vector3(-7.5, 0, 7);
// timing windows: the ball's distance from the contact point when he swings (m); + = early
const WIN = { six: 0.35, four: 0.8, runs: 1.3, edge: 1.8, late: -1.4 };
const DELIVERIES = [ // where the ball pitches (z) and a name for the commentary
  { zb: [1.0, 1.6], name: 'yorker', w: 1 },
  { zb: [2.2, 3.6], name: 'full', w: 3 },
  { zb: [4.0, 6.0], name: 'good length', w: 4 },
  { zb: [7.0, 8.6], name: 'bouncer', w: 1 },
];

// Chirag's friends: slim, a little taller than him, both bowl left-arm (and bat right-handed)
const FRIENDS = [
  { name: 'ADI', P: { ...CHIRAG, skin: 0xb07a52, hair: 0x15100d, hoodie: 0x1d4ed8, hood: 0x1e3a8a, jeans: 0x1f2937, cuff: 0x111827, text: 'ADI', textStroke: '#172554' } },
  { name: 'SIDDHU', P: { ...CHIRAG, skin: 0xd8a27a, hair: 0x241a14, hoodie: 0xb91c1c, hood: 0x7f1d1d, jeans: 0x475569, cuff: 0x334155, text: 'SIDDHU', textStroke: '#450a0a' } },
];

let world = null;
function buildWorld() {
  world = W.worldBundle();
  world.add(W.skyDome({ top: 0x3b82c4, mid: 0xf6c28b, bottom: 0x5a7a4a, stars: 0 }));
  const lawn = world.add(W.floatingIsland({ radius: 34, flat: 25, seed: 6, grassA: 0x3f8f3a, grassB: 0x5fae45, hills: 2 }));
  const outside = (x, z) => Math.hypot(x, z) < FENCE_R + 2.5;
  world.add(W.scatter(lawn, r => (r() < 0.4 ? W.pineTree() : W.roundTree()), { count: 26, rMin: 25, rMax: 32, seed: 14, avoid: outside, scale: [1.2, 2] }));
  world.add(W.meadow(lawn, { count: 260, rMin: FENCE_R + 0.6, rMax: 27, seed: 5 }));
  world.add(W.clouds({ count: 10, rMin: 60, rMax: 110, yMin: 25, yMax: 45, color: 0xffffff }));

  // mown strip, creases and the bowler's-end stumps
  const strip = mesh(new THREE.BoxGeometry(2.6, 0.03, 18), std(0xd9c98f), { shadow: false, receive: true });
  strip.position.set(0, 0.015, 7.5);
  world.add(strip);
  const white = toon(0xffffff);
  for (const [z, w] of [[STUMPS_Z, 2.4], [0.75, 2.6], [CREASE_Z, 2.6], [CREASE_Z + 1.2, 2.4]]) {
    const line = mesh(new THREE.BoxGeometry(w, 0.01, 0.05), white, { shadow: false });
    line.position.set(0, 0.035, z);
    world.add(line);
  }
  const far = makeStumps();
  far.position.z = CREASE_Z + 1.2;
  world.add(far);
  // picket fence: one instanced mesh
  const n = 150;
  const picket = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.9, 0.05), toon(0xf8fafc), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
    m.compose(new THREE.Vector3(Math.cos(a) * FENCE_R, 0.45, Math.sin(a) * FENCE_R), q, s);
    picket.setMatrixAt(i, m);
  }
  picket.castShadow = true;
  world.add(picket);
  const rail = mesh(new THREE.TorusGeometry(FENCE_R, 0.04, 6, 120), toon(0xe2e8f0), { shadow: false });
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 0.6;
  world.add(rail);
  return world;
}

function makeBat() {
  // toe hangs from the grip (the group origin sits between his hands)
  const bat = new THREE.Group();
  const grip = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10), toon(0x6d3fc0), { outline: 0.02 });
  grip.position.y = -0.1;
  bat.add(grip);
  const blade = mesh(new THREE.BoxGeometry(0.13, 0.56, 0.06), toon(0xecd9b0), { outline: 0.025 });
  blade.position.y = -0.55;
  bat.add(blade);
  const sticker = mesh(new THREE.BoxGeometry(0.135, 0.22, 0.062), toon(0x121214), { shadow: false });
  sticker.position.y = -0.42;
  bat.add(sticker);
  const stripe = mesh(new THREE.BoxGeometry(0.137, 0.05, 0.064), toon(0x6d3fc0), { shadow: false });
  stripe.position.y = -0.47;
  bat.add(stripe);
  return bat;
}

const STUMP_X = [-0.11, 0, 0.11], BAIL_X = [-0.055, 0.055];
function makeStumps() {
  const g = new THREE.Group();
  const wood = toon(0xf1d9a7);
  g.userData.parts = [];
  for (const x of STUMP_X) {
    const s = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.71, 8), wood);
    g.add(s);
    g.userData.parts.push(s);
  }
  for (const x of BAIL_X) {
    const b = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.11, 6), wood, { shadow: false });
    g.add(b);
    g.userData.parts.push(b);
  }
  resetStumps(g);
  return g;
}
function resetStumps(g) {
  g.userData.parts.forEach((p, i) => {
    p.position.set(i < 3 ? STUMP_X[i] : BAIL_X[i - 3], i < 3 ? 0.355 : 0.72, 0);
    p.rotation.set(0, 0, i < 3 ? 0 : Math.PI / 2);
    p.userData.v = null;
  });
}

function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(13,17,23,0.75)';
  g.beginPath(); g.roundRect(8, 8, 240, 48, 14); g.fill();
  g.font = '800 30px "JetBrains Mono", Consolas, monospace';
  g.fillStyle = '#facc15'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(2, 0.5, 1);
  s.position.y = 3.2;
  s.renderOrder = 10;
  return s;
}

function makeFriend({ name, P }) {
  const c = makeCharacter(P);
  const u = c.userData;
  u.torso.scale.set(0.78, 1.05, 0.8); // slim
  u.legs.forEach(l => l.scale.set(0.8, 1.12, 0.8));
  u.arms.forEach(a => a.scale.set(0.82, 1.08, 0.82));
  c.scale.setScalar(0.8 * 1.1); // a little taller than Chirag (0.8)
  u.bowlArm = 1; // left-arm (Chirag bowls with arms[0], his right)
  u.runX = -0.6;
  u.tag = nameTag(name);
  c.add(u.tag);
  u.name = name;
  return c;
}

const pick = list => {
  let r = Math.random() * list.reduce((a, d) => a + d.w, 0);
  for (const d of list) if ((r -= d.w) <= 0) return d;
  return list[0];
};
const moveToward = (obj, target, speed, dt) => {
  const dx = target.x - obj.position.x, dz = target.z - obj.position.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return 0;
  const step = Math.min(d, speed * dt);
  obj.position.x += (dx / d) * step;
  obj.position.z += (dz / d) * step;
  obj.rotation.y = Math.atan2(dx, dz);
  return d;
};

export function createCricket(api, { bowl = false } = {}) {
  const V = new THREE.Vector3(), handL = new THREE.Vector3(), handR = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2();
  const keys = { up: false, down: false, left: false, right: false };
  let friends = null;
  const lengthName = z => (z < 1.6 ? 'yorker' : z < 3.8 ? 'full' : z < 6.5 ? 'good length' : z < 8 ? 'short' : 'bouncer');
  return {
    name: bowl ? 'cricketbowl' : 'cricket',
    enter() {
      if (!world) buildWorld();
      if (!friends) friends = FRIENDS.map(makeFriend);
      this.group = new THREE.Group();
      scene.add(world.group, this.group);
      scene.fog = new THREE.Fog(0xf3d9b1, 60, 180);
      setLights({ sky: 0xfff1d6, ground: 0x3f6b35, hemiI: 1.3, sunColor: 0xfff0d0, sunI: 2.6, sunPos: [10, 16, 8], rimColor: 0xffc58a, rimI: 0.9, rimPos: [-6, 6, -10], box: 26, exposure: 1.05, bloomStrength: 0.35 });
      this.group.add(chirag, ...friends);
      this.bat = makeBat();
      this.group.add(this.bat); // world space: yaw toward the bowler / the shot, whoever is batting
      this.batterIdx = 0;
      this.stumps = makeStumps();
      this.stumps.position.z = STUMPS_Z;
      this.group.add(this.stumps);
      this.ball = mesh(new THREE.SphereGeometry(BALL_R, 16, 12), std(0xb91c1c, { roughness: 0.35 }));
      this.shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * 1.1, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
      this.shadow.rotation.x = -Math.PI / 2;
      this.group.add(this.ball, this.shadow);
      // bowl mode: where you want the ball to pitch
      this.marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95, depthWrite: false }));
      this.marker.rotation.x = -Math.PI / 2;
      this.marker.position.set(0, 0.04, 4.5);
      this.marker.visible = bowl;
      this.group.add(this.marker);
      if (bowl) { camera.fov = 36; camera.updateProjectionMatrix(); } // tighter lens down the pitch so you can aim
      this.runs = 0;
      this.best = store.get('best-cricket');
      this.maxW = bowl ? 2 : WICKETS;
      this.wickets = this.maxW;
      this.setPace(1);
      $('pace').classList.toggle('hidden', !bowl);
      this.balls = 0;
      this.dead = false;
      this.overShown = false;
      this.swingT = 9;
      this.swingA = 0;
      this.look = new THREE.Vector3(0, 1, 8);
      this.setOver(0);
      this.newBall(2.4);
      if (bowl) {
        setHud({ mode: isTouch ? 'BOWL' : 'YOU BOWL', scoreLabel: 'RUNS', bestLabel: 'TARGET', score: 0, best: TARGET, lives: this.wickets });
        banner(`DEFEND ${TARGET} RUNS<br><small>${isTouch ? 'tap' : 'click'} the pitch to aim · pick a pace · then BOWL${isTouch ? '' : ' (space)'}</small>`, 3000);
      } else {
        setHud({ mode: isTouch ? 'CRICKET' : 'BACKYARD CRICKET', scoreLabel: 'RUNS', score: 0, best: this.best, lives: this.wickets });
        banner(`ADI TO BOWL<br><small>${isTouch ? 'tap the field to hit there' : 'click the field to hit there · or arrows + space'}</small>`, 2600);
      }
      say(bowl ? 'start_bowl' : 'start_bat');
    },
    exit() {
      this.bat.removeFromParent();
      chirag.removeFromParent();
      chirag.scale.setScalar(1);
      $('pace').classList.add('hidden');
      friends.forEach(f => f.removeFromParent());
      scene.remove(world.group, this.group);
      Object.keys(keys).forEach(k => (keys[k] = false));
      friends.forEach(f => (f.userData.tag.visible = true));
      camera.fov = 50;
      camera.updateProjectionMatrix();
    },
    setOver(over) {
      if (bowl) [this.bowler, this.batter, this.fielder] = [chirag, friends[this.batterIdx], friends[1 - this.batterIdx]];
      else [this.batter, this.bowler, this.fielder] = [chirag, friends[over % 2], friends[(over + 1) % 2]];
      const b = this.bowler, bat = this.batter;
      b.position.set(b.userData.runX ?? 0.6, 0, RUNUP_Z);
      b.rotation.set(0, Math.PI, 0);
      this.fielder.position.copy(FIELD_SPOT);
      this.fielder.rotation.set(0, Math.atan2(-FIELD_SPOT.x, -FIELD_SPOT.z), 0);
      // everyone bats right-handed (hand = -1 would mirror the stance for a left-hander)
      this.hand = 1;
      friends.forEach(f => f.scale.setScalar(0.88));
      chirag.scale.setScalar(0.8);
      bat.position.set(BAT_X * this.hand, 0, 0);
      bat.rotation.set(0, -0.55 * this.hand, 0); // half side-on, eyes on the bowler
    },
    setPace(i) {
      this.pace = i;
      document.querySelectorAll('#pace button[data-pace]').forEach(b => {
        const on = +b.dataset.pace === i;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
    },
    newBall(wait = 1.2) {
      const over = Math.floor(this.balls / 6);
      if (bowl && this.wickets < this.maxW && this.batterIdx === 0) {
        this.batterIdx = 1;
        this.setOver(over);
        banner(`${this.batter.userData.name} WALKS IN<br><small>${this.fielder.userData.name} goes to field</small>`, 1600);
      } else if (this.balls > 0 && this.balls % 6 === 0) {
        this.setOver(over);
        banner(bowl ? `OVER ${over + 1}<br><small>${OVERS * 6 - this.balls} balls left · ${TARGET - this.runs} to defend</small>`
          : `OVER ${over + 1}<br><small>${this.bowler.userData.name} to bowl · ${this.fielder.userData.name} in the field</small>`, 1600);
      }
      this.armed = !bowl; // bowl mode waits for you to pick a spot
      this.marker.visible = bowl;
      const d = pick(DELIVERIES);
      this.d = bowl ? null : {
        name: d.name,
        zb: d.zb[0] + Math.random() * (d.zb[1] - d.zb[0]),
        speed: (13.5 + over * 1.5) * (0.92 + Math.random() * 0.16),
        xEnd: (Math.random() - 0.5) * 0.5, // left-armer angling across: line at the stumps
      };
      this.state = 'wait';
      this.waitT = wait;
      this.swung = false;
      this.pending = null;
      this.hit = null;
      this.ball.visible = this.shadow.visible = false;
      resetStumps(this.stumps);
    },
    /** Bowl mode: you picked a spot on the pitch → that's where this ball lands. */
    arm() {
      if (!bowl || this.dead || this.state !== 'wait' || this.armed) return;
      const m = this.marker.position, pace = PACES[this.pace];
      this.armed = true;
      this.d = { name: `${pace.name} ${lengthName(m.z)}`, zb: m.z, tx: m.x, pace: this.pace, speed: pace.v * (0.97 + Math.random() * 0.06) };
      audio.beep(520, 0.06, 'triangle', 0.04, 200);
    },
    aimMarker(ev) {
      ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(ground, V)) this.marker.position.set(THREE.MathUtils.clamp(V.x, -1.1, 1.1), 0.04, THREE.MathUtils.clamp(V.z, 0.4, 9.5));
    },
    /** Canvas tap / click: bat mode swings toward it, bowl mode pitches the ball there. */
    tap(ev) {
      if (!bowl) return this.swing(ev);
      if (!this.armed) this.aimMarker(ev); // aim only: change spot and pace freely, then BOWL
    },
    hover(ev) { if (bowl && !this.armed && ev.pointerType === 'mouse' && ev.buttons) this.aimMarker(ev); },
    /** Bowl mode AI: how the batter plays this ball. null = leaves it; else when to swing (m early) and where. */
    aiPlan(d) {
      const line = Math.abs(d.xEnd), z = d.zb;
      let diff = z < 1.6 ? 0.85 : z < 3.8 ? 0.35 : z < 6.5 ? 0.65 : z < 8 ? 0.45 : 0.3;
      diff *= line < 0.2 ? 1.1 : line < 0.5 ? 0.95 : 0.6;
      diff *= PACES[d.pace].diff;
      if (this.lastPace !== undefined && Math.abs(d.pace - this.lastPace) === 2) diff *= 1.25; // slow after fast (or back): fooled
      this.lastPace = d.pace;
      if (line > 0.45 && Math.random() < 0.55) return null;
      const g = (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; // roughly normal, sd ~0.58
      return { off: g * (0.3 + AI_SPREAD * diff), aim: (Math.random() * 2 - 1) * 2.6 };
    },
    release(from) {
      const d = this.d;
      d.rel = from.clone();
      // straight to the pitching spot, then it holds its line with a little drift across (left-arm angle)
      if (d.tx === undefined) d.tx = d.xEnd;
      d.drift = ((d.tx - from.x) / (from.z - d.zb)) * 0.2;
      d.xEnd = d.tx + d.drift * (d.zb - STUMPS_Z);
      this.plan = bowl ? this.aiPlan(d) : null;
      this.marker.visible = false;
      d.tb = (from.z - d.zb) / d.speed;
      d.vy0 = (BALL_R - from.y + 0.5 * G * d.tb * d.tb) / d.tb; // pitches exactly at zb
      d.tTotal = (from.z - (STUMPS_Z - 3)) / d.speed;
      // bounce set by length: full balls hit low on the stumps, good length near the top, short ones go over;
      // pace adds a little carry
      const hAt = THREE.MathUtils.clamp(0.25 + 0.11 * d.zb + (d.pace === 2 ? 0.08 : d.pace === 0 ? -0.08 : 0), 0.2, 1.4);
      const u = (d.zb - STUMPS_Z) / d.speed;
      d.vyOut = (hAt - BALL_R + 0.5 * G * u * u) / u;
      this.t = 0;
      this.state = 'bowl';
      this.deliveryAt(0, this.ball.position);
      this.ball.visible = true;
      audio.beep(160, 0.1, 'sawtooth', 0.04, 60);
    },
    deliveryAt(t, out) {
      const d = this.d, r = d.rel;
      const z = r.z - d.speed * t;
      let y;
      if (t < d.tb) y = r.y + d.vy0 * t - 0.5 * G * t * t;
      else {
        const vyOut = d.vyOut, u = t - d.tb;
        y = BALL_R + vyOut * u - 0.5 * G * u * u;
      }
      const x = z >= d.zb ? r.x + (d.tx - r.x) * ((r.z - z) / (r.z - d.zb)) : d.tx + d.drift * (d.zb - z);
      return out.set(x, Math.max(BALL_R, y), z);
    },
    /** Swing. `ev` (pointer event) aims at that spot on the field; otherwise the held arrow keys, otherwise straight. */
    swing(ev, aiAim) {
      if (this.dead || this.swung || this.state !== 'bowl') return;
      this.swung = true;
      this.swingT = 0;
      audio.beep(240, 0.06, 'triangle', 0.04, 120);
      const dz = this.ball.position.z - CONTACT_Z; // + early, - late
      let aim = null;
      if (aiAim !== undefined) aim = aiAim;
      else if (ev) {
        ndc.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        if (ray.ray.intersectPlane(ground, V)) aim = Math.atan2(V.x - BAT_X, V.z);
      } else {
        // screen directions from the side-on camera: right = behind the stumps (-z), up = far side (-x)
        const ax = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), az = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
        if (ax || az) aim = Math.atan2(ax, az);
      }
      if (aim === null) aim = THREE.MathUtils.clamp(dz * 0.8, -1, 1); // straight; early pulls, late cuts
      this.swingA = aim;
      const grade = dz > WIN.edge || dz < WIN.late ? 'miss'
        : Math.abs(dz) < WIN.six ? 'six' : Math.abs(dz) < WIN.four ? 'four' : Math.abs(dz) < WIN.runs ? 'runs' : 'edge';
      if (grade !== 'miss') this.pending = { grade, aim: aim + (Math.random() - 0.5) * 0.15 + dz * 0.12 };
    },
    strike({ grade, aim }) {
      const p = this.ball.position;
      let h, vy, a = aim;
      if (grade === 'six') { h = 15 + Math.random() * 3; vy = 10.5 + Math.random() * 2; }
      else if (grade === 'four') { h = 25; vy = 2.4; }
      else if (grade === 'runs') { h = 9.5; vy = 1.8; }
      else { h = 3 + Math.random() * 2; vy = 9 + Math.random() * 2; a = aim + (Math.random() - 0.5) * 1.2; } // top edge, skied
      this.hit = { grade, v: new THREE.Vector3(Math.sin(a) * h, vy, Math.cos(a) * h), bounces: 0, boundary: false, t: 0, stopped: false };
      this.state = 'hit';
      p.z = Math.max(p.z, CONTACT_Z - 0.2);
      particles.burst(p.clone(), 0xfde68a, grade === 'six' ? 22 : 10, 5);
      sound(grade === 'edge' ? 'edge' : 'bat', grade === 'six' ? 1 : grade === 'edge' ? 0.5 : 0.8);
    },
    settle(result) {
      if (this.state === 'done') return;
      this.state = 'done';
      this.balls += 1;
      const add = { six: 6, four: 4, two: 2, one: 1, dot: 0 }[result] ?? 0;
      this.runs += add;
      setScore(this.runs, bowl ? TARGET : Math.max(this.best, this.runs));
      const out = result === 'bowled' || result === 'caught';
      const by = result === 'bowled' ? this.bowler.userData.name : this.fielder.userData.name;
      const who = c => (c === chirag ? 'chirag' : c.userData.name.toLowerCase());
      const need = bowl && !out ? ` (${Math.max(0, TARGET - this.runs)} needed)` : '';
      if (out) say(`${result}_${who(result === 'bowled' ? this.bowler : this.fielder)}_${who(this.batter)}`);
      else say(`${{ six: 'six', four: 'four', two: 'runs', one: 'runs' }[result] ?? 'dot'}_${who(this.batter)}`, need);
      // real crowd: cheer + "wow" for a six, applause for a four; a wicket gets "aww" when you're batting,
      // "wow" + applause when you're bowling
      if (result === 'six') { sound('cheer', 0.9); sound('wow', 0.8); }
      else if (result === 'four') sound('clap', 0.7);
      else if (out) { if (bowl) { sound('wow', 0.8); sound('clap', 0.6); } else sound('aww', 0.8); }
      if (out) {
        this.wickets -= 1;
        setLives(this.wickets);
        if (bowl) banner(result === 'bowled' ? `BOWLED HIM!<br><small>you knock ${this.batter.userData.name}'s stumps over</small>` : `CAUGHT!<br><small>${by} takes it · ${this.batter.userData.name} is out</small>`, 1600);
        else banner(result === 'bowled' ? `BOWLED!<br><small>${by} hits the stumps</small>` : `CAUGHT!<br><small>by ${by}</small>`, 1600);
      } else if (result === 'six') banner(bowl ? `SIX!<br><small>${this.batter.userData.name} smashed that one</small>` : 'SIX! 🏏<br><small>over the fence</small>', 1400);
      else if (result === 'four') banner('FOUR!', 1100);
      if (this.wickets <= 0 || this.balls >= OVERS * 6 || (bowl && this.runs >= TARGET)) { this.dead = true; this.deathT = 0; }
      this.nextT = out ? 2.2 : 1.8; // watch the ball finish, then the next delivery
    },
    update(dt, t) {
      world.update(t, dt);
      const P = this.ball.position;
      if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(t * 6) * 0.15);
      this.updateBowler(dt, t);

      if (this.state === 'bowl') {
        this.t += dt;
        const prevZ = P.z;
        this.deliveryAt(this.t, P);
        if (this.plan && !this.swung && P.z - CONTACT_Z <= this.plan.off) this.swing(null, this.plan.aim);
        if (this.pending && P.z <= CONTACT_Z) this.strike(this.pending);
        else if (prevZ > STUMPS_Z && P.z <= STUMPS_Z && Math.abs(P.x) < 0.24 && P.y < 0.72 + BALL_R) { // hits the stumps
          this.stumps.userData.parts.forEach(s => (s.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 3, -4 - Math.random() * 3)));
          particles.burst(new THREE.Vector3(0, 0.7, STUMPS_Z), 0xf1d9a7, 18, 6);
          sound('stumps', 1);
          this.ball.visible = false;
          this.settle('bowled');
        } else if (this.t > this.d.tTotal) this.settle('dot');
      } else if ((this.state === 'hit' || this.state === 'done') && this.hit && this.ball.visible && !this.hit.stopped) {
        const h = this.hit;
        h.t += dt;
        h.v.y -= G * dt;
        P.addScaledVector(h.v, dt);
        if (P.y < BALL_R) {
          P.y = BALL_R;
          h.bounces += 1;
          h.v.y = Math.abs(h.v.y) * 0.45;
          h.v.x *= 0.8; h.v.z *= 0.8;
        }
        const r = Math.hypot(P.x, P.z);
        if (this.state === 'hit') {
          if (r > FENCE_R && !h.boundary) { h.boundary = true; this.settle(h.bounces === 0 ? 'six' : 'four'); }
          else if (h.grade === 'edge' && h.bounces > 0) this.settle('one');
          else if (h.t > 3) this.settle(r > 11 ? 'two' : 'one');
        }
        if (r > FENCE_R + 6) this.ball.visible = false;
      }
      if (this.state === 'done' && !this.dead && (this.nextT -= dt) <= 0) this.newBall();
      this.updateFielder(dt, t);

      this.shadow.position.set(P.x, 0.04, P.z);
      this.shadow.visible = this.ball.visible;
      this.stumps.userData.parts.forEach(s => {
        const v = s.userData.v;
        if (!v) return;
        v.y -= G * dt;
        s.position.addScaledVector(v, dt);
        s.rotation.x += dt * 9;
        if (s.position.y < 0.02) { s.position.y = 0.02; v.set(0, 0, 0); }
      });
      this.poseBatter(dt, t);

      if (this.dead) {
        this.deathT += dt;
        if (this.deathT > 1.8 && !this.overShown) {
          this.overShown = true;
          if (bowl) this.bowlOver();
          else {
            if (this.wickets > 0) toast(`innings over · ${this.runs} off ${OVERS} overs`, 2500);
            say('end_bat');
            api.gameOver('cricket', this.runs);
          }
        }
      }

      // landscape: side-on from square leg, bowler on the left, batter on the right (screen right = -z).
      // portrait (phones): behind the batter looking down the pitch, so the whole 17 m strip fits the tall screen.
      // Both follow a struck ball a little; in portrait the camera also rises when it goes behind him.
      const portrait = camera.aspect < 0.9;
      const flying = this.hit && this.ball.visible && (this.state === 'hit' || this.state === 'done');
      let want;
      if (bowl) {
        // bowler's end view: just behind the bowling crease, the bowler runs past on the left and away down the pitch
        camera.position.set(0.9, portrait ? 3.8 : 3.0, portrait ? 21 : 19.6);
        want = flying ? V.set(P.x * 0.6, Math.min(4, 0.6 + P.y * 0.5), Math.min(P.z, 4)) : V.set(0, 0.3, portrait ? 4.5 : 3.5);
      } else if (portrait) {
        const behind = flying ? Math.max(0, -P.z) : 0;
        camera.position.set(-1.4, 4.4 + behind * 0.5, -7.5 - behind * 0.3);
        want = flying ? V.set(P.x * 0.6, Math.min(4, 0.8 + P.y * 0.5), Math.max(3, P.z * 0.7)) : V.set(0, 0.2, 8.5);
      } else {
        camera.position.set(13, 4.4, 8.5);
        want = flying ? V.set(P.x * 0.45, Math.min(5, 1 + P.y * 0.5), 8 + (P.z - 8) * 0.45) : V.set(0, 1.1, 8.5);
      }
      this.look.lerp(want, Math.min(1, dt * 3));
      camera.lookAt(this.look);
    },
    updateBowler(dt, t) {
      const b = this.bowler, u = b.userData;
      if (this.state === 'wait') {
        this.waitT -= dt;
        // walk back to the top of the run-up, then the run-up itself
        if (this.waitT > 0 || !this.armed) {
          const moving = moveToward(b, V.set(-0.6, 0, RUNUP_Z), 3.5, dt) > 0.05;
          if (moving) Pose.run(b, t, 7); else { b.rotation.y = Math.PI; Pose.idle(b, t); }
          return;
        }
        b.rotation.y = Math.PI;
        b.position.z -= 6.5 * dt;
        Pose.run(b, t, 13);
        if (b.position.z <= GATHER_Z) { this.deliverT = 0; this.state = 'deliver'; }
        return;
      }
      if (this.state === 'deliver') {
        // left-arm windmill over the top; the ball leaves the hand as the arm passes vertical
        this.deliverT += dt;
        const k = Math.min(1, this.deliverT / 0.32);
        Pose.reset(b);
        Pose.blink(b, t);
        u.rig.rotation.x = 0.25 * k;
        u.legs[0].rotation.x = -0.6; u.legs[1].rotation.x = 0.5;
        const a = u.bowlArm ?? 0, sg = a ? 1 : -1; // friends bowl left-arm, Chirag right-arm
        u.arms[a].rotation.set(-0.3 - k * 3.6, 0, 0.15 * sg);
        u.arms[1 - a].rotation.set(-1.8 + k * 2.2, 0, -0.3 * sg);
        b.position.z -= 2.5 * dt;
        if (k >= 1) {
          b.updateMatrixWorld(true);
          u.arms[u.bowlArm ?? 0].children[1].getWorldPosition(V);
          this.release(V);
        }
        return;
      }
      // follow-through, then stand and watch
      if (this.state === 'bowl' && this.t < 0.6) { b.position.z -= 3 * dt * (1 - this.t / 0.6); Pose.run(b, t, 9); }
      else if (this.state === 'done' && this.hit === null && this.wickets < this.maxW && this.waitT === undefined) Pose.idle(b, t);
      else (this.dead && !this.batterWon() ? Pose.cheer : Pose.idle)(b, t);
    },
    updateFielder(dt, t) {
      const f = this.fielder, h = this.hit, P = this.ball.position;
      if (h && this.ball.visible && !h.boundary && !h.stopped && (this.state === 'hit' || this.state === 'done')) {
        // run to where the ball will come down (in the air) or to the ball itself (on the ground)
        let target = P;
        if (h.bounces === 0) {
          const tl = (h.v.y + Math.sqrt(h.v.y * h.v.y + 2 * G * Math.max(0, P.y - BALL_R))) / G;
          target = V.set(P.x + h.v.x * tl, 0, P.z + h.v.z * tl);
        }
        moveToward(f, target, 5.2, dt);
        Pose.run(f, t, 14);
        const reach = Math.hypot(f.position.x - P.x, f.position.z - P.z);
        if (reach < 0.8 && P.y < 2.3) {
          if (h.bounces === 0 && this.state === 'hit') { this.settle('caught'); h.stopped = true; this.ball.visible = false; }
          else if (h.bounces > 0) {
            h.stopped = true;
            this.ball.visible = false;
            if (this.state === 'hit') this.settle(Math.hypot(P.x, P.z) > 11 ? 'two' : 'one');
          }
        }
        return;
      }
      const home = moveToward(f, FIELD_SPOT, 3.5, dt) > 0.05;
      if (home) Pose.run(f, t, 7);
      else {
        f.rotation.y = Math.atan2(-FIELD_SPOT.x, -FIELD_SPOT.z);
        (this.dead && !this.batterWon() ? Pose.cheer : Pose.idle)(f, t);
      }
    },
    poseBatter(dt, t) {
      // proper side-on stance: front shoulder to the bowler, knees bent, head turned down the pitch, bat
      // grounded behind the toes; backlift as the bowler runs in, then the swing opens up toward the shot
      const B = this.batter, u = B.userData, hand = this.hand, base = -1.3 * hand, s = Math.abs(B.scale.y);
      if (this.dead) { (this.batterWon() ? Pose.cheer : Pose.sad)(B, t); this.bat.visible = false; return; }
      this.bat.visible = true;
      Pose.reset(B);
      Pose.blink(B, t);
      this.swingT += dt;
      const swinging = this.swingT < 0.7;
      let lift;
      if (this.swingT < 0.22) lift = THREE.MathUtils.lerp(2.3, -1.6, this.swingT / 0.22);
      else if (swinging) lift = -1.6;
      else lift = this.state === 'bowl' || this.state === 'deliver' ? 2.3 : this.state === 'wait' && this.waitT <= 0 && this.armed ? 1.3 : null;
      const turn = swinging ? THREE.MathUtils.clamp(Math.atan2(Math.sin(this.swingA - base), Math.cos(this.swingA - base)), -1.8, 1.8) * 0.6 : 0;
      B.rotation.y += (base + turn - B.rotation.y) * Math.min(1, dt * 10);
      u.rig.position.y = -0.1 + Math.sin(t * 2) * 0.008; // knees bent
      u.torso.rotation.x = 0.16; // leaning over the bat
      u.legs[0].rotation.set(-0.22, 0, -0.1);
      u.legs[1].rotation.set(0.22, 0, 0.1);
      const raise = Math.max(0, (this.bat.userData.lift ?? 0.4) - 0.4) * 0.55;
      u.arms[0].rotation.set(-1.15 - raise, 0, 0.7);
      u.arms[1].rotation.set(-1.15 - raise, 0, -0.7);
      u.head.rotation.y = 1.15 - hand * turn * 0.6; // eyes on the bowler
      B.updateMatrixWorld(true);
      u.arms[0].children[1].getWorldPosition(handL);
      u.arms[1].children[1].getWorldPosition(handR);
      const grip = this.bat.position.copy(handL).add(handR).multiplyScalar(0.5);
      // resting: tilt the bat back just enough for the toe to touch the ground
      const bs = s * 1.2; // bat sized to his hands-to-ground height (chibi proportions)
      const reach = 0.83 * bs, rest = Math.acos(THREE.MathUtils.clamp((grip.y - 0.03) / reach, -1, 1));
      const target = lift ?? rest;
      const prev = this.bat.userData.lift ?? target;
      const L = (this.bat.userData.lift = this.swingT < 0.22 ? target : prev + (target - prev) * Math.min(1, dt * 7));
      this.bat.scale.setScalar(bs);
      this.bat.rotation.set(L, swinging ? this.swingA : 0, 0, 'YXZ'); // yaw: down the pitch, or along the shot
    },
    batterWon() { return bowl ? this.runs >= TARGET : this.wickets > 0; },
    bowlOver() {
      const taken = this.maxW - this.wickets, won = this.runs < TARGET;
      // best = most wickets, then fewest runs conceded
      const score = taken * 100 + Math.max(0, 99 - this.runs), best = store.get('best-cricketbowl');
      if (score > best) store.set('best-cricketbowl', score);
      say(won ? 'win_bowl' : 'lose_bowl');
      $('pace').classList.add('hidden');
      api.finish({
        title: won ? `YOU DEFENDED ${TARGET}!` : 'ADI & SIDDHU CHASED IT',
        big: `${taken} WKT${taken === 1 ? '' : 'S'} · ${this.runs} RUNS`,
        sub: score > best ? 'new best spell!' : won ? 'hehe, they owe you a treat.' : 'bowl straighter and fuller, and mix up the pace',
      });
    },
    onKey(k, down) {
      if (bowl) {
        if (!down || this.armed) return;
        const m = this.marker.position, step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.4], ArrowDown: [0, 0.4] }[k];
        if (step) m.set(THREE.MathUtils.clamp(m.x + step[0], -1.1, 1.1), 0.04, THREE.MathUtils.clamp(m.z + step[1], 0.4, 9.5));
        if (k === ' ') this.arm();
        if (['1', '2', '3'].includes(k)) this.setPace(+k - 1);
        return;
      }
      if (['ArrowUp', 'w', 'W'].includes(k)) keys.up = down;
      if (['ArrowDown', 's', 'S'].includes(k)) keys.down = down;
      if (['ArrowLeft', 'a', 'A'].includes(k)) keys.left = down;
      if (['ArrowRight', 'd', 'D'].includes(k)) keys.right = down;
      if (down && k === ' ') this.swing();
    },
  };
}
