/**
 * scene3d.js — Three.js Desk Scene with first-person look
 *
 * Controls:
 *   Left-click + drag  → look around (yaw / pitch in place)
 *   Scroll wheel       → dolly forward / backward
 *
 * Exposes:
 *   window.updateSceneTexture(url)  — swaps the monitor image texture
 */
(function () {
  "use strict";

  if (typeof THREE === "undefined") {
    console.error("[scene3d] THREE not loaded.");
    return;
  }

  var container = document.getElementById("ar-right-panel");
  var canvas = document.getElementById("three-canvas");
  if (!container || !canvas) return;

  // Defer until flexbox layout dimensions are computed
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { init(); });
  });

  /* ════════════════════════════════════════════════════════════════
     INIT
     ════════════════════════════════════════════════════════════════ */
  function init() {
    var W = container.clientWidth || window.innerWidth / 2;
    var H = container.clientHeight || window.innerHeight;

    /* ── Scene ──────────────────────────────────────────────────── */
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.09);

    /* ── Camera — seated eye level ──────────────────────────────── */
    var camera = new THREE.PerspectiveCamera(52, W / H, 0.05, 30);
    /* Start position and look-at angles */
    var camPos = new THREE.Vector3(0, 1.60, 2.05);
    camera.position.copy(camPos);

    /* Euler angles for first-person look (yaw = horizontal, pitch = vertical) */
    var yaw = 0;          // radians, left-right
    var pitch = -0.25;       // radians, slight downward tilt toward desk

    applyLook(camera, yaw, pitch);

    /* ── Renderer ───────────────────────────────────────────────── */
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(W, H, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    /* ── Lighting ───────────────────────────────────────────────── */
    scene.add(new THREE.AmbientLight(0x1c2445, 4.5));

    var keyLight = new THREE.DirectionalLight(0xfff0d5, 2.2);
    keyLight.position.set(-1.8, 4.5, 3.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.001;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    scene.add(keyLight);

    var screenGlow = new THREE.PointLight(0x5aadff, 2.2, 3.8);
    screenGlow.position.set(0, 1.28, -0.25);
    scene.add(screenGlow);

    var rimLight = new THREE.DirectionalLight(0x1a3080, 0.45);
    rimLight.position.set(2.5, 3.0, -2.5);
    scene.add(rimLight);

    var ledGlow = new THREE.PointLight(0x0826b0, 0.7, 4.0);
    ledGlow.position.set(0, 2.05, -2.85);
    scene.add(ledGlow);

    /* ── Materials ──────────────────────────────────────────────── */
    var mDesk = new THREE.MeshStandardMaterial({ color: 0x1c0e07, roughness: 0.88, metalness: 0.06 });
    var mMon = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.30, metalness: 0.75 });
    var mFloor = new THREE.MeshStandardMaterial({ color: 0x0b0d18, roughness: 0.96 });
    var mWall = new THREE.MeshStandardMaterial({ color: 0x0c0e1c, roughness: 1.0 });
    var mKb = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.80, metalness: 0.18 });
    var mMug = new THREE.MeshStandardMaterial({ color: 0x1a2235, roughness: 0.50, metalness: 0.12 });

    /* Helper */
    function add(geo, mat, px, py, pz, cast, recv) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      if (cast) m.castShadow = true;
      if (recv) m.receiveShadow = true;
      scene.add(m);
      return m;
    }

    /* ── Floor ──────────────────────────────────────────────────── */
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), mFloor);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    /* ── Back wall ──────────────────────────────────────────────── */
    add(new THREE.PlaneGeometry(10, 6.5), mWall, 0, 3.25, -3.0, false, false);

    /* Wall LED strip */
    var mStrip = new THREE.MeshStandardMaterial({
      color: 0x050e45, emissive: new THREE.Color(0x020720)
    });
    add(new THREE.BoxGeometry(3.8, 0.018, 0.018), mStrip, 0, 1.98, -2.95, false, false);

    /* ── Desk ───────────────────────────────────────────────────── */
    add(new THREE.BoxGeometry(2.70, 0.055, 1.32), mDesk, 0, 0.775, -0.05, true, true);

    var legG = new THREE.BoxGeometry(0.068, 0.775, 0.068);
    [[-1.24, -0.62], [-1.24, 0.58], [1.24, -0.62], [1.24, 0.58]].forEach(function (p) {
      add(legG, mDesk, p[0], 0.388, p[1], true, false);
    });

    /* ── Monitor stand ──────────────────────────────────────────── */
    add(new THREE.BoxGeometry(0.40, 0.022, 0.23), mMon, 0, 0.802, -0.28, false, true);
    add(new THREE.BoxGeometry(0.044, 0.30, 0.044), mMon, 0, 0.952, -0.38, true, false);
    add(new THREE.BoxGeometry(0.14, 0.035, 0.085), mMon, 0, 1.10, -0.46, false, false);

    /* ── Monitor body ───────────────────────────────────────────── */
    add(new THREE.BoxGeometry(1.22, 0.73, 0.068), mMon, 0, 1.30, -0.245, true, true);

    /* ── Monitor screen ─────────────────────────────────────────── */
    var SW = 1.12, SH = 0.645, SZ = -0.208;
    var sGeom = new THREE.PlaneGeometry(SW, SH);
    var screenMat = new THREE.MeshBasicMaterial({ color: 0x020609 });
    var screenMesh = add(sGeom, screenMat, 0, 1.30, SZ, false, false);

    var texLoader = new THREE.TextureLoader();

    function loadTexture(url, callback) {
      texLoader.load(url,
        function (tex) {
          tex.encoding = THREE.sRGBEncoding;
          callback(tex);
        },
        undefined,
        function (err) { console.warn("[scene3d] texture error:", err); }
      );
    }

    /* Load initial food image */
    if (window.FOOD_IMAGE_URL) {
      loadTexture(window.FOOD_IMAGE_URL, function (tex) {
        screenMesh.material = new THREE.MeshBasicMaterial({ map: tex });
        screenGlow.intensity = 2.8;
      });
    }

    /* Expose texture-swap function for app.js to call on trial change */
    window.updateSceneTexture = function (url) {
      loadTexture(url, function (tex) {
        var oldMat = screenMesh.material;
        screenMesh.material = new THREE.MeshBasicMaterial({ map: tex });
        if (oldMat && oldMat.map) oldMat.map.dispose();
        if (oldMat) oldMat.dispose();
      });
    };

    /* ── Keyboard ───────────────────────────────────────────────── */
    add(new THREE.BoxGeometry(0.76, 0.018, 0.260), mKb, 0, 0.805, 0.34, false, true);
    var mRow = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.84 });
    for (var r = 0; r < 4; r++) {
      add(new THREE.BoxGeometry(0.70, 0.006, 0.038), mRow, 0, 0.817, 0.22 + r * 0.048, false, false);
    }

    /* ── Mouse ──────────────────────────────────────────────────── */
    add(new THREE.BoxGeometry(0.085, 0.028, 0.135),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.55, metalness: 0.30 }),
      0.53, 0.810, 0.28, false, false);

    /* ── Coffee mug ─────────────────────────────────────────────── */
    add(new THREE.CylinderGeometry(0.042, 0.036, 0.10, 18), mMug, -0.86, 0.852, 0.08, true, false);
    var liq = new THREE.Mesh(
      new THREE.CircleGeometry(0.035, 18),
      new THREE.MeshStandardMaterial({ color: 0x2a1600, roughness: 0.12 })
    );
    liq.rotation.x = -Math.PI / 2;
    liq.position.set(-0.86, 0.903, 0.08);
    scene.add(liq);

    /* ── Notepad ────────────────────────────────────────────────── */
    add(new THREE.BoxGeometry(0.22, 0.002, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x1e1e2c, roughness: 0.93 }),
      0.72, 0.803, -0.05, false, false);

    /* ════════════════════════════════════════════════════════════
       FIRST-PERSON MOUSE LOOK
       Left-click drag → yaw/pitch camera in place
       Scroll          → dolly forward/backward along view direction
       ════════════════════════════════════════════════════════════ */
    var isDragging = false;
    var lastX = 0, lastY = 0;
    var SENSITIVITY = 0.003;
    var PITCH_MIN = -Math.PI * 0.45;  // look up limit
    var PITCH_MAX = Math.PI * 0.20;  // look down limit

    canvas.addEventListener("mousedown", function (e) {
      if (e.button === 0) {
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = "grabbing";
      }
    });

    window.addEventListener("mousemove", function (e) {
      if (!isDragging) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      yaw -= dx * SENSITIVITY;
      pitch -= dy * SENSITIVITY;
      pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch));
      applyLook(camera, yaw, pitch);
    });

    window.addEventListener("mouseup", function (e) {
      if (e.button === 0) {
        isDragging = false;
        canvas.style.cursor = "grab";
      }
    });

    /* Scroll to dolly */
    canvas.addEventListener("wheel", function (e) {
      e.preventDefault();
      var dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      var step = (e.deltaY > 0 ? -0.12 : 0.12);
      camera.position.addScaledVector(dir, step);
      /* Clamp distance along the original view axis (z) */
      camera.position.z = Math.max(0.4, Math.min(3.5, camera.position.z));
    }, { passive: false });

    canvas.style.cursor = "grab";

    /* ── Render loop ────────────────────────────────────────────── */
    var running = true;

    function animate() {
      if (!running) return;
      requestAnimationFrame(animate);
      renderer.render(scene, camera);
    }
    animate();

    /* ── Resize ─────────────────────────────────────────────────── */
    window.addEventListener("resize", function () {
      var w = container.clientWidth;
      var h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });

    window.addEventListener("beforeunload", function () {
      running = false;
      renderer.dispose();
    });
  } // end init()

  /* ── Apply yaw + pitch to camera as a first-person rotation ──── */
  function applyLook(camera, yaw, pitch) {
    var qYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0), yaw);
    var qPitch = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0), pitch);
    camera.quaternion.copy(qYaw).multiply(qPitch);
  }

})();
