export const styles = { clear: '透明胶', splash: '溅射盘', liquid: '液体盘' };
const TAU = 2 * Math.PI;
export const example = {
  colors: ['#53e2dc', '#fa287e', '#b272f3', '#29264f'], style: 'splash',
  density: 58, opacity: 88, label: 'CHROMA', seed: 42817,
  source: 'inspiration.jpg', name: '示例灵感图', brightness: 58
};
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function generate(design, locked) {
  return Array.from({ length: 3 }, (_, index) => {
    const colors = [...design.colors];
    if (!locked && index > 0) {
      const firstAccent = colors.splice(1, 1)[0];
      colors.splice(index === 1 ? 2 : 3, 0, firstAccent);
      if (index === 2) [colors[1], colors[2]] = [colors[2], colors[1]];
    }
    const shift = () => Math.round(Math.random() * 18) - 9;
    const clamp = (value) => Math.min(100, Math.max(0, value));
    return {...design, colors, density: clamp(design.density + shift()),
      opacity: clamp(design.opacity + shift()), seed: Math.floor(Math.random() * 4294967296)};
  });
}
function oval(g, x, y, w, h, angle, color) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, w, h, angle, 0, TAU);
  g.fill();
}
function splatter(g, random, colors, density) {
  const rays = Array.from({length: 26}, () => random() * TAU);
  for (let i = 0; i < density * 790; i++) {
    const ray = rays[i % rays.length];
    const r = 133 + 305 * Math.sqrt(random());
    const a = ray + (random() - .5) * (.04 + (440 - r) / 1030);
    const x = 450 + Math.cos(a) * r;
    const y = 450 + Math.sin(a) * r;
    const size = .7 + Math.pow(random(), 5) * (9 + r / 36);
    g.globalAlpha = .30 + random() * .62;
    oval(g, x, y, size * (1.1 + random() * 1.5), size * (.31 + random() * .52),
      a + (random() - .5) * .5, colors[i % 7 < 5 ? 1 : 2 + i % 2]);
    if (size > 8) {
      g.globalAlpha = .2;
      oval(g, x - 1, y - 1, size * .7, size * .22, a, '#ffffff');
    }
  }
}
function liquid(g, random, colors, density) {
  const phase = random() * TAU;
  const count = Math.round(density * 47);
  for (let i = 0; i < count; i++) {
    const offset = i * TAU / count;
    const swell = 10 + random() * 38;
    g.globalAlpha = .20 + random() * .53;
    g.fillStyle = colors[1 + i % 3];
    g.beginPath();
    for (let edge = 0; edge < 2; edge++) {
      for (let j = 0; j <= 70; j++) {
        const r = 8 + (edge ? 70 - j : j) * 6.7;
        const width = Math.sin(r * .016 + phase + offset) * .53 + .8;
        const a = offset + .8 * Math.sin(r * .007 + phase) +
          .19 * Math.cos(r * .018 + offset * 3) + edge * width * swell / (r + 65);
        const x = 450 + r * Math.cos(a);
        const y = 450 + r * Math.sin(a);
        if (!edge && !j) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    }
    g.fill();
  }
}
function translucent(g, random, colors, density) {
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < density * 12; i++) {
    const a = random() * TAU;
    const x = 450 + 410 * Math.cos(a);
    const y = 450 + 410 * Math.sin(a);
    const wash = g.createRadialGradient(x, y, 0, x, y, 130 + random() * 360);
    wash.addColorStop(0, colors[1 + i % 3] + 'a2');
    wash.addColorStop(1, colors[1 + i % 3] + '00');
    g.fillStyle = wash;
    g.fillRect(0, 0, 900, 900);
  }
  g.globalCompositeOperation = 'source-over';
}
export function draw(canvas, design) {
  const g = canvas.getContext('2d');
  const {colors, seed, label, style, opacity, density, brightness} = design;
  const random = seeded(seed);
  const scale = canvas.width / 900;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, 900, 900);
  g.save();
  g.beginPath();
  g.arc(450, 450, 437, 0, TAU);
  g.clip();
  const base = g.createRadialGradient(405, 375, 40, 450, 450, 445);
  base.addColorStop(0, colors[2]);
  base.addColorStop(.34, colors[0]);
  base.addColorStop(.82, colors[0]);
  base.addColorStop(1, colors[3]);
  g.globalAlpha = (style === 'clear' ? .07 : .13) + opacity / 100 * (style === 'clear' ? .61 : .87);
  g.fillStyle = base;
  g.fillRect(0, 0, 900, 900);
  g.save();
  if (style === 'splash') splatter(g, random, colors, density / 100);
  if (style === 'liquid') liquid(g, random, colors, density / 100);
  if (style === 'clear') translucent(g, random, colors, density / 100);
  g.restore();
  g.globalAlpha = 1;
  const shine = g.createConicGradient(-.83, 450, 450);
  const gloss = Math.round(55 + (brightness ?? 58) * .46).toString(16).padStart(2, '0');
  [[0,'#ffffff'+gloss],[.045,'#ffffff10'],[.17,'#14142d00'],
    [.28,'#17132949'],[.45,'#10172605'],[.5,'#ffffff50'],[.56,'#ffffff07'],
    [.72,'#1217291b'],[.90,'#090f2b44'],[.965,'#ffffff19'],[1,'#ffffff'+gloss]]
    .forEach(([stop, color]) => shine.addColorStop(stop, color));
  g.fillStyle = shine;
  g.fillRect(0, 0, 900, 900);
  for (let r = 134; r < 437; r += 1.9) {
    g.strokeStyle = r % 5 < 2 ? '#001416' : '#ffffff';
    g.globalAlpha = .058 + random() * .14;
    g.lineWidth = .65 + random() * .45;
    g.beginPath();
    g.arc(450, 450, r, 0, TAU);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.lineWidth = 2;
  for (const [r, color] of [[435,'#ffffff94'],[431,'#121a283a'],[422,'#ffffff38'],[411,'#0c263429'],[135,'#17292868'],[126,'#fafafa63']]) {
    g.strokeStyle = color;
    g.beginPath();
    g.arc(450, 450, r, 0, TAU);
    g.stroke();
  }
  oval(g, 450, 450, 118, 118, 0, '#19221f');
  g.strokeStyle = '#d5f93b72';
  g.lineWidth = 1.5;
  for (const r of [109, 103]) {
    g.beginPath();
    g.arc(450, 450, r, 0, TAU);
    g.stroke();
  }
  g.fillStyle = '#d6fa32';
  g.textAlign = 'center';
  g.font = 'bold 14px monospace';
  g.fillText('SIDE A  /  33⅓', 450, 403);
  g.font = 'bold 32px system-ui, sans-serif';
  g.fillText(label || 'CHROMA', 450, 431, 176);
  g.font = '12px monospace';
  g.fillText('CUSTOM PRESSING', 450, 508);
  g.globalCompositeOperation = 'destination-out';
  oval(g, 450, 450, 8, 8, 0, '#000');
  g.restore();
}
function hex(rgb) {
  return '#' + rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('');
}
export async function analyze(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 460 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const g = canvas.getContext('2d', {willReadFrequently: true});
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    const source = canvas.toDataURL('image/webp', .79);
    const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const bins = new Map();
    let light = 0, count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 110) continue;
      const r = pixels[i], blue = pixels[i + 2], green = pixels[i + 1];
      light += r * .2126 + green * .7152 + blue * .0722;
      count++;
      const key = (r >> 5) * 64 + (green >> 5) * 8 + (blue >> 5);
      const bin = bins.get(key) || [0, 0, 0, 0];
      bin[0] += r;
      bin[1] += green;
      bin[2] += blue;
      bin[3]++;
      bins.set(key, bin);
    }
    if (!count) throw new Error('这张图片没有可提取的颜色');
    const ranked = [...bins.values()].sort((a, b) => b[3] - a[3]);
    const colors = [];
    for (const bin of ranked) {
      const rgb = bin.slice(0, 3).map((value) => value / bin[3]);
      if (colors.every((color) => Math.hypot(...color.map((value, i) => value - rgb[i])) > 51)) colors.push(rgb);
      if (colors.length === 4) break;
    }
    const base = colors[0];
    const shades = [.64, .28, .87].map((factor, index) =>
      base.map((value) => index === 1 ? value * .58 : value + (255 - value) * factor));
    for (const shade of shades) {
      if (colors.length < 4) colors.push(shade);
    }
    return {colors: colors.map(hex), source, name: file.name, brightness: Math.round(light / count / 2.55)};
  } finally {
    URL.revokeObjectURL(url);
  }
}
