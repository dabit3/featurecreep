import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { planets, safeAltitude, sectorBand, seededRandom, terrainElevation, surfaceClearance } from '../public/src/features/galaxy/data.js';
import * as THREE from '../public/src/features/galaxy/vendor/three.module.js';
import { flightSpeed, guidedPosition } from '../public/src/features/galaxy/navigation.js';
import { orbitStart } from '../public/src/features/galaxy/camera.js';
import { alignToGate, buildRoute, crossesGate } from '../public/src/features/galaxy/course.js';
const require = createRequire(import.meta.url);
const sector = require('../api/sector.js');

function request(query,method='GET') {
  const result={headers:{}};
  const response={setHeader(key,value){result.headers[key]=value;},status(code){result.status=code;return this;},json(body){result.body=body;return this;}};
  sector({query,method},response);return result;
}

test('all eight worlds retain physical radii, including a 6371 km Earth',()=>{
  assert.equal(planets.length,8);assert.equal(new Set(planets.map(p=>p.id)).size,8);
  assert.equal(planets.find(p=>p.id==='earth').radius,6371);
  assert.ok(Math.abs(safeAltitude({x:0,y:0,z:64.71},{x:0,y:0,z:0},6371)-100)<1e-8);
  assert.equal(safeAltitude({x:0,y:0,z:0},{x:0,y:0,z:0},6371),0);
});

test('surface and atmospheric flight transition to different sector bands',()=>{
  assert.equal(sectorBand(1000),'orbit');assert.equal(sectorBand(100),'atmosphere');
  assert.equal(sectorBand(1),'surface');assert.equal(sectorBand(1,true),'atmosphere');
});

test('the router changes sector assignments without persistent player state',()=>{
  const orbit=request({planet:'earth',band:'orbit'}),surface=request({planet:'earth',band:'surface'}),mars=request({planet:'mars',band:'orbit'});
  for(const response of [orbit,surface,mars]){assert.equal(response.status,200);assert.equal(response.headers['Cache-Control'],'no-store');assert.equal(response.body.persistent,false);}
  assert.notEqual(orbit.body.instance,surface.body.instance);assert.notEqual(orbit.body.instance,mars.body.instance);
  assert.deepEqual(request({planet:'earth',band:'orbit'}).body,orbit.body);
});

test('the sector router rejects unknown and impossible handoffs',()=>{
  for(const query of [{planet:'pluto',band:'orbit'},{planet:'earth',band:'oops'},{planet:['earth'],band:'orbit'},{planet:'jupiter',band:'surface'}])assert.equal(request(query).status,400);
  assert.equal(request({planet:'earth',band:'orbit'},'POST').status,405);
});

test('procedural worlds are deterministic',()=>{
  const a=seededRandom(5),b=seededRandom(5);assert.deepEqual(Array.from({length:20},a),Array.from({length:20},b));
});

test('guided descents stay outside Earth from near, far, and opposite hemispheres',()=>{
  const center=new THREE.Vector3(54,7,-52),radius=63.71;
  const end=center.clone().add(new THREE.Vector3(0,-.4,radius+.005));
  for(const offset of [[0,0,-64],[0,100,0],[64,0,0],[0,0,200],[-60,0,22]]){
    const start=center.clone().add(new THREE.Vector3(...offset));
    for(let i=0;i<=100;i++)assert.ok(guidedPosition(start,end,center,i/100).distanceTo(center)>radius);
    assert.ok(guidedPosition(start,end,center,1).distanceTo(end)<1e-8);
  }
});

test('surface cameras and spacecraft stay above the pad and procedural hills',()=>{
  for(let x=-16;x<=16;x+=.25)for(let y=-16;y<=16;y+=.25){
    assert.ok(surfaceClearance(x,y)>terrainElevation(x,y)+.025);
    assert.ok(surfaceClearance(x,y)>=.08);
  }
});

test('a fast crossing counts inside the gate, not beside it or short of it', () => {
  const gate = { center: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, -1), radius: 1 };
  const start = new THREE.Vector3(0, 0, 10);
  assert.ok(crossesGate(start, new THREE.Vector3(1, 0, -10), gate));
  assert.ok(!crossesGate(start, new THREE.Vector3(3, 0, -10), gate));
  assert.ok(!crossesGate(start, new THREE.Vector3(0, 0, .01), gate));
});

test('Line up clears three gates and the portal above Earth on phone and desktop', () => {
  const center = new THREE.Vector3(54, 7, -52);
  const radius = planets.find(planet => planet.id === 'earth').radius / 100;
  for (const aspect of [390 / 844, 375 / 667, 16 / 9]) {
    for (const [key, dt] of [['KeyW', 1 / 60], ['ShiftLeft', .1]]) {
      const keys = new Set([key]);
      const ship = orbitStart(center, radius, aspect);
      const route = buildRoute(ship, radius);
      const attitude = new THREE.Quaternion();
      const forward = new THREE.Vector3();
      let speed = 4, leg = 0;
      for (let t = 0; t < 15 && leg < route.length; t += dt) {
        const start = ship.clone();
        alignToGate(attitude, ship, route[leg], dt);
        speed = flightSpeed(speed, keys, dt, false, false);
        ship.addScaledVector(forward.set(0, 0, -1).applyQuaternion(attitude), speed * dt);
        assert.ok(ship.distanceTo(center) > radius);
        if (crossesGate(start, ship, route[leg])) {
          leg++;
          speed = Math.max(9, speed + 3);
        }
      }
      assert.equal(leg, 4, `course failed with ${key} at aspect ${aspect}`);
    }
  }
});

test('releasing boost coasts toward cruise, while braking stops rather than reversing', () => {
  const cruise = flightSpeed(90, new Set(), .1, false, false);
  assert.ok(cruise > 25 && cruise < 90);
  for (const initial of [cruise, -8]) {
    let speed = initial;
    const brake = new Set(['Space', 'KeyW']);
    for (let i = 0; i < 20; i++) {
      speed = flightSpeed(speed, brake, .1, false, false);
      assert.ok(speed * initial >= 0);
    }
    assert.equal(speed, 0);
  }
});
