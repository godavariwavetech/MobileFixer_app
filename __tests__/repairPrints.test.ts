import { barcodeSvg, C128_PATTERNS, code128Values } from '../src/screens/repairPrints';

// Bars/spaces as 1/0 modules, to compare with another encoder's output.
const modules = (text: string) =>
  code128Values(text)
    .map(v => [...C128_PATTERNS[v]].map((w, i) => (i % 2 ? '0' : '1').repeat(Number(w))).join(''))
    .join('');

test('Code 128 matches python-barcode (set B) output', () => {
  expect(C128_PATTERNS.slice(0, 106).every(p => [...p].reduce((t, w) => t + Number(w), 0) === 11)).toBe(true);
  expect(modules('Ab#9')).toBe('1101001000010100011000100100001101001001100011100101100101100100001100011101011');
  expect(modules('JS-1x')).toBe('110100100001011011100011011101000100110111001001110011011110010010100001100101100011101011');
  expect(modules('Hello World')).toBe(
    '110100100001100010100010110010000110010100001100101000010001111010110110011001110100011010001111010100100111101100101000010000100110101100011101100011101011',
  );
  expect(barcodeSvg('JS-1042')).toContain('<rect x="10"');
});
