const size = 232;
let surface, context, pixels;

function rgb(hex) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}

// Smooth union lets the bodies of oil join without a seam as they meet.
function join(a, b, radius) {
  const overlap = Math.max(0, radius - Math.abs(a - b)) / radius;
  return Math.min(a, b) - overlap * overlap * radius * .25;
}

export function drawLayeredOil(ctx, design, pose = {}) {
  if (!surface) {
    surface = document.createElement('canvas');
    surface.width = surface.height = size;
    context = surface.getContext('2d');
    pixels = context.createImageData(size, size);
  }
  const time = pose.time ?? 0;
  const speed = design.gooeyness ?? .75;
  const amplitude = (design.clumpFactor ?? .8) / 1.25;
  const phase = time * speed * 1.35;
  const agitation = Math.min(1, (pose.ripple ?? 0) * 1.85);
  const displacement = Math.sin(phase) * amplitude;
  const seedPhase = (design.seed % 360) * Math.PI / 180;
  const angle = (pose.angle ?? 0) + (pose.x ?? 0) * 1.2 + displacement * .5;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const fill = .02 - (pose.y ?? 0) * .5;
  const stretch = .23 + amplitude * .22 + agitation * .21;
  const tint = rgb(design.colors[0]);
  const accent = rgb(design.colors[1]);
  const film = [113, 201, 216].map((value, index) => value * .64 + tint[index] * .27 + accent[index] * .09);
  const data = pixels.data;
  const grain = (design.ballCount ?? 15) / 50;
  const kernel = .18;
  const lobeX = -.43 + Math.sin(phase + seedPhase) * .24;
  const lobeY = -.11 + Math.cos(phase * 1.13) * .18 - agitation * .44;
  const channelX = .18 + displacement * .24;
  const channelY = .17 + Math.sin(phase * 1.3 + .8) * .14;
  const channelRadius = .085 + (.13 * amplitude + .11 * agitation) * (.5 + .5 * Math.sin(phase * 1.7 + seedPhase));

  for (let row = 0, index = 0; row < size; row++) {
    const yy = (row + .5) / size * 2 - 1;
    for (let col = 0; col < size; col++, index += 4) {
      const xx = (col + .5) / size * 2 - 1;
      const radius = Math.hypot(xx, yy);
      if (radius > .974) {
        data[index + 3] = 0;
        continue;
      }
      const x = xx * cosine + yy * sine;
      const y = yy * cosine - xx * sine;
      const meniscus = fill + displacement * Math.sin(x * 4.8 + phase) * stretch
        + agitation * .20 * Math.sin(x * 6.2 - phase)
        - .09 * Math.pow(Math.abs(x), 6);
      const pool = meniscus - y;
      const lobe = Math.hypot((x - lobeX) * .86, (y - lobeY) * 1.18) - stretch;
      const reach = Math.hypot((x - .47 - displacement * .15) * 1.20, (y + .08 + agitation * .43) * .70) - stretch * .62;
      const hole = Math.hypot((x - channelX) * .80, (y - channelY) * 1.23) - channelRadius;
      const edge = Math.max(-hole, join(join(pool, lobe, kernel), reach, kernel));
      const coverage = Math.max(0, Math.min(1, .5 - edge * size / 2));
      const highlight = Math.exp(-Math.abs(edge + .003) * 126);
      const fold = Math.exp(-Math.abs(edge + .025) * 75) * .19;
      const glass = Math.exp(-Math.abs(radius - .955) * 185);
      const reflection = Math.max(0, Math.cos(Math.atan2(yy, xx) + 2.2)) ** 9;
      const glint = ((col * 131 + row * 97 + design.seed % 4093) % 827) < grain * 4 ? 36 : 0;
      const light = highlight * 107 + glass * (45 + 70 * reflection) + fold * 61 + glint * coverage;
      const pigment = .93 + .07 * Math.sin(x * 3 - y * 4);
      for (let channel = 0; channel < 3; channel++) {
        data[index + channel] = Math.min(255, (coverage > .03 ? film[channel] * pigment : (channel === 0 ? 203 : 226)) + light);
      }
      data[index + 3] = Math.min(247, 19 + coverage * 163 + highlight * 113 + glass * 160 + reflection * 16);
    }
  }
  context.putImageData(pixels, 0, 0);
  ctx.drawImage(surface, 0, 0, 900, 900);
}
