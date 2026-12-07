// The six buildings, in the order you meet them, and where the camera stands for each of their photographs.
export type V3 = [number, number, number];
/** One photograph: the 16:9 frame it was made from. at: where across that frame the building sits, for screens too narrow to show all of it. */
export type View = { cap: string; eye: V3; look: V3; fov: number; at?: number };
export type Work = {
  no: string; name: string; kind: string; place: string; year: string; office: string; text: string;
  anchor: V3;                 // where its name is pinned, in the world
  z: number;                  // where the walk passes it
  views: View[];
  shots: number;              // how many of the photographs exist yet
};

export const WORKS: Work[] = [
  {
    no: '01', name: 'Gnomon', kind: 'School of design', place: 'Rosario, Argentina', year: '2023', office: 'Mora Vidal Arquitectos',
    text: 'A school under one roof that climbs from six metres to seventy-two. The workshops are at the low end, where things are heavy, and the studios fill the tall one. The skin is weathering steel, and every window is cut where a desk needed it.',
    anchor: [-19, 52, -212], z: -180,
    views: [
      { cap: 'From the water, evening', eye: [112, 9, -62], look: [-39, 30, -173], fov: 34 },
      { cap: 'The way in', eye: [9, 1.9, -78], look: [-21, 5, -112], fov: 42, at: 0.5 },
      { cap: 'Along the east face', eye: [-1.5, 1.7, -138], look: [-13, 30, -232], fov: 50, at: 0.4 },
    ], shots: 3,
  },
  {
    no: '02', name: 'Annulus', kind: 'Public library', place: 'Évora, Portugal', year: '2024', office: 'Atelier Brandão',
    text: 'A library bent into a ring around a court of water. You walk in under the books and come out among them. Sixty-four fins keep the afternoon sun off the pages and let the evening in.',
    anchor: [20, 15, -344], z: -380,
    views: [
      { cap: 'From above', eye: [150, 30, -270], look: [-5, 2, -368], fov: 30 },
      { cap: 'The court', eye: [20, 1.8, -361], look: [27, 6.5, -402], fov: 58, at: 0.5 },
      { cap: 'The way in, under the ring', eye: [22, 1.8, -322], look: [18, 5, -380], fov: 44, at: 0.5 },
    ], shots: 3,
  },
  {
    no: '03', name: 'Ascent', kind: 'Housing', place: 'Bergen, Norway', year: '2022', office: 'Halvorsen & Lind',
    text: 'Twelve floors, each set back seven and a half metres from the one below, so that every home has a garden on its neighbour’s roof. Nobody here looks out at a wall.',
    anchor: [72, 26, -542], z: -542,
    views: [
      { cap: 'From the north', eye: [-52, 9, -452], look: [74, 22, -561], fov: 34 },
      { cap: 'The terraces', eye: [-8, 2.5, -556], look: [78, 23, -540], fov: 46, at: 0.55 },
      { cap: 'A garden on the fourth floor', eye: [60.4, 15.2, -523.5], look: [62.5, 14.2, -562], fov: 52, at: 0.5 },
    ], shots: 3,
  },
  {
    no: '04', name: 'Overhang', kind: 'Art gallery', place: 'Otaru, Japan', year: '2025', office: 'Arai Sato Office',
    text: 'One room of travertine, a hundred and thirty metres long, held out over the water from a single pier. You come in at the pier, walk the length of the collection, and arrive at a wall of glass with nothing under your feet.',
    anchor: [3, 28, -644], z: -700,
    views: [
      { cap: 'From the east', eye: [70, 2.5, -600], look: [-48, 17.5, -692], fov: 40 },
      { cap: 'Underneath', eye: [3, 1.8, -646], look: [3, 9.5, -746], fov: 52, at: 0.5 },
      { cap: 'The glass end', eye: [19, 2.2, -612], look: [1, 21, -642], fov: 40, at: 0.5 },
    ], shots: 3,
  },
  {
    no: '05', name: 'Arcade', kind: 'Market hall', place: 'Konya, Türkiye', year: '2021', office: 'Studio Demir',
    text: 'A brick hall twelve metres through. The seven arches below are open to anyone with something to sell, and the seven above light a room for the town to meet in. The middle arch has no stall, because the street runs through it.',
    anchor: [-30, 42.5, -894], z: -900,
    views: [
      { cap: 'From the east', eye: [96, 6, -800], look: [-18, 18, -902], fov: 36 },
      { cap: 'The street through the middle', eye: [0.4, 1.8, -868], look: [0, 8.5, -900], fov: 58, at: 0.5 },
      { cap: 'The upper hall', eye: [-44, 3, -866], look: [-8, 27, -894], fov: 42, at: 0.5 },
    ], shots: 3,
  },
  {
    no: '06', name: 'Triad', kind: 'Hotel, offices, lookout', place: 'Chur, Switzerland', year: '2026', office: 'Kessler Baumann',
    text: 'Three round towers that share a foundation and nothing else. The tallest is a hotel in glass, ringed at every floor. The second is offices behind twenty piers. The smallest, in steel, has one room at the top and a view of the other two.',
    anchor: [-21, 62, -1030], z: -1045,
    views: [
      { cap: 'From the east', eye: [130, 4, -930], look: [-16, 28, -1029], fov: 40 },
      { cap: 'Between two towers', eye: [0, 1.8, -1004], look: [0, 34, -1045], fov: 62, at: 0.5 },
      { cap: 'The steel tower', eye: [88, 2.5, -1036], look: [35, 17, -1088], fov: 38, at: 0.5 },
    ], shots: 3,
  },
];
