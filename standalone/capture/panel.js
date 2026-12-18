import { project } from './project.js';

const record = document.querySelector('#record');
const save = document.querySelector('#save');
const clear = document.querySelector('#clear');
const count = document.querySelector('#count');
const table = document.querySelector('tbody');
const finished = chrome.devtools.network.onRequestFinished;
const entries = [];
let skipped = 0;
let timer;
let deadline;

function update() {
  record.textContent = timer ? 'Stop' : 'Start recording';
  record.disabled = entries.length >= 512;
  save.disabled = !entries.length;
  clear.disabled = Boolean(timer) || !(entries.length || skipped);
  count.textContent = `${timer ? 'Recording' : 'Stopped'} · Requests: ${entries.length} · Skipped: ${skipped}`;
}

function stop() {
  clearTimeout(timer);
  timer = undefined;
  finished.removeListener(observe);
  update();
}

function observe(event) {
  if (!timer || performance.now() >= deadline) return stop();
  const item = project(event);
  if (!item) {
    skipped++;
  } else {
    entries.push(item);
    const row = table.insertRow(0);
    for (const value of [item.origin, item.method, item.status || '—', item.sent, item.received, item.ms?.toFixed(1)]) {
      row.insertCell().textContent = value ?? '—';
    }
  }
  if (entries.length >= 512) stop();
  else update();
}

record.onclick = () => {
  if (timer) return stop();
  deadline = performance.now() + 120000;
  timer = setTimeout(stop, 120000);
  finished.addListener(observe);
  update();
};
clear.onclick = () => {
  entries.length = skipped = 0;
  table.replaceChildren();
  update();
};
save.onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify({entries, skipped})], {type:'application/json'}));
  link.download = 'protopeek-requests.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
