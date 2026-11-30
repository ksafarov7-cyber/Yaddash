/* ============ YADDAŞ — APP LOGIC ============ */
(function () {
  'use strict';

  var MathNote = null;

  /* ---------------- STORE ---------------- */
  var KEYS = { notes: 'yaddash.notes', todos: 'yaddash.todos', reminders: 'yaddash.reminders', theme: 'yaddash.theme' };

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; }
    catch (e) { return []; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); }
    catch (e) { toast('Saxlama xətası: yaddaş doludur'); }
  }

  var state = {
    notes: load(KEYS.notes),
    todos: load(KEYS.todos),
    reminders: load(KEYS.reminders),
    editingNote: null,
    editingTodo: null,
    editingReminder: null,
    todoFilter: 'all',
    noteQuery: '',
    todoQuery: ''
  };

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------------- HELPERS ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = String(s == null ? '' : s);
    return d.innerHTML;
  }

  function stripHtml(html) {
    var d = document.createElement('div');
    d.innerHTML = html || '';
    return (d.textContent || '').trim();
  }

  // Köhnə (HTML) notu düz mətnə çevir: sətir sonları qorunur
  function htmlToText(html) {
    var d = document.createElement('div');
    d.innerHTML = String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, '$&\n');
    return (d.textContent || '').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
  }
  // Notun düz mətni (yeni notlar artıq düz mətn kimi saxlanılır)
  function plainOf(n) {
    if (!n) return '';
    return n.format === 'text' ? (n.content || '') : stripHtml(n.content);
  }

  var ALLOWED_TAGS = { P: 1, BR: 1, DIV: 1, SPAN: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1,
    H1: 1, H2: 1, H3: 1, H4: 1, BLOCKQUOTE: 1, UL: 1, OL: 1, LI: 1, A: 1, CODE: 1, PRE: 1 };

  function sanitizeHtml(html) {
    var d = document.createElement('div');
    d.innerHTML = html || '';
    var all = d.querySelectorAll('*');
    for (var i = all.length - 1; i >= 0; i--) {
      var el = all[i];
      var tag = el.tagName ? el.tagName.toUpperCase() : '';
      if (!ALLOWED_TAGS[tag]) {
        var txt = document.createTextNode(el.textContent || '');
        el.parentNode.replaceChild(txt, el);
        continue;
      }
      for (var a = el.attributes.length - 1; a >= 0; a--) {
        var attr = el.attributes[a].name.toLowerCase();
        var val = el.attributes[a].value || '';
        var ok = false;
        if (tag === 'A' && attr === 'href') {
          ok = /^(https?:|mailto:|tel:|#)/i.test(val.trim());
        } else if (attr === 'style') {
          ok = !/(expression|javascript:|url\s*\()/i.test(val);
        }
        if (!ok) el.removeAttribute(el.attributes[a].name);
      }
      if (tag === 'A') {
        el.setAttribute('rel', 'noopener noreferrer');
        el.setAttribute('target', '_blank');
      }
    }
    return d.innerHTML;
  }

  function formatDate(ts) {
    var d = new Date(ts);
    var now = new Date();
    var diff = (now.setHours(0,0,0,0) - new Date(d).setHours(0,0,0,0)) / 86400000;
    if (diff === 0) return 'Bu gün';
    if (diff === 1) return 'Dünən';
    if (diff === -1) return 'Sabah';
    if (diff > 1 && diff < 7) return d.toLocaleDateString('az-AZ', { weekday: 'long' });
    return d.toLocaleDateString('az-AZ', { day: 'numeric', month: 'short', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
  }

  function formatDateTime(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('az-AZ', { day: 'numeric', month: 'long' }) + ', ' +
           d.toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' });
  }

  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.remove('has-action');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  function openModal(id) {
    var m = document.getElementById(id);
    m.classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    var m = document.getElementById(id);
    m.classList.remove('show');
    document.body.style.overflow = '';
    if (id === 'noteModal' && MathNote) { MathNote.closeEditor(); MathNote.reset(); }
  }
  function closeAllModals() {
    $$('.modal-overlay').forEach(function (m) { m.classList.remove('show'); });
    document.body.style.overflow = '';
    if (MathNote) MathNote.reset();
  }

  /* ---------------- TABS ---------------- */
  $$('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      $$('.tab').forEach(function (t) { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
      $$('.panel').forEach(function (p) { p.classList.remove('active'); });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
      try { localStorage.setItem('yaddash.tab', tab.dataset.tab); } catch (e) {}
    });
  });

  /* ---------------- THEME ---------------- */
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.4 14.2A8.5 8.5 0 0 1 9.8 3.6 8.5 8.5 0 1 0 20.4 14.2Z"/></svg>';
  var ICON_SUN  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/></svg>';

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', theme === 'dark' ? '#000000' : '#F2F2F7');
    $('#btnTheme').innerHTML = theme === 'dark' ? ICON_SUN : ICON_MOON;
    $('#btnTheme').setAttribute('aria-label', theme === 'dark' ? 'İşıqlı rejimə keç' : 'Qaranlıq rejimə keç');
    try { localStorage.setItem(KEYS.theme, theme); } catch (e) {}
    if (typeof Ink !== 'undefined' && Ink) Ink.redraw();
  }
  (function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(KEYS.theme); } catch (e) {}
    // Yaddaş işıqlı (Light) rejimdə işləyir - sistem quruluşuna baxmırıq
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  })();
  $('#btnTheme').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  /* ---------------- SİLMƏ + "GERİ AL" ---------------- */
  function toastUndo(msg, undo) {
    var el = $('#toast');
    el.textContent = '';
    var sp = document.createElement('span');
    sp.textContent = msg;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo';
    btn.textContent = 'Geri al';
    btn.addEventListener('click', function () {
      undo();
      toast('Bərpa olundu');
    });
    el.appendChild(sp);
    el.appendChild(btn);
    el.classList.add('show', 'has-action');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show', 'has-action'); }, 5200);
  }

  // key: 'notes' | 'todos' | 'reminders'
  function removeWithUndo(key, label, id) {
    var list = state[key];
    var idx = list.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var item = list[idx];
    state[key] = list.filter(function (x) { return x.id !== id; });
    save(KEYS[key], state[key]);
    renderAll();
    toastUndo(label + ' silindi', function () {
      var cur = state[key];
      cur.splice(Math.min(idx, cur.length), 0, item);
      save(KEYS[key], cur);
      renderAll();
    });
  }

  /* ---------------- iPHONE ÜSLUBUNDA SWIPE ----------------
     Sola çək  → sağda qırmızı zibil qabı (uzun çəksən birbaşa silinir)
     Sağa çək  → solda ikinci əməl (not: sancaq, tapşırıq/xatırlatma: tamamla)       */
  var Swipe = (function () {
    var ACT_W = 84;
    var openRow = null;
    var ICON = {
      trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
      pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 3.5 3.5V15h-11v-2.5L10 9z"/></svg>',
      unpin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 3.5 3.5V15h-11v-2.5L10 9z"/><path d="M3 3l18 18"/></svg>',
      check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
      undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7v6h6"/><path d="M3.5 13A9 9 0 1 0 6 6.3"/></svg>'
    };

    document.addEventListener('pointerdown', function (e) {
      if (openRow && !openRow.el.contains(e.target)) openRow.close();
    }, true);

    function layer(cls, color, icon, radius) {
      var d = document.createElement('div');
      d.className = 'sw-act ' + cls;
      d.setAttribute('role', 'button');
      d.style.borderRadius = radius;
      if (color) d.style.background = color;
      d.innerHTML = '<span class="sw-ico">' + ICON[icon] + '</span>';
      return d;
    }

    function build(card, opts) {
      var id = card.dataset.id;
      var row = document.createElement('div');
      row.className = 'swipe-row';
      card.parentNode.insertBefore(row, card);
      var radius = getComputedStyle(card).borderRadius;

      var del = layer('sw-del', '#FF3B30', 'trash', radius);
      var alt = null;
      var altCfg = opts.right ? opts.right(id, card) : null;
      if (altCfg) alt = layer('sw-alt', altCfg.color, altCfg.icon, radius);
      row.appendChild(del);
      if (alt) row.appendChild(alt);
      row.appendChild(card);
      card.classList.add('swipe-card');

      var cur = 0, W = 0;
      var sx = 0, sy = 0, sx0 = 0, pid = null;
      var tracking = false, horiz = false, vx = 0, lastX = 0, lastT = 0;
      var api = { el: row, close: function () { setX(0, true); } };

      function setX(px, animate) {
        row.classList.toggle('anim', !!animate);
        card.style.transform = px ? 'translate3d(' + px + 'px,0,0)' : '';
        del.style.width = Math.max(0, -px) + 'px';
        if (alt) alt.style.width = Math.max(0, px) + 'px';
        cur = px;
        if (px !== 0) openRow = api;
        else if (openRow === api) openRow = null;
      }

      function fullDelete() {
        row.classList.add('leaving');
        setX(-(row.offsetWidth + 8), true);
        setTimeout(function () { opts.onDelete(id); }, 240);
      }
      function runAlt() {
        setX(0, true);
        setTimeout(function () { altCfg.run(card); }, 180);
      }

      card.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (openRow && openRow !== api) openRow.close();
        tracking = true; horiz = false; row._moved = false;
        sx = e.clientX; sy = e.clientY; sx0 = cur; W = row.offsetWidth;
        lastX = sx; lastT = e.timeStamp; vx = 0; pid = e.pointerId;
      });

      card.addEventListener('pointermove', function (e) {
        if (!tracking || e.pointerId !== pid) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!horiz) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { tracking = false; return; }   // dikey sürüşdürmə
          if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            horiz = true;
            row._moved = true;
            row.classList.add('dragging');
            try { card.setPointerCapture(pid); } catch (err) {}
          } else return;
        }
        var x = sx0 + dx;
        if (x > 0 && !alt) x = x * 0.22;                 // ikinci əməl yoxdursa rezistans
        x = Math.max(-W, Math.min(alt ? W : W * 0.3, x));
        setX(x, false);
        var dt = Math.max(1, e.timeStamp - lastT);
        vx = (e.clientX - lastX) / dt;
        lastX = e.clientX; lastT = e.timeStamp;
      });

      function end(e) {
        if (!tracking || (e && e.pointerId !== pid)) return;
        tracking = false;
        if (!horiz) return;
        horiz = false;
        row.classList.remove('dragging');
        try { card.releasePointerCapture(pid); } catch (err) {}
        var x = cur;
        if (x < 0) {
          if (x < -W * 0.55 || (vx < -1.1 && x < -ACT_W)) fullDelete();
          else if (vx > 0.5) setX(0, true);
          else if (vx < -0.5 || x < -ACT_W * 0.5) setX(-ACT_W, true);
          else setX(0, true);
        } else if (x > 0) {
          if (!alt) { setX(0, true); return; }
          if (x > W * 0.5 || (vx > 1.1 && x > ACT_W)) runAlt();
          else if (vx < -0.5) setX(0, true);
          else if (vx > 0.5 || x > ACT_W * 0.5) setX(ACT_W, true);
          else setX(0, true);
        } else setX(0, true);
      }
      card.addEventListener('pointerup', end);
      card.addEventListener('pointercancel', end);

      // Sürüşdürmədən sonrakı "klik" və ya açıq sətrə toxunuş → notu açmasın
      row.addEventListener('click', function (e) {
        if (e.target.closest('.sw-del')) { e.stopPropagation(); fullDelete(); return; }
        if (e.target.closest('.sw-alt')) { e.stopPropagation(); runAlt(); return; }
        if (row._moved) { row._moved = false; e.stopPropagation(); e.preventDefault(); return; }
        if (cur !== 0) { e.stopPropagation(); e.preventDefault(); setX(0, true); }
      }, true);
    }

    return {
      enhance: function (container, selector, opts) {
        if (openRow && !document.body.contains(openRow.el)) openRow = null;
        Array.prototype.forEach.call(container.querySelectorAll(selector), function (card) { build(card, opts); });
      }
    };
  })();

  /* ---------------- RENDER: NOTLAR ---------------- */
  // Əl yazısının kiçik SVG önizləməsi (not kartı üçün)
  function inkThumb(ink) {
    if (!Array.isArray(ink) || !ink.length) return '';
    var items = [], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ink.forEach(function (s) {
      if (!s || !s.p || s.p.length < 2) return;
      for (var i = 0; i < s.p.length; i += 2) {
        var x = s.p[i], y = s.p[i + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      items.push(s);
    });
    if (!items.length) return '';
    var limitY = y0 + 230, budget = 2200, d = '';
    items.forEach(function (s) {
      if (s.p[1] > limitY || budget <= 0) return;
      var step = s.p.length > 120 ? 6 : (s.p.length > 40 ? 4 : 2);
      var path = 'M' + s.p[0] + ' ' + s.p[1];
      for (var i = step; i < s.p.length - 1; i += step) { path += 'L' + s.p[i] + ' ' + s.p[i + 1]; budget--; }
      path += 'L' + s.p[s.p.length - 2] + ' ' + s.p[s.p.length - 1];
      d += path;
    });
    var w = Math.max(40, x1 - x0 + 12), h = Math.max(30, Math.min(y1, limitY) - y0 + 12);
    return '<svg class="note-ink-thumb" viewBox="' + (x0 - 6) + ' ' + (y0 - 6) + ' ' + w + ' ' + h + '" preserveAspectRatio="xMinYMin meet" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function renderNotes() {
    var grid = $('#notesGrid');
    var empty = $('#notesEmpty');
    var q = state.noteQuery.toLowerCase();
    var items = state.notes.filter(function (n) {
      if (!q) return true;
      return (n.title + ' ' + plainOf(n) + ' ' + (n.tags || []).join(' ')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    grid.innerHTML = items.map(function (n) {
      var plain = plainOf(n).replace(/\n\s*\n+/g, '\n').trim();
      var tags = (n.tags || []).map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('');
      var pinSvg = '<span class="pin-badge" aria-label="Sancaqlı"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 3.5 3.5V15h-11v-2.5L10 9z"/></svg></span>';
      return '<article class="note-card' + (n.pinned ? ' pinned' : '') + '" data-id="' + esc(n.id) + '">' + (n.pinned ? pinSvg : '') +
        '<h3 class="note-card-title' + (n.title ? '' : ' empty') + '">' + (n.title ? esc(n.title) : 'Başlıqsız not') + '</h3>' +
        (plain || !(n.ink && n.ink.length) ? '<div class="note-card-excerpt">' + (plain ? esc(plain) : 'Boş not') + '</div>' : '') +
        inkThumb(n.ink) +
        (tags ? '<div class="note-card-tags">' + tags + '</div>' : '') +
        '<div class="note-card-date">' + esc(formatDate(n.updatedAt || n.createdAt)) + '</div>' +
      '</article>';
    }).join('');

    empty.classList.toggle('show', items.length === 0);

    $$('.note-card', grid).forEach(function (card) {
      card.addEventListener('click', function () { openNote(card.dataset.id); });
    });

    Swipe.enhance(grid, '.note-card', {
      onDelete: function (id) { removeWithUndo('notes', 'Not', id); },
      right: function (id) {
        var n = state.notes.find(function (x) { return x.id === id; });
        var pinned = !!(n && n.pinned);
        return {
          color: pinned ? '#8E8E93' : '#FF9F0A',
          icon: pinned ? 'unpin' : 'pin',
          run: function () {
            if (!n) return;
            n.pinned = !n.pinned;
            save(KEYS.notes, state.notes);
            renderNotes();
            toast(n.pinned ? 'Not sancaqlandı' : 'Sancaq götürüldü');
          }
        };
      }
    });
  }

  $('#notesSearch').addEventListener('input', function (e) {
    state.noteQuery = e.target.value;
    renderNotes();
  });

  $('#btnNewNote').addEventListener('click', function () {
    var note = { id: uid(), title: '', content: '', format: 'text', tags: [], createdAt: Date.now(), updatedAt: Date.now() };
    state.notes.unshift(note);
    save(KEYS.notes, state.notes);
    renderNotes();
    openNote(note.id);
  });

  function openNote(id) {
    var n = state.notes.find(function (x) { return x.id === id; });
    if (!n) return;
    state.editingNote = n;
    $('#noteTitle').value = n.title || '';
    $('#noteTags').value = (n.tags || []).map(function (t) { return '#' + t; }).join(' ');
    var text;
    if (n.format === 'text') {
      text = n.content || '';
    } else {
      // Köhnə zəngin mətn notu: yeni dəftər formatına çevrilir, orijinal ehtiyat kimi saxlanılır
      text = htmlToText(n.content);
      if (!n.legacy) n.legacy = n.content;
    }
    $('#btnPinNote').classList.toggle('active', !!n.pinned);
    $('#btnPinNote').setAttribute('aria-pressed', n.pinned ? 'true' : 'false');
    openModal('noteModal');
    MathNote.load(text, n.ink);
  }

  function saveNote() {
    var n = state.editingNote;
    if (!n) return;
    n.title = $('#noteTitle').value.trim();
    n.content = $('#noteText').value;
    n.format = 'text';
    var inkData = MathNote.getInk();
    if (inkData.length) n.ink = inkData; else delete n.ink;
    n.tags = parseTags($('#noteTags').value);
    n.updatedAt = Date.now();
    save(KEYS.notes, state.notes);
    renderNotes();
    var st = $('#saveStatus');
    st.textContent = '✓ Saxlanıldı ' + new Date().toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' });
  }

  function parseTags(str) {
    var out = [];
    (str || '').split(/[,\s]+/).forEach(function (t) {
      t = t.replace(/^#/, '').trim().toLowerCase();
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }

  var noteSaveTimer = null;
  function scheduleNoteSave() {
    var st = $('#saveStatus');
    st.textContent = 'Yazılır...';
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(saveNote, 600);
  }

  $('#noteTitle').addEventListener('input', scheduleNoteSave);
  $('#noteTags').addEventListener('input', scheduleNoteSave);
  $('#noteText').addEventListener('input', scheduleNoteSave);
  $('#btnPinNote').addEventListener('click', function () {
    var n = state.editingNote;
    if (!n) return;
    n.pinned = !n.pinned;
    $('#btnPinNote').classList.toggle('active', !!n.pinned);
    $('#btnPinNote').setAttribute('aria-pressed', n.pinned ? 'true' : 'false');
    save(KEYS.notes, state.notes);
    renderNotes();
    toast(n.pinned ? 'Not sancaqlandı' : 'Sancaq götürüldü');
  });

  $('#btnDeleteNote').addEventListener('click', function () {
    var n = state.editingNote;
    if (!n) return;
    clearTimeout(noteSaveTimer);
    state.editingNote = null;
    closeModal('noteModal');
    removeWithUndo('notes', 'Not', n.id);
  });

  /* ---------------- ƏL YAZISI TANIMA ----------------
     Google: açarsız, strok (xətt) məlumatını tanıyır.  Claude: öz API açarınla, şəkli oxuyur. */
  var Recog = (function () {
    var PROVIDER_KEY = 'yaddash.recog';
    var APIKEY_KEY = 'yaddash.apiKey';
    var CLAUDE_MODEL = 'claude-haiku-5-5';
    var GOOGLE_URL = 'https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8';
    var CLAUDE_PROMPT = 'Bu şəkildə əllə yazılmış qeyd var (Azərbaycan və ya ingilis dilində; rəqəmlər və +, −, ×, ÷, %, = kimi simvollar ola bilər). ' +
      'Yazını olduğu kimi, hər sətir ayrı sətirdə çıxar. İzah, tərcümə, markdown və ya əlavə söz yazma. Yalnız yazılanı ver.';

    function provider() { return getLS(PROVIDER_KEY) === 'claude' ? 'claude' : 'google'; }
    function apiKey() { return (getLS(APIKEY_KEY) || '').trim(); }

    // Strokları sətirlərə böl (yazılma sırası qorunur)
    function groupLines(strokes) {
      var items = strokes.map(function (s) { return { s: s, cy: (s.b[1] + s.b[3]) / 2 }; })
        .sort(function (a, b) { return a.cy - b.cy; });
      var lines = [];
      items.forEach(function (it) {
        var line = lines[lines.length - 1];
        if (line && it.cy >= line.y0 - 12 && it.cy <= line.y1 + 12) {
          line.list.push(it.s);
          line.y0 = Math.min(line.y0, it.s.b[1]);
          line.y1 = Math.max(line.y1, it.s.b[3]);
        } else {
          lines.push({ list: [it.s], y0: it.s.b[1], y1: it.s.b[3] });
        }
      });
      return lines.map(function (l) {
        var order = strokes.filter(function (s) { return l.list.indexOf(s) !== -1; });
        return { list: order, y0: l.y0 };
      });
    }

    function fetchJson(url, opts, ms) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 20000);
      if (ctl) opts.signal = ctl.signal;
      return fetch(url, opts).then(function (res) {
        clearTimeout(timer);
        return res.text().then(function (txt) {
          var data = null;
          try { data = JSON.parse(txt); } catch (e) {}
          if (!res.ok) {
            var msg = data && data.error && data.error.message ? data.error.message : ('HTTP ' + res.status);
            throw new Error(msg);
          }
          return data;
        });
      }).catch(function (err) {
        clearTimeout(timer);
        if (err && err.name === 'AbortError') throw new Error('Cavab gecikdi, yenidən yoxla');
        if (err instanceof TypeError) throw new Error('Bağlantı alınmadı (İnternet yoxdur və ya xidmət əlçatan deyil)');
        throw err;
      });
    }

    function googleLine(list, lang) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      list.forEach(function (s) {
        x0 = Math.min(x0, s.b[0]); y0 = Math.min(y0, s.b[1]);
        x1 = Math.max(x1, s.b[2]); y1 = Math.max(y1, s.b[3]);
      });
      var W = Math.max(60, Math.ceil(x1 - x0) + 20), H = Math.max(60, Math.ceil(y1 - y0) + 20);
      var t = 0;
      var ink = list.map(function (s) {
        var xs = [], ys = [], ts = [];
        for (var i = 0; i < s.p.length; i += 2) {
          xs.push(Math.round(s.p[i] - x0 + 10));
          ys.push(Math.round(s.p[i + 1] - y0 + 10));
          ts.push(t);
          t += 12;
        }
        t += 250;
        return [xs, ys, ts];
      });
      var body = {
        options: 'enable_pre_space',
        requests: [{ writing_guide: { writing_area_width: W, writing_area_height: H }, ink: ink, language: lang }]
      };
      return fetchJson(GOOGLE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 15000).then(function (d) {
        if (!d || d[0] !== 'SUCCESS') throw new Error('Tanıma xidməti uğursuz cavab verdi');
        var cands = d[1] && d[1][0] && d[1][0][1];
        return (cands && cands[0]) || '';
      });
    }

    function recognizeGoogle(strokes) {
      var lines = groupLines(strokes);
      var out = [];
      var chain = Promise.resolve();
      lines.forEach(function (line) {
        chain = chain.then(function () {
          return googleLine(line.list, 'az').then(function (txt) {
            return txt ? txt : googleLine(line.list, 'tr');           // az tanımadısa türk əlifbası ilə yenidən
          }).then(function (txt) { if (txt && txt.trim()) out.push(txt.trim()); });
        });
      });
      return chain.then(function () {
        if (!out.length) throw new Error('Yazı tanınmadı. Daha aydın yazıb yenidən yoxla');
        return out;
      });
    }

    // Seçilmiş strokları ağ fonda qara şəkil kimi çək
    function renderPng(strokes) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      strokes.forEach(function (s) {
        x0 = Math.min(x0, s.b[0]); y0 = Math.min(y0, s.b[1]);
        x1 = Math.max(x1, s.b[2]); y1 = Math.max(y1, s.b[3]);
      });
      var pad = 24, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
      var sc = Math.min(2, 1500 / Math.max(w, h));
      var c = document.createElement('canvas');
      c.width = Math.max(32, Math.round(w * sc));
      c.height = Math.max(32, Math.round(h * sc));
      var g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = '#000'; g.fillStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
      strokes.forEach(function (s) {
        g.lineWidth = Math.max(2.5, s.w * sc);
        g.beginPath();
        if (s.p.length === 2) { g.arc((s.p[0] - x0 + pad) * sc, (s.p[1] - y0 + pad) * sc, g.lineWidth / 2, 0, 6.2832); g.fill(); return; }
        g.moveTo((s.p[0] - x0 + pad) * sc, (s.p[1] - y0 + pad) * sc);
        for (var i = 2; i < s.p.length; i += 2) g.lineTo((s.p[i] - x0 + pad) * sc, (s.p[i + 1] - y0 + pad) * sc);
        g.stroke();
      });
      return c.toDataURL('image/png').split(',')[1];
    }

    function recognizeClaude(strokes) {
      var key = apiKey();
      if (!key) return Promise.reject(new Error('Claude API açarı yoxdur (Parametrlər → Əl yazısı → mətn)'));
      var body = {
        model: CLAUDE_MODEL,
        max_tokens: 1024,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: renderPng(strokes) } },
            { type: 'text', text: CLAUDE_PROMPT }
          ]
        }]
      };
      return fetchJson('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(body)
      }, 30000).then(function (d) {
        var txt = ((d && d.content) || []).filter(function (b) { return b.type === 'text'; })
          .map(function (b) { return b.text; }).join('\n');
        var lines = txt.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!lines.length) throw new Error('Yazı tanınmadı');
        return lines;
      });
    }

    return {
      provider: provider,
      recognize: function (strokes) {
        return provider() === 'claude' ? recognizeClaude(strokes) : recognizeGoogle(strokes);
      }
    };
  })();

  /* ---------------- ƏL YAZISI (QƏLƏM) MÜHƏRRİKİ ---------------- */
  var Ink = (function () {
    var wrap = $('#inkWrap'), canvas = $('#inkCanvas'), ctx = canvas.getContext('2d');
    var scroller = $('#noteScroll'), stack = $('#noteStack');
    var selBox = $('#inkSelBox'), selBar = $('#inkSelBar'), pop = $('#inkPop');
    var PALETTE = ['auto', '#007AFF', '#FF3B30', '#34C759', '#FF9F0A', '#AF52DE'];
    var WIDTHS = [2.2, 3.6, 6];
    var LINE_H = 30;
    var PREFS_KEY = 'yaddash.inkPrefs';

    var strokes = [], undoSt = [], redoSt = [];
    var prefs = readPrefs();
    var dpr = 1, cw = 0, ch = 0;
    var pointers = {};
    var gesture = null;
    var sel = null, busy = false, textApi = null, raf = 0;
    var cb = { change: function () {}, state: function () {} };

    function readPrefs() {
      var d = { tool: 'pen', color: 'auto', width: 3.6 };
      try {
        var r = JSON.parse(getLS(PREFS_KEY) || 'null');
        if (r) {
          if (['pen', 'eraser', 'lasso', 'hand'].indexOf(r.tool) !== -1) d.tool = r.tool;
          if (PALETTE.indexOf(r.color) !== -1) d.color = r.color;
          if (WIDTHS.indexOf(r.width) !== -1) d.width = r.width;
        }
      } catch (e) {}
      return d;
    }
    function savePrefs() { setLS(PREFS_KEY, JSON.stringify(prefs)); }

    function themeInk() {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? '#F5F5F7' : '#1C1C1E';
    }
    function resolve(c) { return c === 'auto' ? themeInk() : c; }

    function bboxOf(p) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (var i = 0; i < p.length; i += 2) {
        if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
        if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
      }
      return [x0, y0, x1, y1];
    }

    function normalize(arr) {
      var out = [];
      (Array.isArray(arr) ? arr : []).forEach(function (s) {
        if (!s || !Array.isArray(s.p) || s.p.length < 2) return;
        var p = s.p.map(Number).filter(isFinite);
        if (p.length % 2) p.pop();
        if (p.length < 2) return;
        var w = Number(s.w); if (!(w > 0 && w < 40)) w = 3.6;
        var c = (typeof s.c === 'string' && (s.c === 'auto' || /^#[0-9a-fA-F]{6}$/.test(s.c))) ? s.c : 'auto';
        out.push({ c: c, w: w, p: p, b: bboxOf(p) });
      });
      return out;
    }

    /* ---------- ölçü / çəkiliş ---------- */
    function resize() {
      var w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      cw = w; ch = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      redraw();
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(wrap);
    window.addEventListener('resize', resize);

    function origin() {
      var cr = canvas.getBoundingClientRect(), sr = stack.getBoundingClientRect();
      return { ox: sr.left - cr.left, oy: sr.top - cr.top, sl: sr.left, st: sr.top };
    }

    function paintStroke(c, s, color) {
      var p = s.p, n = p.length / 2;
      c.strokeStyle = color; c.fillStyle = color;
      c.lineWidth = s.w; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      if (n === 1) { c.arc(p[0], p[1], s.w / 2, 0, 6.2832); c.fill(); return; }
      c.moveTo(p[0], p[1]);
      if (n === 2) c.lineTo(p[2], p[3]);
      else {
        for (var i = 1; i < n - 1; i++) {
          c.quadraticCurveTo(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * i + 2]) / 2, (p[2 * i + 1] + p[2 * i + 3]) / 2);
        }
        c.lineTo(p[2 * n - 2], p[2 * n - 1]);
      }
      c.stroke();
    }

    function redraw() {
      if (!cw) return;
      var o = origin();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.translate(o.ox, o.oy);
      var y0 = -o.oy - 40, y1 = -o.oy + ch + 40;
      for (var i = 0; i < strokes.length; i++) {
        var s = strokes[i];
        if (s.b[3] < y0 || s.b[1] > y1) continue;
        paintStroke(ctx, s, resolve(s.c));
      }
      if (gesture && gesture.kind === 'lasso' && gesture.pts.length > 1) {
        ctx.save();
        ctx.setLineDash([6, 5]); ctx.lineWidth = 1.8; ctx.strokeStyle = '#007AFF';
        ctx.beginPath();
        ctx.moveTo(gesture.pts[0][0], gesture.pts[0][1]);
        for (var k = 1; k < gesture.pts.length; k++) ctx.lineTo(gesture.pts[k][0], gesture.pts[k][1]);
        ctx.stroke();
        ctx.restore();
      }
      updateSelUI();
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; redraw(); }); }
    scroller.addEventListener('scroll', schedule);

    function updateStackHeight() {
      var maxY = 0;
      strokes.forEach(function (s) { if (s.b[3] > maxY) maxY = s.b[3]; });
      stack.style.minHeight = maxY > 0 ? 'max(100%, ' + Math.ceil(maxY + 380) + 'px)' : '';
    }

    /* ---------- tarixçə (geri / irəli) ---------- */
    function pushHistory(extra) {
      undoSt.push({ ink: strokes.slice(), extra: extra || null });
      if (undoSt.length > 80) undoSt.shift();
      redoSt.length = 0;
    }
    function afterChange() {
      updateStackHeight();
      redraw();
      cb.change();
      cb.state();
    }
    function undo() {
      if (!undoSt.length) return;
      var h = undoSt.pop();
      redoSt.push({ ink: strokes.slice(), extra: h.extra });
      strokes = h.ink; sel = null;
      if (h.extra && textApi && textApi.get() === h.extra.after) textApi.set(h.extra.before);
      afterChange();
    }
    function redo() {
      if (!redoSt.length) return;
      var h = redoSt.pop();
      undoSt.push({ ink: strokes.slice(), extra: h.extra });
      strokes = h.ink; sel = null;
      if (h.extra && textApi && textApi.get() === h.extra.before) textApi.set(h.extra.after);
      afterChange();
    }
    function removeStrokes(list, extra) {
      pushHistory(extra);
      strokes = strokes.filter(function (s) { return list.indexOf(s) === -1; });
      afterChange();
    }

    /* ---------- həndəsə ---------- */
    function distSeg(px, py, ax, ay, bx, by) {
      var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      var t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }
    function strokeHit(s, x, y, r) {
      var b = s.b, m = r + s.w;
      if (x < b[0] - m || x > b[2] + m || y < b[1] - m || y > b[3] + m) return false;
      var p = s.p;
      if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= m;
      for (var i = 0; i < p.length - 2; i += 2) {
        if (distSeg(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= m) return true;
      }
      return false;
    }
    function inPoly(x, y, poly) {
      var inside = false;
      for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }

    /* ---------- seçim (kəmənd) ---------- */
    function finishLasso(poly) {
      if (poly.length < 3) { sel = null; return; }
      var chosen = strokes.filter(function (s) {
        var n = s.p.length / 2, step = Math.max(1, Math.floor(n / 24)), tot = 0, hit = 0;
        for (var i = 0; i < n; i += step) { tot++; if (inPoly(s.p[2 * i], s.p[2 * i + 1], poly)) hit++; }
        return tot && hit / tot >= 0.5;
      });
      if (!chosen.length) { sel = null; return; }
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      chosen.forEach(function (s) {
        x0 = Math.min(x0, s.b[0]); y0 = Math.min(y0, s.b[1]); x1 = Math.max(x1, s.b[2]); y1 = Math.max(y1, s.b[3]);
      });
      sel = { set: chosen, box: [x0 - 8, y0 - 8, x1 + 8, y1 + 8] };
    }

    function renderSelBar() {
      if (!sel) { selBar.hidden = true; return; }
      selBar.innerHTML = busy
        ? '<span class="sb-busy">Tanınır…</span>'
        : '<button type="button" class="sb-main" data-sel="convert">Mətnə çevir</button><button type="button" class="sb-del" data-sel="delete">Sil</button>';
      selBar.hidden = false;
    }
    function updateSelUI() {
      if (!sel) { selBox.hidden = true; selBar.hidden = true; return; }
      var o = origin();
      var left = o.ox + sel.box[0], top = o.oy + sel.box[1];
      var w = sel.box[2] - sel.box[0], h = sel.box[3] - sel.box[1];
      selBox.hidden = false;
      selBox.style.cssText = 'left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px;';
      if (selBar.hidden) renderSelBar();
      selBar.hidden = false;
      var bw = selBar.offsetWidth || 150;
      var bt = top - 48; if (bt < 6) bt = top + h + 8;
      var bl = Math.max(6, Math.min(cw - bw - 6, left + w / 2 - bw / 2));
      selBar.style.left = bl + 'px';
      selBar.style.top = Math.max(6, Math.min(ch - 46, bt)) + 'px';
    }
    function clearSelection() { if (sel) { sel = null; busy = false; updateSelUI(); } }

    selBar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sel]');
      if (!b || !sel) return;
      if (b.dataset.sel === 'delete') { var list = sel.set.slice(); sel = null; removeStrokes(list); }
      else if (b.dataset.sel === 'convert') convertSelection();
    });

    function convertSelection() {
      if (!sel || busy || !textApi) return;
      var list = sel.set.slice(), box = sel.box.slice();
      busy = true; renderSelBar();
      Recog.recognize(list).then(function (lines) {
        var before = textApi.get();
        textApi.place(lines, Math.max(0, Math.floor((box[1] + 10) / LINE_H)));
        var after = textApi.get();
        sel = null;
        removeStrokes(list, { before: before, after: after });
        toastUndo('Mətnə çevrildi', function () { undo(); });
      }).catch(function (err) {
        toast((err && err.message) ? err.message : 'Tanıma alınmadı');
      }).then(function () {
        busy = false; renderSelBar(); updateSelUI();
      });
    }

    /* ---------- toxunuş / qələm hadisələri ---------- */
    function pt(e) {
      var o = origin();
      return [Math.round((e.clientX - o.sl) * 10) / 10, Math.round((e.clientY - o.st) * 10) / 10];
    }
    function touchCount() {
      var n = 0;
      Object.keys(pointers).forEach(function (k) { if (pointers[k].type !== 'mouse') n++; });
      return n;
    }
    function twoMidY() {
      var ys = [];
      Object.keys(pointers).forEach(function (k) { if (pointers[k].type !== 'mouse') ys.push(pointers[k].y); });
      return ys.length >= 2 ? (ys[0] + ys[1]) / 2 : null;
    }

    function liveSegment(g) {
      var p = g.s.p, n = p.length / 2;
      if (n < 2) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(g.ox, g.oy);
      ctx.strokeStyle = resolve(g.s.c); ctx.lineWidth = g.s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (n === 2) { ctx.moveTo(p[0], p[1]); ctx.lineTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2); }
      else {
        var a = n - 3, b = n - 2, c = n - 1;
        ctx.moveTo((p[2 * a] + p[2 * b]) / 2, (p[2 * a + 1] + p[2 * b + 1]) / 2);
        ctx.quadraticCurveTo(p[2 * b], p[2 * b + 1], (p[2 * b] + p[2 * c]) / 2, (p[2 * b + 1] + p[2 * c + 1]) / 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    function eraseAt(g, x, y) {
      var hit = strokes.filter(function (s) { return strokeHit(s, x, y, 11); });
      if (!hit.length) return;
      if (!g.snap) { pushHistory(); g.snap = true; }
      strokes = strokes.filter(function (s) { return hit.indexOf(s) === -1; });
      g.removed = true;
      redraw();
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!pop.hidden) { hidePop(); return; }                      // pəncərə açıqdırsa, toxunuş yalnız onu bağlayır
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY, type: e.pointerType };

      if (e.pointerType !== 'mouse' && touchCount() >= 2) {         // iki barmaq → sürüşdür
        gesture = { kind: 'scroll2', lastY: twoMidY() };
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      var tool = prefs.tool, p = pt(e);

      if (tool === 'pen') {
        sel = null; updateSelUI();
        var o = origin();
        gesture = { kind: 'pen', id: e.pointerId, ox: o.ox, oy: o.oy, s: { c: prefs.color, w: prefs.width, p: [p[0], p[1]] } };
      } else if (tool === 'eraser') {
        sel = null; updateSelUI();
        gesture = { kind: 'erase', id: e.pointerId, snap: false, removed: false };
        eraseAt(gesture, p[0], p[1]);
      } else if (tool === 'lasso') {
        sel = null; updateSelUI();
        gesture = { kind: 'lasso', id: e.pointerId, pts: [p] };
      } else {
        gesture = { kind: 'hand', id: e.pointerId, lastY: e.clientY };
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
      var g = gesture;
      if (!g) return;
      if (g.kind === 'scroll2') {
        var m = twoMidY();
        if (m != null && g.lastY != null) { scroller.scrollTop -= (m - g.lastY); }
        g.lastY = m;
        return;
      }
      if (e.pointerId !== g.id) return;
      if (g.kind === 'pen') {
        var evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
        if (!evs.length) evs = [e];
        for (var i = 0; i < evs.length; i++) {
          var q = pt(evs[i]), p = g.s.p;
          var dx = q[0] - p[p.length - 2], dy = q[1] - p[p.length - 1];
          if (dx * dx + dy * dy < 0.8) continue;
          p.push(q[0], q[1]);
          liveSegment(g);
        }
      } else if (g.kind === 'erase') {
        var q2 = pt(e); eraseAt(g, q2[0], q2[1]);
      } else if (g.kind === 'lasso') {
        g.pts.push(pt(e)); redraw();
      } else if (g.kind === 'hand') {
        scroller.scrollTop -= (e.clientY - g.lastY); g.lastY = e.clientY;
      }
    });

    function endPointer(e) {
      delete pointers[e.pointerId];
      var g = gesture;
      if (!g) return;
      if (g.kind === 'scroll2') { if (touchCount() < 2) gesture = null; return; }
      if (e.pointerId !== g.id) return;
      gesture = null;
      if (g.kind === 'pen') {
        var s = g.s;
        if (e.type === 'pointercancel') { redraw(); return; }
        s.b = bboxOf(s.p);
        pushHistory();
        strokes.push(s);
        afterChange();
        var cr = canvas.getBoundingClientRect();
        if (e.clientY - cr.top > ch - 90) {                  // aşağıya yaxınlaşanda özü sürüşsün
          try { scroller.scrollBy({ top: 170, behavior: 'smooth' }); } catch (err) { scroller.scrollTop += 170; }
        }
      } else if (g.kind === 'erase') {
        if (g.removed) afterChange();
      } else if (g.kind === 'lasso') {
        finishLasso(g.pts); busy = false; renderSelBar(); redraw(); cb.state();
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('wheel', function (e) { scroller.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* ---------- rəng / qalınlıq pəncərəsi ---------- */
    function hidePop() { pop.hidden = true; }
    function renderPop() {
      pop.innerHTML =
        '<div class="ip-row">' + PALETTE.map(function (c) {
          return '<button type="button" class="ip-dot' + (prefs.color === c ? ' on' : '') + '" data-c="' + c + '" aria-label="Rəng" style="background:' + (c === 'auto' ? 'var(--text)' : c) + '"></button>';
        }).join('') + '</div>' +
        '<div class="ip-row">' + WIDTHS.map(function (w) {
          return '<button type="button" class="ip-w' + (prefs.width === w ? ' on' : '') + '" data-w="' + w + '" aria-label="Qalınlıq"><span style="height:' + Math.max(2, w) + 'px"></span></button>';
        }).join('') + '</div>';
    }
    function togglePop() {
      if (!pop.hidden) { hidePop(); return; }
      renderPop();
      var modalEl = pop.parentNode, barEl = $('#mathBar');
      pop.style.bottom = (modalEl.clientHeight - barEl.offsetTop + 6) + 'px';
      pop.hidden = false;
    }
    pop.addEventListener('click', function (e) {
      var d = e.target.closest('[data-c]'), w = e.target.closest('[data-w]');
      if (d) prefs.color = d.dataset.c;
      else if (w) prefs.width = parseFloat(w.dataset.w);
      else return;
      savePrefs(); renderPop(); cb.state();
    });

    /* ---------- xarici API ---------- */
    return {
      load: function (arr) {
        strokes = normalize(arr); undoSt = []; redoSt = []; sel = null; busy = false; gesture = null; pointers = {};
        hidePop(); updateStackHeight(); resize(); cb.state();
      },
      serialize: function () { return strokes.map(function (s) { return { c: s.c, w: s.w, p: s.p }; }); },
      hasInk: function () { return strokes.length > 0; },
      setActive: function (a) {
        canvas.classList.toggle('ink-off', !a);
        if (!a) { clearSelection(); hidePop(); gesture = null; pointers = {}; }
      },
      state: function () {
        return { tool: prefs.tool, color: prefs.color, width: prefs.width, canUndo: undoSt.length > 0, canRedo: redoSt.length > 0 };
      },
      setTool: function (t) {
        prefs.tool = t; savePrefs();
        if (t !== 'lasso') clearSelection();
        hidePop(); cb.state();
      },
      togglePop: togglePop,
      hidePop: hidePop,
      undo: undo, redo: redo,
      redraw: redraw, resize: resize,
      clearSelection: clearSelection,
      bindText: function (api) { textApi = api; },
      on: function (name, fn) { cb[name] = fn; }
    };
  })();

  /* ---------------- ƏQLLİ HESABLAYAN DƏFTƏR ---------------- */
  var Calc = window.YaddashCalc;
  var ROUND_KEY = 'yaddash.rounding';
  var RATES_KEY = 'yaddash.rates';
  var RATE_LIST = [['usd', 'USD ($)'], ['eur', 'EUR (€)'], ['gbp', 'GBP (£)'], ['try', 'TRY (₺)'], ['rub', 'RUB (₽)']];
  function rawRates() {
    try { var r = JSON.parse(localStorage.getItem(RATES_KEY) || 'null'); return (r && typeof r === 'object') ? r : {}; }
    catch (e) { return {}; }
  }
  // USD üçün manatın dollara sabit bağlılığı (1.70) defoltdur; qalanlarını istifadəçi özü yazır
  function getRates() {
    var raw = rawRates(), out = { usd: 1.7 };
    RATE_LIST.forEach(function (it) {
      var n = parseFloat(String(raw[it[0]] == null ? '' : raw[it[0]]).replace(',', '.'));
      if (n > 0) out[it[0]] = n;
    });
    return out;
  }
  function getRounding() {
    try { return localStorage.getItem(ROUND_KEY) === 'round' ? 'round' : 'trunc'; }
    catch (e) { return 'trunc'; }
  }

  MathNote = (function () {
    var ta = $('#noteText');
    var mirror = $('#noteMirror');
    var scroller = $('#noteScroll');
    var bar = $('#mathBar');
    var modal = $('#noteModal .modal-full');
    var names = [];
    var sug = null;               // { frag: n, list: [...] }
    var barMode = '';
    var mode = 'ink';            // 'ink' (qələm, defolt) | 'type' (klaviatura)

    var KEYS = [
      { t: '✍',  action: 'ink', pen: true },
      { t: '☐',  action: 'check' },
      { t: '=',  ins: '=',  lead: true },
      { t: '+',  ins: '+',  lead: true, trail: true },
      { t: '−',  ins: '-',  lead: true, trail: true },
      { t: '×',  ins: '×',  lead: true, trail: true },
      { t: '÷',  ins: '÷',  lead: true, trail: true },
      { t: '%',  ins: '%' },
      { t: '(',  ins: '(' },
      { t: ')',  ins: ')' },
      { t: 'cəm', ins: 'cəm =', wide: true },
      { t: 'bugün', ins: 'bugün', wide: true }
    ];

    function paint(ln, mode) {
      var text = ln.text;
      var spans = ln.spans.slice().sort(function (a, b) { return a.s - b.s; });
      var html = '', pos = 0;
      if (ln.checkbox) {
        var done = ln.checkbox === '☑';
        html += '<span class="' + (done ? 'c-chkd' : 'c-chk') + '">' + esc(ln.checkbox) + '</span>';
        pos = 1;
        if (done) html += '<span class="done">';
      }
      spans.forEach(function (sp) {
        if (sp.s < pos || sp.e > text.length) return;
        html += esc(text.slice(pos, sp.s)) + '<span class="c-' + sp.c + '">' + esc(text.slice(sp.s, sp.e)) + '</span>';
        pos = sp.e;
      });
      html += esc(text.slice(pos));
      if (ln.checkbox === '☑') html += '</span>';
      if (ln.result) {
        var str = Calc.formatResult(ln.result, mode);
        if (str) {
          var cp = ln.soft ? '' : ' data-copy="' + esc(Calc.copyText(ln.result, mode)) + '"';
          var sh = ln.result.short ? ' data-short="' + esc(ln.result.short) + '"' : '';
          html += '<span class="res-a"><span class="res' + (ln.soft ? ' soft' : '') + '"' + cp + sh + '>' + esc(str) + '</span></span>';
        }
      }
      if (!html) html = '\u200b';
      return '<div class="ml">' + html + '</div>';
    }

    function render() {
      var text = ta.value;
      if (!text) {
        mirror.innerHTML = '<div class="ml">\u200b</div>';
        names = [];
        return;
      }
      var res = Calc.analyze(text, { rates: getRates() });
      names = res.names;
      var mode = getRounding();
      mirror.innerHTML = res.lines.map(function (ln) { return paint(ln, mode); }).join('');
      fitResults();
    }

    // Uzun nəticə (məs. tarix) ekrana sığmırsa, qısa formaya keç (29.12.2026)
    function fitResults() {
      var limit = mirror.getBoundingClientRect().right - 8;
      var chips = mirror.querySelectorAll('.res[data-short]');
      for (var i = 0; i < chips.length; i++) {
        var rs = chips[i].getClientRects();
        var r = rs[rs.length - 1];
        if (r && r.right > limit) chips[i].textContent = chips[i].getAttribute('data-short');
      }
    }

    /* --- Kursorun yerini mirror-da tap və görünən sahəyə gətir --- */
    function caretLineInfo() {
      var pos = ta.selectionStart;
      var before = ta.value.slice(0, pos);
      var idx = before.split('\n').length - 1;
      var off = pos - (before.lastIndexOf('\n') + 1);
      return { idx: idx, off: off };
    }

    function caretRect() {
      var info = caretLineInfo();
      var lineEl = mirror.children[info.idx];
      if (!lineEl) return null;
      var remaining = info.off;
      var walker = document.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT, null);
      var node, target = null, tOff = 0;
      while ((node = walker.nextNode())) {
        if (node.parentNode.closest && node.parentNode.closest('.res-a')) continue;
        var len = node.nodeValue.length;
        if (remaining <= len) { target = node; tOff = remaining; break; }
        remaining -= len;
      }
      var rect = null;
      if (target) {
        try {
          var r = document.createRange();
          r.setStart(target, tOff);
          r.setEnd(target, tOff);
          var rects = r.getClientRects();
          if (rects.length) rect = rects[rects.length - 1];
        } catch (e) {}
      }
      if (!rect || !rect.height) rect = lineEl.getBoundingClientRect();
      return rect;
    }

    function ensureCaretVisible() {
      var rect = caretRect();
      if (!rect) return;
      var sr = scroller.getBoundingClientRect();
      var pad = 36;
      if (rect.bottom > sr.bottom - pad) scroller.scrollTop += rect.bottom - sr.bottom + pad;
      else if (rect.top < sr.top + 6) scroller.scrollTop -= sr.top - rect.top + 6;
    }

    /* --- Avtotamamlama --- */
    function computeSuggestions() {
      sug = null;
      if (ta.selectionStart !== ta.selectionEnd || !names.length) return;
      var pos = ta.selectionStart;
      var val = ta.value;
      if (isWordChar(val.charAt(pos))) return;                 // söz ortasındayıq
      var before = val.slice(0, pos);
      var lineBefore = before.slice(before.lastIndexOf('\n') + 1);
      for (var k = 3; k >= 1; k--) {
        var re = new RegExp('([\\p{L}\\p{N}_]+(?:[ \\t]+[\\p{L}\\p{N}_]+){' + (k - 1) + '})$', 'u');
        var m = re.exec(lineBefore);
        if (!m) continue;
        var frag = m[1];
        var f = Calc.normName(frag);
        if (f.length < 2) continue;
        var list = names.filter(function (nm) {
          var key = Calc.normName(nm);
          return key !== f && key.indexOf(f) === 0;
        });
        if (list.length) { sug = { frag: frag.length, list: list.slice(0, 5) }; return; }
      }
    }
    function isWordChar(ch) { return !!ch && /[\p{L}\p{N}_]/u.test(ch); }

    /* --- Alt zolaq: təkliflər varsa onlar, yoxsa simvollar --- */
    var IC = {
      kbd: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/></svg>',
      pen: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/></svg>',
      eraser: '<svg viewBox="0 0 24 24"><path d="M16.2 3.8l4 4a1.5 1.5 0 0 1 0 2.1L10.6 19.5H6.4L3.8 16.9a1.5 1.5 0 0 1 0-2.1L14.1 3.8a1.5 1.5 0 0 1 2.1 0z"/><path d="M9 8l7 7"/></svg>',
      lasso: '<svg viewBox="0 0 24 24"><path d="M7 17c-2.8-.8-4-2.3-4-4 0-3 4-6 9-6s9 3 9 6-4 6-9 6c-1 0-2-.1-3-.4" stroke-dasharray="2.4 2.6"/><path d="M7 17c0 2 .5 3.5 1.5 4"/></svg>',
      hand: '<svg viewBox="0 0 24 24"><path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/></svg>',
      undo: '<svg viewBox="0 0 24 24"><path d="M9 7H4v5"/><path d="M4.5 12A8 8 0 1 1 7 17.6"/></svg>',
      redo: '<svg viewBox="0 0 24 24"><path d="M15 7h5v5"/><path d="M19.5 12A8 8 0 1 0 17 17.6"/></svg>'
    };
    function ikBtn(id, label, on, disabled) {
      return '<button type="button" class="ik' + (on ? ' on' : '') + '" data-ik="' + id + '" aria-label="' + label + '"' + (disabled ? ' disabled' : '') + '>' + IC[id] + '</button>';
    }

    // Qələm rejimində alt zolaq: klaviatura düyməsi + alətlər
    function renderInkBar() {
      var st = Ink.state();
      var sig = 'ink:' + [st.tool, st.color, st.canUndo, st.canRedo].join('|');
      if (sig === barMode) return;
      barMode = sig;
      var dot = st.color === 'auto' ? 'var(--text)' : st.color;
      bar.innerHTML =
        ikBtn('kbd', 'Klaviatura', false) +
        '<span class="ik-sep"></span>' +
        ikBtn('pen', 'Qələm', st.tool === 'pen') +
        ikBtn('eraser', 'Pozan', st.tool === 'eraser') +
        ikBtn('lasso', 'Seç (mətnə çevirmək üçün)', st.tool === 'lasso') +
        ikBtn('hand', 'Sürüşdür', st.tool === 'hand') +
        '<button type="button" class="ik ik-color" data-ik="color" aria-label="Rəng və qalınlıq"><span class="dot" style="background:' + dot + '"></span></button>' +
        '<span class="ik-sep"></span>' +
        ikBtn('undo', 'Geri al', false, !st.canUndo) +
        ikBtn('redo', 'İrəli', false, !st.canRedo);
    }

    function setMode(m) {
      mode = m;
      modal.classList.toggle('mode-ink', m === 'ink');
      modal.classList.toggle('mode-type', m === 'type');
      Ink.setActive(m === 'ink');
      barMode = '';
      if (m === 'ink') { ta.blur(); }
      else {
        ta.focus();
        var n = ta.value.length;
        try { ta.setSelectionRange(n, n); } catch (e) {}
      }
      renderBar();
    }

    function renderBar() {
      if (mode === 'ink') { renderInkBar(); return; }
      computeSuggestions();
      var bm = sug ? 'sug:' + sug.list.join('|') : 'keys';
      if (bm === barMode) return;
      barMode = bm;
      if (sug) {
        bar.innerHTML = '<span class="sg-label">Təklif</span>' + sug.list.map(function (nm) {
          return '<button type="button" class="sg" data-name="' + esc(nm) + '">' + esc(nm) + '</button>';
        }).join('');
      } else {
        bar.innerHTML = KEYS.map(function (k, i) {
          return '<button type="button" class="mk' + (k.wide ? ' wide' : '') + (k.pen ? ' mk-pen' : '') + '" data-k="' + i + '">' + esc(k.t) + '</button>';
        }).join('');
      }
    }

    /* --- Mətn daxil etmə (undo yığınını qoruyur) --- */
    function insertText(txt) {
      ta.focus();
      var done = false;
      try { done = document.execCommand('insertText', false, txt); } catch (e) {}
      if (!done) {
        var a = ta.selectionStart, b = ta.selectionEnd;
        ta.setRangeText(txt, a, b, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    function replaceRange(a, b, txt) {
      ta.focus();
      ta.setSelectionRange(a, b);
      if (txt) { insertText(txt); return; }
      var done = false;
      try { done = document.execCommand('delete'); } catch (e) {}
      if (!done) {
        ta.setRangeText('', a, b, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    // Cari sətrin əvvəlinə ☐ qoy / götür (kursorun yeri qorunur)
    function toggleCheckLine() {
      var v = ta.value, orig = ta.selectionStart;
      var ls = v.lastIndexOf('\n', orig - 1) + 1;
      var m = /^[☐☑] ?/.exec(v.slice(ls));
      if (m) {
        replaceRange(ls, ls + m[0].length, '');
        var np = Math.max(ls, orig - m[0].length);
        ta.setSelectionRange(np, np);
      } else {
        ta.setSelectionRange(ls, ls);
        insertText('☐ ');
        ta.setSelectionRange(orig + 2, orig + 2);
      }
    }

    function applyKey(k) {
      if (k.action === 'check') { toggleCheckLine(); return; }
      if (k.action === 'ink') { setMode('ink'); return; }
      var before = ta.value.slice(0, ta.selectionStart);
      var txt = k.ins;
      if (k.lead && before && !/[\s(]$/.test(before)) txt = ' ' + txt;
      if (k.trail) txt += ' ';
      insertText(txt);
    }

    function applySuggestion(name) {
      if (!sug) return;
      var pos = ta.selectionStart;
      ta.focus();
      ta.setSelectionRange(pos - sug.frag, pos);
      insertText(name);
    }

    // pointerdown + preventDefault: düymə klaviaturanı bağlamasın
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ik]');
      if (!b || b.disabled) return;
      var a = b.dataset.ik;
      if (a === 'kbd') setMode('type');                         // klaviatura yalnız bu düymə ilə açılır
      else if (a === 'pen') {
        if (Ink.state().tool === 'pen') Ink.togglePop(); else Ink.setTool('pen');
      }
      else if (a === 'eraser' || a === 'lasso' || a === 'hand') Ink.setTool(a);
      else if (a === 'color') Ink.togglePop();
      else if (a === 'undo') Ink.undo();
      else if (a === 'redo') Ink.redo();
    });
    bar.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.mk, .sg');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.name) applySuggestion(b.dataset.name);
      else if (b.dataset.k) applyKey(KEYS[+b.dataset.k]);
    });
    bar.addEventListener('mousedown', function (e) { if (e.target.closest('.mk, .sg')) e.preventDefault(); });

    /* --- Hadisələr --- */
    function refresh() { render(); renderBar(); ensureCaretVisible(); }
    ta.addEventListener('input', refresh);
    ta.addEventListener('keyup', function (e) {
      if (/^Arrow|Home|End|Page/.test(e.key)) { renderBar(); ensureCaretVisible(); }
    });
    function copyToClipboard(txt) {
      function fallback() {
        var tmp = document.createElement('textarea');
        tmp.value = txt;
        tmp.setAttribute('readonly', '');
        tmp.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
        document.body.appendChild(tmp);
        tmp.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(tmp);
        ta.focus();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(fallback);
      } else fallback();
    }

    // Toxunuş nəticə qabarcığının üstündədirsə → kopyala
    function chipAt(x, y) {
      var chips = mirror.querySelectorAll('.res[data-copy]');
      for (var i = 0; i < chips.length; i++) {
        var rects = chips[i].getClientRects();
        for (var j = 0; j < rects.length; j++) {
          var r = rects[j];
          if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 2 && y <= r.bottom + 2) return chips[i];
        }
      }
      return null;
    }

    // Sətrin əvvəlindəki ☐/☑ üzərinə toxunuş → işarələ/işarəni götür
    function maybeToggleCheck(e) {
      if (ta.selectionStart !== ta.selectionEnd) return false;
      var pos = ta.selectionStart, v = ta.value;
      var ls = v.lastIndexOf('\n', pos - 1) + 1;
      var ch = v.charAt(ls);
      if ((ch !== '☐' && ch !== '☑') || pos > ls + 2) return false;
      var left = ta.getBoundingClientRect().left;
      if (e.clientX - left > 18 + 34) return false;
      var keep = ls + 2;
      replaceRange(ls, ls + 1, ch === '☐' ? '☑' : '☐');
      var end = ta.value.indexOf('\n', ls); if (end === -1) end = ta.value.length;
      ta.setSelectionRange(Math.min(keep, end), Math.min(keep, end));
      return true;
    }

    ta.addEventListener('click', function (e) {
      if (e.clientX || e.clientY) {
        var chip = chipAt(e.clientX, e.clientY);
        if (chip) {
          var txt = chip.getAttribute('data-copy');
          copyToClipboard(txt);
          toast('Kopyalandı: ' + txt);
          return;
        }
        if (maybeToggleCheck(e)) { renderBar(); return; }
      }
      renderBar(); ensureCaretVisible();
    });

    // Enter: siyahı sətirində yeni ☐ aç; boş ☐ sətrində Enter siyahını bitirir
    ta.addEventListener('beforeinput', function (e) {
      if (e.inputType !== 'insertLineBreak' || ta.selectionStart !== ta.selectionEnd) return;
      var pos = ta.selectionStart, v = ta.value;
      var ls = v.lastIndexOf('\n', pos - 1) + 1;
      var le = v.indexOf('\n', pos); if (le === -1) le = v.length;
      var line = v.slice(ls, le);
      var m = /^[☐☑] ?/.exec(line);
      if (!m || pos !== le) return;
      e.preventDefault();
      if (line.slice(m[0].length).trim() === '') replaceRange(ls, le, '');
      else insertText('\n☐ ');
    });
    ta.addEventListener('focus', function () { setTimeout(function () { renderBar(); ensureCaretVisible(); }, 50); });
    ta.addEventListener('scroll', function () { ta.scrollTop = 0; });
    ta.addEventListener('keydown', function (e) {
      // Kompüterdə Tab = ilk təklifi qəbul et
      if (e.key === 'Tab' && sug && !e.shiftKey) {
        e.preventDefault();
        applySuggestion(sug.list[0]);
      }
    });

    /* --- Klaviatura: modalı görünən sahəyə sığdır --- */
    function syncViewport() {
      if (!$('#noteModal').classList.contains('show')) return;
      var vv = window.visualViewport;
      if (!vv) return;
      modal.style.height = vv.height + 'px';
      modal.style.transform = 'translateY(' + vv.offsetTop + 'px)';
      modal.classList.toggle('kb-open', window.innerHeight - vv.height > 120);
      ensureCaretVisible();
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }

    function reset() {
      modal.style.height = '';
      modal.style.transform = '';
      modal.classList.remove('kb-open');
    }

    /* Tanınmış sətirləri əl yazısının olduğu sətirlərə yerləşdir */
    function placeLines(lines, row) {
      var arr = ta.value.split('\n');
      while (arr.length < row) arr.push('');
      for (var k = 0; k < lines.length; k++) {
        var r = row + k;
        if (r >= arr.length) arr.push(lines[k]);
        else if (!/\S/.test(arr[r])) arr[r] = lines[k];
        else arr.splice(r, 0, lines[k]);
      }
      setText(arr.join('\n'));
    }
    function setText(v) {
      ta.value = v;
      render();
      scheduleNoteSave();
    }
    Ink.bindText({ get: function () { return ta.value; }, set: setText, place: placeLines });
    Ink.on('change', function () { scheduleNoteSave(); });
    Ink.on('state', function () { if (mode === 'ink') renderBar(); });

    return {
      load: function (text, ink) {
        ta.value = text || '';
        scroller.scrollTop = 0;
        Ink.load(ink);
        render();
        setMode('ink');                       // həmişə qələm rejimi, klaviatura açılmır
        syncViewport();
        Ink.resize();
      },
      getInk: function () { return Ink.serialize(); },
      closeEditor: function () { Ink.clearSelection(); Ink.hidePop(); ta.blur(); },
      redraw: function () { Ink.redraw(); },
      rerender: function () { render(); },
      reset: reset
    };
  })();

  /* ---------------- RENDER: TAPŞIRIQLAR ---------------- */
  var PRIORITY_LABEL = { high: 'Yüksək', normal: 'Normal', low: 'Aşağı' };

  function renderTodos() {
    var list = $('#todosList');
    var empty = $('#todosEmpty');
    var q = state.todoQuery.toLowerCase();
    var items = state.todos.filter(function (t) {
      if (state.todoFilter === 'active' && t.done) return false;
      if (state.todoFilter === 'done' && !t.done) return false;
      if (!q) return true;
      return ((t.title || '') + ' ' + (t.notes || '')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      var pa = { high: 0, normal: 1, low: 2 }[a.priority] || 1;
      var pb = { high: 0, normal: 1, low: 2 }[b.priority] || 1;
      if (pa !== pb) return pa - pb;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    var today = new Date(); today.setHours(0,0,0,0);

    list.innerHTML = items.map(function (t) {
      var overdue = false, dueTxt = '';
      if (t.due) {
        var d = new Date(t.due + 'T23:59:59');
        overdue = !t.done && d < new Date();
        dueTxt = formatDate(new Date(t.due + 'T12:00:00').getTime());
      }
      return '<div class="todo-item" data-id="' + esc(t.id) + '">' +
        '<button class="todo-check' + (t.done ? ' checked' : '') + '" data-action="toggle" aria-label="Tamamlandı">' + (t.done ? '✓' : '') + '</button>' +
        '<div class="todo-body" data-action="edit">' +
          '<div class="todo-title' + (t.done ? ' done' : '') + '">' + esc(t.title || 'Başlıqsız tapşırıq') + '</div>' +
          (t.notes ? '<div class="todo-notes">' + esc(t.notes) + '</div>' : '') +
          '<div class="todo-meta">' +
            '<span class="priority ' + esc(t.priority || 'normal') + '">' + esc(PRIORITY_LABEL[t.priority] || 'Normal') + '</span>' +
            (dueTxt ? '<span class="due-date' + (overdue ? ' overdue' : '') + '">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M3 11h18"/></svg>' +
              '<span>' + esc(dueTxt) + '</span></span>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    empty.classList.toggle('show', items.length === 0);

    $$('.todo-item', list).forEach(function (item) {
      var id = item.dataset.id;
      var chk = $('.todo-check', item);
      chk.addEventListener('click', function (e) {
        e.stopPropagation();
        var t = state.todos.find(function (x) { return x.id === id; });
        if (!t) return;
        t.done = !t.done;
        t.doneAt = t.done ? Date.now() : null;
        save(KEYS.todos, state.todos);
        renderTodos();
      });
      $('.todo-body', item).addEventListener('click', function () { openTodo(id); });
    });

    Swipe.enhance(list, '.todo-item', {
      onDelete: function (id) { removeWithUndo('todos', 'Tapşırıq', id); },
      right: function (id) {
        var t = state.todos.find(function (x) { return x.id === id; });
        var done = !!(t && t.done);
        return {
          color: done ? '#8E8E93' : '#34C759',
          icon: done ? 'undo' : 'check',
          run: function (card) { $('.todo-check', card).click(); }
        };
      }
    });
  }

  $('#todosSearch').addEventListener('input', function (e) {
    state.todoQuery = e.target.value;
    renderTodos();
  });

  $$('#todoFilters .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      $$('#todoFilters .chip').forEach(function (c) { c.classList.remove('active'); });
      chip.classList.add('active');
      state.todoFilter = chip.dataset.filter;
      renderTodos();
    });
  });

  $('#btnNewTodo').addEventListener('click', function () {
    var todo = { id: uid(), title: '', notes: '', priority: 'normal', due: '', done: false, createdAt: Date.now() };
    state.todos.unshift(todo);
    save(KEYS.todos, state.todos);
    renderTodos();
    openTodo(todo.id);
  });

  function openTodo(id) {
    var t = state.todos.find(function (x) { return x.id === id; });
    if (!t) return;
    state.editingTodo = t;
    $('#todoTitle').value = t.title || '';
    $('#todoNotes').value = t.notes || '';
    $('#todoPriority').value = t.priority || 'normal';
    $('#todoDue').value = t.due || '';
    openModal('todoModal');
  }

  function saveTodo() {
    var t = state.editingTodo;
    if (!t) return;
    t.title = $('#todoTitle').value.trim();
    t.notes = $('#todoNotes').value.trim();
    t.priority = $('#todoPriority').value;
    t.due = $('#todoDue').value;
    save(KEYS.todos, state.todos);
    renderTodos();
  }

  ['#todoTitle', '#todoNotes', '#todoPriority', '#todoDue'].forEach(function (sel) {
    $(sel).addEventListener('input', saveTodo);
    $(sel).addEventListener('change', saveTodo);
  });

  $('#btnDeleteTodo').addEventListener('click', function () {
    var t = state.editingTodo;
    if (!t) return;
    state.editingTodo = null;
    closeModal('todoModal');
    removeWithUndo('todos', 'Tapşırıq', t.id);
  });

  /* ---------------- RENDER: XATIRLATMALAR ---------------- */
  var REPEAT_LABEL = { none: 'Bir dəfə', daily: 'Hər gün', weekly: 'Hər həftə', monthly: 'Hər ay' };

  function renderReminders() {
    var list = $('#remindersList');
    var empty = $('#remindersEmpty');
    var items = state.reminders.slice().sort(function (a, b) { return (a.date || 0) - (b.date || 0); });

    list.innerHTML = items.map(function (r) {
      var overdue = !r.done && r.date && r.date < Date.now();
      var meta = r.date ? formatDateTime(r.date) : 'Tarix yoxdur';
      if (r.repeat && r.repeat !== 'none') meta += ' • ' + REPEAT_LABEL[r.repeat];
      return '<div class="reminder-item' + (r.done ? ' done' : '') + (overdue ? ' overdue' : '') + '" data-id="' + esc(r.id) + '">' +
        '<button class="todo-check' + (r.done ? ' checked' : '') + '" data-action="toggle" aria-label="Tamamlandı">' + (r.done ? '✓' : '') + '</button>' +
        '<div class="reminder-body" data-action="edit">' +
          '<div class="reminder-title' + (r.done ? ' done' : '') + '">' + esc(r.title || 'Xatırlatma') + '</div>' +
          (r.notes ? '<div class="todo-notes">' + esc(r.notes) + '</div>' : '') +
          '<div class="reminder-meta' + (overdue ? ' overdue' : '') + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/></svg>' +
          '<span>' + esc(meta) + '</span></div>' +
        '</div>' +
      '</div>';
    }).join('');

    empty.classList.toggle('show', items.length === 0);

    $$('.reminder-item', list).forEach(function (item) {
      var id = item.dataset.id;
      var chk = $('.todo-check', item);
      chk.addEventListener('click', function (e) {
        e.stopPropagation();
        var r = state.reminders.find(function (x) { return x.id === id; });
        if (!r) return;
        r.done = !r.done;
        save(KEYS.reminders, state.reminders);
        renderReminders();
        if (r.done) advanceRepeat(r);
      });
      $('.reminder-body', item).addEventListener('click', function () { openReminder(id); });
    });

    Swipe.enhance(list, '.reminder-item', {
      onDelete: function (id) { removeWithUndo('reminders', 'Xatırlatma', id); },
      right: function (id) {
        var r = state.reminders.find(function (x) { return x.id === id; });
        var done = !!(r && r.done);
        return {
          color: done ? '#8E8E93' : '#34C759',
          icon: done ? 'undo' : 'check',
          run: function (card) { $('.todo-check', card).click(); }
        };
      }
    });
  }

  function advanceRepeat(r) {
    if (!r.repeat || r.repeat === 'none' || !r.date) return;
    var d = new Date(r.date);
    if (r.repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (r.repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (r.repeat === 'monthly') d.setMonth(d.getMonth() + 1);
    r.date = d.getTime();
    r.done = false;
    save(KEYS.reminders, state.reminders);
    renderReminders();
  }

  $('#btnNewReminder').addEventListener('click', function () {
    var r = { id: uid(), title: '', notes: '', date: Date.now() + 3600000, repeat: 'none', done: false, createdAt: Date.now() };
    state.reminders.unshift(r);
    save(KEYS.reminders, state.reminders);
    renderReminders();
    openReminder(r.id);
  });

  function openReminder(id) {
    var r = state.reminders.find(function (x) { return x.id === id; });
    if (!r) return;
    state.editingReminder = r;
    $('#reminderTitle').value = r.title || '';
    $('#reminderNotes').value = r.notes || '';
    $('#reminderDate').value = toLocalInput(r.date);
    $('#reminderRepeat').value = r.repeat || 'none';
    openModal('reminderModal');
  }

  function toLocalInput(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var off = d.getTimezoneOffset() * 60000;
    return new Date(ts - off).toISOString().slice(0, 16);
  }

  function saveReminder() {
    var r = state.editingReminder;
    if (!r) return;
    r.title = $('#reminderTitle').value.trim();
    r.notes = $('#reminderNotes').value.trim();
    r.date = $('#reminderDate').value ? new Date($('#reminderDate').value).getTime() : null;
    r.repeat = $('#reminderRepeat').value;
    save(KEYS.reminders, state.reminders);
    renderReminders();
  }

  ['#reminderTitle', '#reminderNotes', '#reminderDate', '#reminderRepeat'].forEach(function (sel) {
    $(sel).addEventListener('input', saveReminder);
    $(sel).addEventListener('change', saveReminder);
  });

  $('#btnDeleteReminder').addEventListener('click', function () {
    var r = state.editingReminder;
    if (!r) return;
    state.editingReminder = null;
    closeModal('reminderModal');
    removeWithUndo('reminders', 'Xatırlatma', r.id);
  });

  /* ---------------- XATIRLATMA YOXLAMA ---------------- */
  var notified = {};
  function checkReminders() {
    var now = Date.now();
    state.reminders.forEach(function (r) {
      if (r.done || !r.date) return;
      var key = r.id + '_' + r.date;
      if (notified[key]) return;
      if (r.date <= now) {
        notified[key] = true;
        toast('⏰ ' + (r.title || 'Xatırlatma'));
        if (navigator.vibrate) try { navigator.vibrate([120, 80, 120]); } catch (e) {}
        if (r.repeat && r.repeat !== 'none') advanceRepeat(r);
      }
    });
  }
  setInterval(checkReminders, 30000);
  setTimeout(checkReminders, 1500);

  /* ---------------- MODAL BAĞLAMA ---------------- */
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () {
      var id = b.dataset.close;
      if (id === 'noteModal') { clearTimeout(noteSaveTimer); saveNote(); }
      if (id === 'todoModal') saveTodo();
      if (id === 'reminderModal') saveReminder();
      closeModal(id);
    });
  });

  $$('.modal-overlay').forEach(function (ov) {
    ov.addEventListener('click', function (e) {
      if (e.target === ov) {
        var id = ov.id;
        if (id === 'noteModal') { clearTimeout(noteSaveTimer); saveNote(); }
        if (id === 'todoModal') saveTodo();
        if (id === 'reminderModal') saveReminder();
        closeModal(id);
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllModals();
  });

  /* ---------------- PARAMETRLƏR ---------------- */
  $('#btnSettings').addEventListener('click', function () {
    $('#statNotes').textContent = state.notes.length;
    $('#statTodos').textContent = state.todos.filter(function (t) { return !t.done; }).length;
    $('#statReminders').textContent = state.reminders.length;
    refreshBackupInfo();
    openModal('settingsModal');
  });

  var roundSel = $('#setRounding');
  roundSel.value = getRounding();
  roundSel.addEventListener('change', function () {
    try { localStorage.setItem(ROUND_KEY, roundSel.value); } catch (e) {}
    toast(roundSel.value === 'round' ? 'Rəqəmlər yuvarlaqlaşdırılacaq' : 'Rəqəmlər 2 rəqəmdən sonra kəsiləcək');
  });

  $('#btnClearAll').addEventListener('click', function () {
    if (!confirm('Bütün notlar, tapşırıqlar və xatırlatmalar silinəcək. Əminsiniz?')) return;
    state.notes = []; state.todos = []; state.reminders = [];
    save(KEYS.notes, state.notes);
    save(KEYS.todos, state.todos);
    save(KEYS.reminders, state.reminders);
    renderAll();
    closeModal('settingsModal');
    toast('Bütün məlumatlar silindi');
  });

  /* ---------------- ƏL YAZISI TANIMA (parametrlər) ---------------- */
  (function initRecogSettings() {
    var sel = $('#setRecog'), key = $('#setApiKey'), row = $('#apiKeyRow');
    sel.value = Recog.provider();
    key.value = getLS('yaddash.apiKey') || '';
    function sync() { row.hidden = sel.value !== 'claude'; }
    sync();
    sel.addEventListener('change', function () { setLS('yaddash.recog', sel.value); sync(); });
    key.addEventListener('input', function () { setLS('yaddash.apiKey', key.value.trim()); });
  })();

  /* ---------------- MƏZƏNNƏ (parametrlər) ---------------- */
  function renderRatesGrid() {
    var raw = rawRates();
    $('#ratesGrid').innerHTML = RATE_LIST.map(function (it) {
      var def = it[0] === 'usd' ? '1.70' : '—';
      var v = raw[it[0]] == null ? '' : raw[it[0]];
      return '<div class="rate-row"><label for="rate_' + it[0] + '">' + esc(it[1]) + '</label>' +
        '<input id="rate_' + it[0] + '" class="field rate-input" inputmode="decimal" autocomplete="off" data-cur="' + it[0] + '" placeholder="' + def + '" value="' + esc(String(v)) + '"></div>';
    }).join('');
    $$('.rate-input', $('#ratesGrid')).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var r = rawRates();
        r[inp.dataset.cur] = inp.value.trim();
        try { localStorage.setItem(RATES_KEY, JSON.stringify(r)); } catch (e) {}
      });
    });
  }
  renderRatesGrid();

  /* ---------------- EHTİYAT NÜSXƏ ---------------- */
  var BACKUP_KEY = 'yaddash.lastBackup';
  var NAG_KEY = 'yaddash.backupNag';
  function getLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setLS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function refreshBackupInfo() {
    var last = parseInt(getLS(BACKUP_KEY), 10);
    $('#backupInfo').textContent = last
      ? 'Son ehtiyat nüsxə: ' + formatDate(last)
      : 'Hələ ehtiyat nüsxə alınmayıb. Məlumatlar yalnız bu telefonda saxlanılır.';
  }

  function dateStamp() {
    var d = new Date();
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  }

  function buildBackup() {
    return {
      app: 'yaddash',
      version: 2,
      exportedAt: new Date().toISOString(),
      notes: state.notes,
      todos: state.todos,
      reminders: state.reminders,
      settings: { rounding: getRounding(), rates: rawRates() }
    };
  }

  function downloadText(text, name) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function exportBackup() {
    var json = JSON.stringify(buildBackup(), null, 2);
    var name = 'yaddash-yedek-' + dateStamp() + '.json';
    function done() { setLS(BACKUP_KEY, String(Date.now())); refreshBackupInfo(); toast('Ehtiyat nüsxə hazırdır'); }
    var file = null;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Yaddaş ehtiyat nüsxəsi' }).then(done).catch(function (err) {
        if (err && err.name === 'AbortError') return;       // istifadəçi ləğv etdi
        downloadText(json, name); done();
      });
    } else {
      downloadText(json, name); done();
    }
  }

  function stampOf(x) { return x.updatedAt || x.createdAt || 0; }
  function mergeById(local, incoming) {
    var map = {}, added = 0, updated = 0;
    local.forEach(function (x) { map[x.id] = x; });
    incoming.forEach(function (x) {
      if (!x || typeof x !== 'object' || !x.id) return;
      var cur = map[x.id];
      if (!cur) { local.push(x); map[x.id] = x; added++; }
      else if (stampOf(x) > stampOf(cur)) { local[local.indexOf(cur)] = x; map[x.id] = x; updated++; }
    });
    return { added: added, updated: updated };
  }

  function importBackup(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { toast('Fayl oxunmadı: JSON deyil'); return; }
    if (!data || data.app !== 'yaddash' || !Array.isArray(data.notes)) { toast('Bu, Yaddaş ehtiyat faylı deyil'); return; }
    var inNotes = data.notes.filter(function (n) { return n && n.id; });
    var inTodos = Array.isArray(data.todos) ? data.todos : [];
    var inRems = Array.isArray(data.reminders) ? data.reminders : [];
    inNotes.forEach(function (n) { if (typeof n.content !== 'string') n.content = ''; if (typeof n.title !== 'string') n.title = ''; });
    var msg = inNotes.length + ' not, ' + inTodos.length + ' tapşırıq, ' + inRems.length + ' xatırlatma tapıldı.\n\n' +
      'Mövcud məlumatla BİRLƏŞDİRİLSİN? (Heç nə silinmir; eyni not varsa daha yenisi qalır.)';
    if (!window.confirm(msg)) return;
    var a = mergeById(state.notes, inNotes);
    var b = mergeById(state.todos, inTodos);
    var c = mergeById(state.reminders, inRems);
    if (data.settings) {
      if (data.settings.rounding === 'round' || data.settings.rounding === 'trunc') setLS(ROUND_KEY, data.settings.rounding);
      if (data.settings.rates && typeof data.settings.rates === 'object') setLS(RATES_KEY, JSON.stringify(data.settings.rates));
      $('#setRounding').value = getRounding();
      renderRatesGrid();
    }
    save(KEYS.notes, state.notes);
    save(KEYS.todos, state.todos);
    save(KEYS.reminders, state.reminders);
    renderAll();
    $('#statNotes').textContent = state.notes.length;
    toast('Geri yükləndi: +' + (a.added + b.added + c.added) + ' yeni, ' + (a.updated + b.updated + c.updated) + ' yenilənən');
  }

  $('#btnExport').addEventListener('click', exportBackup);
  $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });
  $('#importFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () { importBackup(String(reader.result)); };
    reader.onerror = function () { toast('Fayl oxunmadı'); };
    reader.readAsText(f);
    e.target.value = '';
  });

  // 14 gündür ehtiyat nüsxə alınmayıbsa, həftədə bir dəfə yumşaq xatırlat
  (function backupNag() {
    var total = state.notes.length + state.todos.length + state.reminders.length;
    if (!total) return;
    var now = Date.now(), DAY = 86400000;
    var last = parseInt(getLS(BACKUP_KEY), 10) || 0;
    var nag = parseInt(getLS(NAG_KEY), 10) || 0;
    if (now - last > 14 * DAY && now - nag > 7 * DAY) {
      setTimeout(function () { toast('Ehtiyat nüsxə almaq vaxtıdır: Parametrlər → Yüklə'); }, 1800);
      setLS(NAG_KEY, String(now));
    }
  })();

  /* ---------------- INIT ---------------- */
  function renderAll() {
    renderNotes();
    renderTodos();
    renderReminders();
  }
  renderAll();

  try {
    var lastTab = localStorage.getItem('yaddash.tab');
    if (lastTab) {
      var t = $('.tab[data-tab="' + lastTab + '"]');
      if (t) t.click();
    }
  } catch (e) {}

  /* ---------------- SERVICE WORKER ---------------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function (err) {
        console.warn('SW qeydi alınmadı:', err);
      });
    });
  }
})();
