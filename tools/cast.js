// Who gets sculpted. Change a look here, then run `node tools/bake.js`.
const tempo = {
  skin: '#6b3a22', hair: '#0d0808', style: 'braids', hairline: true, fadeLow: -0.03, beard: 0.55, brow: 0.5, wide: 0.92, iris: '#4a2a16',
  build: 1, arms: 1.1, muscle: 1.04, headband: '#f2b632', tattoo: true, bandL: '#f2b632',
  jersey: { color: '#c3202b', trim: '#f2b632', v: 0.12, hem: -0.24, arm: 1.08, art: { num: '7', word: 'BLACKTOP', fill: '#f5f0e4', edge: '#f2b632', edge2: '#3c0a10', panel: '#f2b632', side: '#f5f0e4' } },
  bottom: { color: '#c3202b', trim: '#f2b632', trim2: '#f5f0e4', fit: 1.0 },
  shoe: { color: '#f2efe8', c2: '#c3202b', c3: '#f2b632', sole: '#f7f4ee', out: '#c98a3a', sockT: '#c3202b' },
};
const brick = {
  skin: '#a86f47', hair: '#1a100b', style: 'none', hairline: true, hairAmt: 0.8, beard: 0.95, brow: -0.6, wide: 1.2, iris: '#3a2413',
  build: 1.13, arms: 1.2, muscle: 1.06, thick: 1.2, head: 1.03, headband: '#ece8df', chain: 1.1, bandR: '#e0752a',
  tee: { color: '#ece8df', sleeves: 0.25, hem: -0.29 },
  jersey: { grow: 0.016, color: '#1d4b8f', trim: '#ece8df', v: 0.13, hem: -0.22, arm: 1.25, art: { num: '44', word: 'EASTSIDE', fill: '#ece8df', edge: '#e0752a', edge2: '#0d2145', panel: '#17396d', side: '#e0752a' } },
  bottom: { jeans: true, color: '#30496e', fit: 1.12 },
  shoe: { boot: true, color: '#c08a4a', c2: '#4a2c18', lace: '#8a5a2c', sole: '#d9b98a' },
};
const boots = { boot: true, color: '#b98242', c2: '#4a2c18', lace: '#8a5a2c', sole: '#d9b98a' }, kicks = c2 => ({ color: '#efece6', c2, sole: '#f4f2ee' });
const crowd = [
  { skin: '#8a5232', style: 'fro', mouth: 0.7, tee: { color: '#d9a227', sleeves: 0.24, hem: -0.19 }, bottom: { jeans: true, color: '#2b3f5e', fit: 0.96 }, shoe: boots },
  { skin: '#c98f62', style: 'cap', capColor: '#1f2a44', capBack: true, mouth: 0.4, tee: { color: '#e9e4d8', sleeves: 0.26, hem: -0.2 }, bottom: { color: '#23262b', trim: '#23262b', fit: 1.05 }, shoe: kicks('#23262b') },
  { skin: '#5a301c', style: 'none', hairline: true, mouth: 0.8, tee: { color: '#33543f', sleeves: 0.25, hem: -0.2 }, bottom: { jeans: true, color: '#3d5a80', fit: 1 }, shoe: kicks('#c3202b') },
  { skin: '#7a4528', style: 'beanie', capColor: '#8c2f23', mouth: 0.3, tee: { color: '#4a4d55', sleeves: 0.26, hem: -0.2 }, bottom: { jeans: true, color: '#6a5a44', fit: 0.98 }, shoe: boots },
  { skin: '#e0ab82', style: 'cap', capColor: '#a3262a', mouth: 0.75, jersey: { color: '#e9e4d8', trim: '#1d4b8f', v: 0.12, hem: -0.2, arm: 1.1 }, bottom: { color: '#1d3a6d', trim: '#e9e4d8', fit: 1.05 }, shoe: kicks('#1d3a6d') },
  { skin: '#4f2a18', style: 'rows', hairline: true, mouth: 0.6, jersey: { color: '#5b2a74', trim: '#e2b23a', v: 0.12, hem: -0.2, arm: 1.1 }, bottom: { jeans: true, color: '#27364f', fit: 0.98 }, shoe: kicks('#5b2a74') },
  { skin: '#9a623c', style: 'none', hairline: true, beard: 0.8, mouth: 0.2, tee: { color: '#b5472c', sleeves: 0.26, hem: -0.2 }, bottom: { color: '#4b4a40', trim: '#4b4a40', fit: 1.05 }, shoe: kicks('#b5472c') },
  { skin: '#6e3d24', style: 'fro', headband: '#c3202b', mouth: 0.9, tee: { color: '#2f6f8f', sleeves: 0.24, hem: -0.2 }, bottom: { jeans: true, color: '#384b63', fit: 0.96 }, shoe: kicks('#c3202b') },
].map((f, i) => ({ hair: '#120b08', brow: f.mouth > 0.5 ? -0.5 : 0.2, build: 0.94 + 0.05 * (i % 4), arms: 0.95, muscle: 0.98, ...f }));
module.exports = { tempo, brick, crowd };
