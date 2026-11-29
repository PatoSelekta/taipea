// Checks that the window's English and Spanish strings have the same keys.
//   node tests/ui_strings.js
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/../src/ui/app.html', 'utf8');
const m = html.match(/var L=(\{[\s\S]*?\}\});/);
if (!m) { console.log('FAIL: strings table not found'); process.exit(1); }
const L = eval('(' + m[1] + ')');
let fail = 0;
for (const [a, b] of [['en', 'es'], ['es', 'en']])
  for (const k of Object.keys(L[a])) if (!(k in L[b])) { console.log(`FAIL: ${b} is missing "${k}"`); fail++; }
for (const k of Object.keys(L.en)) {
  const n = s => (s.match(/%s/g) || []).length;
  if (k in L.es && n(L.en[k]) !== n(L.es[k])) { console.log(`FAIL: placeholders differ for "${k}"`); fail++; }
}
// every t('key') used in the page must exist
for (const [, k] of html.matchAll(/\bt\('([A-Za-z]+)'/g)) if (!(k in L.en)) { console.log(`FAIL: unknown key "${k}"`); fail++; }
console.log(`${Object.keys(L.en).length} keys per language, ${fail} problems`);

// insertDictation: paste a finished dictation back into the focused app field
const insAt = html.indexOf('function insertDictation');
const insEnd = html.indexOf("document.getElementById('grip')", insAt);
if (insAt < 0 || insEnd < 0) { console.log('FAIL: insertDictation not found'); process.exit(1); }
const insertDictation = new Function('document', 'Event', html.slice(insAt, insEnd) + '\nreturn insertDictation;');
function fieldDom() {
  const els = {};
  let active = null;
  const document = {
    getElementById(id) { return els[id] || null; },
    get activeElement() { return active; },
    _setActive(el) { active = el; },
  };
  function el(tag, props) {
    const node = {
      tagName: tag,
      id: props.id || '',
      type: props.type || '',
      value: props.value,
      isContentEditable: !!props.editable,
      selectionStart: props.selectionStart,
      selectionEnd: props.selectionEnd,
      dataset: {},
      events: [],
      focus() { active = node; },
      setSelectionRange(a, b) { node.selectionStart = a; node.selectionEnd = b; },
      dispatchEvent(ev) { node.events.push(ev.type); },
    };
    if (props.id) els[props.id] = node;
    if (props.active) active = node;
    return node;
  }
  return { document, el };
}
function checkInsert(name, cond) {
  if (!cond) { console.log('FAIL: ' + name); fail++; }
}
{
  const { document, el } = fieldDom();
  const box = el('INPUT', { id: 'w_h_0', value: 'abcdef', selectionStart: 0, selectionEnd: 0 });
  const insert = insertDictation(document, Event);
  const r = insert({ text: 'XY', field: { id: 'w_h_0', start: 2, end: 4 } });
  checkInsert('inserts at the saved caret', r === 'ok' && box.value === 'abXYef' && box.selectionStart === 4 && box.selectionEnd === 4);
  checkInsert('marks the field dirty and fires input', box.dataset.dirty === 1 && box.events[0] === 'input');
  const { document: d2, el: el2 } = fieldDom();
  const area = el2('TEXTAREA', { id: 'sq', value: 'hi', selectionStart: 2, selectionEnd: 2, active: true });
  checkInsert('falls back to the focused textarea', insertDictation(d2, Event)({ text: '!' }) === 'ok' && area.value === 'hi!');
  const { document: d3, el: el3 } = fieldDom();
  el3('BUTTON', { id: 'go', type: 'button', value: 'Go', active: true });
  checkInsert('ignores a focused button', insertDictation(d3, Event)({ text: 'nope' }) === 'no-field');
  const { document: d4, el: el4 } = fieldDom();
  el4('DIV', { id: 'note', editable: true, active: true });
  checkInsert('contentEditable without a value is no-value', insertDictation(d4, Event)({ text: 'x', field: { id: 'note' } }) === 'no-value');
  const { document: d5 } = fieldDom();
  checkInsert('nothing focused is no-field', insertDictation(d5, Event)({}) === 'no-field');
  const { document: d6, el: el6 } = fieldDom();
  const box2 = el6('INPUT', { id: 'w_r_0', value: 'zzzz', active: true });
  checkInsert('negative caret is clamped', insertDictation(d6, Event)({ text: 'Q', field: { id: 'w_r_0', start: -3, end: -1 } }) === 'ok' && box2.value === 'Qzzzz');
}
if (fail) console.log(fail + ' insertDictation problems');
process.exit(fail ? 1 : 0);
