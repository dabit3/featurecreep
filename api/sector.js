// Stateless logical-sector router. Each approach moves to a different serverless
// sector assignment while the browser retains its continuous flight state.
// This is not a persistent multiplayer server or a real-world terrain service.
const PLANETS = new Set(['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);
const BANDS = new Set(['orbit','atmosphere','surface']);
module.exports = function sector(req, res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed'});
  }
  const {planet,band} = req.query || {};
  if (!PLANETS.has(planet) || !BANDS.has(band)) {
    return res.status(400).json({error:'Unknown planetary sector'});
  }
  const gas = ['jupiter','saturn','uranus','neptune'].includes(planet);
  if (gas && band === 'surface') return res.status(400).json({error:'Gas giants have no solid landing surface'});
  return res.status(200).json({
    sector:`SOL / ${planet.toUpperCase()} / ${band.toUpperCase()}`,
    instance:`sol-${planet}-${band}-01`,
    region:process.env.VERCEL_REGION || 'dev',
    mode:'serverless-sector',
    persistent:false,
  });
};
