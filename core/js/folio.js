(function (global) {
  'use strict';
  // Keys follow the printed order in the two cover sheets.
  const editions = new Map([
    ['CTFL', 'Certified Tester\nFoundation Level'],
    ['PSSA', 'Senior System\nArchitect'],
    ['TDS1', 'Test Design\nSpecialist 1'],
    ['PSA', 'System\nArchitect'],
    ['TAS1', 'Automation\nSpecialist 1'],
    ['PBA', 'Business\nArchitect'],
    ['TDS2', 'Test Design\nSpecialist 2'],
    ['AE1', 'Automation\nEngineer 1'],
    ['TAPI', 'API Testing'],
    ['TESTIM', 'Testim Product\nConsultant'],
    ['TMOB', 'Mobile Test\nAutomation'],
    ['TAS2', 'Automation\nSpecialist 2'],
  ]);
  let lastList = true;
  /** @type {(() => void) | null} */
  let stopWatching = null;

  /** @param {string} s */
  function esc(s) {
    return s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
  /** @param {string} id */
  function icon(id) {
    return '<svg class="i" aria-hidden="true"><use href="#i-' + esc(id) + '"/></svg>';
  }
  /** @param {QlTrack} track */
  function edition(track) {
    const id = track.trackId,
      i = [...editions.keys()].indexOf(id);
    return {
      track,
      number: i < 0 ? editions.size : i,
      title: editions.get(id) || track.trackName,
      publisher: i < 0 ? 'Quilyn' : id === 'CTFL' ? 'ISTQB' : id.startsWith('P') ? 'Pega' : 'Tricentis',
      href: '#' + esc(encodeURIComponent(id)),
    };
  }
  /** @param {QlTrack[]} tracks */
  function booksFor(tracks) {
    return tracks.map(edition).sort((a, b) => a.number - b.number);
  }
  /** @param {QlTrack} track */
  function trackLabel(track) {
    const book = edition(track);
    return book.publisher + ' / ' + book.title.replaceAll('\n', ' ');
  }
  /** @param {ReturnType<typeof edition>} book */
  function art(book) {
    const i = book.number;
    if (i === editions.size)
      return 'style="--artbook:none;--pos:0%;--by:0%;--bh:100%;--paper-stock:#173e58;--letter:#fff4dd"';
    return (
      'style="--artbook:var(' +
      (i < 3 ? '--prints' : '--more') +
      ');--pos:' +
      (i % 3) * 50 +
      '%;--by:' +
      Math.max(0, Math.floor(i / 3) - 1) * 50 +
      '%;--bh:' +
      (i < 3 ? 100 : 301) +
      '%;--paper-stock:' +
      ([2, 4, 6, 8, 10].includes(i) ? '#f5cb6b' : '#173e58') +
      ';--letter:' +
      ([2, 4, 6, 8, 10].includes(i) ? '#181c24' : '#fff4dd') +
      '"'
    );
  }
  /** @param {ReturnType<typeof edition>} book */
  function jacket(book) {
    return `<span class="case"><span class="jacket"><small>${esc(book.publisher)}</small> <strong>${esc(book.title)}</strong></span></span>`;
  }
  /**
   * @param {ReturnType<typeof edition>[]} books
   * @param {string} activeId
   */
  function lastReading(books, activeId) {
    const state = global.QuilynStudy?.read();
    return books
      .flatMap((book) => {
        const positions = state?.tracks[book.track.trackId]?.positions;
        if (!positions) return [];
        return book.track.modules
          .filter((m) => m.ready !== false && positions[m.id])
          .map((module) => ({ book, module, pos: positions[module.id] }));
      })
      .sort(
        (a, b) =>
          Date.parse(b.pos.at) - Date.parse(a.pos.at) ||
          Number(b.book.track.trackId === activeId) - Number(a.book.track.trackId === activeId),
      )[0];
  }

  /**
   * @param {HTMLElement} shelf
   * @param {(direction: number) => void} shift
   */
  function dragShelf(shelf, shift) {
    /** @type {{ id: number, x: number, y: number, horizontal: boolean } | null} */
    let drag = null;
    let suppressClick = false;
    const reset = () => {
      drag = null;
      shelf.removeAttribute('data-dragging');
      shelf.style.removeProperty('--shelf-drag');
    };
    shelf.onpointerdown = (event) => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      suppressClick = false;
      if (/** @type {Element} */ (event.target).closest('button')) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
    };
    shelf.onpointermove = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const x = event.clientX - drag.x;
      const y = event.clientY - drag.y;
      if (!drag.horizontal) {
        if (Math.abs(y) >= 12 && Math.abs(y) > Math.abs(x)) {
          reset();
          return;
        }
        if (Math.abs(x) < 12 || Math.abs(x) <= Math.abs(y) * 1.2) return;
        drag.horizontal = true;
        suppressClick = true;
        shelf.setPointerCapture?.(event.pointerId);
        shelf.setAttribute('data-dragging', '');
      }
      event.preventDefault();
      shelf.style.setProperty('--shelf-drag', Math.max(-28, Math.min(28, x * 0.3)) + 'px');
    };
    shelf.onpointerup = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const x = event.clientX - drag.x;
      const direction = drag.horizontal && Math.abs(x) >= 32 ? (x < 0 ? 1 : -1) : 0;
      reset();
      if (direction) shift(direction);
    };
    shelf.onpointerleave = (event) => {
      if (drag?.id === event.pointerId && !drag.horizontal) reset();
    };
    shelf.onpointercancel = (event) => {
      if (drag?.id === event.pointerId) reset();
    };
    shelf.onlostpointercapture = (event) => {
      if (event.target === shelf && drag?.id === event.pointerId) reset();
    };
    shelf.ondragstart = (event) => event.preventDefault();
    shelf.addEventListener?.(
      'click',
      (event) => {
        if (!suppressClick || !event.detail) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
  }

  /**
   * @param {HTMLElement} container
   * @param {QlTrack[]} tracks
   * @param {string} activeId
   */
  function mount(container, tracks, activeId) {
    stopWatching?.();
    const books = booksFor(tracks);
    const last = lastReading(books, activeId);
    const saved = global.history?.state?.quilynFolio;
    const fallback = last ? books.indexOf(last.book) : Math.min(1, books.length - 1);
    let at = Number.isInteger(saved?.at) && books[saved.at] ? saved.at : fallback;
    let list = saved ? saved.list === true : lastList;
    lastList = list;
    /** @type {{ href: string, resume: boolean } | null} */
    let activeLink = saved?.activated || null;
    const chevron = icon('chevron-right');
    const rows = books
      .map(
        (book) =>
          `<li><a href="${book.href}"><span class="book-preview" aria-hidden="true" ${art(book)}>${jacket(book)}</span><span class="rowcopy"><small>${esc(book.publisher)}</small> <strong>${esc(book.title.replaceAll('\n', ' '))}</strong></span>${icon('arrow-right')}</a></li>`,
      )
      .join('');
    let label = books.length + ' preparation tracks',
      heading = 'Choose a book to start',
      action = '<button type="button" class="call" data-view="list">Browse all tracks ' + chevron + '</button>';
    if (last) {
      const { book, module, pos } = last;
      const section = pos.tab === 'guide' && pos.section;
      label = esc(
        book.publisher + ' · ' + book.title + (section && section !== module.name ? ' · ' + module.name : ''),
      );
      heading = esc(section || module.name);
      const tab = pos.tab === 'guide' && pos.section ? 'resume' : encodeURIComponent(pos.tab);
      action = `<a class="call" href="${book.href}/${esc(encodeURIComponent(module.id))}/${esc(tab)}">${pos.tab === 'guide' ? 'Continue reading' : 'Continue learning'} ${chevron}</a>`;
    }
    container.innerHTML = `<div class="q-folio" data-presentation="${list ? 'list' : 'shelf'}">
      <div class="catalog">
        <div class="library-title"><h1>${list ? 'Preparation tracks' : 'My library'}</h1>
          <div class="view-select" role="group" aria-label="Library view">
            <button type="button" data-view="shelf" aria-label="Shelf view" aria-pressed="true">${icon('book')}<span>Shelf</span></button>
            <button type="button" data-view="list" aria-label="List view" aria-pressed="false">${icon('menu')}<span>List</span></button>
          </div>
        </div>
        <div class="volumes" role="group" aria-label="Preparation tracks" aria-live="polite">
          <button type="button" class="flip-book" data-shift="-1" aria-label="Previous books">${chevron}</button>
          <button type="button" class="flip-book" data-shift="1" aria-label="Next books">${chevron}</button>
        </div>
        <div class="ledge"></div>
        <ul class="flatlist" role="list" hidden>${rows}</ul>
      </div>
      <div class="continue"><span class="booktag">${icon('book')}</span><section><small>${label}</small><h2>${heading}</h2></section>${action}</div>
    </div>`;
    const root = /** @type {HTMLElement} */ (container.firstElementChild);
    const end = /** @type {HTMLButtonElement} */ (root.querySelector('[data-shift="1"]'));
    const route = global.location?.hash;
    /** @param {{ href: string, resume: boolean } | null} [activated] */
    function remember(activated) {
      if (activated !== undefined) activeLink = activated;
      if (global.history)
        global.history.replaceState(
          {
            ...global.history.state,
            quilynFolio: { list, at, offset: global.scrollY || 0, activated: activeLink },
          },
          '',
        );
    }

    function applyView() {
      root.dataset.presentation = list ? 'list' : 'shelf';
      const heading = root.querySelector('.library-title h1');
      if (heading) heading.textContent = list ? 'Preparation tracks' : 'My library';
      root.querySelectorAll('.view-select button').forEach((el) => {
        el.setAttribute('aria-pressed', String((el.getAttribute('data-view') === 'list') === list));
      });
      root.querySelectorAll('.volumes,.ledge').forEach((el) => el.toggleAttribute('hidden', list));
      root.querySelector('.continue')?.toggleAttribute('hidden', list && !last);
      root.querySelector('.flatlist')?.toggleAttribute('hidden', !list);
    }
    function show() {
      const start = Math.floor(at / 3) * 3;
      root.querySelectorAll('.volume').forEach((el) => el.remove());
      end.insertAdjacentHTML(
        'beforebegin',
        books
          .slice(start, start + 3)
          .map(
            (book, i) =>
              `<a class="volume${start + i === at ? ' front' : ''}" href="${book.href}" ${art(book)} title="${esc(book.track.trackName)}">${jacket(book)}</a>`,
          )
          .join(''),
      );
    }
    /** @param {number} direction */
    function shift(direction) {
      if (!books.length) return;
      if (global.matchMedia('(max-width: 660px)').matches) at = (at + direction + books.length) % books.length;
      else {
        const pages = Math.ceil(books.length / 3);
        const page = (Math.floor(at / 3) + direction + pages) % pages;
        at = Math.min(page * 3 + 1, books.length - 1);
      }
      show();
      remember(null);
    }
    root.onclick = (e) => {
      const target = /** @type {Element} */ (e.target);
      const button = target.closest('button');
      if (!button) {
        const link = target.closest('a[href^="#"]');
        const href = link?.getAttribute('href');
        if (link && href && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey)
          remember({ href, resume: link.classList.contains('call') });
        return;
      }
      if (button.dataset.shift) shift(Number(button.dataset.shift));
      else if (button.dataset.view) {
        list = button.dataset.view === 'list';
        lastList = list;
        applyView();
        if (button.classList.contains('call')) /** @type {HTMLElement} */ (root.querySelector('.flatlist a'))?.focus();
        remember(null);
      }
    };
    root.onkeydown = (e) => {
      if (list || e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const book = /** @type {Element} */ (e.target).closest('.volume');
      shift(e.key === 'ArrowLeft' ? -1 : 1);
      if (book) /** @type {HTMLElement} */ (root.querySelector('.front'))?.focus();
    };
    show();
    dragShelf(/** @type {HTMLElement} */ (root.querySelector('.volumes')), shift);
    applyView();
    const offset = Number.isFinite(saved?.offset) ? Math.max(0, saved.offset) : 0;
    global.scrollTo?.(0, offset);
    if (!saved) remember(null);
    const previous = activeLink;
    const links = Array.from(root.querySelectorAll(list ? '.flatlist a, .continue a' : '.volume, .continue a'));
    const activated =
      previous &&
      (links.find((el) => el.getAttribute('href') === previous.href) ||
        (previous.resume && root.querySelector('.continue a')));
    /** @type {HTMLElement} */ (activated || container).focus?.({ preventScroll: true });

    if (global.addEventListener) {
      let timer = 0;
      const scroll = () => {
        if (!root.isConnected || global.location.hash !== route) return;
        clearTimeout(timer);
        timer = global.setTimeout(() => {
          if (root.isConnected && global.location.hash === route) remember();
        }, 180);
      };
      const beforeLink = (/** @type {MouseEvent} */ event) => {
        if (
          root.isConnected &&
          global.location.hash === route &&
          event.target instanceof Element &&
          !root.contains(event.target) &&
          event.target.closest('a[href^="#"]')
        )
          remember(null);
      };
      global.addEventListener('scroll', scroll, { passive: true });
      document.addEventListener('click', beforeLink);
      stopWatching = () => {
        clearTimeout(timer);
        global.removeEventListener('scroll', scroll);
        document.removeEventListener('click', beforeLink);
      };
    }
  }
  global.QuilynFolio = { mount, trackLabel };
})(window);
