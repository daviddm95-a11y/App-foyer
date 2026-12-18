// Code-barres Code 128 (jeu B, et jeu C pour les numéros pairs) en SVG, sans dépendance.
// Couvre les cartes de fidélité françaises (la plupart sont en EAN-13 ou Code 128 ; un lecteur
// de caisse lit les deux formats, et un numéro EAN-13 est rendu en EAN-13).

const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export function code128(text: string): number[] {
  const codes: number[] = [];
  const allDigits = /^\d+$/.test(text) && text.length % 2 === 0 && text.length >= 4;
  if (allDigits) {
    codes.push(105); // Start C
    for (let i = 0; i < text.length; i += 2) codes.push(Number(text.slice(i, i + 2)));
  } else {
    codes.push(104); // Start B
    for (const ch of text) {
      const c = ch.charCodeAt(0);
      codes.push(c >= 32 && c <= 127 ? c - 32 : 0);
    }
  }
  let sum = codes[0];
  for (let i = 1; i < codes.length; i++) sum += codes[i] * i;
  codes.push(sum % 103, 106);
  // Largeurs des barres et espaces, alternées en commençant par une barre
  return codes.flatMap((c) => PATTERNS[c].split('').map(Number));
}

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function isEan13(s: string): boolean {
  if (!/^\d{13}$/.test(s)) return false;
  const d = s.split('').map(Number);
  const sum = d.slice(0, 12).reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === d[12];
}

export function ean13Bits(s: string): string {
  const d = s.split('').map(Number);
  const par = EAN_PARITY[d[0]];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? EAN_L : EAN_G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += EAN_R[d[i]];
  return bits + '101';
}

/** Rectangles noirs [x, largeur] en modules, et largeur totale (zones de silence incluses). */
export function barcodeBars(text: string): { bars: [number, number][]; width: number } {
  const quiet = 10;
  const bars: [number, number][] = [];
  if (isEan13(text)) {
    const bits = ean13Bits(text);
    for (let i = 0; i < bits.length; i++) if (bits[i] === '1') bars.push([quiet + i, 1]);
    return { bars, width: bits.length + quiet * 2 };
  }
  let x = quiet;
  code128(text).forEach((w, i) => {
    if (i % 2 === 0) bars.push([x, w]);
    x += w;
  });
  return { bars, width: x + quiet };
}
