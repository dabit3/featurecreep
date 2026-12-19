// Handoffs request a new logical sector from the serverless router. Flight state
// stays on the client, so a slow/offline server never interrupts the spacecraft.
export function createSectorLink(onChange) {
  let currentKey='',requestId=0,controller;
  return async function handoff(planet,band) {
    const key=`${planet.id}:${band}`;
    if(key===currentKey)return;
    currentKey=key;const id=++requestId;
    controller?.abort();controller=new AbortController();
    onChange({state:'connecting',label:`${planet.name.toUpperCase()} / ${band.toUpperCase()}`});
    const timeout=setTimeout(()=>controller.abort(),5000);
    try {
      const response=await fetch(`/api/sector?planet=${encodeURIComponent(planet.id)}&band=${encodeURIComponent(band)}`,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw new Error('Sector router unavailable');
      const data=await response.json();
      if(typeof data.sector!=='string'||typeof data.region!=='string')throw new Error('Invalid sector');
      if(id===requestId)onChange({state:'online',label:data.sector,region:data.region});
    }catch(error){
      if(id===requestId){onChange({state:'offline',label:`${planet.name.toUpperCase()} / ${band.toUpperCase()}`});currentKey='';}
    }finally{clearTimeout(timeout);}
  };
}
