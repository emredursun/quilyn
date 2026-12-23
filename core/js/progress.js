/* Versioned progress boundary. Existing storage IDs are intentionally stable. */
(function (global) {
  'use strict';
  var ACTIVITY_KEY = 'quilyn_activity';
  var observed = /** @type {Map<string, string | null>} */ (new Map()),
    resetting = false;
  /**
   * @param {string} track
   * @param {string} id
   */
  function moduleId(track, id) {
    return track === 'PSA' && /^m(0[1-9]|[1-3][0-9]|4[0-8])$/i.test(id) ? 'SA-M' + id.slice(1) : id;
  }
  /** @param {string} key */
  function sessionKey(key) {
    return /^pq_state_|^pegaMock_/.test(key);
  }
  /** @param {string} key */
  function conflict(key) {
    return sessionKey(key) && observed.has(key) && localStorage.getItem(key) !== observed.get(key);
  }
  /**
   * @param {unknown} v
   * @returns {v is Record<string, unknown>}
   */
  var record = function (v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  };
  /**
   * @param {unknown} v
   * @returns {v is string[]}
   */
  var strings = function (v) {
    return (
      Array.isArray(v) &&
      v.every(function (x) {
        return typeof x === 'string';
      })
    );
  };
  /**
   * @param {unknown} v
   * @param {number} min
   * @param {number} max
   * @returns {v is number}
   */
  var number = function (v, min, max) {
    return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  };
  /**
   * @param {unknown} v
   * @param {number} min
   * @param {number} max
   * @returns {v is number}
   */
  var integer = function (v, min, max) {
    return number(v, min, max) && Number.isInteger(v);
  };
  /**
   * @param {unknown} v
   * @returns {v is string}
   */
  var date = function (v) {
    return typeof v === 'string' && Number.isFinite(Date.parse(v));
  };
  /**
   * @param {unknown} v
   * @param {number} depth
   * @returns {boolean}
   */
  function safeTree(v, depth) {
    if (depth > 30) return false;
    if (v === null || typeof v !== 'object') return true;
    return Object.keys(v).every(function (k) {
      return (
        !['__proto__', 'prototype', 'constructor'].includes(k) &&
        safeTree(/** @type {Record<string, unknown>} */ (v)[k], depth + 1)
      );
    });
  }
  /**
   * @param {unknown} v
   * @param {(value: unknown, key: string) => unknown} fn
   */
  function everyObject(v, fn) {
    return (
      record(v) &&
      Object.keys(v).every(function (k) {
        return fn(v[k], k);
      })
    );
  }
  /** @param {unknown} v */
  function quizRecords(v) {
    return everyObject(v, function (r) {
      return (
        record(r) &&
        number(r.highScore, 0, 100) &&
        integer(r.attempts, 0, 1000000) &&
        (r.lastAttempted == null || date(r.lastAttempted)) &&
        Array.isArray(r.scoreHistory) &&
        r.scoreHistory.every(function (s) {
          return number(s, 0, 100);
        })
      );
    });
  }
  /** @param {unknown} v */
  function lms(v) {
    return (
      record(v) &&
      everyObject(v.userProgress, function (t) {
        return record(t) && strings(t.completedModules) && quizRecords(t.quizRecords);
      })
    );
  }
  /** @param {unknown} v */
  function srs(v) {
    return (
      record(v) &&
      (v.cards === undefined ||
        everyObject(v.cards, function (c) {
          return (
            record(c) &&
            integer(c.box, 1, 5) &&
            date(c.dueDate) &&
            integer(c.totalSeen, 0, 1000000) &&
            integer(c.totalCorrect, 0, c.totalSeen) &&
            (c.surpriseCount === undefined || integer(c.surpriseCount, 0, c.totalSeen))
          );
        })) &&
      (v.streak === undefined || integer(v.streak, 0, 1000000)) &&
      (v.lastStudyDate == null || date(v.lastStudyDate)) &&
      (v.surpriseIds === undefined || strings(v.surpriseIds))
    );
  }
  /**
   * Whether a parsed value has the shape expected under this storage key.
   * @param {string} key
   * @param {any} v parsed JSON of any shape; this function is what checks it
   * @returns {boolean}
   */
  function validEntry(key, v) {
    if (!safeTree(v, 0)) return false;
    if (key === 'pega_theme') return v === 'light' || v === 'dark';
    if (key === 'pega_lms_state') return lms(v);
    if (key === 'pega_universal_state')
      return (
        record(v) &&
        typeof v.activeTrack === 'string' &&
        (v.lms === undefined || lms(v.lms)) &&
        everyObject(v.tracks, function (t) {
          return (
            record(t) &&
            (t.mock === undefined ||
              everyObject(t.mock, function (score) {
                return number(score, 0, 100);
              })) &&
            (t.srs === undefined || srs(t.srs))
          );
        }) &&
        (v.quiz === undefined || record(v.quiz))
      );
    if (/^pq_state_(?:default|#[A-Za-z0-9-]+\/[A-Za-z0-9-]+)$/.test(key)) {
      var modern = v && v.version === 2,
        entries = modern ? v.answers : v;
      return (
        (!modern ||
          ((v.attemptId === undefined || (typeof v.attemptId === 'string' && v.attemptId.length <= 200)) &&
            (v.startedAt === undefined || date(v.startedAt)))) &&
        everyObject(entries, function (q, id) {
          return (
            (modern ? id.length > 0 && id.length <= 120 : /^\d+$/.test(id)) &&
            record(q) &&
            strings(q.selected) &&
            new Set(q.selected).size === q.selected.length &&
            typeof q.graded === 'boolean' &&
            (q.correct === undefined || typeof q.correct === 'boolean') &&
            (!modern || (typeof q.signature === 'string' && q.signature.length <= 20000))
          );
        })
      );
    }
    if (/^pegaMock_[A-Za-z0-9-]+_.{1,120}$/.test(key))
      return (
        record(v) &&
        Array.isArray(v.answers) &&
        (v.durationMinutes === undefined || integer(v.durationMinutes, 1, 1440)) &&
        (v.mode === undefined || ['practice', 'simulation'].includes(/** @type {string} */ (v.mode))) &&
        (v.attemptId === undefined || (typeof v.attemptId === 'string' && v.attemptId.length <= 200)) &&
        (v.startedAt === undefined || date(v.startedAt)) &&
        (v.deadline === undefined || number(v.deadline, 0, 1e15)) &&
        (v.signature === undefined || (typeof v.signature === 'string' && v.signature.length <= 1000000)) &&
        (v.optionOrderVersion === undefined || v.optionOrderVersion === 1) &&
        (v.flags === undefined ||
          (Array.isArray(v.flags) &&
            v.flags.length === v.answers.length &&
            v.flags.every(function (b) {
              return typeof b === 'boolean';
            }))) &&
        (v.index === undefined || integer(v.index, 0, Math.max(0, v.answers.length - 1))) &&
        (v.view === undefined || ['single', 'list'].includes(/** @type {string} */ (v.view))) &&
        typeof v.name === 'string' &&
        number(v.remaining, 0, 86400) &&
        Array.isArray(v.answers) &&
        v.answers.every(function (a) {
          return (
            Array.isArray(a) &&
            new Set(a).size === a.length &&
            a.every(function (i) {
              return integer(i, 0, 99);
            })
          );
        }) &&
        Array.isArray(v.checked) &&
        v.checked.length === v.answers.length &&
        v.checked.every(function (b) {
          return typeof b === 'boolean';
        })
      );
    if (key === 'quilyn_study')
      return (
        !!global.QuilynStudy && global.QuilynStudy.valid(/** @type {Parameters<QuilynStudyApi['valid']>[0]} */ (v))
      );
    if (key === 'quilyn_learning')
      return (
        !!global.QuilynJournal &&
        global.QuilynJournal.valid(/** @type {Parameters<QuilynJournalApi['valid']>[0]} */ (v))
      );
    if (key === ACTIVITY_KEY)
      return (
        record(v) &&
        v.version === 1 &&
        Array.isArray(v.events) &&
        v.events.length <= 10000 &&
        v.events.every(function (e) {
          return (
            record(e) &&
            typeof e.id === 'string' &&
            date(e.at) &&
            /^\d{4}-\d{2}-\d{2}$/.test(/** @type {string} */ (e.day)) &&
            typeof e.track === 'string' &&
            ['quiz', 'mock', 'review', 'visit'].includes(/** @type {string} */ (e.kind)) &&
            typeof e.subject === 'string'
          );
        })
      );
    return false;
  }
  /** @param {string} message */
  function notify(message) {
    global.QuilynStorageNotice = message;
    global.dispatchEvent(new CustomEvent('quilyn-storage-error', { detail: message }));
  }
  /**
   * @template T
   * @param {string} key
   * @param {T} fallback returned when nothing readable is saved
   * @returns {T}
   */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (sessionKey(key)) {
        observed.set(key, raw);
        if (!watched.has(key)) watched.set(key, raw);
      }
      if (raw === null) return fallback;
      var value = key === 'pega_theme' ? raw : JSON.parse(raw);
      if (!validEntry(key, value)) throw new Error('invalid saved data');
      if (watched && watched.has(key) && watched.get(key) !== raw) {
        watched.set(key, raw);
        external(key);
      }
      return /** @type {T} */ (value);
    } catch (e) {
      // Only the error name: a parse error message can quote the saved data.
      if (global.QuilynLog) global.QuilynLog('warn', 'storage-read-failed', { reason: /** @type {Error} */ (e).name });
      notify('Saved progress could not be read. Export a backup before resetting your data.');
      return fallback;
    }
  }
  /**
   * @param {string} key
   * @param {unknown} value
   */
  function write(key, value) {
    if (resetting) return false;
    if (!validEntry(key, value)) {
      notify('Progress was not saved because its format is invalid.');
      return false;
    }
    try {
      if (conflict(key)) {
        notify(
          'This quiz or exam changed in another tab. Reopen it to use the latest saved answers; this tab will not overwrite them.',
        );
        return false;
      }
      var current = localStorage.getItem(key),
        valid = true;
      if (current !== null) {
        try {
          valid = validEntry(key, key === 'pega_theme' ? current : JSON.parse(current));
        } catch (_) {
          valid = false;
        }
        if (!valid) {
          // Keep the original raw value available for recovery before replacing it.
          localStorage.setItem('quilyn_recovery_' + key, current);
          notify(
            'Invalid saved data was preserved in your export as a recovery entry. New progress will be saved separately from that copy.',
          );
        }
      }
      localStorage.setItem(key, key === 'pega_theme' ? /** @type {string} */ (value) : JSON.stringify(value));
      if (sessionKey(key)) observed.set(key, localStorage.getItem(key));
      watched.set(key, localStorage.getItem(key));
      return true;
    } catch (e) {
      if (global.QuilynLog) global.QuilynLog('error', 'storage-write-failed', {}, e);
      notify('Progress could not be saved. Browser storage may be full or unavailable. Export a backup.');
      return false;
    }
  }
  /** @param {string} key */
  function remove(key) {
    try {
      if (conflict(key)) {
        notify('The saved session changed in another tab. Reopen it before resetting.');
        return false;
      }
      localStorage.removeItem(key);
      if (sessionKey(key)) observed.set(key, null);
      watched.set(key, null);
      return true;
    } catch (_) {
      notify('Saved progress could not be removed. Browser storage is unavailable.');
      return false;
    }
  }
  /** @param {unknown} b */
  function validateBundle(b) {
    if (!record(b) || b.version !== 2 || !record(b.state) || !safeTree(b, 0))
      throw new Error('Unsupported or invalid backup.');
    var keys = Object.keys(b.state);
    if (
      !keys.length ||
      !keys.every(function (k) {
        return validEntry(k, /** @type {StoredBundle} */ (/** @type {unknown} */ (b)).state[k]);
      })
    )
      throw new Error('Invalid progress values or unsupported storage entries. No changes were made.');
    return keys;
  }
  /** @param {unknown} b */
  function applyBundle(b) {
    if (resetting) throw new Error('Progress reset is in progress. Reload before importing.');
    var keys = validateBundle(b),
      previous = /** @type {Record<string, string | null>} */ ({});
    keys.forEach(function (k) {
      previous[k] = localStorage.getItem(k);
    });
    try {
      keys.forEach(function (k) {
        localStorage.setItem(
          k,
          k === 'pega_theme'
            ? /** @type {string} */ (/** @type {StoredBundle} */ (b).state[k])
            : JSON.stringify(/** @type {StoredBundle} */ (b).state[k]),
        );
      });
    } catch (e) {
      var recovered = true;
      keys.forEach(function (k) {
        try {
          if (previous[k] === null) localStorage.removeItem(k);
          else localStorage.setItem(k, /** @type {string} */ (previous[k]));
        } catch (_) {
          recovered = false;
        }
      });
      throw new Error(
        recovered
          ? 'Storage write failed. Previous values were restored.'
          : 'Storage write and recovery failed. Keep your backup; some entries may have changed.',
        { cause: e },
      );
    }
  }
  /** @param {unknown} bundle */
  async function validateReferences(bundle) {
    validateBundle(bundle);
    var registry = /** @type {ExamRegistry} */ (await global.QuilynRuntime.json('data/registry.json'));
    var unknown = /** @type {string[]} */ ([]);
    for (var key of Object.keys(/** @type {StoredBundle} */ (bundle).state)) {
      // validateBundle() has checked this value against its key; each branch casts to that shape.
      var value = /** @type {StoredBundle} */ (bundle).state[key],
        /** @type {RegExpExecArray | null} */
        match;
      if ((match = /^pq_state_#([^/]+)\/(.+)$/.exec(key))) {
        var track = registry.tracks.find(function (t) {
          return t.trackId === /** @type {RegExpExecArray} */ (match)[1];
        });
        var module =
          track &&
          track.modules.find(function (m) {
            return m.id === /** @type {RegExpExecArray} */ (match)[2] && m.ready !== false;
          });
        if (!module) {
          unknown.push(key);
          continue;
        }
        var data = /** @type {{ practiceQuiz: ExamQuizQuestion[] }} */ (await global.QuilynRuntime.json(module.file));
        var modern = /** @type {ExamQuizState} */ (value).version === 2,
          // Version 1 saved the answers at the top level, keyed by question index.
          entries = modern
            ? /** @type {ExamQuizState} */ (value).answers
            : /** @type {Record<string, ExamQuizAnswer>} */ (value);
        for (var id of Object.keys(entries)) {
          var question = modern
            ? data.practiceQuiz.find(function (q) {
                return q.questionId === id;
              })
            : data.practiceQuiz[Number(id)];
          if (modern && (!question || !matchesQuizSignature(question, /** @type {string} */ (entries[id].signature)))) {
            unknown.push(key + '/' + id);
            continue;
          }
          if (
            !question ||
            !entries[id].selected.every(function (option) {
              return /** @type {ExamQuizQuestion} */ (question).options.some(function (o) {
                return o.id === option;
              });
            })
          )
            throw new Error('Quiz answers do not match available content: ' + key);
          if (question.type === 'single-select' && entries[id].selected.length > 1)
            throw new Error('Single-select quiz has multiple answers: ' + key);
          if (!modern && question.courseKeyReviewVersion === 1) unknown.push(key + '/' + id);
        }
      } else if ((match = /^pegaMock_([^_]+)_(.+)$/.exec(key))) {
        var examTrack = registry.tracks.find(function (t) {
          return t.trackId === /** @type {RegExpExecArray} */ (match)[1];
        });
        // One file per track; the runtime fetches each of them once.
        var bank = examTrack
          ? /** @type {ExamBank} */ (await global.QuilynRuntime.json('data/mock-exams/' + match[1] + '.json'))
          : null;
        var exam = /** @type {ExamMockQuestion[]} */ (bank && bank[match[1]] && bank[match[1]][match[2]]);
        if (!exam) {
          unknown.push(key);
          continue;
        }
        var maxTime = ((examTrack && examTrack.exam && examTrack.exam.timeMinutes) || 90) * 60;
        if (
          /** @type {ExamSavedMock} */ (value).remaining > maxTime ||
          /** @type {ExamSavedMock} */ (value).name !== match[2] ||
          exam.length !== /** @type {ExamSavedMock} */ (value).answers.length ||
          /** @type {ExamSavedMock} */ (value).answers.some(function (answers, i) {
            return (
              answers.some(function (a) {
                return a >= exam[i].o.length;
              }) ||
              (exam[i].t === 'single' && answers.length > 1)
            );
          })
        )
          throw new Error('Saved exam answers do not match available content: ' + key);
      }
      if (key === 'quilyn_study')
        Object.keys(/** @type {SavedStudy} */ (value).tracks).forEach(function (trackId) {
          var meta = registry.tracks.find(function (t) {
            return t.trackId === trackId;
          });
          var available = new Set(
            meta
              ? meta.modules
                  .filter(function (m) {
                    return m.ready !== false;
                  })
                  .map(function (m) {
                    return m.id;
                  })
              : [],
          );
          /** @type {SavedStudy} */ (value).tracks[trackId].bookmarks
            .concat(Object.keys(/** @type {SavedStudy} */ (value).tracks[trackId].positions))
            .forEach(function (id) {
              if (!available.has(id)) unknown.push(trackId + '/' + id);
            });
        });
      if (key === 'quilyn_study' && global.QuilynStudy.validateSavedReferences)
        unknown.push(
          ...(await global.QuilynStudy.validateSavedReferences(
            /** @type {Parameters<QuilynStudyApi['validateSavedReferences']>[0]} */ (value),
            /** @type {Parameters<QuilynStudyApi['validateSavedReferences']>[1]} */ (registry),
          )),
        );
      var progress =
        key === 'pega_lms_state'
          ? /** @type {StoredLms} */ (value).userProgress
          : key === 'pega_universal_state'
            ? /** @type {StoredUniversalState} */ (value).lms &&
              /** @type {Required<StoredUniversalState>} */ (value).lms.userProgress
            : null;
      if (progress)
        Object.keys(progress).forEach(function (trackId) {
          var trackMeta = registry.tracks.find(function (t) {
            return t.trackId === trackId;
          });
          var ids = new Set(
            trackMeta
              ? trackMeta.modules.map(function (m) {
                  return m.id;
                })
              : [],
          );
          /** @type {StoredLms['userProgress']} */ (progress)[trackId].completedModules
            .concat(Object.keys(/** @type {StoredLms['userProgress']} */ (progress)[trackId].quizRecords))
            .forEach(function (id) {
              if (!ids.has(id)) unknown.push(trackId + '/' + id);
            });
        });
    }
    return [...new Set(unknown)];
  }
  /** @param {Pick<ExamQuizQuestion, 'type' | 'scenario' | 'options' | 'correctOptions'>} q */
  function quizSignature(q) {
    return JSON.stringify([
      q.type,
      q.scenario,
      q.options
        .map(function (o) {
          return [o.id, o.text];
        })
        .sort(function (a, b) {
          return a[0].localeCompare(b[0]);
        }),
      q.correctOptions.slice().sort(),
    ]);
  }
  // Reviewed wording edits retain their exact previous signatures, never just an ID.
  /**
   * @param {ExamQuizQuestion & { previousSignatures?: string[] }} q
   * @param {string} signature
   */
  function matchesQuizSignature(q, signature) {
    return signature === quizSignature(q) || (q.previousSignatures || []).indexOf(signature) >= 0;
  }
  /**
   * Carries saved answers over to the current questions, dropping any whose question changed.
   * @param {object} saved a version 2 quiz state, or the older map keyed by question index
   * @param {ExamQuizQuestion[]} questions
   */
  function quizState(saved, questions) {
    var next = /** @type {ExamQuizState} */ ({ version: 2, answers: {} });
    if (/** @type {ExamQuizState} */ (saved).attemptId) next.attemptId = /** @type {ExamQuizState} */ (saved).attemptId;
    if (/** @type {ExamQuizState} */ (saved).startedAt) next.startedAt = /** @type {ExamQuizState} */ (saved).startedAt;
    questions.forEach(function (q, i) {
      var modern = /** @type {ExamQuizState} */ (saved).version === 2,
        prior = modern
          ? /** @type {ExamQuizState} */ (saved).answers[q.questionId]
          : /** @type {Record<number, ExamQuizAnswer>} */ (saved)[i];
      var signature = quizSignature(q);
      if (
        !prior ||
        (!modern && q.courseKeyReviewVersion === 1) ||
        (modern && !matchesQuizSignature(q, /** @type {string} */ (prior.signature)))
      )
        return;
      if (
        !prior.selected.every(function (id) {
          return q.options.some(function (o) {
            return o.id === id;
          });
        })
      )
        return;
      next.answers[q.questionId] = Object.assign({}, prior, { signature: signature });
    });
    return next;
  }
  /**
   * Keeps a recovery copy of a value that is about to be replaced.
   * @param {string} key
   * @param {unknown} value
   */
  function archive(key, value) {
    if (resetting) return false;
    try {
      localStorage.setItem(
        'quilyn_recovery_' + key + '_' + Date.now() + '_' + Math.random().toString(36).slice(2),
        JSON.stringify(value),
      );
      return true;
    } catch (_) {
      notify('Older answers could not be preserved. Export a backup; quiz changes will not be saved in this session.');
      return false;
    }
  }
  /** @param {Date} d */
  function localDay(d) {
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }
  /**
   * @param {'quiz' | 'mock' | 'review' | 'visit'} kind
   * @param {string} track
   * @param {string} subject
   * @param {string} [id] repeated ids are recorded once
   */
  function activity(kind, track, subject, id) {
    var state = read(ACTIVITY_KEY, /** @type {StoredActivityLog} */ ({ version: 1, events: [] }));
    id = id || (global.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random());
    if (
      state.events.some(function (e) {
        return e.id === id;
      })
    )
      return;
    var now = new Date();
    state.events.push({
      id: id,
      at: now.toISOString(),
      day: localDay(now),
      kind: kind,
      track: track,
      subject: subject,
    });
    state.events = state.events.slice(-10000);
    write(ACTIVITY_KEY, state);
  }
  var watched = /** @type {Map<string, string | null>} */ (new Map());
  ['pega_universal_state', 'pega_lms_state', 'quilyn_study', 'quilyn_learning', 'pega_theme'].forEach(function (key) {
    try {
      watched.set(key, localStorage.getItem(key));
    } catch (_) {}
  });
  /** @param {string | null} key null when the whole storage was cleared */
  function external(key) {
    global.dispatchEvent(new CustomEvent('quilyn-progress-external', { detail: { key: key } }));
  }
  function poll() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    observed.forEach(function (_, key) {
      if (!watched.has(key)) watched.set(key, localStorage.getItem(key));
    });
    watched.forEach(function (previous, key) {
      try {
        var current = localStorage.getItem(key);
        if (current !== previous) {
          watched.set(key, current);
          external(key);
        }
      } catch (_) {}
    });
  }
  if (global.addEventListener) {
    global.addEventListener('storage', function (event) {
      if (event.storageArea && event.storageArea !== localStorage) return;
      if (event.key !== null && !/^(pega_|pq_state_|pegaMock_|quilyn_)/.test(event.key)) return;
      if (event.key) watched.set(event.key, event.newValue);
      external(event.key);
    });
    global.addEventListener('focus', poll);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', poll);
  }
  // Some embedded browsers share storage but omit cross-view storage events.
  // A visible-tab fallback also catches updates missed while the page was suspended.
  if (global.setInterval) global.setInterval(poll, 2000);

  global.QuilynProgress = {
    moduleId: moduleId,
    beginReset: function () {
      resetting = true;
    },
    validEntry: validEntry,
    read: read,
    sessionChanged: function (key) {
      try {
        return conflict(key);
      } catch (_) {
        return false;
      }
    },
    write: write,
    remove: remove,
    validateBundle: validateBundle,
    applyBundle: applyBundle,
    quizState: quizState,
    quizSignature: quizSignature,
    archive: archive,
    validateReferences: validateReferences,
    activity: activity,
    localDay: localDay,
    activityKey: ACTIVITY_KEY,
  };
})(window);
