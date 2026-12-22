/* Bütün denemeleri paralel çalıştırır: node test/hepsi.js ; uzun bölümler parçalara ayrılır, bir çekirdek boş bırakılır. */
const { spawn } = require('child_process'), path = require('path'), os = require('os'), T0 = Date.now();
const PARTS = { inat: 7, olay: 4, gorev: 4, ekler: 3, sefer: 3, maymun: 3 }, jobs = [];
for (const k in PARTS) for (let i = 1; i <= PARTS[k]; i++) jobs.push(['flight.test.js', k, `${i}/${PARTS[k]}`]);
jobs.push(['program.test.js'], ['flight.test.js', 'ogren'], ['physics.test.js']);
let ok = 0, bad = 0, run = 0; const cnt = {}, max = Math.max(1, os.cpus().length - 1);
function next() {
  if (!jobs.length && !run) { for (const k in cnt) console.log(`${k.padEnd(18)} ${cnt[k]}`); console.log(`${ok} geçti, ${bad} hata, ${((Date.now() - T0) / 1e3).toFixed(0)} s`); process.exit(bad ? 1 : 0); }
  while (run < max && jobs.length) {
    const j = jobs.shift(), p = spawn(process.execPath, [path.join(__dirname, j[0]), ...j.slice(1)]); let out = ''; run++; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => { run--; const L = out.split(/\r?\n/), g = L.filter(l => /^ok /.test(l)).length, h = L.filter(l => /^HATA/.test(l)), n = j[1] || j[0]; ok += g; bad += h.length; cnt[n] = (cnt[n] || 0) + g; h.forEach(l => console.log(n + ': ' + l)); if (code && !h.length) { bad++; console.log(`${j.join(' ')} çöktü:\n${out.slice(-800)}`); } next(); });
  }
}
next();
