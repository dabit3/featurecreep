"""Bake a periodic wind-wave, specular and refraction atlas for Ocean-moon rescue."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

W, H = 512, 256
FRAMES = 48
G = 8.6
LOOP = 3.2
kx = np.fft.fftfreq(W)[None, :] * 72
kz = np.fft.fftfreq(H)[:, None] * 72
k = np.hypot(kx, kz)
k[0, 0] = 1
rng = np.random.default_rng(4155)
# Phillips spectrum; quantize the dispersion relation to close the loop.
power = np.exp(-0.48 / k**2 - (k / 24) ** 2) * (0.28 + (kx / k) ** 2) / k**4
noise = rng.standard_normal((H, W)) + 1j * rng.standard_normal((H, W))
spectrum = noise * np.sqrt(power)
omega = np.round(np.sqrt(G * k) * LOOP / (2 * np.pi)) * np.sign(kx + .45 * kz)
z, x = np.indices((H, W))


def render(frame):
    h = spectrum * np.exp(-2j * np.pi * frame * omega / FRAMES)
    dx = np.fft.ifft2(1j * kx * h).real
    dz = np.fft.ifft2(1j * kz * h).real
    scale = .17 / np.std(dx)
    dx *= scale
    dz *= scale
    ny = 1 / np.sqrt(1 + dx**2 + dz**2)
    nx, nz = -dx * ny, -dz * ny
    # Fresnel sky reflection over deep, blue-green water, with a GGX sun.
    vy = .12 + z / H * .26
    vz = np.sqrt(1 - vy**2)
    nv = np.maximum(.005, ny * vy + nz * vz)
    fresnel = .0204 + .9796 * (1 - nv)**5
    sky = np.clip(2 * ny * nv - vy, 0, 1)
    lx, ly, lz = .11, .14, -.984
    nl = np.maximum(.001, nx * lx + ny * ly + nz * lz)
    nh = (nx * lx + ny * (ly + vy) + nz * (lz + vz)) / np.sqrt(
        lx**2 + (ly + vy)**2 + (lz + vz)**2)
    a2 = .047**2
    distribution = a2 / (np.pi * (1 + (a2 - 1) * nh**2)**2)

    def masking(c):
        return c / (c * .95 + .05)

    sun = distribution * masking(nl) * masking(nv) * .016 / nv
    reflected = np.array([.48, .74, .97]) * np.exp(-sky[:, :, None] * 4.1)
    body = np.array([.005, .072, .11]) * (.35 + nl[:, :, None] * 2.2)
    rgb = body + (reflected - body) * fresnel[:, :, None] + sun[:, :, None] * [1, .8, .55]
    water = (np.clip(rgb, 0, 1) ** (1 / 2.2) * 255).astype('uint8')
    # Refracted parallel rays concentrate into caustics below the surface.
    u = np.rint(x + dx * 34).astype(int) % W
    v = np.rint(z + dz * 34).astype(int) % H
    density = np.bincount((v * W + u).ravel(), minlength=W * H).reshape(H, W)
    focus = gaussian_filter(density.astype(float), 1.45, mode='wrap')
    flux = np.clip((focus - .6) * .75, 0, 1.6)
    depth = np.exp(-z[:, :, None] / H * 3)
    fade = np.clip((1 - z[:, :, None] / H) * 3, 0, 1)
    blue = depth * fade * ([8, 145, 186] + flux[:, :, None] * [12, 88, 65]) + [2, 15, 33]
    tile = Image.new('RGB', (W, 160))
    tile.paste(Image.fromarray(water).resize((W, 84), Image.Resampling.LANCZOS))
    tile.paste(Image.fromarray(np.minimum(255, blue).astype('uint8')).resize((W, 76)), (0, 84))
    return tile


if __name__ == '__main__':
    atlas = Image.new('RGB', (W * 8, 160 * 6))
    for i in range(FRAMES):
        atlas.paste(render(i), (W * (i % 8), 160 * (i // 8)))
    art = Path(__file__).resolve().parents[1] / "public/src/features/ocean/art"
    atlas.save(art / "swell.webp", quality=73, method=6)
