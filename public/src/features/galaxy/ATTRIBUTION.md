# Galaxy assets

- Three.js r170, MIT, vendored in `vendor/` from the published npm package.
- Earth: NASA Earth Observatory [Blue Marble, July 2004](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x5400x2700.jpg)
  and [Black Marble, 2016](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg)
  (night lights isolated for the shader). The [cloud layer](https://threejs.org/examples/textures/planets/earth_clouds_1024.png)
  comes from the Three.js example planet textures.
- [Milky Way](https://svs.gsfc.nasa.gov/4851/) and [Moon](https://svs.gsfc.nasa.gov/4720/):
  NASA Scientific Visualization Studio, Ernie Wright. The Moon map uses LROC
  imagery from NASA/GSFC/Arizona State University.
- [Mars globe](https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/image/mars/Mars.jpg):
  NASA 3D Resources. Mars horizon adapted from [Mastcam-Z’s first 360° panorama](https://images-assets.nasa.gov/image/PIA24264/PIA24264~orig.jpg),
  NASA/JPL-Caltech/MSSS/ASU.
- Earth horizon and rocky ground color and normal maps: [Alps Field](https://polyhaven.com/a/alps_field)
  and [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), Poly Haven
  ([CC0](https://polyhaven.com/license)).
- The spacecraft, landing gear, pad, terrain geometry, portals, particles and
  other planetary textures are generated for this game.

The complete Earth sphere uses a 6,371 km radius with a 100 km world-unit mapping.
Planet distances, spacecraft size, speed, and surface details are adapted for
play. Landing zones are procedural, not geographic 1:1 terrain. Sector handoffs
use a stateless serverless router, not a persistent multiplayer simulation.
