import {analyze, draw, example, generate, styles} from './record.js';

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

const key = 'chroma-collection-1';
let saved = [];
try {
  saved = JSON.parse(localStorage.getItem(key)) || [];
} catch {
  saved = [];
}
let locked = false;
let designs = [example, ...generate(example, true).slice(1)];
let selected = 0;
let uploadVersion = 0;
let toastTimer, renderFrame;

const current = () => designs[selected];
const canvas = byId('disc');
const variantButtons = [];
const colorInputs = [];
function toast(message) {
  byId('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { byId('toast').textContent = ''; }, 3200);
}
function miniature(size) {
  const thumbnail = document.createElement('canvas');
  thumbnail.width = thumbnail.height = size;
  thumbnail.setAttribute('aria-hidden', 'true');
  return thumbnail;
}
for (let i = 0; i < 3; i++) {
  const button = document.createElement('button');
  button.className = 'variant';
  const name = document.createElement('span');
  name.textContent = '方案 0' + (i + 1);
  button.append(miniature(130), name);
  button.addEventListener('click', () => {
    selected = i;
    refresh();
  });
  byId('variants').append(button);
  variantButtons.push(button);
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
    draw(canvas, current());
    draw(variantButtons[selected].firstElementChild, current());
  });
}
function update(changes) {
  designs[selected] = {...current(), ...changes};
  renderSelected();
}
function setRange(id, value) {
  const input = byId(id);
  input.value = value;
  input.style.setProperty('--fill', value + '%');
  byId(id + '-value').textContent = value + '%';
}
function refreshThumbnails() {
  variantButtons.forEach((button, i) => draw(button.firstElementChild, designs[i]));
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
  byId('label').value = design.label;
  byId('finish').textContent = styles[design.style];
  variantButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === selected));
  byId('saved-count').textContent = saved.length;
  renderSelected();
}
function newBatch(source) {
  designs = generate(source, locked);
  selected = 0;
  refreshThumbnails();
  refresh();
}
byId('generate').addEventListener('click', () => {
  newBatch(current());
  toast('已生成 3 个新方案');
});
byId('lock').addEventListener('click', (event) => {
  locked = !locked;
  event.currentTarget.setAttribute('aria-pressed', locked);
  setIcon(event.currentTarget.firstElementChild, locked ? 'lock' : 'unlock');
  toast(locked ? '已锁定当前配色，随机生成时会保留全部颜色' : '已解锁配色');
});
byId('techniques').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-style]');
  if (!button) return;
  update({style: button.dataset.style});
  refresh();
});
for (const id of ['density', 'opacity']) {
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
    if (locked) {
      locked = false;
      byId('lock').setAttribute('aria-pressed', 'false');
      setIcon(byId('lock').firstElementChild, 'unlock');
    }
    newBatch({...current(), ...image});
    toast('已从图片提取 4 种颜色');
  } catch {
    if (version === uploadVersion) toast('无法分析这张图片，请试试 JPEG、PNG 或 WebP');
  }
}

byId('spin').addEventListener('click', (event) => {
  const spinning = canvas.classList.toggle('spinning');
  const button = event.currentTarget;
  button.setAttribute('aria-pressed', spinning);
  setIcon(button.firstElementChild, spinning ? 'pause' : 'play');
  button.lastElementChild.textContent = spinning ? '暂停旋转' : '旋转预览';
});
function persist(next) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
    saved = next;
    byId('saved-count').textContent = saved.length;
    return true;
  } catch {
    toast('本地存储不可用或已满，仍可导出 PNG');
    return false;
  }
}
byId('save').addEventListener('click', () => {
  const design = current();
  if (saved.some((item) => JSON.stringify(item.design) === JSON.stringify(design))) {
    toast('这个方案已在收藏中');
    return;
  }
  if (persist([{id: crypto.randomUUID(), design}, ...saved])) toast('已存入我的收藏');
});
byId('export').addEventListener('click', () => {
  draw(canvas, current());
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
const library = byId('library');
function renderLibrary() {
  const list = byId('library-list');
  list.replaceChildren();
  if (!saved.length) {
    const message = document.createElement('p');
    message.textContent = '收藏的唱片会出现在这里。';
    list.append(message);
  }
  saved.forEach(({id, design}) => {
    const row = document.createElement('div');
    row.className = 'library-row';
    const open = document.createElement('button');
    const caption = document.createElement('span');
    const preview = miniature(120);
    caption.textContent = (design.label || '无标题唱片') + ' · ' + styles[design.style];
    open.append(preview, caption);
    draw(preview, design);
    open.addEventListener('click', () => {
      designs = [design, ...generate(design, locked).slice(1)];
      selected = 0;
      refreshThumbnails();
      refresh();
      library.close();
      toast('已打开收藏的唱片');
    });
    const remove = document.createElement('button');
    remove.textContent = '移除';
    remove.setAttribute('aria-label', '移除 ' + (design.label || '无标题唱片'));
    remove.addEventListener('click', () => {
      if (persist(saved.filter((item) => item.id !== id))) renderLibrary();
    });
    row.append(open, remove);
    list.append(row);
  });
}
byId('collection').addEventListener('click', () => {
  renderLibrary();
  library.showModal();
});
byId('close-library').addEventListener('click', () => library.close());
refreshThumbnails();
refresh();
