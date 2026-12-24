/* Illy Robotic Instruments product shelf.
 *
 * The RAVEN-1 robot is ported from the ScreenBuddy rig (SCREENBUDDY/screen-buddy-starter/web/js/robot.js):
 * the same side-elevation skeleton, the same four postures, and a head that carries the phone's camera.
 * Here the head locks its phone on a product on a multi-tier shelf. Its reach is limited the way a neck dock is:
 * a product is locked only when the head can tilt and pan to it from the current posture.
 *
 * No dependencies. Pure geometry is exported for tests; the DOM is only touched in a browser.
 */
(function () {
  'use strict';

  // ---- Geometry: centimetres, drawn at SC px per cm, floor at FLOOR px ----
  var NS = 'http://www.w3.org/2000/svg';
  var SC = 2.3, FLOOR = 384;
  var R = 8, L = 38, TORSO = 40, NECK = 4, PHONE = 19;     // wheel radius, leg, torso, neck, phone (cm)
  var BX = 200;                                              // the robot's spot on the floor, px
  var DOCK = { back: -60, fwd: 130 };                        // head reach relative to the torso, degrees; + tilts toward the shelf

  // Joint angles per posture. s = shin, t = thigh, q = torso lean, a1/a2 = arm joints.
  var POSES = {
    stand: { s: 0,  t: 0,  q: 0,   a1: 8,  a2: 34 },
    squat: { s: 50, t: 60, q: 28,  a1: 40, a2: 78 },
    sit:   { s: 72, t: 78, q: 2,   a1: 25, a2: 70 },
    lay:   { s: 82, t: 88, q: -88, a1: 92, a2: 92 }
  };
  var ORDER = ['stand', 'squat', 'sit', 'lay'];
  var LABEL = { stand: 'Stand', squat: 'Squat', sit: 'Sit', lay: 'Lay down' };

  // Shelf: four tiers, top to bottom. TIER_CM is the height of each product's centre; TIER_X lists its columns.
  var TIER_CM = [118, 86, 54, 22];
  var TIER_X = [[350, 430, 510, 590], [380, 486, 592], [380, 486, 592], [380, 486, 592]];
  var SHELF = { x0: 314, x1: 630, top: 72 };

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

  // Product i sits in SLOTS[i]: top tier first, left to right.
  var SLOTS = [];
  TIER_CM.forEach(function (cm, t) {
    TIER_X[t].forEach(function (x) { SLOTS.push({ x: x, y: FLOOR - cm * SC, tier: t }); });
  });

  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function wrap(d) { return ((d + 180) % 360 + 360) % 360 - 180; }

  // Joint positions for a posture. dx shifts the whole figure (used for the far leg).
  function skeleton(p, dx) {
    var W = { x: BX + (dx || 0), y: FLOOR - R * SC };
    var knee = { x: W.x + L * SC * Math.sin(rad(p.s)), y: W.y - L * SC * Math.cos(rad(p.s)) };
    var hip = { x: knee.x - L * SC * Math.sin(rad(p.t)), y: knee.y - L * SC * Math.cos(rad(p.t)) };
    var sh = { x: hip.x + TORSO * SC * Math.sin(rad(p.q)), y: hip.y - TORSO * SC * Math.cos(rad(p.q)) };
    var neck = { x: sh.x + NECK * SC * Math.sin(rad(p.q)), y: sh.y - NECK * SC * Math.cos(rad(p.q)) };
    return { W: W, knee: knee, hip: hip, sh: sh, neck: neck };
  }

  // The head angle (from vertical, + toward the shelf) that points the phone at T, held inside the dock's range.
  // abs is the angle to draw; reach says whether the phone actually lands on T.
  function aim(p, T) {
    var n = skeleton(p, 0).neck;
    var want = deg(Math.atan2(T.x - n.x, -(T.y - n.y)));
    var rel = wrap(want - p.q);
    var held = Math.max(DOCK.back, Math.min(DOCK.fwd, rel));
    return { abs: p.q + held, reach: Math.abs(rel - held) < 1 };
  }

  // Where the phone's camera sits for a neck point and a head angle.
  function camera(neck, head) {
    return { x: neck.x + PHONE * SC * 0.9 * Math.sin(rad(head)), y: neck.y - PHONE * SC * 0.9 * Math.cos(rad(head)) };
  }

  var lib = {
    POSES: POSES, ORDER: ORDER, LABEL: LABEL, DOCK: DOCK, PRODUCTS: PRODUCTS, SLOTS: SLOTS, SHELF: SHELF,
    skeleton: skeleton, aim: aim, camera: camera, FLOOR: FLOOR, SC: SC
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;

  // ---- Browser: draw the shelf and the robot, and handle the controls ----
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

    // Static scene: floor, shelf, products.
    var stat = el('g', {});
    el('line', { x1: 40, x2: 620, y1: FLOOR, y2: FLOOR, stroke: 'rgba(190,215,235,.3)' }, stat);
    for (var x = 60; x < 620; x += 40) el('line', { x1: x, x2: x - 14, y1: FLOOR, y2: FLOOR + 12, stroke: 'rgba(190,215,235,.08)' }, stat);

    var frameBottom = FLOOR - TIER_CM[TIER_CM.length - 1] * SC + 36;
    el('rect', { x: SHELF.x0, y: SHELF.top, width: SHELF.x1 - SHELF.x0, height: 6, fill: '#16212b', stroke: 'rgba(190,215,235,.35)' }, stat);
    el('rect', { x: SHELF.x0, y: SHELF.top, width: 6, height: frameBottom - SHELF.top, fill: '#0f1820', stroke: 'rgba(190,215,235,.25)' }, stat);
    el('rect', { x: SHELF.x1 - 6, y: SHELF.top, width: 6, height: frameBottom - SHELF.top, fill: '#0f1820', stroke: 'rgba(190,215,235,.25)' }, stat);
    TIER_CM.forEach(function (cm) {
      el('rect', { x: SHELF.x0, y: FLOOR - cm * SC + 31, width: SHELF.x1 - SHELF.x0, height: 5, fill: '#16212b', stroke: 'rgba(190,215,235,.3)' }, stat);
    });

    // Beam and robot layers, drawn over the shelf.
    var beamG = el('g', {}), farArm = el('g', { opacity: .38 }), farLeg = el('g', { opacity: .38 });
    var legG = el('g', {}), torsoG = el('g', {}), armG = el('g', {}), headG = el('g', {}), lockG = el('g', {});

    var slotEls = SLOTS.map(function (s, i) {
      var g = el('g', { class: 'slot' }, stat);
      el('rect', { x: s.x - 31, y: s.y - 31, width: 62, height: 62, rx: 8, class: 'plate' }, g);
      el('image', { href: PRODUCTS[i].logo, x: s.x - 26, y: s.y - 26, width: 52, height: 52, preserveAspectRatio: 'xMidYMid meet' }, g);
      var hit = el('rect', { x: s.x - 31, y: s.y - 31, width: 62, height: 62, fill: 'rgba(0,0,0,0)', class: 'hit' }, g);
      hit.addEventListener('click', function () { lock(i); stage.focus({ preventScroll: true }); });
      return g;
    });

    // Robot parts (the same drawing as the ScreenBuddy rig).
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
      el('circle', { cx: x, cy: y, r: R * SC * 0.62, fill: 'none', stroke: 'rgba(143,243,255,.55)', 'stroke-dasharray': '3 4' }, g);
      el('circle', { cx: x, cy: y, r: 2.5, fill: '#8ff3ff' }, g);
    }
    function arm(sh, p) {
      var s = { x: sh.x - 7 * Math.sin(rad(p.q)), y: sh.y + 7 * Math.cos(rad(p.q)) };
      var e = { x: s.x + 17 * SC * Math.sin(rad(p.a1)), y: s.y + 17 * SC * Math.cos(rad(p.a1)) };
      var h = { x: e.x + 15 * SC * Math.sin(rad(p.a2)), y: e.y + 15 * SC * Math.cos(rad(p.a2)) };
      return [s, e, h];
    }

    // State: the posture being shown (cur, eased toward goal), the head angle (eased), and the locked product.
    var index = 0, posture = 'stand';
    var T = SLOTS[0];
    var goal = POSES.stand, cur = Object.assign({}, POSES.stand);
    var head = aim(cur, T).abs;
    var raf = 0;

    function paint() {
      [beamG, farArm, farLeg, legG, torsoG, armG, headG, lockG].forEach(function (g) { g.replaceChildren(); });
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

      // The beam: a cone onto the product when in reach, a warm dashed line along the head when not.
      var cam = camera(neck, head);
      var here = aim(cur, T);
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
          x2: cam.x + Math.sin(rad(head)) * len, y2: cam.y - Math.cos(rad(head)) * len,
          stroke: '#ffd9b8', 'stroke-width': 1, 'stroke-dasharray': '2 6', opacity: .85
        }, beamG);
      }

      // The lock ring on the product. Its state also goes in the stage tag, clear of the shelf.
      var col = here.reach ? '#8ff3ff' : '#ffd9b8';
      el('circle', { cx: T.x, cy: T.y, r: 40, fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': here.reach ? '3 5' : '2 4', class: 'lock-ring' }, lockG);
      var tagText = (here.reach ? 'Locked · ' : 'Out of reach · ') + PRODUCTS[index].name;
      if (tagEl.textContent !== tagText) tagEl.textContent = tagText;
      tagEl.style.color = here.reach ? '' : '#ffd9b8';

      readout.textContent = 'Camera ' + Math.round((FLOOR - cam.y) / SC) + ' cm';
    }

    // Controls and text.
    var readout = document.getElementById('shelf-read');
    var tagEl = stage.querySelector('.stage-tag');
    var status = document.getElementById('shelf-status');
    var nameEl = document.getElementById('shelf-name');
    var catEl = document.getElementById('shelf-cat');
    var blurbEl = document.getElementById('shelf-blurb');
    var buyEl = document.getElementById('shelf-checkout');
    var poseBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pose]'));
    var chips = [];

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

    function joinOr(items) {
      if (items.length < 2) return items.join('');
      return items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1];
    }

    function refresh() {
      var P = PRODUCTS[index];
      var here = aim(POSES[posture], T);
      var reachable = ORDER.filter(function (p) { return aim(POSES[p], T).reach; });
      var msg;
      if (here.reach) msg = 'Locked on ' + P.name + ' from ' + LABEL[posture].toLowerCase() + '.';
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
        b.classList.toggle('reach', aim(POSES[p], T).reach);
      });
    }

    function tick() {
      var moving = false;
      for (var k in goal) {
        var dv = goal[k] - cur[k];
        if (Math.abs(dv) > 0.05) { cur[k] += dv * 0.12; moving = true; } else cur[k] = goal[k];
      }
      var hd = aim(cur, T).abs;
      if (Math.abs(hd - head) > 0.05) { head += (hd - head) * 0.2; moving = true; } else head = hd;
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
    }
    function kick() {
      if (reduce) {
        cur = Object.assign({}, goal);
        head = aim(cur, T).abs;
        paint();
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    }

    function lock(i) {
      index = (i + PRODUCTS.length) % PRODUCTS.length;
      T = SLOTS[index];
      refresh();
      kick();
    }
    function setPosture(p) {
      if (POSES[p] === undefined) return;
      posture = p;
      goal = POSES[p];
      refresh();
      kick();
    }

    function inTier(t) {
      return SLOTS.map(function (s, i) { return i; }).filter(function (i) { return SLOTS[i].tier === t; });
    }

    stage.addEventListener('keydown', function (e) {
      var k = e.key;
      var tier = SLOTS[index].tier;
      if (k === 'Tab') {
        var next = e.shiftKey ? index - 1 : index + 1;
        if (next >= 0 && next < PRODUCTS.length) { e.preventDefault(); lock(next); }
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
      if (k === 'Enter') {
        e.preventDefault();
        buyEl.click();
      }
    });

    host.hidden = false;
    refresh();
    paint();
  }

  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('shelf-rig')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})();
