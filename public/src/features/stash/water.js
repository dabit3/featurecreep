const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  uv = vec2(p.x, 1. - p.y);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D cove;
uniform sampler2D swell;
uniform float time;
uniform float aspect;
in vec2 uv;
out vec4 color;

void main() {
  vec3 beach = texture(cove, uv).rgb;
  // Leave the jetty, palms and rocks fixed while refracting the sandy bottom.
  float water = smoothstep(.03, .24, min(beach.g, beach.b) - beach.r);
  vec2 plane = uv * vec2(aspect, 1.35);
  vec2 crossSea = texture(swell, plane * 2.3 + vec2(.04, -.026) * time).rg;
  vec2 rollers = texture(swell, plane.yx + vec2(-.036, .021) * time).gr;
  vec2 slope = (rollers * .7 + crossSea * .3 - .5);
  vec2 bend = slope * vec2(.016 / aspect, .012);
  vec3 sand = texture(cove, uv + bend * water).rgb;
  vec3 normal = normalize(vec3(slope * .7, 1.));
  vec3 eye = normalize(vec3(.28, .75, .65));
  vec3 sun = normalize(vec3(-.44, -.61, .68));
  float spec = pow(max(dot(normal, normalize(sun + eye)), 0.), 350.);
  float fresnel = .02 + .98 * pow(1. - max(0., dot(eye, normal)), 5.);
  vec3 bounced = mix(sand, vec3(.76, .94, 1.), fresnel);
  bounced += vec3(1., .93, .66) * spec * .36;
  color = vec4(mix(beach, bounced, water), 1.);
}`;

// Only the seabed needs a shader. The 2D layer still has wakes, reflections
// and animated sunlight when hardware acceleration is unavailable.
export function sunlight(canvas, art) {
  const gl = canvas.getContext('webgl2', {
    failIfMajorPerformanceCaveat: true, antialias: false, depth: false, alpha: false,
  });
  if (!gl) return;
  // Some browsers still grant a software context with the performance flag set.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(
    gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return;
  const program = gl.createProgram();
  for (const [stage, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(stage);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    canvas.hidden = true;
    return;
  }
  gl.useProgram(program);
  const location = name => gl.getUniformLocation(program, name);
  const aspect = location('aspect');
  const time = location('time');
  const cove = location('cove');
  gl.uniform1i(location('swell'), 2);
  [art.cove, art.lagoon, art.swell].forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    if (image !== art.swell) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
  });
  return (w, h, seconds) => {
    if (gl.isContextLost()) return;
    const dpr = Math.min(devicePixelRatio, 1.5, Math.sqrt(1550000 / (w * h)));
    const width = Math.round(w * dpr);
    const height = Math.round(h * dpr);
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform1f(aspect, w / h);
    gl.uniform1i(cove, w / h <= 1.2 ? 1 : 0);
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
}
