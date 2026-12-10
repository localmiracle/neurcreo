import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

// Build-time art tool. Pass the directory of a locally installed Three.js package.
const three = path.resolve(process.argv[2] || ".local/mockup-device/node_modules/three");
const output = path.join(process.cwd(), "assets/mockup-device");
const width = 1080, height = 1920;
const poses = [
  { id: "cover", x: 468, y: 1123, distance: 5.80, rotation: [8, -31, -13], align: "left", titleTop: 140 },
  { id: "angle", x: 610, y: 1189, distance: 6.34, rotation: [-12, 31, 16], align: "right", titleTop: 186 },
  { id: "hero", x: 540, y: 1110, distance: 5.53, rotation: [-6, -7, 2], align: "center", titleTop: 115 },
  { id: "tilt", x: 491, y: 1225, distance: 6.81, rotation: [20, 33, -21], align: "left", titleTop: 237 },
  { id: "close", x: 598, y: 1090, distance: 6.12, rotation: [-18, -38, 13], align: "right", titleTop: 133 },
];

function renderPhone(THREE, poses, width, height) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true, antialias: true, preserveDrawingBuffer: true,
  });
  const scene = new THREE.Scene();
  renderer.setSize(width, height);
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  const studio = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(28, 28, 28), new THREE.MeshBasicMaterial({ color: "#222531", side: THREE.BackSide }));
  studio.add(box);
  const softbox = (color, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(5), side: THREE.DoubleSide,
    }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  softbox("#f9e3be", 3.2, 8, -5, 1, 3.8);
  softbox("#9ab7eb", 2.4, 9.5, 5, 0, 1.5);
  softbox("#f2f2ef", 9, 2.2, 0, 6, 3);
  softbox("#ffe6bd", 4, .48, .6, -5, 3.6);
  softbox("#a2adb9", 1.8, 7, 1, -1, -5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.045).texture;
  scene.add(new THREE.HemisphereLight("#e6edff", "#272330", 1.25));
  function light(color, strength, x, y, z) {
    const source = new THREE.DirectionalLight(color, strength);
    source.position.set(x, y, z);
    scene.add(source);
  }
  light("#fff4d8", 2.4, -4, 6, 7);
  light("#9ebdeb", 2.1, 5, 3, 0.4);
  light("#efd0a0", 1.5, 2, -6, .5);
  const metal = (color, roughness, anisotropy = 0) => new THREE.MeshPhysicalMaterial({
    color, roughness, metalness: .86, anisotropy, anisotropyRotation: Math.PI / 2,
    clearcoat: .19, clearcoatRoughness: .29,
  });
  const titanium = metal("#777178", .33, .63);
  const edge = metal("#929098", .19);
  const button = metal("#827d81", .25, .6);
  const bevel = metal("#37343a", .28);
  const seam = new THREE.MeshStandardMaterial({ color: "#1d1b20", roughness: .67, metalness: .07 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#121319", roughness: .22, metalness: .24, clearcoat: .95, clearcoatRoughness: .12,
  });
  const black = new THREE.MeshBasicMaterial({ color: "#111119", toneMapped: false });
  const phone = new THREE.Group();
  scene.add(phone);

  function roundShape(w, h, radius) {
    const hw = w / 2, hh = h / 2, r = radius;
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return shape;
  }
  function shell(w, h, r, back, depth, chamfer, material, sides = material) {
    const geo = new THREE.ExtrudeGeometry(roundShape(w, h, r), {
      depth, bevelEnabled: chamfer > 0, bevelSize: chamfer, bevelThickness: chamfer,
      bevelSegments: 6, curveSegments: 24,
    });
    const object = new THREE.Mesh(geo, [material, sides]);
    object.position.z = back;
    phone.add(object);
    return object;
  }
  // Opposite faces and railing are modeled independently to catch light at different angles.
  shell(1.034, 2.174, .149, -.137, .111, .018, bevel, titanium);
  shell(1.037, 2.177, .151, -.030, .018, .008, edge, edge);
  shell(1.020, 2.159, .143, -.009, .009, .006, bevel, edge);
  shell(1.008, 2.147, .139, .002, .010, .004, glass);
  shell(1.034, 2.174, .149, -.145, .017, .007, titanium, bevel);
  const display = { w: .970, h: 2.105, z: .019, radius: .118 };
  const screen = new THREE.Mesh(new THREE.ShapeGeometry(roundShape(display.w, display.h, display.radius), 24), black);
  screen.position.z = display.z;
  phone.add(screen);

  for (const [side, centers] of [[1, [.38, .69]], [-1, [.37]]]) {
    for (const [i, center] of centers.entries()) {
      const rail = shell(.098, i ? .255 : .156, .037, -.073, .021, .007, seam, button);
      rail.rotation.y = side * Math.PI / 2;
      rail.position.set(side * .517, center, -.055);
      const key = shell(.082, i ? .226 : .132, .029, -.061, .016, .006, button, edge);
      key.rotation.y = side * Math.PI / 2;
      key.position.set(side * .524, center, -.055);
    }
    for (const seamY of [-.768, .801]) {
      const gasket = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .12), seam);
      gasket.position.set(.531 * side, seamY, -.076);
      phone.add(gasket);
    }
  }
  function bottomDetail(w, z, color, x) {
    const detail = new THREE.Mesh(new THREE.ShapeGeometry(roundShape(w, .037, .017), 8), color);
    detail.rotation.x = Math.PI / 2;
    detail.position.set(x, -1.093, z);
    phone.add(detail);
  }
  bottomDetail(.175, -.076, bevel, 0);
  bottomDetail(.142, -.076, black, 0);
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++)
    bottomDetail(.026, -.083, black, side * (.18 + .041 * i));
  const speaker = new THREE.Mesh(new THREE.ShapeGeometry(roundShape(.157, .012, .005), 8), seam);
  speaker.position.set(0, 1.069, .017);
  phone.add(speaker);

  const camera = new THREE.PerspectiveCamera(30, width / height, .1, 30);
  function project(x, y) {
    const point = phone.localToWorld(new THREE.Vector3(x, y, display.z)).project(camera);
    return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
  }
  return poses.map(pose => {
    camera.position.set(0, 0, pose.distance);
    camera.updateMatrixWorld();
    const ppu = height / (2 * pose.distance * Math.tan(Math.PI / 12));
    phone.position.set((pose.x - width / 2) / ppu, (height / 2 - pose.y) / ppu, 0);
    phone.rotation.set(...pose.rotation.map(THREE.MathUtils.degToRad), "ZXY");
    phone.updateMatrixWorld(true);
    renderer.render(scene, camera);
    const midX = display.w / 2, midY = display.h / 2;
    return {
      id: pose.id, align: pose.align, titleTop: pose.titleTop,
      quad: [[-midX, midY], [midX, midY], [midX, -midY], [-midX, -midY]].map(([x, y]) => project(x, y)),
      screenRatio: display.w / display.h,
      corner: display.radius / display.w,
      png: renderer.domElement.toDataURL("image/png").split(",")[1],
    };
  });
}
await fs.mkdir(output, { recursive: true });
const html = `<!doctype html><script type="module">import * as THREE from "/build/three.module.js";window.phoneRender=(...data)=>(${renderPhone.toString()})(THREE,...data);</script>`;
const server = http.createServer(async (req, res) => {
  if (!req.url.startsWith("/build/")) {
    res.writeHead(200, { "Content-Type": "text/html" }).end(html);
    return;
  }
  try {
    const data = await fs.readFile(path.join(three, "build", path.basename(req.url)));
    res.writeHead(200, { "Content-Type": "application/javascript" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 900 } });
  page.on("pageerror", e => console.error(e.message));
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForFunction(() => window.phoneRender);
  const renders = await page.evaluate(({poses,width,height}) => window.phoneRender(poses,width,height), {poses,width,height});
  const manifest = [];
  for (const { png, ...entry } of renders) {
    const image = Buffer.from(png, "base64");
    const alpha = await sharp(image).extractChannel(3).raw().toBuffer();
    let left = width, right = 0, top = height, bottom = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] <= 12) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (left < 32 || right > width - 32 || top < 315 || bottom > height - 33)
      throw Error(entry.id + " outside safe area: " + [left, top, right, bottom]);
    const crop = { left: left - 1, top: top - 1, width: right - left + 3, height: bottom - top + 3 };
    await sharp(image).extract(crop).webp({ lossless: true }).toFile(path.join(output, entry.id + ".webp"));
    manifest.push({ ...entry, ...crop });
    console.log(entry.id, crop);
  }
  await fs.writeFile(path.join(output, "poses.json"), JSON.stringify(manifest, null, 2) + "\n");
} finally {
  await browser.close();
  server.close();
}
