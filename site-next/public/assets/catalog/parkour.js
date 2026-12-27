/* RAVEN-1 parkour: the product shelf turns into an obstacle course and the robot runs it.
 *
 * The robot here has two legs, each on a wheel, and two arms. It rolls instead of stepping, splits its legs to
 * jump and to climb stairs, and uses its hands to hang, pull up and swing. Every move is a list of keyframes on a
 * long course that the 1200 x 420 view of the shelf pans along; limbs are solved from the hip and shoulder.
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

  // ---- The course: one station per app ----
  // Each station starts and ends with the robot upright on the floor. Its moves are written from x = 0. The camera
  // settles on one station at a time, and he pauses on it while its logo is in the spotlight.
  // Flagship apps come first, in order of importance, with the bigger obstacles and the longer pauses.
  var LOGO = 54;
  // Some artwork has wide empty margins, so it is drawn larger to look at least as big as the Platform Manager logo.
  // [scale, share of the image's side that is visible artwork]
  var FIT = { 'buffaloeats': [1.4, 0.65], 'coindrop': [1.18, 0.78], 'socialplug': [1.18, 0.78], 'livepay': [1.26, 0.88],
    'i-ris': [1.12, 1], 'worldsar': [1.05, 0.89], 'irai-academy': [1.03, 0.89], 'webdesigns': [1.04, 0.87], 'discryptobank': [1, 0.92],
    'illysocial': [1, 0.91], 'matte-hertz': [1, 1], 'resigrid': [1, 0.97], 'squad-ren': [1, 0.98] };

  // A freeze-frame: the picture stops on this pose while the app's description comes up.
  function freeze(k) { var c = {}; for (var n in k) c[n] = k[n]; c.t = 0.1; c.arc = 0; delete c.pivot; c.linear = false; c.freeze = true; return c; }
  function cheer(t, move, x, s, extra) {
    return K(t, move, [x, s - 70], 0, [x + 7, s - WHEEL], [x - 7, s - WHEEL], [x + 22, s - 148], [x - 22, s - 148], extra);
  }
  function hang(t, move, x, y, barY, extra) {                  // both hands on something at barY, body below
    return K(t, move, [x, y], 0, [x + 4, y + 56], [x - 4, y + 60], [x + 2, barY], [x - 2, barY], extra);
  }

  var STATIONS = [
    // Platform Manager: the great wall. Jump, hang, pull up, stand on top, back flip.
    { app: 13, move: 'The great wall', flagship: true, width: 370, logo: [210, 318], obstacle: [['pillar', 150, 120, 254]],
      moves: function (m) {
        var top = 254;
        var hung = K(0.2, m, [134, 316], 4, [140, 364], [130, 370], [151, top], [151, top + 2]);
        return [crouch(0.25, m, 100, FLOOR), split(0.28, m, 124, 298, { arc: 8 }), hung, freeze(hung),
          K(0.4, m, [137, 276], 18, [143, 328], [127, 334], [152, top], [152, top + 2]),
          K(0.3, m, [147, 238], 48, [163, 247], [135, 292], [165, 253], [159, 254]),
          crouch(0.25, m, 180, top), cheer(0.25, m, 210, top), crouch(0.22, m, 210, top),
          tuck(0.22, 'Back flip', 206, 170, { spin: -110, arc: 14, linear: true }),
          tuck(0.22, 'Back flip', 202, 170, { spin: -270, linear: true }),
          crouch(0.24, 'Back flip', 206, top, { spin: -360 }), stand(0.22, m, 236, top, { spin: -360 }),
          split(0.3, m, 292, 244, { arc: 26, spin: -360 }), crouch(0.3, m, 336, FLOOR, { spin: -360 }),
          stand(0.2, m, 370, FLOOR, { spin: -360 })];
      } },
    // Echo Vue: the sensing tower. A handstand on top of it, the logo on its face sending out signal, then over.
    { app: 14, move: 'Signal tower handstand', flagship: true, width: 390, logo: [240, 338], obstacle: [['pillar', 198, 84, 290], ['signal', 240, 338]],
      moves: function (m) {
        var hand = K(0.32, m, [240, 258], 0, [196, 312], [284, 312], [254, 190], [226, 190], { spin: 180 });
        return [crouch(0.25, m, 134, FLOOR), split(0.3, m, 180, 238, { arc: 14 }), hand, freeze(hand),
          tuck(0.24, 'Walkover', 300, 236, { spin: 300, linear: true }), split(0.2, 'Walkover', 326, 262, { spin: 360 }),
          crouch(0.26, m, 358, FLOOR, { spin: 360 }), stand(0.2, m, 390, FLOOR, { spin: 360 })];
      } },
    // DisCryptoBank: the vault chasm. A double front flip over the logo.
    { app: 2, move: 'Vault leap', flagship: true, width: 410, logo: [200, 352], obstacle: [['pillar', 60, 80, 326], ['pillar', 260, 80, 326]],
      moves: function (m) {
        var edge = stand(0.22, m, 118, 326);
        var mid = tuck(0.24, 'Double front flip', 168, 200, { spin: 220, arc: 22, linear: true });
        return [crouch(0.22, m, 24, FLOOR), split(0.3, m, 62, 230, { arc: 20 }), crouch(0.25, m, 92, 326), edge,
          crouch(0.25, m, 122, 326),
          mid, freeze(mid),
          tuck(0.24, 'Double front flip', 212, 196, { spin: 500, linear: true }),
          tuck(0.2, 'Double front flip', 250, 224, { spin: 660, linear: true }),
          crouch(0.22, m, 286, 326, { spin: 720 }), cheer(0.25, m, 300, 326, { spin: 720 }),
          split(0.3, m, 356, 262, { arc: 22, spin: 720 }), crouch(0.26, m, 388, FLOOR, { spin: 720 }),
          stand(0.2, m, 410, FLOOR, { spin: 720 })];
      } },
    // Coindrop: the coin tower. Climb the stairs with split legs, then flip off the top.
    { app: 3, move: 'Tower climb', flagship: true, width: 370, logo: [180, 344],
      obstacle: [['pillar', 40, 30, 362], ['pillar', 70, 30, 340], ['pillar', 100, 30, 318], ['pillar', 130, 100, 296]],
      moves: function (m) {
        var top = stand(0.3, m, 185, 296), mid = tuck(0.26, 'Tower flip', 258, 186, { spin: 180, arc: 26, linear: true });
        return [K(0.3, m, [28, 300], 20, [43, 355], [13, 377], [46, 292], [20, 300]),
          K(0.28, m, [56, 279], 20, [71, 333], [41, 355], [74, 270], [46, 278]),
          K(0.28, m, [86, 258], 20, [101, 311], [71, 333], [104, 250], [76, 258]),
          K(0.28, m, [118, 237], 20, [138, 289], [101, 311], [138, 228], [108, 236]),
          top, cheer(0.25, m, 185, 296), crouch(0.22, m, 205, 296),
          mid, freeze(mid),
          split(0.26, 'Tower flip', 310, 260, { spin: 360 }), crouch(0.26, m, 342, FLOOR, { spin: 360 }),
          stand(0.2, m, 370, FLOOR, { spin: 360 })];
      } },
    // ResiGrid: the long slide under a low grid.
    { app: 6, move: 'Power slide', flagship: true, width: 340, logo: [170, 272], obstacle: [['beam', 80, 180, 318]],
      moves: function (m) {
        var under = K(0.3, m, [160, 362], -74, [214, 377], [196, 377], [134, 373], [142, 362], { linear: true });
        return [stand(0.2, m, 20, FLOOR), crouch(0.2, m, 36, FLOOR),
          K(0.25, m, [72, 362], -72, [126, 377], [108, 377], [46, 372], [54, 362]), under, freeze(under),
          K(0.35, m, [252, 362], -74, [306, 377], [288, 377], [226, 373], [234, 362], { linear: true }),
          crouch(0.25, m, 292, FLOOR), cheer(0.25, m, 320, FLOOR), stand(0.2, m, 340, FLOOR)];
      } },
    // Matte Hertz: the monkey rail, hand over hand.
    { app: 0, move: 'Monkey rail', flagship: true, width: 360, logo: [180, 208], obstacle: [['rail', 60, 240, 246]],
      moves: function (m) {
        var y = 246;
        function grip(t, x, lead, trail) {
          return K(t, m, [x, 310], 2, [x + 6, 364], [x - 8, 368], [lead, y], [trail, y]);
        }
        var mid = grip(0.26, 180, 194, 168);
        return [crouch(0.25, m, 50, FLOOR), split(0.28, m, 82, 292, { arc: 8 }), grip(0.2, 92, 106, 80),
          grip(0.26, 122, 106, 138), grip(0.26, 152, 166, 138), mid, freeze(mid),
          grip(0.26, 212, 196, 228), grip(0.26, 244, 258, 232), grip(0.22, 264, 268, 260),
          crouch(0.3, m, 316, FLOOR), stand(0.2, m, 360, FLOOR)];
      } },
    // IRAI Academy: the graduation podium.
    { app: 9, move: 'Podium back flip', flagship: true, width: 310, logo: [150, 350], obstacle: [['pillar', 100, 100, 316]],
      moves: function (m) {
        var up = cheer(0.25, m, 150, 316), mid = tuck(0.22, 'Podium back flip', 146, 210, { spin: -120, arc: 16, linear: true });
        return [crouch(0.22, m, 56, FLOOR), split(0.3, m, 96, 228, { arc: 20 }), crouch(0.25, m, 140, 316), up,
          crouch(0.22, m, 150, 316),
          mid, freeze(mid),
          tuck(0.22, 'Podium back flip', 144, 210, { spin: -270, linear: true }),
          crouch(0.24, m, 150, 316, { spin: -360 }), split(0.32, m, 232, 262, { arc: 22, spin: -360 }),
          crouch(0.26, m, 278, FLOOR, { spin: -360 }), stand(0.2, m, 310, FLOOR, { spin: -360 })];
      } },
    // The rest share equal billing: one quick move each.
    hurdle(1, 'Hurdle'), roller(4, 'Barrel roll'), flipper(5, 'Flip over'), slider(7, 'Slide under'),
    hurdle(8, 'Leap'), roller(10, 'Roll under'), flipper(11, 'Front flip'),
    { app: 12, move: 'Finish line', width: 300, logo: [150, 350], obstacle: [['pillar', 108, 84, 318]],
      moves: function (m) {
        var won = cheer(0.3, 'Finished', 150, 318);
        return [crouch(0.22, m, 62, FLOOR), split(0.3, m, 100, 232, { arc: 18 }), crouch(0.25, m, 142, 318), won, freeze(won),
          split(0.3, m, 222, 256, { arc: 20 }), crouch(0.26, m, 268, FLOOR), stand(0.2, m, 300, FLOOR)];
      } }
  ];

  // Quick stations. Each pauses with its logo lit before (or during) its one move.
  function hurdle(app, name) {
    return { app: app, move: name, width: 260, logo: [130, 356], obstacle: [['pillar', 100, 60, 326]],
      moves: function (m) {
        var apex = split(0.3, m, 130, 222, { arc: 16 });
        return [crouch(0.25, m, 54, FLOOR), apex, freeze(apex), split(0.18, m, 170, 244),
          crouch(0.24, m, 214, FLOOR), stand(0.2, m, 260, FLOOR)];
      } };
  }
  function flipper(app, name) {
    return { app: app, move: name, width: 270, logo: [135, 356], obstacle: [['pillar', 105, 60, 326]],
      moves: function (m) {
        var mid = tuck(0.24, m, 106, 232, { spin: 130, arc: 24, linear: true });
        return [crouch(0.25, m, 54, FLOOR), mid, freeze(mid),
          tuck(0.22, m, 166, 228, { spin: 290, linear: true }), crouch(0.26, m, 224, FLOOR, { spin: 360 }),
          stand(0.2, m, 270, FLOOR, { spin: 360 })];
      } };
  }
  function roller(app, name) {
    return { app: app, move: name, width: 270, logo: [135, 276], obstacle: [['beam', 90, 90, 322]],
      moves: function (m) {
        var mid = tuck(0.3, m, 136, 362, { spin: 180, linear: true });
        return [crouch(0.25, m, 52, FLOOR), tuck(0.18, m, 72, 362), mid, freeze(mid), tuck(0.3, m, 200, 362, { spin: 360, linear: true }),
          crouch(0.2, m, 228, FLOOR, { spin: 360 }), stand(0.2, m, 270, FLOOR, { spin: 360 })];
      } };
  }
  function slider(app, name) {
    return { app: app, move: name, width: 280, logo: [140, 272], obstacle: [['beam', 90, 100, 318]],
      moves: function (m) {
        var under = K(0.28, m, [130, 362], -74, [184, 377], [166, 377], [104, 373], [112, 362]);
        return [crouch(0.25, m, 36, FLOOR), under, freeze(under),
          K(0.3, m, [208, 362], -74, [262, 377], [244, 377], [182, 373], [190, 362], { linear: true }),
          crouch(0.2, m, 240, FLOOR), stand(0.2, m, 280, FLOOR)];
      } };
  }

  // Lay the stations end to end. spin carries on from one station to the next, so a finished flip never unwinds.
  var GAP = 90;
  var MOVES = [], COURSE = [];
  (function () {
    var x = 0, time = 0, spin = 0;
    function shift(q) { return [q[0] + x, q[1]]; }
    function push(k, st) {
      var c = {}; for (var n in k) c[n] = k[n];
      ['h', 'f1', 'f2', 'a1', 'a2'].forEach(function (n) { c[n] = shift(k[n]); });
      if (k.pivot) c.pivot = shift(k.pivot);
      c.spin = spin + k.spin;
      c.app = st.app;
      MOVES.push(c);
      time += c.t;
    }
    STATIONS.forEach(function (st, i) {
      var start = time, list = st.moves(st.move);
      var roll = stand(i ? 0.4 : 0, st.move, 0, FLOOR);
      roll.travel = true;
      push(roll, st);
      list.forEach(function (k) { push(k, st); });
      COURSE.push({ app: st.app, flagship: !!st.flagship, start: start, x: x, cam: x + st.width / 2,
        logo: [x + st.logo[0], st.logo[1]], obstacle: st.obstacle });
      spin += list[list.length - 1].spin;
      x += st.width + GAP;
    });
  })();
  var TOTAL = MOVES.reduce(function (a, k) { return a + k.t; }, 0);

  // Playback: each move runs briskly, rolls between obstacles run faster still, and each freeze-frame holds.
  var RATE = 1.2, ROLL_RATE = 1.8;
  var SHOTS = [];
  (function () {
    var play = 0, at = 0;
    MOVES.forEach(function (k) {
      var st = COURSE[0];
      COURSE.forEach(function (c) { if (c.app === k.app) st = c; });
      var len = k.freeze ? (st.flagship ? 1.7 : 1.15) : k.t / (k.travel ? ROLL_RATE : RATE);
      SHOTS.push({ p0: play, p1: play + len, s0: at, s1: at + k.t, freeze: !!k.freeze, travel: !!k.travel, app: k.app });
      play += len; at += k.t;
    });
  })();
  var PLAY = SHOTS[SHOTS.length - 1].p1;
  var FINALE = 5;                                              // seconds the Contact us button stays up after the run
  // What is on screen p seconds into playback.
  function shotAt(p) {
    var i = 0;
    while (i < SHOTS.length - 1 && p >= SHOTS[i].p1) i++;
    var k = SHOTS[i], u = Math.max(0, Math.min(1, (p - k.p0) / (k.p1 - k.p0 || 1)));
    // the description comes up with the freeze and stays until he reaches the next app
    var told = false, since = 0;
    for (var j = i; j >= 0 && SHOTS[j].app === k.app; j--) if (SHOTS[j].freeze) { told = true; since = p - SHOTS[j].p0; }
    return { s: k.freeze ? k.s1 : k.s0 + (k.s1 - k.s0) * u, app: k.app, freeze: k.freeze, travel: k.travel && u < 1, told: told, since: since };
  }

  function stationAt(s) {
    var i = 0;
    while (i < COURSE.length - 1 && COURSE[i + 1].start <= s) i++;
    return i;
  }
  // The camera eases from the last station to this one as he rolls over.
  function cameraAt(s) {
    var i = stationAt(s), c = COURSE[i];
    if (!i) return c.cam;
    var u = Math.max(0, Math.min(1, (s - c.start) / 0.8));
    return COURSE[i - 1].cam + (c.cam - COURSE[i - 1].cam) * u * u * (3 - 2 * u);
  }

  function mix(a, b, u) { return a + (b - a) * u; }
  function mixP(a, b, u, lift) { return [mix(a[0], b[0], u), mix(a[1], b[1], u) - lift]; }

  // The pose at time s (seconds into the run).
  function poseAt(s) { return poseIn(MOVES, s); }
  function poseIn(list, s) {
    var i = 1, start = 0;
    while (i < list.length - 1 && s > start + list[i].t) { start += list[i].t; i++; }
    var a = list[i - 1], b = list[i];
    var u = Math.max(0, Math.min(1, b.t ? (s - start) / b.t : 1));
    var e = b.linear ? u : u * u * (3 - 2 * u);
    var lift = 4 * b.arc * u * (1 - u);
    return {
      move: b.move, app: b.app, h: mixP(a.h, b.h, e, lift), q: mix(a.q, b.q, e), spin: mix(a.spin, b.spin, e), pivot: b.pivot || null,
      f1: mixP(a.f1, b.f1, e, lift), f2: mixP(a.f2, b.f2, e, lift), a1: mixP(a.a1, b.a1, e, lift), a2: mixP(a.a2, b.a2, e, lift)
    };
  }

  // The finale: from the finish he tumbles across to the Contact us button, drops into the splits on top of it and
  // throws his arms up. x is the button's middle and top its top edge, in course coordinates.
  var TUMBLE = 2.1;                                            // seconds from the finish until his arms are up
  function finaleMoves(x, top) {
    var from = MOVES[MOVES.length - 1], sx = from.h[0], dir = x < sx ? -1 : 1, spin = from.spin;
    function at(u) { return sx + (x - sx) * u; }
    function splits(t, hands) {
      return K(t, 'Ta-da', [x, top - 12], 0, [x + 66, top - WHEEL], [x - 66, top - WHEEL], hands[0], hands[1], { spin: spin + 720 * dir });
    }
    var start = {}; for (var n in from) start[n] = from[n];
    start.t = 0;
    return [start,
      crouch(0.25, 'Tumbling', sx, FLOOR, { spin: spin }),
      tuck(0.34, 'Tumbling', at(0.35), 270, { spin: spin + 260 * dir, arc: 40, linear: true }),
      tuck(0.34, 'Tumbling', at(0.7), 280, { spin: spin + 500 * dir, linear: true }),
      tuck(0.3, 'Tumbling', at(0.93), top - 80, { spin: spin + 660 * dir, linear: true }),
      splits(0.32, [[x + 44, top - 44], [x - 44, top - 44]]),
      splits(0.45, [[x + 24, top - 82], [x - 24, top - 82]])];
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
    var course = el('g', {}, layer), streaks = el('g', {}, layer), bot = el('g', {}, layer);
    // over everything and fixed to the screen: the warm tint and camera flash of a freeze-frame
    var tint = el('rect', { x: -600, y: 0, width: 1200, height: 420, fill: '#ffb347', opacity: 0, 'pointer-events': 'none', display: 'none' }, svg);
    var flash = el('rect', { x: -600, y: 0, width: 1200, height: 420, fill: '#fff', opacity: 0, 'pointer-events': 'none', display: 'none' }, svg);
    var edge = 'rgba(190,215,235,.45)', glow = '#8ff3ff';

    var GOLD = '#facc15';
    function pillar(x, w, top, tone) {
      el('rect', { x: x, y: top, width: w, height: FLOOR - top, fill: '#0f1820', stroke: edge }, course);
      el('rect', { x: x, y: top, width: w, height: 4, fill: tone, opacity: .85 }, course);
    }
    function cable(x, y) { el('line', { x1: x, x2: x, y1: 0, y2: y, stroke: edge, 'stroke-dasharray': '5 4', opacity: .6 }, course); }
    var BUILD = {
      pillar: function (x0, o, tone) { pillar(x0 + o[1], o[2], o[3], tone); },
      beam: function (x0, o, tone) {
        cable(x0 + o[1] + 8, o[3] - 16); cable(x0 + o[1] + o[2] - 8, o[3] - 16);
        el('rect', { x: x0 + o[1], y: o[3] - 16, width: o[2], height: 16, rx: 3, fill: '#0f1820', stroke: tone }, course);
      },
      signal: function (x0, o) {                             // rings of signal leaving the logo, lit while he is there
        [46, 62, 78].forEach(function (r, i) {
          [-1, 1].forEach(function (side) {
            var cx = x0 + o[1], cy = o[2], dx = r * Math.cos(rad(38)) * side, dy = r * Math.sin(rad(38));
            el('path', { d: 'M' + (cx + dx) + ' ' + (cy - dy) + ' A' + r + ' ' + r + ' 0 0 ' + (side > 0 ? 1 : 0) + ' ' + (cx + dx) + ' ' + (cy + dy),
              fill: 'none', stroke: glow, 'stroke-width': 2, class: 'lock-ring', style: 'animation-delay:' + (i * 0.3) + 's' }, course);
          });
        });
      },
      rail: function (x0, o, tone) {
        cable(x0 + o[1], o[3]); cable(x0 + o[1] + o[2], o[3]);
        el('rect', { x: x0 + o[1], y: o[3] - 3, width: o[2], height: 6, rx: 3, fill: '#0f1820', stroke: tone }, course);
        for (var r = 20; r < o[2]; r += 30) el('circle', { cx: x0 + o[1] + r, cy: o[3], r: 2.5, fill: tone }, course);
      }
    };
    // Every station: its spotlight (lit when he is there), its obstacle, and its logo, all logos the same size.
    var lights = COURSE.map(function (st) {
      var tone = st.flagship ? GOLD : glow, x = st.logo[0], y = st.logo[1];
      var spread = st.flagship ? 120 : 70;
      var beamG = el('g', { opacity: 0 }, course);
      el('polygon', { points: (x - 12) + ',0 ' + (x + 12) + ',0 ' + (x + spread) + ',' + FLOOR + ' ' + (x - spread) + ',' + FLOOR,
        fill: tone, opacity: st.flagship ? .13 : .08 }, beamG);
      el('ellipse', { cx: x, cy: FLOOR, rx: spread, ry: 7, fill: tone, opacity: .28 }, beamG);
      st.obstacle.forEach(function (o) { BUILD[o[0]](st.x, o, tone); });
      var src = products[st.app % products.length].logo;
      var fit = FIT[src.split('/').pop().split('.')[0]] || [1, 0.85];
      var size = LOGO * fit[0], half = Math.max(LOGO, size * fit[1]) / 2 + 4;
      var ring = el('circle', { cx: x, cy: y, r: half + (st.flagship ? 17 : 11), fill: 'none', stroke: tone, 'stroke-width': st.flagship ? 2 : 1.2,
        'stroke-dasharray': st.flagship ? '10 5' : '3 5', opacity: 0 }, course);
      el('rect', { x: x - half, y: y - half, width: half * 2, height: half * 2, rx: 6, fill: '#0b131b', stroke: st.flagship ? GOLD : edge }, course);
      el('image', { href: src, x: x - size / 2, y: y - size / 2, width: size, height: size, preserveAspectRatio: 'xMidYMid meet' }, course);
      return { beam: beamG, ring: ring };
    });
    // Light the station he is at, and slide the course so it sits in the middle of the stage.
    function frame(s) {
      var here = stationAt(s);
      lights.forEach(function (l, i) {
        l.beam.setAttribute('opacity', i === here ? 1 : 0);
        l.ring.setAttribute('opacity', i === here ? .95 : 0);
        if (i === here) l.ring.setAttribute('stroke-dashoffset', (-s * 30).toFixed(1));
      });
      layer.setAttribute('transform', 'translate(' + (-cameraAt(s)).toFixed(1) + ' 0)');
    }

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

    function draw(s, pose) {
      frame(s);
      var p = pose || poseAt(s), j = solve(p), roll = p.h[0] * 180 / Math.PI / WHEEL;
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
      start: function (now) {
        startT = now;
        [layer, tint, flash].forEach(function (e) { e.removeAttribute('display'); svg.appendChild(e); });
        draw(0);
      },
      stop: function () {
        [layer, tint, flash].forEach(function (e) { e.setAttribute('display', 'none'); });
        bot.replaceChildren(); streaks.replaceChildren();
      },
      // Draws the frame for now. finale is true once the run is over; perch() then shows the Contact us button and
      // returns where it sits ({ x, top } in view units). done comes once he has rested on it.
      step: function (now, perch) {
        var t = Math.max(0, (now - startT) / 1000);
        var shot = shotAt(Math.min(t, PLAY));
        course.setAttribute('opacity', Math.min(1, t / 0.45));
        var finale = t >= PLAY, pose = null;
        if (finale && perch) {
          var spot = perch(), list = finaleMoves(spot.x + cameraAt(TOTAL), spot.top);
          pose = poseIn(list, Math.min(t - PLAY, TUMBLE));
        }
        var p = draw(shot.s, pose);
        streaks.replaceChildren();
        if (shot.travel && t < PLAY) {
          var j = solve(p);
          for (var i = 0; i < 6; i++) {
            var y = j.sh[1] - 16 + i * 17, x = j.hip[0] - 24 - (i * 37) % 30;
            el('line', { x1: x, x2: x - 46 - (i * 23) % 40, y1: y, y2: y, stroke: glow, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: .45 }, streaks);
          }
        }
        var still = shot.freeze && t < PLAY;
        tint.setAttribute('opacity', still ? .07 : 0);
        flash.setAttribute('opacity', still ? Math.max(0, .5 - shot.since * 3).toFixed(3) : 0);
        return { move: p.move, app: shot.app, told: shot.told, freeze: still, finale: finale, done: t >= PLAY + TUMBLE + FINALE };
      },
      seek: function (s) { course.setAttribute('opacity', 1); return draw(s).move; }
    };
  }

  var api = { COURSE: COURSE, SHOTS: SHOTS, PLAY: PLAY, shotAt: shotAt, create: create, poseAt: poseAt, solve: solve, joint2: joint2, MOVES: MOVES, TOTAL: TOTAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IllyParkour = api;
})(this);
