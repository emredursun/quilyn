/* Quiz renderer: single/multiple selections, local progress and keyboard controls. */
(function (global) {
  'use strict';

  /** @param {unknown} v */
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  var lastQuestionByModule = new Map();
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  /**
   * @param {string[]} a
   * @param {string[]} b
   */
  function setsEqual(a, b) {
    if (a.length !== b.length) return false;
    var sa = a.slice().sort().join('|');
    var sb = b.slice().sort().join('|');
    return sa === sb;
  }

  /* localStorage helpers */
  // Key is derived from the URL hash so each module gets its own slot.
  function storageKey() {
    return 'pq_state_' + (window.location.hash ? window.location.hash.split('/').slice(0, 2).join('/') : 'default');
  }

  /** @returns {any} stored JSON of any version; QuilynProgress.quizState() normalises it */
  function loadState() {
    try {
      var raw = localStorage.getItem(storageKey());
      return global.QuilynProgress ? global.QuilynProgress.read(storageKey(), {}) : raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  /** @param {ExamQuizState} state */
  function saveState(state) {
    if (global.QuilynProgress) global.QuilynProgress.write(storageKey(), state);
    else
      try {
        localStorage.setItem(storageKey(), JSON.stringify(state));
      } catch (e) {}
  }

  function clearState() {
    if (global.QuilynProgress) global.QuilynProgress.remove(storageKey());
    else
      try {
        localStorage.removeItem(storageKey());
      } catch (e) {}
  }

  /* Keyboard shortcut support */
  /** @type {number | null} */
  var _kbActiveIdx = null; // index of question currently targeted by keyboard

  /** @param {KeyboardEvent} e */
  function _kbHandler(e) {
    /* Keep browser shortcuts, composition and text editing independent of quiz keys. */
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (
      Array.from(document.querySelectorAll('[aria-modal="true"]')).some(function (el) {
        return el.getClientRects().length;
      }) ||
      !_kbContainer ||
      !_kbContainer.isConnected ||
      !_kbContainer.getClientRects().length
    )
      return;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (document.activeElement && /** @type {HTMLElement} */ (document.activeElement).isContentEditable)
    )
      return;

    var key = e.key.toUpperCase();
    /** @type {Record<string, number>} */
    // H stays the hint key, so an eighth option is reached with 8.
    var letterMap = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7 };

    if (key in letterMap && _kbActiveIdx != null) {
      var optEls =
        _kbContainer &&
        /** @type {NodeListOf<HTMLElement>} */ (
          _kbContainer.querySelectorAll('.pa-q[data-idx="' + _kbActiveIdx + '"] .pa-opt')
        );
      var idx = letterMap[key];
      if (optEls && optEls[idx]) {
        e.preventDefault();
        optEls[idx].click();
      }
      return;
    }
    if (key === 'ENTER' && tag !== 'BUTTON' && tag !== 'A' && _kbActiveIdx != null) {
      var checkBtn =
        _kbContainer &&
        /** @type {HTMLButtonElement | null} */ (
          _kbContainer.querySelector('.pa-q[data-idx="' + _kbActiveIdx + '"] .check')
        );
      if (checkBtn && !checkBtn.disabled) {
        e.preventDefault();
        checkBtn.click();
      }
      return;
    }
    if (key === 'H' && _kbActiveIdx != null) {
      var hintBtn =
        _kbContainer &&
        /** @type {HTMLElement | null} */ (
          _kbContainer.querySelector('.pa-q[data-idx="' + _kbActiveIdx + '"] .pa-hint-btn')
        );
      if (hintBtn) {
        e.preventDefault();
        hintBtn.click();
      }
    }
  }

  /** @type {HTMLElement | null} */
  var _kbContainer = null;

  /* Unsaved practice stays local to this render, including Reset and Retry. */
  /**
   * @param {HTMLElement} container
   * @param {ExamQuizQuestion[]} questions
   * @param {((pct: number, score: number, total: number, hasDomainCoverage: boolean) => void) | null} [onComplete]
   * @param {HTMLElement | null} [pill]
   * @param {boolean} [transient]
   * @param {ExamQuizContext} [context]
   * @param {boolean} [unsaved]
   */
  function render(container, questions, onComplete, pill, transient, context, unsaved) {
    container.innerHTML = '';
    var total = questions.length;
    /** @type {QlNavigationControls | null} */
    var navigation = null;
    var graded = new Array(total).fill(false);
    var correctFlags = new Array(total).fill(false);

    /* Keyboard shortcuts: attach once per render, clean up on re-render */
    if (_kbContainer) document.removeEventListener('keydown', _kbHandler);
    _kbContainer = container;
    _kbActiveIdx = null;
    document.addEventListener('keydown', _kbHandler);

    // Restore persisted state; each entry: { selected: [ids], graded: bool, correct: bool }
    var prior = transient ? {} : loadState();
    var state = /** @type {ExamQuizState} */ (global.QuilynProgress.quizState(prior, questions)),
      writable = !unsaved,
      conflicted = false;
    var legacy = prior.version !== 2 && Object.keys(prior).length > 0;
    var needsArchive = !transient && Object.keys(prior).length && JSON.stringify(prior) !== JSON.stringify(state);
    if (writable && needsArchive) writable = global.QuilynProgress.archive(storageKey(), prior);
    if (global.QuilynJournal && prior.attemptId) {
      var priorAttempt = global.QuilynJournal.read().attempts.find(function (a) {
        return a.id === prior.attemptId;
      });
      if (
        Object.keys(prior.answers || {}).length !== Object.keys(state.answers).length ||
        (priorAttempt && priorAttempt.total !== questions.length)
      ) {
        if (writable) global.QuilynJournal.abandon(prior.attemptId);
        delete state.attemptId;
        delete state.startedAt;
      }
    }
    if (writable && needsArchive) saveState(state);
    function persist() {
      if (!transient && writable) saveState(state);
    }
    if (externalQuiz) global.removeEventListener('quilyn-progress-external', externalQuiz);
    externalQuiz = function (event) {
      if (!transient && (event.detail.key === storageKey() || event.detail.key === null)) {
        if (conflicted) return;
        conflicted = true;
        writable = false;
        if (navigation) navigation.disable();
        container.querySelectorAll('.pa-opt').forEach(function (option) {
          option.classList.add('disabled');
          option.setAttribute('aria-disabled', 'true');
        });
        /** @type {NodeListOf<HTMLInputElement | HTMLButtonElement>} */ (
          container.querySelectorAll('input,button')
        ).forEach(function (control) {
          control.disabled = true;
        });
        var notice = document.createElement('p');
        notice.setAttribute('role', 'alert');
        notice.textContent = 'This quiz changed in another tab. Reopen the lesson to use the latest saved answers.';
        container.prepend(notice);
      }
    };
    global.addEventListener('quilyn-progress-external', externalQuiz);
    context = context || {};
    if (global.QuilynJournal) {
      state.attemptId = state.attemptId || global.QuilynJournal.id();
      state.startedAt = state.startedAt || new Date().toISOString();
    }
    var completed =
      Object.keys(state.answers).length === total &&
      Object.keys(state.answers).every(function (k) {
        return state.answers[k].graded;
      });
    if (legacy) {
      var note = document.createElement('p');
      note.textContent = questions.some(function (q, i) {
        return q.courseKeyReviewVersion === 1 && prior[i];
      })
        ? 'Older answers for questions whose course key changed are kept in your backup. Answer those questions again; other compatible answers have been restored.'
        : 'Older answers were restored using the current question order. If this lesson changed since your last visit, reset the quiz to reassess. The original record is preserved in your backup.';
      container.appendChild(note);
    }

    /* Reset button (inline, above questions) */
    var resetBtn = document.createElement('button');
    resetBtn.className = 'pa-btn pa-quiz-reset';
    resetBtn.type = 'button';
    resetBtn.textContent = 'Reset quiz';
    container.appendChild(resetBtn);

    /* Init pill */
    if (pill) {
      /** @type {Element} */ (pill.querySelector('.pqp-t')).textContent = /** @type {string} */ (
        /** @type {unknown} */ (total)
      );
      /** @type {Element} */ (pill.querySelector('.pqp-g')).textContent = '0';
      /** @type {Element} */ (pill.querySelector('.pqp-s')).textContent = '0';
      /** @type {HTMLElement} */ (pill.querySelector('.pqp-fill')).style.width = '0%';
    }

    var listWrap = document.createElement('div');
    container.appendChild(listWrap);

    var result = document.createElement('div');
    result.className = 'pa-result';
    container.appendChild(result);

    function refreshBar() {
      var g = graded.filter(Boolean).length;
      var s = correctFlags.filter(Boolean).length;
      if (pill) {
        /** @type {Element} */ (pill.querySelector('.pqp-g')).textContent = /** @type {string} */ (
          /** @type {unknown} */ (g)
        );
        /** @type {Element} */ (pill.querySelector('.pqp-s')).textContent = /** @type {string} */ (
          /** @type {unknown} */ (s)
        );
        /** @type {HTMLElement} */ (pill.querySelector('.pqp-fill')).style.width = (g / total) * 100 + '%';
      }
      if (g === total && total > 0) finish(s);
    }

    /** @param {number} score */
    function finish(score) {
      var pct = Math.round((score / total) * 100);
      var msg;
      if (pct >= 90) msg = 'Strong module result. Keep reviewing the wider exam coverage.';
      else if (pct >= 75) msg = 'Solid. Review the misses and the Exam Pitfalls tab.';
      else if (pct >= 60) msg = 'Getting there. Re-read the Study Guide, then retry.';
      else msg = 'Work through the Study Guide again, then retry.';

      if (/** @type {ExamQuizContext} */ (context).practiceScope === 'topic')
        msg =
          'Topic practice is a starting check, not module mastery. Explain your reasoning and try a new example on a later day.';

      /** @type {Map<string, { correct: number, total: number }>} */
      var domains = new Map();
      if (
        !transient &&
        questions.every(function (q) {
          return q.examDomain;
        })
      ) {
        questions.forEach(function (q, index) {
          var name = /** @type {string} */ (q.examDomain);
          var counts = domains.get(name) || { correct: 0, total: 0 };
          counts.total++;
          if (correctFlags[index]) counts.correct++;
          domains.set(name, counts);
        });
      }
      var resultsByDomain = Array.from(domains);
      var hasDomainCoverage = resultsByDomain.every(function (entry) {
        return entry[1].correct > 0;
      });
      var domainResults = '';
      if (resultsByDomain.length) {
        msg =
          pct >= 70 && hasDomainCoverage
            ? 'Review requirements met.'
            : 'To complete the review, score at least 70% and answer at least one question correctly in each domain.';
        domainResults =
          '<h3>Results by exam domain</h3><ul>' +
          resultsByDomain
            .map(function (entry) {
              var counts = entry[1];
              return (
                '<li>' +
                esc(entry[0]) +
                ' · ' +
                counts.correct +
                ' of ' +
                counts.total +
                (counts.correct < counts.total ? ' · Review suggested' : '') +
                '</li>'
              );
            })
            .join('') +
          '</ul>';
      }

      // Collect wrong questions for retry mode
      var wrongQuestions = questions.filter(function (q, i) {
        return !correctFlags[i];
      });
      var retryHtml =
        wrongQuestions.length > 0
          ? '<button class="pa-btn pa-retry-wrong" type="button">Retry wrong answers (' +
            wrongQuestions.length +
            ')</button>'
          : '';

      result.innerHTML =
        '<div class="sub pa-quiz-summary" role="heading" aria-level="3" tabindex="-1">Quiz complete</div>' +
        '<div class="big">' +
        score +
        ' / ' +
        total +
        ' (' +
        pct +
        '%)</div>' +
        '<div class="sub">' +
        msg +
        '</div>' +
        domainResults +
        retryHtml;
      result.classList.add('show');
      if (!completed && result.getClientRects().length) {
        /** @type {HTMLElement} */ (result.querySelector('.pa-quiz-summary')).focus({ preventScroll: true });
        result.scrollIntoView({ block: 'center' });
      }
      if (writable && !completed && typeof onComplete === 'function') onComplete(pct, score, total, hasDomainCoverage);
      completed = true;

      var retryBtn = result.querySelector('.pa-retry-wrong');
      if (retryBtn) {
        retryBtn.addEventListener('click', function () {
          if (!transient && conflicted) return;
          render(container, wrongQuestions, null, pill, true, context, !writable);
          var firstQuestion = /** @type {HTMLElement | null} */ (
            container.querySelector('.pa-q:not([hidden]) .scenario')
          );
          if (firstQuestion && firstQuestion.getClientRects().length) {
            firstQuestion.tabIndex = -1;
            firstQuestion.focus({ preventScroll: true });
            firstQuestion.scrollIntoView({ block: 'center' });
          }
        });
      }
    }

    /* Apply graded visual state to a card */
    /**
     * @param {HTMLElement} card
     * @param {ExamQuizQuestion} q
     * @param {string[]} selected
     */
    function applyGradedState(card, q, selected) {
      var optEls = card.querySelectorAll('.pa-opt');
      var verdict = /** @type {HTMLElement} */ (card.querySelector('.verdict'));
      var rationale = /** @type {HTMLElement} */ (card.querySelector('.rationale'));
      var checkBtn = /** @type {HTMLButtonElement} */ (card.querySelector('.check'));
      var isCorrect = setsEqual(selected, q.correctOptions);

      optEls.forEach(function (el) {
        el.classList.add('disabled');
        var id = /** @type {string} */ (el.getAttribute('data-id'));
        var inAnswer = q.correctOptions.indexOf(id) >= 0;
        var picked = selected.indexOf(id) >= 0;
        el.classList.toggle('selected', picked);
        var badge = el.querySelector('.key');
        if (inAnswer) {
          el.classList.add('correct');
          if (badge)
            badge.innerHTML =
              esc(badge.textContent || '') + '<svg class="i" aria-hidden="true"><use href="#i-check"/></svg>';
        } else if (picked) {
          el.classList.add('wrong');
          if (badge)
            badge.innerHTML =
              esc(badge.textContent || '') + '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
        }
      });

      card.classList.add('answered');
      card.classList.toggle('ok', isCorrect);
      card.classList.toggle('no', !isCorrect);
      verdict.className = 'verdict show ' + (isCorrect ? 'ok' : 'no');
      if (isCorrect) {
        verdict.textContent = 'Correct.';
      } else {
        var ans = q.correctOptions
          .map(function (cid) {
            var i = q.options.findIndex(function (o) {
              return o.id === cid;
            });
            return LETTERS[i];
          })
          .join(', ');
        verdict.textContent =
          q.type === 'multi-select'
            ? 'Incorrect (no partial credit). Correct set: ' + ans
            : 'Incorrect. Correct answer: ' + ans;
      }
      rationale.classList.add('show');
      checkBtn.disabled = true;
      return isCorrect;
    }

    /* Build each question card */
    questions.forEach(function (q, idx) {
      var isMulti = q.type === 'multi-select';
      var saved = state.answers[q.questionId] || /** @type {Partial<ExamQuizAnswer>} */ ({});
      var selected = saved.selected ? saved.selected.slice() : [];

      var card = document.createElement('div');
      card.className = 'pa-q';
      card.setAttribute('data-idx', /** @type {string} */ (/** @type {unknown} */ (idx)));

      var typeLabel = isMulti
        ? 'Choose ' + esc(q.selectCount || q.correctOptions.length) + ' answers'
        : 'Choose one answer';

      var optsHtml = q.options
        .map(function (o, i) {
          return (
            '<div class="pa-opt ' +
            (isMulti ? 'multi' : 'single') +
            '" data-id="' +
            esc(o.id) +
            '">' +
            '<span class="key">' +
            LETTERS[i] +
            '</span>' +
            '<span class="txt">' +
            esc(o.text) +
            '</span>' +
            '</div>'
          );
        })
        .join('');

      card.innerHTML =
        '<div class="qhead">' +
        '<span class="qtype ' +
        (isMulti ? 'multi' : '') +
        '">' +
        typeLabel +
        '</span>' +
        '<span class="qno">Question ' +
        (idx + 1) +
        ' / ' +
        total +
        '</span>' +
        '</div>' +
        '<div class="scenario">' +
        esc(q.scenario) +
        '</div>' +
        '<div class="opts">' +
        optsHtml +
        '</div>' +
        '<div class="controls">' +
        '<button class="pa-btn primary check" type="button">Check answer</button>' +
        (q.hint
          ? '<div class="hint-wrap"><button class="pa-hint-btn" type="button" aria-expanded="false">Hint <svg class="i hint-caret" aria-hidden="true"><use href="#i-chevron-right"/></svg></button><div class="hintbox">' +
            esc(q.hint) +
            '</div></div>'
          : '') +
        '</div>' +
        '<div class="verdict"></div>' +
        '<div class="rationale"><b>Rationale:</b> ' +
        esc(q.rationale || '') +
        (global.QuilynJournal
          ? global.QuilynJournal.feedbackHTML(
              global.QuilynJournal.quizQuestion(
                /** @type {string} */ (context.track),
                context.moduleId || '',
                q,
                context.domain,
              ),
            )
          : '') +
        '</div>';

      listWrap.appendChild(card);

      var optEls = card.querySelectorAll('.pa-opt');
      var checkBtn = /** @type {HTMLButtonElement} */ (card.querySelector('.check'));
      var hintBtn = card.querySelector('.pa-hint-btn');
      var hintBox = card.querySelector('.hintbox');

      if (hintBtn && hintBox) {
        hintBtn.addEventListener('click', function () {
          var open = /** @type {Element} */ (hintBox).classList.toggle('show');
          /** @type {Element} */ (hintBtn).classList.toggle('open', open);
          /** @type {Element} */ (hintBtn).setAttribute('aria-expanded', String(open));
        });
      }

      /* Restore persisted state for this question */
      if (saved.graded) {
        graded[idx] = true;
        correctFlags[idx] = applyGradedState(card, q, selected);
      } else if (selected.length > 0) {
        // Restore pre-check selections
        optEls.forEach(function (el) {
          if (selected.indexOf(/** @type {string} */ (el.getAttribute('data-id'))) >= 0) {
            el.classList.add('selected');
          }
        });
      }

      /* Option click */
      optEls.forEach(function (el) {
        el.addEventListener('click', function () {
          if ((!transient && conflicted) || graded[idx]) return;
          _kbActiveIdx = idx; /* track which question is active for keyboard */
          var id = /** @type {string} */ (el.getAttribute('data-id'));
          if (isMulti) {
            var pos = selected.indexOf(id);
            if (pos >= 0) {
              selected.splice(pos, 1);
              el.classList.remove('selected');
            } else {
              selected.push(id);
              el.classList.add('selected');
            }
          } else {
            selected = [id];
            optEls.forEach(function (x) {
              x.classList.remove('selected');
            });
            el.classList.add('selected');
          }
          // Persist selection immediately
          state.answers[q.questionId] = {
            selected: selected.slice(),
            graded: false,
            signature: global.QuilynProgress.quizSignature(q),
          };
          persist();
          if (navigation) navigation.refresh();
        });
      });

      /* Check answer */
      checkBtn.addEventListener('click', function () {
        if ((!transient && conflicted) || graded[idx]) return;
        if (selected.length === 0) {
          var verdict = /** @type {HTMLElement} */ (card.querySelector('.verdict'));
          verdict.textContent = 'Select an answer first.';
          verdict.className = 'verdict no show';
          return;
        }
        graded[idx] = true;
        var isCorrect = applyGradedState(card, q, selected);
        correctFlags[idx] = isCorrect;

        // Persist graded state
        state.answers[q.questionId] = {
          selected: selected.slice(),
          graded: true,
          correct: isCorrect,
          signature: global.QuilynProgress.quizSignature(q),
        };
        persist();
        if (writable && global.QuilynJournal) {
          var rows = questions
            .filter(function (item) {
              return state.answers[item.questionId] && state.answers[item.questionId].graded;
            })
            .map(function (item) {
              return {
                snapshot: global.QuilynJournal.quizQuestion(
                  /** @type {string} */ (context.track),
                  context.moduleId || '',
                  item,
                  context.domain,
                ),
                selected: state.answers[item.questionId].selected.slice(),
                conf: null,
              };
            });
          global.QuilynJournal.record(
            {
              id: /** @type {string} */ (state.attemptId),
              track: /** @type {string} */ (context.track),
              kind: transient && context.practiceScope !== 'topic' ? 'retry' : 'quiz',
              mode: 'practice',
              name: context.name || 'Quiz',
              total: total,
              startedAt: state.startedAt,
              status: rows.length === total ? 'completed' : 'in-progress',
            },
            rows,
          );
        }
        refreshBar();
        if (navigation) navigation.refresh();
      });
    });

    if (total && global.QuilynJournal && global.QuilynJournal.practiceControls) {
      var moduleKey = storageKey();
      var lastQuestion = transient ? undefined : lastQuestionByModule.get(moduleKey);
      navigation = global.QuilynJournal.practiceControls(
        listWrap,
        questions,
        state.answers,
        function (index) {
          _kbActiveIdx = index;
          if (!transient) lastQuestionByModule.set(moduleKey, questions[index].questionId);
        },
        lastQuestion,
      );
    }
    // Sync bar with any restored graded questions
    refreshBar();

    /* Reset */
    resetBtn.addEventListener('click', function () {
      if (!transient && conflicted) return;
      if (writable && global.QuilynJournal && !global.QuilynJournal.abandon(state.attemptId)) return;
      if (!transient && writable) {
        clearState();
        lastQuestionByModule.delete(storageKey());
      }
      render(container, questions, onComplete, pill, transient, context, !writable);
      container.scrollIntoView({ behavior: 'smooth' });
    });
  }

  /** @type {((event: WindowEventMap['quilyn-progress-external']) => void) | null} */
  var externalQuiz = null;
  function unmount() {
    if (externalQuiz) {
      global.removeEventListener('quilyn-progress-external', externalQuiz);
      externalQuiz = null;
    }
    document.removeEventListener('keydown', _kbHandler);
    _kbContainer = null;
    _kbActiveIdx = null;
  }
  global.PegaQuiz = { render: render, unmount: unmount };
})(window);
