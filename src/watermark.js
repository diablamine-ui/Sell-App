// Filigrane des PDF livrés : « Exemplaire personnel de <e-mail>. Merci de ne pas le diffuser. » en bas de chaque page.
// Méthode : mise à jour incrémentale (on ajoute quelques objets à la fin du fichier, sans le réécrire).
// Le texte est dessiné en tracés vectoriels : aucune police à ajouter au PDF.
// L'index (pages, xref) est calculé une seule fois au dépôt du fichier, le filigrane coûte ensuite quelques millisecondes.
import { UPM, GLYPHS } from './glyphs.js';

function latin1(bytes, a, b) {
  let s = '';
  for (let i = a; i < b; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(b, i + 8192)));
  return s;
}
function toBytes(s) {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
  return out;
}
function indexOfBytes(bytes, pat, from) {
  const p = toBytes(pat);
  outer: for (let i = from; i <= bytes.length - p.length; i++) {
    for (let j = 0; j < p.length; j++) if (bytes[i + j] !== p[j]) continue outer;
    return i;
  }
  return -1;
}

// Décompression d'un flux PDF (FlateDecode), avec le prédicteur PNG des flux xref.
async function inflate(u8) {
  const ds = new DecompressionStream('deflate');
  const w = ds.writable.getWriter();
  w.write(u8).catch(() => {});
  w.close().catch(() => {});
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
function unpredict(data, cols, predictor) {
  if (predictor < 10 || !cols) return data;
  const rowLen = cols + 1;
  const rows = Math.floor(data.length / rowLen);
  const out = new Uint8Array(rows * cols);
  let prev = new Uint8Array(cols);
  for (let r = 0; r < rows; r++) {
    const f = data[r * rowLen];
    const src = data.subarray(r * rowLen + 1, r * rowLen + 1 + cols);
    const cur = out.subarray(r * cols, (r + 1) * cols);
    for (let i = 0; i < cols; i++) {
      const a = i > 0 ? cur[i - 1] : 0, b = prev[i], c = i > 0 ? prev[i - 1] : 0;
      let v = src[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  return out;
}

// Indexe le PDF : pages, objets, xref. Gère les deux formes d'index : table classique et flux compressé
// (celle de WeasyPrint, Chrome, Word...), avec les objets rangés dans des flux d'objets.
export async function indexPdf(bytes) {
  const len = bytes.length;
  const tail = latin1(bytes, Math.max(0, len - 1024), len);
  const sx = tail.lastIndexOf('startxref');
  if (sx < 0) throw new Error('startxref');
  const startxref = parseInt(tail.slice(sx + 9).trim(), 10);
  const offsets = {};   // objets au grand jour : [position, génération]
  const comp = {};      // objets dans un flux d'objets : [numéro du flux, rang]
  const seen = {};
  let trailer = null;
  let xs = false;
  let at = startxref;
  const visited = new Set();

  const readStreamObj = async (pos) => {
    const head = latin1(bytes, pos, Math.min(len, pos + 8192));
    const sk = head.indexOf('stream');
    if (sk < 0) throw new Error('flux');
    const dict = head.slice(head.indexOf('<<'), sk);
    let ds = pos + sk + 6;
    if (bytes[ds] === 13) ds++;
    if (bytes[ds] === 10) ds++;
    const lm = dict.match(/\/Length\s+(\d+)(\s+\d+\s+R)?/);
    let end;
    if (lm && !lm[2]) end = ds + +lm[1];
    else {
      end = indexOfBytes(bytes, 'endstream', ds);
      if (end < 0) throw new Error('flux');
      while (end > ds && (bytes[end - 1] === 10 || bytes[end - 1] === 13)) end--;
    }
    let data = bytes.subarray(ds, end);
    if (/\/FlateDecode/.test(dict)) {
      data = await inflate(data);
      const pr = +(dict.match(/\/Predictor\s+(\d+)/) || [])[1] || 1;
      const co = +(dict.match(/\/Columns\s+(\d+)/) || [])[1] || 1;
      data = unpredict(data, co, pr);
    } else if (/\/Filter/.test(dict)) throw new Error('filtre');
    return { dict, data };
  };
  const parseXrefStream = async (pos) => {
    const { dict, data } = await readStreamObj(pos);
    const wm = dict.match(/\/W\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    if (!wm) throw new Error('xref');
    const W = [+wm[1], +wm[2], +wm[3]];
    const size = +(dict.match(/\/Size\s+(\d+)/) || [])[1];
    const im = dict.match(/\/Index\s*\[([^\]]*)\]/);
    const index = im ? im[1].trim().split(/\s+/).map(Number) : [0, size];
    const rec = W[0] + W[1] + W[2];
    const num = (a, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + data[a + i]; return v; };
    let p = 0;
    for (let k = 0; k + 1 < index.length; k += 2) {
      for (let j = 0; j < index[k + 1]; j++) {
        const n = index[k] + j;
        const t = W[0] ? num(p, W[0]) : 1;
        const f2 = num(p + W[0], W[1]), f3 = num(p + W[0] + W[1], W[2]);
        p += rec;
        if (n in seen) continue;
        seen[n] = 1;
        if (t === 1) offsets[n] = [f2, f3];
        else if (t === 2) comp[n] = [f2, f3];
      }
    }
    return dict;
  };

  let first = true;
  while (at && !visited.has(at)) {
    visited.add(at);
    let tr;
    if (latin1(bytes, at, at + 4) === 'xref') {
      if (first) xs = false;
      const tEnd = indexOfBytes(bytes, 'trailer', at);
      if (tEnd < 0) throw new Error('xref');
      const lines = latin1(bytes, at + 4, tEnd).split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
      let cur = 0, left = 0;
      for (const l of lines) {
        const m = l.match(/^(\d+)\s+(\d+)$/);
        if (m && left === 0) { cur = +m[1]; left = +m[2]; continue; }
        const e = l.match(/^(\d{10})\s+(\d{5})\s+([nf])/);
        if (e) {
          if (!(cur in seen)) { seen[cur] = 1; if (e[3] === 'n') offsets[cur] = [+e[1], +e[2]]; }
          cur++; left--;
        }
      }
      const trEnd = indexOfBytes(bytes, 'startxref', tEnd);
      tr = latin1(bytes, tEnd, trEnd < 0 ? Math.min(len, tEnd + 2000) : trEnd);
    } else {
      if (first) xs = true;
      tr = await parseXrefStream(at);
    }
    first = false;
    if (!trailer) trailer = tr;
    const prev = tr.match(/\/Prev\s+(\d+)/);
    at = prev ? +prev[1] : 0;
  }

  const objstm = {};
  const getObj = async (n) => {
    const o = offsets[n];
    if (o) {
      const end = indexOfBytes(bytes, 'endobj', o[0]);
      const txt = latin1(bytes, o[0], end);
      const a = txt.indexOf('<<'), b = txt.lastIndexOf('>>');
      return { gen: o[1], dict: txt.slice(a + 2, b) };
    }
    const c = comp[n];
    if (!c || !offsets[c[0]]) throw new Error('obj ' + n);
    let st = objstm[c[0]];
    if (!st) {
      const { dict, data } = await readStreamObj(offsets[c[0]][0]);
      const N = +(dict.match(/\/N\s+(\d+)/) || [])[1];
      const First = +(dict.match(/\/First\s+(\d+)/) || [])[1];
      const h = latin1(data, 0, First).trim().split(/\s+/).map(Number);
      const nums = [], offs = [];
      for (let i = 0; i < N; i++) { nums.push(h[2 * i]); offs.push(h[2 * i + 1]); }
      st = objstm[c[0]] = { data, First, nums, offs };
    }
    const i = st.nums[c[1]] === n ? c[1] : st.nums.indexOf(n);
    if (i < 0) throw new Error('obj ' + n);
    const start = st.First + st.offs[i];
    const end = i + 1 < st.nums.length ? st.First + st.offs[i + 1] : st.data.length;
    const txt = latin1(st.data, start, end);
    const a = txt.indexOf('<<'), b = txt.lastIndexOf('>>');
    return { gen: 0, dict: txt.slice(a + 2, b) };
  };
  const ref = (s, key) => { const m = s.match(new RegExp('/' + key + '\\s+(\\d+)\\s+(\\d+)\\s+R')); return m ? +m[1] : null; };
  const box = (d) => { const m = d.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/); return m ? [+m[1], +m[2], +m[3], +m[4]] : null; };
  const root = ref(trailer, 'Root');
  const info = ref(trailer, 'Info');
  const size = +(trailer.match(/\/Size\s+(\d+)/) || [])[1];
  const id = (trailer.match(/\/ID\s*\[\s*<([0-9a-fA-F]+)>/) || [])[1] || '';
  const pages = [];
  const walk = async (n, inherited, depth) => {
    if (depth > 30) throw new Error('arbre');
    const o = await getObj(n);
    const mb = box(o.dict) || inherited;
    if (/\/Type\s*\/Pages\b/.test(o.dict)) {
      const kids = (o.dict.match(/\/Kids\s*\[([^\]]*)\]/) || [])[1] || '';
      for (const k of kids.matchAll(/(\d+)\s+(\d+)\s+R/g)) await walk(+k[1], mb, depth + 1);
    } else {
      pages.push({ n, g: o.gen, dict: o.dict, box: mb || [0, 0, 595.28, 841.89] });
    }
  };
  await walk(ref((await getObj(root)).dict, 'Pages'), null, 0);
  if (!pages.length || !size) throw new Error('pages');
  return { v: 2, len, size, startxref, root, info, id, pages, xs };
}

function textPath(text, pt, x0, y0, gray = 0.6) {
  const s = pt / UPM;
  let ops = `q ${gray} g ${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${x0.toFixed(2)} ${y0.toFixed(2)} cm\n`;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) continue;
    if (g[1]) {
      ops += g[1].replace(/([MLCZ])([^MLCZ]*)/g, (_, op, args) =>
        (args.trim() ? args.trim() + ' ' : '') + ({ M: 'm', L: 'l', C: 'c', Z: 'h' }[op]) + '\n') + 'f\n';
    }
    ops += `1 0 0 1 ${g[0]} 0 cm\n`;
  }
  return ops + 'Q\n';
}
function textWidth(text, pt) {
  let w = 0;
  for (const ch of text) if (GLYPHS[ch]) w += GLYPHS[ch][0];
  return (w * pt) / UPM;
}

// Renvoie les octets à ajouter à la fin du PDF d'origine.
export function stampTail(idx, label, opts = {}) {
  const skip = opts.skipFirst ? 1 : 0;
  const fontSize = opts.size || 6.5;
  const gray = opts.gray == null ? 0.6 : opts.gray;
  const text = [...label].filter((c) => GLYPHS[c]).join('');
  let next = idx.size;
  const objs = [];
  const add = (n, g, body) => objs.push({ n, g, body });
  const stream = (data) => `<< /Length ${data.length} >>\nstream\n${data}\nendstream`;
  const qObj = next++, QObj = next++;
  add(qObj, 0, stream('q'));
  add(QObj, 0, stream('Q'));
  const stamps = {};
  idx.pages.forEach((p, i) => {
    if (i < skip) return;
    const [x1, y1, x2] = p.box;
    const key = `${x1},${y1},${x2}`;
    if (!stamps[key]) {
      stamps[key] = next++;
      // Petit format (PDF pensé pour le téléphone) : la ligne descend pour ne pas toucher le pied de page.
      const up = x2 - x1 < 320 ? 6 : 14;
      // Taille demandée, réduite si la ligne (adresse longue) dépasse la largeur de la page.
      const pt = Math.min(fontSize, (x2 - x1 - 60) / textWidth(text, 1));
      const w = textWidth(text, pt);
      add(stamps[key], 0, stream(textPath(text, pt, x1 + (x2 - x1 - w) / 2, y1 + up, gray)));
    }
    let d = p.dict;
    const m = d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/);
    const orig = m ? m[1].replace(/^\[|\]$/g, '').trim() : '';
    const contents = `/Contents [ ${qObj} 0 R ${orig} ${QObj} 0 R ${stamps[key]} 0 R ]`;
    d = m ? d.replace(m[0], contents) : d + '\n' + contents;
    add(p.n, p.g, `<<${d}>>`);
  });
  let body = '\n';
  const base = idx.len;
  const xref = [];
  for (const o of objs) {
    xref.push([o.n, o.g, base + body.length]);
    body += `${o.n} ${o.g} obj\n${o.body}\nendobj\n`;
  }
  const size0 = Math.max(idx.size, next);
  const id = idx.id || '00000000000000000000000000000000';
  const trailerKeys = `/Root ${idx.root} 0 R${idx.info ? ` /Info ${idx.info} 0 R` : ''} /ID [<${id}> <${id}>] /Prev ${idx.startxref}`;
  if (idx.xs) {
    // L'original a un index en flux : la mise à jour en écrit un aussi (non compressé, trois champs 1 + 4 + 2 octets).
    const xn = next++;
    const size = Math.max(size0, next);
    const xrefAt = base + body.length;
    xref.push([xn, 0, xrefAt]);
    xref.sort((a, b) => a[0] - b[0]);
    const runs = [];
    for (const e of xref) {
      const r = runs[runs.length - 1];
      if (r && r.start + r.items.length === e[0]) r.items.push(e);
      else runs.push({ start: e[0], items: [e] });
    }
    let data = '';
    for (const r of runs) for (const [, g, off] of r.items) {
      data += String.fromCharCode(1, (off >>> 24) & 255, (off >>> 16) & 255, (off >>> 8) & 255, off & 255, (g >>> 8) & 255, g & 255);
    }
    const index = runs.map((r) => `${r.start} ${r.items.length}`).join(' ');
    body += `${xn} 0 obj\n<< /Type /XRef /Size ${size} /W [1 4 2] /Index [${index}] ${trailerKeys} /Length ${data.length} >>\nstream\n${data}\nendstream\nendobj\n`;
    body += `startxref\n${xrefAt}\n%%EOF\n`;
  } else {
    const xrefAt = base + body.length;
    body += 'xref\n';
    for (const [n, g, off] of xref.sort((a, b) => a[0] - b[0])) {
      body += `${n} 1\n${String(off).padStart(10, '0')} ${String(g).padStart(5, '0')} n\r\n`;
    }
    body += `trailer\n<< /Size ${size0} ${trailerKeys} >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  }
  return toBytes(body);
}
