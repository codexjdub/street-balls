// Which stretch of which recording is used for what.
// tags: d dribbling slowly or on the spot, b running with the ball, r running, w walking, g defending, i standing.
// hand: the one that dribbles or shoots, or for dunks the side the knee goes up (1 left, -1 right). jump: take the height out, the rules add it back.
const c = (name, src, from, to, tags, o) => ({ name, src, from, to, tags, ...o });
module.exports = { clips: [
  ...[['06_02', -1], ['06_03', -1], ['06_04', 1], ['06_05', -1], ['06_06', -1], ['06_07', -1], ['06_08', -1], ['06_09', -1], ['06_10', -1], ['06_11', -1], ['06_12', -1]].map(([f, hand]) => c('drib' + f.slice(3), f, 0, 12, 'd', { hand })),
  c('free', '06_13', 0.6, 41, 'df'),
  ...['01', '02', '03', '04', '05', '06', '07', '08', '13', '14', '16', '17', '18', '19', '30', '31', '32', '33'].map(n => c('run' + n, '102_' + n, 0, 9, 'b')),
  c('fake1', '102_20', 2.4, 9, 'b'), c('fake2', '102_21', 1.8, 9, 'b'), c('run10', '102_10', 0, 9, 'r'),
  ...[['22', 0.75, 9], ['23', 0.5, 2.35], ['24', 0.35, 9], ['25', 0.45, 9], ['26', 0.15, 9], ['27', 0.1, 9], ['28', 0.1, 9]].map(([n, a, b]) => c('def' + n, '102_' + n, a, b, 'g')), c('ready', '77_03', 1.7, 8.2, 'dg', { sway: 0.5 }),
  ...['11', '13', '15', '17', '19', '33', '34'].map(n => c('walk' + n, '16_' + n, 0, 7, 'w')), c('cool', '91_23', 0, 9, 'w'), c('turnround', '69_16', 0, 7, 'w'),
  ...['35', '37', '39', '41', '43', '48', '51', '55', '57'].map(n => c('jog' + n, '16_' + n, 0, 6, 'r')), c('sprint1', '09_01', 0, 5, 'r'), c('sprint5', '09_05', 0, 5, 'r'),
  c('wait1', '137_28', 0, 9, 'i', { sway: 0.5 }), c('wait2', '137_41', 0, 12, 'i', { sway: 0.5 }),
  c('spin', '102_15', 0, 9, ''), c('jumper', '124_05', 2.2, 4.6, '', { jump: 1, hand: -1 }), c('layup', '124_06', 2.4, 4.6, '', { jump: 1, hand: -1 }),
  c('slip', '90_18', 0.4, 1.6, ''), c('getup', '85_15', 8.7, 10.4, ''), c('stagger', '104_13', 0.5, 3.6, ''),
  c('sad', '79_71', 0.5, 9, '', { sway: 0.5 }),
  c('soar', '127_25', 0.3, 1.25, '', { jump: 1, hand: -1 }), c('tuck', '127_27', 0.3, 1.25, '', { jump: 1, hand: 1 }), c('leap', '49_05', 0.15, 1.1, '', { jump: 1, hand: 1 }), // dunks
  c('swing', '43_03', 2.4, 4.4, ''), c('drop', '16_03', 1.75, 3.2, '', { jump: 1 }), // on the rim, and down from it
] };
