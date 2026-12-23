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
  /** @param {QlHomeData} d @param {number} number @param {boolean} complete */
  function summit(d, number, complete) {
    if (!d.next) return '';
    const position = d.resuming
      ? global.QuilynStudy?.read()?.tracks[d.track.trackId]?.positions?.[d.next.id]
      : undefined;
    const currentTab = position?.tab || 'guide';
    const prefix = '#' + d.track.trackId + '/' + d.next.id + '/';
    const name =
      d.trackLabel || d.track.trackName.replace(/^Pega Certified /, 'Pega / ').replace(/^(Tricentis|ISTQB) /, '$1 / ');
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
    if (currentTab === 'quiz' || currentTab === 'pitfalls' || currentTab === 'recap') {
      actions[0] = { quiz: 'Continue quiz', pitfalls: 'Continue pitfalls', recap: 'Continue recap' }[currentTab];
      titles[0] = 'Continue<br><em>' + { quiz: 'practice', pitfalls: 'pitfalls', recap: 'recap' }[currentTab] + '</em>';
    }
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
          (i === 0 && d.resuming ? esc(prefix + 'resume') : links[i]) +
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
      '<quilyn-summit data-tab="' +
      esc(currentTab) +
      '" data-section="' +
      esc(position?.section || '') +
      '" data-file="' +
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
      '<div class="qh-camp-title"><h2>Today’s route</h2><a href="#modules/' +
      esc(d.track.trackId) +
      '">All modules ' +
      icon('arrow-right') +
      '</a></div><a class="chapter-caption" href="' +
      esc(prefix) +
      'overview">Module ' +
      number +
      ' · ' +
      esc(d.next.name) +
      icon('chevron-right') +
      '</a><div class="qh-route">' +
      stations +
      '</div></section></quilyn-summit>'
    );
  }

  if (global.customElements)
    global.customElements.define(
      'quilyn-summit',
      class extends HTMLElement {
        connectedCallback() {
          const pins = /** @type {NodeListOf<HTMLButtonElement>} */ (this.querySelectorAll('.qh-pin'));
          const panels = this.querySelectorAll('.qh-panel');
          const stations = /** @type {NodeListOf<HTMLAnchorElement>} */ (this.querySelectorAll('.qh-station'));
          pins.forEach((pin, index) =>
            pin.addEventListener('click', () => {
              pins.forEach((el, i) => el.setAttribute('aria-pressed', String(i === index)));
              panels.forEach((el, i) => el.toggleAttribute('hidden', i !== index));
              stations.forEach((el, i) =>
                i === index ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current'),
              );
            }),
          );
          if (this.dataset.tab === 'quiz' || this.dataset.tab === 'pitfalls') {
            const active = this.dataset.tab === 'quiz' ? 2 : 1;
            const activeLink = panels[active].querySelector('a');
            const guideLink = panels[0].querySelector('a');
            const guideTitle = panels[0].querySelector('h1');
            if (activeLink)
              activeLink.textContent = this.dataset.tab === 'quiz' ? 'Continue quiz' : 'Continue pitfalls';
            if (guideLink) {
              guideLink.href = stations[0].href;
              guideLink.textContent = 'Read study guide';
            }
            if (guideTitle) guideTitle.innerHTML = 'Read the<br><em>study guide</em><span>.</span>';
            pins[active].click();
          }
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
                  const topic =
                    this.dataset.tab === 'guide' ? this.dataset.section || data.studyGuide?.[0]?.sectionTitle : null;
                  const heading = panels[0].querySelector('h1');
                  if (this.dataset.section && heading && topic && topic.length > 28) {
                    heading.innerHTML = 'Continue<br><em>reading</em><span>.</span>';
                    const caption = stations[0].querySelector('small');
                    if (caption) caption.textContent = 'Saved topic';
                  }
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
    var complete = d.total > 0 && d.done === d.total;
    var number = d.next
      ? d.track.modules.findIndex(function (m) {
          return m.id === /** @type {QlModule} */ (d.next).id;
        }) + 1
      : 0;
    return (
      summit(d, number, complete) ||
      '<p class="pa-empty">No lessons available yet. <a href="#shelf">Choose another track</a></p>'
    );
  }
  global.QuilynHome = { render: render };
})(window);
