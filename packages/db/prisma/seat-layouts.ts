type CellType = 'SEAT' | 'AISLE' | 'DRIVER' | 'DOOR' | 'EMPTY';
// A type, not an interface, so it is assignable to Prisma's JSON input.
type SeatCell = {
  r: number;
  c: number;
  type: CellType;
  seatNo?: string;
};

const CELL_TYPES: Record<string, CellType> = {
  S: 'SEAT',
  _: 'AISLE',
  D: 'DRIVER',
  O: 'DOOR',
  '.': 'EMPTY',
};

/** Sample layouts only: replace with the client's real seat plans. One string per row. */
export const SAMPLE_LAYOUTS = [
  {
    key: 'MINIBUS_14',
    name: '14-Seat Minibus',
    capacity: 14,
    plan: ['D_SS', 'SSSO', 'SS_S', 'SS_S', 'SS_S'],
  },
  {
    key: 'EXEC_SHUTTLE',
    name: '18-Seat Executive Shuttle',
    capacity: 18,
    plan: ['D_SS', 'SSSO', 'SS_S', 'SS_S', 'SS_S', 'SSSS'],
  },
  {
    key: 'LUXURY_COACH',
    name: '49-Seat Luxury Coach',
    capacity: 49,
    plan: ['D___O', ...Array.from({ length: 11 }, () => 'SS_SS'), 'SSSSS'],
  },
];

/** Seats are numbered by row, then left to right: 1A, 1B, 2A... Rows without seats are not counted. */
export function buildGrid(plan: string[]): { rows: number; cols: number; cells: SeatCell[] } {
  let seatRow = 0;
  const cells = plan.flatMap((row, r) => {
    if (row.includes('S')) seatRow += 1;
    let seat = 0;
    return Array.from(row, (symbol, c): SeatCell => {
      const type = CELL_TYPES[symbol];
      if (!type) throw new Error(`Unknown seat plan symbol "${symbol}"`);
      if (type !== 'SEAT') return { r, c, type };
      return { r, c, type, seatNo: `${seatRow}${String.fromCharCode(65 + seat++)}` };
    });
  });
  return { rows: plan.length, cols: Math.max(...plan.map((row) => row.length)), cells };
}
