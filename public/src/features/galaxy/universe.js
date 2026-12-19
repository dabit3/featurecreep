import * as THREE from './vendor/three.module.js';
import { seededRandom, terrainElevation, surfaceClearance } from './data.js';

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
  renderer.setSize(innerWidth,innerHeight); renderer.setClearColor('#03070d');
  renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.28;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(53,innerWidth/innerHeight,.008,16000);
  scene.add(camera);
  scene.add(new THREE.AmbientLight('#b8d5ff',.20));
  const sunlight = new THREE.DirectionalLight('#fff0d9',3.5); sunlight.position.set(-150,110,180); scene.add(sunlight);
  const shipLight = new THREE.PointLight('#b8d6ff',35,30,1); scene.add(shipLight);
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
  const sun=new THREE.Sprite(new THREE.SpriteMaterial({map:starTexture,color:'#cce5ff',transparent:true,opacity:.65,blending:THREE.AdditiveBlending,depthWrite:false}));sun.position.set(-1300,850,-2600);sun.scale.set(500,500,1);scene.add(sun);

  const planetRoot = new THREE.Group();scene.add(planetRoot);
  const surfaceRoot = new THREE.Group();scene.add(surfaceRoot);
  const center=new THREE.Vector3(54,7,-52);
  let globe,clouds,atmosphere,ring,moon,orbit,terrain,cloudDeck=false,skyColor='#668397';
  const earthMap = new THREE.TextureLoader().load(new URL('./textures/earth.jpg',import.meta.url).href);
  earthMap.colorSpace=THREE.SRGBColorSpace; earthMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const cloudMap = new THREE.TextureLoader().load(new URL('./textures/clouds.png',import.meta.url).href);
  cloudMap.colorSpace=THREE.SRGBColorSpace;
  const disposeObject=(group)=>{ group.traverse(object=>{object.geometry?.dispose(); if(object.material){ for(const material of Array.isArray(object.material)?object.material:[object.material]) {if(material.map&&material.map!==earthMap&&material.map!==cloudMap&&material.map!==starTexture)material.map.dispose();material.dispose();} }});group.clear(); };

  function setPlanet(planet) {
    disposeObject(planetRoot); disposeObject(surfaceRoot);
    cloudDeck=!!planet.gas;skyColor=planet.gas?planet.atmosphere:'#668397';
    const radius=planet.radius/100;
    // Keep a common angular size at arrival while preserving physical globe radii.
    center.set(radius*.8476,radius*.1099,-radius*.8162);
    const map=planet.id==='earth'?earthMap:proceduralTexture(planet);
    globe=new THREE.Mesh(new THREE.SphereGeometry(radius,128,80),new THREE.MeshPhongMaterial({map,color:0xffffff,shininess:planet.id==='earth'?16:3,specular:planet.id==='earth'?0x365d73:0x111111}));
    globe.position.copy(center);globe.rotation.set(0,planet.id==='earth'?3.7:.7,.12);planetRoot.add(globe);
    clouds=null;
    if(planet.id==='earth') {
      clouds=new THREE.Mesh(new THREE.SphereGeometry(radius*1.006,96,64),new THREE.MeshPhongMaterial({map:cloudMap,transparent:true,opacity:.72,depthWrite:false,shininess:0}));clouds.position.copy(center);clouds.rotation.copy(globe.rotation);planetRoot.add(clouds);
    }
    atmosphere=new THREE.Mesh(new THREE.SphereGeometry(radius*1.038,96,64),new THREE.ShaderMaterial({
      vertexShader:vertex,
      fragmentShader:`varying vec3 vNormal; varying vec3 vPosition; uniform vec3 color;
      void main(){float f=pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(-vPosition)))),4.);gl_FragColor=vec4(color,f*.7);}`,
      uniforms:{color:{value:new THREE.Color(planet.atmosphere)}},transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,
    }));atmosphere.position.copy(center);planetRoot.add(atmosphere);
    ring=null;
    if(planet.rings) {
      const ringGeometry=new THREE.RingGeometry(radius*1.25,radius*2.05,180,1);
      const ringColors=[];
      for(let i=0;i<ringGeometry.attributes.position.count;i++){const p=new THREE.Vector3().fromBufferAttribute(ringGeometry.attributes.position,i); const f=(p.length()/radius-1.25)/.8; const color=new THREE.Color().setHSL(.11,.25,.35+Math.sin(f*58)*.1+f*.2);ringColors.push(color.r,color.g,color.b);}
      ringGeometry.setAttribute('color',new THREE.Float32BufferAttribute(ringColors,3));
      ring=new THREE.Mesh(ringGeometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.82,roughness:1}));ring.rotation.set(-1.2,.25,-.3);ring.position.copy(center);planetRoot.add(ring);
    }
    moon=new THREE.Mesh(new THREE.SphereGeometry(radius*.18,32,24),new THREE.MeshStandardMaterial({color:0x8b8b87,roughness:1}));moon.position.copy(center).add(new THREE.Vector3(-radius*2.9,radius*.7,-radius*1.5));planetRoot.add(moon);
    const orbitPoints=[];for(let i=0;i<=200;i++){const a=i/200*Math.PI*2;orbitPoints.push(new THREE.Vector3(Math.cos(a)*radius*1.55,Math.sin(a)*radius*.2,Math.sin(a)*radius*1.55));}
    orbit=new THREE.Line(new THREE.BufferGeometry().setFromPoints(orbitPoints),new THREE.LineDashedMaterial({color:0x769da9,transparent:true,opacity:.22,dashSize:2,gapSize:2}));orbit.computeLineDistances();orbit.position.copy(center);orbit.rotation.z=.18;planetRoot.add(orbit);

    // A small procedural landing zone supplies local detail without pretending to
    // contain street-level Earth data. The geographic globe remains the orbit view.
    const terrainSize=32,segments=100,geometry=new THREE.PlaneGeometry(terrainSize,terrainSize,segments,segments);
    const arr=geometry.attributes.position;const rng=seededRandom(planet.seed);
    for(let i=0;i<arr.count;i++){const x=arr.getX(i),y=arr.getY(i);arr.setZ(i,terrainElevation(x,y)+rng()*.025);}
    geometry.computeVertexNormals();
    terrain=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial(cloudDeck?{color:planet.color,map:cloudMap,roughness:1,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide}:{color:planet.id==='earth'?0x536154:planet.color,roughness:.98,flatShading:true}));
    surfaceRoot.add(terrain);surfaceRoot.position.copy(center).add(new THREE.Vector3(0,0,radius));
    if(cloudDeck){
      for(let i=1;i<5;i++){const layer=terrain.clone();layer.geometry=geometry.clone();layer.material=terrain.material.clone();layer.position.z=-i*.25;layer.rotation.z=i*.6;surfaceRoot.add(layer);}
    }else{
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.025,48),new THREE.MeshStandardMaterial({color:0x1d3139,metalness:.6,roughness:.5}));pad.rotation.x=Math.PI/2;pad.position.z=.025;surfaceRoot.add(pad);
    const padRing=new THREE.Mesh(new THREE.TorusGeometry(.44,.009,6,60),new THREE.MeshBasicMaterial({color:0xb9ffd9}));padRing.position.z=.047;surfaceRoot.add(padRing);
    const crossGeometry=new THREE.BoxGeometry(.3,.035,.006);const crossMaterial=new THREE.MeshBasicMaterial({color:0xc5f5d2});const h1=new THREE.Mesh(crossGeometry,crossMaterial);h1.position.set(0,0,.049);surfaceRoot.add(h1);const h2=h1.clone();h2.rotation.z=Math.PI/2;surfaceRoot.add(h2);
    }
    surfaceRoot.visible=false;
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

  const ship=new THREE.Group();scene.add(ship);
  const hullMat=new THREE.MeshStandardMaterial({color:0x8e9da4,metalness:.75,roughness:.46,flatShading:true});
  const darkMat=new THREE.MeshStandardMaterial({color:0x253039,metalness:.8,roughness:.5});
  const orangeMat=new THREE.MeshStandardMaterial({color:0xd2a16a,metalness:.4,roughness:.45});
  const points=new Float32Array([0,.45,-3.4,-.7,-.12,1.7,.7,-.12,1.7, 0,.45,-3.4,.7,-.12,1.7,0,.7,.7, 0,.45,-3.4,0,.7,.7,-.7,-.12,1.7, -.7,-.12,1.7,0,.7,.7,.7,-.12,1.7]);
  const hullGeo=new THREE.BufferGeometry();hullGeo.setAttribute('position',new THREE.BufferAttribute(points,3));hullGeo.computeVertexNormals();ship.add(new THREE.Mesh(hullGeo,hullMat));
  for(const side of [-1,1]) {
    const wingGeo=new THREE.BufferGeometry();wingGeo.setAttribute('position',new THREE.Float32BufferAttribute([side*.4,0,-1,side*3.4,-.25,2.1,side*.6,0,1.4,side*.4,-.08,-1,side*.6,-.08,1.4,side*3.4,-.33,2.1,side*.4,0,-1,side*.4,-.08,-1,side*3.4,-.33,2.1,side*.4,0,-1,side*3.4,-.33,2.1,side*3.4,-.25,2.1],3));wingGeo.computeVertexNormals();ship.add(new THREE.Mesh(wingGeo,hullMat));
    const nacelle=new THREE.Mesh(new THREE.BoxGeometry(.48,.38,2.3),darkMat);nacelle.position.set(side*1.65,-.06,.95);ship.add(nacelle);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,1.7),orangeMat);stripe.position.set(side*1.65,.145,.85);ship.add(stripe);
    const engine=new THREE.Mesh(new THREE.CylinderGeometry(.14,.18,.12,16),new THREE.MeshBasicMaterial({color:0xafffff}));engine.rotation.x=Math.PI/2;engine.position.set(side*1.65,-.06,2.13);ship.add(engine);
    const plume=new THREE.Sprite(new THREE.SpriteMaterial({map:starTexture,color:0x6ee7ff,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));plume.position.set(side*1.65,-.06,2.4);plume.scale.set(.8,1.9,1);plume.name='plume';ship.add(plume);
  }
  const cockpit=new THREE.Mesh(new THREE.SphereGeometry(.33,16,12),new THREE.MeshStandardMaterial({color:0x143843,emissive:0x153d49,emissiveIntensity:.4,metalness:.85,roughness:.15}));cockpit.scale.set(1,.6,2.6);cockpit.position.set(0,.45,-.55);ship.add(cockpit);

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
  function animate(dt,{position,quaternion,speed,warping,warpTime,firstPerson,surface,planetRadius,reducedMotion}) {
    elapsed+=dt;
    // Adapt fill rate on integrated/software renderers without changing the UI.
    if(dt>0){qualityTime+=dt;qualityFrames++;if(qualityTime>2){
      if(qualityFrames/qualityTime<28&&renderer.getPixelRatio()>.65){renderer.setPixelRatio(Math.max(.65,renderer.getPixelRatio()*.8));renderer.setSize(innerWidth,innerHeight);galaxyGeometry.setDrawRange(0,Math.floor(galaxyGeometry.attributes.position.count*.65));}
      qualityTime=0;qualityFrames=0;
    }}
    ship.position.copy(position);ship.quaternion.copy(quaternion);ship.visible=!firstPerson&&!warping;
    ship.scale.setScalar(surface?.028:1);
    const cameraOffset=new THREE.Vector3(0,surface?(firstPerson?.018:.13):firstPerson?.3:3.2,surface?(firstPerson?-.025:.32):firstPerson?-1:11).applyQuaternion(quaternion);
    const cameraTarget=new THREE.Vector3(0,surface?.018:firstPerson?.3:1.1,surface?-2:firstPerson?-30:-35).applyQuaternion(quaternion).add(position);
    const targetPosition=position.clone().add(cameraOffset);
    camera.position.lerp(targetPosition,1-Math.exp(-dt*8));camera.up.set(0,1,0).applyQuaternion(quaternion);camera.lookAt(cameraTarget);
    if(surface&&!cloudDeck){camera.position.z=Math.max(camera.position.z,surfaceRoot.position.z+surfaceClearance(camera.position.x-center.x,camera.position.y-center.y));camera.lookAt(cameraTarget);}
    shipLight.position.copy(position).add(new THREE.Vector3(-2,5,7).applyQuaternion(quaternion));
    portal.position.copy(center).add(new THREE.Vector3(-planetRadius*1.55,planetRadius*.18,planetRadius*1.8));portal.lookAt(camera.position);
    portal.scale.setScalar(Math.max(.55,planetRadius/63.71));
    if(!reducedMotion){portalRings.forEach((r,i)=>{r.rotation.z=elapsed*(.08+i*.03);});portalDisk.material.uniforms.time.value=elapsed; if(clouds)clouds.rotation.y+=dt*.0015;}
    surfaceRoot.visible=surface;
    globe.visible=!surface; if(clouds)clouds.visible=!surface;atmosphere.visible=!surface; if(ring)ring.visible=!surface;orbit.visible=!surface;moon.visible=!surface;
    if(surface){scene.background=new THREE.Color(skyColor);scene.fog=new THREE.FogExp2(skyColor,cloudDeck?.18:.042);portal.visible=false;stars.visible=false;galaxy.visible=false;}else{scene.background=null;scene.fog=null;portal.visible=!warping;stars.visible=true;galaxy.visible=true;}
    ship.children.filter(c=>c.name==='plume').forEach(p=>{p.material.opacity=.5+Math.min(Math.abs(speed)/30,.5);p.scale.y=1.3+Math.abs(speed)*.05;});
    tunnel.visible=warping;
    if(warping){scene.fog=null;scene.background=new THREE.Color('#010611');for(let i=0;i<tunnelRings.length;i++){tunnelRings[i].position.z=-((i*22-warpTime*180)%792+792)%792-10;tunnelRings[i].rotation.z+=dt*.35;}streakLines.position.z=(warpTime*250)%200;}
    const targetFov=warping?(reducedMotion?60:94):53+(Math.abs(speed)>35&&!reducedMotion?8:0);
    camera.fov=THREE.MathUtils.lerp(camera.fov,targetFov,1-Math.exp(-dt*4));camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  return {renderer,scene,camera,center,setPlanet,animate,ship,portal};
}
