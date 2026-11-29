/* ============ YADDAŞ — APP LOGIC ============ */
(function () {
  'use strict';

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
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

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
  }
  function closeAllModals() {
    $$('.modal-overlay').forEach(function (m) { m.classList.remove('show'); });
    document.body.style.overflow = '';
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
    $('#btnTheme').innerHTML = theme === 'dark' ? ICON_SUN : ICON_MOON;
    $('#btnTheme').setAttribute('aria-label', theme === 'dark' ? 'İşıqlı rejimə keç' : 'Qaranlıq rejimə keç');
    try { localStorage.setItem(KEYS.theme, theme); } catch (e) {}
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

  /* ---------------- RENDER: NOTLAR ---------------- */
  function renderNotes() {
    var grid = $('#notesGrid');
    var empty = $('#notesEmpty');
    var q = state.noteQuery.toLowerCase();
    var items = state.notes.filter(function (n) {
      if (!q) return true;
      return (n.title + ' ' + stripHtml(n.content) + ' ' + (n.tags || []).join(' ')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });

    grid.innerHTML = items.map(function (n) {
      var plain = stripHtml(n.content);
      var tags = (n.tags || []).map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('');
      return '<article class="note-card" data-id="' + esc(n.id) + '">' +
        '<h3 class="note-card-title' + (n.title ? '' : ' empty') + '">' + (n.title ? esc(n.title) : 'Başlıqsız not') + '</h3>' +
        '<div class="note-card-excerpt">' + (plain ? esc(plain) : 'Boş not') + '</div>' +
        (tags ? '<div class="note-card-tags">' + tags + '</div>' : '') +
        '<div class="note-card-date">' + esc(formatDate(n.updatedAt || n.createdAt)) + '</div>' +
      '</article>';
    }).join('');

    empty.classList.toggle('show', items.length === 0);

    $$('.note-card', grid).forEach(function (card) {
      card.addEventListener('click', function () { openNote(card.dataset.id); });
    });
  }

  $('#notesSearch').addEventListener('input', function (e) {
    state.noteQuery = e.target.value;
    renderNotes();
  });

  $('#btnNewNote').addEventListener('click', function () {
    var note = { id: uid(), title: '', content: '', tags: [], createdAt: Date.now(), updatedAt: Date.now() };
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
    var ed = $('#noteEditor');
    ed.innerHTML = sanitizeHtml(n.content || '');
    ed.focus();
    openModal('noteModal');
  }

  function saveNote() {
    var n = state.editingNote;
    if (!n) return;
    n.title = $('#noteTitle').value.trim();
    n.content = sanitizeHtml($('#noteEditor').innerHTML);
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
  $('#noteEditor').addEventListener('input', scheduleNoteSave);

  $('#btnDeleteNote').addEventListener('click', function () {
    var n = state.editingNote;
    if (!n) return;
    if (!confirm('Bu notu silmək istəyirsiniz?')) return;
    state.notes = state.notes.filter(function (x) { return x.id !== n.id; });
    save(KEYS.notes, state.notes);
    state.editingNote = null;
    closeModal('noteModal');
    renderNotes();
    toast('Not silindi');
  });

  /* ---------------- REDAKTOR TOOLBAR ---------------- */
  $('#editorToolbar').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-cmd]');
    if (!btn) return;
    e.preventDefault();
    var cmd = btn.dataset.cmd;
    var arg = btn.dataset.arg;
    $('#noteEditor').focus();
    if (cmd === 'createLink') {
      var url = prompt('Link URL:');
      if (!url) return;
      document.execCommand('createLink', false, url);
    } else {
      document.execCommand(cmd, false, arg || null);
    }
    scheduleNoteSave();
  });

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
    if (!confirm('Bu tapşırığı silmək istəyirsiniz?')) return;
    state.todos = state.todos.filter(function (x) { return x.id !== t.id; });
    save(KEYS.todos, state.todos);
    state.editingTodo = null;
    closeModal('todoModal');
    renderTodos();
    toast('Tapşırıq silindi');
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
    if (!confirm('Bu xatırlatmanı silmək istəyirsiniz?')) return;
    state.reminders = state.reminders.filter(function (x) { return x.id !== r.id; });
    save(KEYS.reminders, state.reminders);
    state.editingReminder = null;
    closeModal('reminderModal');
    renderReminders();
    toast('Xatırlatma silindi');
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
    openModal('settingsModal');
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
