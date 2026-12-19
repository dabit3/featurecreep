import * as THREE from './vendor/three.module.js';
import { createUniverse } from './universe.js';
import { planets, safeAltitude, sectorBand, surfaceClearance } from './data.js';
import { createSectorLink } from './sectors.js';
import { guidedPosition } from './navigation.js';
import { mountIrlSpaces } from '../irl-spaces/index.js';
import { mountWarehouse } from '../warehouse/index.js';

export function mountGalaxy() {
  const $=(selector)=>document.querySelector(selector);
  const universe=createUniverse($('#universe'));
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion=reducedQuery.matches;
  reducedQuery.addEventListener('change',event=>{reducedMotion=event.matches;});
  let planet=planets[2],radius=universe.setPlanet(planet);
  let flying=false,speed=0,firstPerson=false,surface=false,approach=null,warp=null;
  const position=new THREE.Vector3(0,7,radius*2.5);
  const quaternion=new THREE.Quaternion();
  universe.camera.position.copy(position).add(new THREE.Vector3(0,3.2,11));
  const keys=new Set(),visited=new Set(['earth']);
  const forward=new THREE.Vector3(),temp=new THREE.Vector3();
  const chart=$('#star-chart'),controls=$('#controls-dialog'),history=$('#history-dialog');
  let toastTimer,lastHud=0,lastHandoff=0,clock=0,lastTime=performance.now(),pointer=null;
  let audioContext,hum,soundOn=false,gain;

  function toast(message) {
    $('#flight-toast').textContent=message;$('#flight-toast').classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#flight-toast').classList.remove('visible'),4200);
  }

  const handoff=createSectorLink(({state,label,region})=>{
    $('#sector-label').textContent=label;
    $('#connection-label').textContent=state==='online'?region.toUpperCase():state==='offline'?'LOCAL':'...';
    $('#sector-dot').style.background=state==='offline'?'#d4ad78':state==='connecting'?'#93b2cc':'#c5f5d2';
    $('#handoff-note').textContent=state==='online'?'Sector routed. Flight state preserved.':state==='offline'?'Offline exploration. Router retries automatically.':'Routing your next sector. Keep flying.';
  });

  const irl=mountIrlSpaces({renderer:universe.renderer,keys,toast,onExit:()=>toggleIrl()});
  const warehouse=mountWarehouse({
    renderer:universe.renderer, onExit:toggleWarehouse, toggleSound,
    getAudio:()=>soundOn?audioContext:null,
  });
  function toggleWarehouse() {
    if(warp||irl.active)return;
    keys.clear();pointer=null;
    if(warehouse.active)warehouse.exit();
    else warehouse.enter();
  }
  $('#warehouse-button').addEventListener('click',toggleWarehouse);
  function toggleIrl(spaceId) {
    if(warp)return;
    if(warehouse.active)warehouse.exit();
    if(irl.active){irl.exit();resetOrbit();updatePlanetUi();toast('Back in Earth orbit. The Commons keeps your spaces.');return;}
    startFlight(true);keys.clear();approach=null;
    if(planet.id!=='earth'){planet=planets[2];radius=universe.setPlanet(planet);visited.add(planet.id);}
    resetOrbit();irl.enter(spaceId);markObjective('irl');handoff(planet,'surface');
    toast(spaceId?'You are standing in a shared space. Look around, then explore the Commons.':'Welcome to the IRL Commons. Walk into a space, or scan your own.');
  }

  function markObjective(name){const element=$(`#objective-${name}`);element.classList.add('complete');element.querySelector('b').textContent='✓';}
  function startFlight(silent=false) {
    if(flying)return;
    flying=true;$('#intro-panel').hidden=true;$('#mission-panel').hidden=false;$('#reticle').hidden=false;
    $('#main').classList.add('flying');markObjective('launch');
    if(matchMedia('(pointer: coarse)').matches){$('#mobile-controls').hidden=false;$('#control-hint').textContent='Use the touch controls to fly. Drag the scene to look around.';}
    if(!silent)toast('You have the controls. W to thrust. The universe can wait.');
  }

  function updatePlanetUi() {
    $('#planet-tag-name').textContent=planet.name;$('#planet-tag-code').textContent=planet.code;$('#planet-tag-detail').textContent=planet.tagline;
    $('#flight-mode').textContent=`${planet.name.toUpperCase()} ${surface?'SURFACE':'ORBIT'}`;
    const action=surface?'Lift off':`Approach ${planet.name}`;
    $('#approach-label').replaceChildren(document.createTextNode(action));
    const key=document.createElement('kbd');key.textContent='L';$('#approach-label').append(key);
    $('#explored-count').textContent=String(visited.size).padStart(2,'0');
    renderChart();
  }

  function renderChart() {
    $('#planet-grid').replaceChildren(...planets.map(destination=>{
      const card=document.createElement('button');card.className=`planet-card${planet.id===destination.id?' current':''}`;card.dataset.planet=destination.id;
      card.style.setProperty('--planet-color',destination.color);
      const icon=document.createElement('span');icon.className='planet-icon';
      const name=document.createElement('strong');name.textContent=destination.name;
      const type=document.createElement('small');type.textContent=destination.type;
      const mark=document.createElement('span');mark.className='visited-mark';mark.textContent=visited.has(destination.id)?'✓':'';
      card.append(icon,name,type,mark);
      card.addEventListener('click',()=>{chart.close();if(destination.id===planet.id){resetOrbit();toast('Back in orbit. Home is a good destination too.');}else beginWarp(destination);});
      return card;
    }));
  }

  function rotationToward(direction,up=new THREE.Vector3(0,1,0)) {
    const matrix=new THREE.Matrix4().lookAt(new THREE.Vector3(),direction,up);
    return new THREE.Quaternion().setFromRotationMatrix(matrix);
  }

  function resetOrbit() {
    if(warp)return;
    approach=null;surface=false;speed=0;quaternion.identity();
    position.set(0,radius*.11,radius*2.5);
    universe.camera.position.copy(position).add(new THREE.Vector3(0,3.2,11));
    $('#approach-button').disabled=false;updatePlanetUi();handoff(planet,'orbit');
  }

  function beginApproach() {
    if(warp||approach)return;
    startFlight(true);keys.clear();
    if(surface){resetOrbit();toast('Liftoff complete. Welcome back to the big picture.');return;}
    const end=universe.center.clone().add(new THREE.Vector3(0,-.4,radius+.085));
    const direction=universe.center.clone().sub(position).normalize();
    approach={time:0,start:position.clone(),end,startRotation:quaternion.clone(),targetRotation:rotationToward(direction),surfaceRotation:rotationToward(new THREE.Vector3(0,1,-.03),new THREE.Vector3(0,0,1))};
    $('#approach-button').disabled=true;
    toast(planet.gas?`Descending toward ${planet.name}'s cloud deck. No solid surface here.`:`Guidance engaged. Next stop: ${planet.name}'s surface.`);
  }

  function beginWarp(destination=planets[(planets.indexOf(planet)+1)%planets.length]) {
    if(warp)return;
    startFlight(true);approach=null;surface=false;keys.clear();speed=0;
    warp={time:0,destination,switched:false};$('#warp-overlay').hidden=false;$('#warp-destination').textContent=destination.name.toUpperCase();
    $('#approach-button').disabled=true;$('#warp-button').disabled=true;$('#chart-button').disabled=true;
    if(soundOn)playWarp();
  }

  function finishWarp() {
    warp=null;$('#warp-overlay').hidden=true;$('#approach-button').disabled=false;$('#warp-button').disabled=false;$('#chart-button').disabled=false;
    markObjective('warp');updatePlanetUi();
    toast(visited.size===8?'All eight worlds discovered. The galaxy is yours.':`${planet.name} reached. New sector, same spacecraft.`);
  }

  function toggleChart(){if(warp)return;if(chart.open)chart.close();else{keys.clear();chart.showModal();}}
  function toggleHelp(){if(controls.open)controls.close();else{keys.clear();controls.showModal();}}
  function toggleSound() {
    try {
      if(!audioContext){audioContext=new (window.AudioContext||window.webkitAudioContext)();hum=audioContext.createOscillator();gain=audioContext.createGain();hum.type='sine';hum.frequency.value=48;gain.gain.value=0;hum.connect(gain);gain.connect(audioContext.destination);hum.start();}
      audioContext.resume();soundOn=!soundOn;gain.gain.setTargetAtTime(soundOn?.028:0,audioContext.currentTime,.2);
      $('#sound-state').textContent=soundOn?'on':'off';$('#sound-toggle').setAttribute('aria-pressed',String(soundOn));$('#sound-toggle').setAttribute('aria-label',soundOn?'Mute sound':'Enable sound');
    }catch{toast('Sound is not available in this browser. Your flight is unaffected.');}
  }
  function playWarp() {
    const osc=audioContext.createOscillator(),volume=audioContext.createGain();osc.type='sine';osc.frequency.setValueAtTime(70,audioContext.currentTime);osc.frequency.exponentialRampToValueAtTime(450,audioContext.currentTime+2);osc.frequency.exponentialRampToValueAtTime(45,audioContext.currentTime+4.5);volume.gain.setValueAtTime(.015,audioContext.currentTime);volume.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+5);osc.connect(volume);volume.connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+5);
  }

  $('#launch-button').addEventListener('click',()=>startFlight());
  $('#chart-button').addEventListener('click',toggleChart);$('#chart-close').addEventListener('click',()=>chart.close());
  $('#help-toggle').addEventListener('click',toggleHelp);$('#controls-close').addEventListener('click',()=>controls.close());
  $('#approach-button').addEventListener('click',beginApproach);$('#irl-button').addEventListener('click',()=>toggleIrl());$('#warp-button').addEventListener('click',()=>beginWarp());
  $('#sound-toggle').addEventListener('click',toggleSound);
  for(const dialog of [chart,controls])dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  for(const dialog of [chart,controls,history]){dialog.addEventListener('close',()=>{keys.clear();});new MutationObserver(()=>{if(dialog.open)keys.clear();}).observe(dialog,{attributes:true,attributeFilter:['open']});}

  const flightKeys=new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']);
  const modalOpen=()=>chart.open||controls.open||history.open;
  function manualInput(){if(approach){approach=null;$('#approach-button').disabled=false;toast('Guidance released. Manual flight.');}}
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
    if(warehouse.active){if(!modalOpen())warehouse.onKey(event);return;}
    if(!modalOpen()&&!event.repeat&&event.code==='KeyB'){toggleWarehouse();return;}
    if(['BUTTON','SUMMARY','A'].includes(event.target.tagName)&&['Space','Enter'].includes(event.code))return;
    if(modalOpen())return;
    if(flightKeys.has(event.code)){event.preventDefault();if(warp)return;startFlight(true);manualInput();keys.add(event.code);}
    if(event.repeat)return;
    if(event.code==='KeyK'){toggleIrl();return;}
    if(irl.active){if(event.code==='KeyV')irl.toggleFly();return;}
    if(event.code==='KeyM')toggleChart();if(event.code==='KeyJ')beginWarp();if(event.code==='KeyL')beginApproach();
    if(event.code==='KeyR')resetOrbit();if(event.code==='KeyC'){firstPerson=!firstPerson;toast(firstPerson?'Cockpit view. C to return to chase view.':'Chase camera engaged.');}
    if(event.code==='KeyH'||event.code==='Slash')toggleHelp();
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',()=>{keys.clear();pointer=null;});
  document.addEventListener('visibilitychange',()=>{keys.clear();lastTime=performance.now();if(document.hidden)audioContext?.suspend();else if(soundOn)audioContext?.resume();});
  const canvas=universe.renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{if(warehouse.active||!flying||warp||modalOpen())return;pointer={id:event.pointerId,x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',event=>{
    if(!pointer||pointer.id!==event.pointerId)return;
    if(irl.active){irl.look(event.clientX-pointer.x,event.clientY-pointer.y);pointer.x=event.clientX;pointer.y=event.clientY;return;}
    manualInput();
    const x=(event.clientX-pointer.x)*.003,y=(event.clientY-pointer.y)*.003;
    quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-y,-x,0,'YXZ'))).normalize();
    pointer.x=event.clientX;pointer.y=event.clientY;
  });
  const clearPointer=()=>{pointer=null;};canvas.addEventListener('pointerup',clearPointer);canvas.addEventListener('pointercancel',clearPointer);
  document.querySelectorAll('[data-key]').forEach(button=>{
    button.addEventListener('pointerdown',event=>{event.preventDefault();if(warp)return;startFlight(true);manualInput();button.setPointerCapture(event.pointerId);keys.add(button.dataset.key);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>keys.delete(button.dataset.key));
  });

  function updateHud() {
    const altitude=surface?0:safeAltitude(position,universe.center,planet.radius);
    $('#speed-value').replaceChildren(document.createTextNode((Math.abs(speed)*100).toLocaleString('en',{minimumFractionDigits:1,maximumFractionDigits:1})));
    const speedUnit=document.createElement('small');speedUnit.textContent=' KM/S';$('#speed-value').append(speedUnit);
    $('#altitude-value').replaceChildren(document.createTextNode(Math.round(altitude).toLocaleString('en')));
    const altitudeUnit=document.createElement('small');altitudeUnit.textContent=' KM';$('#altitude-value').append(altitudeUnit);
    $('#throttle-bar').style.width=`${Math.max(2,Math.abs(speed)/90*100)}%`;
    const band=surface?(planet.gas?'atmosphere':'surface'):sectorBand(altitude,planet.gas);
    $('#flight-mode').textContent=`${planet.name.toUpperCase()} ${warp?'TRANSIT':surface?(planet.gas?'CLOUD DECK':'SURFACE'):approach?'APPROACH':band.toUpperCase()}`;
    if(clock-lastHandoff>8||band!==updateHud.lastBand){handoff(planet,band);lastHandoff=clock;updateHud.lastBand=band;}
  }

  function frame(now) {
    const frameDt=Math.min((now-lastTime)/1000,.5),dt=Math.min(frameDt,.05);lastTime=now;
    requestAnimationFrame(frame);
    if(document.hidden)return;
    clock+=frameDt;
    const paused=modalOpen();
    if(warehouse.active){warehouse.update(paused?0:frameDt,reducedMotion);return;}
    if(irl.active){irl.update(paused?0:dt);return;}
    if(warp&&!paused) {
      warp.time+=frameDt;
      if(warp.time>2.5&&!warp.switched){
        planet=warp.destination;radius=universe.setPlanet(planet);surface=false;position.set(0,radius*.11,radius*2.5);quaternion.identity();
        universe.camera.position.copy(position).add(new THREE.Vector3(0,3.2,11));visited.add(planet.id);warp.switched=true;handoff(planet,'orbit');
      }
      if(warp.time>5.2)finishWarp();
    } else if(approach&&!paused) {
      approach.time+=frameDt;
      const t=Math.min(1,approach.time/8),ease=t*t*(3-2*t);
      position.copy(guidedPosition(approach.start,approach.end,universe.center,ease));speed=(1-t)*12;
      approach.targetRotation.copy(rotationToward(universe.center.clone().sub(position).normalize()));
      quaternion.slerpQuaternions(approach.startRotation,approach.targetRotation,Math.min(1,t*3));
      if(t>.94){surface=true;quaternion.slerpQuaternions(approach.targetRotation,approach.surfaceRotation,(t-.94)/.06);}
      if(t>=1){surface=true;approach=null;speed=0;markObjective('land');$('#approach-button').disabled=false;updatePlanetUi();handoff(planet,planet.gas?'atmosphere':'surface');toast(planet.gas?'Cloud deck reached. L to return to orbit.':planet.id==='earth'?'Earth landing complete. K to walk into the IRL Commons, L to lift off.':`${planet.name} landing complete. L to lift off.`);}
    } else if(flying&&!paused&&!warp) {
      const turn=dt*.85;
      const yaw=(keys.has('ArrowLeft')||keys.has('KeyA')?1:0)-(keys.has('ArrowRight')||keys.has('KeyD')?1:0);
      const pitch=(keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0);
      const roll=(keys.has('KeyQ')?1:0)-(keys.has('KeyE')?1:0);
      quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch*turn,yaw*turn,roll*turn,'YXZ'))).normalize();
      const boost=keys.has('ShiftLeft')||keys.has('ShiftRight');
      const acceleration=surface?(planet.gas?.4:.012):boost?35:12;
      if(keys.has('KeyW')||boost)speed+=dt*acceleration;
      if(keys.has('KeyS'))speed-=dt*acceleration;
      if(keys.has('Space'))speed*=Math.exp(-dt*5);
      speed*=Math.exp(-dt*.12);speed=THREE.MathUtils.clamp(speed,surface?(planet.gas?-1:-.025):-10,surface?(planet.gas?1.5:.04):boost?90:25);
      forward.set(0,0,-1).applyQuaternion(quaternion);position.addScaledVector(forward,speed*dt);
      if(!surface){
        temp.copy(position).sub(universe.center);const minimum=radius+.015;
        if(temp.length()<minimum){position.copy(universe.center).add(temp.normalize().multiplyScalar(minimum));speed=0;toast('Surface proximity. Press L for a guided landing.');}
        if(position.distanceTo(universe.portal.position)<Math.max(8,radius*.16)){beginWarp();}
        if(position.length()>radius*24){resetOrbit();toast('Deep-space navigation returned you safely to orbit.');}
      }else{
        // Keep manual exploration above the local landing patch; L is the safe lift-off.
        if(!planet.gas)position.z=Math.max(position.z,universe.center.z+radius+surfaceClearance(position.x-universe.center.x,position.y-universe.center.y));
        if(position.distanceTo(universe.center.clone().add(new THREE.Vector3(0,0,radius)))>7){resetOrbit();toast('Leaving local terrain. Orbital navigation engaged.');}
      }
    }
    if(audioContext&&soundOn&&gain){hum.frequency.setTargetAtTime(48+Math.abs(speed)*1.5,audioContext.currentTime,.15);gain.gain.setTargetAtTime(paused?.006:.018+Math.min(Math.abs(speed)/2000,.04),audioContext.currentTime,.2);}
    if(clock-lastHud>.12){updateHud();lastHud=clock;}
    universe.animate(paused?0:frameDt,{position,quaternion,speed,warping:!!warp,warpTime:warp?.time||0,firstPerson,surface,planetRadius:radius,reducedMotion});
  }

  updatePlanetUi();handoff(planet,'orbit');
  irl.openSharedLink().then(id=>{if(id){$('#intro-panel').hidden=true;toggleIrl(id);}});
  window.addEventListener('hashchange',()=>irl.openSharedLink().then(id=>{if(id){if(irl.active)irl.exit();toggleIrl(id);}}));
  $('#launch-button').disabled=false;$('#launch-label').textContent='Take flight';
  requestAnimationFrame(frame);
}
