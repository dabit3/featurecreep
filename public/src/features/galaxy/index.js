import * as THREE from './vendor/three.module.js';
import { createUniverse } from './universe.js';
import { planets, safeAltitude, sectorBand, surfaceClearance } from './data.js';
import { createSectorLink } from './sectors.js';
import { flightSpeed, guidedPosition } from './navigation.js';
import { orbitStart } from './camera.js';
import { createCourse } from './course.js';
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
  const position=orbitStart(universe.center,radius,universe.camera.aspect);
  const quaternion=new THREE.Quaternion();
  const rates=new THREE.Vector3(),rotation=new THREE.Euler(),delta=new THREE.Quaternion();
  let thrust=0;
  const course=createCourse(universe.scene,$('#main'));
  const previous=new THREE.Vector3();
  let routeComplete=false, pulse=0, parked=false;
  function stageOrbit() {
    position.copy(orbitStart(universe.center,radius,universe.camera.aspect));
    rates.set(0,0,0);thrust=0;pulse=0;quaternion.identity();
    routeComplete=false;
    parked=false;
    course.reset(position,radius);
  }
  stageOrbit();
  window.addEventListener('resize',()=>{
    if(!flying)stageOrbit();
  });
  const keys=new Set(),visited=new Set(['earth']);
  const forward=new THREE.Vector3(),temp=new THREE.Vector3();
  const chart=$('#star-chart'),controls=$('#controls-dialog'),history=$('#history-dialog');
  let toastTimer,lastHud=0,lastHandoff=0,clock=0,lastTime=performance.now(),pointer=null;
  let audioContext,hum,soundOn=false,gain;

  function toast(message) {
    $('#flight-toast').textContent=message;$('#flight-toast').classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#flight-toast').classList.remove('visible'),3200);
  }

  const handoff=createSectorLink(({state,label,region})=>{
    $('#sector-label').textContent=label;
    $('#connection-label').textContent=state==='online'?region.toUpperCase():state==='offline'?'LOCAL':'...';
    $('#sector-dot').style.background=state==='offline'?'#d4ad78':state==='connecting'?'#93b2cc':'#c5f5d2';
    $('#handoff-note').textContent=state==='online'?'Sector routed. Flight state preserved.':state==='offline'?'Offline exploration. Router retries automatically.':'Routing your next sector. Keep flying.';
  });

  const irl=mountIrlSpaces({renderer:universe.renderer,keys,toast,onExit:()=>toggleIrl()});
  const warehouse=mountWarehouse({
    renderer:universe.renderer, earth:universe.earth, onExit:toggleWarehouse, toggleSound,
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
    if(irl.active){irl.exit();resetOrbit();toast('Back in Earth orbit.');return;}
    startFlight(true);keys.clear();approach=null;
    if(planet.id!=='earth'){planet=planets[2];radius=universe.setPlanet(planet);visited.add(planet.id);}
    resetOrbit();irl.enter(spaceId);markObjective('irl');handoff(planet,'surface');
    toast(spaceId?'Explore the shared space.':'Walk into a space, or scan your own.');
  }

  function markObjective(name){const element=$(`#objective-${name}`);element.classList.add('complete');element.querySelector('b').textContent='✓';}
  function startFlight(silent=false) {
    if(flying)return;
    flying=true;$('#intro-panel').hidden=true;$('#mission-panel').hidden=false;$('#reticle').hidden=false;
    $('#main').classList.add('flying');markObjective('launch');
    if(matchMedia('(pointer: coarse)').matches){$('#mobile-controls').hidden=false;$('#control-hint').textContent='Use the touch controls to fly. Drag the scene to look around.';}
    if(!silent){
      speed=4;
      toast(matchMedia('(pointer: coarse)').matches?'Hold thrust. Drag toward the gold gates.':'Hold W. Steer through the gold gates with ↑ ↓ ← →.');
    }
  }

  function updatePlanetUi() {
    $('#planet-tag-name').textContent=planet.name;$('#planet-tag-code').textContent=planet.code;$('#planet-tag-detail').textContent=planet.tagline;
    $('#flight-mode').textContent=`${planet.name.toUpperCase()} ${surface?'SURFACE':'ORBIT'}`;
    const destination=document.createElement('span');
    destination.textContent=surface?'':' '+planet.name;
    $('#approach-label').replaceChildren(surface?'Lift off':'Approach',destination);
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
      card.addEventListener('click',()=>{chart.close();if(destination.id===planet.id){resetOrbit();toast('Back in orbit.');}else beginWarp(destination);});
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
    stageOrbit();
    $('#approach-button').disabled=false;updatePlanetUi();handoff(planet,'orbit');
  }

  function beginApproach() {
    if(warp||approach)return;
    startFlight(true);keys.clear();
    if(surface){resetOrbit();toast('Back in orbit.');return;}
    const end=universe.center.clone().add(new THREE.Vector3(0,0,radius+.085));
    const direction=universe.center.clone().sub(position).normalize();
    approach={time:0,start:position.clone(),end,startRotation:quaternion.clone(),targetRotation:rotationToward(direction),surfaceRotation:rotationToward(new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1))};
    $('#approach-button').disabled=true;
    toast(planet.gas?`Descending to ${planet.name}’s cloud deck.`:`Approaching ${planet.name}. Steer to take control.`);
  }

  function beginWarp(destination=planets[(planets.indexOf(planet)+1)%planets.length]) {
    if(warp)return;
    startFlight(true);approach=null;surface=false;parked=false;keys.clear();speed=0;
    warp={time:0,destination,switched:false};$('#warp-overlay').hidden=false;$('#warp-destination').textContent=destination.name.toUpperCase();
    $('#approach-button').disabled=true;$('#warp-button').disabled=true;$('#chart-button').disabled=true;
    if(soundOn)playWarp();
  }

  function finishWarp() {
    const throughGates=routeComplete;
    warp=null;$('#warp-overlay').hidden=true;$('#approach-button').disabled=false;$('#warp-button').disabled=false;$('#chart-button').disabled=false;
    markObjective('warp');updatePlanetUi();
    toast(throughGates?'Three gates cleared. Welcome to Mars.':visited.size===8?'All eight worlds discovered.':`${planet.name} orbit reached.`);
    routeComplete=false;
  }

  function passGate(index) {
    pulse=1;
    speed=Math.max(9,speed+3);
    toast(index===3?'Course clear. Fly into the wormhole.':`Gate ${index} clear. ${index===1?'Bank left.':'Follow the gold marker.'}`);
    if(!soundOn)return;
    const tone=audioContext.createOscillator(),volume=audioContext.createGain();
    const now=audioContext.currentTime;
    tone.frequency.setValueAtTime(220*index,now);
    tone.frequency.exponentialRampToValueAtTime(330*index,now+.15);
    volume.gain.setValueAtTime(.035,now);
    volume.gain.exponentialRampToValueAtTime(.0001,now+.48);
    tone.connect(volume);volume.connect(audioContext.destination);tone.start(now);tone.stop(now+.5);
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
  function manualInput(){
    parked=false;
    if(approach){approach=null;$('#approach-button').disabled=false;toast('Manual flight.');}
  }
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
    if(warehouse.active){if(!modalOpen())warehouse.onKey(event);return;}
    if(!modalOpen()&&!event.repeat&&event.code==='KeyB'){toggleWarehouse();return;}
    if(['BUTTON','SUMMARY','A'].includes(event.target.tagName)&&['Space','Enter'].includes(event.code))return;
    if(modalOpen())return;
    if(flightKeys.has(event.code)){event.preventDefault();if(warp)return;startFlight(true);manualInput();keys.add(event.code);}
    if(event.repeat)return;
    if(event.code==='Enter'&&!flying){event.preventDefault();startFlight();return;}
    if(event.code==='KeyK'){toggleIrl();return;}
    if(irl.active){if(event.code==='KeyV')irl.toggleFly();return;}
    if(event.code==='KeyF')course.toggle();
    if(event.code==='KeyM')toggleChart();if(event.code==='KeyJ')beginWarp();if(event.code==='KeyL')beginApproach();
    if(event.code==='KeyR')resetOrbit();if(event.code==='KeyC'&&flying){firstPerson=!firstPerson;toast(firstPerson?'Cockpit view. C to return to chase view.':'Chase camera engaged.');}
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
    course.release();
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
    const frameDt=Math.max(0,Math.min((now-lastTime)/1000,.5)),dt=Math.min(frameDt,.1);lastTime=now;
    requestAnimationFrame(frame);
    if(document.hidden)return;
    clock+=frameDt;
    const paused=modalOpen();
    if(warehouse.active){warehouse.update(paused?0:frameDt,reducedMotion);return;}
    if(irl.active){irl.update(paused?0:dt);return;}
    if(warp&&!paused) {
      warp.time+=frameDt;
      if(warp.time>2.5&&!warp.switched){
        planet=warp.destination;radius=universe.setPlanet(planet);surface=false;
        const completed=routeComplete;stageOrbit();routeComplete=completed;
        visited.add(planet.id);warp.switched=true;handoff(planet,'orbit');
      }
      if(warp.time>5.2)finishWarp();
    } else if(approach&&!paused) {
      approach.time+=frameDt;
      const t=Math.min(1,approach.time/8);
      if(t<.8){
        const ease=THREE.MathUtils.smoothstep(t,0,.82);
        position.copy(guidedPosition(approach.start,approach.end,universe.center,ease));
        speed=(1-ease)*12;
        approach.targetRotation.copy(rotationToward(universe.center.clone().sub(position).normalize()));
        quaternion.slerpQuaternions(approach.startRotation,approach.targetRotation,Math.min(1,t*3));
      }else{
        surface=true;parked=!planet.gas;
        position.copy(approach.end);
        const remaining=(1-t)*5;
        position.z+=.16*remaining*remaining;
        speed=.2*remaining;
        quaternion.copy(approach.surfaceRotation);
      }
      if(t>=1){
        approach=null;speed=0;markObjective('land');$('#approach-button').disabled=false;
        updatePlanetUi();handoff(planet,planet.gas?'atmosphere':'surface');
        toast(planet.gas?'Cloud deck reached. Lift off to return to orbit.':planet.id==='earth'
          ?'Earth landing complete. Explore IRL Spaces or lift off.':`${planet.name} landing complete. Lift off to return to orbit.`);
      }
    } else if(flying&&!paused&&!warp) {
      const yaw=(keys.has('ArrowLeft')||keys.has('KeyA')?1:0)-(keys.has('ArrowRight')||keys.has('KeyD')?1:0);
      const pitch=(keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0);
      const roll=(keys.has('KeyQ')?1:0)-(keys.has('KeyE')?1:0);
      if(yaw||pitch)course.release();
      rates.lerp(temp.set(pitch*.93,yaw,roll*1.25),1-Math.exp(-dt*12));
      rotation.set(rates.x*dt,rates.y*dt,rates.z*dt,'YXZ');
      quaternion.multiply(delta.setFromEuler(rotation)).normalize();
      course.steer(quaternion,position,dt);
      speed=flightSpeed(speed,keys,dt,surface,planet.gas);
      previous.copy(position);
      forward.set(0,0,-1).applyQuaternion(quaternion);position.addScaledVector(forward,speed*dt);
      if(!surface){
        temp.copy(position).sub(universe.center);const minimum=radius+.015;
        if(temp.length()<minimum){position.copy(universe.center).add(temp.normalize().multiplyScalar(minimum));speed=0;toast('Surface nearby. Choose Approach to land.');}
        const result=course.pass(previous,position);
        if(result==='warp'){routeComplete=true;beginWarp(planets[3]);}
        else if(result)passGate(result);
        else if(planet.id!=='earth'&&position.distanceTo(universe.portal.position)<radius*.16)beginWarp();
        if(position.length()>radius*24){resetOrbit();toast('Deep-space navigation returned you safely to orbit.');}
      }else{
        // Keep manual exploration above the local landing patch; L is the safe lift-off.
        if(!planet.gas)position.z=Math.max(position.z,universe.center.z+radius+surfaceClearance(position.x-universe.center.x,position.y-universe.center.y));
        if(position.distanceTo(universe.center.clone().add(new THREE.Vector3(0,0,radius)))>7){resetOrbit();toast('Leaving local terrain. Orbital navigation engaged.');}
      }
    }
    if(audioContext&&soundOn&&gain){hum.frequency.setTargetAtTime(48+Math.abs(speed)*1.5,audioContext.currentTime,.15);gain.gain.setTargetAtTime(paused?.006:.018+Math.min(Math.abs(speed)/2000,.04),audioContext.currentTime,.2);}
    if(clock-lastHud>.12){updateHud();lastHud=clock;}
    const descent=approach?approach.time/8:0;
    const boost=keys.has('ShiftLeft')||keys.has('ShiftRight');
    pulse=Math.max(0,pulse-(paused?0:frameDt)*1.3);
    const power=keys.has('Space')?0:boost?1:keys.has('KeyW')?.65:approach?.22:0;
    thrust=THREE.MathUtils.damp(thrust,power,9,paused?0:frameDt);
    const haze=THREE.MathUtils.smoothstep(descent,.68,.78)*(1-THREE.MathUtils.smoothstep(descent,.8,.88));
    course.entry(haze);
    $('#reticle').hidden=!flying||parked||!!warp;
    const earth=planet.id==='earth';
    course.show(flying&&earth&&!surface&&!approach&&!warp);
    universe.animate(paused?0:frameDt,{position,quaternion,speed,warping:!!warp,warpTime:warp?.time||0,
      firstPerson,surface,planetRadius:radius,reducedMotion,flying,thrust:Math.max(thrust,pulse),
      turn:approach?0:rates.y,descent,pulse,parked,portalTarget:earth?course.destination:null,
      portalOpen:!earth||course.atWormhole});
    course.project(universe.camera,position);
  }

  updatePlanetUi();handoff(planet,'orbit');
  irl.openSharedLink().then(id=>{if(id){$('#intro-panel').hidden=true;toggleIrl(id);}});
  window.addEventListener('hashchange',()=>irl.openSharedLink().then(id=>{if(id){if(irl.active)irl.exit();toggleIrl(id);}}));
  $('#launch-button').disabled=false;$('#launch-label').textContent='Take flight';
  requestAnimationFrame(frame);
}
