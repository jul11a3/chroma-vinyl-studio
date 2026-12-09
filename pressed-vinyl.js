import {drawSpray} from './spray.js?v=pvc-20261209';

const TAU = Math.PI * 2;

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function drawPressedVinyl(g, design, resolution) {
  const random = randomGenerator(design.seed);
  const pigment = design.colors[0];
  g.save();
  g.beginPath();
  g.arc(450, 450, 437, 0, TAU);
  g.clip();

  // Clear PVC carries a pale body colour with a darker, refracting rim.
  const body = g.createRadialGradient(403, 378, 90, 450, 450, 441);
  body.addColorStop(0, '#f4eee0d2');
  body.addColorStop(.67, '#d9d6c9b8');
  body.addColorStop(.95, '#eee9dae8');
  body.addColorStop(.987, '#a5a99ba9');
  body.addColorStop(1, '#faf8eeed');
  g.fillStyle = body;
  g.fillRect(0, 0, 900, 900);

  // Broad pigment petals sit inside the resin, rather than on its surface.
  const petals = Array.from({length: 17}, () => ({
    angle: random() * TAU,
    radius: 150 + random() * 135,
    width: 22 + random() * 55,
    length: 90 + random() * 150,
    alpha: .50 + random() * .36,
    skew: random() * .7 - .35
  }));
  for (const petal of petals) {
    g.save();
    g.translate(450, 450);
    g.rotate(petal.angle);
    const wash = g.createLinearGradient(100, 0, 420, 0);
    wash.addColorStop(0, pigment + '00');
    wash.addColorStop(.35, pigment + 'ef');
    wash.addColorStop(.8, pigment + 'e0');
    wash.addColorStop(1, pigment + '00');
    g.fillStyle = wash;
    g.globalAlpha = petal.alpha;
    g.beginPath();
    const inner = petal.radius - petal.length;
    const outer = Math.min(421, petal.radius + petal.length);
    const bend = petal.width * petal.skew;
    g.moveTo(inner, 0);
    g.bezierCurveTo(inner + 55, -petal.width * .35, outer - 95, -petal.width + bend, outer - 22, -petal.width * .63);
    g.bezierCurveTo(outer + 14, -petal.width * .48, outer - 12, petal.width * .36, outer - 34, petal.width * .55);
    g.bezierCurveTo(outer - 90, petal.width * .82 + bend, inner + 50, petal.width * .44, inner, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
  drawSpray(g, design, resolution);

  // Fine concentric cuts scatter a directional studio light.
  const lighting = g.createConicGradient(-.8, 450, 450);
  for (const [stop, color] of [
    [0, '#fffdeb8c'], [.07, '#ffffff08'], [.24, '#1c303b20'],
    [.42, '#ffffff05'], [.51, '#fffbed96'], [.59, '#ffffff08'],
    [.78, '#17323c19'], [.94, '#ffffff08'], [1, '#fffdeb8c']
  ]) lighting.addColorStop(stop, color);
  g.fillStyle = lighting;
  g.fillRect(0, 0, 900, 900);
  for (let radius = 145; radius < 434; radius += 1.05 + random() * .52) {
    g.beginPath();
    g.arc(450, 450, radius, 0, TAU);
    g.lineWidth = .28 + random() * .46;
    g.strokeStyle = radius % 4 < 1.8 ? '#65727032' : '#fffdf0a1';
    g.stroke();
  }
  for (let grain = 0; grain < 4200; grain++) {
    const angle = random() * TAU;
    const radius = 147 + random() * 285;
    const directional = Math.pow(Math.abs(Math.cos(angle + .8)), 9);
    g.strokeStyle = '#ffffff';
    g.globalAlpha = (.02 + directional * .35) * random();
    g.lineWidth = .35;
    g.beginPath();
    g.arc(450, 450, radius, angle, angle + .001 + random() * .014);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const [radius, color, width] of [
    [436, '#fffbeeef', 1.8], [433, '#ffffff85', 1],
    [430, '#3c535345', .8], [420, '#fffffc65', .8], [150, '#36413b50', .8]
  ]) {
    g.beginPath();
    g.arc(450, 450, radius, 0, TAU);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }

  // An original paper label leaves the reference artwork out of the material.
  g.fillStyle = '#292d27';
  g.beginPath();
  g.arc(450, 450, 142, 0, TAU);
  g.fill();
  const paper = g.createRadialGradient(420, 400, 12, 450, 450, 137);
  paper.addColorStop(0, '#fff8dc');
  paper.addColorStop(1, '#ded6b9');
  g.fillStyle = paper;
  g.beginPath();
  g.arc(450, 450, 135, 0, TAU);
  g.fill();
  g.strokeStyle = '#30382e';
  for (const radius of [129, 123, 65]) {
    g.beginPath();
    g.arc(450, 450, radius, 0, TAU);
    g.lineWidth = 1;
    g.stroke();
  }
  g.textAlign = 'center';
  g.fillStyle = '#30382e';
  g.font = '12px Georgia, serif';
  g.fillText('CHROMA  •  COLOUR PRESSING', 450, 366, 190);
  g.font = 'bold 24px Georgia, serif';
  g.fillText(design.label || 'CHROMA', 450, 420, 212);
  g.font = '12px Georgia, serif';
  g.fillText('SIDE A', 450, 488);
  g.fillText('33 ⅓ RPM', 450, 537);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(450, 450, 8, 0, TAU);
  g.fill();
  g.restore();
}
