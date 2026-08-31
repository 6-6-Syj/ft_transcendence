# Babylon.js

## 1. What is Babylon.js?

Babylon.js is an open-source 3D engine that runs in the browser via **WebGL**. It handles all the 3D rendering on the developer's behalf: the frame loop, 3D→2D projection, lighting, and mouse interactions with objects. Without it, all of this would need to be written in raw WebGL (GLSL shaders, projection matrices, raycasting…).

Official docs: https://doc.babylonjs.com/

Why Babylon over a 2D canvas or Three.js for a chessboard:
- **native picking**: Babylon knows which 3D object the user clicked, without manual raycasting
- **built-in orbital camera**: zoom and rotation with the mouse work with zero camera logic
- **game-oriented API**: animations, physics, collisions — everything is built in

## 2. The mental model: Engine → Scene → Objects

Babylon is organized in layers:

```
Browser
└─▶ <canvas> HTML
      └─▶ Engine       ← manages the WebGL context and the render loop
            └─▶ Scene  ← the 3D "world", registry of everything that exists
                  ├─ Camera   ← the viewpoint from which the scene is observed
                  ├─ Light    ← light source(s) that illuminate objects
                  └─ Mesh[]   ← 3D objects (tiles, pieces, decorations…)
```

**Engine** is the low-level link to the canvas and WebGL. It drives the `runRenderLoop` loop which calls `scene.render()` at ~60fps — the equivalent of an infinite `requestAnimationFrame` managed automatically.

**Scene** is the central registry: every object created (mesh, camera, light, material) registers itself automatically. It also manages pointer events (`onPointerDown`, picking…).

**Mesh** is any visible object: a board tile is a mesh, a piece will be a mesh, a visual effect too. Each mesh has a position, rotation, scale, and a material that defines its appearance (color, texture, reflection).

**Camera** in `ArcRotateCamera` mode orbits around a target point. You just define the initial distance and angle — drag/zoom with the mouse is provided for free with `attachControl`.

**Light** determines how materials react to light. `HemisphericLight` provides simple ambient lighting, without shadows — sufficient for a prototype.

## 3. How it's integrated into the project

### The React / Babylon boundary

React manages the UI (menus, scores, turn indicator…) and Babylon manages the 3D rendering of the chessboard. These are two systems running on the same thread but not sharing state directly.

The seam between them is a simple `<canvas>`: React creates the HTML element, Babylon takes control of it when the component mounts, and releases it when React unmounts.

```
React <App>
  └─▶ creates a <canvas> in the DOM
        └─▶ passes this canvas to initChess() on mount (useEffect)
              └─▶ Babylon attaches to the canvas and starts its render loop
```

The `useEffect` with empty deps ensures Babylon is initialized only once. The cleanup function it returns properly stops the engine when React unmounts the component (important in dev with StrictMode which mounts/unmounts twice).

### Babylon → React communication

When the user clicks in the 3D scene, Babylon detects it first. To notify React without direct coupling, a `CustomEvent` is dispatched on `window` — React listens to it on its side within the same `useEffect`.

```
Click in the canvas
  └─▶ Babylon: scene.onPointerDown detects the click
        └─▶ dispatch CustomEvent "babylon-click" on window
              └─▶ React listens to this event in useEffect
                    └─▶ can update state, call the server, etc.
```

This is intentionally minimal for now: we only transmit screen coordinates. The next step will be **picking** — asking Babylon which mesh was precisely clicked (which tile `tile_i_j`), which will give the played square directly without geometric calculation on the React side.

### The board

64 box meshes are created at startup, positioned on an 8×8 grid. Only two materials are instantiated (beige and brown) and shared across all tiles — no need for one material per tile, Babylon handles this without issue.

## 4. Lifecycle in the project

```
Startup
  └─▶ React mounts <App>
        └─▶ useEffect → initChess(canvas)
              ├─ Engine + Scene created and attached to the canvas
              ├─ Camera and light added to the scene
              ├─ 64 tiles created (createBoard)
              ├─ Click listener wired up (onPointerDown)
              └─ Render loop started (~60fps)

Interaction
  └─▶ User clicks in the canvas
        └─▶ Babylon detects → CustomEvent "babylon-click"
              └─▶ React receives → [TODO: send to server]

Unmount (navigation, hot-reload)
  └─▶ useEffect cleanup
        └─▶ Babylon stops cleanly: loop stopped, scene and engine disposed
```

## 5. What comes next

- **Picking**: replace screen coordinates with the clicked mesh → know directly which tile was played
- **Pieces**: load 3D models (`.glb`) with `@babylonjs/loaders` and position them on tiles
- **Animations**: move a mesh from A to B with Babylon's `Animation` or `ActionManager`s

## Sources

- [Babylon.js — Official Documentation](https://doc.babylonjs.com/)
- [Babylon.js — Getting Started](https://doc.babylonjs.com/journey/theFirstStep)
- [Babylon.js — Picking](https://doc.babylonjs.com/features/featuresDeepDive/mesh/interactions/picking_collisions)
- [Babylon.js — Loading 3D Models](https://doc.babylonjs.com/features/featuresDeepDive/importers/loadingFileTypes)
