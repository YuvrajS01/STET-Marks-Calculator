// Reads a BSEB STET response sheet PDF and pulls out each question's
// selected and correct option, plus where the question sits on the page
// so the viewer can show it exactly as printed.

/** Open a PDF. Returns the loading task (call task.destroy() when done) and the document. */
export async function openPdf(pdfjs, data) {
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  return { task, doc };
}

/**
 * Turn every page into text lines (top to bottom), ignoring the rotated watermark.
 * Each line: { text, page, top, bottom } with top/bottom in PDF units from the page top.
 * Also returns per-page size and the vertical extent of the content.
 */
export async function extractLines(doc) {
  const lines = [];
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    const rows = [];
    for (const it of items) {
      const t = it.transform;
      // Watermark text is drawn at an angle: skip anything rotated.
      if (!it.str || !it.str.trim() || Math.abs(t[1]) > 0.01 || Math.abs(t[2]) > 0.01) continue;
      const [x, baseline] = viewport.convertToViewportPoint(t[4], t[5]);
      const h = it.height || Math.abs(t[3]) || 8;
      let row = rows.find((r) => Math.abs(r.baseline - baseline) <= 2);
      if (!row) rows.push((row = { baseline, top: Infinity, bottom: -Infinity, items: [] }));
      row.top = Math.min(row.top, baseline - h);
      row.bottom = Math.max(row.bottom, baseline + h * 0.25);
      row.items.push({ x, s: it.str });
    }
    rows.sort((a, b) => a.baseline - b.baseline);
    for (const r of rows) {
      const text = r.items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim();
      lines.push({ text, page: p, top: r.top, bottom: r.bottom });
    }
    pages[p] = {
      width: viewport.width,
      height: viewport.height,
      contentTop: rows.length ? rows[0].top : 0,
      contentBottom: rows.length ? rows.at(-1).bottom : viewport.height,
    };
    page.cleanup();
  }
  return { lines, pages };
}

const META_KEYS = ['Candidate Name', 'Application No', 'Roll No', 'Subject Name', 'Exam Date and Time', 'Exam Centre Name & City'];

const optionNumber = (s) => {
  const m = s.match(/Option(\d+)/i);
  return m ? Number(m[1]) : null;
};

/**
 * Parse extracted lines into candidate details and a list of questions.
 * Accepts plain strings too (then questions carry no page positions).
 */
export function parse(lines) {
  const meta = {};
  const questions = [];
  let cur = null;

  for (const entry of lines) {
    const line = typeof entry === 'string' ? entry : entry.text;
    const at = typeof entry === 'string' ? null : { page: entry.page, y: entry.top };
    const c = line.replace(/\s+/g, '');
    let m;
    if (!questions.length && (m = line.match(/^([A-Za-z &]+?)\s*:\s*(.*)$/)) && META_KEYS.includes(m[1].trim())) {
      meta[m[1].trim()] = m[2].trim();
    } else if ((m = c.match(/^QuestionNo\.?(\d+)$/i))) {
      cur = { no: Number(m[1]), id: '', section: '', selected: null, correct: null, pos: at && { start: at, end: null, marks: [] } };
      questions.push(cur);
    } else if (cur && !cur.id && /^STET_?\d+[A-Z]*\d+$/i.test(c)) {
      cur.id = line.replace(/\s+(?=\d+$)/, '').replace(/STET\s*_\s*/i, 'STET_');
      // Section code is the letters of the last word: "STET 26 II CS 328" -> CS
      const words = line.trim().split(/\s+/).filter((w) => !/^\d+$/.test(w));
      cur.section = (words.at(-1) || '').replace(/\d+/g, '').toUpperCase();
    } else if (cur && cur.pos && (m = c.match(/^Option(\d)/i)) && Number(m[1]) === optionMarks(cur).length + 1) {
      // Row label "Option N" in the left column: remember where the option's row starts.
      cur.pos.marks.push({ kind: 'option', n: Number(m[1]), ...at });
    } else if (cur && (m = c.match(/^SelectedAnswer(.*)$/i))) {
      cur.selected = optionNumber(m[1]);
      if (cur.pos) cur.pos.marks.push({ kind: 'selected', ...at });
    } else if (cur && (m = c.match(/^CorrectAnswer(.*)$/i))) {
      cur.correct = optionNumber(m[1]);
      if (cur.pos) cur.pos.end = { page: entry.page, y: entry.bottom };
    }
  }

  for (const q of questions) {
    q.status = q.selected == null ? 'skipped' : q.selected === q.correct ? 'correct' : 'wrong';
  }
  return { meta, questions };
}

const optionMarks = (q) => q.pos.marks.filter((mk) => mk.kind === 'option');
