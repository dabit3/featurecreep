import * as THREE from './vendor/three.module.js';
import { seededRandom, surfaceClearance } from './data.js';
import { createEarthMaps } from './earth.js';
import { createSpacecraft, updateEngines } from './spacecraft.js';
import { createFlightCamera } from './camera.js';
import { createLandscape } from './landscape.js';
import { createContactShadow, createLandingGear, createLandingPad } from './landing-pad.js';

const vertex = `varying vec3 vNormal; varying vec3 vPosition;
void main(){ vNormal=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); vPosition=p.xyz; gl_Position=projectionMatrix*p; }`;

function glowTexture() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(255,255,255,1)'); gradient.addColorStop(.1,'rgba(255,255,255,.75)');
  gradient.addColorStop(.35,'rgba(255,255,255,.12)'); gradient.addColorStop(1,'rgba(255,255,255,0)');
  context.fillStyle = gradient; context.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(canvas);
}

function proceduralTexture(planet) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d'); const random = seededRandom(planet.seed);
  ctx.fillStyle = planet.color; ctx.fillRect(0,0,1024,512);
  if (planet.gas || planet.id === 'venus') {
    for (let y=0;y<512;y+=2) {
      const shade = Math.sin(y*.07)+Math.sin(y*.13+1)*.4;
      ctx.fillStyle = shade > 0 ? `rgba(255,239,210,${Math.abs(shade)*.17})` : `rgba(32,25,32,${Math.abs(shade)*.17})`;
      ctx.fillRect(0,y,1024,2+random()*5);
    }
    if (planet.id === 'jupiter') { ctx.fillStyle='#ac765b'; ctx.beginPath(); ctx.ellipse(720,320,63,23,-.06,0,Math.PI*2); ctx.fill(); }
  } else {
    for (let i=0;i<14000;i++) {
      const x=random()*1024,y=random()*512,r=random()*25+1;
      ctx.fillStyle = i%2 ? `rgba(28,18,18,${random()*.06})` : `rgba(255,222,191,${random()*.08})`;
      ctx.beginPath(); ctx.ellipse(x,y,r,r*.6,0,0,Math.PI*2); ctx.fill();
    }
    ctx.fillStyle='#e2dcd2aa'; ctx.fillRect(0,0,1024,planet.id==='mars'?13:3);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

export function createUniverse(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.setSize(innerWidth,innerHeight); renderer.setClearColor('#02050a');
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.01,16000);
  scene.add(camera);
  const sunDirection = new THREE.Vector3(-.82, .56, -.33).normalize();
  const sunlight = new THREE.DirectionalLight('#fff1d9', 4.1);
  sunlight.position.copy(sunDirection);
  const bounce = new THREE.DirectionalLight('#80bbff', 1.25);
  bounce.position.set(1, -.25, .65);
  scene.add(sunlight, bounce, new THREE.HemisphereLight('#c7deff', '#3c5a86', .86));
  const starTexture=glowTexture();
  const random=seededRandom(431);
  const starsGeometry=new THREE.BufferGeometry(); const positions=[],colors=[];
  const starCount=innerWidth<700?6500:15000;
  for (let i=0;i<starCount;i++) {
    const theta=random()*Math.PI*2, u=random()*2-1, distance=1800+random()*4200;
    const lat=Math.acos(u);
    positions.push(distance*Math.sin(lat)*Math.cos(theta),distance*Math.cos(lat),distance*Math.sin(lat)*Math.sin(theta));
    const color=new THREE.Color().setHSL(.53+random()*.18,.1+random()*.3,.42+random()*.5);
    colors.push(color.r,color.g,color.b);
  }
  starsGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  starsGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const stars=new THREE.Points(starsGeometry,new THREE.PointsMaterial({size:3.3,vertexColors:true,map:starTexture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(stars);

  // A deterministic, three-dimensional spiral galaxy surrounds the local scene.
  const galaxyPositions=[],galaxyColors=[];
  for(let i=0;i<(innerWidth<700?9000:22000);i++) {
    const radius=Math.pow(random(),.65)*4200+600,arm=i%4;
    const angle=radius*.0011+arm*Math.PI*.5+(random()-.5)*.65;
    galaxyPositions.push(Math.cos(angle)*radius,(random()-.5)*(500-radius*.065),Math.sin(angle)*radius);
    const color=new THREE.Color().setHSL(.57+random()*.12,.2+random()*.28,.15+random()*.4); galaxyColors.push(color.r,color.g,color.b);
  }
  const galaxyGeometry=new THREE.BufferGeometry();galaxyGeometry.setAttribute('position',new THREE.Float32BufferAttribute(galaxyPositions,3));galaxyGeometry.setAttribute('color',new THREE.Float32BufferAttribute(galaxyColors,3));
  const galaxy=new THREE.Points(galaxyGeometry,new THREE.PointsMaterial({size:12,vertexColors:true,map:starTexture,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));galaxy.rotation.set(.27,.1,.42);scene.add(galaxy);
  const skyMap = new THREE.TextureLoader().load(new URL('./textures/milky-way.webp', import.meta.url).href);
  skyMap.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 32),
    new THREE.MeshBasicMaterial({map: skyMap, side: THREE.BackSide, depthWrite: false, toneMapped: false, color: 0x526383}));
  sky.renderOrder = -1;
  sky.rotation.set(.03, 1.72, .52, 'ZXY');
  scene.add(sky);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({map:starTexture, color:'#fff3d9', blending:THREE.AdditiveBlending, depthWrite:false}));
  sun.scale.set(520,520,1);
  scene.add(sun);

  const planetRoot = new THREE.Group();scene.add(planetRoot);
  const surfaceRoot = new THREE.Group();scene.add(surfaceRoot);
  const center=new THREE.Vector3(54,7,-52);
  let horizon, cloudDeck=false, skyColor='#668397';
  const cloudMap = new THREE.TextureLoader().load(new URL('./textures/clouds.png',import.meta.url).href);
  cloudMap.colorSpace=THREE.SRGBColorSpace;
  const earth = createEarthMaps(renderer, cloudMap, sunDirection);
  const moonMap = new THREE.TextureLoader().load(new URL('./textures/moon.webp',import.meta.url).href);
  moonMap.colorSpace = THREE.SRGBColorSpace;
  const pad = createLandingPad();
  const shadow = createContactShadow();
  pad.add(shadow);
  shadow.position.z = .051;
  scene.add(pad);
  const disposeObject = group => {
    group.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      object.geometry?.dispose();
      const map = object.material?.map;
      if (map && map !== cloudMap && map !== moonMap) map.dispose();
      object.material?.normalMap?.dispose();
      object.material?.dispose();
    });
    group.clear();
  };

  function setPlanet(planet) {
    disposeObject(planetRoot); disposeObject(surfaceRoot);
    cloudDeck=!!planet.gas;
    skyColor=planet.id==='earth'?'#adc0cf':planet.id==='mars'?'#d7966b':planet.atmosphere;
    const radius=planet.radius/100;
    // Keep a common angular size at arrival while preserving physical globe radii.
    center.set(radius*.8476,radius*.1099,-radius*.8162);
    const isEarth = planet.id === 'earth';
    const globe = isEarth ? earth.createGlobe(radius) : new THREE.Mesh(
      new THREE.SphereGeometry(radius, 128, 80),
      new THREE.MeshStandardMaterial({map: planet.id==='mars'
        ? new THREE.TextureLoader().load(new URL('./textures/mars.webp',import.meta.url).href)
        : proceduralTexture(planet), roughness: .93}));
    if (!isEarth) globe.material.map.colorSpace = THREE.SRGBColorSpace;
    globe.position.copy(center);
    globe.rotation.set(.24, isEarth ? 3.85 : .7, .12);
    planetRoot.add(globe);
    const atmosphere = isEarth ? earth.createLimb(radius) : new THREE.Mesh(new THREE.SphereGeometry(radius*1.02,96,64),new THREE.ShaderMaterial({
      vertexShader:vertex,
      fragmentShader:`varying vec3 vNormal; varying vec3 vPosition; uniform vec3 color;
      void main(){float f=pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(-vPosition)))),4.);gl_FragColor=vec4(color,f*.7);}`,
      uniforms:{color:{value:new THREE.Color(planet.atmosphere)}},transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,
    }));atmosphere.position.copy(center);planetRoot.add(atmosphere);
    if(planet.rings) {
      const ringGeometry=new THREE.RingGeometry(radius*1.25,radius*2.05,180,1);
      const ringColors=[];
      for(let i=0;i<ringGeometry.attributes.position.count;i++){const p=new THREE.Vector3().fromBufferAttribute(ringGeometry.attributes.position,i); const f=(p.length()/radius-1.25)/.8; const color=new THREE.Color().setHSL(.11,.25,.35+Math.sin(f*58)*.1+f*.2);ringColors.push(color.r,color.g,color.b);}
      ringGeometry.setAttribute('color',new THREE.Float32BufferAttribute(ringColors,3));
      const ring=new THREE.Mesh(ringGeometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.82,roughness:1}));ring.rotation.set(-1.2,.25,-.3);ring.position.copy(center);planetRoot.add(ring);
    }
    if (isEarth) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(radius * .134, 40, 24),
        new THREE.MeshStandardMaterial({ map: moonMap, roughness: 1 }));
      moon.position.set(-2.9, .7, -1.5).multiplyScalar(radius).add(center);
      planetRoot.add(moon);
    }

    surfaceRoot.position.copy(center);
    surfaceRoot.position.z += radius;
    pad.position.copy(surfaceRoot.position);
    horizon = null;
    if (cloudDeck) {
      const geometry = new THREE.PlaneGeometry(32, 32);
      const material = new THREE.MeshStandardMaterial({
        color: planet.color, map: cloudMap, transparent: true, opacity: .6,
        depthWrite: false, side: THREE.DoubleSide,
      });
      for (let i = 0; i < 5; i++) {
        const layer = new THREE.Mesh(geometry, material);
        layer.position.z = -i * .25;
        layer.rotation.z = i * .6;
        surfaceRoot.add(layer);
      }
    } else {
      horizon = createLandscape(surfaceRoot, planet);
    }
    surfaceRoot.visible = false;
    return radius;
  }

  const portal=new THREE.Group();scene.add(portal);
  const portalRings=[];
  for(let i=0;i<4;i++){
    const torus=new THREE.Mesh(new THREE.TorusGeometry(13+i*.36,.07+(i===0?.13:0),8,150),new THREE.MeshBasicMaterial({color:i%2?0xa8d4ff:0x8cf4db,transparent:true,opacity:1-i*.19,blending:THREE.AdditiveBlending,depthWrite:false}));torus.rotation.set(i*.07,i*.06,0);portal.add(torus);portalRings.push(torus);
  }
  const portalDisk=new THREE.Mesh(new THREE.CircleGeometry(13,100),new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},vertexShader:`varying vec2 uv2;void main(){uv2=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uv2;uniform float time;void main(){vec2 p=uv2-.5;float r=length(p)*2.;float a=atan(p.y,p.x);float wave=sin(a*6.+r*36.-time*2.4)*.5+.5;float spiral=pow(wave,6.)*pow(r,1.3);float edge=pow(r,8.);vec3 color=mix(vec3(.015,.025,.05),vec3(.12,.6,.7),spiral*.34+edge*.7);gl_FragColor=vec4(color,.9);}`,
    transparent:true,side:THREE.DoubleSide,depthWrite:false,
  }));portal.add(portalDisk);
  const portalHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:starTexture,color:0x54dbd0,transparent:true,opacity:.35,blending:THREE.AdditiveBlending,depthWrite:false}));portalHalo.scale.set(65,65,1);portal.add(portalHalo);

  const ship = createSpacecraft(starTexture);
  const gear = createLandingGear();
  ship.add(gear);
  scene.add(ship);
  const follow = createFlightCamera(camera, ship);
  const tunnel=new THREE.Group();camera.add(tunnel);tunnel.visible=false;
  const tunnelRings=[];
  for(let i=0;i<36;i++){
    const r=new THREE.Mesh(new THREE.TorusGeometry(14+(i%3),.05,4,60),new THREE.MeshBasicMaterial({color:i%3===0?0xc2aaff:0x6bdbeb,transparent:true,opacity:.2+(i%4)*.1,blending:THREE.AdditiveBlending,depthWrite:false}));r.position.z=-i*22-20;r.rotation.z=i*.34;tunnel.add(r);tunnelRings.push(r);
  }
  const streaks=[];for(let i=0;i<400;i++){const a=random()*Math.PI*2,r=6+random()*35,z=-random()*800;streaks.push(Math.cos(a)*r,Math.sin(a)*r,z,Math.cos(a)*r,Math.sin(a)*r,z-4-random()*30);}
  const streakGeometry=new THREE.BufferGeometry();streakGeometry.setAttribute('position',new THREE.Float32BufferAttribute(streaks,3));const streakLines=new THREE.LineSegments(streakGeometry,new THREE.LineBasicMaterial({color:0xa3e5ff,transparent:true,opacity:.6,blending:THREE.AdditiveBlending}));tunnel.add(streakLines);

  function resize() {camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
  window.addEventListener('resize',resize);
  let elapsed=0,qualityTime=0,qualityFrames=0;
  function animate(dt,state) {
    const {speed, warping, warpTime, surface, planetRadius, reducedMotion, flying, thrust} = state;
    elapsed+=dt;
    // Adapt fill rate on integrated/software renderers without changing the UI.
    if(dt>0){qualityTime+=dt;qualityFrames++;if(qualityTime>2){
      if(qualityFrames/qualityTime<28&&renderer.getPixelRatio()>.65){renderer.setPixelRatio(Math.max(.65,renderer.getPixelRatio()*.8));renderer.setSize(innerWidth,innerHeight);galaxyGeometry.setDrawRange(0,Math.floor(galaxyGeometry.attributes.position.count*.65));}
      qualityTime=0;qualityFrames=0;
    }}
    follow(dt, state);
    const onGround = surface && !cloudDeck;
    if (surface) sunlight.position.set(-.86, .61, .95);
    else sunlight.position.copy(sunDirection);
    gear.visible = onGround && state.parked;
    pad.visible = onGround;
    shadow.visible = gear.visible;
    if (gear.visible) {
      const clearance = Math.max(0, ship.position.z - pad.position.z - .085);
      shadow.material.opacity = 1 / (1 + clearance * 32);
      shadow.scale.setScalar(1 + clearance * 2);
    }
    if (surface && !cloudDeck) {
      const height = surfaceClearance(camera.position.x - center.x, camera.position.y - center.y);
      camera.position.z = Math.max(camera.position.z, surfaceRoot.position.z + height);
      if (horizon) horizon.position.copy(camera.position).sub(surfaceRoot.position);
    }
    updateEngines(ship, Math.min(1, thrust + Math.abs(speed) / 105));
    sky.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(sunDirection, 6000);
    if(state.portalTarget)portal.position.copy(state.portalTarget);
    else portal.position.set(-1.55, .72, .24).multiplyScalar(planetRadius).add(center);
    portal.lookAt(camera.position);
    portal.scale.setScalar(planetRadius / 63.71);
    if (!reducedMotion) {
      portalRings.forEach((r,i) => { r.rotation.z = elapsed * (.08 + i * .03); });
      portalDisk.material.uniforms.time.value = elapsed;
      earth.advance(dt);
    }
    surfaceRoot.visible = surface;
    planetRoot.visible = !surface && !warping;
    portal.visible = flying && planetRoot.visible && state.portalOpen;
    sky.visible = sun.visible = stars.visible = galaxy.visible = planetRoot.visible;
    if (surface) {
      if (!scene.fog) {
        scene.background = new THREE.Color(skyColor);
        scene.fog = new THREE.FogExp2(skyColor, cloudDeck ? .18 : .14);
      }
    } else {
      scene.background = null;
      scene.fog = null;
    }
    tunnel.visible = warping;
    if (warping) {
      const time = reducedMotion ? 0 : warpTime;
      tunnelRings.forEach((r, i) => {
        r.position.z = -((i * 22 - time * 180) % 792 + 792) % 792 - 10;
        r.rotation.z = i * .34 + time * .35;
      });
      streakLines.position.z = (time * 250) % 200;
    }
    renderer.render(scene,camera);
  }
  return {renderer,scene,camera,center,setPlanet,animate,ship,portal,earth};
}
