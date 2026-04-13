/**
 * clock.test.js — Unit tests for clock.js pure logic
 * Run: node --test tests/clock.test.js
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  CATEGORIES,
  CATEGORY_IDS,
  getCategory,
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
} from '../src/clock.js';

// Reset counter before each test to get deterministic ids
function freshBlock(...args) {
  resetIdCounter(1);
  return createBlock(...args);
}

// ============================================================
// CATEGORIES
// ============================================================
describe('CATEGORIES', () => {
  it('has 9 categories', () => {
    assert.equal(CATEGORIES.length, 9);
  });
  it('every category has id, color, labelJa, labelEn', () => {
    for (const cat of CATEGORIES) {
      assert.ok(cat.id, `missing id`);
      assert.match(cat.color, /^#[0-9a-fA-F]{6}$/, `bad color in ${cat.id}`);
      assert.ok(cat.labelJa, `missing labelJa in ${cat.id}`);
      assert.ok(cat.labelEn, `missing labelEn in ${cat.id}`);
    }
  });
  it('getCategory returns correct category', () => {
    const c = getCategory('sleep');
    assert.equal(c.id, 'sleep');
    assert.equal(c.labelEn, 'Sleep');
  });
  it('getCategory returns undefined for unknown id', () => {
    assert.equal(getCategory('unicorn'), undefined);
  });
});

// ============================================================
// createBlock
// ============================================================
describe('createBlock', () => {
  it('creates a block with correct properties', () => {
    resetIdCounter(1);
    const b = createBlock(9, 17, 'work', 'Office');
    assert.equal(b.start, 9);
    assert.equal(b.end, 17);
    assert.equal(b.category, 'work');
    assert.equal(b.label, 'Office');
    assert.equal(typeof b.id, 'number');
  });

  it('assigns incrementing ids', () => {
    resetIdCounter(10);
    const a = createBlock(0, 1, 'other');
    const b2 = createBlock(1, 2, 'other');
    assert.equal(b2.id, a.id + 1);
  });

  it('throws for start out of range', () => {
    assert.throws(() => createBlock(-1, 5, 'sleep'), /RangeError/);
    assert.throws(() => createBlock(24, 1, 'sleep'),  /RangeError/);
  });

  it('throws for end out of range', () => {
    assert.throws(() => createBlock(0, 25, 'sleep'), /RangeError/);
    assert.throws(() => createBlock(0, -1, 'sleep'), /RangeError/);
  });

  it('throws for unknown category', () => {
    assert.throws(() => createBlock(0, 1, 'unicorn'), /Unknown category/);
  });

  it('allows midnight-crossing block (start > end)', () => {
    const b = createBlock(23, 7, 'sleep', 'Sleep across midnight');
    assert.equal(b.start, 23);
    assert.equal(b.end, 7);
  });

  it('throws when start equals end (zero duration)', () => {
    assert.throws(() => createBlock(5, 5, 'work'), /duration/);
  });

  it('default label is empty string', () => {
    const b = freshBlock(0, 1, 'other');
    assert.equal(b.label, '');
  });
});

// ============================================================
// blockDuration
// ============================================================
describe('blockDuration', () => {
  it('normal block: 9→17 = 8h', () => {
    const b = freshBlock(9, 17, 'work');
    assert.equal(blockDuration(b), 8);
  });

  it('midnight-crossing: 23→7 = 8h', () => {
    const b = freshBlock(23, 7, 'sleep');
    assert.equal(blockDuration(b), 8);
  });

  it('midnight-crossing: 22→2 = 4h', () => {
    const b = freshBlock(22, 2, 'hobby');
    assert.equal(blockDuration(b), 4);
  });

  it('single hour block: 0→1 = 1h', () => {
    const b = freshBlock(0, 1, 'other');
    assert.equal(blockDuration(b), 1);
  });
});

// ============================================================
// validateSchedule
// ============================================================
describe('validateSchedule', () => {
  it('valid: returns valid=true when total is exactly 24h and no overlaps', () => {
    resetIdCounter(1);
    const blocks = [
      createBlock(0,  8,  'sleep'),
      createBlock(8,  12, 'work'),
      createBlock(12, 13, 'meals'),
      createBlock(13, 17, 'work'),
      createBlock(17, 19, 'family'),
      createBlock(19, 20, 'meals'),
      createBlock(20, 22, 'hobby'),
      createBlock(22, 24, 'selfcare'),
    ];
    const r = validateSchedule(blocks);
    assert.equal(r.valid, true);
    assert.equal(r.errors.length, 0);
    assert.equal(r.totalHours, 24);
  });

  it('total < 24: valid=false, reports uncovered hours', () => {
    resetIdCounter(1);
    const blocks = [createBlock(0, 8, 'sleep')];
    const r = validateSchedule(blocks);
    assert.equal(r.valid, false);
    assert.ok(r.errors.some(e => e.includes('uncovered')));
    assert.equal(r.totalHours, 8);
  });

  it('total > 24 via overlap: valid=false, reports overlap', () => {
    resetIdCounter(1);
    const blocks = [
      createBlock(0, 12, 'sleep'),
      createBlock(8, 20, 'work'),  // overlaps sleep
    ];
    const r = validateSchedule(blocks);
    assert.equal(r.valid, false);
    assert.ok(r.errors.some(e => e.toLowerCase().includes('overlap')));
  });

  it('empty schedule: valid=false', () => {
    const r = validateSchedule([]);
    assert.equal(r.valid, false);
    assert.equal(r.totalHours, 0);
  });
});

// ============================================================
// detectOverlaps
// ============================================================
describe('detectOverlaps', () => {
  it('no overlaps → empty array', () => {
    resetIdCounter(1);
    const blocks = [createBlock(0, 8, 'sleep'), createBlock(8, 16, 'work'), createBlock(16, 24, 'hobby')];
    assert.deepEqual(detectOverlaps(blocks), []);
  });

  it('two blocks overlap → one pair', () => {
    resetIdCounter(1);
    const blocks = [createBlock(0, 10, 'sleep'), createBlock(8, 16, 'work')];
    const pairs = detectOverlaps(blocks);
    assert.equal(pairs.length, 1);
  });

  it('midnight-crossing block overlaps with morning block', () => {
    resetIdCounter(1);
    const blocks = [
      createBlock(23, 7, 'sleep'),  // spans midnight
      createBlock(5, 9, 'work'),    // overlaps with [0,7)
    ];
    const pairs = detectOverlaps(blocks);
    assert.equal(pairs.length, 1);
  });

  it('adjacent blocks do not overlap', () => {
    resetIdCounter(1);
    const blocks = [createBlock(0, 8, 'sleep'), createBlock(8, 16, 'work')];
    assert.deepEqual(detectOverlaps(blocks), []);
  });
});

// ============================================================
// getUncovered
// ============================================================
describe('getUncovered', () => {
  it('full coverage → no gaps', () => {
    resetIdCounter(1);
    const blocks = [createBlock(0, 12, 'sleep'), createBlock(12, 24, 'work')];
    assert.deepEqual(getUncovered(blocks), []);
  });

  it('empty → whole day is gap', () => {
    assert.deepEqual(getUncovered([]), [[0, 24]]);
  });

  it('single block 0→8 leaves gap 8→24', () => {
    resetIdCounter(1);
    const gaps = getUncovered([createBlock(0, 8, 'sleep')]);
    assert.equal(gaps.length, 1);
    assert.deepEqual(gaps[0], [8, 24]);
  });

  it('block in middle leaves two gaps', () => {
    resetIdCounter(1);
    const gaps = getUncovered([createBlock(8, 17, 'work')]);
    assert.equal(gaps.length, 2);
    assert.deepEqual(gaps[0], [0, 8]);
    assert.deepEqual(gaps[1], [17, 24]);
  });
});

// ============================================================
// getTotalByCategory
// ============================================================
describe('getTotalByCategory', () => {
  it('sums hours correctly per category', () => {
    resetIdCounter(1);
    const blocks = [
      createBlock(0, 8, 'sleep'),
      createBlock(8, 12, 'work'),
      createBlock(12, 13, 'meals'),
      createBlock(13, 17, 'work'),
    ];
    const totals = getTotalByCategory(blocks);
    assert.equal(totals['sleep'], 8);
    assert.equal(totals['work'],  8);
    assert.equal(totals['meals'], 1);
    assert.equal(totals['hobby'], 0);
  });

  it('returns zero for categories with no blocks', () => {
    const totals = getTotalByCategory([]);
    for (const id of CATEGORY_IDS) {
      assert.equal(totals[id], 0, `expected 0 for ${id}`);
    }
  });

  it('midnight-crossing block counted in correct category', () => {
    resetIdCounter(1);
    const blocks = [createBlock(22, 6, 'sleep')]; // 8h sleep
    const totals = getTotalByCategory(blocks);
    assert.equal(totals['sleep'], 8);
  });
});

// ============================================================
// hourToAngle
// ============================================================
describe('hourToAngle', () => {
  it('0h = 0 degrees', () => {
    assert.equal(hourToAngle(0), 0);
  });
  it('6h = 90 degrees', () => {
    assert.equal(hourToAngle(6), 90);
  });
  it('12h = 180 degrees', () => {
    assert.equal(hourToAngle(12), 180);
  });
  it('18h = 270 degrees', () => {
    assert.equal(hourToAngle(18), 270);
  });
  it('24h = 360 degrees', () => {
    assert.equal(hourToAngle(24), 360);
  });
  it('3h = 45 degrees', () => {
    assert.equal(hourToAngle(3), 45);
  });
});

// ============================================================
// polarToCartesian
// ============================================================
describe('polarToCartesian', () => {
  const EPS = 0.001;

  it('angle 0 (top) → (cx, cy-r)', () => {
    const p = polarToCartesian(200, 200, 100, 0);
    assert.ok(Math.abs(p.x - 200) < EPS, `x should be 200, got ${p.x}`);
    assert.ok(Math.abs(p.y - 100) < EPS, `y should be 100, got ${p.y}`);
  });

  it('angle 90 (right) → (cx+r, cy)', () => {
    const p = polarToCartesian(200, 200, 100, 90);
    assert.ok(Math.abs(p.x - 300) < EPS, `x should be 300, got ${p.x}`);
    assert.ok(Math.abs(p.y - 200) < EPS, `y should be 200, got ${p.y}`);
  });

  it('angle 180 (bottom) → (cx, cy+r)', () => {
    const p = polarToCartesian(200, 200, 100, 180);
    assert.ok(Math.abs(p.x - 200) < EPS, `x should be 200, got ${p.x}`);
    assert.ok(Math.abs(p.y - 300) < EPS, `y should be 300, got ${p.y}`);
  });

  it('angle 270 (left) → (cx-r, cy)', () => {
    const p = polarToCartesian(200, 200, 100, 270);
    assert.ok(Math.abs(p.x - 100) < EPS, `x should be 100, got ${p.x}`);
    assert.ok(Math.abs(p.y - 200) < EPS, `y should be 200, got ${p.y}`);
  });
});

// ============================================================
// describeArc
// ============================================================
describe('describeArc', () => {
  it('returns a non-empty string', () => {
    const d = describeArc(200, 200, 100, 0, 90);
    assert.ok(typeof d === 'string' && d.length > 0);
  });

  it('contains M, L, A, Z commands', () => {
    const d = describeArc(200, 200, 100, 0, 180);
    assert.ok(d.includes('M'));
    assert.ok(d.includes('L'));
    assert.ok(d.includes('A'));
    assert.ok(d.includes('Z'));
  });

  it('small arc uses largeArcFlag=0', () => {
    const d = describeArc(200, 200, 100, 0, 90); // 90° < 180°
    // The A command format: A rx,ry 0 largeArcFlag,sweepFlag x,y
    // e.g. "A 100,100 0 0,1 300,200"
    const arcParts = d.match(/A\s+[\d.]+,[\d.]+\s+0\s+(\d),1/);
    assert.ok(arcParts, 'Could not find arc command in: ' + d);
    assert.equal(arcParts[1], '0', 'largeArcFlag should be 0 for 90°');
  });

  it('large arc (>180°) uses largeArcFlag=1', () => {
    const d = describeArc(200, 200, 100, 0, 270); // 270° > 180°
    const arcParts = d.match(/A\s+[\d.]+,[\d.]+\s+0\s+(\d),1/);
    assert.ok(arcParts, 'Could not find arc command in: ' + d);
    assert.equal(arcParts[1], '1', 'largeArcFlag should be 1 for 270°');
  });

  it('handles wrap-around (endAngle < startAngle) by treating as full sweep', () => {
    // If we pass startAngle=270, endAngle=90 → interpreted as 360-270+90=180 sweep (cross midnight style)
    const d = describeArc(200, 200, 100, 270, 90);
    assert.ok(d.length > 0);
  });
});

// ============================================================
// Presets
// ============================================================
describe('loadPreset', () => {
  it('office preset produces valid 24h schedule', () => {
    const blocks = loadPreset('office');
    const r = validateSchedule(blocks);
    assert.equal(r.valid, true, `office preset invalid: ${r.errors.join(', ')}`);
  });

  it('remote preset produces valid 24h schedule', () => {
    const blocks = loadPreset('remote');
    const r = validateSchedule(blocks);
    assert.equal(r.valid, true, `remote preset invalid: ${r.errors.join(', ')}`);
  });

  it('student preset produces valid 24h schedule', () => {
    const blocks = loadPreset('student');
    const r = validateSchedule(blocks);
    assert.equal(r.valid, true, `student preset invalid: ${r.errors.join(', ')}`);
  });

  it('throws for unknown preset key', () => {
    assert.throws(() => loadPreset('unicorn'), /Unknown preset/);
  });
});
