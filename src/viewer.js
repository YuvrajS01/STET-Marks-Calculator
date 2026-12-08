// Renders one question exactly as printed in the response sheet: the page is
// drawn with pdf.js, the question's block is cut out (it may continue onto the
// next page) and the correct option and the candidate's wrong pick are tinted.

const PAD_TOP = 6; // from "Question No." text up to the box border
const PAD_BOTTOM = 6; // from "Correct Answer" text down to the box border
const ROW_LEAD = 5; // from a row label's text up to that row's border
const CROP_X = [0.045, 0.955]; // the question table spans this share of the page width

const TINTS = {
  correct: { fill: 'rgba(23, 132, 90, 0.16)', bar: '#17845a' },
  wrong: { fill: 'rgba(197, 54, 53, 0.14)', bar: '#c53635' },
};

export function createViewer() {
  let doc = null;
  let pages = [];
  const cache = new Map(); // `${page}@${scale}` -> rendered page canvas

  function setDocument(nextDoc, nextPages) {
    doc = nextDoc;
    pages = nextPages;
    cache.clear();
  }

  async function renderPage(pageNo, scale) {
    const key = `${pageNo}@${scale.toFixed(3)}`;
    if (cache.has(key)) return cache.get(key);
    const page = await doc.getPage(pageNo);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport, canvas }).promise;
    cache.set(key, canvas);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
    return canvas;
  }

  /** Vertical bands [start, end) for each row we tint, as page positions. */
  function bandsFor(q) {
    const { marks, end } = q.pos;
    const bands = [];
    marks.forEach((mk, i) => {
      if (mk.kind !== 'option') return;
      let tint = null;
      if (mk.n === q.correct) tint = 'correct';
      else if (mk.n === q.selected) tint = 'wrong';
      if (!tint) return;
      const next = marks[i + 1] || end;
      bands.push({ tint, from: { page: mk.page, y: mk.y - ROW_LEAD }, to: { page: next.page, y: next.y - ROW_LEAD } });
    });
    return bands;
  }

  /** Render question q into container, sized to the container's width. */
  async function render(q, container) {
    if (!doc || !q?.pos?.end) throw new Error('This question could not be located in the PDF.');
    const { start, end } = q.pos;
    const cssWidth = Math.max(280, container.clientWidth);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const out = [];

    for (let p = start.page; p <= end.page; p++) {
      const info = pages[p];
      const x0 = info.width * CROP_X[0];
      const x1 = info.width * CROP_X[1];
      const y0 = p === start.page ? start.y - PAD_TOP : Math.max(0, info.contentTop - PAD_TOP);
      const y1 = p === end.page ? end.y + PAD_BOTTOM : Math.min(info.height, info.contentBottom + 22);
      const scale = (cssWidth / (x1 - x0)) * dpr;
      const src = await renderPage(p, scale);

      const canvas = document.createElement('canvas');
      canvas.width = Math.round((x1 - x0) * scale);
      canvas.height = Math.round((y1 - y0) * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(src, x0 * scale, y0 * scale, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

      for (const band of bandsFor(q)) {
        if (band.to.page < p || band.from.page > p) continue;
        const from = band.from.page < p ? y0 : Math.max(y0, band.from.y);
        const to = band.to.page > p ? y1 : Math.min(y1, band.to.y);
        if (to <= from) continue;
        const top = (from - y0) * scale;
        const height = (to - from) * scale;
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = TINTS[band.tint].fill;
        ctx.fillRect(0, top, canvas.width, height);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = TINTS[band.tint].bar;
        ctx.fillRect(0, top, Math.max(4, 4 * dpr), height);
      }
      out.push(canvas);
    }

    container.replaceChildren(...out);
  }

  return { setDocument, render };
}
