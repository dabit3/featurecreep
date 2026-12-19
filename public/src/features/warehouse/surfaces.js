import * as THREE from '../galaxy/vendor/three.module.js';
import { seededRandom } from '../galaxy/data.js';

export function painted(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function lightMap() {
  const map = painted(512, 256, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#273342');
    sky.addColorStop(.36, '#688198');
    sky.addColorStop(.55, '#151d24');
    sky.addColorStop(1, '#504234');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#ffdfaf' : '#d1f1ff';
      ctx.fillRect(i * 64, 46, 48, 11);
      ctx.fillRect(i * 64, 64, 48, 2);
    }
    ctx.fillStyle = '#cceeff';
    ctx.fillRect(240, 94, 110, 44);
    ctx.fillStyle = '#fff1d3';
    ctx.fillRect(5, 72, 20, 78);
  });
  map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}

export function deckPaint() {
  const random = seededRandom(2026);
  const map = painted(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#424b53';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = 'rgba(255,255,255,' + random() * .045 + ')';
        ctx.fillRect(i * 256, j * 256, 256, 256);
        ctx.strokeStyle = '#242932';
        ctx.strokeRect(i * 256, j * 256, 256, 256);
        ctx.fillStyle = '#25282d';
        for (const x of [8, 244]) for (const y of [8, 244]) {
          ctx.fillRect(i * 256 + x, j * 256 + y, 4, 4);
        }
      }
    }
    ctx.fillStyle = '#b48139';
    for (const x of [110, 898]) {
      ctx.fillRect(x, 0, 16, h);
      for (let y = 0; y < h; y += 64) ctx.fillRect(x - 9, y, 4, 34);
    }
    for (let i = 0; i < 35000; i++) {
      ctx.fillStyle = i % 2 ? '#0000001a' : '#f2f4ff11';
      ctx.fillRect(random() * w, random() * h, 1 + random() ** 9 * 21, 1 + random());
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  return map;
}

export function haloMap() {
  return painted(128, 128, ctx => {
    const ramp = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
    ramp.addColorStop(0, '#ffffff');
    ramp.addColorStop(.32, '#ffffff8c');
    ramp.addColorStop(1, '#ffffff00');
    ctx.fillStyle = ramp;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function sign(text, background, color, small = '') {
  return painted(512, 256, ctx => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = '900 184px sans-serif';
    ctx.fillText(text, 256, small ? 172 : 195, 476);
    if (small) {
      ctx.font = 'bold 32px monospace';
      ctx.fillText(small, 256, 225, 480);
    }
  });
}

// Combine repeated parts by surface and primitive, not by location.
export function kit(parent) {
  const box = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 16);
  const finishes = {
    steel: new THREE.MeshStandardMaterial({ metalness: .72, roughness: .36 }),
    paint: new THREE.MeshStandardMaterial({ metalness: .28, roughness: .54 }),
    lamp: new THREE.MeshBasicMaterial({ toneMapped: false }),
  };
  const batches = new Map();
  function part(x, y, z, w, h, d, color, finish = 'paint', tilt = 0, round = false) {
    const key = finish + (round ? '/tube' : '/box');
    if (!batches.has(key)) batches.set(key, { geometry: round ? tube : box, finish, instances: [] });
    const pose = new THREE.Object3D();
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.z = tilt;
    pose.updateMatrix();
    batches.get(key).instances.push({ matrix: pose.matrix, color: new THREE.Color(color) });
  }
  function build() {
    for (const { geometry, finish, instances } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, finishes[finish], instances.length);
      instances.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.receiveShadow = finish !== 'lamp';
      parent.add(mesh);
    }
  }
  return { part, build };
}

export function panel(parent, map, w, h, x, y, z, illuminated = false) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), illuminated
    ? new THREE.MeshBasicMaterial({ map })
    : new THREE.MeshStandardMaterial({ map, roughness: .55, metalness: .15 }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
