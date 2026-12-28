import { test } from 'node:test';
import assert from 'node:assert/strict';
import f from '../fixtures/regression/siemens-dcect-p4.spans.json';
import edges from '../fixtures/regression/siemens-dcect-p4.edges.json';
import { borderGrids, type Segment } from '../../src/pdf/tableBorders.js';

// 4.9: a table drawn only with alternate-row shading has no outer frame. Its
// first (Tumor type) and last (Year) columns used to fall outside the grid and
// were merged vertically as body text, so translations lost their rows.
const grids = borderGrids(edges.segments as Segment[], { pageHeight: f.pageHeight });

test('alternate-row shaded table keeps its outer columns in the border grid', () => {
	assert.equal(grids.length, 1);
	assert.deepEqual(grids[0]!.columns.map(Math.round), [77, 176, 279, 382, 484, 519]);
	assert.equal(grids[0]!.rows.length, 13, 'header plus eleven body rows');
});
