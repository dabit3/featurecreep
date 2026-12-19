import * as THREE from './vendor/three.module.js';

const vertexShader = `
  varying vec2 tex;
  varying vec3 worldNormal;
  varying vec3 toEye;
  void main() {
    tex = uv;
    worldNormal = mat3(modelMatrix) * normal;
    vec4 point = modelMatrix * vec4(position, 1.);
    toEye = cameraPosition - point.xyz;
    gl_Position = projectionMatrix * viewMatrix * point;
  }
`;

// Sample both sides of the terminator in linear light. Combining the cloud
// deck with the ground avoids sorting a second translucent globe over cities.
const surfaceShader = `
  varying vec2 tex;
  varying vec3 worldNormal;
  varying vec3 toEye;
  uniform sampler2D dayMap, lightMap, weatherMap;
  uniform vec3 sunlight;
  uniform float drift;
  void main() {
    vec3 n = normalize(worldNormal);
    vec3 v = normalize(toEye);
    float altitude = dot(sunlight, n);
    float sun = smoothstep(-.13, .19, altitude);
    float diffuse = max(0., altitude);
    float edge = 1. - clamp(dot(n, v), 0., 1.);
    vec3 ground = texture2D(dayMap, tex).rgb;
    float ocean = 1. - smoothstep(.002, .012, ground.r + ground.g);
    ground = mix(ground * vec3(.86, .93, .98), vec3(.006, .035, .085), ocean);

    vec2 uv = vec2(fract(tex.x + drift), tex.y);
    float cover = texture2D(weatherMap, uv).a;
    float detail = texture2D(weatherMap, fract(uv * 5. + vec2(.13, .31))).a;
    float cloud = clamp(cover * (1.35 + detail * .8) + detail * .08, 0., 1.);
    float shadow = texture2D(weatherMap, uv + vec2(-.0012, .0016)).a;
    float glint = pow(max(0., dot(reflect(-sunlight, n), v)), 48.);
    vec3 reflection = vec3(1., .88, .68) * glint * ocean * .65;
    vec3 day = (ground * 1.55 + reflection) * (1. - .6 * shadow);
    day = mix(day, vec3(.87, .91, 1.), cloud);
    day *= (diffuse * 1.12 + .055) * mix(vec3(1., .58, .34), vec3(1.), smoothstep(.0, .34, altitude));

    float city = texture2D(lightMap, tex).r;
    vec3 night = vec3(.0015, .0035, .009) + cloud * vec3(.002, .005, .012);
    night += vec3(1., .48, .135) * city * (1. - .8 * cloud) * 1.55;
    vec3 color = mix(night, day, sun);
    float dusk = smoothstep(-.25, .35, altitude);
    color += vec3(.019, .10, .245) * (edge * edge + .12) * dusk;
    color = mix(color, vec3(.28, .65, 1.3), pow(edge, 5.) * dusk);
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// View-ray distance from the centre gives a thin, soft limb even when
// the camera moves close to the ground. The opaque planet occludes the back.
const limbShader = `
  varying vec3 worldNormal;
  varying vec3 toEye;
  uniform vec3 sunlight;
  void main() {
    vec3 n = normalize(worldNormal);
    vec3 v = normalize(toEye);
    float height = max(0., length(cross(v, n)) * 1.045 - 1.);
    float lit = smoothstep(-.28, .5, dot(n, sunlight));
    float density = exp(-height * 126.) * (1. - smoothstep(.025, .045, height));
    vec3 tint = mix(vec3(.045, .28, 1.), vec3(.49, .85, 1.), density);
    gl_FragColor = vec4(tint, density * (.095 + .88 * lit));
  }
`;

export function createEarthMaps(renderer, weatherMap, sunlight) {
  const loader = new THREE.TextureLoader();
  const dayMap = loader.load(new URL('./textures/earth.webp', import.meta.url).href);
  const lightMap = loader.load(new URL('./textures/lights.webp', import.meta.url).href);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  for (const map of [dayMap, lightMap, weatherMap]) {
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    map.wrapS = THREE.RepeatWrapping;
  }
  const uniforms = {
    dayMap: { value: dayMap }, lightMap: { value: lightMap },
    weatherMap: { value: weatherMap }, sunlight: { value: sunlight }, drift: { value: 0 },
  };
  return {
    createGlobe(radius) {
      return new THREE.Mesh(new THREE.SphereGeometry(radius, 160, 96),
        new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: surfaceShader }));
    },
    createLimb(radius) {
      return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.045, 128, 80),
        new THREE.ShaderMaterial({
          uniforms, vertexShader, fragmentShader: limbShader,
          transparent: true, depthWrite: false, side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
        }));
    },
    advance(dt) { uniforms.drift.value = (uniforms.drift.value + dt * .00016) % 1; },
  };
}
