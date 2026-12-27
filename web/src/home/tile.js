// The 3D object beside the message box: a speech bubble of frosted glass with three dots that write. A request makes them jump.
// Needs three.js 0.128 (window.THREE). `REDUCED` is the media query for reduced motion: the bubble then stands still.
export function tile(canvas, REDUCED) {
  const {THREE} = window;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true}); } catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  const world = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60), root = new THREE.Group();
  cam.position.set(0, 0, 10.4); world.add(root);

  // Soft studio light, baked once into the reflections.
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0xbfb3ab);
  const panel = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(v, v, v), side: THREE.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
  panel(9, 7, -2, 9, 3, 3); panel(4, 9, -9, 1, 5, 2.4); panel(3, 8, 9, 1, 2, 1.3); panel(10, 3, 0, -8, 0, 0.6);
  world.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.05).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-4, 6, 7); world.add(sun);

  const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const mat = (o) => new THREE.MeshPhysicalMaterial({roughness: 0.24, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.68, ...o});
  // A rounded box with a tail at its lower left corner.
  const bubble = (w, h, r) => {
    const s = new THREE.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r + 0.95, -y);
    s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x + 0.02, -y - 0.1, -x - 0.12, -y - 0.52); s.quadraticCurveTo(-x + 0.75, -y - 0.42, -x + r + 0.95, -y);
    return s;
  };
  const solid = (shape, depth, b) => { const g = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 28}); g.translate(0, 0.16, -depth / 2); return g; };

  const thin = solid(bubble(3.2, 2.5, 0.82), 0.05, 0.05);
  const slabs = [...Array(5)].map((_, i) => { const m = new THREE.Mesh(thin, mat({color: col('#ff9a5c'), transparent: true, opacity: 0.32, depthWrite: false})); m.renderOrder = i; root.add(m); return m; });
  const front = new THREE.Mesh(solid(bubble(3.2, 2.5, 0.82), 0.26, 0.09), mat({color: col('#ffb48a'), transparent: true, opacity: 0.92})); front.renderOrder = 9; root.add(front);
  const ball = new THREE.SphereGeometry(0.31, 40, 28);
  const dots = ['#ff5a5f', '#f2578f', '#8b5cf6'].map((c, i) => { const m = new THREE.Mesh(ball, mat({color: col(c), roughness: 0.16})); m.position.x = (i - 1) * 0.88; m.renderOrder = 10; root.add(m); return m; });

  // The shadow on the floor.
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(90,35,10,.32)'); gr.addColorStop(1, 'rgba(90,35,10,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.85), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false}));
  shade.position.set(0.1, -2.02, -0.6); world.add(shade);

  let kick = 0, tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, seen = true;
  const t0 = performance.now(), hue = col('#ffffff');
  const draw = (now) => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const d = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const quiet = REDUCED.matches, t = quiet ? 0 : (now - t0) / 1000;
    kick = quiet ? 0 : Math.max(0, kick - 0.017);
    cx += (tx - cx) * 0.06; cy += (ty - cy) * 0.06;
    const open = Math.sin(kick * Math.PI);
    root.rotation.set(0.08 + cy * 0.2 + Math.sin(t * 0.7) * 0.03, -0.42 + cx * 0.34 + Math.sin(t * 0.5) * 0.08, 0);
    root.position.y = Math.sin(t * 0.9) * 0.05;
    slabs.forEach((m, i) => { m.position.z = -0.95 + i * 0.15 - open * (5 - i) * 0.07; });
    front.position.z = 0.02 + open * 0.12;
    dots.forEach((m, i) => {
      const wave = quiet ? 0 : Math.max(0, Math.sin(t * 3.4 - i * 0.7));
      m.position.y = 0.16 + wave * 0.17 + open * 0.24; m.position.z = 0.34 + open * 0.3;
      m.material.emissive.copy(hue).multiplyScalar(open * 0.3);
    });
    renderer.render(world, cam);
  };
  const loop = (now) => { raf = 0; if (!seen) return; draw(now); if (!REDUCED.matches) raf = requestAnimationFrame(loop); };
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(loop); };
  const move = (e) => { if (e.pointerType === 'mouse') { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; } };
  const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }); view.observe(canvas);
  const size = new ResizeObserver(wake); size.observe(canvas);
  REDUCED.addEventListener('change', wake); addEventListener('pointermove', move, {passive: true});
  return {
    kick: (hex) => { hue.copy(col(hex)); kick = 1; wake(); },
    // A new chat makes a new canvas, and a browser keeps only a few WebGL pictures at a time.
    stop: () => { seen = false; cancelAnimationFrame(raf); view.disconnect(); size.disconnect(); REDUCED.removeEventListener('change', wake); removeEventListener('pointermove', move); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
