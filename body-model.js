(function () {
  'use strict';
  const palette = { rest: [239, 68, 80], recovering: [252, 190, 58], ready: [59, 214, 153], unknown: [132, 149, 169], shell: [72, 83, 101] };
  const geometry = [];
  const TAU = Math.PI * 2;

  // Build tapered meshes and retain vertex normals for smooth lighting.
  function shape(id, x, y, z, width, height, depth, tilt = 0, taper = 0) {
    const points = [], bands = 14, sides = 20;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (let row = 0; row <= bands; row++) {
      const phi = row * Math.PI / bands;
      for (let side = 0; side < sides; side++) {
        const theta = side * TAU / sides;
        const along = Math.cos(phi), radius = 1 + taper * along;
        const radialX = Math.sin(phi) * Math.cos(theta), radialZ = Math.sin(phi) * Math.sin(theta);
        const px = width * radialX * radius, py = height * along;
        const nx = radialX / (width * radius), ny = (along - taper * Math.sin(phi) ** 2 / radius) / height;
        const nz = radialZ / (depth * radius), length = Math.hypot(nx, ny, nz);
        points.push({ position: [x + px * c - py * s, y + px * s + py * c, z + depth * radialZ * radius], normal: [(nx * c - ny * s) / length, (nx * s + ny * c) / length, nz / length] });
      }
    }
    const face = (a, b, c) => geometry.push({ id, points: [points[a], points[c], points[b]] });
    for (let row = 0; row < bands; row++) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        const a = row * sides + side, b = row * sides + next;
        if (row) face(a, b, a + sides);
        if (row < bands - 1) face(b, b + sides, a + sides);
      }
    }
  }

  shape(null, 0, 3.31, 0.01, .275, .385, .248, 0, .15);
  shape(null, 0, 3.105, .065, .21, .195, .212, 0, .28);
  shape(null, 0, 2.87, 0, .18, .31, .17);
  shape(null, 0, 2.22, 0, .69, .65, .29, 0, .30);
  shape(null, 0, 1.67, 0, .47, .68, .25);
  shape(null, 0, 1.22, 0, .51, .43, .275, 0, -.12);
  for (const side of [-1, 1]) {
    const add = (id, x, y, z, w, h, d, a = 0, taper = 0) => shape(id, side * x, y, z, w, h, d, side * a, taper);
    add(null, .77, 1.97, 0, .205, .61, .19, .28, .26);
    add(null, .96, 1.57, 0, .144, .17, .142, .2);
    add(null, 1.01, 1.29, 0, .149, .47, .151, .21, .4);
    add(null, 1.10, .91, .015, .095, .145, .092, .17);
    add(null, 1.135, .775, .044, .113, .204, .077, .17, .25);
    add(null, 1.056, .811, .11, .06, .106, .067, -.35);
    add(null, .34, .54, 0, .262, .81, .257, .08, .34);
    add(null, .40, -.18, .02, .143, .25, .165);
    add(null, .40, -.76, -.014, .142, .59, .152, -.01, .55);
    add(null, .40, -1.28, .09, .161, .14, .246);
    add(null, .40, -1.335, .24, .163, .085, .21);
    add('chest', .305, 2.434, .27, .311, .196, .127, .18);
    add('shoulders', .685, 2.457, 0, .238, .329, .265, .26, .34);
    add('biceps', .814, 1.998, .16, .155, .348, .109, .27, .14);
    add('triceps', .807, 2.01, -.147, .168, .386, .125, .26, .34);
    add('forearms', .992, 1.38, .068, .16, .356, .136, .21, .43);
    add('forearms', .99, 1.39, -.091, .146, .34, .104, .22, .42);
    add('upperBack', .26, 2.48, -.24, .315, .28, .14, .63);
    add('upperBack', .38, 2.08, -.22, .235, .37, .13, -.29);
    add('lowerBack', .125, 1.74, -.24, .12, .42, .115, -.12);
    add('core', .305, 1.81, .19, .14, .37, .11, -.18);
    for (let row = 0; row < 3; row++) add('core', .114, 2.10 - row * .215, .247, .108, .131, .103);
    add('glutes', .252, 1.17, -.194, .265, .30, .202, -.13);
    add('quads', .396, .617, .173, .204, .604, .151, .09, .28);
    add('quads', .252, .516, .224, .15, .478, .122, .025, .20);
    add('quads', .274, .242, .179, .135, .257, .127, -.27, -.25);
    add('hamstrings', .419, .53, -.166, .157, .604, .142, .10, .22);
    add('hamstrings', .255, .57, -.174, .148, .543, .149, .025, .21);
    add('calves', .454, -.599, -.13, .131, .418, .149, .08, .34);
    add('calves', .338, -.588, -.138, .121, .427, .146, -.12, .30);
    add('calves', .443, -.723, .063, .11, .395, .117, .10, .41);
  }

  function mount(canvas, onSelect) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { update() {}, rotate() {}, destroy() {} };
    let angle = -.27, selection, statuses = {}, faces = [], width = 0, height = 0, drag, frame;
    function draw() {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const dpi = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width; height = bounds.height;
      const pixelWidth = Math.round(width * dpi), pixelHeight = Math.round(height * dpi);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth; canvas.height = pixelHeight;
      }
      ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const scale = Math.min(width / 3.15, height / 5.55);
      const cx = width / 2, cy = height / 2 + scale * 1.02;
      const c = Math.cos(angle), s = Math.sin(angle);
      const project = ([x, y, z]) => [cx + (x * c + z * s) * scale, cy - y * scale, z * c - x * s];
      const floor = cy + 1.485 * scale;
      for (const [size, color] of [[1.03, '#2d3a45'], [1.15, '#5a7169'], [1.33, '#2d3a45']]) {
        ctx.strokeStyle = color;
        ctx.beginPath(); ctx.ellipse(cx, floor, scale * size, scale * .112 * size, 0, 0, TAU); ctx.stroke();
      }
      faces = [];
      for (const part of geometry) {
        const p = part.points.map(point => project(point.position));
        const nz = ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / scale ** 2;
        if (nz <= 0.000001) continue;
        const active = part.id && part.id === selection;
        const rgb = palette[part.id ? statuses[part.id] || 'unknown' : 'shell'];
        let key = 0, sheen = 0, rim = 0;
        for (const { normal: [x, y, z] } of part.points) {
          const across = x * c + z * s, toward = z * c - x * s;
          key += Math.max(0, -.41 * across + .62 * y + .66 * toward) / 3;
          sheen += Math.max(0, -.25 * across + .34 * y + .91 * toward) ** 14 / 3;
          rim += Math.max(0, across * .66 + y * .42 - toward * .25) ** 2 / 3;
        }
        const shade = .34 + .62 * key;
        const color = rgb.map((channel, i) => Math.min(255, Math.round(channel * shade + 42 * sheen + (14 + i * 8) * rim + (active ? 23 : 0))));
        faces.push({ p, id: part.id, z: (p[0][2] + p[1][2] + p[2][2]) / 3, color: `rgb(${color.join(',')})` });
      }
      faces.sort((a, b) => a.z - b.z);
      for (const { p, color } of faces) {
        ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]); ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = .65; ctx.fill(); ctx.stroke();
      }
    }
    function pick(x, y) {
      for (let i = faces.length - 1; i >= 0; i--) {
        const { p, id } = faces[i];
        const onFace = p.every(([ax, ay], index) => {
          const [bx, by] = p[(index + 1) % 3];
          return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -.01;
        });
        if (onFace) { if (id) onSelect(id); return; }
      }
    }
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { x: event.clientX, angle, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag || !event.isPrimary) return;
      const delta = event.clientX - drag.x;
      if (Math.abs(delta) > 4) drag.moved = true;
      if (drag.moved) {
        angle = drag.angle + delta * TAU / Math.max(width, 1);
        if (!frame) frame = requestAnimationFrame(() => { frame = undefined; draw(); });
      }
    });
    canvas.addEventListener('pointerup', event => {
      if (!drag || !event.isPrimary) return;
      if (!drag.moved) {
        const bounds = canvas.getBoundingClientRect();
        pick(event.clientX - bounds.left, event.clientY - bounds.top);
      }
      drag = null;
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return {
      update(id, nextStatuses) { selection = id; statuses = nextStatuses; draw(); },
      rotate(view) {
        if (view === 'front') angle = 0;
        else if (view === 'back') angle = Math.PI;
        else angle += view === 'left' ? -.35 : .35;
        draw();
      },
      destroy() { observer.disconnect(); if (frame) cancelAnimationFrame(frame); }
    };
  }
  window.GymBodyModel = { mount };
})();
