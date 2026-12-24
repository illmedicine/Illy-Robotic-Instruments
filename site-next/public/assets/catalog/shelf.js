/* Illy Robotic Instruments product shelf.
 *
 * The RAVEN-1 robot is ported from the ScreenBuddy rig (SCREENBUDDY/screen-buddy-starter/web/js/robot.js):
 * the same side-elevation skeleton and four postures. Here the robot walks a corridor between two shelf banks,
 * one on each side, and its head locks the phone on a product. The head only reaches what its neck can tilt to
 * from where the robot stands and in its current posture, so the robot walks to a spot it can reach.
 * Mouse or touch drag walks it manually; choosing a product walks it to that product.
 *
 * No dependencies. Pure geometry is exported for tests; the DOM is only touched in a browser.
 */
(function () {
  'use strict';

  // ---- Geometry: centimetres, drawn at SC px per cm; the floor is at FLOOR px ----
  var NS = 'http://www.w3.org/2000/svg';
  var SC = 2.3, FLOOR = 384;
  var R = 8, L = 38, TORSO = 40, NECK = 4, PHONE = 19;     // wheel radius, leg, torso, neck, phone (cm)
  var VIEW_W = 640, CENTER = 320;                            // the stage is 640 wide; the robot stays at its centre
  var ZOOM = 0.72;                                           // shows both banks at once
  var DOCK = { back: -60, fwd: 130 };                        // head reach relative to the torso, degrees; + tilts toward the shelf
  var RANGE = 420;                                           // the camera sees about 183 cm (420 px) across the corridor

  // Joint angles per posture. s = shin, t = thigh, q = torso lean, a1/a2 = arm joints.
  var POSES = {
    stand: { s: 0,  t: 0,  q: 0,   a1: 8,  a2: 34 },
    squat: { s: 50, t: 60, q: 28,  a1: 40, a2: 78 },
    sit:   { s: 72, t: 78, q: 2,   a1: 25, a2: 70 },
    lay:   { s: 82, t: 88, q: -88, a1: 92, a2: 92 }
  };
  var ORDER = ['stand', 'squat', 'sit', 'lay'];
  var LABEL = { stand: 'Stand', squat: 'Squat', sit: 'Sit', lay: 'Lay down' };

  // Two shelf banks face each other across the corridor. Each bank has four tiers, top to bottom.
  // A tier holds two products (near and far column) or one (near column).
  var TIER_CM = [118, 86, 54, 22];
  var UNIT_FRONT = 300, UNIT_DEPTH = 150, NEAR = 40, FAR = 120;   // px from the centre line
  var WALL = UNIT_FRONT - 60;                                     // the robot stays at least 60 px from either bank
  var LEFT_COUNTS = [2, 2, 2, 1], RIGHT_COUNTS = [2, 2, 1, 1];    // 7 products on the left, 6 on the right
  var SHELF_TOP = 72, FRAME_BOTTOM = FLOOR - TIER_CM[3] * SC + 36;

  var PRODUCTS = [
    { name: 'Matte Hertz', cat: 'Numbered-run gear and wearables', href: '/matte-hertz/', logo: 'assets/products/matte-hertz.png',
      blurb: 'Fitted gear and IoT wearables built on ESP32, LoRa, Bluetooth and NFC, including AR glasses, a beacon, a ring and the Fidget Ray.' },
    { name: 'IllySocial', cat: 'Creator ecosystem hub', href: '/isocial/', logo: 'assets/products/illysocial.png',
      blurb: 'A creator ecosystem hub that brings creators and their audiences together.' },
    { name: 'DisCryptoBank', cat: 'Payroll', href: 'https://dcb-gm.com/', logo: 'assets/products/discryptobank.png',
      blurb: 'An autonomous crypto payroll engine.' },
    { name: 'Coindrop', cat: 'Earn', href: 'https://coindrop.in/', logo: 'assets/products/coindrop.png',
      blurb: 'Earn rewards with Coindrop.' },
    { name: 'SocialPlug', cat: 'Distribution', href: '/socialplug/', logo: 'assets/products/socialplug.png',
      blurb: 'Distribution for social content.' },
    { name: 'LivePay', cat: 'Payments', href: 'https://www.livepay.io/', logo: 'assets/products/livepay.png',
      blurb: 'Payments from LivePay.' },
    { name: 'ResiGrid', cat: 'PropTech · fair data', href: 'https://resigrid.co/', logo: 'assets/products/resigrid.png',
      blurb: 'Property technology built on fair data.' },
    { name: 'Buffalo Eats', cat: 'Ghost kitchen · POS', href: 'https://buffaloeats.food', logo: 'assets/products/buffaloeats.png',
      blurb: 'Ghost kitchen point of sale for ordering from local chefs.' },
    { name: 'SquadREN', cat: 'Transit · mobility', href: 'https://www.squad-ren.com/', logo: 'assets/products/squad-ren.png',
      blurb: 'Secured boarding and community transit.' },
    { name: 'IRAI Academy', cat: 'EdTech · AI training', href: 'https://www.illyrobotic-ai.com/IR-AIcademy/', logo: 'assets/products/irai-academy.png',
      blurb: 'AI training and education from IRAI Academy.' },
    { name: 'I-RIS', cat: 'Creative studio', href: 'https://illy-ris.com', logo: 'assets/products/i-ris.png',
      blurb: 'Creative studio work from I-RIS.' },
    { name: 'WorldSAR', cat: 'Emergency tech · open data', href: 'https://illmedicine.github.io/IR-SAR-VUE/', logo: 'assets/products/worldsar.png',
      blurb: 'Emergency technology built on open data.' },
    { name: 'Web Designs', cat: 'Studio service', href: '/web-designs/', logo: 'assets/products/webdesigns.png',
      blurb: 'Web design and marketing services.' }
  ];

  // Product i sits in SLOTS[i]. Left bank first, then right; each bank top to bottom, near column then far.
  var SLOTS = [];
  function bank(side, counts) {
    counts.forEach(function (n, t) {
      (n === 2 ? [NEAR, FAR] : [NEAR]).forEach(function (off) {
        SLOTS.push({ x: side * (UNIT_FRONT + off), y: FLOOR - TIER_CM[t] * SC, tier: t, side: side });
      });
    });
  }
  bank(-1, LEFT_COUNTS);
  bank(1, RIGHT_COUNTS);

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

  // The robot faces the side its target is on. For a robot at world x rx, this solves the head angle that
  // points the phone at T, held inside the dock's range. abs is the angle to draw; reach says it lands on T.
  function facingOf(T) { return T.x < 0 ? -1 : 1; }
  // A product is in reach when the head can point at it and it is within the camera's range.
  function aimAt(p, rx, T) {
    var lx = (T.x - rx) * facingOf(T);
    var n = skeleton(p, 0).neck;
    var want = deg(Math.atan2(lx - n.x, -(T.y - n.y)));
    var rel = wrap(want - p.q);
    var held = Math.max(DOCK.back, Math.min(DOCK.fwd, rel));
    var tooFar = lx > RANGE;
    return { abs: p.q + held, reach: Math.abs(rel - held) < 1 && !tooFar, far: tooFar, dev: Math.abs(rel - held) };
  }

  // The nearest spot along the corridor where the phone can reach T from posture p. null if there is none.
  function spotFor(T, p, from) {
    var best = null, f = facingOf(T);
    for (var x = -WALL; x <= WALL; x += 2) {
      var lx = (T.x - x) * f;
      if (lx < 70 || lx > 420) continue;
      if (!aimAt(p, x, T).reach) continue;
      if (best === null || Math.abs(x - from) < Math.abs(best - from)) best = x;
    }
    return best;
  }

  // Where the phone's camera sits for a neck point and a head angle (in the robot's frame).
  function camera(neck, head) {
    return { x: neck.x + PHONE * SC * 0.9 * Math.sin(rad(head)), y: neck.y - PHONE * SC * 0.9 * Math.cos(rad(head)) };
  }

  var lib = {
    POSES: POSES, ORDER: ORDER, LABEL: LABEL, DOCK: DOCK, PRODUCTS: PRODUCTS, SLOTS: SLOTS, WALL: WALL,
    skeleton: skeleton, aimAt: aimAt, spotFor: spotFor, camera: camera, FLOOR: FLOOR, SC: SC
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;

  // ---- Browser: draw the corridor, the shelves and the robot; handle mouse, touch and keyboard ----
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

    // World layer: everything here moves with the camera, which keeps the robot at the centre.
    var worldG = el('g', {});
    var staticG = el('g', {}, worldG);
    var beamG = el('g', {}, worldG);
    var robotG = el('g', {}, worldG);
    var lockG = el('g', {}, worldG);
    var farArm = el('g', { opacity: .38 }, robotG), farLeg = el('g', { opacity: .38 }, robotG);
    var legG = el('g', {}, robotG), torsoG = el('g', {}, robotG), armG = el('g', {}, robotG), headG = el('g', {}, robotG);

    // Floor and ticks: long enough to walk the whole corridor and past both banks.
    el('line', { x1: -900, x2: 900, y1: FLOOR, y2: FLOOR, stroke: 'rgba(190,215,235,.3)' }, staticG);
    for (var x = -880; x < 900; x += 40) el('line', { x1: x, x2: x - 14, y1: FLOOR, y2: FLOOR + 12, stroke: 'rgba(190,215,235,.08)' }, staticG);

    // Shelf banks: a frame, boards under each tier.
    [-1, 1].forEach(function (side) {
      var a = side * UNIT_FRONT, b = side * (UNIT_FRONT + UNIT_DEPTH);
      var x0 = Math.min(a, b), w = Math.abs(b - a);
      el('rect', { x: x0, y: SHELF_TOP, width: w, height: 6, fill: '#16212b', stroke: 'rgba(190,215,235,.35)' }, staticG);
      el('rect', { x: side < 0 ? x0 : x0 + w - 6, y: SHELF_TOP, width: 6, height: FRAME_BOTTOM - SHELF_TOP, fill: '#0f1820', stroke: 'rgba(190,215,235,.25)' }, staticG);
      el('rect', { x: side < 0 ? x0 + w - 6 : x0, y: SHELF_TOP, width: 6, height: FRAME_BOTTOM - SHELF_TOP, fill: '#0f1820', stroke: 'rgba(190,215,235,.25)' }, staticG);
      TIER_CM.forEach(function (cm) {
        el('rect', { x: x0, y: FLOOR - cm * SC + 31, width: w, height: 5, fill: '#16212b', stroke: 'rgba(190,215,235,.3)' }, staticG);
      });
    });

    // Product slots: a plate, the logo, and a transparent hit area for clicks.
    var slotEls = SLOTS.map(function (s, i) {
      var g = el('g', { class: 'slot' }, staticG);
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

    // Robot parts, drawn in the robot's own frame (the robot group is moved and flipped as a whole).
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

    // State: the robot's position rx (eased toward rGoal), its facing sx (eased toward the target's side),
    // the posture being shown (cur, eased toward goal), the head angle (eased), and the locked product.
    var index = 0, posture = 'stand';
    var T = SLOTS[0];
    var rx = 0, rGoal = 0, sx = facingOf(T), roll = 0;
    var goal = POSES.stand, cur = Object.assign({}, POSES.stand);
    var head = aimAt(cur, rx, T).abs;
    var raf = 0;
    var press = null, suppressClick = false;

    var readout = document.getElementById('shelf-read');
    var tagEl = stage.querySelector('.stage-tag');
    var status = document.getElementById('shelf-status');
    var nameEl = document.getElementById('shelf-name');
    var catEl = document.getElementById('shelf-cat');
    var blurbEl = document.getElementById('shelf-blurb');
    var buyEl = document.getElementById('shelf-checkout');
    var poseBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pose]'));
    var chips = [];

    function paint() {
      worldG.setAttribute('transform', 'translate(' + (CENTER - ZOOM * rx) + ' 0) scale(' + ZOOM + ')');
      robotG.setAttribute('transform', 'translate(' + rx + ' 0) scale(' + sx + ' 1)');
      [beamG, lockG, farArm, farLeg, legG, torsoG, armG, headG].forEach(function (g) { g.replaceChildren(); });

      var f = skeleton(cur, 0), fx = skeleton(cur, 9);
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

      // The beam runs in world coordinates from the phone's camera. Cone onto the product when in reach;
      // a warm dashed line along the head when not.
      var camL = camera(neck, head);
      var cam = { x: rx + sx * camL.x, y: camL.y };
      var here = aimAt(cur, rx, T);
      if (here.reach) {
        var dx = T.x - cam.x, dy = T.y - cam.y, d = Math.max(1, Math.hypot(dx, dy)), nx = -dy / d, ny = dx / d, sp = 14;
        el('polygon', {
          points: cam.x + ',' + cam.y + ' ' + (T.x + nx * sp) + ',' + (T.y + ny * sp) + ' ' + (T.x - nx * sp) + ',' + (T.y - ny * sp),
          fill: 'url(#shelf-sight)', opacity: .22
        }, beamG);
        el('line', { x1: cam.x, y1: cam.y, x2: T.x, y2: T.y, stroke: '#8ff3ff', 'stroke-width': 1, 'stroke-dasharray': '4 5', opacity: .8 }, beamG);
      } else {
        var len = Math.min(Math.hypot(T.x - cam.x, T.y - cam.y), 260);
        el('line', {
          x1: cam.x, y1: cam.y,
          x2: cam.x + sx * Math.sin(rad(head)) * len, y2: cam.y - Math.cos(rad(head)) * len,
          stroke: '#ffd9b8', 'stroke-width': 1, 'stroke-dasharray': '2 6', opacity: .85
        }, beamG);
      }

      // The lock ring on the product. Its state also goes in the stage tag.
      var col = here.reach ? '#8ff3ff' : '#ffd9b8';
      el('circle', { cx: T.x, cy: T.y, r: 40, fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': here.reach ? '3 5' : '2 4', class: 'lock-ring' }, lockG);
      var tagText = (here.reach ? 'Locked · ' : 'Out of reach · ') + PRODUCTS[index].name;
      if (tagEl.textContent !== tagText) tagEl.textContent = tagText;
      tagEl.style.color = here.reach ? '' : '#ffd9b8';

      readout.textContent = 'Camera ' + Math.round((FLOOR - camL.y) / SC) + ' cm';
    }

    // The stage's posture and target text. Reach is judged where the robot is heading (rGoal).
    function reachableFrom(p) { return aimAt(POSES[p], rGoal, T).reach; }

    function joinOr(items) {
      if (items.length < 2) return items.join('');
      return items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1];
    }

    function refresh() {
      var P = PRODUCTS[index];
      var reachable = ORDER.filter(reachableFrom);
      var msg;
      if (reachableFrom(posture)) msg = 'Locked on ' + P.name + ' from ' + LABEL[posture].toLowerCase() + '.';
      else if (aimAt(POSES[posture], rGoal, T).far) msg = P.name + ' is too far away. Drag or use Shift and the arrow keys to walk closer.';
      else if (reachable.length) msg = P.name + ' is out of reach from ' + LABEL[posture].toLowerCase() + '. Try ' + joinOr(reachable.map(function (p) { return LABEL[p].toLowerCase(); })) + '.';
      else msg = P.name + ' is out of reach from every posture.';
      status.textContent = msg;

      nameEl.textContent = P.name;
      catEl.textContent = P.cat;
      blurbEl.textContent = P.blurb;
      buyEl.href = P.href;
      buyEl.setAttribute('aria-label', 'Checkout ' + P.name);
      if (/^https?:\/\//.test(P.href)) { buyEl.target = '_blank'; buyEl.rel = 'noopener'; }
      else { buyEl.removeAttribute('target'); buyEl.removeAttribute('rel'); }

      chips.forEach(function (c, i) { c.setAttribute('aria-pressed', String(i === index)); });
      slotEls.forEach(function (g, i) { g.classList.toggle('on', i === index); });
      poseBtns.forEach(function (b) {
        var p = b.getAttribute('data-pose');
        b.setAttribute('aria-pressed', String(p === posture));
        b.classList.toggle('reach', reachableFrom(p));
      });
    }

    function tick() {
      var moving = false;
      for (var k in goal) {
        var dv = goal[k] - cur[k];
        if (Math.abs(dv) > 0.05) { cur[k] += dv * 0.12; moving = true; } else cur[k] = goal[k];
      }
      // walk: ease toward the goal at a capped speed, with the wheels turning
      var dw = rGoal - rx;
      if (Math.abs(dw) > 0.2) {
        var step = clamp(dw * 0.12, -7, 7);
        rx += step;
        roll += step / (R * SC) * 180 / Math.PI;
        moving = true;
      } else rx = rGoal;
      // turn: ease the facing toward the target's side
      var fg = facingOf(T);
      if (Math.abs(fg - sx) > 0.01) { sx += (fg - sx) * 0.12; moving = true; } else sx = fg;
      var hd = aimAt(cur, rx, T).abs;
      if (Math.abs(hd - head) > 0.05) { head += (hd - head) * 0.2; moving = true; } else head = hd;
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
    }
    function kick() {
      if (reduce) {
        cur = Object.assign({}, goal);
        rx = rGoal; sx = facingOf(T);
        head = aimAt(cur, rx, T).abs;
        paint();
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    }

    // Walk to the nearest spot that reaches T from the given posture, unless the robot is already in reach.
    function walkToReach(p) {
      if (aimAt(POSES[p], rGoal, T).reach) return;
      var spot = spotFor(T, POSES[p], rGoal);
      if (spot !== null) rGoal = spot;
    }

    function lock(i) {
      index = (i + PRODUCTS.length) % PRODUCTS.length;
      T = SLOTS[index];
      walkToReach(posture);
      refresh();
      kick();
    }
    function setPosture(p) {
      if (POSES[p] === undefined) return;
      posture = p;
      goal = POSES[p];
      walkToReach(p);
      refresh();
      kick();
    }
    function walkBy(d) {
      rGoal = clamp(rGoal + d, -WALL, WALL);
      refresh();
      kick();
    }

    // Chips, posture buttons.
    PRODUCTS.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'shelf-chip';
      b.setAttribute('aria-pressed', 'false');
      var n = document.createElement('span'); n.className = 'num'; n.textContent = String(i + 1).padStart(2, '0');
      b.appendChild(n); b.appendChild(document.createTextNode(p.name));
      b.addEventListener('click', function () { lock(i); });
      list.appendChild(b);
      chips.push(b);
    });
    poseBtns.forEach(function (b) {
      b.addEventListener('click', function () { setPosture(b.getAttribute('data-pose')); });
    });

    // Drag to walk, with a mouse or a finger. A small move still counts as a click on a product.
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      press = { id: e.pointerId, x: e.clientX, dragging: false };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!press || press.id !== e.pointerId) return;
      var dxc = e.clientX - press.x;
      if (!press.dragging) {
        if (Math.abs(dxc) < 6) return;
        press.dragging = true;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('walking');
      }
      var vb = dxc * VIEW_W / svg.getBoundingClientRect().width / ZOOM;   // screen px to world units
      press.x = e.clientX;
      rGoal = clamp(rGoal + vb, -WALL, WALL);
      refresh();
      kick();
    });
    function endPress(e) {
      if (!press || press.id !== e.pointerId) return;
      if (press.dragging) {
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 0);
      }
      press = null;
      stage.classList.remove('walking');
    }
    stage.addEventListener('pointerup', endPress);
    stage.addEventListener('pointercancel', endPress);

    function inTier(t) {
      return SLOTS.map(function (s, i) { return i; }).filter(function (i) { return SLOTS[i].tier === t; })
        .sort(function (a, b) { return SLOTS[a].x - SLOTS[b].x; });
    }

    // Keyboard: Tab cycles products; arrows pick neighbours; Shift+arrows walk; 1 to 4 set the posture.
    stage.addEventListener('keydown', function (e) {
      var k = e.key;
      var tier = SLOTS[index].tier;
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
        var row = inTier(tier), pos = row.indexOf(index), step = k === 'ArrowRight' ? 1 : -1;
        e.preventDefault();
        if (pos + step >= 0 && pos + step < row.length) lock(row[pos + step]);
        return;
      }
      if (k === 'ArrowUp' || k === 'ArrowDown') {
        var t2 = tier + (k === 'ArrowUp' ? -1 : 1);
        e.preventDefault();
        if (t2 < 0 || t2 >= TIER_CM.length) return;
        var best = inTier(t2).reduce(function (a, b) {
          return Math.abs(SLOTS[b].x - T.x) < Math.abs(SLOTS[a].x - T.x) ? b : a;
        });
        lock(best);
        return;
      }
      if (k >= '1' && k <= '4') { e.preventDefault(); setPosture(ORDER[+k - 1]); return; }
      if (k === 'Enter') { e.preventDefault(); buyEl.click(); }
    });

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
