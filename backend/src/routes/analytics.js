import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../lib/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.ANALYTICS_DIR || path.resolve(here, '../../../data-science/outputs');
const r = Router();

/** Keluaran Data Science dibaca apa adanya (read-only). Jika belum ada, jawab 404 yang jelas. */
async function readJson(rel) {
  try { return JSON.parse(await fs.readFile(path.join(DIR, rel), 'utf8')); }
  catch { throw new AppError(404, 'ANALYTICS_NOT_AVAILABLE', 'Hasil analitik belum tersedia. Jalankan pipeline Data Science dulu.'); }
}
function splitLine(l) { // pemisah koma yang menghormati tanda kutip
  const out = []; let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (q) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
export function parseCsv(text) {
  const [h, ...rows] = text.trim().split(/\r?\n/); const cols = splitLine(h);
  return rows.map((l) => Object.fromEntries(splitLine(l).map((v, i) => [cols[i], v === '' || isNaN(v) ? v : Number(v)])));
}
r.get('/predictions', async (_q, res) => res.json(await readJson('predictions/prediksi_minggu_depan.json')));
r.get('/model-info', async (_q, res) => {
  const info = await readJson('tables/model_info.json');
  const read = async (f) => { try { return parseCsv(await fs.readFile(path.join(DIR, 'tables', f), 'utf8')); } catch { return []; } };
  res.json({ info, peramalan: await read('10_perbandingan_model_peramalan.csv'), risiko: await read('11_perbandingan_model_risiko.csv') });
});
r.get('/data-quality', async (_q, res) => {
  const rep = await readJson('tables/laporan_kualitas_data.json');
  let val = []; try { val = parseCsv(await fs.readFile(path.join(DIR, 'tables/03_hasil_validasi.csv'), 'utf8')); } catch {}
  res.json({ laporan: rep, validasi: val });
});
export default r;
