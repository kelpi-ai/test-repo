const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

function createClassList() {
  const classes = new Set();
  return {
    add(...names) {
      names.forEach((name) => classes.add(name));
    },
    remove(...names) {
      names.forEach((name) => classes.delete(name));
    },
    contains(name) {
      return classes.has(name);
    },
    toArray() {
      return [...classes];
    },
  };
}

function createElement(id) {
  return {
    id,
    value: '',
    textContent: '',
    style: { display: 'none' },
    classList: createClassList(),
  };
}

test('payment flow advances from step 4 to step 5 without error', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.lastIndexOf('<script>');
  const end = html.lastIndexOf('</script>');
  const script = start >= 0 && end > start ? html.slice(start + '<script>'.length, end) : null;

  assert.ok(script, 'expected inline wizard script');

  const elements = new Map();
  for (let i = 1; i <= 5; i++) {
    elements.set(`step-${i}`, createElement(`step-${i}`));
    elements.set(`dot-${i}`, createElement(`dot-${i}`));
  }
  elements.get('step-1').classList.add('active');
  elements.get('dot-1').classList.add('active');
  elements.set('name', createElement('name'));
  elements.set('email', createElement('email'));
  elements.set('color', createElement('color'));
  elements.set('card', createElement('card'));
  elements.set('error-box', createElement('error-box'));
  elements.set('error-message', createElement('error-message'));

  const sentryCalls = [];
  const document = {
    getElementById(id) {
      const el = elements.get(id);
      if (!el) throw new Error(`missing element: ${id}`);
      return el;
    },
  };

  const context = {
    document,
    Sentry: {
      addBreadcrumb(entry) {
        sentryCalls.push({ type: 'breadcrumb', entry });
      },
      captureException(error, data) {
        sentryCalls.push({ type: 'captureException', error: error.message, data });
      },
    },
  };

  vm.createContext(context);
  vm.runInContext(script, context);

  context.goTo(2);
  context.document.getElementById('name').value = 'Ada Lovelace';
  context.goTo(3);
  context.document.getElementById('email').value = 'ada@example.com';
  context.goTo(4);
  context.document.getElementById('card').value = '4242424242424242';
  context.goTo(5);

  assert.equal(elements.get('step-5').classList.contains('active'), true);
  assert.equal(elements.get('step-4').classList.contains('active'), false);
  assert.equal(elements.get('error-box').style.display, 'none');
  assert.equal(elements.get('error-message').textContent, '');
  assert.equal(
    sentryCalls.some((call) => call.type === 'captureException'),
    false,
    'payment step should not capture a payment-processing exception'
  );
});
