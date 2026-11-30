/**
 * The script that runs inside the page copy (CTA Buttons preview).
 *
 * The copy is a `srcdoc` frame with `sandbox="allow-scripts"` and no
 * same-origin: the site's own scripts were removed by the API, and this one
 * only talks to the app through postMessage. `document.baseURI` is the real
 * page address (the API wrote a <base>), which is how links and "same site"
 * are worked out.
 *
 * Messages (must match page-preview.tsx):
 *   frame → app : { type: 'cta-preview-ready' | 'cta-preview-height', height }
 *   frame → app : { type: 'cta-preview-pick-spot', sel, desc }
 *   frame → app : { type: 'cta-preview-pick-button', button: { sel, label, href, kind } }
 *   frame → app : { type: 'cta-preview-navigate', path }
 *   app → frame : { type: 'cta-preview-set', mode, targets: [{ sel, pos }], buttonHtml }
 *
 * Kept in plain ES5 so it runs on anything that renders the site.
 */
export const PREVIEW_SCRIPT = String.raw`
(function () {
  'use strict';
  var mode = 'view';
  var targets = [];
  var buttonHtml = '';
  var highlight = null;
  var CLICKABLE = 'a[href], button, input[type="submit"], input[type="button"], [role="button"]';
  var OWN = '[data-cta-preview]';

  function post(msg) { try { parent.postMessage(msg, '*'); } catch (e) {} }

  function page() { try { return new URL(document.baseURI); } catch (e) { return null; } }
  function bare(h) { return String(h || '').toLowerCase().replace(/^www\./, ''); }

  var LANG = (function () {
    var p = page();
    if (!p) return '';
    var seg = (p.pathname.split('/')[1] || '').toLowerCase();
    var lang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
    if (!/^[a-z]{2}(-[a-z]{2,4})?$/.test(seg) || !lang) return '';
    return lang === seg || lang.split('-')[0] === seg.split('-')[0] ? seg : '';
  })();

  function stripLang(path) {
    if (!LANG) return path;
    var p = '/' + LANG;
    if (path === p) return '/';
    return path.indexOf(p + '/') === 0 ? path.slice(p.length) : path;
  }

  // Must match picker.js / track.js normalizeHref.
  function normalizeHref(raw) {
    raw = String(raw || '').trim();
    if (!raw || raw.charAt(0) === '#' || /^javascript:/i.test(raw)) return '';
    if (/^(tel|mailto|sms):/i.test(raw)) return raw.replace(/\s+/g, '');
    var url, here = page();
    try { url = new URL(raw, document.baseURI); } catch (e) { return ''; }
    if (here && bare(url.hostname) === bare(here.hostname)) {
      return stripLang(url.pathname.replace(/\/+$/, '') || '/');
    }
    return url.origin + url.pathname.replace(/\/+$/, '') + url.search;
  }

  function squash(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }

  function textOf(el) {
    var t = el.tagName === 'INPUT' ? el.value || '' : el.innerText || el.textContent || '';
    t = squash(t) || squash(el.getAttribute('aria-label') || el.getAttribute('title') || '');
    if (!t) { var img = el.querySelector && el.querySelector('img[alt]'); t = img ? squash(img.getAttribute('alt')) : ''; }
    return t.slice(0, 120);
  }

  function kindOf(el, href) {
    if (/^tel:/i.test(href)) return 'phone';
    if (/^mailto:/i.test(href)) return 'email';
    if (/(wa\.me|api\.whatsapp\.com|whatsapp:)/i.test(href)) return 'whatsapp';
    var type = (el.getAttribute('type') || (el.tagName === 'BUTTON' ? 'submit' : '')).toLowerCase();
    if ((el.tagName === 'BUTTON' || el.tagName === 'INPUT') && type === 'submit' && el.form) return 'form';
    if (el.tagName === 'A' && href) return 'link';
    return 'button';
  }

  function esc(v) {
    if (window.CSS && CSS.escape) return CSS.escape(v);
    return String(v).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function usableClass(c) {
    return c && c.indexOf('reappt-') !== 0 && c.indexOf('is-') !== 0 && c.indexOf('has-') !== 0 && !/\d{4,}/.test(c);
  }

  function unique(sel) {
    try { return document.querySelectorAll(sel).length === 1; } catch (e) { return false; }
  }

  // A selector that names this element alone, as short and as stable as
  // possible: ids and classes first, a position number only when needed.
  function selectorFor(el) {
    if (el.id && !/\d{4,}/.test(el.id) && unique('#' + esc(el.id))) return '#' + esc(el.id);
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement && parts.length < 6) {
      if (node.id && !/\d{4,}/.test(node.id)) { parts.unshift('#' + esc(node.id)); if (unique(parts.join(' > '))) return parts.join(' > '); break; }
      var seg = node.nodeName.toLowerCase();
      var classes = (typeof node.className === 'string' ? node.className : '').trim().split(/\s+/).filter(usableClass);
      if (classes.length) seg += '.' + classes.slice(0, 2).map(esc).join('.');
      var trial = [seg].concat(parts).join(' > ');
      if (!unique(trial) && node.parentNode && node.parentNode.children) {
        var same = Array.prototype.filter.call(node.parentNode.children, function (c) { return c.nodeName === node.nodeName; });
        if (same.length > 1) seg += ':nth-of-type(' + (Array.prototype.indexOf.call(same, node) + 1) + ')';
      }
      parts.unshift(seg);
      if (unique(parts.join(' > '))) return parts.join(' > ');
      node = node.parentNode;
    }
    return parts.join(' > ');
  }

  function describe(el) {
    var t = textOf(el);
    var tag = el.tagName.toLowerCase();
    return t ? '“' + t.slice(0, 60) + '”' : '<' + tag + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : '') + '>';
  }

  function isOwn(el) { return !!(el.closest && el.closest(OWN)); }

  function ensureHighlight() {
    if (highlight) return highlight;
    highlight = document.createElement('div');
    highlight.setAttribute('data-cta-preview', 'highlight');
    highlight.style.cssText = 'position:absolute;z-index:2147483646;pointer-events:none;display:none;border:2px solid #141516;background:rgba(245,215,79,0.25);border-radius:4px;transition:all .06s;';
    document.body.appendChild(highlight);
    return highlight;
  }

  function target(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement || isOwn(el)) return null;
    if (mode === 'button') { var hit = el.closest(CLICKABLE); return hit && !isOwn(hit) ? hit : null; }
    return el;
  }

  function show(el) {
    var box = ensureHighlight();
    if (!el) { box.style.display = 'none'; return; }
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.top = (r.top + window.pageYOffset) + 'px';
    box.style.left = (r.left + window.pageXOffset) + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
  }

  document.addEventListener('mousemove', function (e) {
    if (mode !== 'spot' && mode !== 'button') return;
    show(target(e.target));
  }, true);

  document.addEventListener('click', function (e) {
    // Nothing in the copy ever navigates or submits by itself.
    e.preventDefault();
    e.stopPropagation();
    if (mode === 'spot' || mode === 'button') {
      var el = target(e.target);
      if (!el) return;
      show(null);
      if (mode === 'spot') {
        post({ type: 'cta-preview-pick-spot', sel: selectorFor(el), desc: describe(el) });
      } else {
        var href = el.tagName === 'A' ? normalizeHref(el.getAttribute('href')) : '';
        post({ type: 'cta-preview-pick-button', button: { sel: selectorFor(el), label: textOf(el), href: href, kind: kindOf(el, href) } });
      }
      return;
    }
    // View mode: a link to another page of the site opens that page.
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute('href'), document.baseURI); } catch (err) { return; }
    var here = page();
    if (here && bare(url.hostname) === bare(here.hostname) && /^https?:$/.test(url.protocol)) {
      post({ type: 'cta-preview-navigate', path: url.pathname });
    }
  }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  function clearPlaced() {
    var old = document.querySelectorAll('[data-cta-preview="placed"]');
    for (var i = 0; i < old.length; i++) old[i].parentNode && old[i].parentNode.removeChild(old[i]);
  }

  // Show the button where it will go, so the spot is judged in context.
  function place() {
    clearPlaced();
    if (!buttonHtml) return;
    targets.forEach(function (t) {
      var el;
      try { el = document.querySelector(t.sel); } catch (e) { el = null; }
      if (!el) return;
      var wrap = document.createElement('div');
      wrap.setAttribute('data-cta-preview', 'placed');
      wrap.style.cssText = 'display:inline-block;outline:2px dashed #f5d74f;outline-offset:3px;';
      wrap.innerHTML = buttonHtml;
      if (t.pos === 'before') el.parentNode && el.parentNode.insertBefore(wrap, el);
      else if (t.pos === 'prepend') el.insertBefore(wrap, el.firstChild);
      else if (t.pos === 'append') el.appendChild(wrap);
      else el.parentNode && el.parentNode.insertBefore(wrap, el.nextSibling);
    });
    report('cta-preview-height');
  }

  window.addEventListener('message', function (e) {
    if (e.source !== parent) return;
    var d = e.data || {};
    if (d.type !== 'cta-preview-set') return;
    mode = d.mode || 'view';
    targets = Array.isArray(d.targets) ? d.targets : [];
    buttonHtml = typeof d.buttonHtml === 'string' ? d.buttonHtml : '';
    document.documentElement.style.cursor = mode === 'view' ? '' : 'crosshair';
    if (mode === 'view') show(null);
    place();
  });

  function height() {
    return Math.max(document.body ? document.body.scrollHeight : 0, document.documentElement.scrollHeight);
  }
  function report(type) { post({ type: type, height: height() }); }

  report('cta-preview-ready');
  window.addEventListener('load', function () { report('cta-preview-height'); });
  setTimeout(function () { report('cta-preview-height'); }, 800);
  setTimeout(function () { report('cta-preview-height'); }, 2000);
  var timer;
  window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(function () { report('cta-preview-height'); }, 150); });
})();
`;

/** Styles added to the copy: hide what only makes sense live. */
export const PREVIEW_STYLE = `
#cc-manage-fallback, #wpadminbar, #re-cookie-root { display: none !important; }
html { margin-top: 0 !important; }
`;

/** The copy, ready for `srcdoc`: our style + script added at the end. */
export function buildPreviewDoc(html: string): string {
  const extra = `<style data-cta-preview="style">${PREVIEW_STYLE}</style><script data-cta-preview="script">${PREVIEW_SCRIPT}</script>`;
  // A function replacement: the script contains "$&", which a string
  // replacement would expand.
  return /<\/body>/i.test(html)
    ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `${extra}</body>`)
    : html + extra;
}
