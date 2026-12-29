import {
  BackSide, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, RepeatWrapping, Scene as World,
  ShaderMaterial, ShadowMaterial, SphereGeometry, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer, type Object3D
} from "three";
import { clamp, FOREFOOT_AT, HEEL_AT, LENGTH, mix, smooth, smoothPath, type Paint } from "@/lib/shoe-shape";
import type { XrayPage } from "@/lib/shoe-xray";
import { buildShoe, SIDE_VIEW, VOLT, type Skins } from "@/components/shoe-xray/build";

export type Mode = "whole" | "explode" | "cut";
/** A label the page draws over the picture. With `layer` it is a button that brings that layer out. */
export type Tag = { key: string; text: string; value?: number; layer?: string; look: "layer" | "heel" | "forefoot" | "drop" };
/** Where a label's point is on the canvas, in CSS pixels. */
export type Place = { x: number; y: number; shown: boolean };
export type Scene = {
  layers: { key: string; name: string; note: string }[];
  tags: (mode: Mode) => Tag[];
  mode: (mode: Mode) => void;
  pick: (layer: string | null) => void;
  turn: (sideways: number, up: number) => void;
  zoom: (steps: number) => void;
  reset: () => void;
  wake: () => void;
  dispose: () => void;
};
type Options = {
  reduced: boolean;
  onFirstFrame: () => void;
  onLost: () => void;
  /** Our own code failed after it had started. */
  onBroken: (error: unknown) => void;
  onPick: (layer: string) => void;
  onMove: (places: Map<string, Place>) => void;
};

const FLARE = 0xff4d1a;

/** Space for the heel's label on the left of the shoe, and the other two on its right, in pixels. */
const BESIDE = [130, 180];
/** On a wide, low screen the heights stand beside the shoe instead of over and under it, where that leaves the shoe larger. */
export const beside = (width: number, height: number) => width > 460 && (width - BESIDE[0] - BESIDE[1]) / 2.3 > height - 114;
/** The screen is too low for all the layer names in one column. */
export const twoColumns = (width: number, height: number, names: number) => width > 460 && height < names * 38 + 8;

// ---------- colors and surfaces, painted on canvases ----------
function painted(width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void, color: boolean, channel = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.channel = channel;
  if (channel) texture.wrapS = texture.wrapT = RepeatWrapping;
  if (color) texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The colors read off the photo, laid over the shoe from the side. */
function sideView(paint: Paint[], on: Paint["on"], base: string) {
  const width = 1536;
  const scale = width / SIDE_VIEW[2];
  const height = Math.round(SIDE_VIEW[3] * scale);
  const place = ([x, y]: [number, number]): [number, number] => [((x / 100) * LENGTH - SIDE_VIEW[0]) * scale, height - ((y / 100) * LENGTH - SIDE_VIEW[1]) * scale];
  return painted(width, height, (pen) => {
    pen.fillStyle = base;
    pen.fillRect(0, 0, width, height);
    pen.lineCap = pen.lineJoin = "round";
    for (const area of paint) {
      if (area.on !== on || area.flat) continue;
      let color: string | CanvasGradient = area.c;
      if (area.c2 && area.g) {
        color = pen.createLinearGradient(...place([area.g[0], area.g[1]]), ...place([area.g[2], area.g[3]]));
        color.addColorStop(0, area.c);
        color.addColorStop(1, area.c2);
      }
      const path = new Path2D(smoothPath(area.p, place, !area.w, area.hard));
      if (area.w) {
        pen.strokeStyle = color;
        pen.lineWidth = (area.w / 100) * LENGTH * scale;
        pen.stroke(path);
      } else {
        pen.fillStyle = color;
        pen.fill(path);
      }
    }
  }, true);
}

const knit = () => painted(64, 64, (pen) => {
  pen.fillStyle = "#b8b8b8";
  pen.fillRect(0, 0, 64, 64);
  for (const [x, y] of [[16, 16], [48, 48]]) {
    const dip = pen.createRadialGradient(x, y, 1, x, y, 13);
    dip.addColorStop(0, "#000");
    dip.addColorStop(0.7, "#444");
    dip.addColorStop(1, "#b8b8b8");
    pen.fillStyle = dip;
    pen.beginPath();
    pen.ellipse(x, y, 13, 10, 0, 0, Math.PI * 2);
    pen.fill();
  }
}, false, 1);
const grain = () => painted(128, 128, (pen) => {
  pen.fillStyle = "#999";
  pen.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const s = ((i * 7919) % 97) / 97;
    pen.fillStyle = `rgba(${s > 0.5 ? "255,255,255" : "0,0,0"},.16)`;
    pen.beginPath();
    pen.arc((i * 53.7) % 128, (i * 91.3) % 128, 1 + s * 2.4, 0, Math.PI * 2);
    pen.fill();
  }
}, false, 1);
const weave = () => {
  const texture = painted(64, 64, (pen) => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const across = (i + j) % 4 < 2;
        const shine = across ? pen.createLinearGradient(i * 16, 0, i * 16 + 16, 0) : pen.createLinearGradient(0, j * 16, 0, j * 16 + 16);
        shine.addColorStop(0, "#23262a");
        shine.addColorStop(0.5, across ? "#7b828b" : "#4d5259");
        shine.addColorStop(1, "#23262a");
        pen.fillStyle = shine;
        pen.fillRect(i * 16, j * 16, 16, 16);
      }
  }, true, 1);
  texture.repeat.set(2, 2);
  return texture;
};

// ---------- the room ----------
function studio(renderer: WebGLRenderer) {
  const world = new World();
  const panel = (w: number, h: number, x: number, y: number, z: number, light: number) => {
    const mesh = new Mesh(new BoxGeometry(w, h, 0.2), new MeshBasicMaterial({ color: new Color(light, light, light) }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    world.add(mesh);
  };
  world.add(new Mesh(new SphereGeometry(30, 24, 16), new MeshBasicMaterial({ color: 0x2c2f33, side: BackSide })));
  panel(16, 9, 0, 15, 4, 7);
  panel(4, 15, -17, 5, 6, 9);
  panel(4, 15, 18, 6, 3, 6);
  panel(18, 3, 0, 7, -18, 14);
  panel(20, 4, 0, 1, 20, 1.6);
  const maker = new PMREMGenerator(renderer);
  const target = maker.fromScene(world, 0.02);
  maker.dispose();
  free(world);
  return target;
}

/** Small squares are 1 cm, bold ones 5 cm, to the same scale as the shoe. */
function floor() {
  const mesh = new Mesh(
    new PlaneGeometry(5000, 5000),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}",
      fragmentShader: `varying vec3 w;
        float g(vec2 p){vec2 d=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(1e-5));return 1.-min(min(d.x,d.y),1.);}
        void main(){float f=1.-smoothstep(.12,1.,length(w.xz)/460.);float a=g(w.xz/10.)*.09+g(w.xz/50.)*.2;gl_FragColor=vec4(.93,.96,.9,(a+.012)*f);}`
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.1;
  mesh.renderOrder = -4;
  return mesh;
}

function free(tree: Object3D) {
  tree.traverse((node) => {
    const mesh = node as Mesh;
    mesh.geometry?.dispose();
    for (const look of [mesh.material].flat()) {
      if (!look) continue;
      for (const value of Object.values(look)) if (value instanceof Texture) value.dispose();
      look.dispose();
    }
  });
}

/** Turned sideways and up, in radians, then distance and the point looked at. */
type View = { side: number; up: number; far: number; at: Vector3 };
const ANGLES: Record<Mode, [number, number]> = { whole: [0.46, 0.27], explode: [0.42, 0.24], cut: [0.09, 0.1] };
const LOWEST = -0.32;
const HIGHEST = 1.45;

/** This browser won't give us a 3D picture at all. Anything else that goes wrong is our own fault. */
export class No3D extends Error {}

export function createScene(host: HTMLElement, model: XrayPage, paint: Paint[], on: Options): Scene {
  // A new canvas each time: one that has given its 3D context back can't get another.
  const canvas = document.createElement("canvas");
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (error) {
    throw new No3D(String(error));
  }
  const undo: (() => void)[] = [];
  try {
    return build(renderer, canvas, host, model, paint, on, undo);
  } catch (error) {
    // Stop listening first, or giving the 3D context back looks like losing it.
    for (const step of undo) step();
    // Phones allow a page only a few of these: give it back.
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    throw error;
  }
}

function build(renderer: WebGLRenderer, canvas: HTMLCanvasElement, host: HTMLElement, model: XrayPage, paint: Paint[], on: Options, undo: (() => void)[]): Scene {
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  host.append(canvas);

  const world = new World();
  const camera = new PerspectiveCamera(24, 1, 10, 6000);
  const room = studio(renderer);
  world.environment = room.texture;
  // A near-black upper needs more light than a white one to show its shape.
  const { l: lightness } = new Color(model.colors.upper).getHSL({ h: 0, s: 0, l: 0 });
  const boost = 1 - smooth(0.02, 0.3, lightness);
  world.environmentIntensity = mix(0.56, 0.86, boost);
  const key = new DirectionalLight(0xffffff, mix(1.9, 2.3, boost));
  key.position.set(-120, 520, 330);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -300, right: 300, top: 420, bottom: -300, near: 50, far: 1400 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 1.2;
  key.shadow.radius = 6;
  const rim = new DirectionalLight(0xdfe9ff, mix(1.6, 2.4, boost));
  rim.position.set(140, 230, -420);
  const shade = new Mesh(new PlaneGeometry(2400, 2400), new ShadowMaterial({ opacity: 0.45 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = -0.05;
  shade.receiveShadow = true;
  const ground = floor();
  world.add(key, rim, shade, ground);

  const skins: Skins = { upper: sideView(paint, "upper", model.colors.upper), sole: sideView(paint, "sole", model.colors.foam), knit: knit(), grain: grain(), weave: model.shape.plate ? weave() : null };
  const shoe = buildShoe(model, skins);
  const { shape: S, layers } = shoe;
  world.add(shoe.group);
  // What each surface looks like when no layer is picked. Two layers never share one, or they would change together.
  const looks = new Map<MeshStandardMaterial, { layer: string; color: Color; strength: number }>();
  for (const layer of layers) {
    const own = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    layer.group.traverse((node) => {
      const mesh = node as Mesh;
      let look = mesh.material as MeshStandardMaterial | undefined;
      if (!look?.emissive) return;
      if (looks.has(look) && looks.get(look)!.layer !== layer.key) {
        if (!own.has(look)) {
          const copy = look.clone();
          // A copy brings its own cutting plane, which would never move.
          copy.clippingPlanes = look.clippingPlanes;
          own.set(look, copy);
        }
        mesh.material = look = own.get(look)!;
      }
      looks.set(look, { layer: layer.key, color: look.color.clone(), strength: look.emissiveIntensity });
    });
  }

  // ---------- measured heights ----------
  const X = (t: number) => t * LENGTH - LENGTH / 2;
  const FRONT = 3;
  const dims = new Group();
  const bar = (a: Vector3, b: Vector3, radius: number, color: number, order: number) => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, a.distanceTo(b), 8), new MeshBasicMaterial({ color, depthTest: false, transparent: true }));
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
    mesh.renderOrder = order;
    dims.add(mesh);
  };
  /** A bright line in a dark casing, so it reads on white foam and on black. */
  const line = (x0: number, y0: number, x1: number, y1: number, color: number, radius = 0.85, casing = 0.75) => {
    const a = new Vector3(x0, y0, FRONT);
    const b = new Vector3(x1, y1, FRONT);
    bar(a, b, radius + casing, 0x121212, 8);
    bar(a, b, radius, color, 9);
  };
  const { heel, forefoot, level } = S.measure;
  for (const { x, low, high } of [heel, forefoot]) {
    const at = x - LENGTH / 2;
    line(at, low, at, high, VOLT);
    line(at - 5, low, at + 5, low, VOLT);
    line(at - 5, high, at + 5, high, VOLT);
  }
  const hx = X(HEEL_AT);
  const fx = X(FOREFOOT_AT);
  // What the heel has on top of the forefoot's height is the drop.
  if (model.drop > 0) {
    line(fx, forefoot.high, fx, level, FLARE, 1);
    line(fx - 5, level, fx + 5, level, FLARE);
  }
  world.add(dims);

  // ---------- labels ----------
  const tagsFor = (mode: Mode): Tag[] =>
    mode === "explode"
      ? [...layers].reverse().map((layer) => ({ key: layer.key, text: layer.name, layer: layer.key, look: "layer" }))
      : mode === "cut"
        ? [
            { key: "heel", value: S.heel, text: " mm heel", look: "heel" },
            { key: "forefoot", value: S.fore, text: " mm forefoot", look: "forefoot" },
            { key: "drop", value: model.drop, text: " mm drop", look: "drop" }
          ]
        : [];
  const points: Record<string, Vector3> = {
    heel: new Vector3(hx, heel.low - 2, FRONT),
    forefoot: new Vector3(fx, forefoot.low - 2, FRONT),
    drop: new Vector3(fx, level + 2, FRONT)
  };
  const middles: Record<string, Vector3> = {
    heel: new Vector3(hx, (heel.low + heel.high) / 2, FRONT),
    forefoot: new Vector3(fx, (forefoot.low + forefoot.high) / 2, FRONT),
    drop: new Vector3(fx, (forefoot.high + level) / 2, FRONT)
  };

  // ---------- camera ----------
  let mode: Mode = "whole";
  let width = 0;
  let height = 0;
  let touched = false;
  let stretch = 1;
  const goal: View = { side: 0, up: 0.02, far: 1100, at: new Vector3(0, 60, 0) };
  const now: View = { ...goal, at: goal.at.clone() };
  const direction = (view: View) => new Vector3(Math.sin(view.side) * Math.cos(view.up), Math.sin(view.up), Math.cos(view.side) * Math.cos(view.up));
  const aim = (view: View, eye: PerspectiveCamera) => {
    eye.position.copy(view.at).addScaledVector(direction(view), view.far);
    eye.lookAt(view.at);
    eye.updateMatrixWorld();
  };
  /** Points round the shoe that must stay in the picture. */
  const extent = () => {
    const list: Vector3[] = [];
    const top = S.height + 4;
    for (const t of [0, 0.12, S.crown, 0.6, 0.8, 1]) {
      const z = mode === "cut" ? 0 : S.half(clamp(t, 0.02, 0.98), 1);
      const back = -S.half(clamp(t, 0.02, 0.98), -1);
      const high = t < 0.05 ? S.collarTop : t > 0.95 ? S.toeTop + 12 : S.top(t) + 4;
      for (const layer of mode === "explode" ? layers : [layers[layers.length - 1], layers[0]]) {
        const lift = mode === "explode" ? layer.gap * stretch : 0;
        const y = layer.key === "upper" ? Math.min(high, top) : layer.key === "outsole" ? 0 : S.wall(t);
        list.push(new Vector3(X(t), y + lift, z), new Vector3(X(t), y + lift, back));
      }
    }
    // Pull tabs stand out above the collar.
    const upper = mode === "explode" ? layers[layers.length - 1].gap * stretch : 0;
    for (const tab of model.tabs) for (const [x, y] of tab.p) list.push(new Vector3(X(x / 100), (y / 100) * LENGTH + upper + 3, 0));
    return list;
  };
  /** The view for this mode, with the shoe as large as the space allows. */
  const frame = (side: number, up: number): View => {
    const probe = camera.clone();
    const view: View = { side, up, far: 1000, at: new Vector3(0, 60, 0) };
    const list = extent();
    const spot = new Vector3();
    // Room for the labels: to the left of the layers or on both sides, and under and over the cut or on both sides of it.
    const two = twoColumns(width, height, layers.length);
    const wide = beside(width, height);
    const [left, right] = mode === "explode" ? [two || width >= 620 ? 0.2 : 0.02, two ? 0.2 : 0.035] : mode === "cut" && wide ? BESIDE.map((room) => room / width) : [0.035, 0.035];
    const [above, below] = mode === "cut" && !wide ? [Math.min(0.2, 40 / height), Math.min(0.35, 74 / height)] : [0.05, 0.06];
    for (let i = 0; i < 12; i++) {
      aim(view, probe);
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of list) {
        spot.copy(p).project(probe);
        x0 = Math.min(x0, spot.x); x1 = Math.max(x1, spot.x); y0 = Math.min(y0, spot.y); y1 = Math.max(y1, spot.y);
      }
      const half = Math.tan((probe.fov * Math.PI) / 360) * view.far;
      const cx = (x0 + x1) / 2 - (left - right);
      const cy = (y0 + y1) / 2 - (below - above);
      view.at.add(new Vector3(cx * half * probe.aspect, cy * half, 0).applyQuaternion(probe.quaternion));
      view.far *= Math.max((x1 - x0) / 2 / (1 - left - right), (y1 - y0) / 2 / (1 - above - below));
    }
    return view;
  };
  const go = (view: View, jump = false) => {
    Object.assign(goal, view, { at: view.at.clone() });
    if (jump || on.reduced) Object.assign(now, view, { at: view.at.clone() });
    wake();
  };
  /** This mode's own view on this screen: where Reset goes. */
  let own = goal;
  const fit = (jump = false) => {
    if (!width) return;
    own = frame(...ANGLES[mode]);
    go(own, jump);
  };
  /** The screen changed under a shoe that someone has turned or zoomed: it keeps that, on the new screen's own view. */
  const refit = () => {
    const was = own;
    own = frame(...ANGLES[mode]);
    goal.far = clamp((goal.far * own.far) / was.far, near(), far());
    goal.at.add(own.at).sub(was.at);
    keepIn();
    go(goal, resting);
  };
  const reset = () => {
    touched = false;
    fit();
  };
  const near = () => LENGTH * 0.9;
  // Any smaller and the labels cover the shoe.
  const far = () => own.far * 1.5;
  const zoomBy = (factor: number, x = width / 2, y = height / 2) => {
    const was = goal.far;
    goal.far = clamp(was * factor, near(), far());
    // Keep the point under the pointer where it is.
    const half = Math.tan((camera.fov * Math.PI) / 360) * (was - goal.far);
    goal.at.add(new Vector3(((x / width) * 2 - 1) * half * camera.aspect, (1 - (y / height) * 2) * half, 0).applyQuaternion(camera.quaternion));
    keepIn();
    touched = true;
    if (on.reduced) go(goal, true);
    wake();
  };
  const slide = (dx: number, dy: number) => {
    const each = (2 * Math.tan((camera.fov * Math.PI) / 360) * goal.far) / height;
    goal.at.add(new Vector3(-dx * each, dy * each, 0).applyQuaternion(camera.quaternion));
    keepIn();
    touched = true;
    wake();
  };
  /** The shoe can't be pushed out of sight: only so far from this mode's own view. */
  const keepIn = () => {
    const most = new Vector3(LENGTH / 2, mode === "explode" ? 200 : 80, 60);
    goal.at.sub(own.at).clamp(most.clone().negate(), most).add(own.at);
  };
  const spin = (side: number, up: number) => {
    goal.side += side;
    goal.up = clamp(goal.up + up, LOWEST, HIGHEST);
    touched = true;
    if (on.reduced) go(goal, true);
    wake();
  };

  let request = 0;
  let last = 0;
  let resting = true;
  let gone = false;
  let first = true;
  let watch: ResizeObserver | null = null;
  const listeners: [string, (event: never) => void][] = [];
  const stop = () => {
    gone = true;
    cancelAnimationFrame(request);
    watch?.disconnect();
    for (const [name, act] of listeners) canvas.removeEventListener(name, act as EventListener);
  };
  undo.push(stop);
  /** Nobody else would hear of an error in here: the browser calls these, not the page. */
  const guard = (run: () => void) => {
    try {
      run();
    } catch (error) {
      stop();
      // Drawing fails too when the browser has just taken the 3D away and hasn't said so yet.
      if (renderer.getContext().isContextLost()) on.onLost();
      else on.onBroken(error);
    }
  };

  // ---------- fingers and mouse ----------
  const ray = new Raycaster();
  const fingers = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number } | null = null;
  const spot = (event: PointerEvent | WheelEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const layerAt = ({ x, y }: { x: number; y: number }) => {
    ray.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    return ray.intersectObject(shoe.group, true).find((hit) => hit.object.userData.layer)?.object.userData.layer as string | undefined;
  };
  listeners.push(
    ["pointerdown", (event: PointerEvent) => {
      const p = spot(event);
      fingers.set(event.pointerId, p);
      start = fingers.size === 1 ? p : null;
      canvas.setPointerCapture(event.pointerId);
    }],
    ["pointermove", (event: PointerEvent) => {
      const was = fingers.get(event.pointerId);
      if (!was) return;
      const p = spot(event);
      if (fingers.size === 1) {
        if (event.buttons & 2 || event.shiftKey) slide(p.x - was.x, p.y - was.y);
        else spin((was.x - p.x) * 0.0085, (p.y - was.y) * 0.0065);
      } else if (fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
        const before = Math.hypot(was.x - other.x, was.y - other.y);
        const after = Math.hypot(p.x - other.x, p.y - other.y);
        if (before > 8 && after > 8) zoomBy(before / after, (p.x + other.x) / 2, (p.y + other.y) / 2);
        slide((p.x - was.x) / 2, (p.y - was.y) / 2);
      }
      fingers.set(event.pointerId, p);
      if (start && Math.hypot(p.x - start.x, p.y - start.y) > 6) start = null;
    }],
    ["pointerup", (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      const hit = start && mode === "explode" ? layerAt(spot(event)) : undefined;
      start = null;
      if (hit) on.onPick(hit);
    }],
    ["pointercancel", (event: PointerEvent) => { fingers.delete(event.pointerId); start = null; }],
    ["wheel", (event: WheelEvent) => {
      event.preventDefault();
      const p = spot(event);
      zoomBy(Math.exp(clamp(event.deltaY, -120, 120) * 0.0014), p.x, p.y);
    }],
    ["contextmenu", (event: Event) => event.preventDefault()],
    ["webglcontextlost", (event: Event) => { event.preventDefault(); gone = true; on.onLost(); }]
  );
  for (const [name, act] of listeners) canvas.addEventListener(name, act as EventListener, { passive: false });

  // ---------- drawing: only while something moves ----------
  let spread = 0;
  let cut = 0;
  let picked: string | null = null;
  const wake = () => {
    if (!request && !gone) request = requestAnimationFrame((time) => guard(() => draw(time)));
  };
  const seen = new Vector3();
  function draw(time: number) {
    request = 0;
    if (gone || !width) return;
    // By the clock, so a slow phone finishes a move as soon as a fast one, in fewer steps.
    const step = resting ? 16 : clamp(time - last, 1, 120);
    last = time;
    let moving = false;
    const toward = (value: number, to: number, speed: number, close: number) => {
      if (on.reduced || Math.abs(value - to) < close) return to;
      moving = true;
      return value + (to - value) * (1 - Math.exp(-step * speed));
    };
    const spread0 = spread;
    const cut0 = cut;
    spread = toward(spread, mode === "explode" ? 1 : 0, 0.008, 0.002);
    cut = toward(cut, mode === "cut" ? 1 : 0, 0.007, 0.004);
    const speed = fingers.size ? 0.04 : 0.0075;
    now.side = toward(now.side, goal.side, speed, 0.0006);
    now.up = toward(now.up, goal.up, speed, 0.0006);
    now.far = toward(now.far, goal.far, speed, 0.4);
    for (const axis of ["x", "y", "z"] as const) now.at[axis] = toward(now.at[axis], goal.at[axis], speed, 0.08);
    aim(now, camera);

    const open = cut > 0.97;
    shoe.plane.constant = cut === 0 ? 1e4 : open ? 0 : mix(75, 0, smooth(0, 0.97, cut));
    for (const layer of layers) {
      layer.group.position.y = layer.gap * stretch * spread;
      layer.cut.visible = open;
    }
    // From the far side there is no cut to measure.
    const facing = open && Math.cos(now.side) > 0.12;
    dims.visible = facing;
    ground.visible = shade.visible = camera.position.y > 1;
    if (first || spread !== spread0 || cut !== cut0) renderer.shadowMap.needsUpdate = true;
    renderer.render(world, camera);

    const places = new Map<string, Place>();
    const put = (id: string, x: number, y: number, z: number, shown: boolean) => {
      seen.set(x, y, z).project(camera);
      places.set(id, { x: ((seen.x + 1) * width) / 2, y: ((1 - seen.y) * height) / 2, shown });
    };
    if (mode === "explode") for (const layer of layers) put(layer.key, layer.anchor.x - LENGTH / 2, layer.anchor.y + layer.group.position.y, layer.anchor.z, spread > 0.75);
    if (mode === "cut") for (const [id, p] of Object.entries(beside(width, height) ? middles : points)) put(id, p.x, p.y, p.z, facing);
    on.onMove(places);
    if (first) {
      first = false;
      on.onFirstFrame();
    }
    resting = !moving;
    if (moving) wake();
  }

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    const opening = !width;
    width = w;
    height = h;
    // A tall screen has room to pull the layers further apart.
    stretch = clamp(1.65 - (w / h) * 0.55, 0.72, 1.55);
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Opens from the photo's own angle, then turns.
    if (opening) {
      touched = false;
      go(frame(0, 0.03), true);
    }
    // Turning a phone jumps to the new fit. Room appearing round a shoe that is still moving doesn't cut the move short.
    if (!touched) fit(!opening && resting);
    else refit();
  };
  watch = new ResizeObserver(() => guard(resize));
  watch.observe(host);
  resize();

  return {
    layers: layers.map(({ key: id, name, note }) => ({ key: id, name, note })),
    tags: tagsFor,
    mode(next) {
      mode = next;
      reset();
    },
    pick(layer) {
      picked = layer;
      // The others go dark, which shows on a shoe of any color.
      for (const [look, was] of looks) {
        const dim = picked && picked !== was.layer ? 0.16 : 1;
        look.color.copy(was.color).multiplyScalar(dim);
        look.emissiveIntensity = was.strength * dim;
      }
      wake();
    },
    turn: (sideways, up) => spin(sideways * 0.26, up * 0.16),
    zoom: (steps) => zoomBy(Math.pow(0.8, steps)),
    reset,
    wake,
    dispose() {
      stop();
      free(world);
      for (const skin of Object.values(skins)) skin?.dispose();
      room.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
