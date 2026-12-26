import type * as THREE_NS from "three";
import type { AiraAction, AiraMood } from "../../stores/airaStore";

export type ThreeModule = typeof THREE_NS;

export interface AiraRigController {
  root: THREE_NS.Group;
  update: (dt: number, elapsed: number, state: AiraRenderState) => void;
  triggerAction: (action: AiraAction) => void;
  setPointer: (nx: number, ny: number) => void;
  dispose: () => void;
}

export interface AiraRenderState {
  mood: AiraMood;
  speaking: boolean;
  reducedMotion?: boolean;
}

const BRAND_COLORS = {
  red: 0xff223e,
  redDeep: 0xd91632,
  cyan: 0x29ccfd,
  cyanDeep: 0x169bd7,
  green: 0x62e22b,
  gold: 0xffc943,
  amber: 0xf59e0b,
  cream: 0xfbe8d3,
  pink: 0xff5a7a,
  mouthDark: 0x230d18,
  ink: 0x0b1024,
  purple: 0x7c5cff,
  white: 0xffffff,
};

const MOOD_RING_COLORS: Record<AiraMood, number> = {
  idle: 0x29ccfd,
  excited: 0x8b5cf6,
  celebrate: 0xffc943,
  dance: 0x62e22b,
  hungry: 0xf59e0b,
  sleepy: 0x64748b,
};

interface SplashParticle {
  mesh: THREE_NS.Mesh;
  baseAngle: number;
  baseRadius: number;
  baseY: number;
  speed: number;
  bobOffset: number;
  burstVel: THREE_NS.Vector3;
  burstLife: number;
}

function addOutline(
  THREE: ThreeModule,
  mesh: THREE_NS.Mesh,
  thickness = 1.055
): THREE_NS.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: BRAND_COLORS.ink,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(thickness);
  outline.renderOrder = -1;
  mesh.add(outline);
  return outline;
}

function makeFeatherGeometry(
  THREE: ThreeModule,
  length: number,
  width: number,
  curveAmount = 0.12
): THREE_NS.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, 16, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Taper toward tip (+y) and flatten along z
    const t = y + 0.5; // 0 at base, 1 at tip
    const taper = Math.sin(Math.min(1, Math.max(0.05, t)) * Math.PI * 0.88);
    const nx = x * width * (0.45 + 0.75 * taper);
    const ny = t * length;
    const nz = z * width * 0.24 + Math.pow(t, 1.8) * curveAmount;

    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeCurvedBeakGeometry(
  THREE: ThreeModule,
  length: number,
  radius: number,
  hookDrop: number
): THREE_NS.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, length, 24, 14);
  geo.rotateX(Math.PI / 2); // Point forward along +Z
  geo.translate(0, 0, length * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, z / length));

    // Gently widen base, round top ridge, hook tip down
    const arch = Math.sin(t * Math.PI) * radius * 0.22;
    const drop = Math.pow(t, 2.0) * hookDrop;
    y = y * (1 - t * 0.2) + arch - drop;
    const nx = x * (1.06 - t * 0.18);

    pos.setXYZ(i, nx, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBodyProfileGeometry(THREE: ThreeModule): THREE_NS.BufferGeometry {
  const pts: THREE_NS.Vector2[] = [
    new THREE.Vector2(0.001, -0.78),
    new THREE.Vector2(0.26, -0.72),
    new THREE.Vector2(0.49, -0.48),
    new THREE.Vector2(0.58, -0.14),
    new THREE.Vector2(0.54, 0.24),
    new THREE.Vector2(0.42, 0.52),
    new THREE.Vector2(0.001, 0.58),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

function makeDropletGeometry(THREE: ThreeModule): THREE_NS.BufferGeometry {
  const pts: THREE_NS.Vector2[] = [
    new THREE.Vector2(0.001, -0.11),
    new THREE.Vector2(0.065, -0.06),
    new THREE.Vector2(0.075, 0.0),
    new THREE.Vector2(0.042, 0.07),
    new THREE.Vector2(0.001, 0.14),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

export function createAiraRig(THREE: ThreeModule): AiraRigController {
  const root = new THREE.Group();
  const rigGroup = new THREE.Group();
  root.add(rigGroup);

  // Materials (vibrant stylized clay/toon-PBR look matching Aira logo)
  const matRed = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.red,
    roughness: 0.36,
    metalness: 0.05,
  });
  const matRedDeep = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.redDeep,
    roughness: 0.42,
    metalness: 0.05,
  });
  const matCyan = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.cyan,
    roughness: 0.34,
    metalness: 0.06,
  });
  const matCyanDeep = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.cyanDeep,
    roughness: 0.38,
    metalness: 0.08,
  });
  const matGreen = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.green,
    roughness: 0.36,
    metalness: 0.05,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.gold,
    roughness: 0.28,
    metalness: 0.1,
  });
  const matAmber = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.amber,
    roughness: 0.34,
    metalness: 0.08,
  });
  const matCream = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.cream,
    roughness: 0.48,
    metalness: 0.02,
  });
  const matBlush = new THREE.MeshStandardMaterial({
    color: 0xff8f80,
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
  });
  const matPink = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.pink,
    roughness: 0.32,
    metalness: 0.04,
  });
  const matMouth = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.mouthDark,
    roughness: 0.8,
  });
  const matEyeWhite = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.white,
    roughness: 0.18,
    emissive: 0x111827,
    emissiveIntensity: 0.12,
  });
  const matIris = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.cyan,
    roughness: 0.15,
    emissive: BRAND_COLORS.cyan,
    emissiveIntensity: 0.25,
  });
  const matPupil = new THREE.MeshStandardMaterial({
    color: BRAND_COLORS.ink,
    roughness: 0.08,
  });
  const matHighlight = new THREE.MeshBasicMaterial({
    color: BRAND_COLORS.white,
  });

  // ── 1. Plump Sky-Blue Torso ──────────────────────────────────────────────────
  const bodyGroup = new THREE.Group();
  rigGroup.add(bodyGroup);

  const torsoGeo = makeBodyProfileGeometry(THREE);
  const torsoMesh = new THREE.Mesh(torsoGeo, matCyan);
  torsoMesh.scale.set(1.02, 1.0, 0.94);
  torsoMesh.position.set(0, -0.2, 0);
  torsoMesh.castShadow = true;
  addOutline(THREE, torsoMesh, 1.045);
  bodyGroup.add(torsoMesh);

  // Subtle lighter belly highlight patch
  const bellyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 24, 20),
    matCyan
  );
  bellyMesh.scale.set(0.95, 1.15, 0.65);
  bellyMesh.position.set(0, -0.28, 0.26);
  bodyGroup.add(bellyMesh);

  // Scalloped crimson chest ruff / collar (signature Aira collar)
  const collarGroup = new THREE.Group();
  collarGroup.position.set(0, 0.22, 0.04);
  bodyGroup.add(collarGroup);

  const ruffCount = 8;
  const ruffGeo = new THREE.SphereGeometry(0.16, 16, 14);
  for (let i = 0; i < ruffCount; i++) {
    const angle = (i / ruffCount) * Math.PI * 2;
    const petal = new THREE.Mesh(ruffGeo, i % 2 === 0 ? matRed : matRedDeep);
    petal.scale.set(1.05, 1.28, 0.85);
    petal.position.set(
      Math.sin(angle) * 0.36,
      -0.02 + Math.cos(angle) * 0.03,
      Math.cos(angle) * 0.34
    );
    petal.rotation.x = 0.25;
    addOutline(THREE, petal, 1.07);
    collarGroup.add(petal);
  }

  // ── 2. Head, Crest, Facial Mask, Eyes & Articulated Beak ─────────────────────
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.05);
  rigGroup.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.58, 32, 26), matRed);
  headMesh.scale.set(1.02, 0.97, 1.04);
  headMesh.castShadow = true;
  addOutline(THREE, headMesh, 1.045);
  headGroup.add(headMesh);

  // Sweeping 3-feather red head crest (visible from front & 3/4)
  const crestConfigs = [
    { len: 0.52, wid: 0.23, rotX: -0.68, rotZ: 0.28, x: -0.06, y: 0.45, z: -0.06 },
    { len: 0.46, wid: 0.20, rotX: -0.92, rotZ: 0.08, x: -0.02, y: 0.38, z: -0.20 },
    { len: 0.38, wid: 0.17, rotX: -1.16, rotZ: -0.14, x: 0.04, y: 0.28, z: -0.30 },
  ];
  for (const cfg of crestConfigs) {
    const crestGeo = makeFeatherGeometry(THREE, cfg.len, cfg.wid, 0.08);
    const crest = new THREE.Mesh(crestGeo, matRed);
    crest.position.set(cfg.x, cfg.y, cfg.z);
    crest.rotation.set(cfg.rotX, 0, cfg.rotZ);
    addOutline(THREE, crest, 1.08);
    headGroup.add(crest);
  }

  // Cream facial cheek patches + face bridge (positioned cleanly on front face surface like 2D logo)
  const cheekGeo = new THREE.SphereGeometry(0.32, 24, 20);
  const blushGeo = new THREE.SphereGeometry(0.095, 16, 12);
  const smileCreaseGeo = new THREE.TorusGeometry(0.062, 0.011, 8, 16, Math.PI * 0.52);
  const matInkBasic = new THREE.MeshBasicMaterial({ color: BRAND_COLORS.ink });
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, matCream);
    cheek.scale.set(0.92, 0.96, 0.68);
    cheek.position.set(side * 0.21, -0.09, 0.365);
    cheek.rotation.y = side * 0.36;
    headGroup.add(cheek);

    // Warm rosy cheek blush for a bright, cheerful smile
    const blush = new THREE.Mesh(blushGeo, matBlush);
    blush.scale.set(1.08, 0.58, 0.25);
    blush.position.set(side * 0.305, -0.115, 0.495);
    blush.rotation.y = side * 0.48;
    headGroup.add(blush);

    // Upward-curving corner smile crease matching the 2D Aira grin
    const smileCrease = new THREE.Mesh(smileCreaseGeo, matInkBasic);
    smileCrease.position.set(side * 0.195, -0.098, 0.528);
    smileCrease.rotation.y = side * 0.38;
    smileCrease.rotation.z = side > 0 ? -Math.PI * 0.44 : Math.PI * 0.92;
    headGroup.add(smileCrease);
  }
  const chinPatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 20, 16),
    matCream
  );
  chinPatch.scale.set(1.05, 0.78, 0.68);
  chinPatch.position.set(0, -0.23, 0.355);
  headGroup.add(chinPatch);

  // Big Expressive Eyes (left & right with clean blinking eyelids & happy arched brows)
  const eyelids: THREE_NS.Mesh[] = [];
  const eyeGroups: THREE_NS.Group[] = [];
  const pupilGroups: THREE_NS.Group[] = [];
  const brows: Array<{ mesh: THREE_NS.Mesh; side: -1 | 1; baseZ: number }> = [];

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.24, 0.11, 0.49);
    eyeGroup.rotation.y = side * 0.34;
    headGroup.add(eyeGroup);
    eyeGroups.push(eyeGroup);

    // Dark ink border ring
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.145, 0.022, 12, 28),
      matInkBasic
    );
    rim.position.z = 0.02;
    eyeGroup.add(rim);

    // Sclera
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.144, 24, 20),
      matEyeWhite
    );
    sclera.scale.set(1, 1.08, 0.58);
    eyeGroup.add(sclera);

    // Iris + pupil container (moves subtly when tracking cursor)
    const pupilWrap = new THREE.Group();
    pupilWrap.position.set(0, 0, 0.084);
    eyeGroup.add(pupilWrap);
    pupilGroups.push(pupilWrap);

    const iris = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.098, 0.024, 24),
      matIris
    );
    iris.rotation.x = Math.PI / 2;
    pupilWrap.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.064, 0.03, 22),
      matPupil
    );
    pupil.rotation.x = Math.PI / 2;
    pupil.position.z = 0.006;
    pupilWrap.add(pupil);

    // Two glossy anime catchlights matching logo
    const glintMain = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 10),
      matHighlight
    );
    glintMain.position.set(-0.028 * side, 0.032, 0.026);
    pupilWrap.add(glintMain);

    const glintSmall = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 10, 8),
      matHighlight
    );
    glintSmall.position.set(0.026 * side, -0.022, 0.026);
    pupilWrap.add(glintSmall);

    // Upper blinking eyelid cap (hidden when fully open so eyes stay 100% bright)
    const lidGeo = new THREE.SphereGeometry(
      0.156,
      20,
      14,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.52
    );
    const lid = new THREE.Mesh(lidGeo, matRed);
    lid.scale.set(1.04, 1.08, 0.68);
    lid.rotation.x = -Math.PI * 0.72;
    lid.visible = false;
    eyeGroup.add(lid);
    eyelids.push(lid);

    // Cheerful symmetrical curved eyebrow arch centered cleanly above each eye
    const brow = new THREE.Mesh(
      new THREE.TorusGeometry(0.116, 0.015, 10, 22, Math.PI * 0.56),
      matInkBasic
    );
    const baseZ = Math.PI * 0.22;
    brow.position.set(0, 0.102, 0.036);
    brow.rotation.z = baseZ;
    eyeGroup.add(brow);
    brows.push({ mesh: brow, side, baseZ });
  }

  // Chunky Golden Curved Parrot Beak + Articulated Lower Jaw + Pink Tongue
  const beakGroup = new THREE.Group();
  beakGroup.position.set(0, -0.08, 0.5);
  headGroup.add(beakGroup);

  const upperBeakGeo = makeCurvedBeakGeometry(THREE, 0.56, 0.22, 0.19);
  const upperBeak = new THREE.Mesh(upperBeakGeo, matGold);
  upperBeak.position.set(0, 0.05, -0.04);
  upperBeak.castShadow = true;
  addOutline(THREE, upperBeak, 1.06);
  beakGroup.add(upperBeak);

  // Subtle white glossy highlights on beak (matching the 2 comic dots on Aira's beak!)
  const beakShine1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    matHighlight
  );
  beakShine1.scale.set(1.3, 0.75, 0.7);
  beakShine1.position.set(-0.04, 0.175, 0.15);
  beakGroup.add(beakShine1);

  const beakShine2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.021, 10, 8),
    matHighlight
  );
  beakShine2.position.set(-0.085, 0.15, 0.08);
  beakGroup.add(beakShine2);

  // Mouth cavity backing (wide cheerful smile rather than tall O)
  const mouthCavity = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 16, 12),
    matMouth
  );
  mouthCavity.scale.set(1.06, 0.54, 0.85);
  mouthCavity.position.set(0, -0.02, 0.065);
  beakGroup.add(mouthCavity);

  // Lower mandible pivot (opens when talking/smiling/celebrating)
  const lowerBeakPivot = new THREE.Group();
  lowerBeakPivot.position.set(0, -0.035, 0.035);
  beakGroup.add(lowerBeakPivot);

  const lowerBeakGeo = makeCurvedBeakGeometry(THREE, 0.34, 0.15, 0.02);
  const lowerBeak = new THREE.Mesh(lowerBeakGeo, matAmber);
  lowerBeak.rotation.x = 0.22;
  lowerBeak.scale.set(0.96, 0.62, 1.0);
  addOutline(THREE, lowerBeak, 1.07);
  lowerBeakPivot.add(lowerBeak);

  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 14, 12),
    matPink
  );
  tongue.scale.set(0.98, 0.46, 1.32);
  tongue.position.set(0, 0.028, 0.13);
  lowerBeakPivot.add(tongue);

  // ── 3. Articulated 3-Color Layered Wings ──────────────────────────────────────
  function buildWing(side: -1 | 1): THREE_NS.Group {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.5, 0.04, -0.02);

    // Shoulder joint cover
    const shoulder = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 14),
      matCyan
    );
    shoulder.scale.set(0.9, 0.9, 1.1);
    addOutline(THREE, shoulder, 1.06);
    pivot.add(shoulder);

    // Three layered feather fans: Top Cyan -> Mid Green -> Bottom Gold
    const tiers = [
      {
        mat: matCyan,
        feathers: [
          { len: 0.96, wid: 0.29, rz: -1.12, ry: 0.18, y: 0.08, z: 0.02 },
          { len: 0.82, wid: 0.26, rz: -1.38, ry: 0.14, y: 0.02, z: -0.03 },
          { len: 0.66, wid: 0.22, rz: -1.65, ry: 0.08, y: -0.05, z: -0.07 },
        ],
      },
      {
        mat: matGreen,
        feathers: [
          { len: 0.86, wid: 0.25, rz: -1.32, ry: 0.1, y: -0.04, z: -0.09 },
          { len: 0.74, wid: 0.23, rz: -1.58, ry: 0.06, y: -0.1, z: -0.13 },
          { len: 0.58, wid: 0.2, rz: -1.84, ry: 0.02, y: -0.15, z: -0.16 },
        ],
      },
      {
        mat: matGold,
        feathers: [
          { len: 0.78, wid: 0.22, rz: -1.48, ry: 0.03, y: -0.1, z: -0.17 },
          { len: 0.64, wid: 0.19, rz: -1.75, ry: -0.02, y: -0.16, z: -0.2 },
        ],
      },
    ];

    for (const tier of tiers) {
      for (const f of tier.feathers) {
        const geo = makeFeatherGeometry(THREE, f.len, f.wid, 0.09);
        const mesh = new THREE.Mesh(geo, tier.mat);
        mesh.position.set(side * 0.08, f.y, f.z);
        mesh.rotation.set(0.08, side * f.ry, side * f.rz);
        mesh.castShadow = true;
        addOutline(THREE, mesh, 1.06);
        pivot.add(mesh);
      }
    }

    return pivot;
  }

  const leftWingPivot = buildWing(-1);
  const rightWingPivot = buildWing(1);
  bodyGroup.add(leftWingPivot);
  bodyGroup.add(rightWingPivot);

  // ── 4. Fanned 3-Color Tail (Cyan, Crimson Red, Lime Green) ───────────────────
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.66, -0.26);
  bodyGroup.add(tailGroup);

  const tailConfigs = [
    { mat: matCyan, len: 0.86, wid: 0.24, rx: -2.18, rz: -0.34, x: -0.16, y: 0.04 },
    { mat: matRed, len: 1.05, wid: 0.26, rx: -2.32, rz: 0.0, x: 0.0, y: 0.0 },
    { mat: matGreen, len: 0.88, wid: 0.23, rx: -2.24, rz: 0.34, x: 0.15, y: -0.04 },
  ];
  for (const t of tailConfigs) {
    const geo = makeFeatherGeometry(THREE, t.len, t.wid, 0.12);
    const mesh = new THREE.Mesh(geo, t.mat);
    mesh.position.set(t.x, t.y, 0);
    mesh.rotation.set(t.rx, 0, t.rz);
    addOutline(THREE, mesh, 1.065);
    tailGroup.add(mesh);
  }

  // ── 5. Cute Golden-Orange 3-Toed Parrot Feet ─────────────────────────────────
  function buildFoot(side: -1 | 1): THREE_NS.Group {
    const footPivot = new THREE.Group();
    footPivot.position.set(side * 0.24, -0.7, 0.24);

    // Ankle cuff
    const ankle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.085, 0.16, 14),
      matAmber
    );
    ankle.rotation.x = 0.55;
    addOutline(THREE, ankle, 1.08);
    footPivot.add(ankle);

    // Palm pad
    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 14, 12),
      matGold
    );
    palm.position.set(0, -0.06, 0.09);
    palm.scale.set(1.2, 0.72, 1.0);
    addOutline(THREE, palm, 1.08);
    footPivot.add(palm);

    // 3 cute splayed front toes
    const toeAngles = [-0.38, 0, 0.38];
    for (const ang of toeAngles) {
      const toe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.038, 0.11, 6, 10),
        matGold
      );
      toe.position.set(Math.sin(ang) * 0.1, -0.05, 0.16 + Math.cos(ang) * 0.04);
      toe.rotation.set(Math.PI / 2 - 0.35, 0, -ang);
      addOutline(THREE, toe, 1.1);
      footPivot.add(toe);
    }

    return footPivot;
  }

  const leftFootGroup = buildFoot(-1);
  const rightFootGroup = buildFoot(1);
  bodyGroup.add(leftFootGroup);
  bodyGroup.add(rightFootGroup);

  // ── 6. Floating Color Splash Droplets + PoAIW Holographic Ring ───────────────
  const splashGroup = new THREE.Group();
  root.add(splashGroup);

  const dropGeo = makeDropletGeometry(THREE);
  const splashColors = [
    BRAND_COLORS.red,
    BRAND_COLORS.cyan,
    BRAND_COLORS.green,
    BRAND_COLORS.gold,
  ];
  const splashMats = splashColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.22,
        metalness: 0.1,
        emissive: c,
        emissiveIntensity: 0.22,
      })
  );

  const splashes: SplashParticle[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = splashMats[i % splashMats.length];
    const mesh = new THREE.Mesh(dropGeo, mat);
    // Keep splash droplets framing Aira's sides & lower arc (never crossing her face)
    const side = i % 2 === 0 ? 1 : -1;
    const spreadAngle = side * (0.55 + ((i * 0.31) % 1.15)) + (i % 3 === 0 ? Math.PI : 0);
    const radius = 1.48 + (i % 3) * 0.24;
    const baseY = -0.68 + ((i * 0.24) % 1.05);
    const scale = 0.56 + (i % 4) * 0.14;
    mesh.scale.setScalar(scale);
    mesh.rotation.z = spreadAngle + Math.PI / 2;
    splashGroup.add(mesh);

    splashes.push({
      mesh,
      baseAngle: spreadAngle,
      baseRadius: radius,
      baseY,
      speed: 0.25 + (i % 3) * 0.1,
      bobOffset: i * 0.9,
      burstVel: new THREE.Vector3(),
      burstLife: 0,
    });
  }

  // PoAIW Holo Ring beneath Aira
  const ringMat = new THREE.MeshBasicMaterial({
    color: BRAND_COLORS.cyan,
    transparent: true,
    opacity: 0.42,
  });
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.022, 12, 64),
    ringMat
  );
  holoRing.rotation.x = Math.PI / 2;
  holoRing.position.y = -1.28;
  root.add(holoRing);

  const innerRingMat = new THREE.MeshBasicMaterial({
    color: BRAND_COLORS.purple,
    transparent: true,
    opacity: 0.28,
  });
  const innerHoloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.015, 10, 48),
    innerRingMat
  );
  innerHoloRing.rotation.x = Math.PI / 2;
  innerHoloRing.position.y = -1.3;
  root.add(innerHoloRing);

  // ── 7. Animation & Pointer State ─────────────────────────────────────────────
  let pointerX = 0;
  let pointerY = 0;
  let blinkTimer = 2.4;
  let blinkAmount = 0;
  let activeAction: AiraAction | null = null;
  let actionTime = 0;
  const actionDurations: Record<AiraAction, number> = {
    squawk: 0.75,
    flap: 1.0,
    roll: 0.95,
    dance: 2.8,
    celebrate: 2.2,
  };

  const targetRingColor = new THREE.Color(MOOD_RING_COLORS.idle);

  function burstSplashes(power = 1.0) {
    for (const p of splashes) {
      const dir = new THREE.Vector3(
        Math.cos(p.baseAngle),
        (Math.random() - 0.2) * 0.9,
        Math.sin(p.baseAngle)
      ).normalize();
      p.burstVel.copy(dir.multiplyScalar((1.6 + Math.random() * 1.1) * power));
      p.burstLife = 0.85;
    }
  }

  function triggerAction(action: AiraAction) {
    activeAction = action;
    actionTime = 0;
    if (action === "roll" || action === "celebrate" || action === "flap") {
      burstSplashes(action === "celebrate" ? 1.35 : 1.0);
    }
  }

  function setPointer(nx: number, ny: number) {
    pointerX = Math.max(-1, Math.min(1, nx));
    pointerY = Math.max(-1, Math.min(1, ny));
  }

  function update(dt: number, elapsed: number, state: AiraRenderState) {
    const safeDt = Math.min(dt, 0.05);
    const motionScale = state.reducedMotion ? 0.18 : 1.0;

    // Blink logic
    blinkTimer -= safeDt;
    if (blinkTimer <= 0) {
      blinkTimer = 2.2 + Math.random() * 2.8;
      blinkAmount = 1.0;
    }
    blinkAmount = Math.max(0, blinkAmount - safeDt * 7.5);

    // Active one-shot action progression
    let actionProgress = 0;
    if (activeAction) {
      actionTime += safeDt;
      const dur = actionDurations[activeAction];
      if (actionTime >= dur) {
        activeAction = null;
        actionTime = 0;
      } else {
        actionProgress = actionTime / dur;
      }
    }

    const mood = state.mood;
    const isDancing = mood === "dance" || activeAction === "dance";
    const isCelebrating = mood === "celebrate" || activeAction === "celebrate";
    const isRolling = activeAction === "roll";
    const isFlapping = activeAction === "flap";
    const isSquawking = activeAction === "squawk" || state.speaking;

    // Speed & amplitude by mood
    let hoverFreq = 2.3;
    let hoverAmp = 0.09;
    let wingFreq = 5.4;
    let wingAmp = 0.34;

    if (mood === "excited" || isCelebrating) {
      hoverFreq = 3.4;
      hoverAmp = 0.13;
      wingFreq = 9.0;
      wingAmp = 0.52;
    } else if (mood === "hungry") {
      hoverFreq = 1.8;
      hoverAmp = 0.05;
      wingFreq = 3.8;
      wingAmp = 0.22;
    } else if (mood === "sleepy") {
      hoverFreq = 1.1;
      hoverAmp = 0.04;
      wingFreq = 1.6;
      wingAmp = 0.09;
    }

    if (isFlapping || isCelebrating) {
      wingFreq = 13.5;
      wingAmp = 0.72;
    }

    // Main float & orientation
    const floatY = Math.sin(elapsed * hoverFreq) * hoverAmp * motionScale;
    rigGroup.position.y = floatY;

    let targetRotX = mood === "sleepy" ? 0.1 : -0.03;
    let targetRotY = pointerX * 0.28 * motionScale;
    let targetRotZ = Math.sin(elapsed * 1.4) * 0.04 * motionScale;

    if (isDancing) {
      // Classic Party Parrot rhythmic head/body circle bob!
      const partyPhase = elapsed * 10.5;
      rigGroup.position.x = Math.sin(partyPhase) * 0.11 * motionScale;
      rigGroup.position.y += Math.abs(Math.cos(partyPhase)) * 0.08 * motionScale;
      targetRotZ = Math.sin(partyPhase) * 0.22 * motionScale;
      targetRotY += Math.cos(partyPhase) * 0.26 * motionScale;
    } else {
      rigGroup.position.x = THREE.MathUtils.lerp(rigGroup.position.x, 0, safeDt * 6);
    }

    if (isRolling) {
      // Smooth 360 barrel roll
      const eased =
        actionProgress < 0.5
          ? 2 * actionProgress * actionProgress
          : 1 - Math.pow(-2 * actionProgress + 2, 2) / 2;
      targetRotZ += eased * Math.PI * 2;
      rigGroup.position.y += Math.sin(actionProgress * Math.PI) * 0.28;
    } else if (isCelebrating) {
      targetRotY += Math.sin(elapsed * 5.2) * 0.45;
      rigGroup.position.y += Math.abs(Math.sin(elapsed * 6.4)) * 0.12;
    }

    rigGroup.rotation.x = THREE.MathUtils.lerp(rigGroup.rotation.x, targetRotX, safeDt * 8);
    rigGroup.rotation.y = THREE.MathUtils.lerp(rigGroup.rotation.y, targetRotY, safeDt * 8);
    rigGroup.rotation.z = isRolling
      ? targetRotZ
      : THREE.MathUtils.lerp(rigGroup.rotation.z, targetRotZ, safeDt * 8);

    // Head tracking + dance bob
    const headPitch =
      (mood === "sleepy" ? 0.18 : -0.04 - pointerY * 0.22) * motionScale +
      (isSquawking ? Math.sin(elapsed * 22) * 0.07 : 0);
    const headYaw = pointerX * 0.38 * motionScale;
    const headRoll = isDancing
      ? Math.sin(elapsed * 10.5 + 0.6) * 0.2
      : mood === "hungry"
        ? 0.09 + Math.sin(elapsed * 2.2) * 0.05 - pointerX * 0.08 * motionScale
        : -pointerX * 0.08 * motionScale;

    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, headPitch, safeDt * 10);
    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, headYaw, safeDt * 10);
    headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, headRoll, safeDt * 10);

    // Eyes look toward pointer
    for (const pWrap of pupilGroups) {
      pWrap.position.x = THREE.MathUtils.lerp(
        pWrap.position.x,
        pointerX * 0.022,
        safeDt * 12
      );
      pWrap.position.y = THREE.MathUtils.lerp(
        pWrap.position.y,
        pointerY * 0.02,
        safeDt * 12
      );
    }

    // Happy curved eyebrow arches lift naturally by mood (never worried / \)
    const browLift =
      mood === "sleepy"
        ? -0.012
        : isCelebrating || mood === "excited" || isDancing
          ? 0.024
          : 0.014;
    for (const b of brows) {
      const targetBrowY = 0.102 + browLift + (isSquawking ? Math.abs(Math.sin(elapsed * 16)) * 0.01 : 0);
      const targetBrowZ =
        mood === "sleepy"
          ? b.baseZ - b.side * 0.04
          : mood === "hungry"
            ? b.baseZ + (b.side > 0 ? 0.05 : -0.02)
            : b.baseZ;
      b.mesh.position.y = THREE.MathUtils.lerp(b.mesh.position.y, targetBrowY, safeDt * 10);
      b.mesh.rotation.z = THREE.MathUtils.lerp(b.mesh.rotation.z, targetBrowZ, safeDt * 10);
    }

    // Eyelids (hidden when wide open, rotates down smoothly on blink/sleepy)
    const sleepyClose = mood === "sleepy" ? 0.55 : 0;
    const blinkFactor = Math.max(blinkAmount, sleepyClose);
    const lidAngle = THREE.MathUtils.lerp(-Math.PI * 0.72, -0.02, blinkFactor);
    for (const lid of eyelids) {
      lid.visible = blinkFactor > 0.04;
      lid.rotation.x = lidAngle;
    }

    // Beak smile & speaking chatter
    let jawOpen = 0.34; // cheerful open smile matching the logo!
    if (mood === "sleepy") jawOpen = 0.1;
    else if (mood === "hungry") jawOpen = 0.24 + Math.abs(Math.sin(elapsed * 5.2)) * 0.16;
    else if (mood === "excited" || isDancing) jawOpen = 0.39;
    else if (isCelebrating) jawOpen = 0.44;

    if (isSquawking) {
      jawOpen = 0.24 + Math.abs(Math.sin(elapsed * 20)) * 0.32;
    }
    lowerBeakPivot.rotation.x = THREE.MathUtils.lerp(
      lowerBeakPivot.rotation.x,
      jawOpen,
      safeDt * 18
    );

    // Wings flap
    const wingWave = Math.sin(elapsed * wingFreq) * wingAmp * motionScale;
    const wingBaseLift = mood === "sleepy" ? -0.35 : isCelebrating ? 0.28 : 0.06;
    leftWingPivot.rotation.z = wingBaseLift + wingWave;
    rightWingPivot.rotation.z = -(wingBaseLift + wingWave);
    leftWingPivot.rotation.y = Math.cos(elapsed * wingFreq) * 0.14 * motionScale;
    rightWingPivot.rotation.y = -Math.cos(elapsed * wingFreq) * 0.14 * motionScale;

    // Tail counter-wag
    tailGroup.rotation.x = Math.sin(elapsed * wingFreq - 0.6) * 0.12 * motionScale;
    tailGroup.rotation.y = Math.sin(elapsed * 2.1) * 0.11 * motionScale;

    // Playful feet kick / tap
    const footSpeed = mood === "hungry" ? 12 : isDancing ? 10 : 3.2;
    const footAmp = mood === "sleepy" ? 0.03 : mood === "hungry" ? 0.22 : 0.14;
    leftFootGroup.rotation.x = Math.sin(elapsed * footSpeed) * footAmp * motionScale;
    rightFootGroup.rotation.x =
      Math.sin(elapsed * footSpeed + Math.PI) * footAmp * motionScale;

    // Splash particles hover symmetrically around wings & lower aura + burst physics
    for (const p of splashes) {
      const swayAngle = p.baseAngle + Math.sin(elapsed * p.speed + p.bobOffset) * 0.22 * motionScale;
      const targetX = Math.sin(swayAngle) * p.baseRadius;
      const targetZ = Math.cos(swayAngle) * p.baseRadius * 0.45 - 0.35;
      const targetY =
        p.baseY + Math.sin(elapsed * 2.1 + p.bobOffset) * 0.15 * motionScale;

      if (p.burstLife > 0) {
        p.burstLife = Math.max(0, p.burstLife - safeDt);
        p.mesh.position.addScaledVector(p.burstVel, safeDt);
        p.burstVel.multiplyScalar(0.95);
        p.mesh.rotation.x += safeDt * 6;
        p.mesh.rotation.y += safeDt * 5;
      } else {
        p.mesh.position.x = THREE.MathUtils.lerp(p.mesh.position.x, targetX, safeDt * 4);
        p.mesh.position.y = THREE.MathUtils.lerp(p.mesh.position.y, targetY, safeDt * 4);
        p.mesh.position.z = THREE.MathUtils.lerp(p.mesh.position.z, targetZ, safeDt * 4);
        p.mesh.rotation.z = -swayAngle * 0.6;
      }
    }

    // Holo ring color & pulse
    targetRingColor.setHex(MOOD_RING_COLORS[mood] || BRAND_COLORS.cyan);
    ringMat.color.lerp(targetRingColor, safeDt * 4);
    const ringPulse = 1 + Math.sin(elapsed * 2.6) * 0.035;
    holoRing.scale.set(ringPulse, ringPulse, 1);
    innerHoloRing.rotation.z = elapsed * 0.55;
  }

  function dispose() {
    const geometries = new Set<THREE_NS.BufferGeometry>();
    const materials = new Set<THREE_NS.Material>();

    root.traverse((obj) => {
      const mesh = obj as THREE_NS.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => materials.add(m));
        } else {
          materials.add(mesh.material);
        }
      }
    });

    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return {
    root,
    update,
    triggerAction,
    setPointer,
    dispose,
  };
}
