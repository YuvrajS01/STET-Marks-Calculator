import '@fontsource/mukta/400.css';
import '@fontsource/mukta/500.css';
import '@fontsource/mukta/700.css';
import '@fontsource-variable/familjen-grotesk';
import './style.css';

import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { openPdf, extractLines, parse } from './parse.js';
import { createViewer } from './viewer.js';

// pdf.js is large, so load it only once someone picks a file.
let pdfjsPromise;
function loadPdfjs() {
  pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    return pdfjs;
  });
  return pdfjsPromise;
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

const STATUS_TEXT = { correct: 'Correct', wrong: 'Wrong', skipped: 'Not attempted' };
const DEFAULT_COUNT = 150;
// Bihar STET qualifying percentages by category.
const QUALIFYING = [
  ['General', 50],
  ['BC', 45.5],
  ['EBC', 42.5],
  ['SC, ST, PwD, women', 40],
];

let questions = [];
let filter = 'all';
let pdfTask = null; // kept open so the viewer can draw questions
const viewer = createViewer();

/* ---------- Answer grid ---------- */

function drawEmptyGrid(count = DEFAULT_COUNT) {
  const grid = $('grid');
  grid.classList.remove('marked');
  grid.innerHTML = Array.from({ length: count }, (_, i) => `<span class="b">${i + 1}</span>`).join('');
}

function drawMarkedGrid() {
  const grid = $('grid');
  grid.innerHTML = questions
    .map(
      (q, i) =>
        `<button type="button" class="b b-${q.status}" style="--i:${i}" data-no="${q.no}"
          aria-label="Question ${q.no}: ${STATUS_TEXT[q.status]}">${q.no}</button>`,
    )
    .join('');
  // Restart the one-time fill animation.
  grid.classList.remove('marked');
  void grid.offsetWidth;
  grid.classList.add('marked');
}

/* ---------- Question viewer ---------- */

const dialog = $('viewer');
let viewing = { list: [], index: 0 };
let renderToken = 0;

function verdict(q) {
  if (q.status === 'skipped') return `You did not attempt this question. The correct answer is option ${q.correct ?? '?'}.`;
  if (q.status === 'correct') return `You marked option ${q.selected}, which is correct.`;
  return `You marked option ${q.selected}. The correct answer is option ${q.correct ?? '?'}.`;
}

function openViewer(no) {
  // Step through the list currently shown below, if this question is in it.
  const filtered = filter === 'all' ? questions : questions.filter((q) => q.status === filter);
  const list = filtered.some((q) => q.no === no) ? filtered : questions;
  viewing = { list, index: list.findIndex((q) => q.no === no) };
  if (!dialog.open) dialog.showModal();
  showViewing();
}

async function showViewing() {
  const { list, index } = viewing;
  const q = list[index];
  const token = ++renderToken;

  $('v-title').textContent = `Question ${q.no}`;
  $('v-code').textContent = q.id;
  $('v-verdict').textContent = verdict(q);
  $('v-verdict').dataset.status = q.status;
  $('v-wrong-key').hidden = q.status !== 'wrong';
  const scope = list === questions ? '' : ` ${STATUS_TEXT[filter].toLowerCase()}`;
  $('v-pos').textContent = `${index + 1} of ${list.length}${scope}`;
  $('v-prev').disabled = index === 0;
  $('v-next').disabled = index === list.length - 1;

  document.querySelectorAll('.grid .b.active').forEach((b) => b.classList.remove('active'));
  document.querySelector(`.grid .b[data-no="${q.no}"]`)?.classList.add('active');

  const body = $('v-body');
  body.classList.add('loading');
  body.scrollTop = 0;
  try {
    const holder = document.createElement('div');
    holder.style.width = `${body.clientWidth - 2}px`;
    body.append(holder);
    await viewer.render(q, holder);
    if (token !== renderToken) return holder.remove(); // a newer question was opened meanwhile
    body.replaceChildren(...holder.children);
  } catch (err) {
    console.error(err);
    if (token === renderToken) body.innerHTML = `<p class="v-error">This question could not be drawn from the PDF. ${esc(verdict(q))}</p>`;
  } finally {
    if (token === renderToken) body.classList.remove('loading');
  }
}

function step(delta) {
  const next = viewing.index + delta;
  if (next < 0 || next >= viewing.list.length) return;
  viewing.index = next;
  showViewing();
}

/* ---------- Results ---------- */

function marking() {
  const plus = Math.max(0, parseFloat($('plus').value) || 0);
  const minus = Math.max(0, parseFloat($('minus').value) || 0);
  return { plus, minus };
}

function count(list, status) {
  return list.filter((q) => q.status === status).length;
}

function renderScore() {
  const { plus, minus } = marking();
  const correct = count(questions, 'correct');
  const wrong = count(questions, 'wrong');
  const skipped = questions.length - correct - wrong;
  const score = correct * plus - wrong * minus;

  $('score-num').textContent = fmt(score);
  $('score-of').textContent = `/ ${fmt(questions.length * plus)}`;
  $('score-label').textContent = `marks from ${correct} correct answer${correct === 1 ? '' : 's'}`;

  $('n-correct').textContent = correct;
  $('n-wrong').textContent = wrong;
  $('n-skipped').textContent = skipped;
  $('n-accuracy').textContent = correct + wrong ? `${((100 * correct) / (correct + wrong)).toFixed(1)}%` : '—';

  // Qualifying marks are a share of the maximum marks.
  const max = questions.length * plus;
  $('qualify').innerHTML = QUALIFYING.map(([label, pct]) => {
    const need = (max * pct) / 100;
    const ok = score >= need;
    const gap = need - score;
    return `<li class="${ok ? 'q-ok' : 'q-no'}">
      <span class="q-cat">${label}<small>${pct}% · ${fmt(need)} marks</small></span>
      <span class="q-status">${ok ? 'Qualified' : `${fmt(Math.round(gap * 100) / 100)} short`}</span>
    </li>`;
  }).join('');

  // Group by section code, keeping the order sections first appear in.
  const sections = new Map();
  for (const q of questions) {
    const key = q.section || 'Other';
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key).push(q);
  }
  $('sections').innerHTML = [...sections.entries()]
    .map(([name, qs]) => {
      const c = count(qs, 'correct');
      const w = count(qs, 'wrong');
      const pct = (100 * c) / qs.length;
      return `<div class="sec">
        <div class="sec-top"><span class="sec-name">${esc(name)}</span>
          <span class="sec-range">Q${qs[0].no}–${qs.at(-1).no}</span>
          <span class="sec-score">${fmt(c * plus - w * minus)}<small> / ${fmt(qs.length * plus)}</small></span></div>
        <div class="bar" role="img" aria-label="${c} of ${qs.length} correct"><span style="width:${pct}%"></span></div>
      </div>`;
    })
    .join('');
}

function renderRows() {
  const shown = filter === 'all' ? questions : questions.filter((q) => q.status === filter);
  $('rows').innerHTML = shown.length
    ? shown
        .map(
          (q) => `<tr class="r-${q.status}" id="q-${q.no}">
            <td class="num"><button type="button" class="q-open" data-no="${q.no}" aria-label="View question ${q.no}">${q.no}</button></td>
            <td class="code">${esc(q.id)}</td>
            <td>${q.selected ? `Option ${q.selected}` : '—'}</td>
            <td>${q.correct ? `Option ${q.correct}` : '—'}</td>
            <td><span class="pill pill-${q.status}">${STATUS_TEXT[q.status]}</span></td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="empty">No questions in this group.</td></tr>`;

  for (const btn of $('filters').children) {
    const f = btn.dataset.f;
    const n = f === 'all' ? questions.length : count(questions, f);
    btn.textContent = `${{ all: 'All', ...STATUS_TEXT }[f]} (${n})`;
    btn.setAttribute('aria-checked', String(f === filter));
  }
}

function renderCandidate(meta) {
  const fields = [
    ['Candidate', meta['Candidate Name']],
    ['Roll no.', meta['Roll No']],
    ['Subject', meta['Subject Name']],
    ['Exam date', meta['Exam Date and Time']],
  ].filter(([, v]) => v);
  $('candidate').innerHTML = fields
    .map(([k, v]) => `<div><span class="c-k">${k}</span><span class="c-v">${esc(v)}</span></div>`)
    .join('');
}

/* ---------- File handling ---------- */

async function handleFile(file) {
  if (!file) return;
  $('error').textContent = '';
  $('drop').classList.add('busy');
  $('drop-title').textContent = 'Reading your response sheet…';
  $('drop-sub').textContent = file.name;

  try {
    if (file.type && file.type !== 'application/pdf') throw new Error('That file is not a PDF. Choose the response sheet PDF.');
    const data = new Uint8Array(await file.arrayBuffer());
    const { task, doc } = await openPdf(await loadPdfjs(), data);
    let parsed;
    try {
      const { lines, pages } = await extractLines(doc);
      parsed = { ...parse(lines), pages };
    } catch (e) {
      task.destroy();
      throw e;
    }
    const { meta, questions: qs, pages } = parsed;
    if (!qs.length || qs.every((q) => q.correct == null)) task.destroy();
    if (!qs.length) {
      throw new Error('No questions were found in this PDF. Make sure it is the STET response sheet, not the admit card or result.');
    }
    if (qs.every((q) => q.correct == null)) {
      throw new Error('This sheet has no answer key yet. Try again after BSEB publishes the answer key.');
    }
    pdfTask?.destroy();
    pdfTask = task;
    viewer.setDocument(doc, pages);
    questions = qs;
    filter = 'all';
    renderCandidate(meta);
    renderScore();
    renderRows();
    drawMarkedGrid();
    $('detail').textContent = 'Tap any bubble to see the full question and its options.';
    $('results').hidden = false;
    $('drop-title').textContent = 'Choose a different PDF';
  } catch (err) {
    console.error(err);
    const msg = err?.name === 'PasswordException' ? 'This PDF is password protected. Download an unlocked copy and try again.'
      : err?.name === 'InvalidPDFException' ? 'This file could not be opened as a PDF. It may be damaged; download it again.'
      : err.message;
    $('error').textContent = msg;
    $('drop-title').textContent = 'Choose response sheet PDF';
  } finally {
    $('drop').classList.remove('busy');
    $('drop-sub').textContent = file.name;
    $('file').value = '';
  }
}

function reset() {
  pdfTask?.destroy();
  pdfTask = null;
  questions = [];
  $('results').hidden = true;
  $('error').textContent = '';
  $('detail').textContent = '';
  $('score-num').textContent = '—';
  $('score-of').textContent = `/ ${DEFAULT_COUNT}`;
  $('score-label').textContent = 'Your marks will appear here';
  $('drop-title').textContent = 'Choose response sheet PDF';
  $('drop-sub').textContent = 'or drop the file here';
  drawEmptyGrid();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('file').focus();
}

/* ---------- Events ---------- */

const drop = $('drop');
$('file').addEventListener('pointerdown', loadPdfjs, { once: true });
$('file').addEventListener('change', (e) => handleFile(e.target.files[0]));
['dragenter', 'dragover'].forEach((t) =>
  window.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }),
);
['dragleave', 'drop'].forEach((t) =>
  window.addEventListener(t, (e) => {
    e.preventDefault();
    if (t === 'dragleave' && e.relatedTarget) return;
    drop.classList.remove('over');
    if (t === 'drop') handleFile(e.dataTransfer?.files?.[0]);
  }),
);

$('grid').addEventListener('click', (e) => {
  const b = e.target.closest('button.b');
  if (b) openViewer(Number(b.dataset.no));
});

$('rows').addEventListener('click', (e) => {
  const row = e.target.closest('tr[id^="q-"]');
  if (row) openViewer(Number(row.id.slice(2)));
});

$('v-prev').addEventListener('click', () => step(-1));
$('v-next').addEventListener('click', () => step(1));
$('v-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // backdrop
dialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
});
dialog.addEventListener('close', () => {
  document.querySelector(`#q-${viewing.list[viewing.index]?.no} .q-open`)?.focus({ preventScroll: true });
});

$('plus').addEventListener('input', () => questions.length && renderScore());
$('minus').addEventListener('input', () => questions.length && renderScore());

$('filters').addEventListener('click', (e) => {
  const f = e.target.closest('button')?.dataset.f;
  if (!f) return;
  filter = f;
  renderRows();
});

$('again').addEventListener('click', reset);

drawEmptyGrid();
