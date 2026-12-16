// The field covers the 38 × 39 sampled positions in response.svg.
// A blank cell was excluded to keep the moving dot off existing ink.
(async function () {
  const map = document.querySelector('.probe-map');
  const field = map.querySelector('.probe-field');
  const readout = document.querySelector('.probe-reading');
  const output = readout.querySelector('output');
  const marker = field.querySelector('span');
  const {sweep, codes} = await fetch('/img/posts/jianpu/probe.json').then(r => r.json());
  const tokens = Object.fromEntries(Object.entries(codes).map(([token, code]) => [code, token]));
  const width = sweep[0].length;
  const height = sweep.length;
  let col = 18, row = 31;
  function select(x, y) {
    col = Math.max(0, Math.min(width - 1, x));
    row = Math.max(0, Math.min(height - 1, y));
    marker.style.left = (col + 0.5) / width * 100 + '%';
    marker.style.top = (row + 0.5) / height * 100 + '%';
    const token = tokens[sweep[row][col]] || '笔画重叠，未采样';
    output.textContent = '(' + (354 + col * 4) + ', ' + (296 + row * 4) + ')  ' + token;
  }
  field.addEventListener('pointerdown', e => {
    const rect = field.getBoundingClientRect();
    select(Math.floor((e.clientX - rect.left) * width / rect.width),
           Math.floor((e.clientY - rect.top) * height / rect.height));
  });
  field.addEventListener('keydown', e => {
    const move = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[e.key];
    if (move) {
      e.preventDefault();
      select(col + move[0], row + move[1]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      select(18, 31);
    }
  });
  map.querySelectorAll('[data-location]').forEach(button => {
    button.addEventListener('click', () => select(...button.dataset.location.split(',').map(Number)));
  });
  select(col, row);
  map.querySelector('.probe-input').hidden = false;
  readout.hidden = false;
})().catch(() => { /* The static figure and caption remain usable offline. */ });
