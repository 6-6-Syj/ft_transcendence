import {
  Engine,
  Scene,
  Camera,
  ArcRotateCamera,
  ArcRotateCameraPointersInput,
  HemisphericLight,
  MeshBuilder,
  Vector3,
  StandardMaterial,
  Color3,
  Mesh,
  Sprite,
  SpriteManager,
  ImportMeshAsync,
  Animation,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

export const PIECE_MODELS: Record<string, string> = {
  P: "/models/pawn.glb",
  R: "/models/Rook.glb",
  N: "/models/Knight.glb",
  B: "/models/Bishop.glb",
  Q: "/models/Queen.glb",
  K: "/models/King.glb",
};

export const PIECE_SCALES: Record<string, { s: number; y: number }> = {
  P: { s: 0.2,  y: 0.1  },
  R: { s: 20.0, y: 0.08 },
  N: { s: 20.0, y: 0.08 },
  B: { s: 20.0, y: 0.08 },
  Q: { s: 20.0, y: 0.08 },
  K: { s: 0.2,  y: 0.08 },
};

const BACK_RANK = ["R", "N", "B", "Q", "K", "B", "N", "R"];

function restY(mesh: Mesh): number {
  const type = (mesh.metadata as { type?: string } | undefined)?.type;
  return (type && PIECE_SCALES[type]?.y) ?? 0.1;
}

// Build the 64 board tiles, alternating between two colors
function createBoard(scene: Scene): void {
  const lightBeige = new StandardMaterial("LightBeige", scene);
  const lightBrown = new StandardMaterial("LightBrown", scene);
  lightBeige.diffuseColor = new Color3(240 / 255, 217 / 255, 181 / 255);
  lightBrown.diffuseColor = new Color3(181 / 255, 136 / 255, 99 / 255);
  lightBeige.specularColor = Color3.Black();
  lightBrown.specularColor = Color3.Black();

  let count = 0;
  for (let i = 1; i < 9; i++) {
    for (let j = 1; j < 9; j++) {
      count++;
      const tile = MeshBuilder.CreateBox(
        `tile_${i}_${j}`,
        { width: 1, height: 0.2, depth: 1 },
        scene,
      );
      tile.position = new Vector3(j, 0, i);
      tile.material = count % 2 === 0 ? lightBeige : lightBrown;
    }
    count++; // offset so the pattern flips from one row to the next
  }
}

async function loadPiece(
  sq: string,
  pieceCode: string,
  scene: Scene,
): Promise<{ root: Mesh; yOffset: number }> {
  const key = pieceCode.toUpperCase();
  const modelPath = PIECE_MODELS[key] ?? "/models/Pawn.glb";
  const isWhite = pieceCode === key;
  const { s, y: yOffset } = PIECE_SCALES[key] ?? { s: 1.5, y: 0.1 };

  const result = await ImportMeshAsync(modelPath, scene);
  const root = result.meshes[0] as Mesh;
  root.name = `piece_${sq}`;
  root.metadata = { isWhite, type: key };
  root.scaling = new Vector3(s, s, s);
  if (!isWhite) root.rotation.y = Math.PI;

  const mat = new StandardMaterial(`pieceMat_${sq}`, scene);
  mat.diffuseColor = isWhite ? new Color3(0.9, 0.9, 0.9) : new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black();
  result.meshes.forEach(m => { m.material = mat; });

  return { root, yOffset };
}

async function createPieces(scene: Scene): Promise<Map<string, Mesh>> {
  const pieceMap = new Map<string, Mesh>();
  const files = "abcdefgh";
  const promises: Promise<void>[] = [];

  for (let i = 1; i < 9; i++) {
    for (let j = 1; j < 9; j++) {
      if (!(i === 1 || i === 2 || i === 7 || i === 8)) continue;
      const sq = `${files[j - 1]}${i}`;
      const isWhite = i === 1 || i === 2;

      const base = (i === 2 || i === 7) ? "P" : BACK_RANK[j - 1];
      const pieceCode = isWhite ? base : base.toLowerCase();

      const p = loadPiece(sq, pieceCode, scene)
        .then(({ root, yOffset }) => {
          root.position = new Vector3(j, yOffset, i);
          pieceMap.set(sq, root);
        })
        .catch((err: unknown) => {
          console.error(`Failed to load piece ${pieceCode} at ${sq}:`, err);
        });
      promises.push(p);
    }
  }

  await Promise.all(promises);
  return pieceMap;
}

export function createRing(name: string, sq: string, rgb: [number, number, number], scene: Scene, diameter = 0.75): Mesh {
  const file = sq.charCodeAt(0) - 96;
  const rank = parseInt(sq[1]);
  // In 2D the flat sprites cover the small 3D rings, so enlarge them and place
  // them on the sprite's board mapping so the ring encircles the piece.
  const twoD = is2DView();
  const x = twoD ? fileToX(file) : file;
  const z = twoD ? rankToZ(rank) : rank;
  const d = twoD ? diameter * 1.1 : diameter;
  const ring = MeshBuilder.CreateTorus(name, { diameter: d, thickness: twoD ? 0.06 : 0.05, tessellation: 40 }, scene);
  ring.position = new Vector3(x, 0.12, z);
  ring.isPickable = false;
  const mat = new StandardMaterial(`${name}_mat`, scene);
  mat.emissiveColor = new Color3(...rgb);
  mat.disableLighting = true;
  ring.material = mat;
  return ring;
}

// Move a piece visually and update the map
export function applyMove(from: string, to: string, pieceMap: Map<string, Mesh>, scene?: Scene): void {
  const mesh = pieceMap.get(from);
  if (!mesh) return;
  pieceMap.get(to)?.dispose(); // capture

  const y = restY(mesh);
  const target = new Vector3(to.charCodeAt(0) - 96, y, parseInt(to[1]));
  pieceMap.set(to, mesh);
  pieceMap.delete(from);

  if (scene) {
    scene.stopAnimation(mesh);
    const start = mesh.position.clone();
    start.y = y;
    const anim = new Animation("move", "position", 60, Animation.ANIMATIONTYPE_VECTOR3, Animation.ANIMATIONLOOPMODE_CONSTANT);
    anim.setKeys([
      { frame: 0,  value: start },
      { frame: 12, value: new Vector3(target.x, start.y + 1.5, target.z) },
      { frame: 24, value: target },
    ]);
    mesh.animations = [anim];
    scene.beginAnimation(mesh, 0, 24, false);
  } else {
    mesh.position = target;
  }
}

// On a click on a tile or a piece, returns the position and whether it is a piece
function setupClickHandler(
  canvas: HTMLCanvasElement,
  scene: Scene,
  onSelect: (pos: [number, number], isPiece: boolean) => void
): () => void {
  let downX = 0, downY = 0;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) { e.preventDefault(); e.stopPropagation(); return; }
    downX = e.clientX; downY = e.clientY;
  };
  canvas.addEventListener("pointerdown", onDown);

  const handler = (evt: MouseEvent) => {
    if (evt.button !== 0) return;
    const dx = evt.clientX - downX, dy = evt.clientY - downY;
    if (dx * dx + dy * dy > 25) return; // ignore if drag > 5px
    const engine = scene.getEngine();
    const rect = canvas.getBoundingClientRect();
    const px = (evt.clientX - rect.left) / rect.width * engine.getRenderWidth() * engine.getHardwareScalingLevel();
    const py = (evt.clientY - rect.top) / rect.height * engine.getRenderHeight() * engine.getHardwareScalingLevel();
    const pick = scene.pick(px, py);
    if (!pick.hit || !pick.pickedMesh) return;

    let found: Mesh | null = null;
    let isPiece = false;
    let current: any = pick.pickedMesh;

    while (current) {
      if (current.name.startsWith("piece_")) {
        found = current as Mesh;
        isPiece = true;
        break; // piece takes priority over the tile underneath
      }
      if (current.name.startsWith("tile_"))
        found = current as Mesh;
      current = current.parent;
    }

    if (found)
      onSelect([found.position.x, found.position.z], isPiece);
  };

  const onContextMenu = (e: Event) => e.preventDefault();
  canvas.addEventListener("click", handler);
  canvas.addEventListener("contextmenu", onContextMenu);
  return () => {
    canvas.removeEventListener("click", handler);
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("contextmenu", onContextMenu);
  };
}

// Load the 3D GLB board
async function loadChessBoard(scene: Scene): Promise<void> {
  if (scene.isDisposed) return;
  const result = await ImportMeshAsync("/models/chess_board.glb", scene);
  const root = result.meshes[0];
  root.name = "chess_board_glb";
  root.position = new Vector3(4.5, -0.48, 4.4);
  root.rotation = new Vector3(0, 0, 0);
  root.scaling = new Vector3(-17.6, 17.6, 17.6);
  result.meshes.forEach(m => { m.isPickable = false; });
}

// Load the surrounding scenery (tavern) around the board
async function loadHouse(scene: Scene): Promise<void> {
  if (scene.isDisposed) return;
  const result = await ImportMeshAsync("/models/tavern.glb", scene);
  const root = result.meshes[0];
  root.position = new Vector3(15, -9.8, 7);
  root.scaling.scaleInPlace(0.07);
}

// Engine = the bridge between BabylonJS and the HTML <canvas>
// Scene  = the 3D "world" that holds all the objects
function createEngineAndScene(canvas: HTMLCanvasElement): { engine: Engine; scene: Scene } {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  return { engine, scene };
}

// --- Camera auto-fit ---------------------------------------------------------
// On narrow (portrait) viewports the board would be clipped on the sides, so we
// zoom the camera out to keep the whole board visible while keeping the 3D angle.
const BASE_RADIUS = 10; // fits the board on landscape / desktop (higher = more zoomed out)
const REF_ASPECT = 1.2; // at/above this aspect, BASE_RADIUS already fits

// 3D perspective only on full-desktop widths; narrower screens use the 2D view.
function is2DView(): boolean {
  return window.innerWidth < 1400;
}

// Camera tilt (ArcRotateCamera "beta") for each view mode.
function viewBetaForViewport(): number {
  return is2DView() ? 0.01 : 0.66;
}

function fitRadius(aspect: number): number {
  if (!aspect || !isFinite(aspect)) return BASE_RADIUS;
  return aspect >= REF_ASPECT ? BASE_RADIUS : BASE_RADIUS * (REF_ASPECT / aspect);
}

function setupCamera(
  scene: Scene,
  canvas: HTMLCanvasElement,
  playerIsWhite: boolean,
): { camera: ArcRotateCamera; resetCamera: () => void; refit: () => void } {
  const light = new HemisphericLight("light", new Vector3(1, 1, 1), scene);
  light.intensity = 1.1;
  const startAlpha = playerIsWhite ? 3 * Math.PI / 2 : Math.PI / 2;
  const camera = new ArcRotateCamera("cam", startAlpha, viewBetaForViewport(), BASE_RADIUS, new Vector3(4.5, 0, 4.5), scene);
  camera.wheelPrecision = 100;
  camera.panningSensibility = 0;
  camera.upperBetaLimit = Math.PI / 2;
  camera.lowerRadiusLimit = 7;
  camera.upperRadiusLimit = 20;
  camera.attachControl(canvas, true);
  (camera.inputs.attached["pointers"] as ArcRotateCameraPointersInput).buttons = [0];
  if (camera.inputs.attached["keyboard"]) camera.inputs.remove(camera.inputs.attached["keyboard"]);
  // The 2D view is a fixed top-down board: lock the camera there, keep it free in 3D.
  let controlsOn = true;
  const setControls = (on: boolean) => {
    if (on === controlsOn) return;
    controlsOn = on;
    if (on) camera.attachControl(canvas, true);
    else camera.detachControl();
  };
  let viewBeta = viewBetaForViewport();
  // In 2D the babylon window is square, so frame the board tightly (BASE_RADIUS);
  // in 3D keep the portrait-aware zoom-out that avoids clipping the board sides.
  const modeRadius = (aspect: number): number =>
    viewBeta === 0.01 ? BASE_RADIUS : fitRadius(aspect);
  const animateTo = (targetBeta: number) => {
    const targetAlpha = startAlpha;
    let diff = (camera.alpha - targetAlpha) % (2 * Math.PI);
    if (diff >  Math.PI) diff -= 2 * Math.PI;
    if (diff < -Math.PI) diff += 2 * Math.PI;
    // recenter to the fitted radius so mobile portrait isn't clipped after reset
    const targetRadius = modeRadius(canvas.clientWidth / canvas.clientHeight);
    camera.upperRadiusLimit = Math.max(20, targetRadius);
    Animation.CreateAndStartAnimation("camA", camera, "alpha",  60, 20, targetAlpha + diff, targetAlpha,  Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("camB", camera, "beta",   60, 20, camera.beta,        targetBeta,   Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("camR", camera, "radius", 60, 20, camera.radius,      targetRadius, Animation.ANIMATIONLOOPMODE_CONSTANT);
  };
  const resetCamera = () => animateTo(viewBeta);
  const applyOrtho = (aspect: number) => {
    // Fit the whole board into the (usually square) 2D window whatever the aspect.
    if (aspect >= 1) {
      camera.orthoTop = 4.6;
      camera.orthoBottom = -4.6;
      camera.orthoLeft = -4.6 * aspect;
      camera.orthoRight = 4.6 * aspect;
    } else {
      camera.orthoLeft = -4.6;
      camera.orthoRight = 4.6;
      camera.orthoTop = 4.6 / aspect;
      camera.orthoBottom = -4.6 / aspect;
    }
  };

  const refit = () => {
    const engine = scene.getEngine();
    const nextBeta = viewBetaForViewport();
    if (nextBeta !== viewBeta) {
      viewBeta = nextBeta;
      camera.beta = nextBeta; // snap to the new mode
    }
    const aspect = engine.getRenderWidth() / engine.getRenderHeight();
    if (is2DView()) {
      // square, so the pieces stay centred.
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      // Force a fixed 2D orientation, ignoring whatever angle the 3D view was left at.
      camera.alpha = startAlpha;
      camera.beta = viewBeta;
      applyOrtho(aspect);
      setControls(false);
    } else {
      camera.mode = Camera.PERSPECTIVE_CAMERA;
      setControls(true);
      const radius = modeRadius(aspect);
      camera.upperRadiusLimit = Math.max(20, radius);
      camera.radius = radius;
    }
  };
  return { camera, resetCamera, refit };
}

// Handle the two player clicks: 1st click = select piece, 2nd click = destination
function setupClickDispatcher(
  canvas: HTMLCanvasElement,
  scene: Scene,
  pieceMap: Map<string, Mesh>,
  enabled: { value: boolean },
  playerIsWhite: boolean
): () => void {
  let from: string = "";
  let hlRing: Mesh | null = null;
  let hlTile: Mesh | null = null;
  let hlTileOrigMat: StandardMaterial | null = null;

  const clearHighlight = () => {
    if (hlRing) { hlRing.dispose(); hlRing = null; }
    if (hlTile && hlTileOrigMat) {
      (hlTile.material as StandardMaterial)?.dispose();
      hlTile.material = hlTileOrigMat;
      hlTile = null;
      hlTileOrigMat = null;
    }
  };

  const setHighlight = (sq: string) => {
    clearHighlight();
    hlRing = createRing("hl_ring", sq, [1, 1, 1], scene, 0.75);
    const tile = scene.getMeshByName(`tile_${sq[1]}_${sq.charCodeAt(0) - 96}`) as Mesh | null;
    if (tile && tile.material instanceof StandardMaterial) {
      hlTileOrigMat = tile.material;
      const cloned = tile.material.clone("tileHl") as StandardMaterial;
      cloned.diffuseColor = Color3.Lerp(hlTileOrigMat.diffuseColor, new Color3(0.75, 0.75, 0.75), 0.3);
      cloned.emissiveColor = new Color3(0.05, 0.05, 0.05);
      tile.material = cloned;
      hlTile = tile;
    }
  };

  return setupClickHandler(canvas, scene, (pos) => {
    if (!enabled.value) return;
    const file = String.fromCharCode(96 + pos[0]); // 1->a
    const rank = pos[1];
    const sq = `${file}${rank}`;
    const isPiece = pieceMap.has(sq);

    if (!from) {
      if (!isPiece) return;
      const mesh = pieceMap.get(sq);
      if (mesh?.metadata?.isWhite !== playerIsWhite) return;
      from = sq;
      if (mesh) setHighlight(sq);
    } else {
      if (sq === from) {
        clearHighlight();
        from = "";
        return;
      }
      const clickedMesh = pieceMap.get(sq);
      const fromMesh = pieceMap.get(from);
      if (clickedMesh && fromMesh?.metadata?.isWhite === clickedMesh.metadata?.isWhite) {
        if (isPiece) { from = sq; setHighlight(sq); }
        return;
      }
      clearHighlight();
      window.dispatchEvent(new CustomEvent("chess-move", { detail: { from, to: sq } }));
      from = "";
    }
  });
}

// --- Render loop ---
// resizeHandler kept as a reference so it can be removed cleanly
function setupRenderLoop(engine: Engine, scene: Scene, onResize: () => void): () => void {
  const resizeHandler = () => {
    engine.resize();
    onResize();
  };
  const fullscreenHandler = () => requestAnimationFrame(resizeHandler);
  onResize(); // initial fit
  engine.runRenderLoop(() => scene.render());
  window.addEventListener("resize", resizeHandler);
  document.addEventListener("fullscreenchange", fullscreenHandler);
  const canvas = engine.getRenderingCanvas();
  const ro = canvas ? new ResizeObserver(() => resizeHandler()) : null;
  if (canvas && ro) ro.observe(canvas);
  return () => {
    ro?.disconnect();
    window.removeEventListener("resize", resizeHandler);
    document.removeEventListener("fullscreenchange", fullscreenHandler);
    try { engine.stopRenderLoop(); } catch {}
  };
}

const pieceImg = (isWhite: boolean, type: string): string =>
  `/pieces2d/${isWhite ? "w" : "b"}${type}.png`;

const CHECK_IMG = "/pieces2d/wK_inCheck.png";

function fileToX(file: number): number {
  return 0.98 + (file - 1) * 1.0;
}
function rankToZ(rank: number): number {
  const z = 1.02 + (rank - 1) * 1.0;
  return z + (rank <= 4 ? 0 : -0.1);
}

function createSpriteLayer(scene: Scene, pieceMap: Map<string, Mesh>) {
  const managers = new Map<string, SpriteManager>();
  const sprites = new Map<string, Sprite>();
  let is2D = false;
  let checkedSq: string | null = null;

  const managerFor = (isWhite: boolean, type: string): SpriteManager => {
    const key = (isWhite ? "w" : "b") + type;
    let m = managers.get(key);
    if (!m) {
      m = new SpriteManager(`sm_${key}`, pieceImg(isWhite, type), 24, 100, scene);
      m.isPickable = false;
      managers.set(key, m);
    }
    return m;
  };

  // Dedicated manager for the "king in check" texture (shared by both kings).
  const checkManager = (): SpriteManager => {
    let m = managers.get("inCheck");
    if (!m) {
      m = new SpriteManager("sm_inCheck", CHECK_IMG, 4, 100, scene);
      m.isPickable = false;
      managers.set("inCheck", m);
    }
    return m;
  };

  const clearSprites = () => {
    for (const s of sprites.values()) s.dispose();
    sprites.clear();
  };

  // Rebuild the flat sprites from the current 3D piece map (no-op in 3D view).
  const syncSprites = () => {
    clearSprites();
    if (is2D === false) return;
    for (const [sq, root] of pieceMap) {
      const meta = root.metadata as { isWhite: boolean; type: string } | undefined;
      if (!meta) continue;
      const manager = sq === checkedSq ? checkManager() : managerFor(meta.isWhite, meta.type);
      const s = new Sprite(`sp_${sq}`, manager);
      s.width = 0.9;
      s.height = 0.9;
      s.position = new Vector3(
        fileToX(sq.charCodeAt(0) - 96),
        0.2,
        rankToZ(parseInt(sq[1])),
      );
      s.isPickable = false;
      sprites.set(sq, s);
    }
  };

  // Toggle which representation is visible: 3D meshes vs 2D sprites.
  const setMode = (want2D: boolean) => {
    is2D = want2D;
    for (const root of pieceMap.values()) root.setEnabled(!want2D);
    syncSprites();
  };

  // Remember the king in check and rebuild so its sprite swaps to the check texture.
  const setCheckedSquare = (sq: string | null) => {
    checkedSq = sq;
    syncSprites();
  };

  const dispose = () => {
    clearSprites();
    for (const m of managers.values()) m.dispose();
    managers.clear();
  };

  return {
    syncSprites,
    setMode,
    setCheckedSquare,
    dispose,
  };
}

export type ChessInit = {
  pieceMap: Map<string, Mesh>;
  scene: Scene;
  setEnabled: (v: boolean) => void;
  resetCamera: () => void;
  promotePawn: (sq: string, pieceCode: string) => Promise<void>;
  syncSprites: () => void;
  setCheckedSquare: (sq: string | null) => void;
  // Wipe every piece and recreate the position from a { square: pieceCode } map.
  rebuildFromBoard: (board: Record<string, string>) => Promise<void>;
  // Move the board to a target position by only touching squares that changed,
  // reusing existing meshes instead of reloading every model (no flash).
  reconcileFromBoard: (board: Record<string, string>) => Promise<void>;
  cleanup: () => void;
};

// Main entry point
export async function initChess(canvas: HTMLCanvasElement, playerIsWhite: boolean): Promise<ChessInit> {
  const { engine, scene } = createEngineAndScene(canvas);
  const { resetCamera, refit } = setupCamera(scene, canvas, playerIsWhite);
  createBoard(scene);
  const pieceMap = await createPieces(scene);
  if (!scene.isDisposed) await loadHouse(scene);
  if (!scene.isDisposed) await loadChessBoard(scene);

  const sprites = createSpriteLayer(scene, pieceMap);
  let currentIs2D = is2DView();
  sprites.setMode(currentIs2D); // build sprites / hide 3D if we start in 2D

  // On resize: refit the camera, and swap 3D<->2D when the width threshold is crossed.
  const onResize = () => {
    refit();
    const want2D = is2DView();
    if (want2D !== currentIs2D) {
      currentIs2D = want2D;
      sprites.setMode(want2D);
    }
  };

  const enabled = { value: true };
  const cleanupMove = setupClickDispatcher(canvas, scene, pieceMap, enabled, playerIsWhite);
  const cleanupRender = setupRenderLoop(engine, scene, onResize);

  const promotePawn = async (sq: string, pieceCode: string): Promise<void> => {
    pieceMap.get(sq)?.dispose();
    pieceMap.delete(sq);
    const { root, yOffset } = await loadPiece(sq, pieceCode, scene);
    if (scene.isDisposed) { root.dispose(); return; }
    root.position = new Vector3(sq.charCodeAt(0) - 96, yOffset, parseInt(sq[1]));
    root.setEnabled(!currentIs2D); // keep it hidden while in the 2D view
    pieceMap.set(sq, root);
    sprites.syncSprites();
  };

  const rebuildFromBoard = async (board: Record<string, string>): Promise<void> => {
    for (const m of pieceMap.values()) m.dispose();
    pieceMap.clear();
    await Promise.all(
      Object.entries(board).map(async ([sq, code]) => {
        const { root, yOffset } = await loadPiece(sq, code, scene);
        if (scene.isDisposed) { root.dispose(); return; }
        root.position = new Vector3(sq.charCodeAt(0) - 96, yOffset, parseInt(sq[1]));
        root.setEnabled(!currentIs2D);
        pieceMap.set(sq, root);
      }),
    );
    if (!scene.isDisposed) sprites.syncSprites();
  };

  // The current piece code (e.g. "N" white knight, "q" black queen) of a mesh.
  const codeOf = (m: Mesh): string => {
    const meta = m.metadata as { isWhite: boolean; type: string };
    return meta.isWhite ? meta.type : meta.type.toLowerCase();
  };

  const reconcileFromBoard = async (board: Record<string, string>): Promise<void> => {
    // 1. Keep every square that already holds the right piece; detach the rest
    //    into a pool of reusable meshes grouped by piece code.
    const freeByCode = new Map<string, Mesh[]>();
    for (const [sq, mesh] of [...pieceMap.entries()]) {
      if (board[sq] === codeOf(mesh)) continue;
      pieceMap.delete(sq);
      const code = codeOf(mesh);
      const pool = freeByCode.get(code);
      if (pool) pool.push(mesh);
      else freeByCode.set(code, [mesh]);
    }

    // 2. Fill squares that need a piece, reusing a pooled mesh when possible.
    const toLoad: [string, string][] = [];
    for (const [sq, code] of Object.entries(board)) {
      if (pieceMap.has(sq)) continue;
      const mesh = freeByCode.get(code)?.pop();
      if (mesh) {
        scene.stopAnimation(mesh);
        mesh.position = new Vector3(sq.charCodeAt(0) - 96, restY(mesh), parseInt(sq[1]));
        mesh.name = `piece_${sq}`;
        mesh.setEnabled(!currentIs2D);
        pieceMap.set(sq, mesh);
      } else {
        toLoad.push([sq, code]);
      }
    }

    // 3. Dispose meshes left unused (captured pieces).
    for (const pool of freeByCode.values())
      for (const mesh of pool) mesh.dispose();

    // 4. Load only the pieces that had no reusable mesh (e.g. promotions).
    await Promise.all(
      toLoad.map(async ([sq, code]) => {
        const { root, yOffset } = await loadPiece(sq, code, scene);
        if (scene.isDisposed) { root.dispose(); return; }
        root.position = new Vector3(sq.charCodeAt(0) - 96, yOffset, parseInt(sq[1]));
        root.setEnabled(!currentIs2D);
        pieceMap.set(sq, root);
      }),
    );

    if (!scene.isDisposed) sprites.syncSprites();
  };

  return {
    pieceMap,
    scene,
    setEnabled: (v: boolean) => { enabled.value = v; },
    resetCamera,
    promotePawn,
    syncSprites: sprites.syncSprites,
    setCheckedSquare: sprites.setCheckedSquare,
    rebuildFromBoard,
    reconcileFromBoard,
    cleanup: () => {
      cleanupMove();
      cleanupRender();
      sprites.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
