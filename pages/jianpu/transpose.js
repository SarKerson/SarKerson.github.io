"use strict";

// JPT/0.1 uses movable do. Keep the signed distance across C in the header
// when moving the tonic, or in each note when retaining the original tonic.
const jptKeys = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const degrees = [0, 2, 4, 5, 7, 9, 11];
const mod12 = n => ((n % 12) + 12) % 12;

function movePitch(note, steps) {
  const degree = Number(note.degree);
  if (!degree) return note;
  const sign = note.accidental === "#" ? 1 : note.accidental === "b" ? -1 : 0;
  const pitch = degrees[degree - 1] + sign + steps;
  const pc = mod12(pitch);
  // Keep the original spelling of chromatic notes if no respelling is needed.
  if (steps % 12 === 0 && !degrees.includes(pc)) {
    return {...note, octave: note.octave + steps / 12};
  }
  const offset = degrees.includes(pc) ? 0 : steps < 0 ? -1 : 1;
  return {...note, degree: degrees.indexOf(pc - offset) + 1,
    accidental: offset === 0 ? "" : offset < 0 ? "b" : "#",
    octave: note.octave + Math.floor(pitch / 12)};
}

function transposeReading(source, steps, keepKey) {
  const keyIndex = jptKeys.indexOf(source.header.key);
  const moveTonic = keyIndex >= 0 && !keepKey;
  const delta = moveTonic ? 0 : steps;
  const key = moveTonic ? jptKeys[mod12(keyIndex + steps)] : source.header.key;
  const octaves = moveTonic ? Math.floor((keyIndex + steps) / 12) : 0;
  const jpt = source.body_jpt.replace(/key=[^;]+/, 'key=' + key)
    .replace(/tonic_octave=(\?|[+-]?\d+)(?:; reference_octave_shift=([+-]?\d+))?/,
      (_, tonic, shift = 0) => {
        if (tonic !== "?") return 'tonic_octave=' + (Number(tonic) + octaves);
        const n = Number(shift) + octaves;
        return 'tonic_octave=?' + (n ? '; reference_octave_shift=' + n : '');
      })
    .replace(/([b#]?)([1-7])@([+-]?\d+)(?=:)/g, (_, accidental, degree, octave) => {
      const n = movePitch({accidental, degree, octave: Number(octave)}, delta);
      return n.accidental + n.degree + '@' + n.octave;
    });
  const rows = source.rows.map(row => ({...row,
    notation: row.notation.map(bar => bar.map(note => movePitch(note, delta)))}));
  return {...source, header: {...source.header, key}, body_jpt: jpt, rows};
}
