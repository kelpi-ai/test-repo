import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';

function createClassList() {
  const classes = new Set();
  return {
    add(...names) {
      for (const name of names) classes.add(name);
    },
    remove(...names) {
      for (const name of names) classes.delete(name);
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
    classList: createClassList(),
    style: {},
    value: '',
    textContent: '',
  };
}

function loadWizard() {
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2, 'expected inline wizard script');
  const scriptSource = scripts[scripts.length - 1][1];

  const elements = new Map();
  const ids = [
    'step-1', 'step-2', 'step-3', 'step-4', 'step-5',
    'dot-1', 'dot-2', 'dot-3', 'dot-4', 'dot-5',
    'error-box', 'error-message', 'name', 'email', 'color', 'card',
  ];
  for (const id of ids) elements.set(id, createElement(id));
  elements.get('step-1').classList.add('active');
  elements.get('dot-1').classList.add('active');

  const sentryCalls = { breadcrumbs: [], exceptions: [] };
  const context = {
    document: {
      getElementById(id) {
        const element = elements.get(id);
        if (!element) throw new Error(`missing element: ${id}`);
        return element;
      },
    },
    Sentry: {
      addBreadcrumb(value) {
        sentryCalls.breadcrumbs.push(value);
      },
      captureException(error, details) {
        sentryCalls.exceptions.push({ error, details });
      },
    },
    location: {
      reload() {
        sentryCalls.reloaded = true;
      },
    },
  };

  vm.runInNewContext(scriptSource, context, { filename: 'index.html' });
  return { context, elements, sentryCalls };
}

test('advancing from payment step to completion does not surface a payment error', () => {
  const { context, elements, sentryCalls } = loadWizard();

  context.document.getElementById('name').value = 'Ada Lovelace';
  context.document.getElementById('email').value = 'ada@example.com';
  context.document.getElementById('color').value = 'blue';
  context.document.getElementById('card').value = '4242424242424242';

  context.goTo(2);
  context.goTo(3);
  context.goTo(4);
  context.goTo(5);

  assert.equal(elements.get('step-5').classList.contains('active'), true);
  assert.equal(elements.get('error-box').style.display ?? '', '');
  assert.equal(sentryCalls.exceptions.length, 0);
});
