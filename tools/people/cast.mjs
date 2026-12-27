// Who plays and who watches: a person from the Rocketbox library, and the build we give them. Change a look here or a colour in paint.py, then run bake.mjs.
// W, S: width of hips and shoulders. The rest is thickness, 1 is as the library has it.
const kid = { up: 1.06, waist: 1.03, deep: 1.1, arm: 1.1, fore: 1.1, hand: 1.1, thigh: 1.12, calf: 1.12, foot: 1.1 }, big = { up: 1.1, waist: 1.02, deep: 1.24, arm: 1.3, fore: 1.24, hand: 1.18, thigh: 1.24, calf: 1.2, foot: 1.14 };
export const LEGS = 'Professions/Sports_Male_04'; // bare calves, socks and sneakers, for everybody whose trousers we cut or whose boots we take off
export const players = {
  tempo: { from: 'Adults/Male_Adult_20', head: 'Professions/Sports_Male_03', locs: true, sink: 0.024, ...kid, W: 0.98, S: 1.12, shorts: { cut: 0.49, wide: 1.32 } }, // locs: dreadlocks. sink: how far the chest goes back under the collar. cut: how high above the ground the shorts end
  sky: { from: 'Adults/Male_Adult_04', ...kid, W: 0.98, S: 1.12, shorts: { cut: 0.5, wide: 1.24 }, curls: true },
  dime: { from: 'Adults/Male_Adult_17', ...kid, W: 0.97, S: 1.1, shorts: { cut: 0.5, wide: 1.32 } },
  // chestOf: bare chest and arms. The shorts and the legs come from the one with the bare legs, and his own head is sewn on at the height of nape.
  rain: { from: 'Professions/Sports_Male_01', bareChest: true, nape: 1.648, neck: 0, muscles: 0.55, head: 'Adults/Male_Adult_12', ...kid, W: 1, S: 1.14, arm: 1.18, fore: 1.14, longer: { to: 0.51, wide: 1.22 } },
  // vest: the sleeves are cut off, and bare arms go in. muscles: how much the arms are sculpted. bare: the hat comes off. puff: how much hair stands up from the skull. hairOf: whose loose hair goes on top.
  ghost: { from: 'Adults/Male_Adult_12', vest: true, muscles: 1, head: 'Professions/Police_Male_05', bare: true, puff: 0.014, hairOf: 'Adults/Male_Adult_10', locs: true, sink: 0.03, ...kid, W: 0.96, S: 1.12, arm: 1.27, fore: 1.2, shorts: { cut: 0.5, wide: 1.28 } },
  brick: { from: 'Adults/Male_Adult_16', ...big, W: 1.1, S: 1.22, arm: 1.32, deep: 1.22, up: 1.08 },
  moose: { from: 'Professions/Delivery_Male_01', ...big, hands: 1, W: 1.12, S: 1.24, sneakers: true },
  // slim: whose bare legs her tight trousers follow. chest and belly: how wide and deep the ribcage and the waist are. bust, cheeks: a little fuller there. fringe: swept to one side.
  wonder: { from: 'Professions/Sports_Female_02', head: 'Adults/Female_Adult_04', slim: 'Professions/Sports_Female_01', up: 1.12, waist: 1.17, deep: 1.38, chest: 1.17, belly: 1.09, arm: 1.4, fore: 1.27, hand: 1.07, thigh: 1.4, calf: 1.3, foot: 1.1, W: 1.02, S: 1.03, hands: 0.9, tall: 0.96, neck: 0, bust: 0.016, cheeks: 0.09, sneakers: true, fringe: true, bareLegs: 0.79 },
};
const man = { up: 1.04, waist: 1.02, deep: 1.06, arm: 1.04, fore: 1.04, hand: 1.04, thigh: 1.05, calf: 1.05, foot: 1.05, W: 0.95, S: 1.04 }, woman = { up: 1.04, waist: 1, deep: 1.04, arm: 1.02, fore: 1.02, hand: 1, thigh: 1.03, calf: 1.03, foot: 1.03, hands: 0.86, W: 0.92, S: 0.94, tall: 0.93 };
// Eight fans, all in one file. Phones get the ones marked lite.
export const crowd = [
  { from: 'Adults/Female_Adult_12', ...woman, lite: true }, { from: 'Professions/Wood_Male_01', ...man, tall: 0.98, lite: true }, { from: 'Adults/Male_Adult_01', ...man }, { from: 'Adults/Female_Adult_17', head: 'Professions/Business_Female_01', neck: 0.72, ...woman, tall: 0.95, lite: true },
  { from: 'Adults/Male_Adult_10', ...man, tall: 0.96 }, { from: 'Adults/Male_Adult_20', head: 'Professions/Military_Male_06', ...man, S: 1.1, lite: true }, { from: 'Adults/Male_Adult_05', ...man, W: 1.02, S: 1.08, deep: 1.2, tall: 0.97 }, { from: 'Adults/Female_Adult_03', ...woman, tall: 0.92, lite: true },
];
