(function () {
  'use strict';
  const palette = { rest: [246, 75, 84], recovering: [255, 200, 64], ready: [68, 221, 155], unknown: [100, 117, 137], shell: [48, 57, 69] };
  const geometry = [];
  const TAU = Math.PI * 2;

  // Each piece is a low-poly mesh in the same 3D coordinate system.
  function shape(id, x, y, z, width, height, depth, tilt = 0) {
    const points = [], bands = 8, sides = 12;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (let row = 0; row <= bands; row++) {
      const phi = row * Math.PI / bands;
      for (let side = 0; side < sides; side++) {
        const theta = side * TAU / sides;
        const px = width * Math.sin(phi) * Math.cos(theta);
        const py = height * Math.cos(phi);
        points.push([x + px * c - py * s, y + px * s + py * c, z + depth * Math.sin(phi) * Math.sin(theta)]);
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

  shape(null, 0, 3.32, 0.01, .29, .39, .26);
  shape(null, 0, 3.12, .06, .22, .22, .22);
  shape(null, 0, 2.87, 0, .18, .31, .17);
  shape(null, 0, 2.26, 0, .71, .61, .30);
  shape(null, 0, 1.66, 0, .48, .68, .27);
  shape(null, 0, 1.23, 0, .54, .38, .29);
  for (const side of [-1, 1]) {
    const add = (id, x, y, z, w, h, d, a = 0) => shape(id, side * x, y, z, w, h, d, side * a);
    add(null, .77, 1.97, 0, .22, .59, .21, .28);
    add(null, 1.01, 1.29, 0, .17, .48, .17, .21);
    add(null, 1.11, .83, .01, .13, .24, .10, .17);
    add(null, .34, .59, 0, .295, .70, .28, .06);
    add(null, .40, -.43, 0, .15, .24, .19);
    add(null, .40, -.80, 0, .20, .56, .20, -.01);
    add(null, .40, -1.29, .13, .17, .15, .31);
    add('chest', .33, 2.42, .245, .34, .22, .17, .08);
    add('shoulders', .70, 2.46, .095, .25, .30, .25, .31);
    add('shoulders', .70, 2.44, -.105, .245, .28, .225, .31);
    add('biceps', .815, 1.99, .16, .17, .36, .14, .25);
    add('triceps', .81, 1.99, -.16, .19, .38, .15, .25);
    add('forearms', .99, 1.40, .095, .175, .35, .15, .23);
    add('forearms', 1.01, 1.36, -.10, .162, .32, .13, .23);
    add('upperBack', .26, 2.48, -.24, .315, .28, .14, .63);
    add('upperBack', .38, 2.08, -.22, .235, .37, .13, -.29);
    add('lowerBack', .125, 1.74, -.24, .12, .42, .115, -.12);
    add('core', .305, 1.81, .19, .14, .37, .11, -.18);
    for (let row = 0; row < 3; row++) add('core', .114, 2.10 - row * .215, .247, .108, .131, .103);
    add('glutes', .252, 1.17, -.194, .265, .30, .202, -.13);
    add('quads', .37, .64, .197, .237, .56, .177, -.04);
    add('quads', .232, .36, .17, .135, .31, .148, .25);
    add('hamstrings', .335, .568, -.19, .22, .508, .173, -.09);
    add('calves', .40, -.642, -.143, .197, .39, .153, .035);
    add('calves', .46, -.72, .07, .123, .33, .12, .11);
  }

  function mount(canvas, onSelect) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { update() {}, rotate() {}, destroy() {} };
    let angle = -.13, selection, statuses = {}, faces = [], width = 0, height = 0, drag;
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
      const scale = Math.min(width / 3.3, height / 5.6);
      const cx = width / 2, cy = height / 2 + scale * 1.02;
      const c = Math.cos(angle), s = Math.sin(angle);
      const project = ([x, y, z]) => [cx + (x * c + z * s) * scale, cy - y * scale, z * c - x * s];
      ctx.strokeStyle = '#7592a838';
      for (const size of [1, 1.18, 1.36]) {
        ctx.beginPath(); ctx.ellipse(cx, cy + 1.49 * scale, scale * size, scale * .15 * size, 0, 0, TAU); ctx.stroke();
      }
      faces = [];
      for (const part of geometry) {
        const p = part.points.map(project);
        const ux = (p[1][0] - p[0][0]) / scale, uy = (p[1][1] - p[0][1]) / scale, uz = p[1][2] - p[0][2];
        const vx = (p[2][0] - p[0][0]) / scale, vy = (p[2][1] - p[0][1]) / scale, vz = p[2][2] - p[0][2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nz <= 0.000001) continue;
        const light = Math.max(0, (-nx * .34 - ny * .56 + nz * .75) / Math.hypot(nx, ny, nz));
        const active = part.id && part.id === selection;
        const rgb = palette[part.id ? statuses[part.id] || 'unknown' : 'shell'];
        const shade = .47 + .5 * light;
        const color = rgb.map(channel => Math.round(channel * shade + (active ? 24 : 0)));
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
      if (drag.moved) { angle = drag.angle + delta * TAU / Math.max(width, 1); draw(); }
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
      destroy() { observer.disconnect(); }
    };
  }
  window.GymBodyModel = { mount };
})();
