import * as THREE from "three";
import { companionModel, heroModel } from "./models";

// Small pixel portraits for the HUD, the Companion Book and shrines, drawn from the same 3D
// models as the game (so all 100 companions get a portrait). Unknown companions are drawn as
// dark silhouettes. Results are cached as data URLs.

const SIZE = 48;
let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
const cache = new Map<string, string>();
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1b2328 });

scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(2, 3, 4);
scene.add(key);

export function portrait(id: string, silhouette = false): string {
  const k = `${id}:${silhouette}`;
  const hit = cache.get(k);
  if (hit) return hit;
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(SIZE, SIZE, false);
    } catch {
      return "";
    }
  }
  const m = id === "hero" ? heroModel() : companionModel(id);
  m.root.rotation.y = 0.55;
  m.root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(m.root);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3()).length();
  camera.position.set(center.x + size * 0.35, center.y + size * 0.35, center.z + size * 1.55);
  camera.lookAt(center);
  scene.add(m.root);
  scene.overrideMaterial = silhouette ? shadowMat : null;
  renderer.setClearColor(0x000000, 0);
  renderer.render(scene, camera);
  scene.remove(m.root);
  m.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  const url = renderer.domElement.toDataURL("image/png");
  cache.set(k, url);
  return url;
}
