/**
 * Park Street from Chowringhee to St Xavier's, shortened to about a third but with every corner in its real order
 * and on its real side (positions measured from OpenStreetMap, 2026-12-25).
 *
 * Axes: +x is WEST (Chowringhee), -x is EAST (St Xavier's), +z is NORTH, -z is SOUTH.
 * Walking in from Chowringhee you face -x, so the south side (Flurys' corner, Allen Park) is on your right, as in life.
 */
export interface SideStreet { id: string; name: string; x: number; side: 1 | -1; end: number; real: number }

const half = 3; // side-street carriageway
export const L = {
  xMin: -61,
  xMax: 252,
  zMin: -62,
  zMax: 71,
  junctionX: 229, // façades end here; Chowringhee's pavement lies beyond
  chowX0: 235,
  chowX1: 249,
  roadHalf: 6,
  front: 10.5, // façade line on both sides
  kerbH: 0.18,
  sideHalf: half,
  corridor: 5, // façade line either side of a side street's centre
  /** `real` is the distance in metres from Chowringhee on the real street. */
  streets: [
    { id: 'russell', name: 'Russell Street', x: 196, side: -1, end: 41, real: 150 },
    { id: 'middleton', name: 'Middleton Row', x: 132, side: -1, end: 44, real: 364 },
    { id: 'mirza', name: 'Mirza Ghalib Street', x: 122, side: 1, end: 51, real: 386 },
    { id: 'camac', name: 'Camac Street', x: 87, side: -1, end: 55, real: 600 },
    { id: 'rafi', name: 'Rafi Ahmed Kidwai Road', x: 15, side: 1, end: 34, real: 718 },
  ] as SideStreet[],
  parkStartX: 12,
  parkEndX: 80,
  gateX: 37,
  gateHalf: 3,
  fenceZ: -10.6,
  parkZMin: -58,
  cafeX: 146,
  tree: { x: 37, z: -24 },
  nativity: { x: 19, z: -21 },
  stage: { x: 60, z: -47 },
  college: { x: -33, z: -30 },
  metro: { x: 232, z: -19 },
  /** Zebra crossings over Park Street, clear of lamps, trees and stalls; the railings open here. */
  crossings: [-47.5, -5, 42.5, 68, 103.5, 156, 174, 202.5, 222.5],
  emblemArch: 32.4,
  arches: [217, 184, 163, 141.5, 112, 95.5, 75, 55, 32.4, 4.5, -18, -45],
};

export const streetsOn = (side: number) => L.streets.filter((s) => s.side === side);
/** True where a side street's carriageway meets this side of Park Street. */
export const inOpening = (x: number, side: number, pad = 0) => streetsOn(side).some((s) => Math.abs(x - s.x) < half + pad);
/** The stretches of pavement between side streets, from x0 to x1. */
export function stretches(side: number, x0: number, x1: number): [number, number][] {
  const out: [number, number][] = [];
  let at = x0;
  for (const s of streetsOn(side).sort((a, b) => a.x - b.x)) {
    out.push([at, s.x - half]);
    at = s.x + half;
  }
  out.push([at, x1]);
  return out;
}

export function groundY(x: number, z: number) {
  if (x > L.chowX0 && x < L.chowX1) return 0;
  if (x <= L.chowX0 && Math.abs(z) < L.roadHalf) return 0;
  if (x < L.junctionX && Math.abs(z) >= L.roadHalf && inOpening(x, Math.sign(z))) return 0;
  return L.kerbH;
}
