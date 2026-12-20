// The two scrolling normal fields refract the scene and move caustics independently.
// R/G store wave slopes, B stores the concentration of light through the surface.
const vertex = `
attribute vec2 corner;
uniform mat3 view;
varying vec2 uv;
void main() {
  gl_Position = vec4(corner * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  uv = (view * vec3(corner, 1.)).xy;
}`;

const fragment = `
precision mediump float;
uniform sampler2D plate;
uniform sampler2D waves;
uniform float seconds, sea, aspect, surface;
varying vec2 uv;
void main() {
  float depth = 1. - smoothstep(surface - .16, surface, uv.y);
  vec2 p = uv * vec2(aspect, 1. + uv.y * 1.7);
  vec3 a = texture2D(waves, p * .73 + vec2(.032, -.018) * seconds).rgb;
  vec3 b = texture2D(waves, p.yx * 1.1 - vec2(.023, .044) * seconds).rgb;
  vec2 slope = (a.rg + b.gr - 1.) * vec2(1./aspect, 1.);
  float wet = max(depth, sea * .23);
  vec2 ray = uv + slope * vec2(.015, .009) * wet;
  vec3 light = texture2D(plate, ray).rgb;
  float focus = smoothstep(.35, 1.1, a.b * .7 + b.b * .66);
  float glint = smoothstep(.37, .63, slope.y + .13 * slope.x);
  light *= 1. + wet * (focus * .19 - .031);
  light += vec3(.69, .94, 1.) * wet * glint * (.24 + .18 * light.b);
  gl_FragColor = vec4(light, 1.);
}`;

function compile(gl, type, code) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, code);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function createSurface(gl, waves) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const corners = gl.getAttribLocation(program, 'corner');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(corners, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(corners);
  const locations = {};
  for (const name of ['plate', 'waves', 'view', 'seconds', 'sea', 'aspect', 'surface']) {
    locations[name] = gl.getUniformLocation(program, name);
  }
  function texture(slot, wrap) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }
  function upload(image) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  }
  texture(1, gl.REPEAT);
  upload(waves);
  gl.uniform1i(locations.waves, 1);
  texture(0, gl.CLAMP_TO_EDGE);
  let previous;
  return (image, view, time, sea, surface) => {
    if (image !== previous) {
      upload(image);
      previous = image;
    }
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.uniformMatrix3fv(locations.view, false, [
      view.a, view.b, 0, view.c, view.d, 0, view.e, view.f, 1,
    ]);
    gl.uniform1f(locations.seconds, time % 1000);
    gl.uniform1f(locations.sea, Number(sea));
    gl.uniform1f(locations.surface, surface);
    gl.uniform1f(locations.aspect, image.width / image.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

// Keep the same camera and playable moving water on software-only browsers.
function drawBands(ctx, image, time, surface) {
  ctx.drawImage(image, 0, image.height * surface, image.width, image.height * (1 - surface),
    0, surface, 1, 1 - surface);
  const count = 48;
  const height = surface / count;
  for (let i = 0; i < count; i++) {
    const y = i * height;
    const drift = (Math.sin(i * .17 + time * 1.3) + Math.sin(i * .31 - time * 1.5))
      * .002 * (1 - i / count);
    ctx.drawImage(image, 0, image.height * y, image.width, image.height * height,
      drift - .004, y, 1.008, height + .001);
  }
}

function software(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(name);
}

export class Water {
  constructor(canvas, waves) {
    this.canvas = canvas;
    // Some browsers accept a software GL context even with failIfMajorPerformanceCaveat.
    // Keep the original layer free for 2D, including after GPU context loss.
    const gpu = canvas.cloneNode(false);
    const gl = gpu.getContext('webgl', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return;
    if (software(gl) || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 2360) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return;
    }
    try {
      this.render = createSurface(gl, waves);
      canvas.replaceWith(gpu);
      this.canvas = gpu;
      gpu.addEventListener('webglcontextlost', () => {
        this.render = null;
        canvas.width = gpu.width;
        canvas.height = gpu.height;
        gpu.replaceWith(canvas);
        this.canvas = canvas;
      });
    } catch {
      this.render = null;
    }
  }

  draw(ctx, image, time, sea, tall) {
    const surface = sea ? .54 : tall ? .55 : .48;
    if (!this.render) {
      const layer = this.canvas.getContext('2d', { alpha: false });
      layer.setTransform(ctx.getTransform());
      drawBands(layer, image, time, surface);
      return;
    }
    const { width, height } = ctx.canvas;
    const view = ctx.getTransform().inverse().scale(width, height);
    this.render(image, view, time, sea, surface);
  }
}
