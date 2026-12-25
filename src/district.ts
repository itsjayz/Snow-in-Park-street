import { Ctx } from './ctx';
import { buildBuilding, BuildingSpec } from './buildings';
import { L } from './layout';
import { barricade, plate } from './props';
import { doorway, place } from './facade';
import { QUEUES } from './lanes';
import { asiatic, museum, queens, parkMansion, teaRoom, hotel, windmill, catHouse, metro, chowringhee, college, statue, coneTree } from './landmarks';

type S = Omit<BuildingSpec, 'cx' | 'side'>;
const warm = [0xffc451, 0xffe0a0];
const mixed = [0xe65a55, 0xffc451, 0x35d06a, 0x547dff];

/** Façades run edge to edge from x0 towards Chowringhee. All business names are invented; streets and public buildings are real. */
function row(ctx: Ctx, x0: number, side: 1 | -1, list: S[]) {
  let x = x0;
  for (const s of list) {
    buildBuilding({ ...s, cx: x + s.width / 2, side }, ctx);
    x += s.width;
  }
}

/** A row along a side street or Chowringhee. `dir` is the way the fronts face along x; `d0` the distance from Park Street. */
function sideRow(ctx: Ctx, x: number, dir: 1 | -1, side: 1 | -1, d0: number, list: S[]) {
  let d = d0;
  for (const s of list) {
    buildBuilding({ ...s, cx: 0, side, at: { x, z: side * (d + s.width / 2), rot: (dir * Math.PI) / 2 } }, ctx);
    d += s.width;
  }
}
const plain = (width: number, floors: number, color: number, sign: string, more: Partial<S> = {}): S => ({ width, floors, color, shop: 'dark', sign, signBg: '#1c1c28', signFg: '#e0d0b0', ...more });

export function buildDistrict(ctx: Ctx) {
  // ---- north side, from the far east end towards Chowringhee
  row(ctx, -62, 1, [
    { width: 14, floors: 4, color: 0xe6cf9a, shop: 'sweets', sign: 'MISHTI MAHAL', signBg: '#6a2a12', signFg: '#ffe0a0', awning: ['#2b6a4b', '#fff6e5'], balcony: true, net: 0x6fb0ff, netFloors: 2 },
    { width: 14, floors: 5, color: 0xcfcabc, shop: 'dark', sign: 'MERCANTILE HOUSE', signBg: '#1c1c28', signFg: '#d8d0c0' },
    { width: 13, floors: 4, color: 0xe9c0a0, shop: 'clothes', sign: 'CHOWDHURY & SONS', sub: 'TAILORS AND OUTFITTERS', signBg: '#1f3a2c', signFg: '#f2e2b0', columns: true, net: 0xffd58a, netFloors: 2 },
    { width: 15, floors: 3, color: 0xf2e8d6, shop: 'dining', sign: 'BLUE LANTERN', sub: 'GRILL & BAR', signBg: '#10254f', signFg: '#8fd0ff', columns: true, projSign: 'GRILL', strand: [0x547dff, 0xffe3a0], roofBulbs: [0x547dff, 0xfff0d0] },
    { width: 16, floors: 4, color: 0xd9b8a8, shop: 'dining', sign: 'TAMARIND', signBg: '#3a1a10', signFg: '#ffc080', roofBulbs: warm, flank: -1 },
  ]);
  row(ctx, 20, 1, [
    { width: 15, floors: 4, color: 0xecdcc0, shop: 'cafe', sign: 'EASTSIDE BAKERS', signBg: '#5a2a12', signFg: '#ffe0a0', columns: true, roofBulbs: warm, flank: 1 },
    { width: 13, floors: 5, color: 0xa9bba6, shop: 'music', sign: 'MONSOON RECORDS', signBg: '#20242c', signFg: '#ffb86a', balcony: true, roofBulbs: mixed },
    { width: 12, floors: 4, color: 0xd8a184, shop: 'clothes', sign: 'INDIGO & THREAD', signBg: '#1b1d4a', signFg: '#cfd8ff', awning: ['#24407a', '#fff6e5'], net: 0xcf80ff, netFloors: 2 },
    { width: 14, floors: 3, color: 0xf0e2c4, shop: 'dining', sign: 'HILSA HOUSE', sub: 'BENGALI KITCHEN', signBg: '#0f3a3a', signFg: '#ffd98a', columns: true, strand: [0xffc451, 0xe65a55], roofBulbs: mixed },
    { width: 16, floors: 5, color: 0xe4c79c, shop: 'festive', sign: 'MOONLIGHT GIFTS', signBg: '#123b2a', signFg: '#bff5d0', awning: ['#c8323a', '#fff6e5'], projSign: 'GIFTS', columns: true, roofBulbs: mixed },
  ]);
  parkMansion(ctx);
  row(ctx, 127, 1, [
    { width: 12, floors: 3, color: 0xe7c49a, shop: 'dining', sign: 'SILVER SPOON', sub: 'CONTINENTAL · TANDOOR · CHINESE', signBg: '#40100f', signFg: '#ffd27a', columns: true, projSign: 'DINE', strand: [0x35d06a, 0xffc451], roofBulbs: warm, flank: 1 },
  ]);
  windmill(ctx);
  row(ctx, 151, 1, [
    { width: 12, floors: 4, color: 0xeadfd0, shop: 'books', sign: 'SARASWATI BOOKS', sub: 'NEW · OLD · RARE', signBg: '#8a1220', signFg: '#fff4ea', columns: true, balcony: true, net: 0xfff1d0, netFloors: 2, roofBulbs: warm },
  ]);
  hotel(ctx);
  row(ctx, 178, 1, [
    { width: 10, floors: 3, color: 0xb98ac0, shop: 'dining', sign: 'THE FIREFLY ROOM', sub: 'LIVE MUSIC · DINNER · DANCING', signBg: '#3a1050', signFg: '#ff9ad0', projSign: 'MUSIC', strand: [0xcf559e, 0x547dff], roofBulbs: [0xcf559e, 0xffc451] },
  ]);
  row(ctx, 188, 1, [plain(15, 6, 0xf0f0f2, 'ARUNODOY HOUSE', { frontZ: 15, signBg: '#7a1a22', signFg: '#ffffff', lit: 0.55 })]);
  coneTree(ctx, 195.5, 12.6);
  asiatic(ctx);

  // ---- south side, likewise
  row(ctx, -62, -1, [plain(12, 5, 0xc0b8b0, 'ELGIN COURT')]);
  college(ctx);
  row(ctx, -16, -1, [
    { width: 14, floors: 4, color: 0xf1e6d0, shop: 'clothes', sign: 'WOOL & WINTER', signBg: '#6a1a22', signFg: '#fff0d8', columns: true, net: 0x8ff0b0, netFloors: 2 },
    { width: 14, floors: 4, color: 0xb9c6d4, shop: 'music', sign: 'GRAMOPHONE CORNER', signBg: '#3a2010', signFg: '#ffcf90', balcony: true, roofBulbs: warm },
  ]);
  row(ctx, 92, -1, [
    { width: 14, floors: 4, color: 0xb4c2b4, shop: 'books', sign: 'THE PAPER BOAT', signBg: '#16404a', signFg: '#ffe9b8', awning: ['#b8862a', '#fff6e5'], balcony: true, roofBulbs: mixed, flank: -1 },
    { width: 11, floors: 3, color: 0xc98a78, shop: 'cafe', sign: 'KATHI CORNER', signBg: '#7a1f1a', signFg: '#ffe08a', projSign: 'ROLLS', strand: [0xcf559e, 0xffc451], roofBulbs: [0xcf559e, 0xffe3a0] },
    { width: 10, floors: 4, color: 0xe8d6b4, shop: 'clothes', sign: 'SHEULI', sub: 'SAREES', signBg: '#5a1448', signFg: '#ffd0ea', columns: true, net: 0xffb0a0, netFloors: 2, flank: 1 },
  ]);
  teaRoom(ctx);
  row(ctx, 155, -1, [
    { width: 10, floors: 4, color: 0xd6cfdc, shop: 'festive', sign: 'TINSEL & CO.', signBg: '#103a24', signFg: '#ffe08a', awning: ['#2b6a4b', '#fff6e5'], roofBulbs: mixed },
  ]);
  queens(ctx);
  row(ctx, 201, -1, [
    { width: 14, floors: 4, color: 0xdcd4e0, shop: 'music', sign: 'CAFE NOCTURNE', signBg: '#2a1240', signFg: '#e0a0ff', projSign: 'OPEN', columns: true, roofBulbs: [0xcf559e, 0xffe3a0], flank: -1 },
    { width: 14, floors: 5, color: 0xe8d6b4, shop: 'festive', sign: 'THE TOY CUPBOARD', sub: 'CHOWRINGHEE CHAMBERS', signBg: '#123b2a', signFg: '#ffe08a', columns: true, balcony: true, roofBulbs: warm, flank: 1 }, // the first window the player sees
  ]);

  // ---- Middleton Row (south)
  catHouse(ctx);
  sideRow(ctx, 137, -1, -1, 34.6, [plain(11, 4, 0xd9c0a8, 'MIDDLETON COURT', { balcony: true })]);
  sideRow(ctx, 127, 1, -1, 22.5, [
    { width: 11, floors: 4, color: 0xc8b8c8, shop: 'sweets', sign: 'SANDESH & SONS', signBg: '#6a2a12', signFg: '#ffe0a0', awning: ['#c8323a', '#fff6e5'], roofBulbs: warm },
    plain(12, 5, 0xb8c4bc, 'ROSE VILLA', { balcony: true }),
  ]);
  // ---- Mirza Ghalib Street (north)
  sideRow(ctx, 127, -1, 1, 22.5, [
    plain(6, 4, 0xd8c4a4, 'GALLERY 22'),
    { width: 13, floors: 4, color: 0xe6cdbc, shop: 'dining', sign: 'CAFE MARIMBA', sub: 'SUPPER · SIZZLERS · BAKED ALASKA', signBg: '#6e1420', signFg: '#ffe6b8', awning: ['#8a1c28', '#f6e8cc'], strand: [0xff5a48, 0xffc451], roofBulbs: [0xff5a48, 0xffe0a0], projSign: 'MARIMBA' },
    { width: 10, floors: 4, color: 0xe6cdbc, shop: 'dining', sign: 'JADE LANTERN', sub: 'CHINESE KITCHEN', signBg: '#0e3a2c', signFg: '#ffd27a', strand: [0xff3a2c, 0xff3a2c, 0xffc451], roofBulbs: [0xff3a2c, 0xffc451] },
  ]);
  sideRow(ctx, 117, 1, 1, 32.5, [
    { width: 9, floors: 4, color: 0xa9b8c8, shop: 'music', sign: 'VINYL LANE', signBg: '#20242c', signFg: '#ffb86a', balcony: true },
    plain(11, 5, 0xd0a890, 'SUDDER LODGE', { roofBulbs: warm }),
  ]);
  // ---- Camac Street (south): shops face the park's west hedge
  sideRow(ctx, 92, -1, -1, 22.5, [
    { width: 12, floors: 5, color: 0xcfd6c4, shop: 'clothes', sign: 'CAMAC ARCADE', signBg: '#1b1d4a', signFg: '#cfd8ff', columns: true, roofBulbs: mixed },
    plain(11, 4, 0xe0a878, 'LOTUS CHAMBERS', { balcony: true }),
    plain(12, 5, 0xb8b4c4, 'SOUTHERN TRUST'),
  ]);
  // ---- Russell Street (south)
  sideRow(ctx, 201, -1, -1, 22.5, [
    { width: 10, floors: 4, color: 0xd8c4a4, shop: 'festive', sign: 'THE AUCTION ROOM', sub: 'CURIOS', signBg: '#3a2010', signFg: '#ffcf90', roofBulbs: warm },
    plain(11, 5, 0xc4ccbc, 'RUSSELL HOUSE'),
  ]);
  // ---- Rafi Ahmed Kidwai Road (north)
  for (const [x, dir] of [[20, -1], [10, 1]] as const) sideRow(ctx, x, dir, 1, 22.5, [plain(13, 4, dir > 0 ? 0xc8b8a8 : 0xd0c0d0, dir > 0 ? 'KIDWAI MANSIONS' : 'RIPON BUILDINGS', { balcony: dir > 0 })]);
  // ---- Chowringhee, either side of the junction
  sideRow(ctx, 229, 1, -1, 22.5, [plain(14, 5, 0xd8d0bc, 'LINDSAY CHAMBERS', { columns: true, roofBulbs: warm }), plain(15, 6, 0xb0b4c0, 'MAIDAN VIEW')]);
  sideRow(ctx, 229, 1, 1, 22.5, [{ width: 13, floors: 4, color: 0xe0c8a8, shop: 'books', sign: 'JADUGHAR STORES', sub: 'MAPS · PRINTS · CARDS', signBg: '#16404a', signFg: '#ffe9b8', columns: true, roofBulbs: warm }]);
  museum(ctx);
  metro(ctx);
  chowringhee(ctx);
  statue(ctx, 77.5, -7.45, 1.55, false); // Mother Teresa, by the Camac Street crossing

  // ---- doors where people queue; the cat house has its own
  for (const q of QUEUES) if (q.depth < 1) {
    const o = q.name === 'Lal Charki' ? 0.3 : 0; // its window stands proud of the wall
    doorway(ctx, place(q.door[0] + q.out[0] * o, q.door[1] + q.out[1] * o, Math.atan2(q.out[0], q.out[1])));
  }

  // ---- where each side street is closed for the evening, and the buildings that end the view
  for (const s of L.streets) {
    const z = s.side * s.end;
    barricade(ctx, s.id === 'camac' ? L.parkEndX + 0.5 : s.x - 5, s.x + 5, z, false); // Camac Street's pavement runs along the park hedge
    buildBuilding({ ...plain(24, 5, 0xc4b8b0, '', { roofBulbs: warm, lit: 0.55 }), cx: 0, side: s.side, at: { x: s.x, z: z + s.side * 9, rot: s.side > 0 ? Math.PI : 0 } }, ctx);
    plate(ctx, s.name.toUpperCase(), s.x + 4.3, s.side * 6.9);
  }
  barricade(ctx, 229, 252, -46, false);
  barricade(ctx, 229, 252, 70.6, false);
  barricade(ctx, -61.5, -61.5, 0, true);
  plate(ctx, 'PARK STREET', 230.4, 7.4, 'MOTHER TERESA SARANI');
  plate(ctx, 'PARK STREET', 230.4, -7.4, 'MOTHER TERESA SARANI');

  // ---- quiet blocks closing off the back of the park and the college
  const backs = [0xd8c4a4, 0xb8b4c4, 0xd0a890, 0xc4ccbc];
  for (const [cx, fz, floors, color] of [[-4, -44, 4, 0xc8b8a8], [-58, -30, 5, 0xb0b4c0]] as const)
    buildBuilding({ cx, frontZ: fz, width: 15, floors, color, side: -1, shop: 'dark', sign: '', signBg: '#15151f', signFg: '#15151f', lit: 0.4 }, ctx);
  backs.forEach((color, i) => buildBuilding({ cx: 14 + i * 16, width: 15.5, floors: 4 + (i % 3), color, side: -1, frontZ: -66, shop: 'dark', sign: '', signBg: '#15151f', signFg: '#15151f', balcony: i % 2 === 0, lit: 0.4 }, ctx));
}
