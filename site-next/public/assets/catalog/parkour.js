/* RAVEN-1 parkour: the product shelf turns into an obstacle course and the robot runs it.
 *
 * The robot here has two legs, each on a wheel, and two arms. It rolls instead of stepping, splits its legs to
 * jump and to climb stairs, and uses its hands to hang, pull up and swing. Every move is a list of keyframes in
 * world coordinates (the same 1200 x 420 view as the shelf); limbs are solved from the hip and shoulder.
 *
 * shelf.js decides when it runs (right-click on the robot, web browsers only).
 */
(function (root) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var FLOOR = 384, WHEEL = 7;
  var THIGH = 34, SHIN = 34, TORSO = 36, UPPER = 18, FORE = 17;

  function rad(d) { return d * Math.PI / 180; }

  // Two-bone solve: the middle joint between a and target b. side picks which way it bends.
  function joint2(a, b, l1, l2, side) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var d = Math.max(0.001, Math.hypot(dx, dy)), ux = dx / d, uy = dy / d;
    var reach = Math.min(d, l1 + l2 - 0.01);
    reach = Math.max(reach, Math.abs(l1 - l2) + 0.01);
    var along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    var off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    return {
      mid: [a[0] + ux * along + uy * off * side, a[1] + uy * along - ux * off * side],
      end: [a[0] + ux * reach, a[1] + uy * reach]
    };
  }

  // ---- Keyframes. h hip, q torso lean (degrees, + forward), f1/f2 wheels, a1/a2 hands. ----
  function K(t, move, h, q, f1, f2, a1, a2, extra) {
    var k = { t: t, move: move, h: h, q: q, f1: f1, f2: f2, a1: a1, a2: a2, spin: 0, arc: 0 };
    for (var n in extra) k[n] = extra[n];
    return k;
  }
  // Upright on a surface at height s: wheels side by side, arms loose.
  function stand(t, move, x, s, extra) {
    return K(t, move, [x, s - 70], 8, [x + 7, s - WHEEL], [x - 7, s - WHEEL], [x + 14, s - 80], [x - 6, s - 78], extra);
  }
  function crouch(t, move, x, s, extra) {
    return K(t, move, [x - 4, s - 40], 38, [x + 10, s - WHEEL], [x - 8, s - WHEEL], [x - 22, s - 50], [x - 28, s - 48], extra);
  }
  // In the air with the legs split: one reaching forward, one trailing.
  function split(t, move, x, y, extra) {
    return K(t, move, [x, y], 16, [x + 40, y + 44], [x - 38, y + 46], [x + 30, y - 52], [x - 24, y - 40], extra);
  }
  // Curled into a ball around (x + 9, y - 12).
  function tuck(t, move, x, y, extra) {
    return K(t, move, [x, y], 55, [x + 17, y + 12], [x + 8, y + 14], [x + 24, y - 2], [x + 18, y], extra);
  }

  // The course, in order. t is the time in seconds taken to reach the keyframe from the one before.
  var BAR = [478, 244];
  var MOVES = [
    stand(0, 'Rolling in', -572, FLOOR),
    stand(0.55, 'Rolling in', -494, FLOOR),
    // stairs: the legs split, one wheel a step above the other; no stepping, the wheels hop up
    K(0.3, 'Climbing stairs', [-470, 300], 20, [-455, 355], [-485, 377], [-452, 292], [-478, 300]),
    K(0.3, 'Climbing stairs', [-440, 279], 20, [-425, 333], [-455, 355], [-422, 270], [-450, 278]),
    K(0.3, 'Climbing stairs', [-410, 258], 20, [-395, 311], [-425, 333], [-392, 250], [-420, 258]),
    stand(0.3, 'Climbing stairs', -380, 318),
    crouch(0.28, 'Front flip', -344, 318),
    split(0.22, 'Front flip', -318, 236, { arc: 14 }),
    tuck(0.2, 'Front flip', -296, 232, { spin: 130, linear: true, arc: 12 }),
    tuck(0.2, 'Front flip', -270, 232, { spin: 300, linear: true }),
    crouch(0.22, 'Front flip', -234, 318, { spin: 360 }),
    stand(0.22, 'Drop and roll', -212, 318),
    split(0.3, 'Drop and roll', -172, 270, { arc: 26 }),
    crouch(0.26, 'Drop and roll', -138, FLOOR),
    // slide under the low beam: lean right back, wheels out in front
    K(0.24, 'Sliding under', [-106, 362], -72, [-52, 377], [-70, 377], [-132, 372], [-124, 362]),
    K(0.75, 'Sliding under', [12, 362], -76, [66, 377], [48, 377], [-14, 374], [-6, 362], { linear: true }),
    crouch(0.25, 'Sliding under', 44, FLOOR),
    // up the wall: jump, catch the ledge, hang, pull up, mantle
    split(0.28, 'Wall jump', 66, 298, { arc: 8 }),
    K(0.2, 'Hanging', [76, 316], 4, [82, 364], [72, 370], [92, 254], [92, 256]),
    K(0.35, 'Hanging', [75, 318], 2, [78, 372], [68, 374], [92, 254], [92, 256]),
    K(0.45, 'Pulling up', [78, 276], 18, [84, 328], [68, 334], [93, 254], [93, 256]),
    K(0.3, 'Pulling up', [88, 238], 48, [104, 247], [76, 292], [106, 253], [100, 254]),
    crouch(0.28, 'Pulling up', 116, 254),
    stand(0.25, 'Back flip', 136, 254),
    crouch(0.25, 'Back flip', 138, 254),
    tuck(0.24, 'Back flip', 134, 160, { spin: -110, arc: 16, linear: true }),
    tuck(0.24, 'Back flip', 130, 160, { spin: -270, linear: true }),
    crouch(0.26, 'Back flip', 132, 254, { spin: -360 }),
    stand(0.28, 'Back flip', 162, 254),
    split(0.32, 'Big jump', 212, 232, { arc: 34 }),
    crouch(0.32, 'Big jump', 252, FLOOR),
    // roll under the second beam: two full turns in a ball
    tuck(0.18, 'Rolling under', 272, 362),
    tuck(0.85, 'Rolling under', 386, 362, { spin: 720, linear: true }),
    crouch(0.2, 'Rolling under', 418, FLOOR, { spin: 720 }),
    // the high bar: catch it, swing right round it, let go
    split(0.3, 'Bar swing', 462, 286, { arc: 10, spin: 720 }),
    K(0.22, 'Bar swing', [478, 306], 0, [482, 366], [474, 366], BAR, BAR, { spin: 720 }),
    K(0.95, 'Bar swing', [478, 306], 0, [482, 366], [474, 366], BAR, BAR, { spin: 1080, pivot: BAR }),
    split(0.34, 'Dismount', 522, 270, { arc: 26, spin: 1080 }),
    crouch(0.28, 'Dismount', 552, FLOOR, { spin: 1080 }),
    stand(0.3, 'Finished', 556, FLOOR, { spin: 1080 }),
    K(0.5, 'Finished', [556, 314], 0, [563, 377], [549, 377], [578, 236], [534, 236], { spin: 1080 }),
    K(0.7, 'Finished', [556, 314], 0, [563, 377], [549, 377], [578, 236], [534, 236], { spin: 1080 })
  ];
  var TOTAL = MOVES.reduce(function (a, k) { return a + k.t; }, 0);

  // Which app the run is at, by time: [seconds into the run, product index], in the order he passes their logos.
  var APPS = [[0, 0], [1.05, 1], [1.65, 2], [2.3, 9], [2.85, 3], [3.4, 10], [3.9, 4], [4.45, 5], [4.95, 11], [5.4, 13], [6.6, 6],
    [8.2, 12], [9.05, 7], [9.6, 8], [10.3, 14]];
  var PACE = 0.55;                                             // playback speed, slow enough to read each app
  function appAt(s) {
    var app = APPS[0][1];
    for (var i = 0; i < APPS.length && APPS[i][0] <= s; i++) app = APPS[i][1];
    return app;
  }

  function mix(a, b, u) { return a + (b - a) * u; }
  function mixP(a, b, u, lift) { return [mix(a[0], b[0], u), mix(a[1], b[1], u) - lift]; }

  // The pose at time s (seconds into the run).
  function poseAt(s) {
    var i = 1, start = 0;
    while (i < MOVES.length - 1 && s > start + MOVES[i].t) { start += MOVES[i].t; i++; }
    var a = MOVES[i - 1], b = MOVES[i];
    var u = Math.max(0, Math.min(1, b.t ? (s - start) / b.t : 1));
    var e = b.linear ? u : u * u * (3 - 2 * u);
    var lift = 4 * b.arc * u * (1 - u);
    return {
      move: b.move, h: mixP(a.h, b.h, e, lift), q: mix(a.q, b.q, e), spin: mix(a.spin, b.spin, e), pivot: b.pivot || null,
      f1: mixP(a.f1, b.f1, e, lift), f2: mixP(a.f2, b.f2, e, lift), a1: mixP(a.a1, b.a1, e, lift), a2: mixP(a.a2, b.a2, e, lift)
    };
  }

  // Joint positions for a pose, with the flip or swing applied to the whole body.
  function solve(p) {
    var sh = [p.h[0] + TORSO * Math.sin(rad(p.q)), p.h[1] - TORSO * Math.cos(rad(p.q))];
    var legs = [p.f1, p.f2].map(function (f) { var j = joint2(p.h, f, THIGH, SHIN, 1); return [p.h, j.mid, j.end]; });
    var arms = [p.a1, p.a2].map(function (h) { var j = joint2(sh, h, UPPER, FORE, -1); return [sh, j.mid, j.end]; });
    var head = [sh[0] + 13 * Math.sin(rad(p.q + 12)), sh[1] - 13 * Math.cos(rad(p.q + 12))];
    var c = p.pivot || [(p.h[0] + sh[0]) / 2, (p.h[1] + sh[1]) / 2];
    var cs = Math.cos(rad(p.spin)), sn = Math.sin(rad(p.spin));
    function turn(q) { var x = q[0] - c[0], y = q[1] - c[1]; return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs]; }
    return {
      hip: turn(p.h), sh: turn(sh), head: turn(head),
      legs: legs.map(function (l) { return l.map(turn); }), arms: arms.map(function (l) { return l.map(turn); })
    };
  }

  // ---- Drawing ----
  function create(svg, products) {
    function el(name, attrs, parent) {
      var e = document.createElementNS(NS, name);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      parent.appendChild(e);
      return e;
    }
    var layer = el('g', { class: 'parkour', display: 'none' }, svg);
    var course = el('g', {}, layer), bot = el('g', {}, layer);
    var edge = 'rgba(190,215,235,.45)', glow = '#8ff3ff';

    function logo(i, x, y, size) {
      var p = products[i % products.length];
      el('rect', { x: x - size / 2 - 3, y: y - size / 2 - 3, width: size + 6, height: size + 6, rx: 5, fill: '#0b131b', stroke: edge }, course);
      el('image', { href: p.logo, x: x - size / 2, y: y - size / 2, width: size, height: size, preserveAspectRatio: 'xMidYMid meet' }, course);
    }
    function pillar(x, w, top) {
      el('rect', { x: x, y: top, width: w, height: FLOOR - top, fill: '#0f1820', stroke: edge }, course);
      el('rect', { x: x, y: top, width: w, height: 4, fill: glow, opacity: .75 }, course);
    }
    function beam(x, w, bottom) {
      [x + 8, x + w - 8].forEach(function (cx) { el('line', { x1: cx, x2: cx, y1: 0, y2: bottom - 16, stroke: edge, 'stroke-dasharray': '5 4' }, course); });
      el('rect', { x: x, y: bottom - 16, width: w, height: 16, rx: 3, fill: '#0f1820', stroke: glow }, course);
    }

    // stairs, then the platform they lead to
    pillar(-470, 30, 362); pillar(-440, 30, 340); pillar(-410, 80, 318);
    logo(0, -455, 374, 14); logo(1, -425, 363, 18); logo(2, -370, 348, 34);
    pillar(-262, 72, 318); logo(3, -226, 350, 38);                  // flip across the gap to this one
    beam(-94, 92, 318); logo(4, -72, 310, 12); logo(5, -24, 310, 12);
    pillar(92, 96, 254); logo(13, 140, 296, 46); logo(6, 140, 354, 32);   // the wall
    beam(292, 82, 320); logo(7, 313, 312, 12); logo(8, 353, 312, 12);
    el('line', { x1: BAR[0], x2: BAR[0], y1: 0, y2: BAR[1], stroke: edge, 'stroke-dasharray': '5 4' }, course);
    el('circle', { cx: BAR[0], cy: BAR[1], r: 5, fill: '#0f1820', stroke: glow, 'stroke-width': 2 }, course);
    logo(14, BAR[0], BAR[1] - 30, 30);
    // the rest of the products hang as banners over the course
    [9, 10, 11, 12].forEach(function (i, k) { logo(i, -300 + 190 * k, 74, 34); });

    function limb(g, pts, w) {
      var d = pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
      el('polyline', { points: d, fill: 'none', stroke: 'rgba(190,215,235,.75)', 'stroke-width': w + 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      el('polyline', { points: d, fill: 'none', stroke: '#16212b', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    }
    function dot(g, q, r) {
      el('circle', { cx: q[0], cy: q[1], r: r + 1.2, fill: '#04060a', stroke: glow }, g);
      el('circle', { cx: q[0], cy: q[1], r: 1.1, fill: glow }, g);
    }
    function leg(g, l, roll) {
      limb(g, l, 9);
      dot(g, l[1], 2.6);
      var w = l[2];
      el('circle', { cx: w[0], cy: w[1], r: WHEEL, fill: '#0c141b', stroke: 'rgba(190,215,235,.8)' }, g);
      var sp = el('g', { transform: 'rotate(' + roll.toFixed(1) + ' ' + w[0] + ' ' + w[1] + ')' }, g);
      for (var a = 0; a < 180; a += 60) {
        el('line', { x1: w[0] - 5 * Math.cos(rad(a)), y1: w[1] - 5 * Math.sin(rad(a)), x2: w[0] + 5 * Math.cos(rad(a)), y2: w[1] + 5 * Math.sin(rad(a)), stroke: 'rgba(143,243,255,.6)' }, sp);
      }
      el('circle', { cx: w[0], cy: w[1], r: 1.6, fill: glow }, g);
    }
    function arm(g, a) {
      limb(g, a, 6);
      dot(g, a[1], 1.8);
      el('circle', { cx: a[2][0], cy: a[2][1], r: 3, fill: '#0f1820', stroke: glow }, g);
    }

    function draw(s) {
      var p = poseAt(s), j = solve(p), roll = p.h[0] * 180 / Math.PI / WHEEL;
      bot.replaceChildren();
      var far = el('g', { opacity: .62 }, bot);
      arm(far, j.arms[1]); leg(far, j.legs[1], roll);
      var near = el('g', {}, bot);
      limb(near, [j.hip, j.sh], 15);
      el('circle', { cx: (j.hip[0] + j.sh[0]) / 2, cy: (j.hip[1] + j.sh[1]) / 2, r: 2.4, fill: glow }, near);
      leg(near, j.legs[0], roll);
      // the head is the phone, with its camera light
      var tilt = Math.atan2(j.head[0] - j.sh[0], j.sh[1] - j.head[1]) * 180 / Math.PI;
      var hg = el('g', { transform: 'translate(' + j.head[0] + ' ' + j.head[1] + ') rotate(' + tilt + ')' }, near);
      el('rect', { x: -4, y: -10, width: 8, height: 19, rx: 3, fill: '#05080c', stroke: 'rgba(190,215,235,.85)' }, hg);
      el('circle', { cx: 1.5, cy: -5, r: 1.6, fill: '#fff' }, hg);
      arm(near, j.arms[0]);
      return p;
    }

    var startT = 0;
    return {
      layer: layer,
      start: function (now) { startT = now; layer.removeAttribute('display'); draw(0); },
      stop: function () { layer.setAttribute('display', 'none'); bot.replaceChildren(); },
      // Draws the frame for now and returns the move and the app he is at; the run repeats until it is stopped.
      step: function (now) {
        var s = (Math.max(0, (now - startT) / 1000) * PACE) % (TOTAL + 0.6);
        course.setAttribute('opacity', Math.min(1, (now - startT) / 450));
        return { move: draw(Math.min(s, TOTAL)).move, app: appAt(s) };
      },
      seek: function (s) { course.setAttribute('opacity', 1); return draw(s).move; }
    };
  }

  var api = { APPS: APPS, appAt: appAt, create: create, poseAt: poseAt, solve: solve, joint2: joint2, MOVES: MOVES, TOTAL: TOTAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IllyParkour = api;
})(this);
