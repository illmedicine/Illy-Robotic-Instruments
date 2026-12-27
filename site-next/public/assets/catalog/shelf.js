/* Illy Robotic Instruments product shelf.
 *
 * The RAVEN-1 robot is ported from the ScreenBuddy rig (SCREENBUDDY/screen-buddy-starter/web/js/robot.js):
 * the same side-elevation skeleton and four postures. It walks a corridor between two bleacher-style banks,
 * each product on its own step. Its head locks the phone on a product, but only where the neck can tilt to,
 * from where the robot stands and in its current posture.
 *
 * The robot is controlled by pressing and holding on its body: dragging sideways walks it, and dragging up and
 * down changes its posture. A finger works the same way. Clicking a product locks the beam on it.
 *
 * No dependencies. Pure geometry is exported for tests; the DOM is only touched in a browser.
 */
(function () {
  'use strict';

  // ---- Geometry: centimetres, drawn at SC px per cm; the floor is at FLOOR px ----
  var NS = 'http://www.w3.org/2000/svg';
  var SC = 2.3, FLOOR = 384;
  var R = 8, L = 38, TORSO = 40, NECK = 4, PHONE = 19;     // wheel radius, leg, torso, neck, phone (cm)
  var DOCK = { back: -60, fwd: 180 };                        // head reach relative to the torso, degrees; + tilts toward the shelf
  var RANGE = 2000;                                          // the laser spans the whole corridor, so every product is in range
  var ROBOT_SCALE = 0.5;                                     // the robot is drawn at half its rig size, standing on the same floor
  var BODY_CY = 200;                                         // the rig's body centre, where it turns in a flip (rig px)
  var GRAV = 1500, JUMP_H = 70;                              // jump physics, world px and seconds
  var CLICK_MS = 360, IDLE_MS = 5000, DRUNK_MS = 6500, FALL_MS = 850;
  var VIEW_X0 = -600, VIEW_W = 1200, VIEW_H = 420;           // the whole corridor is on screen at once

  // Joint angles per posture. s = shin, t = thigh, q = torso lean, a1/a2 = arm joints.
  var POSES = {
    stand: { s: 0,  t: 0,  q: 0,   a1: 8,  a2: 34 },
    squat: { s: 50, t: 60, q: 28,  a1: 40, a2: 78 },
    sit:   { s: 72, t: 78, q: 2,   a1: 25, a2: 70 },
    lay:   { s: 82, t: 88, q: -88, a1: 92, a2: 92 }
  };
  var ORDER = ['stand', 'squat', 'sit', 'lay'];
  var LABEL = { stand: 'Stand', squat: 'Squat', sit: 'Sit', lay: 'Lay down' };

  // Bleachers: each product stands on its own step. Left steps climb outward on even levels, right steps on odd
  // levels, so all 13 products sit at different heights.
  var STEP_X0 = 220, STEP_DX = 52;                           // first step's distance from the centre, and the step pitch (px)
  var LEFT_STEPS = 7, RIGHT_STEPS = 6;
  var WALL = STEP_X0 - 50;                                   // the robot stays at least 50 px from the nearest step
  var LAY_MARGIN = 50;                                       // lying down needs room for the torso along the floor (half size)
  var MIN_SIGHT = 20;                                        // closer than this, the phone cannot see the product (world px)

  var PRODUCTS = [
    { name: 'Matte Hertz', cat: 'Apparel · IoT wearables', href: '/matte-hertz/', logo: 'assets/products/matte-hertz.webp',
      blurb: 'Fitted leather, knits and cargos cut in numbered runs, plus connected wearables. Built on ESP32, LoRa, Bluetooth and NFC, including AR glasses and a ring.' },
    { name: 'IllySocial', cat: 'Creator growth hub', href: '/isocial/', logo: 'assets/products/illysocial.webp',
      blurb: 'A home for creators that links the Illy ecosystem into one growth path. Fund a package, then follow it through tasks, earners, content and promotion.' },
    { name: 'DisCryptoBank', cat: 'Crypto payroll · events', href: 'https://dcb-gm.com/', logo: 'assets/products/discryptobank.webp',
      blurb: 'An autonomous crypto payroll and event engine powered by Solana. Pay teams, run bulk tasks and host verified contests and games inside Discord.' },
    { name: 'Coindrop', cat: 'Watch and earn', href: 'https://coindrop.in/', logo: 'assets/products/coindrop.webp',
      blurb: 'Turns screen time into Solana. Members watch YouTube and engage on Instagram for daily payouts to their wallet, while creators gain real engagement.' },
    { name: 'SocialPlug', cat: 'Social marketing engine', href: '/socialplug/', logo: 'assets/products/socialplug.webp',
      blurb: 'Automates content distribution, technical SEO and creative growth across platforms, so a brand can grow its reach without an ad budget or agency retainer.' },
    { name: 'LivePay', cat: 'Personal data earnings · prototype', href: 'https://illmedicine.github.io/LivePay/', logo: 'assets/products/livepay.webp',
      blurb: 'A wallet that shows what your online activity is worth, tracked by a Chrome extension. Earnings split 85% to you and 15% to community reinvestment.' },
    { name: 'ResiGrid', cat: 'PropTech · rent and reputation', href: 'https://resigrid.co/', logo: 'assets/products/resigrid.webp',
      blurb: 'Property management built on fair data. Tenants pay rent with no fees and build an RGE Score, while landlords list, screen, lease and pay per occupied unit.' },
    { name: 'Buffalo Eats', cat: 'Home-chef ordering', href: 'https://buffaloeats.food', logo: 'assets/products/buffaloeats.webp',
      blurb: 'Order homemade soul food, BBQ, Caribbean and baked goods direct from Buffalo home chefs, for pickup or delivery. Chefs run their own menu and prices.' },
    { name: 'SquadREN', cat: 'Shared-space freight', href: 'https://www.squad-ren.com/', logo: 'assets/products/squad-ren.webp',
      blurb: 'Book space on independent 18-wheelers already heading your way. Watch trucks on a live map, search a lane, check your fit and track the delivery.' },
    { name: 'IRAI Academy', cat: 'AI developer education', href: 'https://www.illyrobotic-ai.com/IR-AIcademy/', logo: 'assets/products/irai-academy.webp',
      blurb: 'A 12-week, project-based course in building with AI tools. Learn web, mobile and business apps with code reviews, mentoring and portfolio-ready work.' },
    { name: 'I-RIS', cat: 'Streaming · film studio', href: 'https://illy-ris.com', logo: 'assets/products/i-ris.webp',
      blurb: 'Illy Robotic Instruments Studios streams original mini-series, IRL reality shows and exclusive content, with a home for creators, networks and fans.' },
    { name: 'WorldSAR', cat: 'Satellite tracking · open data', href: 'https://illmedicine.github.io/IR-SAR-VUE/', logo: 'assets/products/worldsar.webp',
      blurb: 'A real-time orbital tracker for satellites including the ISS, Hubble and Landsat, with ground footprints, Landsat imagery and overpass tools.' },
    { name: 'Web Designs', cat: 'Web design · brand marketing', href: '/web-designs/', logo: 'assets/products/webdesigns.webp',
      blurb: 'A studio service for logos, websites, online stores, admin dashboards, SEO and digital marketing, from a single landing page to a full platform.' },
    { name: 'Platform Manager', cat: 'Microsoft 365 control plane', href: '/PlatformManager/', logo: '/PlatformManager/assets/img/favicon.svg',
      blurb: 'One view of Microsoft 365, Power Platform, Fabric and Copilot across one or many tenants. Get current answers on usage, licences, workflows and spend.' },
    { name: 'Echo Vue', cat: 'Privacy-first room sensing', href: '/EchoVue/', logo: '/assets/echo-vue/favicon.svg',
      blurb: 'Turns the WiFi a building already has into live occupancy for hallways, lobbies and public areas. No cameras, no images and nothing that identifies anyone.' }
  ];

  // Product i sits in SLOTS[i]: the left bank's steps first (near to far), then the right bank's.
  var SLOTS = [];
  for (var li = 0; li < LEFT_STEPS; li++) SLOTS.push({ side: -1, x: -(STEP_X0 + STEP_DX * li), cm: 24 + 18 * li });
  for (var ri = 0; ri < RIGHT_STEPS; ri++) SLOTS.push({ side: 1, x: STEP_X0 + STEP_DX * ri, cm: 33 + 18 * ri });
  SLOTS.forEach(function (s) { s.y = FLOOR - s.cm * SC; });
  // Drone pedestals hover over the walking corridor, where the robot can lock on from above its head.
  var DRONE_BASE = [{ x: -170, y: 90 }, { x: 180, y: 102 }];
  DRONE_BASE.forEach(function (b) { SLOTS.push({ side: 0, drone: true, cm: 150, base: b, x: b.x, y: b.y }); });

  // Where the robot can sleep: every spot from which, lying down, its head stays locked on the Platform Manager
  // drone however far the wind pushes it (up to DRIFT_X and DRIFT_Y px). A fresh one is picked at each fall.
  var SLEEP_SLOT = PRODUCTS.map(function (p) { return p.name; }).indexOf('Platform Manager');
  var DRIFT_X = 24, DRIFT_Y = 10;
  function sleepSpots() {
    var b = SLOTS[SLEEP_SLOT].base, lim = limitFor('lay'), spots = [];
    for (var x = -lim; x <= lim; x += 2) {
      var held = [[-DRIFT_X, -DRIFT_Y], [-DRIFT_X, DRIFT_Y], [DRIFT_X, -DRIFT_Y], [DRIFT_X, DRIFT_Y]].every(function (d) {
        return aimAt(POSES.lay, x, { x: b.x + d[0], y: b.y + d[1], drone: true }).reach;
      });
      if (held) spots.push(x);
    }
    return spots;
  }

  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function wrap(d) { return ((d + 180) % 360 + 360) % 360 - 180; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Joint positions for a posture, in the robot's own frame (x is forward). dx shifts the figure (far leg).
  function skeleton(p, dx) {
    var W = { x: dx || 0, y: FLOOR - R * SC };
    var knee = { x: W.x + L * SC * Math.sin(rad(p.s)), y: W.y - L * SC * Math.cos(rad(p.s)) };
    var hip = { x: knee.x - L * SC * Math.sin(rad(p.t)), y: knee.y - L * SC * Math.cos(rad(p.t)) };
    var sh = { x: hip.x + TORSO * SC * Math.sin(rad(p.q)), y: hip.y - TORSO * SC * Math.cos(rad(p.q)) };
    var neck = { x: sh.x + NECK * SC * Math.sin(rad(p.q)), y: sh.y - NECK * SC * Math.cos(rad(p.q)) };
    return { W: W, knee: knee, hip: hip, sh: sh, neck: neck };
  }

  // The robot faces the side its target is on. The head angle is worked out in the robot's own rig units, where
  // the robot is ROBOT_SCALE times its drawn size, so a target's offset is converted into rig units first.
  // abs is the angle to draw. A product is in reach when the head can point at it and it is within the camera's
  // range; far means only the range is the problem.
  function facingOf(T) { return T.x < 0 ? -1 : 1; }
  function rigTarget(rx, T) {
    return { x: (T.x - rx) * facingOf(T) / ROBOT_SCALE, y: FLOOR - (FLOOR - T.y) / ROBOT_SCALE };
  }
  function aimAt(p, rx, T) {
    var worldLx = (T.x - rx) * facingOf(T);
    var r = rigTarget(rx, T);
    var n = skeleton(p, 0).neck;
    var want = deg(Math.atan2(r.x - n.x, -(r.y - n.y)));
    var rel = wrap(want - p.q);
    var held = Math.max(DOCK.back, Math.min(DOCK.fwd, rel));
    var tooFar = worldLx > RANGE;
    return { abs: p.q + held, reach: Math.abs(rel - held) < 1 && !tooFar && (T.drone || worldLx >= MIN_SIGHT), far: tooFar, dev: Math.abs(rel - held) };
  }

  // How far the robot may walk in a posture.
  function limitFor(p) { return p === 'lay' ? WALL - LAY_MARGIN : WALL; }

  // The nearest spot along the corridor where the phone can reach T from posture p. null if there is none.
  function spotFor(T, p, from) {
    var best = null, lim = limitFor(p);
    for (var x = -lim; x <= lim; x += 2) {
      if (!aimAt(POSES[p], x, T).reach) continue;
      if (best === null || Math.abs(x - from) < Math.abs(best - from)) best = x;
    }
    return best;
  }

  // Where the phone's camera sits for a neck point and a head angle (in the robot's frame).
  function camera(neck, head) {
    return { x: neck.x + PHONE * SC * 0.9 * Math.sin(rad(head)), y: neck.y - PHONE * SC * 0.9 * Math.cos(rad(head)) };
  }

  // Pointing up and down over the body sets the posture: head height, then squat, sit, lay.
  function postureAtY(y) {
    var ry = FLOOR + (y - FLOOR) / ROBOT_SCALE;              // the pointer in rig units
    if (ry < 160) return 'stand';
    if (ry < 225) return 'squat';
    if (ry < 290) return 'sit';
    return 'lay';
  }

  var lib = {
    POSES: POSES, ORDER: ORDER, LABEL: LABEL, DOCK: DOCK, PRODUCTS: PRODUCTS, SLOTS: SLOTS, WALL: WALL,
    SLEEP_SLOT: SLEEP_SLOT, sleepSpots: sleepSpots, skeleton: skeleton, aimAt: aimAt, spotFor: spotFor, postureAtY: postureAtY, camera: camera, FLOOR: FLOOR, SC: SC
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;

  // ---- Browser: draw the bleachers and the robot; handle the mouse, touch and keyboard ----
  function init() {
    var host = document.getElementById('shelf');
    var stage = document.getElementById('shelf-stage');
    var svg = document.getElementById('shelf-rig');
    var list = document.getElementById('shelf-list');
    if (!host || !stage || !svg || !list) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var mono = 'ui-monospace,Consolas,monospace';

    function el(name, attrs, parent) {
      var e = document.createElementNS(NS, name);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(e);
      return e;
    }

    // Layers in world coordinates: floor and bleachers, beam, robot, lock ring.
    var staticG = el('g', {});
    var beamG = el('g', {});
    var robotG = el('g', {});
    var lockG = el('g', {});
    var farArm = el('g', { opacity: .42 }, robotG), farLeg = el('g', { opacity: .62 }, robotG);
    var legG = el('g', {}, robotG), torsoG = el('g', {}, robotG), armG = el('g', {}, robotG), headG = el('g', {}, robotG);

    // Floor and ticks across the whole corridor.
    el('line', { x1: VIEW_X0, x2: VIEW_X0 + VIEW_W, y1: FLOOR, y2: FLOOR, stroke: 'rgba(190,215,235,.3)' }, staticG);
    for (var x = VIEW_X0 + 20; x < VIEW_X0 + VIEW_W; x += 40) {
      el('line', { x1: x, x2: x - 14, y1: FLOOR, y2: FLOOR + 12, stroke: 'rgba(190,215,235,.08)' }, staticG);
    }

    // Bleachers: a block under each step, drawn far to near so the nearer steps sit in front.
    var order = SLOTS.map(function (s, i) { return i; }).filter(function (i) { return !SLOTS[i].drone; }).sort(function (a, b) { return Math.abs(SLOTS[b].x) - Math.abs(SLOTS[a].x); });
    order.forEach(function (i) {
      var s = SLOTS[i];
      var top = s.y + 31;                                     // the top of the step, under the product's plate
      el('rect', { x: s.x - 34, y: top, width: 68, height: FLOOR - top, fill: '#0f1820', stroke: 'rgba(190,215,235,.28)' }, staticG);
      el('rect', { x: s.x - 34, y: top, width: 68, height: 4, fill: '#1b2935', stroke: 'rgba(190,215,235,.35)' }, staticG);
    });

    // Product slots: a plate, the logo, and a transparent hit area for clicks.
    // Tiny circuits, unique to each step. A seeded generator lays orthogonal and 45-degree traces up the riser from
    // the floor, with pads, vias and small chips. Locking a product draws the traces in and sends pulses up them.
    function rng(seed) {
      return function () {
        seed = seed + 0x6D2B79F5 | 0;
        var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    function buildCircuit(g, i, s) {
      var x0 = s.x - 34, W = 68, yTop = s.y + 31, H = FLOOR - yTop, G = 4;
      var defs = svg.querySelector('defs');
      var cp = el('clipPath', { id: 'ckt-' + i }, defs);
      el('rect', { x: x0, y: yTop, width: W, height: H }, cp);
      var cg = el('g', { class: 'ckt', 'clip-path': 'url(#ckt-' + i + ')' }, g);
      el('rect', { x: x0, y: yTop, width: W, height: H, class: 'pcb' }, cg);

      var rnd = rng(9001 + i * 7919);
      var cols = Math.floor((W - 8) / G) + 1, rows = Math.floor((H - 8) / G) + 1;
      var used = {};
      function free(c, r) { return c >= 0 && c < cols && r >= 0 && r < rows && !used[c + ',' + r]; }
      function at(c, r) { return [x0 + 4 + c * G, FLOOR - 4 - r * G]; }

      var nTr = 3 + Math.floor(rnd() * 3) + Math.floor(H / 80);
      for (var t = 0; t < nTr; t++) {
        var c = 1 + Math.floor(rnd() * (cols - 2)), r = 0;
        if (!free(c, r)) continue;
        used[c + ',' + r] = 1;
        var cells = [[c, r]];
        for (var step = 0; step < 40 && r < rows - 1; step++) {
          var roll = rnd(), nc = c, nr = r;
          if (roll < 0.5) {                                    // run upward
            var n = 1 + Math.floor(rnd() * 4), k = 0;
            while (k < n && free(nc, nr + 1)) { nr++; used[nc + ',' + nr] = 1; k++; }
          } else if (roll < 0.85) {                            // run sideways
            var dirc = rnd() < 0.5 ? -1 : 1, m = 1 + Math.floor(rnd() * 3), kh = 0;
            while (kh < m && free(nc + dirc, nr)) { nc += dirc; used[nc + ',' + nr] = 1; kh++; }
          } else {                                             // 45 degrees up
            var dc = rnd() < 0.5 ? -1 : 1;
            if (free(nc + dc, nr + 1)) { nc += dc; nr++; used[nc + ',' + nr] = 1; }
          }
          if (nc === c && nr === r) continue;
          c = nc; r = nr;
          cells.push([c, r]);
        }
        var P = cells.map(function (q) { return at(q[0], q[1]); });
        var d = 'M' + P.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L');
        el('path', { d: d, pathLength: 100, class: 'base' }, cg);
        el('path', { d: d, pathLength: 100, class: 'live' }, cg);
        el('path', { d: d, pathLength: 100, class: 'pulse', style: 'animation-delay:-' + (rnd() * 1.6).toFixed(2) + 's' }, cg);
        el('circle', { cx: P[0][0], cy: P[0][1], r: 1.6, class: 'dot' }, cg);                 // pad on the floor end
        el('circle', { cx: P[P.length - 1][0], cy: P[P.length - 1][1], r: 2.2, class: 'pad' }, cg); // ring at the top end
        P.forEach(function (q, k) {
          if (k > 0 && k < P.length - 1 && rnd() < 0.3) el('circle', { cx: q[0], cy: q[1], r: 1.1, class: 'pad' }, cg);
        });
      }
      // small chips: a 2 x 2 block of cells with pins either side
      var chips = 1 + Math.floor(H / 70) + (rnd() < 0.5 ? 1 : 0);
      for (var p = 0; p < chips; p++) {
        var pc = 1 + Math.floor(rnd() * (cols - 3)), pr = 1 + Math.floor(rnd() * (rows - 3));
        var block = [[pc, pr], [pc + 1, pr], [pc, pr + 1], [pc + 1, pr + 1]];
        if (!block.every(function (q) { return free(q[0], q[1]); })) continue;
        block.forEach(function (q) { used[q[0] + ',' + q[1]] = 1; });
        var o = at(pc, pr + 1), cx = o[0] - 2, cy = o[1] - 2;
        el('rect', { x: cx, y: cy, width: 8, height: 8, rx: 1, class: 'ic' }, cg);
        for (var pin = 0; pin < 3; pin++) {
          var py = cy + 1.5 + pin * 2.5;
          el('line', { x1: cx - 2, y1: py, x2: cx, y2: py, class: 'pin' }, cg);
          el('line', { x1: cx + 8, y1: py, x2: cx + 10, y2: py, class: 'pin' }, cg);
        }
      }
    }

    // Drone pedestals: a small drone holds a platform with its mini logo, which turns with the logo's own animation.
    var droneG = el('g', {});
    function buildDrone(i, s) {
      var g = el('g', { class: 'slot drone' }, droneG);
      s.g = g;
      g.setAttribute('transform', 'translate(' + s.x + ' ' + s.y + ')');
      el('line', { x1: -22, y1: -30, x2: -40, y2: -52, stroke: 'rgba(143,243,255,0.55)', 'stroke-width': 1.4 }, g);
      el('line', { x1: 22, y1: -30, x2: 40, y2: -52, stroke: 'rgba(143,243,255,0.55)', 'stroke-width': 1.4 }, g);
      el('ellipse', { cx: -40, cy: -54, rx: 15, ry: 3.2, class: 'rotor', fill: 'rgba(143,243,255,0.18)', stroke: '#8ff3ff', 'stroke-width': 0.8 }, g);
      el('ellipse', { cx: 40, cy: -54, rx: 15, ry: 3.2, class: 'rotor', fill: 'rgba(143,243,255,0.18)', stroke: '#8ff3ff', 'stroke-width': 0.8 }, g);
      el('rect', { x: -12, y: -38, width: 24, height: 8, rx: 3, fill: '#0f1820', stroke: 'rgba(190,215,235,0.55)' }, g);
      el('rect', { x: -31, y: -31, width: 62, height: 62, rx: 8, class: 'plate' }, g);
      el('image', { href: PRODUCTS[i].logo, x: -26, y: -26, width: 52, height: 52, preserveAspectRatio: 'xMidYMid meet' }, g);
      var hit = el('rect', { x: -31, y: -31, width: 62, height: 62, fill: 'rgba(0,0,0,0)', class: 'hit drone-hit' }, g);
      hit.addEventListener('click', function () {
        if (suppressClick) return;
        lock(i);
        stage.focus({ preventScroll: true });
      });
      return g;
    }
    var slotEls = SLOTS.map(function (s, i) {
      if (s.drone) return buildDrone(i, s);
      var g = el('g', { class: 'slot' }, staticG);
      buildCircuit(g, i, s);
      el('rect', { x: s.x - 31, y: s.y - 31, width: 62, height: 62, rx: 8, class: 'plate' }, g);
      el('image', { href: PRODUCTS[i].logo, x: s.x - 26, y: s.y - 26, width: 52, height: 52, preserveAspectRatio: 'xMidYMid meet' }, g);
      var hit = el('rect', { x: s.x - 31, y: s.y - 31, width: 62, height: 62, fill: 'rgba(0,0,0,0)', class: 'hit' }, g);
      hit.addEventListener('click', function () {
        if (suppressClick) return;
        lock(i);
        stage.focus({ preventScroll: true });
      });
      return g;
    });

    // Robot parts, drawn in the robot's own frame (the robot group is moved and turned as a whole).
    function limb(g, pts, w) {
      var d = pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ');
      el('polyline', { points: d, fill: 'none', stroke: 'rgba(190,215,235,.5)', 'stroke-width': w + 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      el('polyline', { points: d, fill: 'none', stroke: '#16212b', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    }
    function joint(g, x, y, r) {
      r = r || 4.5;
      el('circle', { cx: x, cy: y, r: r + 2, fill: '#04060a', stroke: '#8ff3ff', 'stroke-width': 1 }, g);
      el('circle', { cx: x, cy: y, r: 1.6, fill: '#8ff3ff' }, g);
    }
    function wheel(g, x, y) {
      el('circle', { cx: x, cy: y, r: R * SC, fill: '#0c141b', stroke: 'rgba(190,215,235,.55)' }, g);
      var rg = el('g', { transform: 'rotate(' + roll + ' ' + x + ' ' + y + ')' }, g);
      el('circle', { cx: x, cy: y, r: R * SC * 0.62, fill: 'none', stroke: 'rgba(143,243,255,.55)', 'stroke-dasharray': '3 4' }, rg);
      for (var a = 0; a < 360; a += 60) {
        el('line', { x1: x, y1: y, x2: x + R * SC * 0.62 * Math.cos(rad(a + 45)), y2: y + R * SC * 0.62 * Math.sin(rad(a + 45)), stroke: 'rgba(143,243,255,.45)' }, rg);
      }
      el('circle', { cx: x, cy: y, r: 2.5, fill: '#8ff3ff' }, g);
    }
    function arm(sh, p) {
      var s = { x: sh.x - 7 * Math.sin(rad(p.q)), y: sh.y + 7 * Math.cos(rad(p.q)) };
      var e = { x: s.x + 17 * SC * Math.sin(rad(p.a1)), y: s.y + 17 * SC * Math.cos(rad(p.a1)) };
      var h = { x: e.x + 15 * SC * Math.sin(rad(p.a2)), y: e.y + 15 * SC * Math.cos(rad(p.a2)) };
      return [s, e, h];
    }

    // State. rx eases toward rGoal (walking), sx eases toward the target's side (turning), cur eases toward goal
    // (the posture), head eases toward its aim, and T is the locked product.
    var index = 0, posture = 'stand';
    var T = SLOTS[0];
    var rx = 0, rGoal = 0, sx = facingOf(T), roll = 0;
    var goal = POSES.stand, cur = Object.assign({}, POSES.stand);
    var head = aimAt(cur, rx, T).abs;
    var raf = 0;
    var press = null, suppressClick = false;

    // Life. jy is the robot's height in the air (world px) and jv its speed. A jump can carry a second impulse
    // (a double hop) or a flip. mode is normal, drunk (the idle wander), fall (folding to the floor) or charging.
    var jy = 0, jv = 0, jumping = false, jumpT0 = 0, impulses = [], flipping = false, flightLen = 1, spinFlip = 0;
    var mode = 'normal', drunkT0 = 0, fallT0 = 0, fallK = 0, wobble = 0, charge = 0, chargeTimer = 0;
    var SPOTS = sleepSpots(), sleepX = SPOTS[0];
    // While wandering, the head and beam look at random products in turn; otherwise they look at the locked one.
    var wanderT = null, wanderNext = 0;
    function aimTarget() { return (mode === 'drunk' && wanderT) ? wanderT : T; }
    var lastActive = performance.now(), clickCount = 0, clickTimer = 0, lastNow = null;

    var readout = document.getElementById('shelf-read');
    var tagEl = stage.querySelector('.stage-tag');
    var status = document.getElementById('shelf-status');
    var nameEl = document.getElementById('shelf-name');
    var catEl = document.getElementById('shelf-cat');
    var blurbEl = document.getElementById('shelf-blurb');
    var buyEl = document.getElementById('shelf-checkout');
    var logoEl = document.getElementById('shelf-logo');
    var chips = [];

    // The pivot: the body's centre while standing or flipping, lifting to the feet as the robot falls. The base
    // rises with a jump, and the spin is the flip plus the drunk wobble.
    function pivot() {
      var cy = BODY_CY + (FLOOR - BODY_CY) * fallK;
      return { cy: cy, base: FLOOR - jy - ROBOT_SCALE * (FLOOR - cy), spin: spinFlip + wobble };
    }
    function rotV(x, y, deg_) {
      var a = rad(deg_), c = Math.cos(a), s = Math.sin(a);
      return { x: x * c - y * s, y: x * s + y * c };
    }
    // A rig point to a world point, with the same transform the robot group uses.
    function toWorld(lx, ly) {
      var pv = pivot();
      var ux = lx * sx * ROBOT_SCALE, uy = (ly - pv.cy) * ROBOT_SCALE;
      var v = rotV(ux, uy, pv.spin);
      return { x: rx + v.x, y: pv.base + v.y };
    }

    function paint() {
      if (running) return;
      // The rig is drawn half size, standing on the floor at rx, turned by sx (the facing), with its jump and spin.
      // Below, T is the target the head is looking at: the locked product, or a wander target.
      var T = aimTarget();
      var pv = pivot();
      robotG.setAttribute('transform', 'translate(' + rx + ' ' + pv.base + ') rotate(' + pv.spin + ') scale(' + (sx * ROBOT_SCALE) + ' ' + ROBOT_SCALE + ') translate(0 ' + (-pv.cy) + ')');
      [beamG, lockG, farArm, farLeg, legG, torsoG, armG, headG].forEach(function (g) { g.replaceChildren(); });

      var f = skeleton(cur, 0), fx = skeleton(cur, 14);
      // In the air the legs split, one wheel forward and one back, knees solved from the hip.
      if (jumping && window.IllyParkour) {
        var open = Math.sin(Math.PI * clamp((performance.now() - jumpT0) / 1000 / (2 * Math.sqrt(2 * GRAV * JUMP_H) / GRAV), 0, 1));
        [[f, 1], [fx, -1]].forEach(function (leg) {
          var k = leg[0], wheelAt = [k.W.x + leg[1] * 52 * open, k.W.y - 16 * open];
          var j = window.IllyParkour.joint2([k.hip.x, k.hip.y], wheelAt, L * SC, L * SC, 1);
          k.knee = { x: j.mid[0], y: j.mid[1] };
          k.W = { x: j.end[0], y: j.end[1] };
        });
      }
      [[farLeg, fx], [legG, f]].forEach(function (pair) {
        var g = pair[0], k = pair[1];
        wheel(g, k.W.x, k.W.y);
        limb(g, [[k.W.x, k.W.y], [k.knee.x, k.knee.y], [k.hip.x, k.hip.y]], 20);
        joint(g, k.knee.x, k.knee.y, 4.5); joint(g, k.hip.x, k.hip.y, 5);
      });

      var tg = el('g', { transform: 'translate(' + f.hip.x + ' ' + f.hip.y + ') rotate(' + cur.q + ')' }, torsoG);
      el('rect', { x: -19, y: -TORSO * SC, width: 38, height: TORSO * SC, rx: 11, fill: '#0f1820', stroke: 'rgba(190,215,235,.55)' }, tg);
      el('rect', { x: -12, y: -TORSO * SC + 18, width: 24, height: 44, rx: 3, fill: 'none', stroke: 'rgba(143,243,255,.45)' }, tg);
      el('text', { x: 0, y: -TORSO * SC + 68, fill: '#8ff3ff', 'font-family': mono, 'font-size': 6.5, 'text-anchor': 'middle', 'letter-spacing': '.1em' }, tg).textContent = 'ESP32';
      el('rect', { x: -12, y: -TORSO * SC + 76, width: 24, height: 38, rx: 3, fill: 'rgba(143,243,255,.06)', stroke: 'rgba(143,243,255,.3)' }, tg);

      [[farArm, 6], [armG, 0]].forEach(function (pair) {
        var g = pair[0];
        var p3 = arm({ x: f.sh.x + pair[1], y: f.sh.y }, cur);
        limb(g, [[p3[0].x, p3[0].y], [p3[1].x, p3[1].y], [p3[2].x, p3[2].y]], 14);
        joint(g, p3[0].x, p3[0].y, 4); joint(g, p3[1].x, p3[1].y, 3.5);
        el('circle', { cx: p3[2].x, cy: p3[2].y, r: 5, fill: '#0f1820', stroke: '#8ff3ff' }, g);
      });

      var neck = f.neck;
      var hg = el('g', { transform: 'translate(' + neck.x + ' ' + neck.y + ') rotate(' + head + ')' }, headG);
      el('rect', { x: -9, y: -6, width: 18, height: 10, rx: 4, fill: '#0f1820', stroke: 'rgba(190,215,235,.55)' }, hg);
      el('rect', { x: -4.5, y: -PHONE * SC, width: 9, height: PHONE * SC, rx: 3.5, fill: '#05080c', stroke: 'rgba(190,215,235,.7)' }, hg);
      el('rect', { x: 2, y: -PHONE * SC + 3, width: 2, height: PHONE * SC - 8, rx: 1, fill: '#8ff3ff', opacity: .9 }, hg);
      el('circle', { cx: 3, cy: -PHONE * SC + 5, r: 1.3, fill: '#fff' }, hg);
      joint(headG, neck.x, neck.y, 3);

      // The beam runs in world coordinates from the phone's camera. A cone onto the product when in reach; a
      // warm dashed line along the head when not.
      var camL = camera(neck, head);
      var cam = toWorld(camL.x, camL.y);
      var here = aimAt(cur, rx, T);
      if (here.reach) {
        var dx = T.x - cam.x, dy = T.y - cam.y, d = Math.max(1, Math.hypot(dx, dy)), nx = -dy / d, ny = dx / d, sp = 14;
        el('polygon', {
          points: cam.x + ',' + cam.y + ' ' + (T.x + nx * sp) + ',' + (T.y + ny * sp) + ' ' + (T.x - nx * sp) + ',' + (T.y - ny * sp),
          fill: 'url(#shelf-sight)', opacity: .22
        }, beamG);
        el('line', { x1: cam.x, y1: cam.y, x2: T.x, y2: T.y, stroke: '#8ff3ff', 'stroke-width': 1, 'stroke-dasharray': '4 5', opacity: .8 }, beamG);
      } else {
        var len = Math.min(Math.hypot(T.x - cam.x, T.y - cam.y), 440);
        var dir = rotV(sx * Math.sin(rad(head)), -Math.cos(rad(head)), pivot().spin);
        el('line', {
          x1: cam.x, y1: cam.y,
          x2: cam.x + dir.x * len, y2: cam.y + dir.y * len,
          stroke: '#ffd9b8', 'stroke-width': 1, 'stroke-dasharray': '2 6', opacity: .85
        }, beamG);
      }

      // The lock ring on the product. Its state shows in the stage tag.
      var col = here.reach ? '#8ff3ff' : '#ffd9b8';
      el('circle', { cx: T.x, cy: T.y, r: 40, fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': here.reach ? '3 5' : '2 4', class: 'lock-ring' }, lockG);
      var tagText = (here.reach ? 'Locked · ' : here.far ? 'Too far · ' : 'Out of reach · ') + PRODUCTS[index].name;
      if (tagEl.textContent !== tagText) tagEl.textContent = tagText;
      tagEl.style.color = here.reach ? '' : '#ffd9b8';

      if (mode === 'charging') {
        readout.textContent = charge >= 100 ? 'Fully charged' : 'Charging ' + Math.round(charge) + '%';
        // a full battery ends the snoring and clears the battery away until the next fall
        if (charge < 100) {
          // a battery above the charging robot: empty and red at first, turning amber then green as it fills
          var bx = rx - 24, by = FLOOR - 74, bw = 48, bh = 16;
          var tint = 'hsl(' + Math.round(Math.max(0, charge - 20) * 1.6) + ',92%,58%)';
          el('rect', { x: bx, y: by, width: bw, height: bh, rx: 4, fill: 'rgba(4,10,16,0.75)', stroke: tint, 'stroke-width': 1.4 }, lockG);
          el('rect', { x: bx + bw, y: by + bh * 0.3, width: 3, height: bh * 0.4, fill: tint }, lockG);
          el('rect', { x: bx + 3, y: by + 3, width: Math.max(3, (bw - 6) * charge / 100), height: bh - 6, rx: 1.5, fill: tint, class: 'lock-ring' }, lockG);
          snore(toWorld(neck.x, neck.y), -sx);
        }
      } else {
        readout.textContent = 'Camera ' + Math.round((FLOOR - camL.y) / SC) + ' cm';
      }
    }

    // The snore: z's set out like a Wi-Fi strength meter, fanning from the head and lighting one arc at a time.
    // away is the side behind the head, so the fan stays clear of the beam.
    function snore(from, away) {
      var lit = Math.floor(performance.now() / 420) % 4;           // 0 is the dot alone, then one, two, three arcs
      var ARCS = [{ r: 23, n: 2, size: 14, hue: 0 }, { r: 43, n: 3, size: 19, hue: 45 }, { r: 66, n: 4, size: 24, hue: 128 }];  // the battery's red, amber, green
      var ox = from.x + away * 9, oy = from.y - 7;
      el('circle', { cx: ox, cy: oy, r: 2, fill: 'hsl(0,92%,58%)' }, lockG);
      ARCS.forEach(function (arc, k) {
        for (var i = 0; i < arc.n; i++) {
          var a = rad(5 + 80 * i / (arc.n - 1));                     // from straight up round toward the floor
          var z = el('text', {
            x: ox + away * arc.r * Math.sin(a), y: oy - arc.r * Math.cos(a), fill: 'hsl(' + arc.hue + ',92%,58%)', opacity: k < lit ? 1 : 0.18,
            'font-family': mono, 'font-size': arc.size, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'middle'
          }, lockG);
          z.textContent = 'z';
        }
      });
    }

    // Reach is judged where the robot is heading (rGoal), in the posture it is in.
    function reachFrom(p) { return aimAt(POSES[p], rGoal, T); }

    function refresh() {
      var P = PRODUCTS[index];
      var here = reachFrom(posture);
      if (!running) status.textContent = P.name + (here.reach ? ': in reach from ' : here.far ? ': too far from ' : ': out of reach from ') + LABEL[posture].toLowerCase() + '.';

      nameEl.textContent = P.name;
      catEl.textContent = P.cat;
      blurbEl.textContent = P.blurb;
      logoEl.src = P.logo;
      logoEl.alt = '';
      buyEl.href = P.href;
      buyEl.setAttribute('aria-label', 'Visit ' + P.name);
      if (/^https?:\/\//.test(P.href)) { buyEl.target = '_blank'; buyEl.rel = 'noopener'; }
      else { buyEl.removeAttribute('target'); buyEl.removeAttribute('rel'); }

      chips.forEach(function (c, i) { c.setAttribute('aria-pressed', String(i === index)); });
      slotEls.forEach(function (g, i) { g.classList.toggle('on', i === index); });
    }

    function tick(now) {
      raf = 0;
      if (running) return;
      var dt = lastNow === null ? 0.016 : Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      var moving = false;
      if (T.drone) moving = true;                              // a locked drone keeps moving, so the head keeps tracking it
      // a jump: impulses (a second one for a double hop), gravity, and a flip that turns once in the air
      if (jumping) {
        var air = (now - jumpT0) / 1000;
        while (impulses.length && air >= impulses[0].t) jv = impulses.shift().v;
        jv -= GRAV * dt;
        jy += jv * dt;
        if (flipping) spinFlip = Math.min(360, 360 * air / flightLen);
        if (jy <= 0 && jv <= 0 && air > 0.05) {
          jy = 0; jv = 0; jumping = false; impulses = [];
          if (flipping) { flipping = false; spinFlip = 0; }
        }
        moving = true;
      }
      // the idle wander: stagger side to side with a wobble, then fold to the floor
      wobble = 0;
      if (mode === 'drunk') {
        var te = (now - drunkT0) / 1000;
        rGoal = clamp(Math.sin(te * Math.PI * 2 / 2.2) * WALL * 0.75 + Math.sin(te * Math.PI * 2 / 0.7) * 8, -WALL, WALL);
        wobble = 7 * Math.sin(te * Math.PI * 2 / 0.9);
        // the head wanders: a random product every 0.7 to 1.4 seconds
        if (!wanderT || now >= wanderNext) {
          wanderT = SLOTS[Math.floor(Math.random() * SLOTS.length)];
          wanderNext = now + 700 + Math.random() * 700;
        }
        if (now - drunkT0 >= DRUNK_MS) {
          mode = 'fall'; fallT0 = now; wanderT = null; posture = 'lay'; goal = POSES.lay;
          index = SLEEP_SLOT; T = SLOTS[index];
          // somewhere new, well away from the last sleeping spot
          var fresh = SPOTS.filter(function (x) { return Math.abs(x - sleepX) >= 30; });
          sleepX = fresh[Math.floor(Math.random() * fresh.length)];
          refresh();
        }
        moving = true;
      }
      if (mode === 'fall') {
        fallK = clamp((now - fallT0) / FALL_MS, 0, 1);
        rGoal = sleepX;
        moving = true;
        if (fallK >= 1) { mode = 'charging'; startCharging(); }
      }
      for (var k in goal) {
        var dv = goal[k] - cur[k];
        if (Math.abs(dv) > 0.05) { cur[k] += dv * (press ? 0.4 : 0.12); moving = true; } else cur[k] = goal[k];
      }
      // walk: ease toward the goal at a capped speed, with the wheels turning
      var dw = rGoal - rx;
      if (Math.abs(dw) > 0.2) {
        var step = press ? dw : clamp(dw * 0.12, -7, 7);      // held: right under the pointer
        rx += step;
        roll += step / (R * SC) * 180 / Math.PI;
        moving = true;
      } else rx = rGoal;
      // turn: ease the facing toward the target's side
      var aimT = aimTarget();
      var fg = facingOf(aimT);
      if (Math.abs(fg - sx) > 0.01) { sx += (fg - sx) * (press ? 0.4 : 0.12); moving = true; } else sx = fg;
      var hd = aimAt(cur, rx, aimT).abs;
      if (Math.abs(hd - head) > 0.05) { head += (hd - head) * (press ? 0.6 : 0.2); moving = true; } else head = hd;
      paint();
      if (moving) raf = requestAnimationFrame(tick); else lastNow = null;
    }

    // Charging: the robot lies on the floor and the battery fills, until activity wakes it.
    function stopCharging() { clearInterval(chargeTimer); chargeTimer = 0; }
    function startCharging() {
      stopCharging();
      charge = 0;                                             // every sleep starts from an empty battery
      chargeTimer = setInterval(function () {
        charge = Math.min(100, charge + 1);
        if (charge >= 100) stopCharging();
        paint();
      }, 400);
      paint();
    }
    // Activity springs the robot up from wherever it is and ends the charging.
    function wake() {
      if (mode === 'normal') return;
      mode = 'normal'; fallK = 0; wobble = 0; wanderT = null;
      stopCharging();
      posture = 'stand'; goal = POSES.stand;
      jy = 0; jv = 0; jumping = true; jumpT0 = performance.now();
      impulses = [{ t: 0, v: Math.sqrt(2 * GRAV * 26) }];
      flipping = false; spinFlip = 0;
      refresh();
      kick();
    }
    // Any mouse movement or tap on the section counts as activity.
    function markActive() {
      lastActive = performance.now();
      if (mode !== 'normal') wake();
    }
    // Five seconds with no activity and the robot starts to wander.
    function checkIdle() {
      if (reduce || mode !== 'normal' || jumping || press || running) return;
      if (performance.now() - lastActive < IDLE_MS) return;
      mode = 'drunk'; drunkT0 = performance.now();
      posture = 'stand'; goal = POSES.stand;
      kick();
    }
    // A click on the robot: one jumps, two hop again from the air, three flip.
    function jump(kind) {
      if (reduce) return;
      var V0 = Math.sqrt(2 * GRAV * JUMP_H);
      jy = 0; jv = 0; jumping = true; jumpT0 = performance.now();
      impulses = [{ t: 0, v: V0 }];
      if (kind === 'double') impulses.push({ t: 0.42, v: V0 * 0.8 });
      flipping = kind === 'flip';
      flightLen = 2 * V0 / GRAV;
      spinFlip = 0;
      kick();
    }
    function robotClick() {
      markActive();
      clickCount++;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(function () {
        var n = clickCount;
        clickCount = 0;
        jump(n >= 3 ? 'flip' : n === 2 ? 'double' : 'single');
      }, CLICK_MS);
    }
    function kick() {
      if (reduce) {
        cur = Object.assign({}, goal);
        rx = rGoal; sx = facingOf(T);
        head = aimAt(cur, rx, T).abs;
        paint();
      } else if (!raf) {
        lastNow = null;
        raf = requestAnimationFrame(tick);
      }
    }

    function walkTo(x) {
      var lim = limitFor(posture);
      rGoal = clamp(x, -lim, lim);
    }
    // Walk to the nearest spot that reaches T from the given posture, unless the robot is already in reach.
    function walkToReach(p) {
      if (aimAt(POSES[p], rGoal, T).reach) return;
      var spot = spotFor(T, p, rGoal);
      if (spot !== null) rGoal = spot;
    }

    function lock(i) {
      stopCourse();
      index = (i + PRODUCTS.length) % PRODUCTS.length;
      T = SLOTS[index];
      walkToReach(posture);
      refresh();
      kick();
    }
    // Posture changes from the pointer do not walk the robot; a posture from the keyboard does.
    function setPosture(p, quiet) {
      if (POSES[p] === undefined || p === posture) return;
      posture = p;
      goal = POSES[p];
      if (p === 'lay') { index = SLEEP_SLOT; T = SLOTS[index]; }   // lying down, he always takes up Platform Manager
      if (!quiet) walkToReach(p);
      walkTo(rGoal);
      refresh();
      kick();
    }
    function walkBy(d) {
      walkTo(rGoal + d);
      refresh();
      kick();
    }

    // Parkour: right-click the robot and the shelf becomes an obstacle course. Desktop web browsers only: not on
    // touch devices, and not inside the installed app.
    var webOnly = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen), (display-mode: window-controls-overlay)').matches &&
      !/^android-app:/.test(document.referrer);
    var course = null, running = false, courseRaf = 0, courseApp = -1, heldIndex = 0;
    // The HUD: the app's name, category and description, floating in the course's open air.
    var hud = document.createElement('div');
    hud.className = 'stage-hud';
    hud.hidden = true;
    hud.setAttribute('aria-hidden', 'true');
    var hudLines = ['hud-name', 'hud-cat', 'hud-text'].map(function (c) {
      var line = document.createElement('p'); line.className = c; hud.appendChild(line); return line;
    });
    stage.appendChild(hud);
    // The finale: the Contact us button, the same destination as the yellow one in the menu.
    var cta = document.createElement('a');
    cta.className = 'stage-contact';
    cta.href = '#contact';
    cta.hidden = true;
    var shield = document.createElement('img');
    shield.src = 'assets/illy-shield-66.webp'; shield.alt = ''; shield.width = 26; shield.height = 26;
    cta.appendChild(shield);
    cta.appendChild(document.createTextNode('Contact us'));
    stage.appendChild(cta);
    cta.addEventListener('click', function () { setTimeout(stopCourse, 0); });
    var tourTip = document.getElementById('tip-tour');
    if (tourTip) tourTip.hidden = !webOnly;
    // Light up the app he is passing: its chip, its card and the HUD.
    function showApp(i) {
      courseApp = index = i;
      var P = PRODUCTS[i];
      refresh();
      hudLines[0].textContent = P.name;
      hudLines[1].textContent = P.cat;
      hudLines[2].textContent = P.blurb;
    }
    // Where the finale button sits, in the stage drawing's own units. Layout offsets, so its pop-in does not matter.
    function perch() {
      cta.hidden = false;
      var box = stage.getBoundingClientRect(), pt = svg.createSVGPoint();
      pt.x = box.left + stage.clientLeft + cta.offsetLeft + cta.offsetWidth / 2;
      pt.y = box.top + stage.clientTop + cta.offsetTop;
      var v = pt.matrixTransform(svg.getScreenCTM().inverse());
      return { x: v.x, top: v.y };
    }
    function courseFrame(now) {
      if (!running) return;
      var at = course.step(now, perch);
      if (readout.textContent !== at.move) readout.textContent = at.move;
      if (at.app !== courseApp) showApp(at.app);
      if (hud.hidden === at.told) hud.hidden = !at.told;
      if (cta.hidden === at.finale) cta.hidden = !at.finale;
      if (at.done) { stopCourse(); return; }
      courseRaf = requestAnimationFrame(courseFrame);
    }
    function shelfVisible(on) {
      [staticG, beamG, robotG, lockG, droneG].forEach(function (g) { g.style.display = on ? '' : 'none'; });
    }
    function startCourse() {
      if (running || !webOnly || !window.IllyParkour) return;
      markActive();
      course = course || window.IllyParkour.create(svg, PRODUCTS);
      running = true;
      heldIndex = index; courseApp = -1;
      hud.hidden = true;
      cta.hidden = true;
      press = null;
      jumping = false; jy = 0; spinFlip = 0; impulses = []; flipping = false;
      cancelAnimationFrame(raf); raf = 0; lastNow = null;
      shelfVisible(false);
      stage.style.cursor = '';
      tagEl.textContent = 'Parkour · right-click or Esc to exit';
      tagEl.style.color = '';
      course.start(performance.now());
      courseRaf = requestAnimationFrame(courseFrame);
    }
    function stopCourse() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(courseRaf);
      course.stop();
      hud.hidden = true;
      cta.hidden = true;
      index = heldIndex;
      shelfVisible(true);
      lastActive = performance.now();
      refresh();
      kick();
    }
    stage.addEventListener('contextmenu', function (e) {
      if (!webOnly) return;
      if (running) { e.preventDefault(); stopCourse(); }
      else if (inBody(worldAt(e))) { e.preventDefault(); startCourse(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') stopCourse(); });

    // Chips: each product with its mini logo.
    PRODUCTS.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'shelf-chip';
      b.setAttribute('aria-pressed', 'false');
      var img = document.createElement('img');
      img.src = p.logo; img.alt = ''; img.width = 22; img.height = 22;
      var n = document.createElement('span'); n.className = 'num'; n.textContent = String(i + 1).padStart(2, '0');
      b.appendChild(n); b.appendChild(img); b.appendChild(document.createTextNode(p.name));
      b.addEventListener('click', function () { lock(i); });
      list.appendChild(b);
      chips.push(b);
    });

    // World x and y for a pointer event.
    function worldAt(e) {
      var r = svg.getBoundingClientRect();
      return { x: VIEW_X0 + (e.clientX - r.left) / r.width * VIEW_W, y: (e.clientY - r.top) / r.height * VIEW_H };
    }
    function inBody(w) { return Math.abs(w.x - rx) <= (posture === 'lay' ? 65 : 45) && w.y >= 150 && w.y <= FLOOR + 12; }

    // Control is press-and-hold on the robot's body (left button or a finger). While held he follows the pointer
    // one to one: sideways walks him, up and down changes his posture. Moving the pointer alone does nothing.
    stage.addEventListener('pointerdown', function (e) {
      if (running || (e.button !== undefined && e.button !== 0)) return;
      var w = worldAt(e);
      var onDrone = !!(e.target && e.target.classList && e.target.classList.contains('drone-hit'));
      if (onDrone || !inBody(w)) return;
      e.preventDefault();                                      // no text selection or native image drag
      stage.focus({ preventScroll: true });
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, grip: rx - w.x, dragging: false, posing: false };
      rGoal = rx;                                              // a walk in progress stops the moment he is grabbed
      if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
      stage.classList.add('walking');
      stage.style.cursor = 'grabbing';
    });
    stage.addEventListener('pointermove', function (e) {
      var w = worldAt(e);
      if (running) return;
      if (!press) {                                            // only the cursor shows that he can be picked up
        stage.style.cursor = inBody(w) ? 'grab' : '';
        return;
      }
      if (press.id !== e.pointerId) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { endPress(e); return; }
      var dxc = e.clientX - press.x, dyc = e.clientY - press.y;
      if (!press.dragging) {
        if (Math.abs(dxc) < 3 && Math.abs(dyc) < 3) return;    // still a click
        press.dragging = true;
      }
      if (!press.posing && Math.abs(dyc) >= 12) press.posing = true;   // a sideways drag keeps his posture
      if (press.posing) setPosture(postureAtY(w.y), true);
      walkTo(w.x + press.grip);
      refresh();
      kick();
    });
    // While a finger holds him, the page stays still so he can be dragged up and down.
    stage.addEventListener('touchmove', function (e) { if (press && e.cancelable) e.preventDefault(); }, { passive: false });
    function endPress(e) {
      if (!press || press.id !== e.pointerId) return;
      var tapped = !press.dragging;
      if (press.dragging) {
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 0);
      }
      press = null;
      stage.classList.remove('walking');
      stage.style.cursor = '';
      if (tapped) robotClick();
    }
    // Release anywhere, not only over the stage, so a press can never stick.
    window.addEventListener('pointerup', endPress);
    window.addEventListener('pointercancel', endPress);

    // Any mouse movement or tap on the section is activity. Left alone for five seconds, the robot wanders off.
    var section = host.closest('section') || host;
    ['pointermove', 'pointerdown', 'touchstart', 'keydown'].forEach(function (t) {
      section.addEventListener(t, markActive, { passive: true });
    });
    setInterval(checkIdle, 250);

    function inRow(t) {
      return SLOTS.map(function (s, i) { return i; }).filter(function (i) { return SLOTS[i].side === t; });
    }
    // Keyboard: Tab cycles products; arrows move between neighbours; Shift+arrows walk; 1 to 4 set the posture.
    stage.addEventListener('keydown', function (e) {
      var k = e.key;
      if (running) return;
      if (k === 'Tab') {
        var next = e.shiftKey ? index - 1 : index + 1;
        if (next >= 0 && next < PRODUCTS.length) { e.preventDefault(); lock(next); }
        return;
      }
      if ((k === 'ArrowLeft' || k === 'ArrowRight') && e.shiftKey) {
        e.preventDefault(); walkBy(k === 'ArrowRight' ? 30 : -30);
        return;
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        // neighbours by distance from the centre line on the same bank
        var same = inRow(T.side).sort(function (a, b) { return Math.abs(SLOTS[a].x) - Math.abs(SLOTS[b].x); });
        var pos = same.indexOf(index), step = k === 'ArrowRight' ? 1 : -1;
        e.preventDefault();
        if (pos + step >= 0 && pos + step < same.length) lock(same[pos + step]);
        return;
      }
      if (k === 'ArrowUp' || k === 'ArrowDown') {
        // the product one step higher or lower, nearest first
        e.preventDefault();
        var up = k === 'ArrowUp';
        var cands = SLOTS.map(function (s, i) { return i; }).filter(function (i) {
          return up ? SLOTS[i].cm > T.cm : SLOTS[i].cm < T.cm;
        });
        if (!cands.length) return;
        var target = cands.reduce(function (a, b) {
          var da = Math.abs(SLOTS[a].cm - T.cm), db = Math.abs(SLOTS[b].cm - T.cm);
          return db < da ? b : a;
        });
        lock(target);
        return;
      }
      if (k >= '1' && k <= '4') { e.preventDefault(); setPosture(ORDER[+k - 1]); return; }
      if (k === 'Enter') { e.preventDefault(); buyEl.click(); }
    });

    // The hangar loop plays behind the shelf; reduced motion holds it still on its poster frame.
    var bg = document.getElementById('shelf-bg');
    if (bg) {
      // Download and play the clip only while it is near the screen.
      var playBg = function () { var pl = bg.play(); if (pl && pl.catch) pl.catch(function () {}); };
      if (reduce) bg.pause();
      else if (!window.IntersectionObserver) playBg();
      else new IntersectionObserver(function (list) { if (list[0].isIntersecting) playBg(); else bg.pause(); }, { rootMargin: '300px' }).observe(bg);
    }
    // The wind: each drone drifts at random with a gentle bob. A locked drone is tracked by the robot's head.
    var droneIdx = [];
    SLOTS.forEach(function (s, i) { if (s.drone) droneIdx.push(i); });
    var windState = droneIdx.map(function (i, k) { return { i: i, ox: 0, oy: 0, tx: 0, ty: 0, next: 0, ph: k * 2.1 }; });
    function windStep(now) {
      windState.forEach(function (w) {
        if (now >= w.next) {
          w.tx = (Math.random() - 0.5) * 36;
          w.ty = (Math.random() - 0.5) * 14;
          w.next = now + 900 + Math.random() * 1400;
        }
        w.ox += (w.tx - w.ox) * 0.02;
        w.oy += (w.ty - w.oy) * 0.02;
        var t = now / 1000;
        var dx = w.ox + 6 * Math.sin(t * 1.1 + w.ph);
        var dy = w.oy + 3 * Math.sin(t * 1.7 + w.ph * 1.3);
        var s = SLOTS[w.i];
        s.x = s.base.x + dx;
        s.y = s.base.y + dy;
        s.g.setAttribute('transform', 'translate(' + s.x.toFixed(2) + ' ' + s.y.toFixed(2) + ') rotate(' + (dx * 0.25).toFixed(2) + ')');
      });
      if (T && T.drone) kick();
      requestAnimationFrame(windStep);
    }
    if (!reduce) requestAnimationFrame(windStep);

    host.hidden = false;
    lock(0);
    paint();
    kick();
  }

  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('shelf-rig')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})();
