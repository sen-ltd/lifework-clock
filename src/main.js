/**
 * main.js — DOM, SVG rendering, events
 */

import {
  CATEGORIES,
  CATEGORY_IDS,
  createBlock,
  blockDuration,
  validateSchedule,
  detectOverlaps,
  getUncovered,
  getTotalByCategory,
  hourToAngle,
  polarToCartesian,
  describeArc,
  loadPreset,
  resetIdCounter,
} from './clock.js';

import { t, getLocale, setLocale } from './i18n.js';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'lifework-clock-v1';

let state = {
  locale: getLocale(),
  theme: 'dark',
  mode: 'weekday',      // 'weekday' | 'weekend'
  weekday: [],
  weekend: [],
  editingId: null,      // block id currently in the form
};

function currentBlocks() {
  return state[state.mode];
}

function setCurrentBlocks(arr) {
  state[state.mode] = arr;
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      locale: state.locale,
      theme:  state.theme,
      mode:   state.mode,
      weekday: state.weekday,
      weekend: state.weekend,
    }));
  } catch (_) { /* quota */ }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    state.locale  = saved.locale  || state.locale;
    state.theme   = saved.theme   || state.theme;
    state.mode    = saved.mode    || state.mode;
    state.weekday = saved.weekday || state.weekday;
    state.weekend = saved.weekend || state.weekend;

    // Restore id counter so new blocks don't collide
    const allIds = [...state.weekday, ...state.weekend].map(b => b.id);
    if (allIds.length > 0) {
      resetIdCounter(Math.max(...allIds) + 1);
    }
  } catch (_) { /* corrupt */ }
}

// ---------------------------------------------------------------------------
// DOM references (populated after DOMContentLoaded)
// ---------------------------------------------------------------------------

let svgEl, blockListEl, statsEl, validationEl, formEl, modalEl;

// ---------------------------------------------------------------------------
// SVG rendering
// ---------------------------------------------------------------------------

const SVG_SIZE   = 420;
const CX         = SVG_SIZE / 2;
const CY         = SVG_SIZE / 2;
const R_OUTER    = 180;
const R_INNER    = 80;   // donut hole
const R_LABEL    = R_OUTER + 22;
const R_TICK_IN  = R_OUTER - 8;
const R_TICK_OUT = R_OUTER + 4;

function renderSVG() {
  if (!svgEl) return;
  const blocks = currentBlocks();

  const ns = 'http://www.w3.org/2000/svg';

  // Clear
  while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);

  // --- Background circle ---
  const bg = document.createElementNS(ns, 'circle');
  bg.setAttribute('cx', CX);
  bg.setAttribute('cy', CY);
  bg.setAttribute('r', R_OUTER);
  bg.setAttribute('class', 'svg-bg');
  svgEl.appendChild(bg);

  // --- Slices ---
  for (const block of blocks) {
    const startDeg = hourToAngle(block.start);
    const endHour  = block.end <= block.start ? block.end + 24 : block.end;
    const endDeg   = hourToAngle(endHour > 24 ? endHour - 24 : endHour);

    const cat = CATEGORIES.find(c => c.id === block.category);
    const color = cat ? cat.color : '#888';

    // For blocks crossing midnight we need two arcs
    const segments = block.end <= block.start
      ? [{ s: block.start, e: 24 }, { s: 0, e: block.end }]
      : [{ s: block.start, e: block.end }];

    for (const seg of segments) {
      if (seg.s === seg.e) continue;
      const sA = hourToAngle(seg.s);
      const eA = hourToAngle(seg.e);
      // Build donut slice: outer arc + inner arc
      const p = buildDonutSlice(CX, CY, R_INNER, R_OUTER, sA, eA);
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', p);
      path.setAttribute('fill', color);
      path.setAttribute('opacity', '0.9');
      path.setAttribute('class', 'slice');
      path.setAttribute('data-id', block.id);
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-label', `${block.label || block.category} ${seg.s}:00–${seg.e}:00`);

      path.addEventListener('click', () => openEditForm(block.id));
      path.addEventListener('keydown', e => { if (e.key === 'Enter') openEditForm(block.id); });

      // Tooltip
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${block.label || block.category}: ${seg.s}:00–${seg.e === 24 ? '0:00' : seg.e + ':00'}`;
      path.appendChild(title);

      svgEl.appendChild(path);
    }
  }

  // --- Hour ticks and labels ---
  for (let h = 0; h < 24; h++) {
    const angle = hourToAngle(h);
    const outer = polarToCartesian(CX, CY, R_TICK_OUT, angle);
    const inner = polarToCartesian(CX, CY, R_TICK_IN, angle);

    const tick = document.createElementNS(ns, 'line');
    tick.setAttribute('x1', inner.x);
    tick.setAttribute('y1', inner.y);
    tick.setAttribute('x2', outer.x);
    tick.setAttribute('y2', outer.y);
    tick.setAttribute('class', h % 6 === 0 ? 'tick-major' : 'tick-minor');
    svgEl.appendChild(tick);

    // Labels every 3 hours
    if (h % 3 === 0) {
      const lp = polarToCartesian(CX, CY, R_LABEL, angle);
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', lp.x);
      txt.setAttribute('y', lp.y);
      txt.setAttribute('class', 'hour-label');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('dominant-baseline', 'middle');
      txt.textContent = h === 0 ? '0' : String(h);
      svgEl.appendChild(txt);
    }
  }

  // --- Inner donut hole (white/dark) ---
  const hole = document.createElementNS(ns, 'circle');
  hole.setAttribute('cx', CX);
  hole.setAttribute('cy', CY);
  hole.setAttribute('r', R_INNER);
  hole.setAttribute('class', 'svg-hole');
  svgEl.appendChild(hole);

  // --- Center text: validation status ---
  const vr = validateSchedule(blocks);
  const centerText = document.createElementNS(ns, 'text');
  centerText.setAttribute('x', CX);
  centerText.setAttribute('y', CY - 8);
  centerText.setAttribute('class', 'center-total');
  centerText.setAttribute('text-anchor', 'middle');
  centerText.setAttribute('dominant-baseline', 'middle');
  centerText.textContent = `${vr.totalHours.toFixed(1)}h`;
  svgEl.appendChild(centerText);

  const centerSub = document.createElementNS(ns, 'text');
  centerSub.setAttribute('x', CX);
  centerSub.setAttribute('y', CY + 16);
  centerSub.setAttribute('class', vr.valid ? 'center-ok' : 'center-warn');
  centerSub.setAttribute('text-anchor', 'middle');
  centerSub.setAttribute('dominant-baseline', 'middle');
  centerSub.textContent = vr.valid ? '✓' : '!';
  svgEl.appendChild(centerSub);
}

/** Build a donut (annular) slice path between innerR and outerR */
function buildDonutSlice(cx, cy, innerR, outerR, startAngle, endAngle) {
  let sweep = endAngle - startAngle;
  if (sweep <= 0) sweep += 360;
  if (sweep >= 360) sweep = 359.9999;

  const outerStart = polarToCartesian(cx, cy, outerR, startAngle);
  const outerEnd   = polarToCartesian(cx, cy, outerR, startAngle + sweep);
  const innerStart = polarToCartesian(cx, cy, innerR, startAngle + sweep);
  const innerEnd   = polarToCartesian(cx, cy, innerR, startAngle);
  const large = sweep > 180 ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerStart.x} ${innerStart.y}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${innerEnd.x} ${innerEnd.y}`,
    'Z',
  ].join(' ');
}

// ---------------------------------------------------------------------------
// Block list
// ---------------------------------------------------------------------------

function renderBlockList() {
  if (!blockListEl) return;
  const blocks = currentBlocks();
  blockListEl.innerHTML = '';

  for (const block of [...blocks].sort((a, b) => {
    // Sort by start, midnight-crossing blocks at end
    const as = a.start, bs = b.start;
    return as - bs;
  })) {
    const cat = CATEGORIES.find(c => c.id === block.category);
    const dur = blockDuration(block).toFixed(1);

    const li = document.createElement('li');
    li.className = 'block-item';
    li.dataset.id = block.id;

    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = cat ? cat.color : '#888';

    const info = document.createElement('span');
    info.className = 'block-info';
    const endLabel = block.end === 0 ? '0:00' : `${block.end}:00`;
    const crossLabel = block.end <= block.start ? ` (${t('crossesMidnight')})` : '';
    info.innerHTML = `<strong>${block.label || (getLocale() === 'ja' ? cat?.labelJa : cat?.labelEn) || block.category}</strong>
      <span>${block.start}:00 – ${endLabel}${crossLabel} &nbsp; ${dur}h</span>`;

    const editBtn = document.createElement('button');
    editBtn.className = 'btn-icon';
    editBtn.textContent = '✎';
    editBtn.setAttribute('aria-label', t('editBlock'));
    editBtn.addEventListener('click', () => openEditForm(block.id));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-icon btn-danger';
    delBtn.textContent = '✕';
    delBtn.setAttribute('aria-label', t('deleteBlock'));
    delBtn.addEventListener('click', () => deleteBlock(block.id));

    li.appendChild(swatch);
    li.appendChild(info);
    li.appendChild(editBtn);
    li.appendChild(delBtn);
    blockListEl.appendChild(li);
  }
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function renderStats() {
  if (!statsEl) return;
  const totals = getTotalByCategory(currentBlocks());
  statsEl.innerHTML = '';

  const totalUsed = Object.values(totals).reduce((s, v) => s + v, 0);

  for (const cat of CATEGORIES) {
    const hrs = totals[cat.id] || 0;
    if (hrs === 0) continue;
    const pct = totalUsed > 0 ? ((hrs / 24) * 100).toFixed(0) : 0;

    const row = document.createElement('div');
    row.className = 'stat-row';

    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = cat.color;

    const name = document.createElement('span');
    name.className = 'stat-name';
    name.textContent = getLocale() === 'ja' ? cat.labelJa : cat.labelEn;

    const bar = document.createElement('div');
    bar.className = 'stat-bar-wrap';
    const fill = document.createElement('div');
    fill.className = 'stat-bar-fill';
    fill.style.width = `${pct}%`;
    fill.style.background = cat.color;
    bar.appendChild(fill);

    const val = document.createElement('span');
    val.className = 'stat-val';
    val.textContent = `${hrs.toFixed(1)}h (${pct}%)`;

    row.appendChild(sw);
    row.appendChild(name);
    row.appendChild(bar);
    row.appendChild(val);
    statsEl.appendChild(row);
  }
}

// ---------------------------------------------------------------------------
// Validation banner
// ---------------------------------------------------------------------------

function renderValidation() {
  if (!validationEl) return;
  const vr = validateSchedule(currentBlocks());
  validationEl.className = 'validation ' + (vr.valid ? 'valid' : 'invalid');
  if (vr.valid) {
    validationEl.textContent = t('validOk');
  } else {
    validationEl.textContent = vr.errors.join(' • ');
  }
}

// ---------------------------------------------------------------------------
// Full re-render
// ---------------------------------------------------------------------------

function render() {
  renderSVG();
  renderBlockList();
  renderStats();
  renderValidation();
  renderI18n();
}

// ---------------------------------------------------------------------------
// Edit form / modal
// ---------------------------------------------------------------------------

function openAddForm() {
  state.editingId = null;
  populateForm(null);
  showModal();
}

function openEditForm(id) {
  const block = currentBlocks().find(b => b.id === id);
  if (!block) return;
  state.editingId = id;
  populateForm(block);
  showModal();
}

function populateForm(block) {
  if (!formEl) return;
  const fStart    = formEl.querySelector('#f-start');
  const fEnd      = formEl.querySelector('#f-end');
  const fCategory = formEl.querySelector('#f-category');
  const fLabel    = formEl.querySelector('#f-label');
  const title     = modalEl.querySelector('.modal-title');

  title.textContent = block ? t('editBlock') : t('addBlock');

  fStart.value    = block ? block.start : 0;
  fEnd.value      = block ? block.end   : 1;
  fCategory.value = block ? block.category : 'other';
  fLabel.value    = block ? block.label    : '';
}

function showModal() {
  modalEl.removeAttribute('hidden');
  modalEl.querySelector('#f-start').focus();
}

function hideModal() {
  modalEl.setAttribute('hidden', '');
  state.editingId = null;
}

function submitForm() {
  const fStart    = formEl.querySelector('#f-start');
  const fEnd      = formEl.querySelector('#f-end');
  const fCategory = formEl.querySelector('#f-category');
  const fLabel    = formEl.querySelector('#f-label');

  const start    = parseFloat(fStart.value);
  const end      = parseFloat(fEnd.value);
  const category = fCategory.value;
  const label    = fLabel.value.trim();

  // Basic client-side validation
  if (isNaN(start) || isNaN(end)) { alert('Invalid hours'); return; }
  if (start < 0 || start >= 24)   { alert('Start must be 0–23'); return; }
  if (end < 0 || end > 24)        { alert('End must be 0–24'); return; }
  if (start === end)               { alert('Start and end must differ'); return; }

  let blocks = currentBlocks();

  if (state.editingId !== null) {
    blocks = blocks.filter(b => b.id !== state.editingId);
  }

  try {
    const newBlock = createBlock(start, end, category, label);
    blocks.push(newBlock);
    setCurrentBlocks(blocks);
    hideModal();
    saveState();
    render();
  } catch (err) {
    alert(err.message);
  }
}

function deleteBlock(id) {
  if (!confirm(t('confirmDelete'))) return;
  setCurrentBlocks(currentBlocks().filter(b => b.id !== id));
  saveState();
  render();
}

// ---------------------------------------------------------------------------
// Export / Import
// ---------------------------------------------------------------------------

function exportPng() {
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const img = new Image();
  const blob = new Blob([svgStr], { type: 'image/svg+xml' });
  const url  = URL.createObjectURL(blob);
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width  = SVG_SIZE * 2;
    canvas.height = SVG_SIZE * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = state.theme === 'dark' ? '#1a1a2e' : '#f8f9fa';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.download = `lifework-clock-${state.mode}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };
  img.src = url;
}

function exportJson() {
  const data = {
    weekday: state.weekday,
    weekend: state.weekend,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.download = 'lifework-clock.json';
  a.href = url;
  a.click();
  URL.revokeObjectURL(url);
}

function importJson() {
  const input = document.createElement('input');
  input.type   = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.weekday) state.weekday = data.weekday;
        if (data.weekend) state.weekend = data.weekend;
        saveState();
        render();
      } catch (e) {
        alert('Invalid JSON: ' + e.message);
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ---------------------------------------------------------------------------
// i18n rendering
// ---------------------------------------------------------------------------

function renderI18n() {
  const loc = getLocale();
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  // Category options
  const catSelect = formEl?.querySelector('#f-category');
  if (catSelect) {
    catSelect.innerHTML = '';
    for (const cat of CATEGORIES) {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = loc === 'ja' ? cat.labelJa : cat.labelEn;
      catSelect.appendChild(opt);
    }
  }
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  state.theme = theme;
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  // Resolve DOM refs
  svgEl         = document.getElementById('clock-svg');
  blockListEl   = document.getElementById('block-list');
  statsEl       = document.getElementById('stats-list');
  validationEl  = document.getElementById('validation');
  formEl        = document.getElementById('block-form');
  modalEl       = document.getElementById('modal');

  // Load persisted state
  loadState();
  setLocale(state.locale);
  applyTheme(state.theme);

  // If no blocks, load office preset
  if (state.weekday.length === 0) {
    state.weekday = loadPreset('office');
    // Also load student for weekend
    resetIdCounter(200);
    state.weekend = loadPreset('student').map(b => ({ ...b }));
    saveState();
  }

  // Wire controls

  // Language toggle
  document.getElementById('btn-lang-ja').addEventListener('click', () => {
    setLocale('ja'); state.locale = 'ja'; saveState(); render();
  });
  document.getElementById('btn-lang-en').addEventListener('click', () => {
    setLocale('en'); state.locale = 'en'; saveState(); render();
  });

  // Theme toggle
  document.getElementById('btn-theme').addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    saveState();
    render(); // re-render to update center bg color
  });

  // Mode tabs
  document.getElementById('btn-weekday').addEventListener('click', () => {
    state.mode = 'weekday'; saveState(); render();
    document.getElementById('btn-weekday').classList.add('active');
    document.getElementById('btn-weekend').classList.remove('active');
  });
  document.getElementById('btn-weekend').addEventListener('click', () => {
    state.mode = 'weekend'; saveState(); render();
    document.getElementById('btn-weekend').classList.add('active');
    document.getElementById('btn-weekday').classList.remove('active');
  });

  // Preset selector
  document.getElementById('preset-select').addEventListener('change', e => {
    const val = e.target.value;
    if (!val || val === 'custom') return;
    resetIdCounter(state.mode === 'weekday' ? 1 : 200);
    const blocks = loadPreset(val);
    setCurrentBlocks(blocks);
    saveState();
    render();
    e.target.value = 'custom'; // reset selector
  });

  // Add block
  document.getElementById('btn-add').addEventListener('click', openAddForm);

  // Form submit/cancel
  document.getElementById('btn-form-save').addEventListener('click', submitForm);
  document.getElementById('btn-form-cancel').addEventListener('click', hideModal);

  // Close modal on backdrop click
  modalEl.addEventListener('click', e => { if (e.target === modalEl) hideModal(); });

  // Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hideModal();
  });

  // Export / Import
  document.getElementById('btn-export-png').addEventListener('click', exportPng);
  document.getElementById('btn-export-json').addEventListener('click', exportJson);
  document.getElementById('btn-import-json').addEventListener('click', importJson);

  // Initial render
  render();

  // Set active tab
  document.getElementById(`btn-${state.mode}`).classList.add('active');
});
