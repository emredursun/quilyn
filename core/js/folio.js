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
  /** @param {ReturnType<typeof edition>} book */
  function art(book) {
    const i = book.number % editions.size;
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
   * @param {HTMLElement} container
   * @param {QlTrack[]} tracks
   * @param {string} activeId
   */
  function mount(container, tracks, activeId) {
    const books = tracks.map(edition).sort((a, b) => a.number - b.number);
    const last = lastReading(books, activeId);
    let at = last ? books.indexOf(last.book) : Math.min(1, books.length - 1);
    let list = false;
    const chevron = icon('chevron-right');
    const rows = books
      .map(
        (book) =>
          `<a href="${book.href}"><span class="tileart" ${art(book)}></span><span class="rowcopy"><small>${esc(book.publisher)} · ${book.track.modules.filter((m) => m.ready !== false).length} modules</small> <strong>${esc(book.title)}</strong></span>${chevron}</a>`,
      )
      .join('');
    let label = books.length + ' preparation tracks',
      heading = 'Choose a book to start',
      action = '<button type="button" class="call" data-view="list">Browse all tracks ' + chevron + '</button>';
    if (last) {
      const { book, module, pos } = last;
      label = esc(book.publisher + ' · ' + book.title);
      heading = esc(pos.tab === 'guide' && pos.section ? pos.section : module.name);
      const tab = pos.tab === 'guide' && pos.section ? 'resume' : encodeURIComponent(pos.tab);
      action = `<a class="call" href="${book.href}/${esc(encodeURIComponent(module.id))}/${esc(tab)}">${pos.tab === 'guide' ? 'Continue reading' : 'Continue learning'} ${chevron}</a>`;
    }
    container.innerHTML = `<div class="q-folio">
      <div class="catalog">
        <div class="library-title"><h1>My library</h1>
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
        <div class="flatlist" hidden>${rows}</div>
      </div>
      <div class="continue"><span class="booktag">${icon('book')}</span><section><small>${label}</small><h2>${heading}</h2></section>${action}</div>
    </div>`;
    const root = /** @type {HTMLElement} */ (container.firstElementChild);
    const end = /** @type {HTMLButtonElement} */ (root.querySelector('[data-shift="1"]'));
    function show() {
      const start = Math.floor(at / 3) * 3;
      root.querySelectorAll('.volume').forEach((el) => el.remove());
      end.insertAdjacentHTML(
        'beforebegin',
        books
          .slice(start, start + 3)
          .map(
            (book, i) =>
              `<a class="volume${start + i === at ? ' front' : ''}" href="${book.href}" ${art(book)} title="${esc(book.track.trackName)}"><span class="case"><span class="jacket"><small>${esc(book.publisher)}</small> <strong>${esc(book.title)}</strong></span></span></a>`,
          )
          .join(''),
      );
    }
    /** @param {number} direction */
    function shift(direction) {
      if (global.matchMedia('(max-width: 660px)').matches) at = (at + direction + books.length) % books.length;
      else {
        const pages = Math.ceil(books.length / 3);
        const page = (Math.floor(at / 3) + direction + pages) % pages;
        at = Math.min(page * 3 + 1, books.length - 1);
      }
      show();
    }
    root.onclick = (e) => {
      const button = /** @type {Element} */ (e.target).closest('button');
      if (!button) return;
      if (button.dataset.shift) shift(Number(button.dataset.shift));
      else if (button.dataset.view) {
        list = button.dataset.view === 'list';
        root
          .querySelectorAll('.view-select button')
          .forEach((el) =>
            el.setAttribute('aria-pressed', String(el.getAttribute('data-view') === button.dataset.view)),
          );
        root.querySelectorAll('.volumes,.ledge,.continue').forEach((el) => el.toggleAttribute('hidden', list));
        root.querySelector('.flatlist')?.toggleAttribute('hidden', !list);
        if (button.classList.contains('call')) /** @type {HTMLElement} */ (root.querySelector('.flatlist a'))?.focus();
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
  }
  global.QuilynFolio = { mount };
})(window);
