// Executed only after the user opens the popup. No cookies, page scripts,
// background listeners, requests, persistent storage or access to other tabs.
function collect() {
  const links = new Map();
  function add(raw, fallback) {
    if (!raw || raw.length > 8192 || links.size >= 100) return;
    let url;
    try {
      url = new URL(raw, document.baseURI);
    } catch {
      return;
    }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
    url.hash = '';
    if (links.has(url.href) || url.href.length > 8192) return;
    const path = url.pathname;
    let kind = fallback;
    if (/\.(m3u8|mpd)$/i.test(path)) kind = 'Stream';
    else if (/\.(mp4|mov|webm|mkv|avi|m4v|mpe?g|wmv|ogv|3gp|flv)$/i.test(path)) kind = 'Video';
    else if (/\.(mp3|aac|m4a|wav|flac|opus|wma|aiff|ogg|oga)$/i.test(path)) kind = 'Audio';
    else if (/\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic|heif|jxl|apng|ico)$/i.test(path)) kind = 'Image';
    else if (/\.(pdf|epub|zip|tar|gz|xz|7z|rar|docx?|pptx?|xlsx?|csv|srt|vtt)$/i.test(path)) kind = 'File';
    if (kind) links.set(url.href, kind);
  }
  // Prioritize playable sources and manifests ahead of large image grids.
  for (const node of document.querySelectorAll('video,audio,video source,audio source')) {
    const kind = node.closest('video') ? 'Video' : 'Audio';
    add(node.currentSrc, kind);
    add(node.src, kind);
    add(node.poster, 'Image');
    if (links.size >= 100) break;
  }
  for (const resource of performance.getEntriesByType('resource').slice(-500)) {
    if (/\.(m3u8|mpd)(?:[?#]|$)/i.test(resource.name)) add(resource.name);
  }
  for (const image of document.images) {
    add(image.currentSrc || image.src, 'Image');
    add(image.dataset.src || image.dataset.original || image.dataset.lazySrc, 'Image');
    if (links.size >= 100) break;
  }
  for (const track of document.querySelectorAll('track[src]')) {
    add(track.src, 'File');
    if (links.size >= 100) break;
  }
  for (const a of document.links) {
    add(a.href, a.hasAttribute('download') ? 'File' : '');
    if (links.size >= 100) break;
  }
  return [...links];
}

const selected = new Map();
const filter = document.querySelector('select');
const list = document.querySelector('main');
const statusLine = document.querySelector('p');
const copy = document.querySelector('#copy');
const page = document.querySelector('#page');

async function write(urls) {
  try {
    await navigator.clipboard.writeText(urls.join('\n'));
    statusLine.textContent = 'Copied. Paste in ProtoPeek → Downloads.';
  } catch {
    statusLine.textContent = 'Clipboard unavailable. Copy a link on the page instead.';
  }
}

function update() {
  const stream = [...selected.values()].includes('Stream');
  for (const row of list.children) {
    row.hidden = !!filter.value && filter.value !== row.dataset.kind;
    const box = row.firstChild;
    box.disabled = !box.checked && (selected.size >= 32 || stream || (selected.size > 0 && row.dataset.kind === 'Stream'));
  }
  copy.disabled = selected.size === 0;
  copy.textContent = selected.size ? `Copy ${selected.size} selected` : 'Copy selected';
}

async function show() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const source = new URL(tab.url);
  if (!/^https?:$/.test(source.protocol) || source.username || source.password) throw new Error();
  page.disabled = false;
  page.onclick = () => write([source.href]);
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collect });
  for (const kind of new Set(result.map(([, kind]) => kind))) filter.add(new Option(kind, kind));
  for (const [raw, kind] of result) {
    const url = new URL(raw);
    const row = document.createElement('label');
    row.dataset.kind = kind;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.onchange = () => {
      if (box.checked) selected.set(raw, kind);
      else selected.delete(raw);
      update();
    };
    const text = document.createElement('span');
    const name = document.createElement('bdi');
    name.textContent = url.pathname.split('/').pop() || url.hostname;
    const hint = document.createElement('small');
    hint.textContent = `${kind} · ${url.host}`;
    text.append(name, hint);
    row.append(box, text);
    list.append(row);
  }
  statusLine.textContent = result.length
    ? `${result.length === 100 ? 'First ' : ''}${result.length} found · Pick up to 32 files or one stream.`
    : 'No direct links. Try the page link in Downloads.';
  filter.onchange = update;
  copy.onclick = () => write([...selected.keys()]);
}

show().catch(() => {
  statusLine.textContent = 'Open a regular website and try again.';
});
