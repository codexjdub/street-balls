// Pictures of a controller's buttons: letters as on an Xbox controller, shapes for a PlayStation one.
(function () {
  const SH = window.SH, INK = 'stroke="#121016" stroke-width="7" stroke-linejoin="round"';
  const SHAPE = { A: 'M5 5l14 14M19 5L5 19', B: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z', X: 'M5 5h14v14H5z', Y: 'M12 4l9 16H3z' }, TINT = { A: '#7fa8e8', B: '#ea6a6d', X: '#d98ac4', Y: '#58c3a5' }, FILL = { A: '#3c9a3f', B: '#cf2f34', X: '#2769c4', Y: '#e0a512' };
  const WORD = { xbox: { LS: 'Left stick', RS: 'Right stick', RT: 'RT', Start: 'Start' }, sony: { LS: 'Left stick', RS: 'Right stick', RT: 'R2', Start: 'Options' } }, SAY = { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle' };
  const B = SH.buttons = {
    maker: 'xbox',
    draw(i, k) { // k: A, B, X or Y by their place on an Xbox controller, or one of the words
      const word = WORD[B.maker][k], sony = B.maker === 'sony'; i.dataset.bt = k; i.className = 'bt ' + (word ? 'word' : sony ? 'shape' : k); i.style.color = !word && sony ? TINT[k] : ''; if (word || !sony) i.textContent = word || k; else i.innerHTML = `<svg viewBox="0 0 24 24" role="img" aria-label="${SAY[k]}"><path d="${SHAPE[k]}"/></svg>`; return i;
    },
    make: k => B.draw(document.createElement('i'), k),
    dress(maker) { B.maker = maker; for (const i of document.querySelectorAll('[data-bt]')) B.draw(i, i.dataset.bt); document.querySelector('#padart').innerHTML = B.whole(); },
    whole() { // the controller itself, with what the game uses in colour
      const sony = B.maker === 'sony', at = { Y: [465, 112], B: [503, 150], A: [465, 188], X: [427, 150] }, [sx, sy] = sony ? [250, 228] : [178, 150], [dx, dy] = sony ? [178, 150] : [250, 226], small = sony ? [[250, 92, 14, 28], [376, 92, 14, 28]] : [[272, 122, 30, 16], [338, 122, 30, 16]];
      const face = Object.entries(at).map(([k, [x, y]]) => `<circle cx="${x}" cy="${y}" r="20" fill="${sony ? '#23222b' : FILL[k]}" ${INK}/>` + (sony ? `<path transform="translate(${x - 11},${y - 11}) scale(.92)" d="${SHAPE[k]}" fill="none" stroke="${TINT[k]}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` : `<text x="${x}" y="${y + 8}" text-anchor="middle" font-family="Bowlby One" font-size="21" fill="#fff">${k}</text>`)).join('');
      return `<svg viewBox="20 10 600 385" aria-hidden="true"><path d="M118 78V52Q120 28 150 26H190Q216 28 218 56V78Z" fill="#c9bfa8" ${INK}/><path d="M422 78V56Q424 28 450 26H490Q520 28 522 52V78Z" fill="#7fd4e8" ${INK}/><path d="M170 62C118 62 94 88 80 140L42 296C28 358 82 396 122 350L182 282H458L518 350C558 396 612 358 598 296L560 140C546 88 522 62 470 62C440 62 430 74 410 74H230C210 74 200 62 170 62Z" fill="#f6efe0" ${INK}/><circle cx="${sx}" cy="${sy}" r="37" fill="#23222b" ${INK}/><circle cx="${sx}" cy="${sy}" r="22" fill="#4a4757"/><path transform="translate(${dx},${dy})" d="M-12-34h24v22h22v24h-22v22h-24v-22h-22v-24h22z" fill="#23222b" ${INK}/><circle cx="390" cy="228" r="37" fill="#23222b" ${INK}/><circle cx="390" cy="228" r="22" fill="#ffd23c"/>${face}${small.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#23222b"/>`).join('')}</svg>`;
    }
  };
})();
