/* Smart Review: local Leitner scheduling and confidence feedback. */
(function (global) {
  'use strict';

  var BOX_DAYS = [0, 2, 4, 8, 16];
  var SESSION_SIZE = 15;

  /** @type {Record<string, string>} */
  var MOD_DOMAIN = {
    'SA-M01': 'Application Development',
    'SA-M02': 'Case Management',
    'SA-M03': 'Security',
    'SA-M04': 'Application Development',
    'SA-M05': 'Pega GenAI',
    'SA-M06': 'Application Development',
    'SA-M07': 'Data & Integration',
    'SA-M08': 'Data & Integration',
    'SA-M09': 'Data & Integration',
    'SA-M10': 'User Experience',
    'SA-M11': 'User Experience',
    'SA-M12': 'Case Management',
    'SA-M13': 'Case Management',
    'SA-M14': 'Case Management',
    'SA-M15': 'Case Management',
    'SA-M16': 'Case Management',
    'SA-M17': 'Case Management',
    'SA-M18': 'Security',
    'SA-M19': 'Application Development',
    'SA-M20': 'Application Development',
    'SA-M21': 'Application Development',
    'SA-M22': 'Application Development',
    'SA-M23': 'Application Development',
    'SA-M24': 'Case Management',
    'SA-M25': 'Case Management',
    'SA-M26': 'Data & Integration',
    'SA-M27': 'Data & Integration',
    'SA-M28': 'Case Management',
    'SA-M29': 'Case Management',
    'SA-M30': 'Case Management',
    'SA-M31': 'Case Management',
    'SA-M32': 'Case Management',
    'SA-M33': 'Application Development',
    'SA-M34': 'Data & Integration',
    'SA-M35': 'Data & Integration',
    'SA-M36': 'Data & Integration',
    'SA-M37': 'Data & Integration',
    'SA-M38': 'Data & Integration',
    'SA-M39': 'Data & Integration',
    'SA-M40': 'Security',
    'SA-M41': 'Security',
    'SA-M42': 'User Experience',
    'SA-M43': 'User Experience',
    'SA-M44': 'Application Development',
    'SA-M45': 'DevOps',
    'SA-M46': 'DevOps',
    'SA-M47': 'Insights',
    'SA-M48': 'Application Development',
    'BA-M01': 'Case Management',
    'BA-M02': 'Application Development',
    'BA-M03': 'Application Development',
    'BA-M04': 'Application Development',
    'BA-M05': 'Application Development',
    'BA-M06': 'Pega GenAI',
    'BA-M07': 'Application Development',
    'BA-M08': 'Case Management',
    'BA-M09': 'Data & Integration',
    'BA-M10': 'User Experience',
    'BA-M11': 'Case Management',
    'BA-M12': 'Case Management',
    'BA-M13': 'Case Management',
    'BA-M14': 'Data & Integration',
    'BA-M15': 'Security',
    'BA-M16': 'User Experience',
    'BA-M17': 'Insights',
    'BA-M18': 'DevOps',
    'BA-M19': 'DevOps',
  };

  /** @type {string[]} */
  var DOMAINS = [];

  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  /* Per-mount state */
  /** @typedef {{ moduleId: string; moduleName: string; q: ExamQuizQuestion }} Card */
  /** @typedef {{ key: string; correct: boolean; conf: string; wasSurprise: boolean }} SessionResult */
  /** @type {HTMLElement | null} */
  var _root = null;
  /** @type {string | null} */
  var mountedTrack = null;
  /** @type {Record<string, Card>} */
  var cardBank = {};
  /* Filled by loadSRS() on mount; empty only while unmounted. */
  var srs = /** @type {ExamReviewState} */ ({});
  /** @type {string[]} card keys */
  var session = [];
  var sessIdx = 0;
  /** @type {SessionResult[]} */
  var sessResults = [];
  /** @type {string[]} option ids */
  var currentSelected = [];
  /** @type {ExamQuizQuestion | null} */
  var currentQ = null;
  /** @type {string | null} */
  var currentKey = null;
  /** @type {string | null} */
  var reviewAttempt = null,
    /** @type {string | null} */
    reviewStarted = null;

  /* Utilities */
  /**
   * @param {string} id
   * @returns {HTMLElement | null}
   */
  function r(id) {
    return _root ? /** @type {HTMLElement} */ (_root).querySelector('#rv-' + id) : null;
  }
  /**
   * @param {unknown} s
   */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function today() {
    return global.QuilynProgress.localDay(new Date());
  }
  /**
   * @param {string} ds local day, YYYY-MM-DD
   * @param {number} n
   */
  function addDays(ds, n) {
    var d = new Date(ds + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return global.QuilynProgress.localDay(d);
  }
  /**
   * @param {string[]} a
   * @param {string[]} b
   */
  function setsEqual(a, b) {
    if (a.length !== b.length) return false;
    return a.slice().sort().join('|') === b.slice().sort().join('|');
  }
  /**
   * @template T
   * @param {T[]} arr
   * @returns {T[]}
   */
  function shuffle(arr) {
    var a = arr.slice(),
      i,
      j,
      t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  function scrollTop() {
    if (_root) window.scrollTo(0, 0);
  }

  function getTrack() {
    const route = global.QuilynAssessmentRoute;
    return mountedTrack || (route?.area === 'review' && route.trackId) || global.PegaStore?.state.activeTrack || 'PSA';
  }

  /** @param {string} [suffix] */
  function reviewHref(suffix) {
    return global.QuilynRoutes.assessment(getTrack(), 'review', suffix);
  }

  /**
   * @param {string} id
   */
  function showSec(id) {
    ['loading', 'error', 'empty', 'dashboard', 'session', 'summary'].forEach(function (s) {
      var el = r(s);
      if (el) el.classList.toggle('v-hide', s !== id);
    });
    if (global.Event) global.dispatchEvent(new global.Event('quilyn-assessment-phase'));
  }

  function returnToDashboard() {
    showSec('dashboard');
    renderDashboard();
    r('lobby-title')?.focus({ preventScroll: true });
    scrollTop();
  }

  /* SRS state */
  /**
   * @returns {ExamReviewState}
   */
  function loadSRS() {
    if (global.PegaStore) {
      var t = getTrack();
      if (!global.PegaStore.state.tracks[t]) global.PegaStore.state.tracks[t] = { mock: {}, srs: {} };
      var stateSrs = global.PegaStore.state.tracks[t].srs;
      if (!stateSrs) {
        stateSrs = {};
        global.PegaStore.state.tracks[t].srs = stateSrs;
      }
      if (!stateSrs.cards) stateSrs.cards = {};
      if (!stateSrs.surpriseIds) stateSrs.surpriseIds = [];
      if (!stateSrs.streak) stateSrs.streak = 0;
      return /** @type {ExamReviewState} */ (stateSrs);
    }
    return { cards: {}, streak: 0, lastStudyDate: null, surpriseIds: [] };
  }
  function saveSRS() {
    /* Auto-persisted by ES6 Proxy */
  }

  /* Due logic */
  /**
   * @param {string} key
   */
  function isDue(key) {
    var c = srs.cards[key];
    return !c || c.dueDate <= today();
  }
  function getDueKeys() {
    var keys = Object.keys(cardBank).filter(isDue);
    keys.sort(function (a, b) {
      var da = srs.cards[a] ? srs.cards[a].dueDate : '2000-01-01';
      var db = srs.cards[b] ? srs.cards[b].dueDate : '2000-01-01';
      return da < db ? -1 : da > db ? 1 : 0;
    });
    return keys;
  }
  function currentStreak() {
    return srs.lastStudyDate === today() || srs.lastStudyDate === addDays(today(), -1) ? srs.streak || 0 : 0;
  }
  /**
   * @param {string} key
   */
  function mastered(key) {
    return !!srs.cards[key] && srs.cards[key].box === 5;
  }
  /**
   * @param {string[]} keys
   * @param {number} limit
   */
  function balanced(keys, limit) {
    /** @type {Record<string, string[]>} */
    var groups = {};
    keys.forEach(function (k) {
      var m = cardBank[k].moduleId;
      (groups[m] || (groups[m] = [])).push(k);
    });
    var modules = shuffle(Object.keys(groups)),
      /** @type {string[]} */
      result = [];
    while (result.length < limit && modules.length) {
      modules = modules.filter(function (m) {
        if (result.length >= limit) return true;
        result.push(/** @type {string} */ (groups[m].shift()));
        return groups[m].length > 0;
      });
    }
    return result;
  }
  function selectSession() {
    var due = getDueKeys(),
      seen = due.filter(function (k) {
        return !!srs.cards[k];
      });
    var fresh = shuffle(
      due.filter(function (k) {
        return !srs.cards[k];
      }),
    );
    var priority = (srs.surpriseIds || []).filter(function (k) {
      return seen.includes(k) && srs.cards[k].box === 1;
    });
    var chosen = balanced(priority, Math.ceil(SESSION_SIZE / 3));
    var reviewLimit = fresh.length ? Math.ceil(SESSION_SIZE * 0.7) : SESSION_SIZE;
    chosen = chosen.concat(
      balanced(
        seen.filter(function (k) {
          return !chosen.includes(k);
        }),
        Math.max(0, reviewLimit - chosen.length),
      ),
    );
    chosen = chosen.concat(balanced(fresh, SESSION_SIZE - chosen.length));
    chosen = chosen.concat(
      balanced(
        seen.filter(function (k) {
          return !chosen.includes(k);
        }),
        SESSION_SIZE - chosen.length,
      ),
    );
    return shuffle(chosen);
  }
  function getStats() {
    var t = today(),
      due = 0,
      nw = 0,
      mastered = 0;
    Object.keys(cardBank).forEach(function (k) {
      var c = srs.cards[k];
      if (!c) {
        nw++;
        return;
      }
      if (c.box === 5) mastered++;
      if (c.dueDate <= t) due++;
    });
    return { total: Object.keys(cardBank).length, due: due, newCards: nw, mastered: mastered };
  }

  /* Grading */
  /**
   * @param {string} key
   * @param {boolean} correct
   * @param {string} conf 'guess', 'unsure' or 'sure'
   */
  function gradeCard(key, correct, conf) {
    var t = today();
    if (!srs.cards[key]) srs.cards[key] = { box: 1, dueDate: t, totalSeen: 0, totalCorrect: 0, surpriseCount: 0 };
    var c = srs.cards[key];
    c.totalSeen = (c.totalSeen || 0) + 1;
    var wasSurprise = conf === 'sure' && !correct;
    if (correct) {
      if (conf === 'sure') {
        c.box = Math.min(5, (c.box || 1) + 1);
        srs.surpriseIds = (srs.surpriseIds || []).filter(function (k) {
          return k !== key;
        });
      }
      c.totalCorrect = (c.totalCorrect || 0) + 1;
    } else {
      c.box = 1;
      if (wasSurprise) {
        c.surpriseCount = (c.surpriseCount || 0) + 1;
        srs.surpriseIds = [key]
          .concat(
            (srs.surpriseIds || []).filter(function (k) {
              return k !== key;
            }),
          )
          .slice(0, 20);
      }
    }
    c.dueDate = addDays(t, BOX_DAYS[(c.box || 1) - 1]);
    if (srs.lastStudyDate !== t) {
      srs.streak = srs.lastStudyDate === addDays(t, -1) ? (srs.streak || 0) + 1 : 1;
      srs.lastStudyDate = t;
    }
    saveSRS();
    global.QuilynProgress.activity('review', getTrack(), key);
    return wasSurprise;
  }

  /* Session */
  function startSession() {
    if (global.QuilynJournal) global.QuilynJournal.abandon(reviewAttempt);
    var due = getDueKeys();
    if (due.length === 0) {
      renderDashboard();
      showSec('dashboard');
      return;
    }
    session = selectSession();
    sessIdx = 0;
    sessResults = [];
    reviewAttempt = global.QuilynJournal ? global.QuilynJournal.id() : null;
    reviewStarted = new Date().toISOString();
    var sessionTrack = r('session-track');
    if (sessionTrack) sessionTrack.textContent = r('track')?.textContent || getTrack();
    showSec('session');
    var st = r('scnt-tot');
    if (st) st.textContent = /** @type {string} */ (/** @type {unknown} */ (session.length));
    renderQ(0);
  }

  /** @param {{ moduleId: string, q: ExamQuizQuestion }} entry */
  function cardDomain(entry) {
    return entry.q.examDomain || MOD_DOMAIN[entry.moduleId] || 'General';
  }

  var cardGraded = false;
  /**
   * @param {number} idx
   */
  function renderQ(idx) {
    cardGraded = false;
    var key = session[idx];
    var entry = cardBank[key];
    var q = entry.q;
    var isMulti = q.type === 'multi-select';
    var box = srs.cards[key] ? srs.cards[key].box : 1;
    var domain = cardDomain(entry);
    currentSelected = [];
    currentQ = q;
    currentKey = key;
    var sc = r('scnt-cur');
    if (sc) sc.textContent = /** @type {string} */ (/** @type {unknown} */ (idx + 1));
    var sb = r('sprg-bar');
    if (sb) sb.style.width = (idx / session.length) * 100 + '%';
    var boxDots = [1, 2, 3, 4, 5]
      .map(function (b) {
        return '<span' + (b <= box ? ' class="on"' : '') + '></span>';
      })
      .join('');
    var optsHtml = q.options
      .map(function (o, i) {
        return (
          '<div class="opt ' +
          (isMulti ? 'multi' : 'single') +
          '" data-id="' +
          esc(o.id) +
          '"><span class="mk">' +
          LETTERS[i] +
          '</span><span class="ot">' +
          esc(o.text) +
          '</span></div>'
        );
      })
      .join('');
    var hintHtml = q.hint
      ? '<button class="v-btn hint-btn" id="rv-hint-btn" aria-controls="rv-hintbox" aria-expanded="false">Hint</button><div class="hintbox" id="rv-hintbox">' +
        esc(q.hint) +
        '</div>'
      : '';
    var selectLabel = isMulti ? esc(domain) + ' · Select ' + (q.selectCount || q.correctOptions.length) : esc(domain);
    var qn = r('qcontainer');
    if (!qn) return;
    qn.innerHTML =
      '<div class="qcard">' +
      '<div class="qmeta">' +
      '<span class="qdom' +
      (isMulti ? ' multi' : '') +
      '">' +
      selectLabel +
      '</span>' +
      '<span class="qboxdots">Box ' +
      box +
      ': ' +
      boxDots +
      '</span>' +
      '</div>' +
      '<div class="qmod">' +
      esc(entry.moduleName) +
      '</div>' +
      '<h3 class="qstem" tabindex="-1">' +
      esc(q.scenario) +
      '</h3>' +
      '<div class="opts-wrap">' +
      optsHtml +
      '</div>' +
      hintHtml +
      '<div class="conf-wrap" id="rv-conf-wrap">' +
      '<p>How confident are you in your answer?</p>' +
      '<div class="conf-btns">' +
      '<button class="cbtn g" data-conf="guess">Guessing</button>' +
      '<button class="cbtn u" data-conf="unsure">Unsure</button>' +
      '<button class="cbtn s" data-conf="sure">Confident</button>' +
      '</div>' +
      '</div>' +
      '<div class="verdict" id="rv-verdict"></div>' +
      '<div class="rationale" id="rv-rationale"><b>Rationale:</b> ' +
      esc(q.rationale) +
      (global.QuilynJournal
        ? global.QuilynJournal.feedbackHTML(global.QuilynJournal.quizQuestion(getTrack(), entry.moduleId, q, domain))
        : '') +
      '</div>' +
      '<div class="btn-row">' +
      '<button class="v-btn v-primary v-hide" id="rv-btn-next">' +
      (idx + 1 < session.length ? 'Next card' : 'Results') +
      '</button>' +
      '</div>' +
      '</div>';

    var optEls = qn.querySelectorAll('.opt');
    optEls.forEach(function (el) {
      el.addEventListener('click', function () {
        if (el.classList.contains('dis')) return;
        var id = /** @type {string} */ (el.getAttribute('data-id'));
        if (isMulti) {
          var pos = currentSelected.indexOf(id);
          if (pos >= 0) {
            currentSelected.splice(pos, 1);
            el.classList.remove('sel');
          } else {
            currentSelected.push(id);
            el.classList.add('sel');
          }
        } else {
          currentSelected = [id];
          optEls.forEach(function (x) {
            x.classList.remove('sel');
          });
          el.classList.add('sel');
        }
        var ready = isMulti
          ? currentSelected.length === (q.selectCount || q.correctOptions.length)
          : currentSelected.length === 1;
        var cw = /** @type {HTMLElement} */ (_root).querySelector('#rv-conf-wrap');
        if (cw) cw.classList.toggle('show', ready);
      });
    });
    qn.querySelectorAll('.cbtn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        submitConf(/** @type {string} */ (btn.getAttribute('data-conf')));
      });
    });
    var hb = qn.querySelector('#rv-hint-btn');
    if (hb)
      hb.addEventListener('click', function () {
        var hbox = /** @type {HTMLElement} */ (_root).querySelector('#rv-hintbox');
        if (hbox && hb) hb.setAttribute('aria-expanded', String(hbox.classList.toggle('show')));
      });
    var nb = qn.querySelector('#rv-btn-next');
    if (nb) nb.addEventListener('click', advanceSession);
    /** @type {HTMLElement} */ (qn.querySelector('.qstem')).focus({ preventScroll: true });
    scrollTop();
  }

  /**
   * @param {string} conf
   */
  function submitConf(conf) {
    if (
      cardGraded ||
      !currentQ ||
      currentSelected.length !==
        (currentQ.type === 'multi-select' ? currentQ.selectCount || currentQ.correctOptions.length : 1)
    )
      return;
    cardGraded = true;
    var q = currentQ;
    var key = /** @type {string} */ (currentKey);
    var qn = r('qcontainer');
    if (!qn) return;
    qn.querySelectorAll('.opt').forEach(function (el) {
      el.classList.add('dis');
    });
    var cw = /** @type {HTMLElement} */ (_root).querySelector('#rv-conf-wrap');
    if (cw) cw.classList.remove('show');
    var isCorrect = setsEqual(currentSelected, q.correctOptions);
    var wasSurprise = gradeCard(key, isCorrect, conf);
    if (global.QuilynJournal)
      global.QuilynJournal.record(
        {
          id: /** @type {string} */ (reviewAttempt),
          track: getTrack(),
          kind: 'review',
          mode: 'practice',
          name: 'Smart Review',
          total: session.length,
          startedAt: /** @type {string} */ (reviewStarted),
          status: sessIdx === session.length - 1 ? 'completed' : 'in-progress',
        },
        [
          {
            snapshot: global.QuilynJournal.quizQuestion(
              getTrack(),
              cardBank[key].moduleId,
              q,
              MOD_DOMAIN[cardBank[key].moduleId],
            ),
            selected: currentSelected.slice(),
            conf: conf,
          },
        ],
      );
    qn.querySelectorAll('.opt').forEach(function (el) {
      var id = /** @type {string} */ (el.getAttribute('data-id'));
      var inAns = q.correctOptions.indexOf(id) >= 0;
      var picked = currentSelected.indexOf(id) >= 0;
      if (inAns) {
        el.classList.add('cor');
      } else if (picked) {
        el.classList.add('wrg');
      }
    });
    var vEl = /** @type {HTMLElement} */ (_root).querySelector('#rv-verdict');
    if (vEl) {
      vEl.classList.add('show');
      if (isCorrect) {
        var confNote = conf === 'sure' ? ' · Moved up one box' : ' · Box unchanged';
        vEl.className = 'verdict ok show';
        vEl.textContent = 'Correct' + confNote;
      } else {
        var ansL = q.correctOptions
          .map(function (cid) {
            var i = q.options.findIndex(function (o) {
              return o.id === cid;
            });
            return LETTERS[i];
          })
          .join(', ');
        var msg =
          q.type === 'multi-select'
            ? 'Incorrect (no partial credit). Correct set: ' + ansL
            : 'Incorrect. Correct answer: ' + ansL;
        vEl.className = 'verdict no show';
        vEl.innerHTML = esc(msg) + (wasSurprise ? ' <span class="surp-badge">Priority review</span>' : '');
      }
    }
    var rat = /** @type {HTMLElement} */ (_root).querySelector('#rv-rationale');
    if (rat) rat.classList.add('show');
    var nb = r('btn-next');
    if (nb) nb.classList.remove('v-hide');
    var sb = r('sprg-bar');
    if (sb) sb.style.width = ((sessIdx + 1) / session.length) * 100 + '%';
    sessResults.push({ key: key, correct: isCorrect, conf: conf, wasSurprise: wasSurprise });
    nb?.focus();
  }

  function advanceSession() {
    sessIdx++;
    if (sessIdx >= session.length) {
      renderSummary();
      return;
    }
    renderQ(sessIdx);
  }

  /** @param {boolean} [endedEarly] */
  function renderSummary(endedEarly) {
    showSec('summary');
    var total = sessResults.length;
    var correct = sessResults.filter(function (r) {
      return r.correct;
    }).length;
    var surprises = sessResults.filter(function (r) {
      return r.wasSurprise;
    }).length;
    var pct = total ? Math.round((correct / total) * 100) : 0;
    var promoted = sessResults.filter(function (r) {
      return r.correct && r.conf === 'sure';
    }).length;
    var pctClass = pct >= 70 ? 'ok' : pct >= 50 ? 'brand' : 'bad';
    var sg = r('sum-grid');
    if (sg)
      sg.innerHTML =
        '<div class="sum-stat"><div class="big ' +
        pctClass +
        '">' +
        pct +
        '%</div><div class="slbl">Accuracy</div></div>' +
        '<div class="sum-stat"><div class="big brand">' +
        correct +
        ' / ' +
        total +
        '</div><div class="slbl">Correct / Total</div></div>' +
        '<div class="sum-stat"><div class="big ok">' +
        promoted +
        '</div><div class="slbl">Cards promoted</div></div>' +
        '<div class="sum-stat"><div class="big surp">' +
        surprises +
        '</div><div class="slbl">Confident misses</div></div>';
    var sd = r('sum-surp');
    if (sd) {
      if (surprises > 0) {
        var st = r('sum-surp-title');
        if (st) st.textContent = surprises + ' surprise error' + (surprises > 1 ? 's' : '') + ' this session';
        sd.classList.remove('v-hide');
      } else {
        sd.classList.add('v-hide');
      }
    }
    var heading = r('summary')?.querySelector('h2');
    if (heading) {
      heading.textContent = endedEarly ? 'Session ended early' : 'Session complete';
      heading.focus({ preventScroll: true });
    }
    scrollTop();
  }

  /* Dashboard */
  function renderDashboard() {
    var progress = global.QuilynAssessmentRoute?.page === 'progress';
    /** @type {HTMLElement} */ (r('lobby')).hidden = progress;
    /** @type {HTMLElement} */ (r('detail')).hidden = !progress;
    var stats = getStats();
    var sr = r('stats-row');
    if (sr)
      sr.innerHTML =
        '<div class="stat-box"><div class="num brand">' +
        stats.due +
        '</div><div class="lbl">Due Today</div></div>' +
        '<div class="stat-box"><div class="num">' +
        stats.newCards +
        '</div><div class="lbl">New Cards</div></div>' +
        '<div class="stat-box"><div class="num ok">' +
        stats.mastered +
        '</div><div class="lbl">Mastered</div></div>' +
        '<div class="stat-box"><div class="num">' +
        stats.total +
        '</div><div class="lbl">Total Cards</div></div>' +
        '<div class="stat-box"><div class="num warn">' +
        currentStreak() +
        '</div><div class="lbl">Day Streak</div></div>';
    var available = stats.due + stats.newCards;
    var note = r('session-note');
    if (note)
      note.textContent = !available
        ? 'Nothing left to review today. See how your topics are progressing below.'
        : stats.due
          ? stats.due +
            (stats.due === 1 ? ' card is' : ' cards are') +
            ' due. Your session prioritizes scheduled reviews and mixes in new cards when available.'
          : 'No cards due. Explore new questions at your own pace.';
    var btnStart = /** @type {HTMLButtonElement | null} */ (r('btn-start'));
    if (btnStart) {
      if (available === 0) {
        btnStart.textContent = 'All caught up today';
        btnStart.disabled = true;
      } else {
        btnStart.textContent = 'Review ' + Math.min(available, SESSION_SIZE) + (available === 1 ? ' Card' : ' Cards');
        btnStart.disabled = false;
      }
    }
    var dg = r('domain-grid');
    if (dg)
      dg.innerHTML = DOMAINS.map(function (dom) {
        var keys = Object.keys(cardBank).filter(function (k) {
          return cardDomain(cardBank[k]) === dom;
        });
        var count = keys.filter(mastered).length;
        var pct = keys.length ? Math.round((count / keys.length) * 100) : 0;
        return (
          '<div class="drow"><div class="dmeta"><span class="dname">' +
          esc(dom) +
          '</span><span class="dpct">' +
          pct +
          '% (' +
          count +
          '/' +
          keys.length +
          ')</span></div><div class="dbar"><i style="width:' +
          pct +
          '%"></i></div></div>'
        );
      }).join('');
    var surpIds = (srs.surpriseIds || []).slice(0, 10);
    var cardSurp = r('card-surp');
    if (cardSurp) {
      if (surpIds.length > 0) {
        cardSurp.classList.remove('v-hide');
        var sl = r('surp-list');
        if (sl)
          sl.innerHTML = surpIds
            .map(function (key) {
              var e = cardBank[key];
              if (!e) return '';
              var stem = e.q.scenario.length > 110 ? e.q.scenario.slice(0, 110) + '…' : e.q.scenario;
              return '<li><span><span class="smod">' + esc(e.moduleName) + '</span>' + esc(stem) + '</span></li>';
            })
            .filter(Boolean)
            .join('');
      } else {
        cardSurp.classList.add('v-hide');
      }
    }
    renderSidebarStats();
  }

  /* Sidebar */
  function renderSidebarStats() {
    if (!_sidebarEl) return;
    var stats = getStats();
    _sidebarEl.innerHTML =
      '<li class="pa-shell-sidebar-item pa-shell-sidebar-header">Overview</li>' +
      '<li><div class="rv-sidebar-stat"><span>Due Today</span><b>' +
      stats.due +
      '</b></div></li>' +
      '<li><div class="rv-sidebar-stat"><span>New Cards</span><b>' +
      stats.newCards +
      '</b></div></li>' +
      '<li><div class="rv-sidebar-stat"><span>Mastered</span><b>' +
      stats.mastered +
      '</b></div></li>' +
      '<li><div class="rv-sidebar-stat"><span>Total</span><b>' +
      stats.total +
      '</b></div></li>' +
      '<li><div class="rv-sidebar-stat"><span>Streak</span><b>' +
      currentStreak() +
      '</b></div></li>' +
      '<li>' +
      '<button type="button" id="rv-sb-start" class="pa-shell-sidebar-item"' +
      (stats.due + stats.newCards
        ? '>Review ' + Math.min(stats.due + stats.newCards, SESSION_SIZE) + ' Cards'
        : ' disabled>All caught up today') +
      '</button>' +
      '</li>';
    var sbStart = _sidebarEl.querySelector('#rv-sb-start');
    if (sbStart)
      sbStart.addEventListener('click', function () {
        showSec('session');
        startSession();
      });
  }

  /* View HTML */
  function getHTML() {
    return (
      '<div class="pa-view pa-view--review">' +
      /* loading */
      '<section id="rv-loading">' +
      '<div class="loading-state">' +
      '<div class="spinner"></div>' +
      '<div>Loading question bank…</div>' +
      '<div id="rv-load-prog"></div>' +
      '</div>' +
      '</section>' +
      /* error */
      '<section id="rv-error" class="v-hide">' +
      '<div class="err-box">' +
      '<b>Failed to load</b>' +
      '<p>Check your connection and reopen Smart Review to load this question bank.</p>' +
      '<div id="rv-err-detail"></div>' +
      '</div>' +
      '</section>' +
      /* empty state */
      '<section id="rv-empty" class="v-hide">' +
      '<div class="v-empty-state">' +
      '<h2>Coming soon</h2>' +
      '<p class="v-muted">Smart Review flashcards for this track are currently being authored and will be available in a future update.</p>' +
      '</div>' +
      '</section>' +
      /* dashboard */
      '<section id="rv-dashboard" class="v-hide">' +
      '<div>' +
      '<div id="rv-lobby"><header class="assessment-scene"><a class="assessment-track" href="#' +
      esc(encodeURIComponent(getTrack())) +
      '"><svg class="i" aria-hidden="true"><use href="#i-path"/></svg><span id="rv-track"></span></a><h2 id="rv-lobby-title" tabindex="-1">Smart Review</h2><p id="rv-session-note"></p><button class="v-btn v-primary" id="rv-btn-start">Start review</button></header><nav class="journey-links"><a href="' +
      esc(reviewHref('progress')) +
      '">Review progress</a><a href="#mistakes">Mistakes notebook</a></nav></div><div id="rv-detail" hidden><a class="route-back" href="' +
      esc(reviewHref()) +
      '">Back to Smart Review</a><h2 id="rv-progress-title" class="review-heading" tabindex="-1">Review progress</h2><p id="rv-track-detail"></p>' +
      '<div class="stats-row" id="rv-stats-row"></div><div class="review-board"><div class="v-card">' +
      '<h2>Topic mastery</h2><p class="v-muted">Cards reach mastery in Box 5. These counts show your progress, not exam weights.</p>' +
      '<div class="domain-grid" id="rv-domain-grid"></div>' +
      '</div>' +
      '<aside class="review-guide"><h2>Next review</h2><p>Each confident, correct answer moves a card one step further.</p>' +
      '<ol class="review-days" aria-label="Review intervals"><li>Today</li><li>2 days</li><li>4 days</li><li>8 days</li><li>16 days</li></ol>' +
      '<nav class="assessment-links"><a href="#history"><svg class="i" aria-hidden="true"><use href="#i-trending-up"/></svg>Attempt history</a><a href="#mistakes"><svg class="i" aria-hidden="true"><use href="#i-book"/></svg>Mistakes notebook</a></nav></aside></div>' +
      '<div class="v-card v-hide" id="rv-card-surp">' +
      '<h2>Confident misses <span>(last 10)</span></h2>' +
      '<p>You felt confident about these answers. Review them first next time.</p>' +
      '<ul class="surp-list" id="rv-surp-list"></ul>' +
      '</div>' +
      '<div class="v-card">' +
      '<details class="info-box"><summary>How review scheduling works</summary>' +
      '<p>Each session mixes due and new cards across modules. A confident correct answer moves a card up one box. Review intervals grow from today to 2, 4, 8 and 16 days.</p>' +
      '<p>If you guessed correctly or felt unsure, the card stays in its box. A wrong answer sends it back to Box 1. Confident mistakes get priority.</p></details></div>' +
      '<details class="rv-data-management"><summary>Manage review data</summary><p>Reset spaced repetition for this track only. Quiz scores, bookmarks and attempt history are kept. Export a backup in Settings first.</p><button class="v-btn v-danger" id="rv-btn-reset">Reset this track’s review progress</button></details></div></div>' +
      '</section>' +
      /* session */
      '<section id="rv-session" class="v-hide" data-assessment-focus>' +
      '<div class="sess-bar">' +
      '<div class="sprg"><i id="rv-sprg-bar"></i></div>' +
      '<span class="scnt"><b id="rv-scnt-cur">1</b> / <b id="rv-scnt-tot">15</b></span>' +
      '<button class="v-btn" id="rv-btn-quit">Exit review</button>' +
      '</div>' +
      '<p class="v-muted" id="rv-session-track"></p>' +
      '<div id="rv-qcontainer"></div>' +
      '</section>' +
      /* summary */
      '<section id="rv-summary" class="v-hide">' +
      '<div class="v-card">' +
      '<h2 tabindex="-1">Session complete</h2>' +
      '<p class="v-muted" id="rv-summary-track"></p>' +
      '<div class="sum-grid" id="rv-sum-grid"></div>' +
      '<div id="rv-sum-surp" class="v-hide">' +
      '<b id="rv-sum-surp-title">Surprise errors detected</b>' +
      '<p>These cards were reset to Box 1 and added to your priority queue.</p>' +
      '</div>' +
      '<div class="v-row">' +
      '<button class="v-btn v-primary" id="rv-btn-newsess">New session</button>' +
      '<button class="v-btn" id="rv-btn-todash">Back to Smart Review</button>' +
      '</div>' +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  /** @type {HTMLElement | null} */
  var _sidebarEl = null;

  /* Public API */
  var generation = 0;
  /**
   * @param {HTMLElement} contentEl
   * @param {HTMLElement | null} [sidebarEl]
   */
  function mount(contentEl, sidebarEl) {
    var request = ++generation;
    /* Reset state from any prior mount */
    cardBank = {};
    srs = /** @type {ExamReviewState} */ ({});
    session = [];
    sessIdx = 0;
    sessResults = [];
    currentSelected = [];
    currentQ = null;
    currentKey = null;
    _root = null;
    _sidebarEl = sidebarEl || null;
    const route = global.QuilynAssessmentRoute;
    mountedTrack = route?.area === 'review' ? route.trackId : global.PegaStore?.state.activeTrack || null;
    if (route?.page === 'unavailable') {
      contentEl.innerHTML =
        '<section class="pa-empty"><h1 tabindex="-1">Review page unavailable</h1><p>' +
        '<a href="' +
        esc(reviewHref()) +
        '">Back to Smart Review</a></p></section>';
      contentEl.querySelector('h1')?.focus();
      return;
    }

    contentEl.innerHTML = getHTML();
    /** @type {HTMLElement} */ (document.getElementById('paContent')).focus({ preventScroll: true });
    _root = /** @type {HTMLElement | null} */ (contentEl.querySelector('.pa-view--review'));

    srs = loadSRS();

    /* Wire buttons */
    var btnStart = r('btn-start');
    if (btnStart) btnStart.addEventListener('click', startSession);
    var btnReset = r('btn-reset');
    if (btnReset)
      btnReset.addEventListener('click', function () {
        if (
          confirm(
            'Reset review progress for the current track? Quiz scores, bookmarks and attempt history will be kept. This cannot be undone.',
          )
        ) {
          if (global.PegaStore) {
            var t = getTrack();
            if (!global.PegaStore.state.tracks[t]) global.PegaStore.state.tracks[t] = { mock: {}, srs: {} };
            global.PegaStore.state.tracks[t].srs = { cards: {}, streak: 0, lastStudyDate: null, surpriseIds: [] };
            srs = /** @type {ExamReviewState} */ (global.PegaStore.state.tracks[t].srs);
          }
          renderDashboard();
        }
      });
    var btnQuit = r('btn-quit');
    if (btnQuit)
      btnQuit.addEventListener('click', function () {
        if (global.QuilynJournal) global.QuilynJournal.abandon(reviewAttempt);
        if (sessResults.length > 0) {
          renderSummary(sessResults.length < session.length);
        } else {
          returnToDashboard();
        }
      });
    var btnNew = r('btn-newsess');
    if (btnNew) btnNew.addEventListener('click', startSession);
    var btnToDash = r('btn-todash');
    if (btnToDash) btnToDash.addEventListener('click', returnToDashboard);

    if (sidebarEl) {
      sidebarEl.innerHTML = '<li><div class="rv-sidebar-stat"><span>Loading…</span></div></li>';
    }

    showSec('loading');

    var activeTrackId = getTrack();
    DOMAINS = [];
    Promise.all([
      global.QuilynRuntime.json('data/registry.json'),
      global.QuilynRuntime.learning ? global.QuilynRuntime.learning() : Promise.resolve(),
      global.QuilynRuntime.folio?.().catch(() => null),
    ])
      .then(function (results) {
        return results[0];
      })
      .then(function (/** @type {ExamRegistry} */ reg) {
        if (request !== generation) throw new Error('CANCELLED');
        var track = reg.tracks.filter(function (t) {
          return t.trackId === activeTrackId;
        })[0];
        if (!track) throw new Error(activeTrackId + ' track not found in registry.json');
        var title = global.QuilynFolio?.trackLabel(track) || track.trackName;
        var label = r('track');
        if (label) label.textContent = title;
        var detailLabel = r('track-detail');
        var summaryLabel = r('summary-track');
        if (summaryLabel) summaryLabel.textContent = title;
        if (detailLabel) detailLabel.textContent = title;
        var mods = track.modules.filter(function (m) {
          return m.ready !== false;
        });
        if (mods.length === 0) throw new Error('EMPTY_TRACK');
        var loaded = 0;
        var progEl = r('load-prog');
        if (progEl) progEl.textContent = '0 / ' + mods.length + ' modules';
        return Promise.all(
          mods.map(function (meta) {
            return global.QuilynRuntime.json(meta.file).then(function (/** @type {ExamModuleFile} */ data) {
              if (request !== generation) return;
              var mid = data.moduleId || meta.id;
              var mname = data.moduleTitle || meta.name;
              if (data.examDomain || meta.examDomain || meta.studyArea)
                MOD_DOMAIN[meta.id] = /** @type {string} */ (data.examDomain || meta.examDomain || meta.studyArea);
              (data.practiceQuiz || []).forEach(function (q) {
                cardBank[mid + '::' + q.questionId] = { moduleId: meta.id, moduleName: mname, q: q };
              });
              loaded++;
              if (progEl) progEl.textContent = loaded + ' / ' + mods.length + ' modules loaded';
            });
          }),
        );
      })
      .then(function () {
        if (request !== generation) return;
        DOMAINS = Array.from(
          new Set(
            Object.keys(cardBank).map(function (k) {
              return cardDomain(cardBank[k]);
            }),
          ),
        ).sort();
        if (Object.keys(cardBank).length === 0) {
          showSec('empty');
          if (sidebarEl) sidebarEl.innerHTML = '<li><div class="rv-sidebar-stat"><span>No cards</span></div></li>';
        } else {
          showSec('dashboard');
          renderDashboard();
          r(route?.page === 'progress' ? 'progress-title' : 'lobby-title')?.focus({ preventScroll: true });
        }
      })
      .catch(function (err) {
        if (request !== generation) return;
        if (err.message === 'EMPTY_TRACK') {
          showSec('empty');
          if (sidebarEl) sidebarEl.innerHTML = '<li><div class="rv-sidebar-stat"><span>No cards</span></div></li>';
          return;
        }
        showSec('error');
        var ed = r('err-detail');
        if (ed) ed.textContent = String(err);
      });
  }

  function unmount() {
    generation++;
    if (global.QuilynJournal) global.QuilynJournal.abandon(reviewAttempt);
    reviewAttempt = null;
    _root = null;
    mountedTrack = null;
    _sidebarEl = null;
    cardBank = {};
    srs = /** @type {ExamReviewState} */ ({});
    session = [];
    sessIdx = 0;
    sessResults = [];
    currentSelected = [];
    currentQ = null;
    currentKey = null;
  }

  class PegaReviewView extends HTMLElement {
    connectedCallback() {
      // The LMS shell sidebar is known globally
      mount(this, document.getElementById('paModList'));
    }
    disconnectedCallback() {
      if (_root && this.contains(_root)) unmount();
    }
  }

  global.ReviewView = { mount: mount, unmount: unmount };
  customElements.define('pega-review-view', PegaReviewView);
})(window);
