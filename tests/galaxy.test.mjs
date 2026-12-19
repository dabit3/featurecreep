import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { planets, safeAltitude, sectorBand, seededRandom } from '../public/src/features/galaxy/data.js';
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
