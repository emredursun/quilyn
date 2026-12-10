// Helpers for tests that patch or slice application source text.
// Anchors are regular expressions so formatting changes do not matter, and a
// missing anchor fails loudly instead of leaving the source untouched.
const assert = require('node:assert/strict');

function inject(source, anchor, replacement) {
  assert.match(source, anchor, `Test hook anchor not found: ${anchor}`);
  return source.replace(anchor, () => replacement);
}

function between(source, startAnchor, endAnchor) {
  const start = source.search(startAnchor);
  assert.ok(start >= 0, `Source anchor not found: ${startAnchor}`);
  const length = source.slice(start).search(endAnchor);
  assert.ok(length > 0, `Source anchor not found after ${startAnchor}: ${endAnchor}`);
  return source.slice(start, start + length);
}

module.exports = { inject, between };
