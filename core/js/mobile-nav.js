/* Navigation drawer: backdrop, scroll lock and focus across shadow DOM. */
(function (w) {
  'use strict';
  var /** @type {HTMLElement} */ drawer,
    /** @type {HTMLElement} */ main,
    /** @type {HTMLElement} */ toggle,
    /** @type {HTMLButtonElement} */ backdrop,
    /** @type {HTMLButtonElement} */ close,
    /** @type {number | null} */ scrollY = null;

  /**
   * @param {boolean} open
   * @param {boolean} [restore]
   */
  function setOpen(open, restore) {
    if (!drawer) return;

    drawer.classList.toggle('open', open);
    drawer.inert = !open;
    main.inert = open;
    backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      if (scrollY === null) {
        scrollY = w.scrollY;
        document.body.style.setProperty('--drawer-scroll', -scrollY + 'px');
        document.body.classList.add('quilyn-menu-open');
      }
      close.focus();
    } else {
      drawer.removeAttribute('role');
      drawer.removeAttribute('aria-modal');
      if (scrollY !== null) {
        document.body.classList.remove('quilyn-menu-open');
        document.body.style.removeProperty('--drawer-scroll');
        w.scrollTo(0, scrollY);
        scrollY = null;
      }
      if (restore || drawer.contains(document.activeElement)) toggle.focus();
    }
  }
  /**
   * @param {Element | ShadowRoot} root
   * @returns {HTMLElement[]}
   */
  function focusables(root) {
    var /** @type {HTMLElement[]} */ items = [];
    Array.from(root.children).forEach(function (el) {
      if (
        el.matches('button,a[href],input,select,[tabindex="0"]') &&
        !(/** @type {HTMLButtonElement} */ (el).disabled) &&
        el.getClientRects().length &&
        w.getComputedStyle(el).visibility !== 'hidden'
      )
        items.push(/** @type {HTMLElement} */ (el));
      items.push.apply(items, focusables(el.shadowRoot || el));
    });
    return items;
  }
  w.QuilynMobileNav = {
    close: function () {
      setOpen(false, false);
    },
    init: function () {
      drawer = /** @type {HTMLElement} */ (document.getElementById('paSidebar'));
      main = /** @type {HTMLElement} */ (document.querySelector('.pa-main'));
      toggle = /** @type {HTMLElement} */ (document.getElementById('paMenuToggle'));
      close = document.createElement('button');
      close.id = 'quilyn-sidebar-close';
      close.className = 'pa-btn quilyn-sidebar-close';
      close.setAttribute('aria-label', 'Close menu');
      close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
      close.type = 'button';
      drawer.prepend(close);
      drawer.setAttribute('aria-label', 'Learning navigation');
      backdrop = document.createElement('button');
      backdrop.className = 'quilyn-menu-backdrop';
      backdrop.type = 'button';
      backdrop.tabIndex = -1;
      backdrop.setAttribute('aria-label', 'Close navigation menu');
      /** @type {HTMLElement} */ (document.querySelector('.pa-app')).appendChild(backdrop);
      toggle.setAttribute('aria-controls', 'paSidebar');
      toggle.onclick = function () {
        setOpen(!drawer.classList.contains('open'));
      };
      close.onclick = backdrop.onclick = function () {
        setOpen(false, true);
      };
      drawer.addEventListener('click', function (e) {
        if (
          /** @type {Element[]} */ (e.composedPath()).some(function (el) {
            return el.tagName === 'A' && el.hasAttribute('href');
          })
        )
          setOpen(false, true);
      });
      drawer.addEventListener('keydown', function (e) {
        if (!drawer.classList.contains('open') || e.defaultPrevented) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          setOpen(false, true);
        }
        if (e.key === 'Tab') {
          var items = focusables(drawer),
            active = e.composedPath()[0];
          if (e.shiftKey && active === items[0]) {
            e.preventDefault();
            items[items.length - 1].focus();
          } else if (!e.shiftKey && active === items[items.length - 1]) {
            e.preventDefault();
            items[0].focus();
          }
        }
      });
      var previousWidth = w.innerWidth;
      w.addEventListener('resize', function () {
        if (drawer.classList.contains('open') && w.innerWidth !== previousWidth) setOpen(false, true);
        previousWidth = w.innerWidth;
      });
      setOpen(false, false);
    },
  };
})(window);
