/**
 * Brand values from `Brand Assets/` (palette.css, logo, icon, key art).
 * The title, café name, palette and typefaces are read from here only.
 */
export const PALETTE = {
  midnight: '#16233C',
  taxiAmber: '#FFC451',
  windowCream: '#FFF6E5',
  snowBlue: '#CADFF3',
  festiveRed: '#E65A55',
  electricBlue: '#547DFF',
  magenta: '#CF559E',
} as const;

export const BRAND = {
  title: 'Snow in Park Street',
  keyArt: '/brand/start.jpg', // title screen, from `Brand Assets/Start Screen/Park-Street-title.png`
  logo: '/brand/light-up-park-street.svg', // small headers
  icon: '/brand/park-street-icon.svg', // favicon / compact
  cafe: { name: "NOLEN'S", sub: 'TEA ROOM & CONFECTIONERS · SINCE 1931' },
  festival: ['PARK STREET', 'CHRISTMAS', 'FESTIVAL'],
  signFont: '"Georgia", "Times New Roman", serif',
  uiFont: '"Trebuchet MS", "Segoe UI", sans-serif',
};
