// gel:no-site-chrome draws a visitor's own site
import { pageLangAttr } from './lang.js';

// A model often writes the right answer first in every question, so always pressing the first button won the quiz. When all sit in one
// place, each swaps with another one. Two choices ("True", "False") and "all of the above" keep their order.
const FIXED = /\b(?:above|both|neither)\b/i;
const spread = (questions) => {
  if (questions.length < 3 || new Set(questions.map((q) => q.correctIndex)).size > 1) return questions;
  return questions.map((q, i) => {
    if (q.choices.length < 3 || q.choices.some((c) => FIXED.test(c))) return q;
    const to = (i * 3 + 2) % q.choices.length, choices = [...q.choices];
    [choices[q.correctIndex], choices[to]] = [choices[to], choices[q.correctIndex]];
    return { ...q, choices, correctIndex: to };
  });
};

export function cleanQuestions(raw, cleanText) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 20) return null;
  const questions = [];
  for (const question of raw) {
    const prompt = cleanText(question?.prompt, 240);
    const { choices, correctIndex } = question ?? {};
    if (!prompt || !Array.isArray(choices) || choices.length < 2 || choices.length > 6 ||
        !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= choices.length) return null;
    const labels = Array.from(choices, (choice) => cleanText(choice, 120));
    if (labels.some((label) => !label) || new Set(labels).size !== labels.length) return null;
    questions.push({ prompt, choices: labels, correctIndex });
  }
  return spread(questions);
}

export function renderQuiz(site, lang, esc, colour = '') {
  const questions = esc(JSON.stringify(site.questions));
  return `<!doctype html>
<html ${pageLangAttr(lang)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(site.title)}</title>
<style>
:root{color-scheme:light dark;font-family:system-ui,sans-serif}
body{margin:0;padding:2rem 1rem}
main{max-width:40rem;margin:auto}
#quiz-choices{display:grid;gap:.75rem}
button{font:inherit;padding:.75rem;text-align:start;cursor:pointer}
button:disabled{cursor:default}
.right,.wrong{color:CanvasText;outline:3px solid #1a7f37}.wrong{outline-color:#cf222e}.right::after{content:" ✓"}.wrong::after{content:" ✗"}
#quiz-feedback{min-height:1.5em}
${colour ? `h1{border-bottom:6px solid ${colour}}button{border:2px solid ${colour}}` : ''}
</style></head><body>
<main id="quiz" data-questions="${questions}">
<h1>${esc(site.title)}</h1>${site.tagline ? `<p>${esc(site.tagline)}</p>` : ''}
<p id="quiz-progress"></p>
<h2 id="quiz-question" tabindex="-1"></h2>
<div id="quiz-choices"></div>
<p id="quiz-feedback" role="status"></p>
<p id="quiz-score"></p>
<button type="button" id="quiz-restart" hidden>Restart Quiz</button>
</main>
<script>
const questions = JSON.parse(document.getElementById('quiz').dataset.questions);
const question = document.getElementById('quiz-question');
const choices = document.getElementById('quiz-choices');
const progress = document.getElementById('quiz-progress');
const feedback = document.getElementById('quiz-feedback');
const scoreLabel = document.getElementById('quiz-score');
const restart = document.getElementById('quiz-restart');

let current = 0;
let score = 0;
let pending = null;

function updateScore() {
  scoreLabel.textContent = 'Score: ' + score + '/' + questions.length;
}

function render(focus = false) {
  choices.replaceChildren();
  feedback.textContent = '';
  updateScore();

  const item = questions[current];
  if (!item) {
    progress.textContent = '';
    question.textContent = 'Quiz complete';
    restart.hidden = false;
    restart.focus();
    return;
  }

  restart.hidden = true;
  progress.textContent = 'Question ' + (current + 1) + ' of ' + questions.length;
  question.textContent = item.prompt;
  for (const [index, label] of item.choices.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.choice = index;
    button.textContent = label;
    button.addEventListener('click', () => {
      if (choices.contains(button)) answer(index, item);
    });
    choices.append(button);
  }
  if (focus) question.focus();
}

function answer(index, item) {
  if (pending !== null || questions[current] !== item) return;
  for (const button of choices.children) button.disabled = true;

  const correct = index === item.correctIndex;
  choices.children[item.correctIndex].classList.add('right');
  if (!correct) choices.children[index].classList.add('wrong');
  if (correct) score++;
  feedback.textContent = correct ? 'Correct!' : 'Incorrect. Correct answer: ' + item.choices[item.correctIndex];
  updateScore();

  pending = setTimeout(() => {
    pending = null;
    current++;
    render(true);
  }, correct ? 800 : 2500); // a wrong pick leaves time to read the right answer
}

restart.addEventListener('click', () => {
  clearTimeout(pending);
  pending = null;
  current = 0;
  score = 0;
  render(true);
});

render();
</script></body></html>`;
}
