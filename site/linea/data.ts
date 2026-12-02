// The train, its seats and the journey. Everything here is plain data; the scene is built from it.

export type Cls = 'first' | 'atelier' | 'bistro' | 'standard';
export type Side = 'lake' | 'mountain';

export interface Car {
  n: number;            // car number, 1 at the front
  cls: Cls;
  name: string;
  note: string;
  nose: 'front' | 'rear' | null;
  price: number;        // CHF per seat
  seats: Seat[];
}

export interface Seat {
  id: string;           // "14D"
  car: number;
  row: number;
  letter: 'A' | 'B' | 'C' | 'D';
  x: number;            // car-local centre of the cushion, metres along the car (+x = direction of travel)
  z: number;            // across the car (+z = right of travel = lake side)
  facing: 1 | -1;       // 1 = faces the direction of travel
  width: number;
  window: boolean;
  table: boolean;
  solo: boolean;
  side: Side;
  cabin: number;        // 0 when not in a cabin
  taken: boolean;
  index: number;        // into the instanced meshes
}

export const CAR_LENGTH = 24;
export const CAR_HALF = 12;
export const WALL = 1.37;           // inner face of the side walls
export const SEAT_Y = 0.46;         // cushion height

export const journey = {
  from: 'Zürich HB', to: 'Milano Centrale',
  dep: '08:32', arr: '11:49', date: 'Thu 17 Dec', duration: '3 h 17',
  stops: [
    { name: 'Zürich HB', t: '08:32', at: 0 },
    { name: 'Zug', t: '08:56', at: 0.17 },
    { name: 'Arth-Goldau', t: '09:13', at: 0.3 },
    { name: 'Bellinzona', t: '10:05', at: 0.58 },
    { name: 'Lugano', t: '10:22', at: 0.7 },
    { name: 'Chiasso', t: '10:47', at: 0.82 },
    { name: 'Milano Centrale', t: '11:49', at: 1 },
  ],
  // What the window shows along the way. `p` is the start of each stretch.
  stretches: [
    { p: 0, name: 'Lake Zürich' },
    { p: 0.14, name: 'Lake Zug' },
    { p: 0.3, name: 'Reuss valley' },
    { p: 0.4, name: 'Gotthard Base Tunnel, 57 km' },
    { p: 0.53, name: 'Leventina' },
    { p: 0.64, name: 'Lake Lugano' },
    { p: 0.84, name: 'Lombardy' },
  ],
  tunnel: [0.4, 0.53] as [number, number],
};

export const stretchAt = (p: number) => {
  let s = journey.stretches[0];
  for (const x of journey.stretches) if (p >= x.p) s = x;
  return s.name;
};

// A small seeded random so the same seats are taken on every visit.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const plan: Omit<Car, 'seats'>[] = [
  { n: 1, cls: 'first', name: 'First', note: 'Quiet zone, 2 + 1 leather', nose: 'front', price: 112 },
  { n: 2, cls: 'first', name: 'First', note: '2 + 1 leather, solo seats', nose: null, price: 112 },
  { n: 3, cls: 'atelier', name: 'Atelier', note: 'Five private cabins on the lake side', nose: null, price: 168 },
  { n: 4, cls: 'bistro', name: 'Bistro', note: 'Open the whole journey', nose: null, price: 0 },
  { n: 5, cls: 'standard', name: 'Standard', note: 'Quiet zone', nose: null, price: 64 },
  { n: 6, cls: 'standard', name: 'Standard', note: 'Family zone, tables', nose: null, price: 64 },
  { n: 7, cls: 'standard', name: 'Standard', note: '2 + 2, tables in the middle', nose: null, price: 64 },
  { n: 8, cls: 'standard', name: 'Standard', note: 'Bikes and large luggage', nose: 'rear', price: 64 },
];

interface Row { x: number; facing: 1 | -1; table: boolean; cabin: number }

// Seats face the middle of the car, where a table bay sits between two facing rows.
function rows(pitch: number, perHalf: number, bay: number): Row[] {
  const out: Row[] = [];
  for (let k = perHalf; k >= 1; k--) out.push({ x: -bay - pitch * k, facing: 1, table: false, cabin: 0 });
  out.push({ x: -bay, facing: 1, table: true, cabin: 0 });
  out.push({ x: bay, facing: -1, table: true, cabin: 0 });
  for (let k = 0; k < perHalf; k++) out.push({ x: bay + pitch * (k + 1), facing: -1, table: false, cabin: 0 });
  return out;
}

export const CABINS = 5;
export const CABIN_LEN = 3.5;
export const cabinX = (k: number) => (k - (CABINS - 1) / 2) * CABIN_LEN;

function seatsFor(car: Omit<Car, 'seats'>, start: number): Seat[] {
  const r = rng(car.n * 7919 + 13);
  const busy = car.cls === 'first' ? 0.52 : car.cls === 'atelier' ? 0.45 : 0.5;
  const out: Seat[] = [];
  const add = (row: number, rw: Row, letter: Seat['letter'], z: number, width: number, window: boolean, solo = false) => {
    out.push({
      id: `${row}${letter}`, car: car.n, row, letter, x: rw.x, z, facing: rw.facing, width,
      window, table: rw.table, solo, side: z > 0 ? 'lake' : 'mountain', cabin: rw.cabin,
      taken: r() < busy, index: start + out.length,
    });
  };
  if (car.cls === 'standard') {
    rows(0.95, 9, 0.64).forEach((rw, i) => {
      const n = i + 1;
      add(n, rw, 'A', -1.06, 0.5, true); add(n, rw, 'B', -0.55, 0.5, false);
      add(n, rw, 'C', 0.55, 0.5, false); add(n, rw, 'D', 1.06, 0.5, true);
    });
  } else if (car.cls === 'first') {
    rows(1.16, 6, 0.76).forEach((rw, i) => {
      const n = i + 1;
      add(n, rw, 'A', -1.0, 0.62, true, true);
      add(n, rw, 'C', 0.42, 0.62, false); add(n, rw, 'D', 1.04, 0.62, true);
    });
  } else if (car.cls === 'atelier') {
    for (let k = 0; k < CABINS; k++) {
      const cx = cabinX(k);
      const a: Row = { x: cx - 0.86, facing: 1, table: true, cabin: k + 1 };
      const b: Row = { x: cx + 0.86, facing: -1, table: true, cabin: k + 1 };
      add(k * 2 + 1, a, 'C', 0.28, 0.64, false); add(k * 2 + 1, a, 'D', 0.96, 0.64, true);
      add(k * 2 + 2, b, 'C', 0.28, 0.64, false); add(k * 2 + 2, b, 'D', 0.96, 0.64, true);
    }
  }
  return out;
}

export const cars: Car[] = (() => {
  let start = 0;
  return plan.map((p) => {
    const seats = seatsFor(p, start);
    start += seats.length;
    return { ...p, seats };
  });
})();

export const allSeats = cars.flatMap((c) => c.seats);
export const freeIn = (c: Car) => c.seats.filter((s) => !s.taken).length;

export const describe = (s: Seat) => {
  const bits = [s.window ? 'Window' : 'Aisle', s.facing === 1 ? 'Facing forward' : 'Facing backward'];
  if (s.table) bits.push(s.cabin ? `Cabin ${s.cabin}` : 'Table');
  if (s.solo) bits.push('Solo');
  bits.push(s.side === 'lake' ? 'Lake side' : 'Mountain side');
  return bits;
};

export const chf = (n: number) => `CHF ${n}`;
