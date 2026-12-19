import * as THREE from './vendor/three.module.js';

const TAU = 2 * Math.PI;
const graphite = 0x36424a, dark = 0x222b31, pewter = 0x8c9699;
const steel = 0x626f75, enamel = 0xd6d4c6, ochre = 0xd89132;
const up = new THREE.Vector3(0, 1, 0);

function canvas(size) {
  const image = document.createElement('canvas');
  image.width = image.height = size;
  return image.getContext('2d');
}

// Repeated hardware shares one draw per primitive and finish.
function parts(group, geometry, lit = false) {
  const material = lit
    ? new THREE.MeshBasicMaterial({ toneMapped: false })
    : new THREE.MeshStandardMaterial({ roughness: .54, metalness: .34 });
  const transforms = [];
  function put(color, x, y, z, sx, sy, sz, rotation = 0) {
    const part = new THREE.Object3D();
    part.position.set(x,y,z);
    part.scale.set(sx,sy,sz);
    if (typeof rotation === 'number') part.rotation.z = rotation;
    else part.quaternion.copy(rotation);
    part.updateMatrix();
    transforms.push([part.matrix, color]);
  }
  function finish() {
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach(([matrix, color], index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, new THREE.Color(color));
    });
    group.add(mesh);
  }
  return { put, finish };
}

let deckImage;

function paintDeck() {
  const size = 1536;
  const ctx = canvas(size);
  let seed = 4521;
  function random() {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // Work in a 1200-unit drafting grid; negative Y points toward the approach beacons.
  ctx.translate(size/2,size/2);
  ctx.scale(size/1200,size/1200);
  const white = '#e7e4ce', yellow = '#f0ad43', ink = '#39434a';
  function box(color,x,y,w,h) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function ring(radius, width, color, start = 0, end = TAU) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0,0,radius,start,end);
    ctx.stroke();
  }
  function repeat(n, draw) {
    ctx.save();
    for (let i=0; i<n; ++i) {
      draw(i);
      ctx.rotate(TAU/n);
    }
    ctx.restore();
  }
  function serial(text, x,y, height, color) {
    ctx.fillStyle = color;
    ctx.font = 'bold '+height+'px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text,x,y);
  }
  box('#606a6c',-600,-600,1200,1200);
  // Cast slabs with alternate joint spacing around the elevator.
  for (const [r,w,count] of [[90,180,1],[237,111,8],[364,136,16],[470,70,24],[553,54,32]]) {
    repeat(count, () => {
      const tone = Math.floor((r > 500 ? 113 : 151)+random()*21);
      const paint = 'rgb('+tone+','+(tone+3)+','+(tone+2)+')';
      ring(r,w,paint,.003,TAU/count-.003);
      if (count > 1) {
        box('#444e53',r-w/2,0,w,2);
        box('#c6c9c3',r-w/2,2,w,1.3);
        for (const x of [r-w/2+8,r+w/2-12]) {
          box('#596365',x,8,5,4);
          box('#d2d3cc',x,12,5,1);
        }
      }
    });
  }
  ring(179,4,'#657174');
  ring(184,2,'#d7d4c7');
  ring(292,7,ink);
  ring(300,3,'#e0d8bf');
  ring(429,5,'#505c61');
  ring(507,18,ink);
  ring(516,3,'#8c9699');
  ring(580,18,ink);
  ring(592,6,'#c1c0af');
  repeat(96, i => {
    box('#1e2b31',501,-4,12,8);
    box('#8c9797',501,-4,9,2);
    box(i%4 === 0 ? yellow : white,531,-2,i%4 === 0 ? 24 : 10,4);
    box('#74848a',573,-5,16,5);
  });
  repeat(16, i => {
    ring(563,9,i%4 === 0 ? yellow : '#c4c6b9',.035,.358);
    // Inset perimeter latches, expansion gaps and caution tabs.
    if (i%4) {
      box(ink,403,16,42,30);
      box('#7d8789',408,20,33,22);
      for (let j=0; j<4; ++j) box('#38464b',411+7*j,22,3,17);
    }
    box(ink,270,8,45,16);
    box('#a5acab',274,11,36,10);
    box('#556268',285,11,11,10);
    box('#606b6e',451,70,29,9);
    box('#c4c4ae',451,73,20,3);
    if (i%2 === 0) {
      ring(452,9,yellow,.18,.37);
      for (let j=0; j<6; ++j) box('#606a69',466,101+7*j,11,3);
    }
  });
  // Warm segmented landing zone, cardinal guide bars and a clear centre.
  repeat(4, () => {
    ring(246,20,'#626562',.122,Math.PI/2-.122);
    ring(246,14,yellow,.122,Math.PI/2-.122);
    ring(227,3,white,.124,Math.PI/2-.124);
    box(white,-5,-275,10,58);
    box(white,-19,-269,38,5);
    box(white,-15,-210,30,6);
    box(white,-10,-200,20,5);
    box('#525a5d',-28,-498,56,149);
    box(yellow,-24,-498,4,149);
    box(yellow,20,-498,4,149);
    for (let j=0; j<6; ++j) {
      const y=-487+23*j;
      ctx.save();
      ctx.translate(0,y);
      ctx.transform(1,.38,0,1,0,0);
      box(yellow,-16,0,16,9);
      ctx.transform(1,-.76,0,1,0,0);
      box(yellow,0,0,16,9);
      ctx.restore();
    }
    for (let j=0; j<3; ++j) box(white,306+j*15,-17,8,34);
    for (const x of [-140,140]) {
      box(ink,x-21,-457,42,62);
      box('#848d8e',x-18,-454,36,56);
      for (let k=0;k<7;++k) box(ink,x-13,-449+7*k,26,4);
    }
  });
  for (const side of [-1,1]) {
    serial('01',side*360,-66,52,white);
    serial('LIFT',side*360,-103,16,ink);
    box(yellow,side*360-33,-119,66,5);
    box(ink,side*360-35,46,70,22);
    serial('C L E A R',side*360,58,11,white);
    box('#424d51',side*113-4,-133,8,266);
    box('#cdcebe',side*113-1,-132,4,264);
    for (let j=0;j<7;++j) box(white,side*165-4,-115+j*36,8,16);
  }
  // Exhaust staining, embedded dust and tyre scuffs are baked, never animated.
  for (const x of [-67,67]) {
    const soot = ctx.createRadialGradient(x,115,2,x,115,120);
    soot.addColorStop(0,'#28282988');
    soot.addColorStop(1,'#34333200');
    box(soot,x-123,-8,246,246);
  }
  for (let i=0;i<260;++i) {
    const x = random()*1200-600, y = random()*1200-600;
    const d = 18+random()*82;
    const stain = ctx.createRadialGradient(x,y,0,x,y,d);
    stain.addColorStop(0,i%2 ? '#80604120' : '#35475a20');
    stain.addColorStop(1,'#54545000');
    box(stain,x-d,y-d,2*d,2*d);
  }
  for (let i=0;i<2300;++i) {
    const x = random()*1200-600, y = random()*1200-600;
    box(i%2 ? '#fff6dc18' : '#141a2119',x,y,1+random()*5,1+random()*22);
  }
  // Soft contact and short shadows behind the raised service cabinets.
  for (let i=0; i<48; i+=2) {
    const a = i*TAU/48;
    ctx.save();
    ctx.translate(553*Math.cos(a),-553*Math.sin(a));
    if (i%12 === 2 || i%12 === 10) {
      ctx.save();
      ctx.translate(12,8);
      ctx.rotate(-a);
      box('#15222b55',-32,-48,64,96);
      ctx.restore();
      ctx.rotate(-a);
      box('#15222b44',-35,-51,70,102);
    } else {
      ctx.rotate(-a);
      box('#15222b40',-1,-24,34,48);
    }
    ctx.restore();
  }
  const pixels = ctx.getImageData(0,0,size,size);
  const data = pixels.data;
  for (let i=0;i<data.length;i+=4) {
    const grain = (random()-.5)*20;
    data[i]+=grain;
    data[i+1]+=grain;
    data[i+2]+=grain;
  }
  ctx.putImageData(pixels,0,0);
  return ctx.canvas;
}

export function createLandingPad() {
  const pad = new THREE.Group();
  pad.name = 'Orbital lift';
  deckImage ??= paintDeck();
  const map = new THREE.CanvasTexture(deckImage);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const deck = new THREE.Mesh(new THREE.CircleGeometry(.39,96), new THREE.MeshStandardMaterial({
    map, color: 0xfffdf6, roughness: .82, metalness: .12,
    emissive: 0x171b1e,
  }));
  deck.position.z = .05;
  pad.add(deck);

  // Stepped foundation, hydraulic recess and overhanging elevator rim.
  const profile = [[0,-.004],[.379,-.004],[.388,.003],[.388,.012],[.357,.017],
    [.357,.031],[.381,.032],[.389,.039],[.389,.046],[.39,.05]];
  const base = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)),96);
  base.rotateX(Math.PI/2);
  const tint = [];
  const levels = [steel,steel,pewter,steel,graphite,dark,graphite,pewter,steel,enamel];
  for (let i=0;i<base.attributes.position.count;++i) {
    const c = new THREE.Color(levels[i%levels.length]);
    tint.push(c.r,c.g,c.b);
  }
  base.setAttribute('color', new THREE.Float32BufferAttribute(tint,3));
  pad.add(new THREE.Mesh(base,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.62,metalness:.38,emissive:0x101316,
  })));
  const hardware = parts(pad,new THREE.BoxGeometry());
  const lights = parts(pad,new THREE.BoxGeometry(),true);
  const piston = parts(pad,new THREE.CylinderGeometry(1,1,1,10).rotateX(Math.PI/2));
  for (let i=0;i<48;++i) {
    const a = i*TAU/48, c = Math.cos(a), s = Math.sin(a);
    function at(batch, paint,r,t,z,depth,width,h) {
      batch.put(paint,r*c-t*s,r*s+t*c,z,depth,width,h,a);
    }
    at(hardware,i%3 ? steel : ochre,.386,0,.041,.008,.039,.009);
    at(hardware,graphite,.387,0,.042,.008,.026,.005);
    const cabinet = i%12 === 2 || i%12 === 10;
    if (i%2 === 0) {
      if (!cabinet) {
        at(hardware,graphite,.369,0,.05,.018,.029,.002);
        at(lights,i%6 ? 0xffc267 : 0xe9fbff,.369,0,.05135,.008,.019,.0011);
      }
      at(lights,i%6 ? 0xffa533 : 0xc0e7ff,.391,0,.042,.0015,.017,.0029);
      at(piston,steel,.37,0,.023,.009,.009,.025);
      at(piston,ochre,.37,0,.018,.011,.011,.012);
      at(piston,graphite,.37,0,.024,.012,.012,.003);
      at(hardware,pewter,.373,0,.009,.031,.028,.012);
      at(hardware,steel,.388,0,.009,.003,.021,.007);
      for (const t of [-.006,.006]) at(hardware,graphite,.39,t,.009,.002,.004,.004);
    } else {
      at(hardware,graphite,.366,0,.023,.022,.02,.025);
      at(hardware,steel,.377,0,.023,.005,.015,.017);
    }
    if (cabinet) {
      // Paired flush service cabinets and low beacons outside the clear circle.
      at(hardware,graphite,.359,0,.054,.04,.063,.008);
      at(hardware,pewter,.359,0,.062,.034,.058,.011);
      at(hardware,enamel,.359,0,.069,.03,.053,.003);
      at(hardware,ochre,.359,.013,.071,.03,.007,.002);
      at(hardware,steel,.359,.022,.071,.022,.005,.002);
      at(hardware,graphite,.359,-.003,.071,.018,.015,.002);
      for (let j=0;j<4;++j) at(hardware,pewter,.353+j*.004,-.003,.072,.002,.014,.002);
      for (let j=0;j<4;++j) at(hardware,graphite,.341,-.018+j*.007,.062,.002,.003,.007);
      at(hardware,steel,.342,.012,.062,.002,.013,.011);
      at(lights,0xffce86,.34,.012,.062,.002,.01,.003);
      at(hardware,graphite,.359,-.019,.073,.013,.011,.006);
      at(lights,0xffad42,.359,-.019,.077,.009,.007,.003);
    }
  }
  for (const side of [-1,1]) {
    for (let i=0;i<4;++i) {
      const y = .112 + i*.047;
      hardware.put(graphite,side*.119,y,.05,.01,.016,.0012);
      lights.put(0xffedc3,side*.119,y,.0507,.005,.012,.0007);
    }
  }
  hardware.finish();
  piston.finish();
  lights.finish();
  return pad;
}

const feet = [[0,-1.8],[-1.79,1.19],[1.79,1.19]];

export function createLandingGear() {
  const gear = new THREE.Group();
  gear.name = 'Landing struts';
  const fittings = parts(gear,new THREE.BoxGeometry());
  const tubes = parts(gear,new THREE.CylinderGeometry(1,1,1,10));
  function rod(paint, start, end, r) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up,direction.clone().normalize());
    const center = a.lerp(b,.5);
    tubes.put(paint,center.x,center.y,center.z,r,direction.length(),r,rotation);
  }
  for (const [x,z] of feet) {
    const s = Math.sign(x);
    const root = x - s*.32;
    const knee = [x-s*.083,-.82,z+.036];
    const axle = [x,-1.105,z];
    // Replaceable graphite sole: lowest vertex is exactly -1.25 in local ship space.
    fittings.put(dark,x,-1.215,z,.39,.07,.59);
    fittings.put(steel,x,-1.161,z,.355,.038,.54);
    fittings.put(ochre,x,-1.136,z,.322,.019,.461);
    fittings.put(graphite,x,-1.101,z,.242,.054,.318);
    for (const side of [-1,1]) {
      fittings.put(pewter,x+side*.12,-1.067,z,.04,.116,.173);
      fittings.put(ochre,x+side*.119,-.748,z+.025,.025,.099,.162);
    }
    fittings.put(graphite,root,-.371,z-.049,.329,.164,.527);
    rod(enamel,[root,-.363,z-.088],knee,.108);
    rod(pewter,knee,axle,.063);
    rod(ochre,[x-s*.108,-.744,z+.014],knee,.12);
    rod(steel,[x-.181,-1.063,z],[x+.181,-1.063,z],.052);
    rod(steel,[x-s*.083-.163,-.82,z+.036],[x-s*.083+.163,-.82,z+.036],.063);
    for (const dir of [-1,1]) {
      const anchor = [root-s*.08,-.307,z+dir*.409];
      const joint = [x-s*.142,-.676,z+dir*.247];
      rod(steel,anchor,joint,.044);
      rod(enamel,joint,knee,.039);
      rod(ochre,joint,[joint[0],joint[1]+.06,joint[2]],.064);
    }
  }
  fittings.finish();
  tubes.finish();
  return gear;
}

export function createContactShadow() {
  const ctx = canvas(512);
  // XY is the landing surface; the craft points toward +Y, or up on this canvas.
  ctx.translate(256,256);
  ctx.scale(56,56);
  ctx.fillStyle = '#101825';
  function patch(x,z,w,h,strength) {
    ctx.save();
    ctx.translate(x,z);
    ctx.scale(w,h);
    const grad = ctx.createRadialGradient(0,0,.02,0,0,1);
    grad.addColorStop(0,'rgba(9,16,24,'+strength+')');
    grad.addColorStop(.5,'rgba(9,16,24,'+strength*.55+')');
    grad.addColorStop(1,'rgba(9,16,24,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  patch(0,.15,3.68,3.49,.35);
  // Slightly offset the actual planform away from the upper-left sun.
  ctx.save();
  ctx.translate(.51,.44);
  ctx.filter = 'blur(9px)';
  ctx.globalAlpha = .52;
  ctx.beginPath();
  for (const side of [1,-1]) {
    const outline = [[.19,-2.95],[.81,-1.4],[1.21,-.69],[1.47,-1.23],
      [1.84,-.53],[2.96,1.16],[2.98,2.54],[1.89,2.03],[1.83,2.89],
      [1.14,2.89],[1.07,1.73],[.52,2.19]];
    if (side < 0) outline.reverse();
    for (const [x,z] of outline) ctx.lineTo(x*side,z);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  for (const [x,z] of feet) {
    patch(x+.085,z+.08,.65,.76,.58);
    patch(x,z,.32,.43,.95);
    patch(x,z,.24,.33,.92);
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const span = 512/56*.028;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(span,span),
    new THREE.MeshBasicMaterial({ map, transparent:true, depthWrite:false, toneMapped:false }));
  shadow.name = 'Landing contact';
  return shadow;
}
