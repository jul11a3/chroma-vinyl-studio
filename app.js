import {editor} from './studio.js?v=pvc-20261209';
import {analyze, draw, example, generate} from './record.js?v=pvc-20261209';
import {albumArchive} from './album-archive.js?v=atlas-20261214';

const $ = id => document.getElementById(id);
const on = (id, fn) => $(id).addEventListener('click', fn);
const archiveOrder = [8,9,1,2,10,3,4,5,6,7];
const samples = archiveOrder.map((archiveId, i) => {
  const entry = albumArchive.find(item=>item.id===archiveId);
  return {id:'sample-' + (i + 1), archiveId, title:entry.name,
    cover:i===4?'covers/cover-5-ram.jpg':'covers/cover-' + (i+1) + '.jpg', sample:true,
    artist:entry.artist==='—'?'':entry.artist};
});
const audio = $('audio');
audio.volume = .7;
let albums = [], hidden = [], selected = samples[0].id;
let scene = 'gallery', draft, dirty = false, mounted, activeTrack, audioURL, playing = false;
let toastTimer, undo, loadingAlbum = 0, busy = false;
let albumTransition;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const db = new Promise((resolve,reject) => {
  const request = indexedDB.open('chroma-studio',1);
  request.onupgradeneeded = () => request.result.createObjectStore('studio');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
db.catch(()=>{});
async function store(mode, value) {
  const database = await db;
  return new Promise((resolve,reject) => {
    const tx = database.transaction('studio',mode);
    const target = tx.objectStore('studio');
    const request = mode === 'readonly' ? target.get('collection') : target.put(value,'collection');
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error || Error('storage'));
  });
}
function toast(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').textContent='',3500);
}
async function persist(nextAlbums, nextHidden=hidden, nextUndo=undo) {
  try {
    await store('readwrite',{albums:nextAlbums,hidden:nextHidden,undo:nextUndo});
    albums = nextAlbums;
    hidden = nextHidden;
    undo = nextUndo;
    renderShelf();
    return true;
  } catch {
    toast('保存失败。请检查浏览器存储空间后重试。');
    return false;
  }
}
let pendingDialog;
function ask(title, description, options) {
  const dialog=$('confirm-dialog');
  if (pendingDialog) return Promise.resolve('cancel');
  $('confirm-title').textContent=title;
  $('confirm-message').textContent=description;
  $('confirm-actions').replaceChildren();
  for (const [value,label,primary] of options) {
    const button=document.createElement('button');
    button.textContent=label;
    if(primary) button.className='primary';
    button.onclick=()=>dialog.close(value);
    $('confirm-actions').append(button);
  }
  dialog.returnValue='cancel';
  dialog.showModal();
  return new Promise(resolve => pendingDialog=resolve);
}
$('confirm-dialog').addEventListener('close',()=>{
  const resolve=pendingDialog;
  pendingDialog=null;
  resolve?.($('confirm-dialog').returnValue);
});
const visibleAlbums = () => [...albums,...samples.filter(a=>!hidden.includes(a.id))];
function replaceOldHelmetCover(album) {
  const update = source => typeof source === 'string' && /(?:^|\/)covers\/cover-5\.jpg(?:[?#].*)?$/.test(source)
    ? 'covers/cover-5-ram.jpg' : source;
  return {
    ...album,
    cover: update(album.cover),
    ...(album.design ? {design: {...album.design, source: update(album.design.source)}} : {})
  };
}
function renderShelf() {
  const list=visibleAlbums();
  if (!list.some(a=>a.id===selected)) selected=list[0]?.id;
  const current=list.findIndex(a=>a.id===selected);
  const album=list[current];
  const cards=$('cards');
  const old=new Map([...cards.children].map(el=>[el.dataset.id,el]));
  const small=matchMedia('(max-width:760px)').matches;
  list.forEach((item,index)=>{
    let card=old.get(item.id);
    if (!card) {
      card=document.createElement('button');
      card.className='album-card';
      card.dataset.id=item.id;
      const img=document.createElement('img');
      img.alt='';
      img.draggable=false;
      card.append(img);
      card.onclick=()=>{
        if (performance.now()<ignoreClickUntil) return;
        selected=item.id;
        openAlbum(visibleAlbums().find(a=>a.id===item.id));
      };
      cards.append(card);
    }
    old.delete(item.id);
    if(card.firstChild.getAttribute('src')!==item.cover) card.firstChild.src=item.cover;
    const delta=index-current;
    const distance=Math.abs(delta);
    const shown=distance<=10;
    card.setAttribute('aria-label',item.title);
    card.setAttribute('aria-pressed',String(!delta));
    card.tabIndex=delta ? -1 : 0;
    card.hidden=!shown;
    card.classList.toggle('selected',!delta);
    const spacing = shelf.clientWidth * (small ? .145 : .101);
    const climb = shelf.clientHeight * (small ? .083 : .102);
    const x = delta * spacing + dragOffset;
    const y = -delta * climb - dragOffset * climb / spacing;
    const styles = {x:x+"px", y:y+"px", scale:Math.max(.76,1-distance*.024), z:200-distance, opacity:Math.max(.54,1-distance*.045), order:Math.min(index,10), drag:"0px"};
    for(const [name,value] of Object.entries(styles)) card.style.setProperty('--'+name,value);
  });
  for(const card of old.values()) card.remove();
  $('shelf-empty').hidden=Boolean(album);
  renderArchivePanels(album);
}

let archivePanelKey;
function renderArchivePanels(album) {
  const key = JSON.stringify([album?.id,album?.title,album?.artist,innerWidth,(album?.tracks||[]).map(t=>t.title)]);
  if (key===archivePanelKey) return;
  archivePanelKey=key;
  const tracksPanel=$('archive-tracks'), detailsPanel=$('archive-details');
  tracksPanel.hidden=detailsPanel.hidden=!album;
  if (!album) return;
  const sampleIndex = Number(/^sample-(\d+)$/.exec(album.id)?.[1]) - 1;
  const entry = albumArchive.find(item=>item.id===(album.archiveId||archiveOrder[sampleIndex]));
  const tracks = entry?.tracks || (album.tracks||[]).map(track=>track.title);
  $('archive-track-list').replaceChildren(...(tracks.length?tracks:['暂无曲目信息']).map((title,index)=>{
    const row=document.createElement('li');row.className='archive-row';
    const line=document.createElement('div');line.className='archive-line';
    const value=document.createElement('span');value.className='archive-value';value.textContent=title;
    const number=document.createElement('span');number.className='archive-number';number.textContent=tracks.length?String(index+1):'—';
    line.append(value,number);row.append(line);return row;
  }));
  const fields=[['Name',album.title],['Artist',album.artist||entry?.artist||'—'],
    ['Release',entry?.release||'—'],['Tracks',entry?.trackCount||String(tracks.length)],['Genres',entry?.genres||'—']];
  $('archive-detail-list').replaceChildren(...fields.map(([label,text])=>{
    const row=document.createElement('div');row.className='archive-row';
    const line=document.createElement('div');line.className='archive-line';
    const term=document.createElement('dt');term.textContent=label;
    const value=document.createElement('dd');value.className='archive-value';value.textContent=text;
    line.append(term,value);row.append(line);return row;
  }));
  const notes=(entry?.notes||[]).join(' ');
  $('archive-note').textContent=notes;$('archive-note').hidden=!notes;
  for(const panel of [tracksPanel,detailsPanel]){
    panel.scrollTop=0;
    panel.getAnimations({subtree:true}).forEach(animation=>animation.cancel());
    if(reduced.matches) continue;
    panel.animate([{clipPath:panel===tracksPanel?'inset(0 100% 0 0)':'inset(0 0 0 100%)'},{clipPath:'inset(0 0 0 0)'}],
      {duration:550,easing:'cubic-bezier(.22,.8,.2,1)'});
    panel.querySelectorAll('.archive-line').forEach((line,index)=>line.animate(
      [{transform:'translateY(105%)'},{transform:'translateY(0)'}],
      {duration:600,delay:350+index*20,easing:'cubic-bezier(.22,.8,.2,1)',fill:'backwards'}));
  }
  requestAnimationFrame(()=>{
    for(const value of document.querySelectorAll('.archive-value')) {
      const text=value.textContent;
      const strip=document.createElement('span');strip.className='archive-scroll';
      const copy=document.createElement('span');copy.textContent=text;strip.append(copy);value.replaceChildren(strip);
      if(strip.scrollWidth<=value.clientWidth+1 || reduced.matches) continue;
      value.title=text;
      const separator=document.createElement('span');separator.textContent='▪';separator.setAttribute('aria-hidden','true');
      const duplicate=copy.cloneNode(true);duplicate.setAttribute('aria-hidden','true');
      strip.append(separator,duplicate);strip.classList.add('overflowing');
      const distance=duplicate.offsetLeft-copy.offsetLeft;
      strip.animate([{transform:'translateX(0)'},{transform:`translateX(-${distance}px)`}],
        {duration:distance/25*1000,delay:1500,iterations:Infinity,easing:'linear'});
    }
  });
}
function stepAlbum(direction) {
  const list=visibleAlbums();
  const current=list.findIndex(a=>a.id===selected);
  selected=list[Math.max(0,Math.min(list.length-1,current+direction))]?.id;
  renderShelf();
}
let startSwipe, dragOffset=0, ignoreClickUntil=0;
const shelf=$('shelf');
shelf.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  stepAlbum(event.key==='ArrowLeft'?-1:1);
});
shelf.addEventListener('pointerdown',event=>{
  if(event.button!==0 || event.target.closest('#shelf-empty, #skip-opening, .archive-panel')) return;
  if (shelf.classList.contains('intro-running')) closeOpening();
  startSwipe={id:event.pointerId,x:event.clientX,y:event.clientY};
});
shelf.addEventListener('pointermove',event=>{
  if(startSwipe?.id!==event.pointerId) return;
  const dx=event.clientX-startSwipe.x, dy=event.clientY-startSwipe.y;
  if(!dragOffset && (Math.abs(dx)<12 || Math.abs(dx)<Math.abs(dy))) return;
  if(!shelf.hasPointerCapture(event.pointerId)) shelf.setPointerCapture(event.pointerId);
  dragOffset=Math.max(-shelf.clientWidth*.48,Math.min(shelf.clientWidth*.48,dx*.83));
  shelf.classList.add('dragging');
  renderShelf();
});
function finishSwipe(event) {
  if(startSwipe?.id!==event.pointerId) return;
  const dx=event.clientX-startSwipe.x, dy=event.clientY-startSwipe.y;
  startSwipe=null;
  if(dragOffset) ignoreClickUntil=performance.now()+250;
  dragOffset=0;
  shelf.classList.remove('dragging');
  if(event.type==='pointerup'&&Math.abs(dx)>34&&Math.abs(dx)>Math.abs(dy)) stepAlbum((dx<0?1:-1)*Math.max(1,Math.floor(Math.abs(dx)/170)));
  else renderShelf();
}
shelf.addEventListener('pointerup',finishSwipe);
shelf.addEventListener('pointercancel',finishSwipe);
let wheelTimer;
shelf.addEventListener('wheel', event => {
  if(event.target.closest('.archive-panel')) return;
  if (event.ctrlKey || visibleAlbums().length < 2 || startSwipe) return;
  const amount = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (!amount) return;
  const list = visibleAlbums();
  const index = list.findIndex(album => album.id === selected);
  if (!dragOffset && ((amount < 0 && index === 0) || (amount > 0 && index === list.length - 1))) return;
  event.preventDefault();
  if (shelf.classList.contains('intro-running')) closeOpening();
  const spacing = shelf.clientWidth * (innerWidth <= 760 ? .145 : .101);
  const delta = amount * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? shelf.clientHeight : 1);
  dragOffset = Math.min(index * spacing, Math.max(-(list.length - 1 - index) * spacing, dragOffset - delta * .8));
  shelf.classList.add('dragging');
  renderShelf();
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => {
    const steps = Math.round(-dragOffset / spacing);
    dragOffset = 0;
    shelf.classList.remove('dragging');
    stepAlbum(steps || Math.sign(amount));
  }, 130);
}, {passive:false});
window.addEventListener('resize',()=>{
  renderShelf();
  if(innerWidth<=760) resetTools();
});
const selectedAlbum = () => visibleAlbums().find(a=>a.id===selected);

function show(name) {
  if (name !== 'editor') finishAlbumTransition();
  if(scene==='editor' && name!=='editor') {
    editor.suspend();
    draft=null;
    markDirty(false);
  }
  scene=name;
  if(name==='gallery') renderShelf();
  if(name!=='gallery') closeOpening();
  document.body.dataset.scene=name==='player'?'player':'gallery';
  $('gallery').hidden=name==='player';
  $('editor').hidden=name!=='editor';
  $('player').hidden=name!=='player';
  // Editing is an overlay on the album shelf, so the underlying layout stays put.
  shelf.hidden=false;
  $('gallery').classList.toggle('editing-album',name==='editor');
  shelf.inert=name==='editor';
  $('nav-gallery').toggleAttribute('aria-current',name!=='player');
  $('nav-player').toggleAttribute('aria-current',name==='player');
  $(name==='player'?'nav-player':'nav-gallery').setAttribute('aria-current','page');
  if(name==='player') window.scrollTo(0,0);
  renderPlayer();
}
function markDirty(value) {
  dirty=value;
}
document.addEventListener('design-changed',()=>{
  if(scene!=='editor') return;
  markDirty(true);
  queueMicrotask(()=>{if(scene==='editor') $('editor-cover').src=editor.get().source;});
});
function showEditor(album, design) {
  const origin = scene === 'gallery' ? captureAlbumTransition(album.id) : null;
  draft={...album,tracks:[...(album.tracks || [])]};
  if(mounted?.id===album.id) audio.pause();
  $('editor-cover').src=album.cover;
  updateDraftTracks();
  show('editor');
  editor.load(design);
  const panel=$('editor');
  panel.classList.remove('drawing-record');
  void panel.offsetWidth;
  panel.classList.add('drawing-record');
  animateAlbumCover(origin);
  markDirty(!album.design);
}

function finishAlbumTransition() {
  if (!albumTransition) return;
  albumTransition.animation?.cancel();
  for (const copy of albumTransition.copies) copy.remove();
  albumTransition = null;
}

function captureAlbumTransition(id) {
  finishAlbumTransition();
  closeOpening();
  const cards = [...$('cards').children];
  const target = cards.find(card => card.dataset.id === id);
  if (!target) return null;
  const origin = target.getBoundingClientRect();
  if (reduced.matches) return origin;
  const copies = [];
  for (const card of cards) {
    if (card === target || card.hidden) continue;
    const bounds = card.getBoundingClientRect();
    if (bounds.right < 0 || bounds.left > innerWidth || bounds.bottom < 0) continue;
    const copy = card.firstElementChild.cloneNode();
    copy.alt = '';
    copy.setAttribute('aria-hidden', 'true');
    copy.className = 'withdrawing-cover';
    Object.assign(copy.style, {
      left: bounds.left + 'px', top: bounds.top + 'px',
      width: bounds.width + 'px', height: bounds.height + 'px'
    });
    document.body.append(copy);
    copies.push(copy);
    const animation = copy.animate([
      {transform: 'translate(0, 0) scale(1)', opacity: .85},
      {transform: `translate(${origin.left - bounds.left}px, ${origin.top - bounds.top}px) scale(.2)`, opacity: 0}
    ], {duration: 150, easing: 'cubic-bezier(.3,0,.7,1)', fill: 'forwards'});
    animation.finished.then(() => copy.remove()).catch(() => copy.remove());
  }
  albumTransition = {copies};
  return origin;
}

function animateAlbumCover(origin) {
  if (!origin || reduced.matches) return;
  const cover = $('editor-cover');
  const destination = cover.getBoundingClientRect();
  const animation = cover.animate([
    {transformOrigin: '0 0', transform: `translate(${origin.left - destination.left}px, ${origin.top - destination.top}px) scale(${origin.width / destination.width})`},
    {transformOrigin: '0 0', transform: 'translate(0, 0) scale(1)'}
  ], {duration: 500, easing: 'cubic-bezier(.22,.75,.2,1)'});
  albumTransition ??= {copies: []};
  albumTransition.animation = animation;
  animation.finished.then(() => {
    if (albumTransition?.animation === animation) finishAlbumTransition();
  }).catch(() => {});
}
async function openAlbum(album) {
  if(!album || busy) return;
  if(scene==='editor'){
    if(draft?.id===album.id) return;
    if(!(await canLeave())) return;
  }
  const version=++loadingAlbum;
  if(album.design) {showEditor(album,album.design);return;}
  if (scene==='gallery') {
    showEditor(album, randomDesign(album));
    markDirty(false);
  }
  try {
    const response=await fetch(album.cover);
    if(!response.ok) throw Error('cover');
    const data=await analyze(await response.blob());
    if(version!==loadingAlbum) return;
    if (scene==='editor' && draft?.id===album.id) {
      if (!dirty) editor.load({...editor.get(),colors:data.colors,brightness:data.brightness});
      markDirty(true);
    } else showEditor(album,randomDesign(album,data));
  } catch {
    if(version!==loadingAlbum) return;
    if(scene==='editor'&&draft?.id===album.id) markDirty(true);
    else showEditor(album,randomDesign(album));
  }
}
function randomDesign(album,data={}) {
  const styles=['clear','splash','liquid'];
  const style=styles[Math.floor(Math.random()*styles.length)];
  return generate({...example,...data,style,source:album.cover,name:album.title,label:album.title.slice(0,24)},true)[0];
}
async function saveDraft(toPlayer=false) {
  if (!draft || busy) return false;
  busy=true;
  try {
    const design=editor.get();
    const previousId=draft.id;
    const item={...draft,id:draft.sample?crypto.randomUUID():draft.id,sample:false,cover:design.source,design,disc:editor.capture()};
    const next=albums.some(a=>a.id===item.id)?albums.map(a=>a.id===item.id?item:a):[item,...albums];
    if(!(await persist(next))) return false;
    draft={...item};
    selected=item.id;
    renderShelf();
    markDirty(false);
    if(mounted?.id===previousId) {mounted=item;renderPlayer();}
    if(toPlayer){show('player');mount(item,true);}
    else toast('作品已保存');
    return true;
  } finally {busy=false;}
}
async function canLeave() {
  if(busy) return false;
  if(scene!=='editor'||!dirty) return true;
  const answer=await ask('保留这次修改？','当前专辑有未保存的修改。',[['cancel','继续编辑'],['discard','放弃修改'],['save','保存后离开',true]]);
  if(answer==='save') return saveDraft();
  if(answer==='discard') return true;
  return false;
}
async function go(name){
  if(scene===name) return;
  if(!(await canLeave())) return;
  ++loadingAlbum;
  if(name==='editor') return openAlbum(selectedAlbum()||mounted||albums[0]);
  if(name==='player'&&!mounted) {
    const record=albums.find(a=>a.id===selected)||albums[0];
    if(record) mount(record);
  }
  show(name);
}
on('nav-gallery',()=>go('gallery'));
on('back-to-shelf',()=>go('gallery'));
on('nav-player',()=>go('player'));
on('mini-open',()=>go('player'));
document.querySelector('.brand').onclick=event=>{event.preventDefault();go('gallery');};
window.addEventListener('beforeunload',event=>{if(scene==='editor'&&dirty){event.preventDefault();event.returnValue='';}});

async function deleteAlbum(album) {
  if(!album||busy) return;
  const current=mounted?.id===album.id;
  const answer=await ask('删除「'+album.title+'」？',album.sample?'这张示例会从专辑架隐藏，可以随时恢复。':(current?'删除后会停止播放并取下唱片。':'封面、设计和音乐绑定会从此网站移除。')+' 设备里的原始文件仍会保留。',[['cancel','取消'],['delete','删除',true]]);
  if(answer!=='delete') return;
  const wasIndex=albums.findIndex(a=>a.id===album.id);
  if(!(await persist(albums.filter(a=>a.id!==album.id),album.sample?[...hidden,album.id]:hidden,{album,wasIndex}))) return;
  if(current) mount(null);
  if(draft?.id===album.id){draft=null;markDirty(false);show('gallery');}
  $('undo-bar').hidden=false;
}
on('delete-editor',()=>deleteAlbum(draft));
on('undo-delete',async()=>{
  if(!undo) return;
  const {album,wasIndex}=undo;
  const next=[...albums];
  if(!album.sample && wasIndex>=0) next.splice(wasIndex,0,album);
  if(await persist(next,hidden.filter(id=>id!==album.id),null)){
    selected=album.id;renderShelf();
    undo=null;$('undo-bar').hidden=true;
  }
});

const fileInput=$('new-cover-file'), cropDialog=$('upload-dialog'), cropImage=$('crop-image');
let cropUrl;
async function chooseCover() {if(await canLeave()) fileInput.click();}
on('add-album',chooseCover);
on('empty-upload',chooseCover);
fileInput.onchange=async()=>{
  const file=fileInput.files[0];
  fileInput.value='';
  if(!file) return;
  if(file.size>20*1024*1024){toast('请选择 20 MB 以内的图片');return;}
  cropUrl=URL.createObjectURL(file);
  cropImage.src=cropUrl;
  try {
    await cropImage.decode();
    $('album-name').value=file.name.replace(/\.[^.]+$/,'').slice(0,80);
    $('artist-name').value='';
    $('crop-x').value=$('crop-y').value=50;
    $('crop-zoom').value=1;
    updateCrop();
    cropDialog.showModal();
  } catch {URL.revokeObjectURL(cropUrl);cropUrl=null;toast('无法读取图片，请选择 JPEG、PNG 或 WebP。');}
};
function cropGeometry(size) {
  const scale=size/Math.min(cropImage.naturalWidth,cropImage.naturalHeight)*Number($('crop-zoom').value);
  const width=cropImage.naturalWidth*scale, height=cropImage.naturalHeight*scale;
  return [-(width-size)*$('crop-x').value/100,-(height-size)*$('crop-y').value/100,width,height];
}
function updateCrop() {
  const [x,y,w,h]=cropGeometry(220);
  Object.assign(cropImage.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
}
for(const id of ['crop-x','crop-y','crop-zoom']) $(id).oninput=updateCrop;
cropDialog.onclose=()=>{
  if(cropUrl) URL.revokeObjectURL(cropUrl);
  cropUrl=null;cropImage.removeAttribute('src');
};
document.querySelector('[data-close="upload-dialog"]').onclick=()=>cropDialog.close();
on('confirm-upload',async()=>{
  if($('confirm-upload').disabled) return;
  $('confirm-upload').disabled=true;
  try{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=720;
    canvas.getContext('2d').drawImage(cropImage,...cropGeometry(720));
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.91));
    if(!blob) throw Error('cover');
    const data=await analyze(blob);
    const title=$('album-name').value.trim()||'无标题专辑';
    const album={id:crypto.randomUUID(),title,artist:$('artist-name').value.trim(),cover:canvas.toDataURL('image/webp',.91),tracks:[]};
    cropDialog.close();
    showEditor(album,randomDesign(album,data));
  }catch{toast('无法处理这张封面，请重新选择。');}
  finally{$('confirm-upload').disabled=false;}
});

const tool=$('tool-window'), handle=$('tool-handle');
let windowDrag;
function resetTools(){tool.style.left=tool.style.top=tool.style.right='';}
handle.onpointerdown=event=>{
  if(event.button!==0||innerWidth<=760||event.target.closest('button')) return;
  const rect=tool.getBoundingClientRect();
  windowDrag={id:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
  handle.setPointerCapture(event.pointerId);
};
handle.onpointermove=event=>{
  if(windowDrag?.id!==event.pointerId) return;
  tool.style.right='auto';
  tool.style.left=Math.max(4,Math.min(innerWidth-tool.offsetWidth-4,event.clientX-windowDrag.x))+'px';
  tool.style.top=Math.max(4,Math.min(innerHeight-tool.offsetHeight-4,event.clientY-windowDrag.y))+'px';
};
handle.onlostpointercapture=()=>windowDrag=null;

function updateDraftTracks(){
  const count=draft?.tracks.length||0;
  $('editor-track-count').textContent=count?'已绑定 '+count+' 首音乐':'还没有绑定音乐';
}
const music=$('music-files');
let musicTarget;
on('editor-music',()=>{musicTarget={type:'draft',id:draft?.id};music.click();});
on('add-music',()=>{if(mounted){musicTarget={type:'player',id:mounted.id};music.click();}});
music.onchange=async()=>{
  const files=[...music.files];
  music.value='';
  const target=musicTarget;
  const tracks=files.filter(file=>(file.type.startsWith('audio/')||/\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(file.name))&&file.size<=80*1024*1024)
    .map(file=>({id:crypto.randomUUID(),title:file.name.replace(/\.[^.]+$/,''),blob:file}));
  if(!tracks.length){if(files.length) toast('请选择 80 MB 以内的音频文件');return;}
  if(target?.type==='draft'&&draft?.id===target.id&&scene==='editor'){
    draft.tracks.push(...tracks);markDirty(true);updateDraftTracks();
    toast('已添加 '+tracks.length+' 首音乐，保存作品后保留');
  } else if(target?.type==='player'&&mounted?.id===target.id) {
    await changeTracks([...(mounted.tracks||[]),...tracks]);
  }
  if(tracks.length<files.length) toast('部分文件格式不符或超过 80 MB。');
};
function mount(album,animate=false) {
  if(album?.id!==mounted?.id) setTrack(null);
  mounted=album;
  if(!activeTrack && mounted?.tracks?.length) setTrack(mounted.tracks[0]);
  renderPlayer();
  if(animate&&!reduced.matches) $('playing-disc').animate([
    {opacity:0,translate:'-20% -30%',scale:'.65'},
    {opacity:1,translate:'0 0',scale:'1'}
  ],{duration:800,easing:'cubic-bezier(.2,.8,.25,1)'});
}
function setTrack(track) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if(audioURL) URL.revokeObjectURL(audioURL);
  activeTrack=track;
  audioURL=undefined;
  playing=false;
  if(track?.blob){
    audioURL=URL.createObjectURL(track.blob);
    audio.src=audioURL;
  }
}
async function play() {
  if(!activeTrack?.blob){toast('请先为这张专辑添加本地音乐');return;}
  try {await audio.play();}
  catch {toast('这首曲目无法播放，请尝试其他格式或重新添加。');}
}
function togglePlay(){if(audio.paused) play();else audio.pause();}
function stepTrack(delta, autoplay=!audio.paused) {
  const tracks=mounted?.tracks||[];
  const next=tracks[tracks.findIndex(t=>t.id===activeTrack?.id)+delta];
  if(!next) return;
  setTrack(next);
  renderPlayer();
  if(autoplay) play();
}
async function changeTracks(tracks){
  if(!mounted||busy) return;
  const album={...mounted,tracks};
  busy=true;
  try{
    if(!(await persist(albums.map(a=>a.id===album.id?album:a)))) return;
    if(!tracks.some(t=>t.id===activeTrack?.id)) setTrack(tracks[0]||null);
    mounted=album;
    renderPlayer();
  } finally {busy=false;}
}
function reorderTrack(index,offset){
  const tracks=[...mounted.tracks];
  const next=index+offset;
  if(next<0||next>=tracks.length)return;
  [tracks[index],tracks[next]]=[tracks[next],tracks[index]];
  changeTracks(tracks);
}
function makeTrackButton(label,text,action,disabled=false) {
  const button=document.createElement('button');button.textContent=text;
  button.setAttribute('aria-label',label);button.disabled=disabled;button.onclick=action;
  return button;
}
function renderPlayer(){
  const tracks=mounted?.tracks||[];
  $('playing-title').textContent=mounted?.title||'唱片机';
  $('playing-artist').textContent=mounted?.artist||(mounted?'':'保存一张彩胶后，就能把它放到这里。');
  $('playing-cover').hidden=!mounted;
  if(mounted) $('playing-cover').src=mounted.cover;
  const disc=$('playing-disc');
  if(mounted&&!mounted.disc&&mounted.design){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=550;
    draw(canvas,mounted.design);
    mounted.disc=canvas.toDataURL('image/png');
  }
  disc.hidden=!mounted?.disc;
  if(mounted?.disc&&disc.getAttribute('src')!==mounted.disc) disc.src=mounted.disc;
  $('add-music').disabled=!mounted;
  $('track-count').textContent=tracks.length;
  $('track-title').textContent=activeTrack?.title||'还没有绑定音乐';
  const current=tracks.findIndex(t=>t.id===activeTrack?.id);
  $('previous-track').disabled=current<1;
  $('next-track').disabled=current<0||current>=tracks.length-1;
  $('track-list').replaceChildren(...tracks.map((track,i)=>{
    const row=document.createElement('li');
    row.className='track-row'+(track.id===activeTrack?.id?' active':'');
    const pick=makeTrackButton('播放 '+track.title,String(i+1).padStart(2,'0')+'  '+track.title,()=>{
      if(track.id!==activeTrack?.id)setTrack(track);
      renderPlayer();play();
    });
    pick.className='track-open';
    row.append(pick,makeTrackButton('上移 '+track.title,'↑',()=>reorderTrack(i,-1),i===0),
      makeTrackButton('下移 '+track.title,'↓',()=>reorderTrack(i,1),i===tracks.length-1),
      makeTrackButton('移除 '+track.title,'×',()=>changeTracks(tracks.filter(t=>t.id!==track.id))));
    return row;
  }));
  renderPlayback();
}
function renderPlayback(){
  $('turntable').classList.toggle('playing',playing);
  $('player-state').textContent=playing?'正在播放':mounted?(activeTrack?'已装入唱片':'等待添加音乐'):'等待放入唱片';
  for(const id of ['deck-play','play-toggle','mini-toggle']){
    $(id).textContent=playing?'暂停':'播放';
    $(id).setAttribute('aria-label',playing?'暂停音乐':'播放音乐');
    $(id).disabled=!activeTrack;
  }
  $('mini-player').hidden=scene==='player'||!mounted||!activeTrack;
  if(mounted) $('mini-cover').src=mounted.cover;
  $('mini-title').textContent=activeTrack?.title||'';
  updateTime();
}
const formatTime=s=>Number.isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
function updateTime(){
  $('elapsed').textContent=formatTime(audio.currentTime);
  $('duration').textContent=formatTime(audio.duration);
  $('seek').disabled=!Number.isFinite(audio.duration)||!audio.duration;
  $('seek').value=audio.duration>0?Math.round(audio.currentTime/audio.duration*1000):0;
}
for(const id of ['deck-play','play-toggle','mini-toggle']) on(id,togglePlay);
on('previous-track',()=>stepTrack(-1));
on('next-track',()=>stepTrack(1));
on('repeat',()=>{
  audio.loop=!audio.loop;
  $('repeat').textContent=audio.loop?'单曲循环':'顺序';
  $('repeat').setAttribute('aria-pressed',String(audio.loop));
});
on('mute',()=>{audio.muted=!audio.muted;$('mute').setAttribute('aria-pressed',String(audio.muted));$('mute').textContent=audio.muted?'已静音':'音量';});
$('volume').oninput=()=>audio.volume=Number($('volume').value);
$('seek').oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($('seek').value)*audio.duration/1000;};
audio.addEventListener('playing',()=>{playing=true;renderPlayback();});
for(const event of ['pause','waiting','emptied']) audio.addEventListener(event,()=>{playing=false;renderPlayback();});
audio.addEventListener('ended',()=>{playing=false;renderPlayback();stepTrack(1,true);});
audio.addEventListener('error',()=>{if(audio.src){playing=false;renderPlayback();toast('曲目无法读取，请移除后重新添加。');}});
for(const event of ['timeupdate','durationchange','loadedmetadata']) audio.addEventListener(event,updateTime);
function closeOpening(){
  shelf.classList.remove('intro-running');
  $('skip-opening').hidden=true;
  try{sessionStorage.setItem('chroma-intro','1');}catch{}
}
on('skip-opening',()=>{closeOpening();$('shelf').focus({preventScroll:true});});
let seen=false;
try{seen=sessionStorage.getItem('chroma-intro')==='1';}catch{}
if(seen||reduced.matches) closeOpening();
else {
  shelf.classList.add('intro-running');
  setTimeout(closeOpening,2700);
}
renderShelf();
renderPlayer();
try {
  const state=await store('readonly');
  if(state){albums=(state.albums||[]).map(replaceOldHelmetCover);hidden=state.hidden||[];undo=state.undo;if(undo?.album)undo.album=replaceOldHelmetCover(undo.album);$('undo-bar').hidden=!undo;}
  else {
    const legacy=JSON.parse(localStorage.getItem('chroma-collection-1')||'[]');
    if(legacy.length){
      const items=legacy.filter(item=>item.design?.colors).map(({id,design})=>({
        id,title:design.label||design.name||'无标题专辑',artist:'',cover:design.source||'inspiration.jpg',design,tracks:[]
      }));
      if(items.length) await persist(items);
    }
  }
  renderShelf();
} catch {toast('本地存储暂不可用，仍可以打开示例制作彩胶。');}
