import {
  Scene,
  ArcRotateCamera,
  Vector3,
  StandardMaterial,
  Color3,
  Mesh,
  ImportMeshAsync,
  Animation,
} from "@babylonjs/core";
import { PIECE_MODELS, PIECE_SCALES } from "./chessScene";

export async function triggerCheckmate(loserIsWhite: boolean, pieceMap: Map<string, Mesh>, scene: Scene): Promise<void> {
  const cam = scene.activeCamera as ArcRotateCamera;
  const center = new Vector3(4.5, 0, 4.5);

  if (cam) {
    Animation.CreateAndStartAnimation("cin_ty",   cam, "target.y", 60, 10, cam.target.y, 8,                     Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("cin_spin", cam, "alpha",    60, 60, cam.alpha,   cam.alpha + Math.PI * 2, Animation.ANIMATIONLOOPMODE_CONSTANT);
  }

  const winnerKing = [...pieceMap.values()].find(m => m.metadata?.isWhite !== loserIsWhite && m.metadata?.type === "K");
  const toDispose = [...pieceMap.entries()].filter(([, m]) => m !== winnerKing);
  toDispose.forEach(([sq, m]) => { m.dispose(); pieceMap.delete(sq); });

  if (winnerKing)
    winnerKing.position = new Vector3(center.x, winnerKing.position.y, center.z + 0.7);

  const { s } = PIECE_SCALES["K"];
  const res = await ImportMeshAsync(PIECE_MODELS["K"], scene);
  if (scene.isDisposed) { res.meshes.forEach(m => m.dispose()); return; }
  const fallenKing = res.meshes[0] as Mesh;
  fallenKing.scaling = new Vector3(s, s, s);
  fallenKing.position = new Vector3(center.x + 0.3, 0.22, center.z - 0.6);
  fallenKing.rotation = new Vector3(0, 0, 0);
  fallenKing.isPickable = false;
  const mat = new StandardMaterial("fallenKingMat", scene);
  mat.diffuseColor = loserIsWhite ? new Color3(0.9, 0.9, 0.9) : new Color3(0.4, 0.4, 0.4);
  mat.specularColor = Color3.Black();
  res.meshes.forEach(m => { m.material = mat; });

  await new Promise<void>(r => setTimeout(r, 1000));
  if (scene.isDisposed) return;
  let targetAlpha = 3 * Math.PI / 2;
  let alphaDiff = targetAlpha - (cam?.alpha ?? 0);
  while (alphaDiff >  Math.PI) alphaDiff -= 2 * Math.PI;
  while (alphaDiff < -Math.PI) alphaDiff += 2 * Math.PI;
  targetAlpha = (cam?.alpha ?? 0) + alphaDiff;
  if (cam) {
    Animation.CreateAndStartAnimation("cin_target", cam, "target", 60, 80, cam.target.clone(), center,      Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("cin_r",      cam, "radius", 60, 80, cam.radius,         5,           Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("cin_b",      cam, "beta",   60, 80, cam.beta,           0.68,        Animation.ANIMATIONLOOPMODE_CONSTANT);
    Animation.CreateAndStartAnimation("cin_a",      cam, "alpha",  60, 80, cam.alpha,          targetAlpha, Animation.ANIMATIONLOOPMODE_CONSTANT);
  }

  await new Promise<void>(r => setTimeout(r, 1200));
  if (scene.isDisposed) return;

  const kf = (prop: string, keys: [number, number][]) => {
    const a = new Animation("fall", prop, 60, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CONSTANT);
    a.setKeys(keys.map(([frame, value]) => ({ frame, value })));
    return a;
  };
  fallenKing.animations = [
    kf("rotation.z", [[0,0],[8,0.06],[20,0.65],[26,0.82],[30,0.74],[35,0.78]]),
    kf("rotation.x", [[0,0],[8,0.05],[20,0.75],[26,1.05],[30,0.92],[35,0.98]]),
    kf("position.y", [[0,0.22],[13,0.30],[26,0.07],[30,0.12],[35,0.05]]),
  ];
  scene.beginAnimation(fallenKing, 0, 35, false);

  await new Promise<void>(r => setTimeout(r, 700));
  if (scene.isDisposed) return;
}
