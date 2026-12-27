import { describe, expect, it } from 'vitest';
import { SAMPLE_LAYOUTS, buildGrid } from '../../prisma/seat-layouts.js';

describe('sample seat layouts', () => {
  it.each(SAMPLE_LAYOUTS)('$key has one uniquely numbered seat per place', ({ plan, capacity }) => {
    const grid = buildGrid(plan);
    const seats = grid.cells.filter((cell) => cell.type === 'SEAT').map((cell) => cell.seatNo);
    expect(seats).toHaveLength(capacity);
    expect(new Set(seats).size).toBe(capacity);
    expect(grid.cells).toHaveLength(grid.rows * grid.cols);
  });
});
