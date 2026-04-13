/**
 * clock.js — Pure logic for lifework-clock
 * No DOM dependencies, fully testable.
 */

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const CATEGORIES = [
  { id: 'sleep',    color: '#5b7fa6', labelJa: '睡眠',    labelEn: 'Sleep'     },
  { id: 'work',     color: '#e07b54', labelJa: '仕事',    labelEn: 'Work'      },
  { id: 'commute',  color: '#c4a35a', labelJa: '通勤',    labelEn: 'Commute'   },
  { id: 'exercise', color: '#6baa75', labelJa: '運動',    labelEn: 'Exercise'  },
  { id: 'meals',    color: '#e8c94f', labelJa: '食事',    labelEn: 'Meals'     },
  { id: 'hobby',    color: '#9b72cf', labelJa: '趣味',    labelEn: 'Hobby'     },
  { id: 'family',   color: '#e87e9a', labelJa: '家族',    labelEn: 'Family'    },
  { id: 'selfcare', color: '#5bc4c4', labelJa: 'セルフケア', labelEn: 'Self-care' },
  { id: 'other',    color: '#a0a0a0', labelJa: 'その他',  labelEn: 'Other'     },
];

export const CATEGORY_IDS = CATEGORIES.map(c => c.id);

/** Return category object by id, or undefined */
export function getCategory(id) {
  return CATEGORIES.find(c => c.id === id);
}

// ---------------------------------------------------------------------------
// Block creation
// ---------------------------------------------------------------------------

let _nextId = 1;

/** Reset id counter (useful in tests) */
export function resetIdCounter(n = 1) {
  _nextId = n;
}

/**
 * Create a time block.
 * start / end are decimal hours in [0, 24).
 * If end <= start the block is treated as crossing midnight
 * (e.g. start=23, end=7 → 8 hours spanning midnight).
 */
export function createBlock(start, end, category = 'other', label = '') {
  if (typeof start !== 'number' || typeof end !== 'number') {
    throw new TypeError('start and end must be numbers');
  }
  if (start < 0 || start >= 24) throw new RangeError(`start must be in [0,24), got ${start}`);
  if (end < 0 || end > 24)   throw new RangeError(`end must be in [0,24], got ${end}`);
  if (!CATEGORY_IDS.includes(category)) throw new Error(`Unknown category: ${category}`);
  // When end === start, duration would be 24 (full day), which is nonsensical for a single block.
  // Treat it as zero duration and reject.
  if (start === end) throw new RangeError('Block duration must be > 0 (start equals end)');
  const duration = end < start ? (24 - start) + end : end - start;
  if (duration <= 0) throw new RangeError('Block duration must be > 0');
  return { id: _nextId++, start, end, category, label: String(label) };
}

// ---------------------------------------------------------------------------
// Duration helpers
// ---------------------------------------------------------------------------

/** Duration of a block in hours (handles crossing midnight) */
export function blockDuration(block) {
  return block.end <= block.start
    ? (24 - block.start) + block.end
    : block.end - block.start;
}

// ---------------------------------------------------------------------------
// Overlap detection
// ---------------------------------------------------------------------------

/**
 * Returns an array of [blockA, blockB] pairs that overlap.
 * Normalises each block to one or two [start, end) segments on [0, 24).
 */
function toSegments(block) {
  if (block.end > block.start) {
    return [[block.start, block.end]];
  }
  // crosses midnight
  return [[block.start, 24], [0, block.end]];
}

function segmentsOverlap([a0, a1], [b0, b1]) {
  return a0 < b1 && b0 < a1;
}

export function detectOverlaps(blocks) {
  const pairs = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const segsA = toSegments(blocks[i]);
      const segsB = toSegments(blocks[j]);
      const overlaps = segsA.some(sa => segsB.some(sb => segmentsOverlap(sa, sb)));
      if (overlaps) pairs.push([blocks[i], blocks[j]]);
    }
  }
  return pairs;
}

// ---------------------------------------------------------------------------
// Gap detection
// ---------------------------------------------------------------------------

/**
 * Returns array of [start, end] pairs representing uncovered time intervals.
 * Works on [0, 24) timeline.
 */
export function getUncovered(blocks) {
  // Flatten all blocks to segments sorted by start
  const segs = blocks.flatMap(toSegments).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let cursor = 0;
  for (const [s, e] of segs) {
    if (s > cursor) gaps.push([cursor, s]);
    if (e > cursor) cursor = e;
  }
  if (cursor < 24) gaps.push([cursor, 24]);
  return gaps;
}

// ---------------------------------------------------------------------------
// Schedule validation
// ---------------------------------------------------------------------------

/**
 * Returns { valid: boolean, errors: string[], totalHours: number }
 */
export function validateSchedule(blocks) {
  const errors = [];

  // Total hours
  const totalHours = blocks.reduce((sum, b) => sum + blockDuration(b), 0);

  // Overlaps
  const overlaps = detectOverlaps(blocks);
  for (const [a, b] of overlaps) {
    errors.push(`Overlap: "${a.label || a.category}" and "${b.label || b.category}"`);
  }

  // Gaps — only flag as error if there are no overlaps (otherwise redundant)
  if (overlaps.length === 0) {
    const uncovered = getUncovered(blocks);
    if (uncovered.length > 0) {
      const h = uncovered.reduce((s, [a, b]) => s + (b - a), 0);
      errors.push(`${h.toFixed(2)} hours uncovered`);
    }
  }

  // Exact 24-hour check
  const rounded = Math.round(totalHours * 1000) / 1000;
  const valid = errors.length === 0 && Math.abs(rounded - 24) < 0.001;

  return { valid, errors, totalHours: rounded };
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** Returns { categoryId: totalHours } */
export function getTotalByCategory(blocks) {
  const totals = {};
  for (const id of CATEGORY_IDS) totals[id] = 0;
  for (const block of blocks) {
    totals[block.category] = (totals[block.category] || 0) + blockDuration(block);
  }
  return totals;
}

// ---------------------------------------------------------------------------
// SVG geometry
// ---------------------------------------------------------------------------

/**
 * hourToAngle: maps hours [0,24) to degrees [0,360).
 * Midnight (0) = 0°  (top, 12 o'clock position).
 * 6h = 90°, 12h = 180°, 18h = 270°.
 */
export function hourToAngle(hour) {
  return (hour / 24) * 360;
}

/**
 * polarToCartesian: returns {x, y} on a circle given centre (cx,cy),
 * radius r, and angle in degrees measured clockwise from top (SVG coords).
 */
export function polarToCartesian(cx, cy, r, angleDegrees) {
  const angleRad = ((angleDegrees - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

/**
 * describeArc: returns SVG path `d` attribute for a filled pie slice.
 * Angles are in degrees (clockwise from top).
 */
export function describeArc(cx, cy, r, startAngle, endAngle) {
  // Clamp sweep to just under 360 to avoid degenerate arcs
  let sweep = endAngle - startAngle;
  if (sweep <= 0) sweep += 360;
  if (sweep >= 360) sweep = 359.9999;

  const start = polarToCartesian(cx, cy, r, startAngle);
  const end   = polarToCartesian(cx, cy, r, startAngle + sweep);
  const largeArcFlag = sweep > 180 ? 1 : 0;

  return [
    `M ${cx},${cy}`,
    `L ${start.x},${start.y}`,
    `A ${r},${r} 0 ${largeArcFlag},1 ${end.x},${end.y}`,
    'Z',
  ].join(' ');
}

// ---------------------------------------------------------------------------
// Preset schedules
// ---------------------------------------------------------------------------

export const PRESETS = {
  office: {
    nameJa: '会社員（通勤）',
    nameEn: '9-to-5 Office Worker',
    blocks: [
      { start: 0,  end: 7,  category: 'sleep',    label: 'Sleep' },
      { start: 7,  end: 8,  category: 'meals',    label: 'Breakfast' },
      { start: 8,  end: 9,  category: 'commute',  label: 'Commute' },
      { start: 9,  end: 12, category: 'work',     label: 'Morning Work' },
      { start: 12, end: 13, category: 'meals',    label: 'Lunch' },
      { start: 13, end: 18, category: 'work',     label: 'Afternoon Work' },
      { start: 18, end: 19, category: 'commute',  label: 'Commute Home' },
      { start: 19, end: 20, category: 'meals',    label: 'Dinner' },
      { start: 20, end: 22, category: 'family',   label: 'Family Time' },
      { start: 22, end: 23, category: 'hobby',    label: 'Hobby' },
      { start: 23, end: 24, category: 'selfcare', label: 'Wind Down' },
    ],
  },
  remote: {
    nameJa: 'リモートワーカー',
    nameEn: 'Remote Dev',
    blocks: [
      { start: 0,  end: 7,  category: 'sleep',    label: 'Sleep' },
      { start: 7,  end: 8,  category: 'exercise', label: 'Morning Run' },
      { start: 8,  end: 9,  category: 'meals',    label: 'Breakfast' },
      { start: 9,  end: 12, category: 'work',     label: 'Deep Work' },
      { start: 12, end: 13, category: 'meals',    label: 'Lunch' },
      { start: 13, end: 17, category: 'work',     label: 'Work' },
      { start: 17, end: 18, category: 'hobby',    label: 'Side Project' },
      { start: 18, end: 19, category: 'meals',    label: 'Dinner' },
      { start: 19, end: 21, category: 'family',   label: 'Family' },
      { start: 21, end: 22, category: 'selfcare', label: 'Self-care' },
      { start: 22, end: 24, category: 'hobby',    label: 'Reading' },
    ],
  },
  student: {
    nameJa: '学生',
    nameEn: 'Student',
    blocks: [
      { start: 0,  end: 7,  category: 'sleep',    label: 'Sleep' },
      { start: 7,  end: 8,  category: 'meals',    label: 'Breakfast' },
      { start: 8,  end: 9,  category: 'commute',  label: 'Commute' },
      { start: 9,  end: 13, category: 'work',     label: 'Classes' },
      { start: 13, end: 14, category: 'meals',    label: 'Lunch' },
      { start: 14, end: 17, category: 'work',     label: 'Study' },
      { start: 17, end: 18, category: 'exercise', label: 'Club / Gym' },
      { start: 18, end: 19, category: 'commute',  label: 'Commute Home' },
      { start: 19, end: 20, category: 'meals',    label: 'Dinner' },
      { start: 20, end: 23, category: 'hobby',    label: 'Hobbies / Games' },
      { start: 23, end: 24, category: 'selfcare', label: 'Night Routine' },
    ],
  },
};

/** Build a fresh array of Block objects from a preset key */
export function loadPreset(presetKey) {
  const preset = PRESETS[presetKey];
  if (!preset) throw new Error(`Unknown preset: ${presetKey}`);
  resetIdCounter(1);
  return preset.blocks.map(b => createBlock(b.start, b.end, b.category, b.label));
}
