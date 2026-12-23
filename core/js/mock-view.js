/* =====================================================================
   mock-view.js — Mock Exam view module
   Exposes <pega-mock-view> custom element.
   Never touches engine.js, quiz-engine.js, or data/*.
   ===================================================================== */
(function (global) {
  'use strict';

  var PASS = 0.65,
    TIME_MIN = 90,
    BASE_TIME = 90,
    chosenTime = 90;
  /** @type {ExamTrack | null | undefined} */
  var revisionTrack = null;
  /**
   * @param {ExamTrack | null | undefined} track
   */
  function configureExam(track) {
    revisionTrack = track;
    var spec = (track && track.exam) || /** @type {NonNullable<ExamTrack['exam']>} */ ({});
    PASS = (spec.passPercent || 65) / 100;
    chosenTime = BASE_TIME = TIME_MIN = spec.timeMinutes || 90;
  }
  /**
   * @param {string} name
   * @param {number} count
   */
  function practiceLabel(name, count) {
    return count < 40 ? 'Mini Practice ' + name.replace(/^Mock Exam\s*/, '') : name;
  }
  /**
   * @param {number} count
   */
  function practiceMinutes(count) {
    return count < 40 ? Math.max(5, count * 2) : chosenTime;
  }
  var externalConflict = false;
  /** @type {Record<string, ExamMockQuestion[]>} */
  var EXAMS = {};
  /** @type {((e: Event) => void) | null} */
  var dismissActions = null;
  function closeActions() {
    var toggle = q('actionToggle');
    if (!toggle) return;
    toggle.setAttribute('aria-expanded', 'false');
    /** @type {HTMLElement} */ (q('examBar')).classList.remove('actions-open');
  }

  /* Engine state */
  /** @type {number | null} */
  var timerId = null;
  /** @type {string | null} name of the running exam */
  var current = null;
  /** @type {number[][]} */
  var answers = []; // array of arrays — selected option indices per question
  /** @type {boolean[]} */
  var checked = []; // bool per question — true after "Check Answer" clicked
  var remaining = 0;
  var deadline = 0;
  var paused = false;
  var examFinished = false;
  /** @type {HTMLElement | null} */
  var _root = null;
  /** @type {string | null | undefined} */
  var mountedTrack = null;
  var examMode = 'practice',
    /** @type {string | null} */
    attemptId = null,
    /** @type {string | null} */
    startedAt = null,
    simulationEnd = 0,
    bankVersion = '',
    /** @type {boolean[]} */
    flags = [],
    /** @type {(QlNavigationControls & { config: QlExamConfig }) | null} */
    examNav = null;
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  /**
   * @param {unknown} t
   */
  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  /**
   * @param {string} id without the `mv-` prefix
   * @returns {HTMLElement | null}
   */
  function q(id) {
    return _root ? _root.querySelector('#mv-' + id) : null;
  }

  function getTrack() {
    if (mountedTrack) return mountedTrack;
    const route = global.QuilynAssessmentRoute;
    return (route?.area === 'mock' && route.trackId) || global.PegaStore?.state.activeTrack || 'PSA';
  }
  /** @param {string} [suffix] */
  function mockHref(suffix) {
    return global.QuilynRoutes.assessment(getTrack(), 'mock', suffix);
  }
  /**
   * @returns {Record<string, number>} best percentage per exam name
   */
  function loadScores() {
    if (!global.PegaStore) return {};
    var track = getTrack();
    if (!global.PegaStore.state.tracks[track]) global.PegaStore.state.tracks[track] = { mock: {} };
    if (!global.PegaStore.state.tracks[track].mock) global.PegaStore.state.tracks[track].mock = {};
    return /** @type {Record<string, number>} */ (global.PegaStore.state.tracks[track].mock);
  }
  /**
   * @param {string} name
   * @param {number} pct
   */
  function saveScore(name, pct) {
    if (global.PegaStore) {
      var track = getTrack();
      if (!global.PegaStore.state.tracks[track]) global.PegaStore.state.tracks[track] = { mock: {} };
      if (!global.PegaStore.state.tracks[track].mock) global.PegaStore.state.tracks[track].mock = {};
      global.QuilynProgress.activity('mock', track, name);
      /** @type {Record<string, number>} */ (global.PegaStore.state.tracks[track].mock)[name] = Math.max(
        /** @type {Record<string, number>} */ (global.PegaStore.state.tracks[track].mock)[name] || 0,
        pct,
      );
    }
  }

  /* LocalStorage persistence */
  /**
   * @param {string} [name] defaults to the running exam
   */
  function stateKey(name) {
    return 'pegaMock_' + getTrack() + '_' + (name || current);
  }
  function saveState() {
    if (!current || examFinished || externalConflict) return false;
    try {
      /** @type {ExamSavedMock} */
      var value = {
        name: /** @type {string} */ (current),
        optionOrderVersion: 1,
        answers: answers,
        checked: checked,
        remaining: remaining,
        durationMinutes: TIME_MIN,
      };
      if (attemptId)
        Object.assign(value, {
          mode: examMode,
          attemptId: attemptId,
          startedAt: startedAt,
          deadline: simulationEnd,
          signature: bankVersion,
          flags: flags,
          index: examNav ? examNav.config.index : 0,
          view: examNav ? examNav.config.view : 'list',
        });
      return global.QuilynProgress.write(stateKey(), value);
    } catch (e) {
      return false;
    }
  }
  /**
   * @param {string} [name]
   */
  function clearState(name) {
    return global.QuilynProgress.remove(stateKey(name));
  }
  /**
   * @param {string} name
   * @returns {ExamSavedMock | null}
   */
  function loadState(name) {
    try {
      return global.QuilynProgress.read(stateKey(name), null);
    } catch (e) {
      return null;
    }
  }

  /** @param {string | null | undefined} id */
  function attemptClosed(id) {
    return (
      !!id &&
      !!global.QuilynJournal?.read().attempts.some(function (attempt) {
        return attempt.id === id && (attempt.status === 'completed' || attempt.status === 'abandoned');
      })
    );
  }

  /**
   * @param {string} id
   * @param {boolean} [focused]
   */
  function show(id, focused = false) {
    q('exam')?.toggleAttribute('data-assessment-focus', focused);
    ['home', 'exam', 'results'].forEach(function (s) {
      var el = q(s);
      if (el) el.classList.toggle('v-hide', s !== id);
    });
    if (_root) window.scrollTo(0, 0);
    if (id === 'results') q('resTitle')?.focus({ preventScroll: true });
    if (global.Event) global.dispatchEvent(new global.Event('quilyn-assessment-phase'));
  }

  function returnToSets() {
    closeActions();
    if (global.QuilynAssessmentRoute?.page === 'sets') renderHome();
    else location.hash = mockHref('sets');
  }

  /* Home screen */
  function renderHome() {
    var scores = loadScores();
    const grid = q('examGrid');
    if (!grid) return;
    var disclosure = q('bankDisclosure');
    if (disclosure)
      disclosure.textContent =
        revisionTrack && revisionTrack.exam && revisionTrack.exam.bankDisclosure
          ? revisionTrack.exam.bankDisclosure
          : getTrack() === 'PSSA'
            ? 'These practice forms reuse original module quiz questions. Questions do not repeat between the three forms. Scores reflect practice, not an unseen readiness assessment.'
            : '';
    grid.innerHTML = '';

    var examKeys = Object.keys(EXAMS);
    var summary = q('bankSummary');
    if (summary)
      summary.textContent =
        examKeys.length +
        (examKeys.length === 1 ? ' practice set' : ' practice sets') +
        ' · ' +
        examKeys.filter(function (name) {
          return scores[name] != null;
        }).length +
        ' attempted';
    var browse = /** @type {HTMLButtonElement | null} */ (q('browse'));
    var route = global.QuilynAssessmentRoute;
    var setNumber = route?.page === 'setup' ? route.setNumber : null;
    var unavailable =
      route?.page === 'unavailable' ||
      (route?.page === 'setup' &&
        (setNumber === null || !Number.isSafeInteger(setNumber) || setNumber < 1 || setNumber > examKeys.length));
    var sets = route?.page === 'sets' || route?.page === 'setup' || unavailable;
    var completedId = history.state?.quilynCompletedMock;
    var completed =
      completedId &&
      global.QuilynJournal?.read().attempts.find(function (attempt) {
        return (
          attempt.id === completedId &&
          attempt.track === getTrack() &&
          attempt.kind === 'mock' &&
          attempt.status === 'completed' &&
          !unavailable &&
          (setNumber === null || attempt.name === examKeys[setNumber - 1])
        );
      });
    var returnResult = /** @type {HTMLAnchorElement | null} */ (q('completed-result'));
    if (returnResult) {
      returnResult.hidden = !completed;
      if (completed) returnResult.href = '#history/' + encodeURIComponent(completed.id);
      else returnResult.removeAttribute('href');
    }
    var other = /** @type {HTMLElement} */ (q('other'));
    var brief = /** @type {HTMLElement} */ (q('setup'));
    var briefTitle = /** @type {HTMLElement} */ (q('brief-title'));
    other.hidden = true;
    /** @type {HTMLElement} */ (q('lobby')).hidden = sets;
    /** @type {HTMLElement} */ (q('catalogue')).hidden = !sets;
    if (browse) {
      browse.hidden = !examKeys.length;
      browse.textContent = 'Choose a practice exam';
      browse.onclick = function () {
        location.hash = mockHref('sets');
      };
    }
    brief.hidden = true;
    grid.hidden = false;
    if (unavailable) {
      grid.innerHTML =
        '<div class="v-empty-state"><h3 tabindex="-1" id="mv-set-unavailable">Practice set unavailable</h3>' +
        '<p class="v-muted">This practice set is unavailable in this preparation track.</p>' +
        '<a class="v-btn" href="' +
        esc(mockHref('sets')) +
        '">See practice sets</a></div>';
    } else if (examKeys.length === 0) {
      grid.innerHTML =
        '<div class="v-empty-state">' +
        '<h3>Coming soon</h3>' +
        '<p class="v-muted">Mock exams for this track are currently being authored and will be available in a future update.</p>' +
        '</div>';
    } else {
      examKeys.forEach(function (name, index) {
        var qs = EXAMS[name];
        var best = scores[name] != null ? 'Best: ' + scores[name] + '%' : 'Not attempted';
        var saved = loadState(name);
        var inProgress =
          saved &&
          saved.answers &&
          saved.answers.length === qs.length &&
          (saved.attemptId ||
            saved.answers.some(function (a) {
              return a.length > 0;
            }));
        var renderedRevision = inProgress ? JSON.stringify(saved) : undefined;
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'examcard';
        if (inProgress) el.setAttribute('data-saved', '');
        if (inProgress && browse && !grid.querySelector('[data-saved]')) {
          browse.textContent = 'Resume ' + practiceLabel(name, qs.length);
          browse.onclick = function () {
            startExam(name, renderedRevision);
          };
          other.hidden = false;
        }
        el.innerHTML =
          '<span class="exam-number" aria-hidden="true">' +
          String(index + 1).padStart(2, '0') +
          '</span><span class="exam-entry"><span class="quilyn-exam-title">' +
          esc(practiceLabel(name, qs.length)) +
          '</span>' +
          '<span class="exam-spec">' +
          qs.length +
          ' questions · ' +
          (inProgress
            ? /** @type {ExamSavedMock} */ (saved).durationMinutes || practiceMinutes(qs.length)
            : practiceMinutes(qs.length)) +
          ' min · ' +
          Math.round(PASS * 100) +
          '% practice target' +
          (qs.length < 40 ? ' · Short question bank; not a full-length exam' : '') +
          '</span></span><span class="exam-state"><span class="best">' +
          esc(best) +
          '</span>' +
          (inProgress ? '<span class="in-progress-badge">In progress</span>' : '') +
          '</span><svg class="i" aria-hidden="true"><use href="#i-arrow-right"/></svg>';
        el.onclick = function () {
          if (inProgress) {
            startExam(name, renderedRevision);
            return;
          }
          location.hash = mockHref('sets/' + (index + 1));
        };
        if (setNumber === index + 1) {
          brief.hidden = false;
          grid.hidden = true;
          briefTitle.textContent = practiceLabel(name, qs.length);
          /** @type {HTMLElement} */ (brief.querySelector('.exam-controls')).hidden = !!inProgress;
          /** @type {HTMLElement} */ (q('brief-info')).textContent =
            inProgress && saved
              ? 'Saved attempt · ' +
                (saved.mode === 'simulation' ? 'Exam simulation' : 'Learning mode') +
                ' · ' +
                saved.answers.filter((answer) => answer.length > 0).length +
                ' of ' +
                qs.length +
                ' answered'
              : qs.length +
                ' questions · ' +
                practiceMinutes(qs.length) +
                ' minutes · ' +
                Math.round(PASS * 100) +
                '% practice target';
          var start = /** @type {HTMLElement} */ (q('start'));
          start.textContent = inProgress ? 'Resume saved attempt' : 'Start exam';
          start.onclick = function () {
            startExam(name, renderedRevision);
          };
          /** @type {HTMLElement} */ (q('change-set')).onclick = function () {
            location.hash = mockHref('sets');
          };
        }
        /** @type {HTMLElement} */ (grid).appendChild(el);
      });
    }

    /* Domain weighting table — computed dynamically from actual exam data */
    var domWrap = q('domTable');
    if (domWrap) domWrap.innerHTML = buildDomainTable();

    show('home');
    (unavailable
      ? q('set-unavailable')
      : completed
        ? returnResult
        : brief.hidden
          ? q(sets ? 'sets-title' : 'lobby-title')
          : briefTitle
    )?.focus({
      preventScroll: true,
    });
  }

  function buildDomainTable() {
    /* Aggregate domain totals across all exams in this track */
    /** @type {Record<string, number>} */
    var domCounts = {};
    var total = 0;
    Object.values(EXAMS).forEach(function (qs) {
      qs.forEach(function (qu) {
        domCounts[qu.d] = (domCounts[qu.d] || 0) + 1;
        total++;
      });
    });
    var examCount = Object.keys(EXAMS).length || 1;
    var perExam = total / examCount;
    if (perExam === 0) return '';
    var rows = Object.keys(domCounts)
      .sort()
      .map(function (d) {
        var avg = Math.round(domCounts[d] / examCount);
        var pct = Math.round((avg / perExam) * 100);
        return '<tr><td>' + esc(d) + '</td><td>' + pct + '%</td><td>' + avg + '</td></tr>';
      })
      .join('');
    return (
      '<table class="dtable"><thead><tr><th>Domain</th><th>Bank share</th><th>Questions</th></tr></thead><tbody>' +
      rows +
      '</tbody></table>'
    );
  }

  /* Exam flow */
  /**
   * @param {ExamMockQuestion} qu
   */
  function isMulti(qu) {
    return qu.t === 'multi' || qu.t === 'multiple';
  }

  /* Pause / Resume */
  function pauseExam() {
    if (paused || examMode === 'simulation' || !canEditAttempt()) return;
    syncRemaining();
    if (remaining <= 0) {
      submitExam(true);
      return;
    }
    paused = true;
    clearInterval(/** @type {number} */ (timerId));
    deadline = 0;
    saveState();

    var pb = q('pauseBtn');
    if (pb) pb.textContent = 'Resume';

    var layer = document.createElement('div');
    layer.id = 'mv-pauseLayer';
    layer.innerHTML =
      '<h2>Exam paused</h2>' +
      '<p>Questions are hidden. Your progress is saved.</p>' +
      '<button class="v-btn v-primary" id="mv-resumeLayer">Resume</button>' +
      '<button class="v-btn" id="mv-saveExitLayer">Save and exit</button>';
    document.body.appendChild(layer);
    global.QuilynRuntime.dialog(layer, resumeExam, 'Exam paused');
    /** @type {HTMLElement} */ (document.getElementById('mv-resumeLayer')).onclick = resumeExam;
    /** @type {HTMLElement} */ (document.getElementById('mv-saveExitLayer')).onclick = saveAndExit;
  }

  function resumeExam() {
    if (externalConflict || !paused) return;
    paused = false;
    var layer = document.getElementById('mv-pauseLayer');
    if (layer) closeExamDialog(layer);
    var pb = q('pauseBtn');
    if (pb) pb.textContent = 'Pause';
    startTimer();
  }

  function saveAndExit() {
    if (!canEditAttempt()) return;
    syncRemaining();
    if (!saveState()) return;
    clearInterval(/** @type {number} */ (timerId));
    timerId = null;
    current = null;
    paused = false;
    var layer = document.getElementById('mv-pauseLayer');
    if (layer) closeExamDialog(layer);
    returnToSets();
  }

  /* Start exam (checks for saved state first) */
  /**
   * @param {string} name
   * @param {string} [renderedRevision]
   */
  function startExam(name, renderedRevision) {
    var saved = loadState(name);
    var savedRevision = JSON.stringify(saved);
    if (renderedRevision !== undefined && savedRevision !== renderedRevision) {
      showSavedExamNotice('This saved exam changed in another tab. Check the latest attempt before continuing.');
      return;
    }
    closeActions();
    var unsigned = !!saved && !saved.signature;
    if (saved && global.QuilynJournal)
      saved = global.QuilynJournal.migrateMockState(
        saved,
        EXAMS[name],
        global.QuilynJournal
          ? function (rows) {
              return global.QuilynJournal.bankSignature(getTrack(), name, rows);
            }
          : null,
      );
    if (
      saved &&
      (saved.requiresContentReview ||
        // Questions in these forms were replaced in 2026-12. A save without a signature
        // cannot show which version it answered, so it is archived instead of regraded.
        (unsigned &&
          global.QuilynJournal &&
          (getTrack() === 'TESTIM' || (getTrack() === 'PSA' && /^Mock Exam [456]$/.test(name)))) ||
        (saved.signature &&
          global.QuilynJournal &&
          saved.signature !== global.QuilynJournal.bankSignature(getTrack(), name, EXAMS[name])))
    ) {
      var recovery = Object.assign({}, saved);
      delete recovery.requiresContentReview;
      if (!global.QuilynProgress.archive(stateKey(name), recovery)) return;
      if (!global.QuilynJournal.abandon(saved.attemptId)) return;
      clearState(name);
      renderHome();
      /** @type {HTMLElement} */ (q('lobby')).hidden = true;
      /** @type {HTMLElement} */ (q('catalogue')).hidden = false;
      /** @type {HTMLElement} */ (q('bankDisclosure')).textContent =
        'This exam content changed. Older saved answers were archived in your backup; start a fresh attempt.';
      return;
    }
    /* Only offer resume if the saved state matches the current question count */
    if (
      saved &&
      saved.answers &&
      saved.answers.length === EXAMS[name].length &&
      (saved.attemptId ||
        saved.answers.some(function (a) {
          return a.length > 0;
        }))
    ) {
      showResumeDialog(name, saved, savedRevision);
      return;
    }
    if (renderedRevision !== undefined) {
      showSavedExamNotice('This saved exam is unavailable. Check the practice bank before starting another attempt.');
      return;
    }
    doStartExam(name, null);
  }

  /**
   * @param {string} message
   */
  function showSavedExamNotice(message) {
    renderHome();
    var home = /** @type {HTMLElement} */ (q('home'));
    var notice = q('saved-exam-notice') || document.createElement('p');
    notice.id = 'mv-saved-exam-notice';
    notice.tabIndex = -1;
    notice.setAttribute('role', 'alert');
    notice.textContent = message;
    home.prepend(notice);
    notice.focus();
  }

  /**
   * @param {string} name
   * @param {ExamSavedMock} saved
   * @param {string} savedRevision
   */
  function showResumeDialog(name, saved, savedRevision) {
    function savedExamIsCurrent() {
      if (JSON.stringify(loadState(name)) === savedRevision) return true;
      showSavedExamNotice('This saved exam changed in another tab. Open the latest attempt from the practice list.');
      return false;
    }
    var answeredCount = saved.answers.filter(function (a) {
      return a.length > 0;
    }).length;
    var totalCount = EXAMS[name].length;
    var seconds =
      saved.mode === 'simulation' && saved.deadline
        ? Math.max(0, Math.ceil((saved.deadline - Date.now()) / 1000))
        : saved.remaining;
    var rm = Math.floor(seconds / 60),
      rs = seconds % 60;
    var overlay = document.createElement('div');
    overlay.className = 'exam-dialog';
    overlay.innerHTML =
      '<div>' +
      '<h3>Resume saved progress?</h3>' +
      '<p>' +
      (saved.mode === 'simulation' ? 'Exam simulation' : 'Learning mode') +
      ' · ' +
      answeredCount +
      ' of ' +
      totalCount +
      ' answered · ' +
      (rm < 10 ? '0' : '') +
      rm +
      ':' +
      (rs < 10 ? '0' : '') +
      rs +
      ' remaining' +
      '</p>' +
      '<div class="v-row">' +
      '<button class="v-btn v-primary" id="mv-rdResume">Resume</button>' +
      '<button class="v-btn" id="mv-rdFresh">Start fresh</button>' +
      '</div>' +
      '</div>';
    overlay.setAttribute('data-quilyn-view', 'mock');
    document.body.appendChild(overlay);
    global.QuilynRuntime.dialog(
      overlay,
      function () {
        closeExamDialog(overlay);
      },
      'Exam confirmation',
    );
    /** @type {HTMLElement} */ (overlay.querySelector('#mv-rdResume')).onclick = function () {
      if (!overlay.isConnected) return;
      closeExamDialog(overlay);
      if (!savedExamIsCurrent()) return;
      if (attemptClosed(saved.attemptId)) {
        showSavedExamNotice('This attempt has ended. Check Attempt history or choose Start fresh.');
        return;
      }
      doStartExam(name, saved);
    };
    /** @type {HTMLElement} */ (overlay.querySelector('#mv-rdFresh')).onclick = function () {
      if (!overlay.isConnected) return;
      closeExamDialog(overlay);
      showConfirm(
        'Start a new attempt? This clears the saved answers for this exam.',
        function () {
          if (!savedExamIsCurrent()) return;
          if (global.QuilynJournal && !global.QuilynJournal.abandon(saved.attemptId)) return;
          if (!clearState(name)) return;
          if (global.QuilynAssessmentRoute?.page === 'setup') renderHome();
          else doStartExam(name, null);
        },
        'Start fresh',
      );
    };
  }

  /**
   * @param {string} name
   * @param {ExamSavedMock | null} saved
   */
  function doStartExam(name, saved) {
    q('saved-exam-notice')?.remove();
    q('exam-conflict')?.remove();
    current = name;
    externalConflict = false;
    paused = false;
    examFinished = false;
    var qs = EXAMS[name];
    TIME_MIN = saved ? saved.durationMinutes || BASE_TIME : practiceMinutes(qs.length);
    examMode = saved
      ? saved.mode || 'practice'
      : /** @type {HTMLInputElement|null} */ (q('simulation'))?.checked
        ? 'simulation'
        : 'practice';
    attemptId = (saved && saved.attemptId) || (global.QuilynJournal ? global.QuilynJournal.id() : null);
    startedAt = (saved && saved.startedAt) || new Date().toISOString();
    simulationEnd = examMode === 'simulation' ? (saved && saved.deadline) || Date.now() + TIME_MIN * 60000 : 0;
    bankVersion = global.QuilynJournal ? global.QuilynJournal.bankSignature(getTrack(), name, qs) : '';
    flags =
      (saved && saved.flags) ||
      qs.map(function () {
        return false;
      });
    examNav = null;
    /** @type {HTMLElement} */ (_root).querySelectorAll('.jl-exam-nav').forEach(function (n) {
      n.remove();
    });

    if (saved) {
      answers = saved.answers;
      checked =
        examMode === 'simulation'
          ? qs.map(function () {
              return false;
            })
          : saved.checked;
      var savedSeconds = Number(saved.remaining);
      remaining = Number.isFinite(savedSeconds) ? Math.max(0, Math.min(TIME_MIN * 60, savedSeconds)) : TIME_MIN * 60;
    } else {
      answers = qs.map(function () {
        return [];
      });
      checked = qs.map(function () {
        return false;
      });
      remaining = TIME_MIN * 60;
    }

    var examTitle = q('examTitle');
    if (examTitle)
      examTitle.textContent =
        practiceLabel(name, qs.length) +
        (examMode === 'simulation' ? ' · Exam simulation' : ' · Learning mode') +
        ' — answer all ' +
        qs.length +
        ' questions, then Submit.';

    /* Collect unique sources and render header attribution */
    var srcEl = q('examSources');
    if (srcEl) {
      /** @type {Record<string, boolean>} */
      var srcMap = {};
      qs.forEach(function (qu) {
        if (qu.src) {
          srcMap[qu.src] = true;
        }
      });
      var keys = Object.keys(srcMap);
      if (keys.length > 0) {
        srcEl.innerHTML =
          '<details class="exam-sources"><summary>Sources (' +
          keys.length +
          ')</summary><div class="exam-source-links">' +
          keys
            .map(function (url) {
              return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>';
            })
            .join('') +
          '</div></details>';
      } else {
        srcEl.innerHTML = '';
      }
    }

    /* Update the "/N" total in the progress bar */
    var acNode = q('ansTotal');
    if (acNode) acNode.textContent = /** @type {string} */ (/** @type {unknown} */ (qs.length));

    var wrap = q('questions');
    if (!wrap) return;
    wrap.innerHTML = '';

    qs.forEach(function (qu, i) {
      var multi = isMulti(qu);
      var card = document.createElement('div');
      card.className = 'q';
      card.dataset.i = /** @type {string} */ (/** @type {unknown} */ (i));
      var opts = qu.o
        .map(function (opt, j) {
          return (
            "<div class='opt " +
            (multi ? 'multi' : 'single') +
            "' data-j='" +
            j +
            "'>" +
            "<span class='mk'>" +
            LETTERS[j] +
            "</span><span class='ot'>" +
            esc(opt) +
            '</span></div>'
          );
        })
        .join('');

      card.innerHTML =
        "<div class='qmeta'>" +
        "<span class='dom" +
        (multi ? ' multi' : '') +
        "'>" +
        esc(qu.d) +
        (multi ? ' · choose ' + (qu.n || qu.a.length) : '') +
        '</span>' +
        "<span class='num'>Q" +
        (i + 1) +
        ' / ' +
        qs.length +
        '</span>' +
        '</div>' +
        "<div class='stem' tabindex='-1'>" +
        esc(qu.q) +
        '</div>' +
        "<div class='opts'>" +
        opts +
        '</div>' +
        "<div class='check-wrap'" +
        (examMode === 'simulation' ? ' hidden' : '') +
        "><button class='v-btn check-btn' disabled>Check Answer</button></div>" +
        "<div class='verdict'></div>" +
        "<div class='rat'><b>Rationale:</b> " +
        (examMode === 'simulation'
          ? ''
          : esc(qu.r) +
            (global.QuilynJournal && global.QuilynJournal.objectiveHTML
              ? global.QuilynJournal.objectiveHTML(revisionTrack, qu)
              : '') +
            (global.QuilynJournal
              ? global.QuilynJournal.feedbackHTML(
                  global.QuilynJournal.mockQuestion(getTrack(), /** @type {string} */ (current), qu, i),
                )
              : '')) +
        '</div>' +
        (qu.src && examMode !== 'simulation'
          ? "<div class='qsrc'><a href='" +
            esc(qu.src) +
            "' target='_blank' rel='noopener'>View source question</a></div>"
          : '');

      /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
        o.onclick = function () {
          pick(i, parseInt(/** @type {string} */ (o.dataset.j)), card);
        };
      });
      /** @type {HTMLElement} */ (card.querySelector('.check-btn')).onclick = function () {
        checkAnswer(i, card);
      };

      /** @type {HTMLElement} */ (wrap).appendChild(card);
    });

    /* Restore visual state when resuming a saved session */
    if (saved) restoreCardVisuals();

    /* Reset top bar */
    var sb = q('submitBtn'),
      sb2 = q('submitBtn2'),
      qb = q('quitBtn'),
      save = q('saveExit'),
      pb = /** @type {HTMLButtonElement | null} */ (q('pauseBtn'));
    [sb, sb2, qb, save, q('actionToggle')].forEach(function (control) {
      if (control) /** @type {HTMLButtonElement} */ (control).disabled = false;
    });
    if (sb) sb.classList.remove('v-hide');
    if (sb2) sb2.classList.remove('v-hide');
    if (save) save.classList.remove('v-hide');
    if (qb) qb.textContent = 'Abandon attempt';
    if (pb) {
      pb.textContent = 'Pause';
      pb.disabled = false;
      pb.classList.toggle('v-hide', examMode === 'simulation');
    }

    if (global.QuilynJournal)
      examNav = global.QuilynJournal.examControls(/** @type {HTMLElement} */ (_root), {
        index: (saved && saved.index) || 0,
        view: (saved && saved.view) || (matchMedia('(max-width:860px)').matches ? 'single' : 'list'),
        flags: flags,
        answers: answers,
        save: function () {
          saveState();
        },
      });
    updateBar();
    startTimer();
    saveState();
    if (canEditAttempt()) recordExam('in-progress');
    show('exam', true);
    if (remaining <= 0) submitExam(true);
    else q('examTitle')?.focus({ preventScroll: true });
  }

  /* Re-applies selection/check visuals to cards when restoring a saved session */
  function restoreCardVisuals() {
    var qs = EXAMS[/** @type {string} */ (current)];
    qs.forEach(function (qu, i) {
      var card = /** @type {HTMLElement} */ (_root).querySelector('.q[data-i="' + i + '"]');
      if (!card) return;

      if (answers[i] && answers[i].length > 0) {
        /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
          o.classList.toggle('sel', answers[i].indexOf(parseInt(/** @type {string} */ (o.dataset.j))) >= 0);
        });
        var btn = /** @type {HTMLButtonElement | null} */ (card.querySelector('.check-btn'));
        if (btn) btn.disabled = false;
      }

      if (checked[i]) {
        /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
          var j = parseInt(/** @type {string} */ (o.dataset.j));
          o.onclick = null;
          o.classList.toggle('sel', answers[i].indexOf(j) >= 0);
          if (qu.a.indexOf(j) >= 0) o.classList.add('correct');
          else if (answers[i].indexOf(j) >= 0) o.classList.add('wrong');
        });
        var ok = setsEqual(answers[i], qu.a);
        var ansLetters = qu.a
          .map(function (x) {
            return LETTERS[x];
          })
          .join(', ');
        var verdict = card.querySelector('.verdict');
        if (verdict) {
          verdict.textContent = ok ? 'Correct' : 'Incorrect — correct answer: ' + ansLetters;
          verdict.className = 'verdict ' + (ok ? 'ok' : 'no');
        }
        card.classList.add('reviewed');
        var checkButton = /** @type {HTMLElement | null} */ (card.querySelector('.check-btn'));
        if (checkButton) checkButton.style.display = 'none';
      }
    });
    updateBar();
  }

  /**
   * @param {number} i question index
   * @param {number} j option index
   * @param {Element} card
   */
  function pick(i, j, card) {
    if (externalConflict || checked[i]) return; // locked after individual check
    var qu = EXAMS[/** @type {string} */ (current)][i];
    if (isMulti(qu)) {
      var pos = answers[i].indexOf(j);
      if (pos >= 0) answers[i].splice(pos, 1);
      else answers[i].push(j);
    } else {
      answers[i] = [j];
    }
    /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
      o.classList.toggle('sel', answers[i].indexOf(parseInt(/** @type {string} */ (o.dataset.j))) >= 0);
    });
    /* Enable check button as soon as something is selected */
    var btn = /** @type {HTMLButtonElement | null} */ (card.querySelector('.check-btn'));
    if (btn) btn.disabled = answers[i].length === 0;
    updateBar();
    saveState();
  }

  /**
   * @param {number} i
   * @param {Element} card
   */
  function checkAnswer(i, card) {
    if (examMode === 'simulation' || checked[i] || answers[i].length === 0 || !canEditAttempt()) return;
    checked[i] = true;

    var qu = EXAMS[/** @type {string} */ (current)][i];
    var ok = setsEqual(answers[i], qu.a);
    var ansLetters = qu.a
      .map(function (x) {
        return LETTERS[x];
      })
      .join(', ');

    /* Color options and lock clicks */
    /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
      var j = parseInt(/** @type {string} */ (o.dataset.j));
      o.onclick = null;
      o.classList.toggle('sel', answers[i].indexOf(j) >= 0);
      if (qu.a.indexOf(j) >= 0) o.classList.add('correct');
      else if (answers[i].indexOf(j) >= 0) o.classList.add('wrong');
    });

    /* Verdict */
    var verdict = card.querySelector('.verdict');
    if (verdict) {
      verdict.textContent = ok ? 'Correct' : 'Incorrect — correct answer: ' + ansLetters;
      verdict.className = 'verdict ' + (ok ? 'ok' : 'no');
    }

    /* Show rationale, hide check button */
    card.classList.add('reviewed');
    var btn = /** @type {HTMLElement | null} */ (card.querySelector('.check-btn'));
    if (btn) btn.style.display = 'none';

    saveState();
    recordExam('in-progress');
  }

  function updateBar() {
    var qs = EXAMS[/** @type {string} */ (current)];
    if (!qs) return;
    if (examNav && !externalConflict) examNav.refresh();
    var ans = answers.filter(function (a) {
      return a.length > 0;
    }).length;
    var ac = q('ansCount');
    if (ac) ac.textContent = /** @type {string} */ (/** @type {unknown} */ (ans));
    var prog = q('prog');
    if (prog) prog.style.width = (ans / qs.length) * 100 + '%';
  }

  function startTimer() {
    clearInterval(/** @type {number} */ (timerId));
    deadline = examMode === 'simulation' ? simulationEnd : Date.now() + remaining * 1000;
    syncRemaining();
    renderTime();
    var tickCount = 0;
    timerId = setInterval(function () {
      syncRemaining();
      renderTime();
      if (++tickCount % 10 === 0) saveState(); // persist every 10 s
      if (remaining <= 0) {
        clearInterval(/** @type {number} */ (timerId));
        submitExam(true);
      }
    }, 1000);
  }

  function syncRemaining() {
    if (deadline && !paused) remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  function renderTime() {
    var m = Math.floor(remaining / 60),
      s = remaining % 60;
    var t = q('timer');
    if (!t) return;
    t.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    t.className = 'timer' + (remaining <= 60 ? ' crit' : remaining <= 300 ? ' warn' : '');
  }

  /**
   * @param {number[]} a
   * @param {number[]} b
   */
  function setsEqual(a, b) {
    if (a.length !== b.length) return false;
    return a.slice().sort().join('|') === b.slice().sort().join('|');
  }

  /* Submit & Results */
  /**
   * @param {boolean} auto true when the timer ran out
   */
  function submitExam(auto) {
    if (externalConflict || examFinished) return;
    syncRemaining();
    if (!auto) {
      var unanswered = answers.filter(function (a) {
        return a.length === 0;
      }).length;
      if (unanswered > 0) {
        showConfirm(unanswered + ' question(s) unanswered. Submit anyway?', function () {
          doSubmit(false);
        });
        return;
      }
    }
    doSubmit(auto);
  }

  /** @param {Element} overlay */
  function closeExamDialog(overlay) {
    overlay.remove();
    global.QuilynRuntime.closeDialog(overlay);
  }

  function dismissExamDialogs() {
    document.querySelectorAll('[data-quilyn-view="mock"]').forEach(closeExamDialog);
  }

  /**
   * @param {string} msg
   * @param {() => void} onOk
   * @param {string} [label]
   */
  function showConfirm(msg, onOk, label) {
    var overlay = document.createElement('div');
    overlay.className = 'exam-dialog';
    overlay.innerHTML =
      '<div>' +
      '<p>' +
      esc(msg) +
      '</p>' +
      '<div class="v-row">' +
      '<button class="v-btn" id="mv-confirmCancel">Cancel</button>' +
      '<button class="v-btn v-primary" id="mv-confirmOk">' +
      esc(label || 'Submit') +
      '</button>' +
      '</div>' +
      '</div>';
    overlay.setAttribute('data-quilyn-view', 'mock');
    document.body.appendChild(overlay);
    global.QuilynRuntime.dialog(
      overlay,
      function () {
        closeExamDialog(overlay);
      },
      'Exam confirmation',
    );
    /** @type {HTMLElement} */ (overlay.querySelector('#mv-confirmOk')).onclick = function () {
      if (!overlay.isConnected) return;
      closeExamDialog(overlay);
      onOk();
    };
    /** @type {HTMLElement} */ (overlay.querySelector('#mv-confirmCancel')).onclick = function () {
      closeExamDialog(overlay);
    };
  }

  /**
   * @param {'in-progress' | 'completed' | 'abandoned'} status
   */
  function recordExam(status) {
    if (!global.QuilynJournal || !attemptId) return true;
    var qs = EXAMS[/** @type {string} */ (current)];
    if (!qs) return true;
    return global.QuilynJournal.record(
      {
        id: attemptId,
        track: getTrack(),
        kind: 'mock',
        mode: examMode,
        name: /** @type {string} */ (current),
        total: qs.length,
        startedAt: /** @type {string} */ (startedAt),
        status: status,
        elapsedSeconds: Math.max(0, TIME_MIN * 60 - remaining),
      },
      qs
        .map(function (qu, i) {
          return {
            slot: String(i),
            snapshot: global.QuilynJournal.mockQuestion(getTrack(), /** @type {string} */ (current), qu, i),
            selected: answers[i].map(function (j) {
              return String.fromCharCode(65 + j);
            }),
            conf: null,
          };
        })
        .filter(function (row, i) {
          return status === 'completed' || (status === 'abandoned' ? answers[i].length > 0 : checked[i]);
        }),
    );
  }
  /**
   * @param {boolean} auto
   */
  function doSubmit(auto) {
    if (!canEditAttempt()) return;
    syncRemaining();
    clearInterval(/** @type {number} */ (timerId));
    deadline = 0;
    if (recordExam('completed')) {
      if (attemptId) history.replaceState({ ...history.state, quilynCompletedMock: attemptId }, '');
      clearState();
    } else if (!canEditAttempt()) return;
    examFinished = true;
    dismissExamDialogs();

    var qs = EXAMS[/** @type {string} */ (current)];
    var correct = 0;
    /** @typedef {Record<string, { c: number; t: number }>} Tally correct and total */
    /** @type {Tally} */
    var dom = {}; /* derive domains dynamically — no hardcoded list */

    qs.forEach(function (qu, i) {
      if (!dom[qu.d]) dom[qu.d] = { c: 0, t: 0 };
      dom[qu.d].t++;
      if (setsEqual(answers[i], qu.a)) {
        correct++;
        dom[qu.d].c++;
      }
    });

    var ratio = correct / qs.length;
    var percent = ratio * 100;
    var passPct = Math.round(PASS * 100);
    var pct = Math.round(percent);
    var passed = ratio >= PASS;
    // Keep near misses below the target on both the results page and the set list.
    if (!passed && pct >= passPct) {
      pct = Math.min(Number(percent.toFixed(2)), passPct - 0.01);
    }
    saveScore(/** @type {string} */ (current), pct);

    /* Populate result cards */
    var resTitle = q('resTitle');
    if (resTitle) resTitle.textContent = current;
    var resScore = q('resScore');
    if (resScore) {
      resScore.textContent = correct + ' / ' + qs.length;
      resScore.className = 'big ' + (passed ? 'pass' : 'fail');
    }
    var resPct = q('resPct');
    if (resPct) resPct.textContent = pct + '%  (pass mark ' + passPct + '%)';
    var pill = q('resPill');
    if (pill) {
      pill.textContent = passed ? 'PASS' : 'FAIL';
      pill.className = 'pill ' + (passed ? 'pass' : 'fail');
    }

    var used = TIME_MIN * 60 - remaining;
    if (auto) used = TIME_MIN * 60;
    var um = Math.floor(used / 60),
      us = used % 60;
    var resTime = q('resTime');
    if (resTime)
      resTime.textContent =
        'Time used: ' + um + 'm ' + (us < 10 ? '0' : '') + us + 's' + (auto ? ' (time expired — auto-submitted)' : '');

    /* Domain (chapter order) and K-level breakdowns */
    var db = q('domBreak'),
      /** @type {Tally} */
      lv = {},
      /** @type {Record<string, number>} */
      ch = {};
    qs.forEach(function (qu, i) {
      ch[qu.d] = ch[qu.d] || qu.chapter || 0;
      var k = qu.kLevel;
      if (!k) return;
      lv[k] = lv[k] || { c: 0, t: 0 };
      lv[k].t++;
      if (setsEqual(answers[i], qu.a)) lv[k].c++;
    });
    /**
     * @param {string} title
     * @param {Tally} groups
     * @param {string[]} keys
     * @param {boolean} [neutral]
     */
    function bars(title, groups, keys, neutral) {
      /** @type {HTMLElement} */ (db).insertAdjacentHTML(
        'beforeend',
        '<h3 class="res-section-title">' + title + '</h3>',
      );
      keys.forEach(function (d) {
        var o = groups[d],
          p = Math.round((o.c / o.t) * 100);
        var col = neutral
          ? 'var(--pa-brand)'
          : p >= PASS * 100
            ? 'var(--pa-ok)'
            : p >= 50
              ? 'var(--pa-warn)'
              : 'var(--pa-bad)';
        /** @type {HTMLElement} */ (db).insertAdjacentHTML(
          'beforeend',
          '<div class="dombar"><div class="lab"><span>' +
            esc(d) +
            '</span><span>' +
            o.c +
            '/' +
            o.t +
            ' (' +
            p +
            '%)</span></div><div class="track"><i style="width:' +
            p +
            '%;background:' +
            col +
            '"></i></div></div>',
        );
      });
    }
    if (db) {
      db.innerHTML = '';
      bars(
        'Domain breakdown',
        dom,
        Object.keys(dom).sort(function (a, b) {
          return ch[a] - ch[b];
        }),
      );
      if (Object.keys(lv).length) {
        bars('K-level breakdown', lv, Object.keys(lv).sort(), true);
        db.insertAdjacentHTML(
          'beforeend',
          '<p class="v-muted">K1 remember · K2 understand · K3 apply. Small samples: indicative only.</p>',
        );
      }
    }
    if (global.QuilynJournal && global.QuilynJournal.mountRevision)
      global.QuilynJournal.mountRevision(q('revision'), revisionTrack, qs, answers);
    show('results');
  }

  /* Review (post-submit full walkthrough) */
  function reviewExam() {
    var qs = EXAMS[/** @type {string} */ (current)];
    var examTitle = q('examTitle');
    if (examTitle)
      examTitle.textContent =
        'Review your answers for ' + practiceLabel(/** @type {string} */ (current), qs.length) + '.';
    qs.forEach(function (qu, i) {
      var card = /** @type {HTMLElement} */ (_root).querySelector('.q[data-i="' + i + '"]');
      if (!card) return;

      /* Hide check button */
      var btn = /** @type {HTMLElement | null} */ (card.querySelector('.check-btn'));
      if (btn) btn.style.display = 'none';

      /* If not already individually checked, apply colors now */
      if (!checked[i]) {
        /** @type {NodeListOf<HTMLElement>} */ (card.querySelectorAll('.opt')).forEach(function (o) {
          var j = parseInt(/** @type {string} */ (o.dataset.j));
          o.onclick = null;
          o.classList.toggle('sel', answers[i].indexOf(j) >= 0);
          if (qu.a.indexOf(j) >= 0) o.classList.add('correct');
          else if (answers[i].indexOf(j) >= 0) o.classList.add('wrong');
        });
      }

      var rat = card.querySelector('.rat');
      if (rat)
        rat.innerHTML =
          '<b>Rationale:</b> ' +
          esc(qu.r) +
          (global.QuilynJournal && global.QuilynJournal.objectiveHTML
            ? global.QuilynJournal.objectiveHTML(revisionTrack, qu)
            : '') +
          (global.QuilynJournal
            ? global.QuilynJournal.feedbackHTML(
                global.QuilynJournal.mockQuestion(getTrack(), /** @type {string} */ (current), qu, i),
              )
            : '');
      card.classList.add('reviewed');
      var ok = setsEqual(answers[i], qu.a);
      card.classList.remove('ok', 'no');
      card.classList.add(ok ? 'ok' : 'no');

      var ansLetters = qu.a
        .map(function (x) {
          return LETTERS[x];
        })
        .join(', ');
      var verdict = card.querySelector('.verdict');
      if (verdict) {
        verdict.textContent = ok ? 'Correct' : 'Incorrect — correct answer: ' + ansLetters;
        verdict.className = 'verdict ' + (ok ? 'ok' : 'no');
      }
    });

    closeActions();
    var sb = q('submitBtn'),
      sb2 = q('submitBtn2'),
      qb = q('quitBtn'),
      pb = q('pauseBtn'),
      tm = q('timer');
    if (sb) sb.classList.add('v-hide');
    if (sb2) sb2.classList.add('v-hide');
    q('saveExit')?.classList.add('v-hide');
    if (qb) qb.textContent = 'Back to results';
    if (pb) pb.classList.add('v-hide');
    if (tm) {
      tm.textContent = 'Review';
      tm.className = 'timer';
    }
    show('exam');
    var stem = /** @type {HTMLElement | undefined | null} */ (
      q('questions')?.querySelector('.q:not([hidden]) .stem[tabindex]')
    );
    if (stem) {
      stem.focus({ preventScroll: true });
      stem.scrollIntoView({ block: 'center' });
    }
  }

  /* View HTML */
  function getHTML() {
    var title = revisionTrack ? global.QuilynFolio?.trackLabel(revisionTrack) || revisionTrack.trackName : getTrack();
    return (
      '<div class="pa-view pa-view--mock">' +
      /* Home */
      '<section id="mv-home">' +
      '<div class="v-card">' +
      '<a class="route-action" id="mv-completed-result" hidden>View completed result</a>' +
      '<div id="mv-lobby"><header class="assessment-scene"><a class="assessment-track" href="#' +
      esc(encodeURIComponent(getTrack())) +
      '"><svg class="i" aria-hidden="true"><use href="#i-path"/></svg>' +
      esc(title) +
      '</a><h2 id="mv-lobby-title" tabindex="-1">Mock exams</h2><p id="mv-bankSummary"></p><button class="v-btn v-primary" id="mv-browse">Choose a practice exam</button><a id="mv-other" href="' +
      esc(mockHref('sets')) +
      '" hidden>All practice sets</a></header><nav class="journey-links"><a href="#history">Attempt history</a><a href="#mistakes">Mistakes notebook</a></nav></div><div id="mv-catalogue" hidden><a class="route-back" href="' +
      esc(mockHref()) +
      '">Back to mock exams</a><p class="v-muted">' +
      esc(title) +
      '</p><div class="exam-board"><aside class="exam-brief"><h2>Before you start</h2><p id="mv-bankDisclosure" class="v-muted"></p><details class="exam-notes"><summary>Timing and practice targets</summary>' +
      '<p class="v-muted">Longer practice banks use a ' +
      TIME_MIN +
      '-minute timer and a ' +
      Math.round(PASS * 100) +
      '% pass mark. Available question coverage is shown below. Mini Practice banks have fewer than 40 questions, use a suggested two-minute-per-question timer (minimum five minutes), and do not represent full exam coverage. Saved older sessions keep their original timer.</p></details>' +
      '<nav class="assessment-links"><a href="#history"><svg class="i" aria-hidden="true"><use href="#i-trending-up"/></svg>Attempt history</a><a href="#mistakes"><svg class="i" aria-hidden="true"><use href="#i-book"/></svg>Mistakes notebook</a></nav></aside><div class="exam-catalogue"><h2 id="mv-sets-title" tabindex="-1">Practice sets</h2><div id="mv-setup" hidden><button type="button" class="route-back" id="mv-change-set">Change set</button><h3 tabindex="-1" id="mv-brief-title"></h3><div id="mv-brief-info"></div><div class="exam-controls">' +
      (revisionTrack && revisionTrack.exam && revisionTrack.exam.extendedTimeMinutes
        ? '<div><label for="mv-duration">Practice timer</label> <select id="mv-duration"><option value="' +
          BASE_TIME +
          '">' +
          BASE_TIME +
          ' minutes — standard</option><option value="' +
          revisionTrack.exam.extendedTimeMinutes +
          '">' +
          revisionTrack.exam.extendedTimeMinutes +
          ' minutes — extended</option></select><p class="v-muted">Extended time in the real exam depends on provider-confirmed eligibility. Saved attempts keep the timer they started with.</p></div>'
        : '') +
      '<fieldset class="exam-modes"><legend>Exam mode</legend><div><label><input type="radio" name="exam-mode" id="mv-mode" value="practice" checked><span>Learning</span></label>' +
      '<label><input type="radio" name="exam-mode" id="mv-simulation" value="simulation"><span>Exam simulation</span></label></div></fieldset>' +
      '<p id="mv-mode-note" role="status">Pause when you need to and check answers as you go.</p></div><button id="mv-start" class="route-action">Start exam</button></div><div class="examgrid" id="mv-examGrid"></div></div></div>' +
      '<details class="coverage-notes"><summary>Practice bank coverage</summary>' +
      '<div id="mv-domTable"></div></details></div>' +
      '</div>' +
      '</section>' +
      /* Exam */
      '<section id="mv-exam" class="v-hide">' +
      '<div class="exambar" id="mv-examBar">' +
      '<span class="timer" id="mv-timer">' +
      TIME_MIN +
      ':00</span>' +
      '<button class="v-btn pause-btn" id="mv-pauseBtn">Pause</button>' +
      '<div class="prog"><i id="mv-prog"></i></div>' +
      '<span class="ac"><span class="ac-label">Answered </span><b id="mv-ansCount">0</b>/<span id="mv-ansTotal">0</span></span>' +
      '<button class="v-btn exam-save-exit" id="mv-saveExit">Save and exit</button>' +
      '<button class="v-btn exam-action-toggle" id="mv-actionToggle" aria-label="More exam actions" aria-expanded="false" aria-controls="mv-actions">Actions</button>' +
      '<div class="v-row" id="mv-actions">' +
      '<button class="v-btn" id="mv-quitBtn">Abandon attempt</button>' +
      '<button class="v-btn v-primary" id="mv-submitBtn">Submit Exam</button>' +
      '</div>' +
      '</div>' +
      '<h2 id="mv-examTitle" class="v-muted" tabindex="-1">Mock exam</h2>' +
      '<p class="v-muted">' +
      esc(title) +
      '</p>' +
      '<div id="mv-examSources"></div>' +
      '<div id="mv-questions"></div>' +
      '<div>' +
      '<button class="v-btn v-primary" id="mv-submitBtn2">Submit Exam</button>' +
      '</div>' +
      '</section>' +
      /* Results */
      '<section id="mv-results" class="v-hide">' +
      '<div class="v-card result">' +
      '<h2 class="v-muted res-exam-name" id="mv-resTitle" tabindex="-1">Exam results</h2>' +
      '<p class="v-muted">' +
      esc(title) +
      '</p>' +
      '<div class="big" id="mv-resScore"></div>' +
      '<div id="mv-resPct" class="v-muted"></div>' +
      '<div><span class="pill" id="mv-resPill"></span></div>' +
      '<div class="v-muted" id="mv-resTime"></div>' +
      '<div class="dombars" id="mv-domBreak"></div><div id="mv-revision"></div>' +
      '<div class="v-row">' +
      '<button class="v-btn" id="mv-reviewBtn">Review answers</button>' +
      '<button class="v-btn" id="mv-retryBtn">Retake this exam</button>' +
      '<button class="v-btn v-primary" id="mv-homeBtn">Back to practice sets</button>' +
      '</div>' +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  function getSidebarHTML() {
    var scores = loadScores();
    return Object.keys(EXAMS)
      .map(function (name, i) {
        var qs = EXAMS[name];
        var sc = scores[name];
        var best = sc != null ? sc + '%' : null;
        return (
          '<li><a href="' +
          esc(mockHref('sets/' + (i + 1))) +
          '" data-exam="' +
          esc(name) +
          '" class="pa-shell-sidebar-item' +
          (best && sc >= PASS * 100 ? ' done' : '') +
          '">' +
          '<span class="pa-shell-sidebar-num' +
          (best && sc >= PASS * 100 ? ' done' : '') +
          '">' +
          (i + 1) +
          '</span>' +
          '<span>' +
          '<span>' +
          esc(practiceLabel(name, qs.length)) +
          '</span>' +
          (best ? '<span>' + best + '</span>' : '<span>Not attempted</span>') +
          '</span></a></li>'
        );
      })
      .join('');
  }

  /* Public API */
  /**
   * @param {HTMLElement} contentEl
   * @param {HTMLElement | null} sidebarEl
   * @param {string} track
   */
  function mount(contentEl, sidebarEl, track) {
    clearInterval(/** @type {number} */ (timerId));
    timerId = null;
    current = null;
    paused = false;
    answers = [];
    checked = [];
    _root = null;
    examNav = null;

    mountedTrack = track;
    /** @type {HTMLElement} */ (document.getElementById('paContent')).focus({ preventScroll: true });
    contentEl.innerHTML = getHTML();
    _root = /** @type {HTMLElement | null} */ (contentEl.querySelector('.pa-view--mock'));
    function describeMode() {
      var note = q('mode-note');
      if (note)
        note.textContent = /** @type {HTMLInputElement} */ (q('simulation')).checked
          ? 'The clock keeps running if you leave. You can’t pause or check answers until you submit.'
          : 'Pause when you need to and check answers as you go.';
    }
    q('mode')?.addEventListener('change', describeMode);
    q('simulation')?.addEventListener('change', describeMode);
    if (q('duration'))
      /** @type {HTMLElement} */ (q('duration')).addEventListener('change', function () {
        chosenTime =
          Number(/** @type {HTMLSelectElement} */ (this).value) ===
          /** @type {Required<ExamTrack>} */ (revisionTrack).exam.extendedTimeMinutes
            ? /** @type {number} */ (/** @type {Required<ExamTrack>} */ (revisionTrack).exam.extendedTimeMinutes)
            : BASE_TIME;
        var info = q('brief-info');
        if (info) info.textContent = (info.textContent || '').replace(/\d+ minutes/, chosenTime + ' minutes');
      });
    /** @type {HTMLElement} */ (q('actionToggle')).addEventListener('click', function () {
      var open = this.getAttribute('aria-expanded') !== 'true';
      this.setAttribute('aria-expanded', String(open));
      /** @type {HTMLElement} */ (q('examBar')).classList.toggle('actions-open', open);
    });
    dismissActions = function (e) {
      if (_root && !(/** @type {HTMLElement} */ (q('examBar')).contains(/** @type {Node} */ (e.target))))
        closeActions();
    };
    document.addEventListener('pointerdown', dismissActions);
    /** @type {HTMLElement} */ (q('examBar')).addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && this.classList.contains('actions-open')) {
        closeActions();
        /** @type {HTMLElement} */ (q('actionToggle')).focus();
        e.preventDefault();
      }
    });
    /** @type {HTMLElement} */ (q('actions')).addEventListener('click', function (e) {
      if (/** @type {Element} */ (e.target).closest('button')) closeActions();
    });

    if (sidebarEl) {
      sidebarEl.innerHTML = getSidebarHTML();
      wireSidebar(sidebarEl);
    }

    q('homeBtn')?.addEventListener('click', returnToSets);
    q('saveExit')?.addEventListener('click', saveAndExit);
    /** @type {HTMLElement} */ (q('retryBtn')).addEventListener('click', function () {
      /** @type {HTMLInputElement} */ (q(examMode === 'simulation' ? 'simulation' : 'mode')).checked = true;
      describeMode();
      startExam(/** @type {string} */ (current));
    });
    /** @type {HTMLElement} */ (q('reviewBtn')).addEventListener('click', reviewExam);
    /** @type {HTMLElement} */ (q('submitBtn')).addEventListener('click', function () {
      submitExam(false);
    });
    /** @type {HTMLElement} */ (q('submitBtn2')).addEventListener('click', function () {
      submitExam(false);
    });
    /** @type {HTMLElement} */ (q('pauseBtn')).addEventListener('click', function () {
      if (paused) resumeExam();
      else pauseExam();
    });
    /** @type {HTMLElement} */ (q('quitBtn')).addEventListener('click', function () {
      if (externalConflict) return;
      if (/** @type {HTMLElement} */ (q('quitBtn')).textContent === 'Back to results') {
        /** @type {HTMLElement} */ (q('submitBtn')).classList.remove('v-hide');
        /** @type {HTMLElement} */ (q('submitBtn2')).classList.remove('v-hide');
        /** @type {HTMLElement} */ (q('pauseBtn')).classList.toggle('v-hide', examMode === 'simulation');
        /** @type {HTMLElement} */ (q('quitBtn')).textContent = 'Abandon attempt';
        show('results');
        return;
      }
      showConfirm(
        'Abandon this attempt? Your saved answers for this exam will be cleared.',
        function () {
          if (!canEditAttempt()) return;
          syncRemaining();
          if (remaining <= 0) {
            doSubmit(true);
            return;
          }
          if (!recordExam('abandoned')) {
            canEditAttempt();
            return;
          }
          clearInterval(/** @type {number} */ (timerId));
          clearState();
          examFinished = true;
          returnToSets();
        },
        'Abandon attempt',
      );
    });

    renderHome();
  }

  /**
   * @param {HTMLElement} sidebarEl
   */
  function wireSidebar(sidebarEl) {
    if (!sidebarEl) return;
    sidebarEl.querySelectorAll('.pa-shell-sidebar-item').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        startExam(/** @type {string} */ (a.getAttribute('data-exam')));
      });
    });
  }

  /**
   * @param {boolean} [skipSave]
   */
  function unmount(skipSave) {
    if (dismissActions) document.removeEventListener('pointerdown', dismissActions);
    dismissActions = null;
    syncRemaining();
    if (!skipSave && current && !examFinished) saveState();
    clearInterval(/** @type {number} */ (timerId));
    timerId = null;
    current = null;
    paused = false;
    _root = null;
    mountedTrack = null;
    var layer = document.getElementById('mv-pauseLayer');
    if (layer) closeExamDialog(layer);
    dismissExamDialogs();
  }

  class PegaMockView extends HTMLElement {
    connectedCallback() {
      var self = this;
      var route = global.QuilynAssessmentRoute;
      var track = route?.area === 'mock' ? route.trackId : global.PegaStore?.state.activeTrack || 'PSA';
      Promise.all([
        /** @type {Promise<ExamRegistry>} */ (global.QuilynRuntime.json('data/registry.json')),
        global.QuilynRuntime.learning ? global.QuilynRuntime.learning() : Promise.resolve(),
        global.QuilynRuntime.folio?.().catch(() => null),
      ])
        .then(function (results) {
          var meta = results[0].tracks.find(function (t) {
            return t.trackId === track;
          });
          // One file per track (scripts/mock-banks.mjs). A saved track that no longer exists has none.
          var bank = meta
            ? /** @type {Promise<ExamBank>} */ (global.QuilynRuntime.json('data/mock-exams/' + track + '.json'))
            : Promise.resolve(/** @type {ExamBank} */ ({}));
          return bank.then(function (data) {
            if (!self.isConnected || global.QuilynAssessmentRoute !== route) return;
            configureExam(meta);
            EXAMS = data[track] || {};
            mount(self, document.getElementById('paModList'), track);
          });
        })
        .catch(function (err) {
          if (global.QuilynLog) global.QuilynLog('error', 'mock-exam-load-failed', { track: track }, err);
          if (self.isConnected && global.QuilynAssessmentRoute === route)
            self.textContent = 'Unable to load exam settings. Connect to the internet and reopen Mock Exams.';
        });
    }
    disconnectedCallback() {
      if (_root && this.contains(_root)) unmount();
    }
  }

  function canEditAttempt() {
    if (!current || externalConflict || examFinished) return false;
    if (!global.QuilynProgress.sessionChanged(stateKey()) && !attemptClosed(attemptId)) return true;
    freezeExam();
    return false;
  }

  function freezeExam() {
    if (!_root || !current || examFinished || externalConflict) return;
    externalConflict = true;
    clearInterval(/** @type {number} */ (timerId));
    timerId = null;
    dismissExamDialogs();
    var pauseLayer = document.getElementById('mv-pauseLayer');
    if (pauseLayer) closeExamDialog(pauseLayer);
    if (examNav) examNav.disable();
    _root.querySelectorAll('#mv-exam .opt').forEach(function (option) {
      option.classList.add('disabled');
      option.setAttribute('aria-disabled', 'true');
    });
    /** @type {NodeListOf<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>} */ (
      _root.querySelectorAll('#mv-exam input,#mv-exam button,#mv-exam select')
    ).forEach(function (control) {
      control.disabled = true;
    });
    var notice = document.createElement('p');
    notice.id = 'mv-exam-conflict';
    notice.setAttribute('role', 'alert');
    notice.textContent = 'This exam changed in another tab. Return to the practice list and reopen the saved session.';
    var leave = document.createElement('button');
    leave.className = 'v-btn';
    leave.textContent = 'Return to practice list';
    leave.onclick = function () {
      current = null;
      returnToSets();
    };
    notice.appendChild(leave);
    /** @type {HTMLElement} */ (q('exam')).prepend(notice);
    leave.focus();
  }

  if (global.addEventListener)
    global.addEventListener('quilyn-progress-external', function (event) {
      if (event.detail.key === stateKey() || event.detail.key === null) freezeExam();
    });
  global.MockView = {
    unmount: unmount,
    discard: function () {
      unmount(true);
    },
    flush: function () {
      if (_root && current && !examFinished) {
        syncRemaining();
        saveState();
      }
    },
  };
  if (global.addEventListener) global.addEventListener('pagehide', global.MockView.flush);
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') global.MockView.flush();
    });
  customElements.define('pega-mock-view', PegaMockView);
})(window);
