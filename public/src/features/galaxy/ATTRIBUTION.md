# Galaxy assets

- Three.js r170, MIT, vendored in `vendor/` from the published npm package.
- Earth surface and cloud maps from the Three.js example planet textures,
  originally NASA Blue Marble public-domain imagery:
  https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg
  https://threejs.org/examples/textures/planets/earth_clouds_1024.png
  https://visibleearth.nasa.gov/collection/1484/blue-marble
- Other planetary textures, galaxy particles, spacecraft, terrain, and portals
  are generated for this game. No third-party game assets are used.

The complete Earth sphere uses a 6,371 km radius with a 100 km world-unit mapping.
Planet distances, spacecraft size, speed, and surface details are adapted for
play. Landing zones are procedural, not geographic 1:1 terrain. Sector handoffs
use a stateless serverless router, not a persistent multiplayer simulation.
