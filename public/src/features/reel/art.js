export const poses = {
  angler: { foot: [.48, .934], hand: [.171, .515], span: .879 },
  idle: { foot: [.48, .934], hand: [.164, .531], span: .879 },
  cast: { foot: [.48, .934], hand: [.271, .337], span: .879 },
  hooked: { hand: [.151, .225], span: .892 },
  flail: { hand: [.151, .225], span: .892 },
  wave: { foot: [.501, .948], hand: [.855, .459], span: .882 },
};

export const plates = ['vista', 'tall', 'inverted', 'reef'];
export const subjects = [...Object.keys(poses), 'pier', 'tools', 'skyfish', 'fin'];
export const shared = ['spool', 'float', 'spray', 'ripples', 'light'];
export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;
const images = new Map();

function load(name) {
  if (!images.has(name)) {
    const image = new Image();
    image.src = artUrl(name);
    images.set(name, image.decode().then(() => image).catch(error => {
      images.delete(name);
      throw error;
    }));
  }
  return images.get(name);
}

function relight(image, night) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  const wash = ctx.createLinearGradient(0, image.height, image.width, 0);
  wash.addColorStop(0, night ? '#121f62ab' : '#44183e7a');
  wash.addColorStop(.73, night ? '#19479255' : '#fb663721');
  wash.addColorStop(1, night ? '#0adfff38' : '#ff936d33');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function artwork(tide) {
  for (const name of images.keys()) {
    if (plates.some(p => name.startsWith(p) && name !== p + tide.sky)) images.delete(name);
  }
  const names = [...shared, ...subjects, ...plates];
  const entries = await Promise.all(names.map(async name => {
    const image = await load(plates.includes(name) ? name + tide.sky : name);
    const light = tide.sky && subjects.includes(name);
    return [name, light ? relight(image, tide.sky === '-night') : image];
  }));
  return Object.fromEntries(entries);
}
