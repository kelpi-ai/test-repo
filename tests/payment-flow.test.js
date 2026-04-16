const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

assert.ok(
  !html.includes('if (currentStep === 4 && step === 5)'),
  'step 4 should not force a payment error when advancing to step 5'
);

assert.ok(
  !html.includes("PaymentProcessingError: upstream payment gateway returned status 500"),
  'payment flow should not hard-code an upstream gateway failure'
);
