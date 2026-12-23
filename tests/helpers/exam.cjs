const assert = require('node:assert/strict');

const trackRoutes = {
  assessment: (track, area, suffix) =>
    '#' + ['track', encodeURIComponent(track), area, suffix].filter(Boolean).join('/'),
};

async function chooseExam(app, index = 0) {
  const card = await app.waitFor(() => app.$$('.examcard')[index], 'the practice set');
  assert.equal(app.$('#mv-catalogue').hidden, false);
  app.click(card);
  await app.waitFor(() => app.$('#mv-setup:not([hidden])'), 'the selected exam setup');
  assert.equal(
    app.window.location.hash,
    '#track/' + app.window.history.state.quilynTrack + '/mock/sets/' + (index + 1),
  );
  assert.equal(app.$('#mv-exam').classList.contains('v-hide'), true, 'selecting a set leaves the timer off');
}

async function startExam(app, options = {}) {
  const { index, mode = 'practice', duration } = options;
  await chooseExam(app, index);
  if (mode === 'simulation') app.click('#mv-simulation');
  if (duration) app.change('#mv-duration', String(duration));
  app.click('#mv-start');
  await app.waitFor(() => app.$('#mv-exam:not(.v-hide)'), 'the exam screen');
}

module.exports = { chooseExam, startExam, trackRoutes };
