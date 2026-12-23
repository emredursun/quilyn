(function (global) {
  'use strict';
  /**
   * @param {unknown} value
   */
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return /** @type {Record<string, string>} */ ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c];
    });
  }
  /**
   * @param {string} name
   */
  function icon(name) {
    return '<svg class="i" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  /**
   * @param {string} href
   * @param {string} label
   * @param {string} name
   */
  function link(href, label, name) {
    return '<a href="' + esc(href) + '">' + icon(name) + '<span>' + label + '</span>' + icon('chevron-right') + '</a>';
  }
  /** @param {QlHomeData} d @param {number} number @param {boolean} complete */
  function summit(d, number, complete) {
    if (!d.next) return '';
    const prefix = '#' + d.track.trackId + '/' + d.next.id + '/';
    const name = d.track.trackName.replace(/^Pega Certified /, 'Pega / ').replace(/^(Tricentis|ISTQB) /, '$1 / ');
    const labels = ['Study guide', 'Exam pitfalls', 'Practice quiz'];
    const actions = [
      complete ? 'Revisit lesson' : d.resuming ? 'Continue lesson' : 'Start lesson',
      'Explore pitfalls',
      'Start practice',
    ];
    const hints = [d.resuming ? 'In progress' : complete ? 'Revisit' : 'Start here', 'Common traps', 'Check your work'];
    const titles = [
      'Start your<br><em>next lesson</em>',
      'Watch for<br><em>pitfalls</em>',
      'Put it into<br><em>practice</em>',
    ];
    const links = ['guide', 'pitfalls', 'quiz'].map((tab) => esc(prefix + tab));
    const trail =
      '<svg class="qh-trail" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path fill="none" stroke="#ffefd7" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-dasharray="3.5 5" d="M825 584 C779 650 764 483 720 488 S709 436 712 409 C720 367 796 380 763 305 S802 218 808 124"/></svg>';
    const flag =
      '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 22V4c6-6 10 5 16-1v12c-6 6-10-5-16 1"/></svg>';
    const summitIcon =
      '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M1 21 8 3l5 8 4-6 6 16Z"/></svg>';
    const arrow = '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
    const markers = labels
      .map(
        (label, i) =>
          '<button type="button" class="qh-pin" aria-label="Show ' +
          esc(label) +
          '" aria-pressed="' +
          (i === 0) +
          '"><span></span></button>',
      )
      .join('');
    const panels = titles
      .map(
        (title, i) =>
          '<div class="qh-panel"' +
          (i === 0 ? '' : ' hidden') +
          '><h1>' +
          title +
          '<span>.</span></h1><a class="qh-call" href="' +
          links[i] +
          '">' +
          esc(actions[i]) +
          arrow +
          '</a></div>',
      )
      .join('');
    const stations = labels
      .map(
        (label, i) =>
          '<a class="qh-station" href="' +
          links[i] +
          '"' +
          (i === 0 ? ' aria-current="step"' : '') +
          '><span class="qh-beacon">' +
          [icon('book'), icon('alert'), flag][i] +
          '</span><span><strong>' +
          esc(label) +
          '</strong><small>' +
          esc(hints[i]) +
          '</small></span></a>',
      )
      .join('<span class="qh-dashes"></span>');
    const contours = Array.from(
      { length: 24 },
      (_, i) => '<use href="#qh-ring" transform="scale(' + (1 + i * 0.48) + ')"/>',
    ).join('');
    return (
      '<quilyn-summit data-file="' +
      esc(d.next.file || '') +
      '"><div class="qh-panorama"><div class="qh-scene">' +
      trail +
      markers +
      '</div>' +
      '<div class="qh-copy"><a class="qh-track" href="#shelf" title="My library">' +
      summitIcon +
      esc(name) +
      '</a><div aria-live="polite">' +
      panels +
      '</div></div></div>' +
      '<section class="qh-camp"><svg aria-hidden="true" class="qh-contours" width="510" height="320"><defs><path vector-effect="non-scaling-stroke" id="qh-ring" d="M0 -16 Q8 -17 13 -10 T21 0 T10 12 T-4 16 T-17 9 T-21 -2 T-10 -12 T0 -16Z"/></defs><g transform="translate(440 310) rotate(-27)" fill="none" stroke="#9bbaca">' +
      contours +
      '</g></svg>' +
      '<div class="qh-camp-title"><h2>Today’s route</h2><button type="button" title="View all modules">Module ' +
      number +
      ' of ' +
      d.track.modules.length +
      icon('chevron-right') +
      '</button></div><div class="qh-route">' +
      stations +
      '</div></section></quilyn-summit>'
    );
  }

  if (global.customElements)
    global.customElements.define(
      'quilyn-summit',
      class extends HTMLElement {
        connectedCallback() {
          const pins = this.querySelectorAll('.qh-pin');
          const panels = this.querySelectorAll('.qh-panel');
          const stations = this.querySelectorAll('.qh-station');
          pins.forEach((pin, index) =>
            pin.addEventListener('click', () => {
              pins.forEach((el, i) => el.setAttribute('aria-pressed', String(i === index)));
              panels.forEach((el, i) => el.toggleAttribute('hidden', i !== index));
              stations.forEach((el, i) =>
                i === index ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current'),
              );
            }),
          );
          this.querySelector('.qh-camp-title button')?.addEventListener('click', () => {
            const heading = /** @type {HTMLElement|null} */ (
              document.querySelector('#paContent .quilyn-section-title')
            );
            if (!heading) return;
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'start' });
          });
          // Reuse the lesson request on entry. Offline, the links remain fully navigable even without metadata.
          if (this.dataset.file)
            global.QuilynRuntime.json(this.dataset.file)
              .then(
                (
                  /** @type {{examPitfalls?: unknown[], practiceQuiz?: unknown[],studyGuide?: {sectionTitle:string}[]}} */ data,
                ) => {
                  if (!this.isConnected) return;
                  const counts = [data.examPitfalls?.length, data.practiceQuiz?.length];
                  counts.forEach((count, i) => {
                    if (!count) {
                      const pin = /** @type {HTMLButtonElement} */ (pins[i + 1]);
                      if (pin.getAttribute('aria-pressed') === 'true') {
                        const first = /** @type {HTMLButtonElement} */ (pins[0]);
                        first.click();
                        if (document.activeElement === pin) first.focus();
                      }
                      pin.hidden = true;
                      stations[i + 1].setAttribute('hidden', '');
                      stations[i + 1].previousElementSibling?.setAttribute('hidden', '');
                      return;
                    }
                    const caption = stations[i + 1].querySelector('small');
                    if (caption && count)
                      caption.textContent = count + ' ' + (i ? 'question' : 'common trap') + (count === 1 ? '' : 's');
                  });
                  const topic = data.studyGuide?.[0]?.sectionTitle;
                  const heading = panels[0].querySelector('h1');
                  if (topic && heading && /^[^<>]{1,15} [^ <>]{1,12}$/.test(topic)) {
                    const words = topic.split(' ');
                    const last = words.pop();
                    heading.innerHTML =
                      esc(words.join(' ')) + (words.length ? '<br>' : '') + '<em>' + esc(last) + '</em><span>.</span>';
                  }
                },
              )
              .catch(() => {
                /* The lesson view offers recovery on navigation. */
              });
        }
      },
    );
  /**
   * @param {QlHomeData} d
   */
  function render(d) {
    var pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
    var complete = d.total > 0 && d.done === d.total;
    var number = d.next
      ? d.track.modules.findIndex(function (m) {
          return m.id === /** @type {QlModule} */ (d.next).id;
        }) + 1
      : 0;
    return (
      summit(d, number, complete) +
      '<header class="qh-heading"><h2>' +
      esc(d.track.trackName) +
      '</h2></header>' +
      '<section class="qh-dashboard" aria-label="Your next steps"><article class="qh-next"><div class="qh-label">' +
      icon('book') +
      '<span>' +
      (complete ? 'KEEP YOUR KNOWLEDGE FRESH' : d.resuming ? 'PICK UP WHERE YOU LEFT OFF' : 'YOUR NEXT STEP') +
      '</span></div>' +
      '<h3>' +
      (d.next ? esc(d.next.name) : 'New learning is on the way') +
      '</h3><p>' +
      (d.next
        ? 'Module ' +
          number +
          ' · ' +
          (complete
            ? 'Revisit a mastered module.'
            : d.returning
              ? 'Continue with this module.'
              : 'Start with the study guide.')
        : 'Explore your study tools while more modules are prepared.') +
      '</p><div class="qh-next-actions">' +
      (d.next
        ? '<a class="pa-btn primary" href="#' +
          esc(d.track.trackId) +
          '/' +
          esc(d.next.id) +
          '">' +
          (complete ? 'Revisit module' : d.returning ? 'Continue learning' : 'Start learning') +
          icon('chevron-right') +
          '</a>'
        : '') +
      '<a class="qh-text-link" href="#plan">View study plan ' +
      icon('chevron-right') +
      '</a></div></article>' +
      '<article class="qh-review"><div class="qh-label">' +
      icon('repeat') +
      '<span>SMART REVIEW</span></div><h3>' +
      d.due +
      ' <span>cards due today</span></h3><p>' +
      (d.due
        ? 'Review the cards scheduled for today.'
        : 'No scheduled cards due. Explore new cards at your own pace.') +
      '</p><a class="pa-btn" href="#review">' +
      (d.due ? 'Start review' : 'Explore review') +
      icon('chevron-right') +
      '</a></article>' +
      '<article class="qh-progress"><div class="qh-progress-head"><h3>Track progress</h3><strong>' +
      pct +
      '%</strong></div><progress max="100" value="' +
      pct +
      '" aria-label="Modules mastered">' +
      pct +
      '%</progress><p><strong>' +
      d.done +
      ' of ' +
      d.total +
      '</strong> available modules mastered <span>· 70%+ quiz score</span></p>' +
      (d.track.trackId === 'PSSA' ? '<p>Applied review also requires a correct answer in every exam domain.</p>' : '') +
      (d.total < (d.track.plannedModuleCount || d.track.modules.length)
        ? '<p>' +
          d.total +
          ' of ' +
          (d.track.plannedModuleCount || d.track.modules.length) +
          ' planned modules available</p>'
        : '') +
      '<a class="qh-mock" href="#mock"><span>' +
      icon('clipboard') +
      '<span>Mock exams<small>' +
      (d.scores.length
        ? 'Best practice result: ' + Math.max.apply(null, d.scores) + '%'
        : 'Your first practice exam awaits') +
      '</small></span></span>' +
      icon('chevron-right') +
      '</a></article></section>' +
      '<nav class="qh-tools" aria-label="Learning tools"><section><h3>Plan & practice</h3><div>' +
      link('#plan', 'Study plan', 'calendar') +
      link('#plan/bookmarks', 'Bookmarks', 'bookmark') +
      link('#mistakes', 'Mistakes notebook', 'target') +
      '</div></section><section><h3>Records & resources</h3><div>' +
      link('#history', 'Attempt history', 'trending-up') +
      link('#library', 'Learning library', 'book') +
      link('learn/', 'Reading guides', 'book') +
      link('#updates', 'What’s new', 'zap') +
      '</div></section></nav>'
    );
  }
  global.QuilynHome = { render: render };
})(window);
