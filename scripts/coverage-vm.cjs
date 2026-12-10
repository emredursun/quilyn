// Preloaded by `npm run coverage`. Tests run the browser files through `vm`, which hides
// them from V8 coverage unless the script carries its real file name. This names a script
// only when its text is exactly a file's current text, so line numbers are always right;
// patched or sliced sources are left uncounted (coverage is never overstated).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const files = new Map();
for (const file of [
  ...fs.readdirSync(path.join(root, 'core/js')).map((name) => path.join(root, 'core/js', name)),
  path.join(root, 'sw.js'),
])
  files.set(fs.readFileSync(file, 'utf8'), file);

const withName = (code, options) => {
  const filename = files.get(String(code));
  if (!filename) return options;
  return typeof options === 'object' ? { ...options, filename } : { filename };
};
for (const name of ['runInNewContext', 'runInThisContext']) {
  const original = vm[name];
  vm[name] =
    name === 'runInThisContext'
      ? (code, options) => original(code, withName(code, options))
      : (code, context, options) => original(code, context, withName(code, options));
}
const runInContext = vm.runInContext;
vm.runInContext = (code, context, options) => runInContext(code, context, withName(code, options));
