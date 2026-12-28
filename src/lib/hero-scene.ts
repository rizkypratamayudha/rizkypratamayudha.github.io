/**
 * Standards-compliant, lazy-loaded Three.js ambient hero scene.
 *
 * - Dynamically imports `three` only when WebGL is supported and
 *   `prefers-reduced-motion` is not active.
 * - Theme-aware (dark & light mode via MutationObserver on <html>).
 * - Smooth damped mouse parallax inside the Preview panel.
 * - Pauses rendering when offscreen (IntersectionObserver), tab is hidden
 *   (visibilitychange), or view mode hides the preview.
 * - Caps devicePixelRatio at 2 and cleans up GPU resources on pagehide.
 */

const HERO_3D_KEY = 'portfolio-hero-3d';

export function isHero3DEnabled(): boolean {
  try {
    return localStorage.getItem(HERO_3D_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setHero3DEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HERO_3D_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage issues
  }
  const container = document.getElementById('hero-three-bg');
  if (container) {
    container.classList.toggle('is-paused', !enabled);
  }
  window.dispatchEvent(new CustomEvent('portfolio:hero3d-change', { detail: { enabled } }));
}

export function initHeroScene(): void {
  const container = document.getElementById('hero-three-bg');
  const heroSection = document.getElementById('section-index');
  const previewPanel = document.getElementById('main-preview-panel');
  if (!container || !heroSection || !previewPanel) return;

  // Respect reduced motion: skip downloading Three.js entirely.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  let mounted = false;
  const start = () => {
    if (mounted || !isHero3DEnabled()) return;
    mounted = true;
    const schedule =
      typeof window.requestIdleCallback === 'function'
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 1200 })
        : (cb: () => void) => window.setTimeout(cb, 250);
    schedule(() => {
      void mountScene(container, heroSection, previewPanel);
    });
  };

  if (isHero3DEnabled()) {
    start();
  } else {
    container.classList.add('is-paused');
  }

  window.addEventListener('portfolio:hero3d-change', ((e: CustomEvent<{ enabled: boolean }>) => {
    if (e.detail.enabled && !mounted) start();
  }) as EventListener);
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

function getThemePalette(isLight: boolean) {
  return isLight
    ? {
        wireColor: 0x4f46e5,
        wireOpacity: 0.22,
        ringColor: 0x0d9488,
        ringOpacity: 0.26,
        coreColor: 0x6366f1,
        coreOpacity: 0.08,
        particleColor: 0x3b82f6,
        particleOpacity: 0.42,
      }
    : {
        wireColor: 0x818cf8,
        wireOpacity: 0.24,
        ringColor: 0x2dd4bf,
        ringOpacity: 0.22,
        coreColor: 0x6366f1,
        coreOpacity: 0.09,
        particleColor: 0x93c5fd,
        particleOpacity: 0.55,
      };
}

async function mountScene(
  container: HTMLElement,
  heroSection: HTMLElement,
  previewPanel: HTMLElement
): Promise<void> {
  if (!hasWebGL()) return;

  let THREE: typeof import('three');
  try {
    THREE = await import('three');
  } catch (err) {
    console.warn('[hero-scene] Failed to load Three.js module:', err);
    return;
  }

  let renderer: import('three').WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 7.2);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'hero-three-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const isLightNow = () => document.documentElement.classList.contains('light');
  let palette = getThemePalette(isLightNow());

  // Outer geodesic wireframe polyhedron
  const outerGeo = new THREE.IcosahedronGeometry(1.75, 1);
  const outerWireGeo = new THREE.WireframeGeometry(outerGeo);
  const outerMat = new THREE.LineBasicMaterial({
    color: palette.wireColor,
    transparent: true,
    opacity: palette.wireOpacity,
  });
  const outerMesh = new THREE.LineSegments(outerWireGeo, outerMat);
  rootGroup.add(outerMesh);

  // Inner subtle translucent core
  const innerGeo = new THREE.OctahedronGeometry(0.85, 0);
  const innerMat = new THREE.MeshBasicMaterial({
    color: palette.coreColor,
    transparent: true,
    opacity: palette.coreOpacity,
    wireframe: false,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  rootGroup.add(innerMesh);

  // Delicate tilted orbital ring
  const ringGeo = new THREE.TorusGeometry(2.35, 0.012, 8, 96);
  const ringMat = new THREE.MeshBasicMaterial({
    color: palette.ringColor,
    transparent: true,
    opacity: palette.ringOpacity,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = Math.PI * 0.36;
  ringMesh.rotation.y = Math.PI * 0.12;
  rootGroup.add(ringMesh);

  // Orbiting ambient particles
  const particleCount = 120;
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const r = 2.0 + Math.random() * 2.6;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.85;
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: palette.particleColor,
    size: 0.045,
    transparent: true,
    opacity: palette.particleOpacity,
    sizeAttenuation: true,
    depthWrite: false,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  rootGroup.add(particles);

  function applyThemeColors(): void {
    palette = getThemePalette(isLightNow());
    outerMat.color.setHex(palette.wireColor);
    outerMat.opacity = palette.wireOpacity;
    innerMat.color.setHex(palette.coreColor);
    innerMat.opacity = palette.coreOpacity;
    ringMat.color.setHex(palette.ringColor);
    ringMat.opacity = palette.ringOpacity;
    particleMat.color.setHex(palette.particleColor);
    particleMat.opacity = palette.particleOpacity;
  }

  function resize(): void {
    const rect = container.getBoundingClientRect();
    const width = Math.max(Math.floor(rect.width), 1);
    const height = Math.max(Math.floor(rect.height), 1);
    if (width <= 2 || height <= 2) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);

    // Offset slightly right on wider panels so hero copy stays ultra readable.
    rootGroup.position.x = width > 560 ? 1.85 : 0.4;
    rootGroup.position.y = width > 560 ? 0.05 : -0.15;
    const scale = width > 680 ? 1.0 : width > 460 ? 0.86 : 0.72;
    rootGroup.scale.setScalar(scale);
  }

  resize();

  // Subtle damped mouse parallax
  const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent) => {
    const rect = heroSection.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointer.targetX = Math.max(-1, Math.min(1, nx));
    pointer.targetY = Math.max(-1, Math.min(1, ny));
  };
  previewPanel.addEventListener('pointermove', onPointerMove, { passive: true });

  // Fade canvas in gently after first frame
  requestAnimationFrame(() => container.classList.add('is-ready'));

  let isVisible = true;
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  function canRun(): boolean {
    const mode = document.getElementById('vscode-window')?.getAttribute('data-view-mode');
    return isVisible && !document.hidden && mode !== 'code' && isHero3DEnabled();
  }

  function renderFrame(now: number): void {
    rafId = 0;
    if (!canRun()) return;

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    // Smooth parallax easing
    pointer.x += (pointer.targetX - pointer.x) * 0.045;
    pointer.y += (pointer.targetY - pointer.y) * 0.045;

    outerMesh.rotation.y = elapsed * 0.14 + pointer.x * 0.45;
    outerMesh.rotation.x = elapsed * 0.09 + pointer.y * 0.3;

    innerMesh.rotation.y = -elapsed * 0.24 - pointer.x * 0.3;
    innerMesh.rotation.z = elapsed * 0.12;

    ringMesh.rotation.z = elapsed * 0.08 + pointer.x * 0.2;
    ringMesh.rotation.x = Math.PI * 0.36 + pointer.y * 0.25;

    particles.rotation.y = -elapsed * 0.05 + pointer.x * 0.18;
    particles.rotation.x = pointer.y * 0.12;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderFrame);
  }

  function ensureRunning(): void {
    if (rafId === 0 && canRun()) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  const ro = new ResizeObserver(() => {
    resize();
    ensureRunning();
  });
  ro.observe(container);

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries.some((entry) => entry.isIntersecting);
      ensureRunning();
    },
    { root: previewPanel, threshold: 0.02 }
  );
  io.observe(heroSection);

  const themeObserver = new MutationObserver(() => {
    applyThemeColors();
    if (!rafId && canRun()) renderer.render(scene, camera);
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });

  const windowEl = document.getElementById('vscode-window');
  const modeObserver = new MutationObserver(() => {
    resize();
    ensureRunning();
  });
  if (windowEl) {
    modeObserver.observe(windowEl, {
      attributes: true,
      attributeFilter: ['data-view-mode'],
    });
  }

  const onVisibility = () => ensureRunning();
  const onHero3DChange = () => ensureRunning();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('portfolio:hero3d-change', onHero3DChange);

  const dispose = () => {
    if (rafId) cancelAnimationFrame(rafId);
    ro.disconnect();
    io.disconnect();
    themeObserver.disconnect();
    modeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('portfolio:hero3d-change', onHero3DChange);
    previewPanel.removeEventListener('pointermove', onPointerMove);
    outerGeo.dispose();
    outerWireGeo.dispose();
    outerMat.dispose();
    innerGeo.dispose();
    innerMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    particleGeo.dispose();
    particleMat.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  window.addEventListener('pagehide', dispose, { once: true });

  ensureRunning();
}
