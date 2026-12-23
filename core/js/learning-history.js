/* Loaded on demand before learning interactions. Historical snapshots never mutate course content. */
(function (global) {
  'use strict';
  var KEY = 'quilyn_learning',
    LIMIT = 50,
    MAX_MISSES = 500;
  var kinds = ['quiz', 'mock', 'review', 'retry'],
    modes = ['practice', 'simulation'];
  function id() {
    return global.crypto && global.crypto.randomUUID
      ? global.crypto.randomUUID()
      : Date.now() + '-' + Math.random().toString(36).slice(2);
  }
  /**
   * @param {unknown} v
   * @param {number} n
   */
  function text(v, n) {
    return typeof v === 'string' && v.length <= n;
  }
  /**
   * @param {unknown} v
   */
  function date(v) {
    return typeof v === 'string' && Number.isFinite(Date.parse(v));
  }
  /**
   * @param {(string | number)[]} a
   * @param {(string | number)[]} b
   */
  function equal(a, b) {
    return JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
  }
  /**
   * @param {Pick<QlSnapshot, 'type' | 'scenario' | 'options' | 'correct'>} q
   */
  function signature(q) {
    return global.QuilynProgress.quizSignature({
      type: q.type,
      scenario: q.scenario,
      options: q.options,
      correctOptions: q.correct,
    });
  }
  /**
   * @param {QlFeedback} q
   * @param {string[]} ids
   * @returns {boolean}
   */
  function validFeedback(q, ids) {
    return (
      (q.lessonSection === undefined ||
        (text(q.lessonSection, 120) && /^[A-Za-z0-9-]{1,120}$/.test(q.lessonSection))) &&
      (q.explanationReviewedOn === undefined ||
        (/^\d{4}-\d{2}-\d{2}$/.test(q.explanationReviewedOn) && date(q.explanationReviewedOn))) &&
      (q.optionExplanations === undefined ||
        (q.optionExplanations &&
          typeof q.optionExplanations === 'object' &&
          !Array.isArray(q.optionExplanations) &&
          Object.keys(q.optionExplanations).length === ids.length &&
          ids.every(function (id) {
            return (
              Object.prototype.hasOwnProperty.call(q.optionExplanations, id) &&
              text(/** @type {Record<string, string>} */ (q.optionExplanations)[id], 2000) &&
              /** @type {Record<string, string>} */ (q.optionExplanations)[id].trim().length > 0
            );
          })))
    );
  }
  /**
   * @param {QlSnapshot} result
   * @param {QlFeedback} q
   */
  function feedbackFields(result, q) {
    if (q.lessonSection !== undefined) result.lessonSection = q.lessonSection;
    if (q.optionExplanations !== undefined) result.optionExplanations = Object.assign({}, q.optionExplanations);
    if (q.explanationReviewedOn !== undefined) result.explanationReviewedOn = q.explanationReviewedOn;
    return result;
  }
  /**
   * @param {QlSnapshot} q
   */
  function validQuestion(q) {
    return (
      q &&
      text(q.key, 20000) &&
      text(q.track, 80) &&
      /^[A-Za-z0-9-]+$/.test(q.track) &&
      text(q.moduleId, 120) &&
      text(q.questionId, 120) &&
      text(q.domain, 200) &&
      text(q.scenario, 20000) &&
      text(q.rationale, 20000) &&
      text(q.source, 2000) &&
      (!q.source || /^https:\/\//.test(q.source)) &&
      ['single-select', 'multi-select'].includes(q.type) &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      q.options.length <= 12 &&
      q.options.every(function (o) {
        return o && text(o.id, 120) && text(o.text, 20000);
      }) &&
      new Set(
        q.options.map(function (o) {
          return o.id;
        }),
      ).size === q.options.length &&
      Array.isArray(q.correct) &&
      q.correct.length > 0 &&
      q.correct.every(function (a) {
        return q.options.some(function (o) {
          return o.id === a;
        });
      }) &&
      new Set(q.correct).size === q.correct.length &&
      (q.type !== 'single-select' || q.correct.length === 1) &&
      text(q.signature, 100000) &&
      signature(q) === q.signature &&
      validFeedback(
        q,
        q.options.map(function (o) {
          return o.id;
        }),
      )
    );
  }
  /**
   * @param {QlAnswerRow} r
   */
  function validRow(r) {
    return (
      r &&
      (r.slot === undefined || text(r.slot, 200)) &&
      validQuestion(r.snapshot) &&
      Array.isArray(r.selected) &&
      new Set(r.selected).size === r.selected.length &&
      r.selected.every(function (a) {
        return r.snapshot.options.some(function (o) {
          return o.id === a;
        });
      }) &&
      (r.snapshot.type !== 'single-select' || r.selected.length <= 1) &&
      [null, 'guess', 'unsure', 'sure'].includes(r.conf)
    );
  }
  /**
   * @param {QlJournal} state
   */
  function bytes(state) {
    return new TextEncoder().encode(JSON.stringify(state)).length;
  }
  /**
   * @param {QlJournal} state
   */
  function valid(state) {
    if (
      !state ||
      state.version !== 1 ||
      !Array.isArray(state.attempts) ||
      state.attempts.length > LIMIT ||
      !state.mistakes ||
      typeof state.mistakes !== 'object' ||
      Array.isArray(state.mistakes)
    )
      return false;
    var keys = Object.keys(state.mistakes);
    if (keys.length > MAX_MISSES || bytes(state) > 2000000) return false;
    return (
      state.attempts.every(function (a) {
        return (
          a &&
          text(a.id, 200) &&
          text(a.track, 80) &&
          text(a.name, 500) &&
          kinds.includes(a.kind) &&
          modes.includes(a.mode) &&
          ['in-progress', 'completed', 'abandoned'].includes(a.status) &&
          date(a.startedAt) &&
          date(a.updatedAt) &&
          Number.isInteger(a.total) &&
          a.total > 0 &&
          a.total <= 200 &&
          Number.isFinite(a.elapsedSeconds) &&
          a.elapsedSeconds >= 0 &&
          a.elapsedSeconds <= 86400 * 365 &&
          Array.isArray(a.rows) &&
          a.rows.length <= a.total &&
          a.rows.every(validRow) &&
          new Set(
            a.rows.map(function (r) {
              return r.slot || r.snapshot.key;
            }),
          ).size === a.rows.length &&
          a.rows.every(function (r) {
            return validRow(r) && r.snapshot.track === a.track;
          })
        );
      }) &&
      new Set(
        state.attempts.map(function (a) {
          return a.id;
        }),
      ).size === state.attempts.length &&
      keys.every(function (k) {
        var m = state.mistakes[k];
        return (
          validRow(m) &&
          m.snapshot.key === k &&
          date(m.lastAt) &&
          Number.isInteger(m.failures) &&
          m.failures > 0 &&
          typeof m.resolved === 'boolean' &&
          kinds.includes(m.kind)
        );
      })
    );
  }
  /**
   * @returns {QlJournal}
   */
  function read() {
    return global.QuilynProgress.read(KEY, { version: 1, attempts: [], mistakes: {} });
  }
  /**
   * @param {string} track
   * @param {string} module
   * @param {QlQuizQuestion} q
   * @param {string} [domain]
   * @returns {QlSnapshot}
   */
  function quizQuestion(track, module, q, domain) {
    if (q.learningSnapshot) return q.learningSnapshot;
    var result = /** @type {QlSnapshot} */ ({
      key: track + '/' + module + '/' + q.questionId,
      track: track,
      moduleId: module || '',
      questionId: q.questionId,
      domain: q.examDomain || domain || 'General',
      type: q.type,
      scenario: q.scenario,
      options: q.options.map(function (o) {
        return { id: o.id, text: o.text };
      }),
      correct: q.correctOptions.slice(),
      rationale: q.rationale || '',
      source: global.QuilynRuntime.safeUrl(q.sourceUrl || q.src || ''),
    });
    if (!q.sourceUrl && !q.src) result.source = '';
    result.signature = signature(result);
    return feedbackFields(result, q);
  }
  /**
   * @param {string} track
   * @param {string} name
   * @param {QlMockQuestion} q
   * @param {number} index
   */
  function mockQuestion(track, name, q, index) {
    var result = /** @type {QlSnapshot} */ ({
      track: track,
      moduleId: q.sourceModuleId || '',
      questionId: q.sourceQuestionId || q.questionId || 'Q' + (index + 1),
      domain: q.d || 'General',
      type: q.a.length > 1 ? 'multi-select' : 'single-select',
      scenario: q.q,
      options: q.o.map(function (v, i) {
        return { id: String.fromCharCode(65 + i), text: v };
      }),
      correct: q.a.map(function (i) {
        return String.fromCharCode(65 + i);
      }),
      rationale: q.r || '',
      source: q.src || '',
    });
    result.signature = signature(result);
    result.key =
      q.sourceModuleId && q.sourceQuestionId
        ? track + '/' + q.sourceModuleId + '/' + q.sourceQuestionId
        : track + '/mock/' + result.signature;
    return feedbackFields(result, q);
  }
  // Numeric mock answers predate the one-time content rewrite. Map a copy so
  // backups and stored originals remain intact until the resumed attempt saves.
  /**
   * @template {QlMockSaved | null | undefined} T
   * @param {T} saved
   * @param {QlMockQuestion[]} questions
   * @param {((questions: QlMockQuestion[]) => string) | null} [bankSignature]
   * @returns {T}
   */
  function migrateMockState(saved, questions, bankSignature) {
    if (!saved || saved.optionOrderVersion === 1 || saved.answers.length !== questions.length) return saved;
    // An editorial correction can change answer meaning. Preserve the original
    // attempt through recovery rather than reinterpret its checked answers.
    if (
      questions.some(function (q) {
        return q.answerReviewVersion === 1;
      })
    )
      return Object.assign({}, saved, { requiresContentReview: true });
    var oldQuestions = questions.map(function (q) {
      var order =
        q.previousOrder ||
        q.o.map(function (_, i) {
          return i;
        });
      var /** @type {string[]} */ options = [];
      order.forEach(function (old, i) {
        options[old] = q.o[i];
      });
      return Object.assign({}, q, {
        o: options,
        a: q.a
          .map(function (i) {
            return order[i];
          })
          .sort(function (a, b) {
            return a - b;
          }),
      });
    });
    // An unrelated bank revision must keep using the existing recovery path.
    if (saved.signature && (!bankSignature || saved.signature !== bankSignature(oldQuestions))) return saved;
    if (
      saved.answers.some(function (row, i) {
        return row.some(function (a) {
          return a < 0 || a >= questions[i].o.length;
        });
      })
    )
      return saved;
    var next = Object.assign({}, saved, {
      optionOrderVersion: 1,
      answers: saved.answers.map(function (row, i) {
        var order = questions[i].previousOrder;
        return row.map(function (a) {
          return order ? order.indexOf(a) : a;
        });
      }),
    });
    if (bankSignature) next.signature = bankSignature(questions);
    return next;
  }

  /**
   * @param {string} track
   * @param {string} name
   * @param {QlMockQuestion[]} questions
   */
  function bankSignature(track, name, questions) {
    return JSON.stringify(
      questions.map(function (q, i) {
        var s = mockQuestion(track, name, q, i);
        return [s.key, s.signature];
      }),
    );
  }
  /**
   * @param {string} key
   */
  function questionKey(key) {
    var parts = key.split('/');
    if (parts.length === 3) parts[1] = global.QuilynProgress.moduleId(parts[0], parts[1]);
    return parts.join('/');
  }
  /**
   * @param {QlRecordMeta} meta
   * @param {QlAnswerRow[]} rows
   */
  function record(meta, rows) {
    var state = read(),
      now = new Date().toISOString();
    var a = state.attempts.find(function (v) {
      return v.id === meta.id;
    });
    // A tab with an older saved session may still try to write to this attempt.
    if (a && a.kind === 'mock' && (a.status === 'completed' || a.status === 'abandoned')) return false;
    if (!a) {
      a = /** @type {QlAttempt} */ ({
        id: meta.id,
        track: meta.track,
        kind: meta.kind,
        mode: meta.mode || 'practice',
        name: meta.name,
        total: meta.total,
        startedAt: meta.startedAt || now,
        rows: /** @type {QlAnswerRow[]} */ ([]),
      });
      state.attempts.push(a);
    }
    rows.forEach(function (row) {
      var previous = /** @type {QlAttempt} */ (a).rows.findIndex(function (r) {
        return (r.slot || r.snapshot.key) === (row.slot || row.snapshot.key);
      });
      var old = previous < 0 ? null : /** @type {QlAttempt} */ (a).rows[previous];
      if (old && old.snapshot.signature === row.snapshot.signature && equal(old.selected, row.selected)) return;
      if (previous < 0) /** @type {QlAttempt} */ (a).rows.push(row);
      else /** @type {QlAttempt} */ (a).rows[previous] = row;
      var key = row.snapshot.key,
        correct = equal(row.selected, row.snapshot.correct);
      var matches = Object.keys(state.mistakes).filter(function (k) {
        return questionKey(k) === questionKey(key) && state.mistakes[k].snapshot.signature === row.snapshot.signature;
      });
      if (!correct && !state.mistakes[key] && matches.length) key = matches[0];
      var miss = state.mistakes[key],
        snapshot = key === row.snapshot.key ? row.snapshot : Object.assign({}, row.snapshot, { key: key });
      if (!correct) {
        state.mistakes[key] = {
          snapshot: snapshot,
          selected: row.selected.slice(),
          conf: row.conf,
          kind: meta.kind,
          lastAt: now,
          failures: (miss && miss.snapshot.signature === row.snapshot.signature ? miss.failures : 0) + 1,
          resolved: false,
        };
      } else
        matches.forEach(function (k) {
          state.mistakes[k].resolved = true;
          state.mistakes[k].lastAt = now;
        });
    });
    a.status = meta.status || 'in-progress';
    a.elapsedSeconds = meta.elapsedSeconds || 0;
    a.updatedAt = now;
    state.attempts.sort(function (a, b) {
      return a.updatedAt.localeCompare(b.updatedAt);
    });
    state.attempts = state.attempts.slice(-LIMIT);
    var misses = Object.values(state.mistakes).sort(function (a, b) {
      return a.lastAt.localeCompare(b.lastAt);
    });
    state.mistakes = Object.fromEntries(
      misses.slice(-MAX_MISSES).map(function (m) {
        return [m.snapshot.key, m];
      }),
    );
    while (bytes(state) > 2000000 && state.attempts.length > 1) state.attempts.shift();
    while (bytes(state) > 2000000 && Object.keys(state.mistakes).length) {
      delete state.mistakes[Object.keys(state.mistakes)[0]];
    }
    return global.QuilynProgress.write(KEY, state);
  }
  /**
   * @param {string | null | undefined} attemptId
   */
  function abandon(attemptId) {
    var attempt = read().attempts.find(function (a) {
      return a.id === attemptId;
    });
    return (
      !attempt || attempt.status !== 'in-progress' || record(Object.assign({}, attempt, { status: 'abandoned' }), [])
    );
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
  /**
   * @param {QlAttempt} a
   */
  function contentVersion(a) {
    return JSON.stringify(
      a.rows
        .map(function (r) {
          return [r.slot || r.snapshot.key, r.snapshot.signature];
        })
        .sort(function (a, b) {
          return a[0].localeCompare(b[0]);
        }),
    );
  }
  /**
   * @param {QlAttempt} a
   */
  function score(a) {
    return a.rows.filter(function (r) {
      return equal(r.selected, r.snapshot.correct);
    }).length;
  }
  /**
   * @param {QlSnapshot} s
   */
  function feedbackHTML(s) {
    var detail = s.optionExplanations
      ? '<details class="jl-feedback"><summary>Why each option fits or fails</summary><ul>' +
        s.options
          .map(function (o, i) {
            return (
              '<li><strong>' +
              esc(String.fromCharCode(65 + i)) +
              ' · ' +
              esc(o.text) +
              ' · ' +
              (s.correct.includes(o.id) ? 'Correct' : 'Incorrect') +
              '</strong><p>' +
              esc(/** @type {Record<string, string>} */ (s.optionExplanations)[o.id]) +
              '</p></li>'
            );
          })
          .join('') +
        '</ul>' +
        (s.explanationReviewedOn
          ? '<p class="jl-meta">Explanation reviewed ' + esc(s.explanationReviewedOn) + '</p>'
          : '') +
        '</details>'
      : '';
    var lesson = s.moduleId
      ? '<a class="jl-lesson-link" href="#' +
        encodeURIComponent(s.track) +
        '/' +
        encodeURIComponent(global.QuilynProgress.moduleId(s.track, s.moduleId)) +
        '/guide' +
        (s.lessonSection ? '/' + encodeURIComponent(s.lessonSection) : '') +
        '">' +
        (s.lessonSection ? 'Review related lesson section' : 'Open lesson') +
        '</a>'
      : '';
    return detail + lesson;
  }
  /**
   * @param {QlAnswerRow} row
   */
  function rowHTML(row) {
    var s = row.snapshot,
      correct = equal(row.selected, s.correct);
    return (
      '<article class="jl-question"><p class="jl-meta">' +
      esc(s.domain) +
      ' · ' +
      (correct ? 'Correct' : 'Incorrect') +
      (row.conf === 'sure' && !correct ? ' · High-confidence error' : '') +
      '</p><h3>' +
      esc(s.scenario) +
      '</h3><ul>' +
      s.options
        .map(function (o) {
          return (
            '<li>' +
            (row.selected.includes(o.id) ? 'Your answer: ' : '') +
            (s.correct.includes(o.id) ? 'Correct: ' : '') +
            esc(o.text) +
            '</li>'
          );
        })
        .join('') +
      '</ul><p>' +
      esc(s.rationale) +
      '</p>' +
      feedbackHTML(s) +
      (s.source ? ' <a href="' + esc(s.source) + '" target="_blank" rel="noopener">View source</a>' : '') +
      '</article>'
    );
  }
  /**
   * @param {Element} el
   * @param {string} track
   * @param {string} view 'history' or 'mistakes'
   */
  function mount(el, track, view) {
    var root = document.createElement('section');
    root.className = 'jl-view';
    el.replaceChildren(root);
    var exactRoute = view === 'history' && /^#history\/([^/]+)$/.exec(global.location?.hash || '');
    if (exactRoute) {
      var exactId = exactRoute[1];
      try {
        exactId = decodeURIComponent(exactId);
      } catch (_) {}
      var exact = read().attempts.find(function (attempt) {
        return attempt.id === exactId && attempt.kind === 'mock' && attempt.status === 'completed';
      });
      root.innerHTML =
        '<nav class="jl-links">' +
        (track
          ? '<a href="#history">Attempt history</a><a href="' +
            esc(global.QuilynRoutes.assessment(track, 'mock', 'sets')) +
            '">Practice sets</a>'
          : '<a href="#shelf">Library</a>') +
        '</nav>' +
        (exact
          ? '<h2 tabindex="-1">' +
            esc(exact.name) +
            ' · Completed result</h2>' +
            '<p>' +
            esc(exact.track) +
            ' · ' +
            esc(exact.mode) +
            ' · ' +
            score(exact) +
            ' / ' +
            exact.total +
            ' correct</p>' +
            '<p>Recorded ' +
            esc(new Date(exact.updatedAt).toLocaleString()) +
            '. Explanations reflect the recorded content version.</p>' +
            exact.rows.map(rowHTML).join('')
          : '<h2 tabindex="-1">Completed result unavailable</h2><p>This attempt is no longer in the records on this device.</p>');
      root.querySelector('h2')?.focus();
      return;
    }
    var saved = global.history?.state?.quilynRecords;
    if (saved?.track !== track || saved?.view !== view) saved = null;
    var state = read(),
      kind = saved?.kind || '',
      domain = saved?.domain || '',
      status = saved?.status || 'active',
      confidence = saved?.confidence || 'all',
      query = saved?.query || '';
    /** @param {{ key: string, href: string, index: number } | null} link */
    function remember(link) {
      global.history?.replaceState(
        {
          ...global.history.state,
          quilynRecords: { track, view, kind, domain, status, confidence, query, offset: global.scrollY, link },
        },
        '',
      );
    }
    root.onclick = function (event) {
      if (
        !(event.target instanceof Element) ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      var link = event.target.closest('a[href^="#"]');
      var href = link?.getAttribute('href');
      var record = link?.closest('details[data-record-key]');
      var key = record?.getAttribute('data-record-key');
      if (key && href && link && record) {
        remember({ key, href, index: Array.from(record.querySelectorAll('a[href^="#"]')).indexOf(link) });
      } else if (href && href !== global.location.hash) remember(null);
    };
    function matchingMistakes() {
      return Object.values(state.mistakes)
        .filter(function (m) {
          return (
            m.snapshot.track === track &&
            (!kind || m.kind === kind) &&
            (!domain || m.snapshot.domain === domain) &&
            (status === 'all' || (status === 'resolved' ? m.resolved : !m.resolved)) &&
            (confidence !== 'sure' || m.conf === 'sure') &&
            (!query || m.snapshot.scenario.toLowerCase().includes(query.toLowerCase()))
          );
        })
        .sort(function (a, b) {
          return b.lastAt.localeCompare(a.lastAt);
        });
    }
    /** @param {QlMistake[]} misses */
    function mistakeResults(misses) {
      return misses.length
        ? misses
            .map(function (m) {
              return (
                '<details data-record-key="' +
                esc(m.snapshot.key) +
                '"><summary>' +
                esc(m.snapshot.scenario) +
                ' · ' +
                (m.resolved ? 'Resolved' : 'Active') +
                ' · ' +
                m.failures +
                ' miss(es)</summary>' +
                rowHTML(m) +
                '</details>'
              );
            })
            .join('')
        : '<p>No matching mistakes. Your new mistakes will appear here.</p>';
    }
    function draw() {
      if (!root.isConnected) return;
      var misses = matchingMistakes();
      var attempts = state.attempts
        .filter(function (a) {
          return a.track === track && (!kind || a.kind === kind);
        })
        .slice()
        .reverse();
      var domains = Array.from(
        new Set(
          Object.values(state.mistakes)
            .filter(function (m) {
              return m.snapshot.track === track;
            })
            .map(function (m) {
              return m.snapshot.domain;
            }),
        ),
      ).sort();
      root.innerHTML =
        '<h2 tabindex="-1">' +
        (view === 'history' ? 'Attempt history' : 'Mistakes notebook') +
        '</h2><nav class="jl-links"><a href="#history"' +
        (view === 'history' ? ' aria-current="page"' : '') +
        '>History</a><a href="#mistakes"' +
        (view === 'mistakes' ? ' aria-current="page"' : '') +
        '>Mistakes</a><a href="#home">Learning home</a></nav><details class="jl-policy"><summary>About your records</summary><p>Quilyn keeps up to 50 attempts and 500 mistakes on this device, within a 2 MB limit. Export a backup in Settings.</p></details><label>Activity <select id="jl-kind"><option value="">All activities</option>' +
        kinds
          .map(function (k) {
            return '<option' + (kind === k ? ' selected' : '') + '>' + k + '</option>';
          })
          .join('') +
        '</select></label>' +
        (view === 'mistakes'
          ? '<div class="jl-filters"><label>Status <select id="jl-status">' +
            ['active', 'resolved', 'all']
              .map(function (v) {
                return '<option' + (status === v ? ' selected' : '') + '>' + v + '</option>';
              })
              .join('') +
            '</select></label><label>Domain <select id="jl-domain"><option value="">All domains</option>' +
            domains
              .map(function (d) {
                return '<option' + (domain === d ? ' selected' : '') + '>' + esc(d) + '</option>';
              })
              .join('') +
            '</select></label><label>Confidence <select id="jl-confidence"><option value="all">All</option><option value="sure"' +
            (confidence === 'sure' ? ' selected' : '') +
            '>Confident errors</option></select></label><label>Search mistakes <input id="jl-search" value="' +
            esc(query) +
            '" type="search"></label></div><button class="pa-btn primary" id="jl-retry"' +
            (!misses.some(function (m) {
              return !m.resolved;
            })
              ? ' disabled'
              : '') +
            '>Practice up to 5 active mistakes</button><p id="jl-count" role="status">' +
            misses.length +
            ' matching records</p><div id="jl-results">' +
            mistakeResults(misses) +
            '</div>'
          : '<div id="jl-results">' +
            (attempts.length
              ? attempts
                  .map(function (a, i) {
                    var previous = attempts.slice(i + 1).find(function (p) {
                      return (
                        a.status === 'completed' &&
                        p.status === 'completed' &&
                        p.kind === a.kind &&
                        p.name === a.name &&
                        p.mode === a.mode &&
                        p.total === a.total &&
                        contentVersion(p) === contentVersion(a)
                      );
                    });
                    return (
                      '<details data-record-key="' +
                      esc(a.id) +
                      '"><summary>' +
                      esc(a.name) +
                      ' · ' +
                      esc(a.mode) +
                      ' · ' +
                      esc(a.status) +
                      ' · ' +
                      score(a) +
                      '/' +
                      a.total +
                      ' · ' +
                      esc(new Date(a.updatedAt).toLocaleString()) +
                      '</summary>' +
                      (previous
                        ? '<p>Previous: ' +
                          score(previous) +
                          '/' +
                          previous.total +
                          ' → Current: ' +
                          score(a) +
                          '/' +
                          a.total +
                          '</p>'
                        : '') +
                      '<p>' +
                      a.rows.length +
                      ' evaluated of ' +
                      a.total +
                      (a.kind === 'mock' ? '; elapsed ' + Math.round(a.elapsedSeconds / 60) + ' min' : '') +
                      '. Historical explanations reflect the recorded content version.</p>' +
                      a.rows.map(rowHTML).join('') +
                      '</details>'
                    );
                  })
                  .join('')
              : '<p>No recorded attempts yet. Complete a quiz, mock exam or review.</p>') +
            '</div>');
      var practicing = false;
      function refreshMistakes() {
        misses = matchingMistakes();
        /** @type {HTMLElement} */ (root.querySelector('#jl-results')).innerHTML = mistakeResults(misses);
        /** @type {HTMLElement} */ (root.querySelector('#jl-count')).textContent = misses.length + ' matching records';
        /** @type {HTMLButtonElement} */ (root.querySelector('#jl-retry')).disabled =
          practicing ||
          !misses.some(function (m) {
            return !m.resolved;
          });
      }
      /** @type {HTMLSelectElement} */ (root.querySelector('#jl-kind')).onchange = function () {
        kind = /** @type {HTMLSelectElement} */ (this).value;
        remember(null);
        if (view === 'mistakes') refreshMistakes();
        else {
          draw();
          /** @type {HTMLElement | null} */ (root.querySelector('#jl-kind'))?.focus({ preventScroll: true });
        }
      };
      if (view === 'mistakes') {
        /** @type {HTMLSelectElement} */ (root.querySelector('#jl-status')).onchange = function () {
          status = /** @type {HTMLSelectElement} */ (this).value;
          remember(null);
          refreshMistakes();
        };
        /** @type {HTMLSelectElement} */ (root.querySelector('#jl-domain')).onchange = function () {
          domain = /** @type {HTMLSelectElement} */ (this).value;
          remember(null);
          refreshMistakes();
        };
        /** @type {HTMLSelectElement} */ (root.querySelector('#jl-confidence')).onchange = function () {
          confidence = /** @type {HTMLSelectElement} */ (this).value;
          remember(null);
          refreshMistakes();
        };
        /** @type {HTMLInputElement} */ (root.querySelector('#jl-search')).oninput = function () {
          query = /** @type {HTMLInputElement} */ (this).value;
          remember(null);
          refreshMistakes();
        };
        /** @type {HTMLButtonElement} */ (root.querySelector('#jl-retry')).onclick = function () {
          var chosen = misses
            .filter(function (m) {
              return !m.resolved;
            })
            .slice(0, 5);
          var host = document.createElement('section');
          root.appendChild(host);
          practicing = true;
          /** @type {HTMLButtonElement} */ (this).disabled = true;
          global.PegaQuiz.render(
            host,
            chosen.map(function (m, i) {
              var s = m.snapshot;
              return {
                questionId: 'retry-' + i,
                type: s.type,
                scenario: s.scenario,
                options: s.options,
                correctOptions: s.correct,
                rationale: s.rationale,
                learningSnapshot: s,
              };
            }),
            function () {
              state = read();
              var b = document.createElement('button');
              b.className = 'pa-btn';
              b.textContent = 'Return to notebook';
              b.onclick = function () {
                draw();
                /** @type {HTMLElement | null} */ (root.querySelector('h2'))?.focus();
              };
              host.appendChild(b);
            },
            null,
            true,
            { track: track, name: 'Mistake review' },
          );
          var firstQuestion = /** @type {HTMLElement | null} */ (host.querySelector('.pa-q:not([hidden]) .scenario'));
          if (firstQuestion) {
            firstQuestion.tabIndex = -1;
            firstQuestion.focus({ preventScroll: true });
          }
          host.scrollIntoView({ block: 'start' });
        };
      }
    }
    draw();
    var previous = saved?.link;
    var active = /** @type {HTMLElement | null} */ (root.querySelector('h2'));
    if (previous) {
      var record = Array.from(
        /** @type {NodeListOf<HTMLDetailsElement>} */ (root.querySelectorAll('details[data-record-key]')),
      ).find(function (entry) {
        return entry.dataset.recordKey === previous.key;
      });
      if (record) {
        record.open = true;
        var candidates = /** @type {NodeListOf<HTMLAnchorElement>} */ (record.querySelectorAll('a[href^="#"]'));
        var link = candidates[previous.index];
        active = link?.getAttribute('href') === previous.href ? link : record.querySelector('summary');
      }
    }
    global.scrollTo?.(0, saved?.offset || 0);
    active?.focus?.({ preventScroll: true });
  }
  /**
   * @param {QlTrack} track
   * @param {QlMockQuestion[]} questions
   * @param {number[][]} answers
   * @returns {QlRevisionPlan}
   */
  function revisionPlan(track, questions, answers) {
    var /** @type {Map<string, QlRevisionTopic>} */ topics = new Map(),
      unanswered = 0,
      byObjective = false,
      order = function (/** @type {QlRevisionTopic} */ t) {
        return byObjective
          ? (track.modules || []).findIndex(function (m) {
              return m.name === t.title;
            })
          : 0;
      };
    questions.forEach(function (q, i) {
      var selected = answers[i] || [];
      if (!selected.length) {
        unanswered++;
        return;
      }
      if (equal(selected, q.a)) return;
      var domain = q.d || 'Uncategorized',
        module = (track.modules || []).find(function (m) {
          return m.ready !== false && (q.sourceModuleId ? m.id === q.sourceModuleId : sameModule(m.name, domain));
        }),
        area = (track.modules || []).find(function (m) {
          return (
            m.studyArea && m.studyArea.toLowerCase().replace(/&/g, 'and') === domain.toLowerCase().replace(/&/g, 'and')
          );
        });
      var key = module ? 'module:' + module.id : 'topic:' + domain;
      if (!topics.has(key))
        topics.set(key, {
          title: module ? module.name : domain,
          count: 0,
          href: module
            ? '#' + encodeURIComponent(track.trackId) + '/' + encodeURIComponent(module.id) + '/guide'
            : area
              ? '#library/area/' + encodeURIComponent(/** @type {string} */ (area.studyArea))
              : '#library/search/' + encodeURIComponent(domain),
          specific: !!module,
        });
      var topic = /** @type {QlRevisionTopic} */ (topics.get(key));
      topic.count++;
      // Banks tagged by learning objective list every missed objective under its module.
      if (module && q.learningObjectiveId) {
        byObjective = true;
        topic.objectives = topic.objectives || [];
        var found = topic.objectives.find(function (o) {
          return o.id === q.learningObjectiveId;
        });
        if (found) found.count++;
        else topic.objectives.push({ id: q.learningObjectiveId, count: 1, href: objectiveHref(track, module, q) });
      }
    });
    return {
      unanswered: unanswered,
      topics: Array.from(topics.values())
        .sort(function (a, b) {
          return b.count - a.count || order(a) - order(b);
        })
        .map(function (t) {
          if (t.objectives)
            t.objectives.sort(function (x, y) {
              return x.id.localeCompare(y.id, 'en', { numeric: true });
            });
          return t;
        })
        .slice(0, byObjective ? Infinity : 3),
    };
  }
  // Numbered module names ("4. Test Analysis and Design") match their unnumbered exam domain.
  /**
   * @param {string} name
   * @param {string} [domain]
   */
  function sameModule(name, domain) {
    var plain = function (/** @type {string | undefined} */ v) {
      return String(v || '').replace(/^\d+\.\s+/, '');
    };
    return name === domain || plain(name) === domain;
  }
  // Learning-objective deep link for banks that map each item to a lesson section (e.g. FL-4.2.3 -> fl-4-2-3).
  /**
   * @param {QlTrack} track
   * @param {QlModule} module
   * @param {QlMockQuestion} q
   */
  function objectiveHref(track, module, q) {
    return (
      '#' +
      encodeURIComponent(track.trackId) +
      '/' +
      encodeURIComponent(module.id) +
      '/guide/' +
      encodeURIComponent(String(q.learningObjectiveId).toLowerCase().replace(/\./g, '-'))
    );
  }
  /**
   * @param {QlTrack | null | undefined} track
   * @param {QlMockQuestion} q
   */
  function objectiveModule(track, q) {
    return track && q.learningObjectiveId
      ? (track.modules || []).find(function (m) {
          return m.ready !== false && (q.sourceModuleId ? m.id === q.sourceModuleId : sameModule(m.name, q.d));
        })
      : null;
  }
  /**
   * @param {QlTrack | null | undefined} track
   * @param {QlMockQuestion} q
   */
  function objectiveHTML(track, q) {
    var module = objectiveModule(track, q);
    return module
      ? '<p class="jl-objective">Objective ' +
          esc(q.learningObjectiveId) +
          (q.kLevel ? ' · ' + esc(q.kLevel) : '') +
          ' · <a href="' +
          esc(objectiveHref(/** @type {QlTrack} */ (track), module, q)) +
          '">Open lesson section</a></p>'
      : '';
  }
  /**
   * @param {QlRevisionPlan} plan
   * @param {string} [track]
   */
  function revisionHTML(plan, track) {
    return (
      '<section class="jl-revision" aria-label="Suggested revision"><h3>What to study next</h3><p>Suggestions use incorrect answers in this attempt. Unanswered questions are counted separately.</p>' +
      (plan.unanswered
        ? '<p>' +
          plan.unanswered +
          ' unanswered question(s). Review those answers before deciding which topics need more work.</p>'
        : '') +
      (plan.topics.length
        ? '<ol>' +
          plan.topics
            .map(function (item) {
              return (
                '<li><div><strong>' +
                esc(item.title) +
                '</strong><p>' +
                item.count +
                ' incorrect answer(s) · ' +
                (item.specific ? 'Related lesson' : 'Explore matching resources') +
                '</p>' +
                (item.objectives
                  ? '<p class="jl-objectives">Missed objectives: ' +
                    item.objectives
                      .map(function (o) {
                        return (
                          '<a href="' +
                          esc(o.href) +
                          '">' +
                          esc(o.id) +
                          '</a>' +
                          (o.count > 1 ? ' (' + o.count + ')' : '')
                        );
                      })
                      .join(', ') +
                    '</p>'
                  : '') +
                '</div><a class="pa-btn" href="' +
                esc(item.href) +
                '">' +
                (item.specific ? 'Open lesson' : 'Explore topic') +
                '</a></li>'
              );
            })
            .join('') +
          '</ol>'
        : '<p>No targeted topic suggestions from answered questions. Review the explanations or schedule a later Smart Review session.</p>') +
      '<p><a href="#mistakes">Open mistakes notebook</a>' +
      (track ? ' · <a href="' + esc(global.QuilynRoutes.assessment(track, 'review')) + '">Smart Review</a>' : '') +
      '</p></section>'
    );
  }

  /**
   * @param {Element | null} target
   * @param {QlTrack | null | undefined} track
   * @param {QlMockQuestion[]} questions
   * @param {number[][]} answers
   */
  function mountRevision(target, track, questions, answers) {
    if (target && track) target.innerHTML = revisionHTML(revisionPlan(track, questions, answers), track.trackId);
  }
  /**
   * @param {ParentNode} root
   * @param {QlExamConfig} config
   */
  function examControls(root, config) {
    var wrap = /** @type {HTMLElement} */ (root.querySelector('#mv-questions')),
      nav = document.createElement('div');
    nav.className = 'jl-exam-nav';
    var options = document.createElement('details');
    options.className = 'exam-options';
    var summary = document.createElement('summary');
    summary.textContent = 'Question list and view';
    options.append(summary, nav);
    wrap.before(options);
    var rail = document.createElement('nav');
    rail.className = 'exam-navigator';
    rail.setAttribute('aria-label', 'Questions');
    wrap.after(rail);
    var cards = /** @type {HTMLElement[]} */ (Array.from(wrap.children));
    function draw() {
      var focused =
        nav.contains(document.activeElement) || rail.contains(document.activeElement)
          ? /** @type {Element} */ (document.activeElement).id
          : null;
      nav.innerHTML =
        '<label>View <select id="jl-layout"><option value="single"' +
        (config.view === 'single' ? ' selected' : '') +
        '>One question</option><option value="list"' +
        (config.view === 'list' ? ' selected' : '') +
        '>All questions</option></select></label><label>Question <select id="jl-jump">' +
        cards
          .map(function (c, i) {
            return (
              '<option value="' +
              i +
              '"' +
              (config.index === i ? ' selected' : '') +
              '>Q' +
              (i + 1) +
              (config.answers[i].length ? ' · Answered' : ' · Unanswered') +
              (config.flags[i] ? ' · Marked' : '') +
              '</option>'
            );
          })
          .join('') +
        '</select></label><button class="v-btn" id="jl-prev"' +
        (config.index === 0 ? ' disabled' : '') +
        '>Previous</button><button class="v-btn" id="jl-flag" aria-pressed="' +
        !!config.flags[config.index] +
        '">' +
        (config.flags[config.index] ? 'Unmark' : 'Mark for review') +
        '</button><button class="v-btn" id="jl-next"' +
        (config.index === cards.length - 1 ? ' disabled' : '') +
        '>Next</button>';
      rail.replaceChildren();
      for (var id of ['jl-prev', 'jl-flag', 'jl-next']) {
        var action = nav.querySelector('#' + id);
        if (action) rail.appendChild(action);
      }
      if (config.disabled)
        rail.querySelectorAll('button').forEach(function (button) {
          button.disabled = true;
        });
      if (config.disabled)
        /** @type {NodeListOf<HTMLButtonElement | HTMLSelectElement>} */ (
          nav.querySelectorAll('button,select')
        ).forEach(function (control) {
          control.disabled = true;
        });
      if (focused) {
        var control = /** @type {HTMLButtonElement | HTMLSelectElement | null} */ (
          nav.querySelector('#' + focused) || rail.querySelector('#' + focused)
        );
        if (control && !control.disabled) control.focus({ preventScroll: true });
      }
      cards.forEach(function (c, i) {
        c.hidden = config.view === 'single' && i !== config.index;
      });
      /** @type {HTMLSelectElement} */ (nav.querySelector('#jl-layout')).onchange = function () {
        if (config.disabled) return;
        config.view = /** @type {HTMLSelectElement} */ (this).value;
        changed();
      };
      /** @type {HTMLSelectElement} */ (nav.querySelector('#jl-jump')).onchange = function () {
        if (config.disabled) return;
        config.index = Number(/** @type {HTMLSelectElement} */ (this).value);
        options.open = false;
        summary.focus();
        changed();
      };
      /** @type {HTMLElement} */ (rail.querySelector('#jl-prev')).onclick = function () {
        if (config.disabled) return;
        config.index--;
        changed();
      };
      /** @type {HTMLElement} */ (rail.querySelector('#jl-next')).onclick = function () {
        if (config.disabled) return;
        config.index++;
        changed();
      };
      /** @type {HTMLElement} */ (rail.querySelector('#jl-flag')).onclick = function () {
        if (config.disabled) return;
        config.flags[config.index] = !config.flags[config.index];
        changed();
      };
    }
    function changed() {
      if (config.disabled) return;
      draw();
      config.save(config);
      if (config.view === 'single') global.scrollTo(0, 0);
      else cards[config.index].scrollIntoView({ block: 'start' });
    }
    draw();
    return {
      refresh: draw,
      disable: function () {
        config.disabled = true;
        draw();
      },
      config: config,
    };
  }
  /* View-only navigation: question IDs and stored answers remain untouched. */
  /**
   * @param {Element} wrap
   * @param {{ questionId: string }[]} questions
   * @param {Record<string, { graded?: boolean, selected?: string[] }>} answers
   * @param {(index: number) => void} activate
   * @param {string} [lastQuestion]
   */
  function practiceControls(wrap, questions, answers, activate, lastQuestion) {
    var cards = /** @type {HTMLElement[]} */ (Array.from(wrap.children));
    var index = questions.findIndex(function (q) {
      return q.questionId === lastQuestion;
    });
    if (index < 0) {
      index = questions.findIndex(function (q) {
        return !answers[q.questionId] || !answers[q.questionId].graded;
      });
    }
    if (index < 0) index = 0;
    var single = global.matchMedia('(max-width:860px)').matches,
      disabled = false;
    var nav = document.createElement('nav'),
      bottom = document.createElement('nav');
    nav.className = 'pq-navigation';
    nav.setAttribute('aria-label', 'Practice quiz navigation');
    nav.innerHTML =
      '<label>View<select class="pq-layout"><option value="single">One question</option><option value="list">All questions</option></select></label><label>Question<select class="pq-jump"></select></label><div class="pq-buttons"><button type="button" class="pa-btn pq-previous">Previous</button><button type="button" class="pa-btn pq-next">Next</button></div><p class="pq-status" role="status"></p>';
    bottom.className = 'pq-question-actions';
    bottom.setAttribute('aria-label', 'Question actions');
    bottom.innerHTML =
      '<button type="button" class="pa-btn pq-previous">Previous</button><span class="pq-position"></span><button type="button" class="pa-btn pq-next">Next</button>';
    var options = document.createElement('details');
    options.className = 'practice-options';
    var summary = document.createElement('summary');
    summary.textContent = 'Question list and settings';
    options.append(summary, nav);
    var reset = wrap.parentElement?.querySelector('.pa-quiz-reset');
    if (reset) nav.appendChild(reset);
    wrap.before(options);
    wrap.after(bottom);
    var layout = /** @type {HTMLSelectElement} */ (nav.querySelector('.pq-layout')),
      jump = /** @type {HTMLSelectElement} */ (nav.querySelector('.pq-jump')),
      status = /** @type {HTMLElement} */ (nav.querySelector('.pq-status'));
    jump.innerHTML = questions
      .map(function (q, i) {
        return '<option value="' + i + '">Q' + (i + 1) + '</option>';
      })
      .join('');
    function draw() {
      var checked = 0;
      questions.forEach(function (q, i) {
        var saved = answers[q.questionId],
          label =
            saved && saved.graded
              ? 'Checked'
              : saved && saved.selected && saved.selected.length
                ? 'Selected'
                : 'Unanswered';
        if (saved && saved.graded) checked++;
        jump.options[i].textContent = 'Q' + (i + 1) + ' · ' + label;
        cards[i].hidden = single && i !== index;
      });
      layout.value = single ? 'single' : 'list';
      jump.value = String(index);
      bottom.hidden = !single;
      [nav, bottom].forEach(function (el) {
        /** @type {HTMLButtonElement} */ (el.querySelector('.pq-previous')).disabled = disabled || index === 0;
        /** @type {HTMLButtonElement} */ (el.querySelector('.pq-next')).disabled =
          disabled || index === cards.length - 1;
      });
      layout.disabled = jump.disabled = disabled;
      status.textContent =
        'Question ' + (index + 1) + ' of ' + cards.length + ' · ' + checked + ' of ' + cards.length + ' checked';
      /** @type {HTMLElement} */ (bottom.querySelector('.pq-position')).textContent = index + 1 + ' / ' + cards.length;
      activate(index);
    }
    /**
     * @param {number} next
     * @param {boolean} [focus]
     */
    function go(next, focus) {
      if (disabled || next < 0 || next >= cards.length) return;
      index = next;
      draw();
      if (focus) {
        var stem = /** @type {HTMLElement} */ (cards[index].querySelector('.scenario'));
        stem.tabIndex = -1;
        stem.focus({ preventScroll: true });
        cards[index].scrollIntoView({ block: 'start' });
      }
    }
    layout.onchange = function () {
      if (disabled) return;
      single = layout.value === 'single';
      draw();
    };
    jump.onchange = function () {
      go(Number(jump.value), true);
    };
    [nav, bottom].forEach(function (el) {
      /** @type {HTMLElement} */ (el.querySelector('.pq-previous')).onclick = function () {
        go(index - 1, true);
      };
      /** @type {HTMLElement} */ (el.querySelector('.pq-next')).onclick = function () {
        go(index + 1, true);
      };
    });
    cards.forEach(function (card, i) {
      card.addEventListener('focusin', function () {
        if (!single && index !== i) {
          index = i;
          draw();
        }
      });
      card.addEventListener('click', function () {
        if (!single && index !== i) {
          index = i;
          draw();
        }
      });
    });
    draw();
    return {
      refresh: draw,
      disable: function () {
        disabled = true;
        draw();
      },
    };
  }
  global.QuilynJournal = {
    objectiveHTML: objectiveHTML,
    mountRevision: mountRevision,
    revisionPlan: revisionPlan,
    revisionHTML: revisionHTML,
    practiceControls: practiceControls,
    migrateMockState: migrateMockState,
    id: id,
    abandon: abandon,
    valid: valid,
    record: record,
    read: read,
    quizQuestion: quizQuestion,
    mockQuestion: mockQuestion,
    bankSignature: bankSignature,
    feedbackHTML: feedbackHTML,
    validFeedback: validFeedback,
    mount: mount,
    examControls: examControls,
  };
})(window);
