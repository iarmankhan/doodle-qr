// Writes solved matrices as JSON; verify.py renders them as dots and decodes them. Takes the versions to test, all by default.
const { solve, fits, settled, VERSIONS } = require('../src/engine/qr.js');
const LONG =
  'https://example.com/a/Long-path/With_Mixed.Case?utm_source=poster&utm_campaign=spring-2027&ref=8f14e45fceea167a5a36dedd4bea2543#Section-12';
const out = [];
for (const version of process.argv.length > 2 ? process.argv.slice(2).map(Number) : Object.keys(VERSIONS).map(Number))
  for (const spend of [0, VERSIONS[version].t >> 1])
    for (const text of [
      'https://example.com',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://x.com/a/status/2137633801539092532?s=20',
      'héllo wörld',
      LONG,
    ]) {
      if (!fits(text, version)) continue;
      const size = 17 + 4 * version;
      const mask = out.length % 8;
      // Target: a thick ring, a shape that random data would never produce.
      const target = [...Array(size)].map((_, y) =>
        [...Array(size)].map((_, x) => (Math.abs(Math.hypot(x - size / 2, y - size / 2) - size / 3) < 1.5 ? 1 : 0)),
      );
      const weight = target.map((r) => r.map((v) => (v ? 3 : 1)));
      const r = solve({ text, version, target, weight, spend, mask: version > 5 ? mask : undefined });
      let match = 0;
      r.matrix.forEach((row, y) =>
        row.forEach((m, x) => {
          match += m === target[y][x];
        }),
      );
      // What settled() promises about the link's own modules has to hold in the solved code. Sacrificed codewords may differ.
      let moved = 0;
      if (!spend)
        settled(text, version, r.mask).known.forEach((row, y) =>
          row.forEach((k, x) => {
            moved += k !== null && k !== r.matrix[y][x];
          }),
        );
      out.push({
        text,
        version,
        mask: r.mask,
        spend,
        moved,
        free: r.freeBits,
        match: match / size ** 2,
        matrix: r.matrix,
      });
    }
console.log(JSON.stringify(out));
