// Runs the four steps in order: read, clean, tell, show.
import { parseFilings, MAX_CHARS } from './parse.js';
import { clean } from './clean.js';
import { tellStory } from './story.js';
import { renderStory, renderProblem } from './render.js';
import { samples } from './samples.js';

const main = document.getElementById('story');
const EXAMPLE = 'data/filings.json';

function put(nodes, title, hasStory) {
  main.replaceChildren(...nodes);
  main.removeAttribute('aria-busy');
  document.title = `${title.slice(0, 80)} | Company story`;
  document.querySelectorAll('[data-needs-story]').forEach((a) => { a.hidden = !hasStory; });
}

function show(text) {
  const parsed = parseFilings(text);
  if (!parsed.ok) return put(renderProblem(parsed, openExample), parsed.title, false);
  try {
    const data = clean(parsed);
    put(renderStory(data, tellStory(data)), data.company, true);
  } catch (error) {
    console.error(error);
    put(renderProblem({ title: 'Something went wrong on our side', help: 'We could open the file but could not build its story. Please try another file.' }, openExample), 'Problem', false);
  }
}

/** Shows a file the visitor chose, and moves them to the top to read it. */
function showChosen(text) {
  show(text);
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function openExample() {
  try {
    const response = await fetch(EXAMPLE, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    showChosen(await response.text());
  } catch (error) {
    console.error(error);
    put(renderProblem({ title: 'We could not load the filings', help: 'Check your internet connection, then try again.', action: 'Try again' }, openExample), 'Problem', false);
  }
}

document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => showChosen(samples[b.dataset.sample]())));
document.getElementById('own-form').addEventListener('submit', (e) => {
  e.preventDefault();
  showChosen(document.getElementById('paste').value);
});
document.getElementById('file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  showChosen(file.size > MAX_CHARS ? ' '.repeat(MAX_CHARS) + '{}' : await file.text());
  e.target.value = '';
});

const asked = new URLSearchParams(location.search).get('sample');
if (Object.hasOwn(samples, asked ?? '')) show(samples[asked]());
else openExample();
