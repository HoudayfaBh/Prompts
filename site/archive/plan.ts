// Which work hangs where. A bay (one facet of a wall) belongs to one work and its stills are stacked up it,
// the first at the foot. The last wall is tall enough for two works to a bay; the newest work has a bay to itself.
// No imports, so the picture packer in art/archive can run this file as it is.

export interface Hanging {
  /** for each cell: the work shown, and which of its stills */
  slot: { work: number; k: number }[];
  /** for each work: its cells, first still first */
  cells: number[][];
}

export function hang(shells: { year: number; first: number; cols: number; rows: number }[], works: { year: number }[]): Hanging {
  const slot: Hanging['slot'] = [], cells: number[][] = works.map(() => []);
  for (const sh of shells) {
    const mine = works.map((w, i) => ({ w, i })).filter((x) => x.w.year === sh.year).map((x) => x.i);
    const put = (work: number, col: number, row0: number, rows: number) => {
      for (let r = 0; r < rows; r++) { const id = sh.first + col * sh.rows + row0 + r; slot[id] = { work, k: r }; cells[work].push(id); }
    };
    if (mine.length === sh.cols) mine.forEach((work, col) => put(work, col, 0, sh.rows));
    else {
      const half = sh.rows >> 1;
      let col = 0;
      for (let j = 0; j < mine.length; j += 2) {
        if (j + 1 < mine.length) { put(mine[j], col, 0, half); put(mine[j + 1], col, half, sh.rows - half); } else put(mine[j], col, 0, sh.rows);
        col++;
      }
    }
  }
  return { slot, cells };
}
