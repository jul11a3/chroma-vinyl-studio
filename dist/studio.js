import {spraySettings} from './spray.js?v=pvc-20261209';
import {createMetaBallsPreview} from './metaballs-preview.js?v=pvc-20261209';
import {createLiquidMotion, waterColors} from './liquid.js?v=pvc-20261209';
import {analyze, draw, example, generate, liquidEffect, styles} from './record.js?v=pvc-20261209';

const icons = {
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-9 4h4"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7-2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
  play: '<path d="M8 4l12 8-12 8z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  shuffle: '<path d="M3 6h3c4 0 6 12 10 12h5m-4-4 4 4-4 4M3 18h3c1.2 0 2.2-1 3-2.5m4-7C14 7 15 6 16 6h5m-4-4 4 4-4 4"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  download: '<path d="M12 4v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  shield: '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10zM9 12l2 2 4-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const byId = (id) => document.getElementById(id);
function setIcon(element, icon) {
  element.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[icon] + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach((node) => setIcon(node, node.dataset.icon));

let locked = false;
let designs = [example, ...generate(example, true).slice(1)];
let selected = 0;
let uploadVersion = 0;
let toastTimer, renderFrame;

const current = () => designs[selected];
const canvas = byId('disc');
let motion = createLiquidMotion();
let spinning = false;
let oilTime=0;
let liquidFrame = 0, lastFrame = 0, activeDesign, pointer;
let gravity = [0, 0];
const isLiquid = () => current().style === 'liquid';
const isLayeredOil = () => isLiquid() && liquidEffect(current()) === 'metaballs';
function paintPreview() {
  draw(canvas, current(), {...motion.pose,time:oilTime}, false, 480);
}
function animateLiquid(now) {
  liquidFrame = 0;
  if (!isLiquid()) return;
  const dt = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
  lastFrame = now;
  const moving = motion.step(dt, ...gravity, spinning);
  const flowing = isLayeredOil() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (flowing) oilTime += Math.min(dt,.1);
  paintPreview();
  if (moving || flowing) wakeLiquid();
  else lastFrame = 0;
}
function wakeLiquid() {
  if (isLiquid() && !liquidFrame) liquidFrame = requestAnimationFrame(animateLiquid);
}
function syncPreview() {
  const liquid = isLiquid();
  if (activeDesign && (activeDesign.seed !== current().seed || activeDesign.style !== current().style || liquidEffect(activeDesign) !== liquidEffect(current()))) {
    motion = createLiquidMotion();
    lastFrame = 0;
  }
  activeDesign = current();
  canvas.classList.toggle('liquid-preview', liquid);
  wakeLiquid();
}
function discPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return [(event.clientX-bounds.left)/bounds.width*2-1,
    (event.clientY-bounds.top)/bounds.height*2-1];
}
canvas.addEventListener('pointerdown', event => {
  if (!isLiquid() || pointer || event.button !== 0) return;
  const point = discPoint(event);
  if (Math.hypot(...point) >= .973) return;
  pointer = {id:event.pointerId, point};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (!isLiquid() || pointer?.id !== event.pointerId) return;
  const [x, y] = discPoint(event);
  const [px, py] = pointer.point;
  motion.kick(x-px, y-py, px*y-py*x);
  pointer.point = [x, y];
  wakeLiquid();
});
canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
const colorInputs = [];
function toast(message) {
  byId('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { byId('toast').textContent = ''; }, 3200);
}
for (let i = 0; i < 4; i++) {
  const swatch = document.createElement('label');
  swatch.className = 'swatch';
  const input = document.createElement('input');
  const code = document.createElement('span');
  input.type = 'color';
  input.setAttribute('aria-label', i === 0 ? '主色' : '辅色 ' + i);
  swatch.append(input, code);
  byId('palette').append(swatch);
  colorInputs.push({input, code});
  input.addEventListener('input', () => {
    const colors = [...current().colors];
    colors[i] = input.value;
    code.textContent = input.value.toUpperCase();
    update({colors});
  });
}
function renderSelected() {
  cancelAnimationFrame(renderFrame);
  renderFrame = requestAnimationFrame(() => {
    paintPreview();
  });
}
function update(changes) {
  document.dispatchEvent(new CustomEvent('design-changed'));
  designs[selected] = {...current(), ...changes};
  renderSelected();
}
function setRange(id, value) {
  const input = byId(id);
  input.value = value;
  const percentage = (value - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100;
  input.style.setProperty('--fill', percentage + '%');
  const display = ['gooeyness', 'clumpFactor', 'sprayDensity', 'sprayLength', 'colorIntensity'].includes(id)
    ? value.toFixed(2)
    : ['ballCount', 'randomSeed'].includes(id) ? value : value + '%';
  byId(id + '-value').textContent = display;
}
function refresh() {
  const design = current();
  byId('source-image').src = design.source;
  byId('image-name').textContent = design.name;
  byId('image-name').title = design.name;
  colorInputs.forEach(({input, code}, index) => {
    input.value = design.colors[index];
    code.textContent = input.value.toUpperCase();
  });
  byId('techniques').querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.style === design.style);
  });
  setRange('density', design.density);
  setRange('opacity', design.opacity);
  setRange('gooeyness', design.gooeyness ?? .75);
  setRange('ballCount', design.ballCount ?? 15);
  setRange('clumpFactor', design.clumpFactor ?? .8);
  const spray = design.style === 'splash';
  if (spray) {
    for (const [id, value] of Object.entries(spraySettings(design))) setRange(id, value);
  }
  byId('spray-tuning').hidden = !spray;
  byId('standard-tuning').hidden = isLayeredOil() || spray;
  byId('liquid-tuning').hidden = !isLayeredOil();
  const effects = byId('liquid-effects');
  effects.hidden = !isLiquid();
  for (const button of effects.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.liquidEffect === liquidEffect(design));
  }
  byId('label').value = design.label;
  syncPreview();
  renderSelected();
}
function newBatch(source) {
  document.dispatchEvent(new CustomEvent('design-changed'));
  designs = generate(source, locked);
  selected = 0;
  refresh();
}
byId('lock').addEventListener('click', (event) => {
  locked = !locked;
  event.currentTarget.setAttribute('aria-pressed', locked);
  setIcon(event.currentTarget.firstElementChild, locked ? 'lock' : 'unlock');
  toast(locked ? '已锁定当前配色，随机生成时会保留全部颜色' : '已解锁配色');
});
byId('techniques').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-style]');
  if (!button) return;
  const style = button.dataset.style;
  const design = current();
  const changes = {style};
  if (style === 'liquid' && design.style !== 'liquid') {
    if (!locked && design.colors.every((color, i) => color === example.colors[i])) changes.colors = [...waterColors];
    if (design.label === example.label) changes.label = 'THE 1975';
  } else if (design.style === 'liquid' && style !== 'liquid') {
    if (!locked && design.colors.every((color, i) => color === waterColors[i])) changes.colors = [...example.colors];
    if (design.label === 'THE 1975') changes.label = example.label;
  }
  update(changes);
  refresh();
});
byId('liquid-effects').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-liquid-effect]');
  if (!button || !isLiquid() || button.dataset.liquidEffect === liquidEffect(current())) return;
  update({liquidEffect: button.dataset.liquidEffect});
  refresh();
});
for (const id of ['density', 'opacity', 'gooeyness', 'ballCount', 'clumpFactor', 'sprayDensity', 'sprayLength', 'randomSeed', 'colorIntensity']) {
  byId(id).addEventListener('input', (event) => {
    const value = Number(event.target.value);
    setRange(id, value);
    update({[id]: value});
  });
}
byId('label').addEventListener('input', (event) => update({label: event.target.value}));

const upload = byId('upload');
const fileInput = byId('file');
upload.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) importImage(fileInput.files[0]);
  fileInput.value = '';
});
for (const type of ['dragenter', 'dragover']) {
  upload.addEventListener(type, (event) => {
    event.preventDefault();
    upload.classList.add('drag');
  });
}
upload.addEventListener('dragleave', (event) => {
  if (!upload.contains(event.relatedTarget)) upload.classList.remove('drag');
});
upload.addEventListener('drop', (event) => {
  event.preventDefault();
  upload.classList.remove('drag');
  if (event.dataTransfer.files[0]) importImage(event.dataTransfer.files[0]);
});
async function importImage(file) {
  const version = ++uploadVersion;
  if (file.type && !file.type.startsWith('image/')) {
    toast('请选择图片文件');
    return;
  }
  try {
    toast('正在提取图片配色…');
    const image = await analyze(file);
    if (version !== uploadVersion) return;
    const keep = locked || !confirm('是否用新封面重新提取唱片配色？取消将保留当前配色。');
    newBatch({...current(), ...image, ...(keep ? {colors:[...current().colors]} : {})});
    toast('已从图片提取 4 种颜色');
  } catch {
    if (version === uploadVersion) toast('无法分析这张图片，请试试 JPEG、PNG 或 WebP');
  }
}

byId('export').addEventListener('click', () => {
  draw(canvas, current(), {...motion.pose,time:oilTime});
  const name = (current().label.trim() || 'CHROMA').replace(/[\\/:*?"<>|]/g, '-');
  canvas.toBlob((blob) => {
    if (!blob) {
      toast('导出失败，请重试');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = name + '-vinyl.png';
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('已导出 900 × 900 PNG');
  }, 'image/png');
});

export const editor = {
 get: () => structuredClone({...current(), ...(current().style === 'splash' ? spraySettings(current()) : {})}),
 load(design) { designs=[structuredClone(design),...generate(design,true).slice(1)]; selected=0; spinning=false; oilTime=0; motion=createLiquidMotion(); lastFrame=0; refresh(); },
 suspend() { ++uploadVersion; cancelAnimationFrame(liquidFrame); liquidFrame=0; lastFrame=0; },
 resume() { refresh(); },
 capture() { draw(canvas,current(),{...motion.pose,time:oilTime}); return canvas.toDataURL("image/png"); }
};
refresh();
