/* ============ YADDAŞ — ƏQLLİ HESABLAMA MÜHƏRRİKİ ============
   Not mətnini sətir-sətir analiz edir:
     kitab = 5 manat            → dəyişən təyin edir
     paltar + kitab =           → "=" ilə bitən sətirin nəticəsini hesablayır
     kitab - 10% =              → faiz (kitabdan 10% çıx)
     10% of paltar =            → paltarın 10%-i
     cəm =                      → yuxarıdakı sərbəst rəqəmlərin cəmi
     100 $ in manat =           → valyuta çevirmə (məzənnə parametrlərdən və ya "1 eur = 2 manat")
     bugün + 30 gün =           → tarix hesabı
     ☐ çörək = 2                → siyahı qutusu olan sətir də hesablanır
   Heç bir DOM-a toxunmur, ona görə Node-da da test oluna bilir.
================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YaddashCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LOCALE = 'az';
  var SUM_WORDS = ['cəm', 'cem', 'yekun', 'toplam', 'sum', 'total'];
  var CUR = '₼$€£₺₽';
  var NAME_RE = /^[\p{L}_][\p{L}\p{N}_ ]*$/u;
  var ALNUM_RE = /[\p{L}\p{N}_]/u;

  function lower(s) {
    try { return String(s).toLocaleLowerCase(LOCALE); }
    catch (e) { return String(s).toLowerCase(); }
  }
  function normName(s) { return lower(String(s).trim().replace(/\s+/g, ' ')); }
  function isAlnum(ch) { return !!ch && ALNUM_RE.test(ch); }

  /* ---------- Vahid qaydaları ---------- */
  // manat = azn = ₼ ; usd = $ = dollar ; eur = € = avro  (eyni valyuta eyni vahid sayılır)
  var UNIT_ALIAS = {
    'manat': 'azn', 'man': 'azn', 'man.': 'azn', 'azn': 'azn', '₼': 'azn',
    'usd': 'usd', '$': 'usd', 'dollar': 'usd', 'dolar': 'usd',
    'eur': 'eur', '€': 'eur', 'avro': 'eur', 'euro': 'eur',
    'gbp': 'gbp', '£': 'gbp', 'funt': 'gbp',
    'try': 'try', '₺': 'try', 'lirə': 'try', 'lira': 'try', 'tl': 'try',
    'rub': 'rub', '₽': 'rub', 'rubl': 'rub'
  };
  var UNIT_RE = new RegExp('^\\s*([' + CUR + ']|[\\p{L}]+)', 'u');
  var CONV_RE = new RegExp('^([\\s\\S]*?)(?:\\s+(?:in|to)\\s+|\\s*(?:->|→)\\s*)([\\p{L}' + CUR + ']+\\.?)\\s*$', 'iu');
  var RATE_RE = new RegExp('^\\s*1\\s*([\\p{L}' + CUR + ']+)\\s*=\\s*(\\d+(?:[.,]\\d+)?)\\s*([\\p{L}' + CUR + ']+)\\s*$', 'u');
  function canonUnit(u) { var l = lower(u); return UNIT_ALIAS[l] || l; }
  function mergeUnit(a, b) {
    if (a.u && b.u) return canonUnit(a.u) === canonUnit(b.u) ? a.u : null;
    return a.u || b.u || null;
  }
  function val(x) { return x.pct ? x.v / 100 : x.v; }

  /* ---------- Dəyişən adı axtarışı (ən uzun uyğunluq) ---------- */
  function matchVar(s, i, keys) {
    if (i > 0 && isAlnum(s.charAt(i - 1))) return null;
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var piece = s.substr(i, key.length);
      if (piece.length === key.length && lower(piece) === key) {
        if (!isAlnum(s.charAt(i + key.length))) return key;
      }
    }
    return null;
  }

  /* ---------- Tokenizator ---------- */
  function tokenize(s, base, keys, spans) {
    var toks = [];
    var i = 0, n = s.length;
    var pendingUnit = null;
    function span(a, b, c) { spans.push({ s: base + a, e: base + b, c: c }); }

    while (i < n) {
      var ch = s.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }

      if (CUR.indexOf(ch) !== -1) {            // $5, ₼5
        pendingUnit = ch;
        span(i, i + 1, 'unit');
        i++;
        continue;
      }

      var m = /^(\d+(?:[.,]\d+)?|[.,]\d+)/.exec(s.slice(i));
      if (m) {
        var start = i;
        var v = parseFloat(m[1].replace(',', '.'));
        i += m[1].length;
        span(start, i, 'num');
        var tok = { t: 'num', v: v, pct: false, u: pendingUnit, num: true };
        pendingUnit = null;
        if (s.charAt(i) === '%') {
          tok.pct = true;
          span(i, i + 1, 'op');
          i++;
        } else {
          var um = UNIT_RE.exec(s.slice(i));
          if (um) {
            var wordStart = i + um[0].length - um[1].length;
            var word = um[1];
            var lw = lower(word);
            if (lw === 'x' || lw === '×') {
              // 5 x 3  → vurma
              var after = s.slice(wordStart + word.length);
              if (/^\s*[\d(.,]/.test(after)) {
                toks.push(tok);
                toks.push({ t: 'op', v: '*' });
                span(wordStart, wordStart + word.length, 'op');
                i = wordStart + word.length;
                continue;
              }
            }
            if (lw !== 'of' && !matchVar(s, wordStart, keys)) {
              tok.u = word;
              span(wordStart, wordStart + word.length, 'unit');
              i = wordStart + word.length;
            }
          }
        }
        toks.push(tok);
        continue;
      }

      if (ch === '+') { toks.push({ t: 'op', v: '+' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '-' || ch === '−' || ch === '–') { toks.push({ t: 'op', v: '-' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '*' || ch === '×' || ch === '·') { toks.push({ t: 'op', v: '*' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '/' || ch === '÷') { toks.push({ t: 'op', v: '/' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '^') { toks.push({ t: 'op', v: '^' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '(') { toks.push({ t: 'lp' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === ')') { toks.push({ t: 'rp' }); span(i, i + 1, 'op'); i++; continue; }
      if (ch === '%') { toks.push({ t: 'pctpost' }); span(i, i + 1, 'op'); i++; continue; }

      if (/[\p{L}_]/u.test(ch)) {
        var key = matchVar(s, i, keys);
        if (key) {
          toks.push({ t: 'var', key: key });
          span(i, i + key.length, 'var');
          i += key.length;
          continue;
        }
        var wm = /^[\p{L}_]+/u.exec(s.slice(i));
        if (wm && lower(wm[0]) === 'of') {
          toks.push({ t: 'of' });
          span(i, i + 2, 'op');
          i += 2;
          continue;
        }
        return null;                            // naməlum söz → ifadə deyil
      }
      return null;                              // naməlum simvol
    }
    if (pendingUnit) return null;
    return toks;
  }

  /* ---------- Parser / qiymətləndirici ---------- */
  function parseTokens(toks, vars, st) {
    var p = 0;
    var lastNumOrRp = false;

    function peek() { return toks[p]; }
    function fail() { throw new Error('parse'); }

    function addsub(a, b, op) {
      var sign = op === '+' ? 1 : -1;
      if (b.pct && !a.pct) {
        return { v: a.v + sign * a.v * b.v / 100, u: a.u, pct: false };
      }
      if (a.pct && b.pct) {
        return { v: a.v + sign * b.v, u: null, pct: true };
      }
      return { v: val(a) + sign * val(b), u: mergeUnit(a, b), pct: false };
    }

    function mul(a, b) {
      return { v: val(a) * val(b), u: (a.u && b.u) ? null : (a.u || b.u || null), pct: false };
    }
    function div(a, b) {
      var d = val(b);
      if (d === 0) fail();
      var u = (a.u && b.u) ? null : (a.u || null);
      return { v: val(a) / d, u: u, pct: false };
    }

    function expr() {
      var left = term();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        var op = toks[p++].v;
        var right = term();
        left = addsub(left, right, op);
      }
      return left;
    }

    function term() {
      var left = unary();
      for (;;) {
        var t = peek();
        if (!t) break;
        if (t.t === 'op' && (t.v === '*' || t.v === '/')) {
          p++;
          var right = unary();
          left = t.v === '*' ? mul(left, right) : div(left, right);
        } else if (lastNumOrRp && (t.t === 'var' || t.t === 'lp')) {
          left = mul(left, unary());              // 2 kitab, 2(3+4)
        } else if (lastNumOrRp && t.t === 'num' && toks[p - 1] && toks[p - 1].t === 'rp') {
          left = mul(left, unary());              // (1+2)3
        } else break;
      }
      return left;
    }

    function unary() {
      var t = peek();
      if (t && t.t === 'op' && t.v === '-') { p++; var x = unary(); return { v: -x.v, u: x.u, pct: x.pct }; }
      if (t && t.t === 'op' && t.v === '+') { p++; return unary(); }
      return power();
    }

    function power() {
      var base = primary();
      var t = peek();
      if (t && t.t === 'op' && t.v === '^') {
        p++;
        var ex = unary();
        var r = Math.pow(val(base), val(ex));
        if (!isFinite(r)) fail();
        return { v: r, u: base.u, pct: false };
      }
      return base;
    }

    function primary() {
      var t = toks[p++];
      if (!t) fail();
      var res;
      if (t.t === 'num') {
        res = { v: t.v, u: t.u || null, pct: !!t.pct };
        lastNumOrRp = !t.pct;
        if (t.pct && peek() && peek().t === 'of') {          // 10% of kitab
          p++;
          var y = unary();
          res = { v: t.v / 100 * val(y), u: y.u, pct: false };
          lastNumOrRp = false;
        }
        return res;
      }
      if (t.t === 'var') {
        var vr = vars[t.key];
        if (!vr || typeof vr.v !== 'number') fail();
        st.used = true;
        res = { v: vr.v, u: vr.u || null, pct: false };
        lastNumOrRp = false;
      } else if (t.t === 'lp') {
        res = expr();
        if (peek() && peek().t === 'rp') p++;                // sonda ")" unudulubsa bağışla
        else if (peek()) fail();
        lastNumOrRp = true;
      } else {
        fail();
      }
      if (peek() && peek().t === 'pctpost') { p++; res = { v: res.v, u: res.u, pct: true }; lastNumOrRp = false; }
      return res;
    }

    var out = expr();
    if (p < toks.length) fail();
    if (!isFinite(out.v)) fail();
    return out;
  }

  /* sadə rəqəm ifadəsi: { r:{v,u,pct}, spans:[], used:bool } | null */
  function evalNumeric(str, base, ctx) {
    if (!/\S/.test(str)) return null;
    var spans = [];
    var toks = tokenize(str, base, ctx.keys, spans);
    if (!toks || !toks.length) return null;
    var st = { used: false };
    try {
      var r = parseTokens(toks, ctx.vars, st);
      return { r: r, spans: spans, used: st.used };
    } catch (e) {
      return null;
    }
  }

  /* ---------- Tarix hesabı ---------- */
  var MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
  var WEEKDAYS = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
  var DATE_WORDS = { 'bugün': 0, 'bu gün': 0, 'today': 0, 'sabah': 1, 'tomorrow': 1, 'dünən': -1, 'yesterday': -1 };
  var DUR_UNITS = {
    'gün': { d: 1 }, 'gun': { d: 1 }, 'day': { d: 1 }, 'days': { d: 1 },
    'həftə': { d: 7 }, 'hefte': { d: 7 }, 'week': { d: 7 }, 'weeks': { d: 7 },
    'ay': { m: 1 }, 'month': { m: 1 }, 'months': { m: 1 },
    'il': { m: 12 }, 'year': { m: 12 }, 'years': { m: 12 }
  };
  var DATE_LIT_RE = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/;
  var ISO_LIT_RE = /^(\d{4})-(\d{2})-(\d{2})/;
  var DATE_TRIGGER_RE = /(\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}-\d{2}-\d{2})|(^|[^\p{L}])(bugün|bu gün|sabah|dünən|today|tomorrow|yesterday)(?![\p{L}])/iu;

  function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function fmtDate(d) {
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + WEEKDAYS[d.getDay()];
  }
  function fmtShort(d) {
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear();
  }
  function addMonths(d, n) {
    var day = d.getDate();
    var r = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var dim = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, dim));
    return r;
  }
  function mkDate(y, m, d) {
    var dt = new Date(y, m - 1, d);
    return (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) ? dt : null;
  }
  function durText(d) {
    var parts = [];
    var m = d.months || 0, days = d.days || 0;
    if (m) parts.push(m % 12 === 0 ? (m / 12) + ' il' : m + ' ay');
    if (days || !parts.length) parts.push(days + ' gün');
    return parts.join(' ');
  }

  function evalDate(str, base, ctx) {
    var hasDateVar = ctx.keys.some(function (k) { return ctx.vars[k].date !== undefined && lower(str).indexOf(k) !== -1; });
    if (!DATE_TRIGGER_RE.test(str) && !hasDateVar) return null;

    var spans = [];
    var items = [];                 // { k:'date'|'dur'|'op', ... }
    var i = 0, n = str.length, used = false;
    function span(a, b, c) { spans.push({ s: base + a, e: base + b, c: c }); }

    while (i < n) {
      var ch = str.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      var rest = str.slice(i);
      var m;

      if ((m = DATE_LIT_RE.exec(rest))) {
        var dt = mkDate(+m[3], +m[2], +m[1]);
        if (!dt) return null;
        items.push({ k: 'date', d: dt });
        span(i, i + m[0].length, 'num'); i += m[0].length; continue;
      }
      if ((m = ISO_LIT_RE.exec(rest))) {
        var dt2 = mkDate(+m[1], +m[2], +m[3]);
        if (!dt2) return null;
        items.push({ k: 'date', d: dt2 });
        span(i, i + m[0].length, 'num'); i += m[0].length; continue;
      }
      if ((m = /^(\d+)\s*([\p{L}]+)/u.exec(rest))) {
        var du = DUR_UNITS[lower(m[2])];
        if (!du) return null;
        var cnt = parseInt(m[1], 10);
        items.push({ k: 'dur', days: (du.d || 0) * cnt, months: (du.m || 0) * cnt });
        var numEnd = i + m[1].length;
        span(i, numEnd, 'num');
        span(i + m[0].length - m[2].length, i + m[0].length, 'unit');
        i += m[0].length; continue;
      }
      if (ch === '+' || ch === '-' || ch === '−' || ch === '–') {
        items.push({ k: 'op', v: ch === '+' ? '+' : '-' });
        span(i, i + 1, 'op'); i++; continue;
      }
      if (/[\p{L}_]/u.test(ch)) {
        var matched = false;
        var low = lower(rest);
        var wk = Object.keys(DATE_WORDS).sort(function (a, b) { return b.length - a.length; });
        for (var w = 0; w < wk.length; w++) {
          var word = wk[w];
          if (low.indexOf(word) === 0 && !isAlnum(rest.charAt(word.length)) && (i === 0 || !isAlnum(str.charAt(i - 1)))) {
            items.push({ k: 'date', d: new Date(ctx.today.getFullYear(), ctx.today.getMonth(), ctx.today.getDate() + DATE_WORDS[word]) });
            span(i, i + word.length, 'kw'); i += word.length; matched = true; break;
          }
        }
        if (matched) continue;
        var key = matchVar(str, i, ctx.keys);
        if (key && ctx.vars[key].date !== undefined) {
          items.push({ k: 'date', d: new Date(ctx.vars[key].date) });
          used = true;
          span(i, i + key.length, 'var'); i += key.length; continue;
        }
        return null;
      }
      return null;
    }

    if (!items.length || items[0].k === 'op') return null;
    var acc = items[0];
    for (var p = 1; p < items.length; p += 2) {
      var op = items[p], rhs = items[p + 1];
      if (!op || op.k !== 'op' || !rhs || rhs.k === 'op') return null;
      var sign = op.v === '+' ? 1 : -1;
      if (acc.k === 'date' && rhs.k === 'dur') {
        acc = { k: 'date', d: new Date(addMonths(acc.d, sign * rhs.months).getTime()) };
        acc.d.setDate(acc.d.getDate() + sign * rhs.days);
      } else if (acc.k === 'dur' && rhs.k === 'date' && sign === 1) {
        var d2 = addMonths(rhs.d, acc.months);
        d2.setDate(d2.getDate() + acc.days);
        acc = { k: 'date', d: d2 };
      } else if (acc.k === 'date' && rhs.k === 'date' && sign === -1) {
        acc = { k: 'dur', days: Math.round((midnight(acc.d) - midnight(rhs.d)) / 86400000), months: 0, diff: true };
      } else if (acc.k === 'dur' && rhs.k === 'dur') {
        acc = { k: 'dur', days: acc.days + sign * rhs.days, months: acc.months + sign * rhs.months };
      } else return null;
    }
    if (items.length % 2 === 0) return null;

    var r;
    if (acc.k === 'date') {
      var dd = midnight(acc.d);
      r = { date: dd.getTime(), str: fmtDate(dd), short: fmtShort(dd) };
    } else if (!acc.months) {
      r = { v: acc.days, u: 'gün', pct: false };
    } else {
      r = { v: undefined, u: null, str: durText(acc) };
    }
    return { r: r, spans: spans, used: used };
  }

  /* ---------- Valyuta çevirmə ---------- */
  function rateToAzn(u, ctx) {
    var c = canonUnit(u);
    if (c === 'azn') return 1;
    var r = ctx.rates[c];
    return (typeof r === 'number' && r > 0) ? r : null;
  }

  function evalConvert(str, base, ctx) {
    var m = CONV_RE.exec(str);
    if (!m) return null;
    var target = m[2].replace(/\.$/, '');
    if (!UNIT_ALIAS[lower(target)]) return null;
    var leftStr = m[1];
    var left = evalNumeric(leftStr, base, ctx);
    if (!left || !left.r.u || left.r.pct) return null;
    var r1 = rateToAzn(left.r.u, ctx), r2 = rateToAzn(target, ctx);
    if (!r1 || !r2) return null;
    var spans = left.spans.slice();
    var tStart = str.length - str.replace(/\s+$/, '').length;      // sondakı boşluqlar
    var tEnd = str.length - tStart;
    var tBegin = tEnd - m[2].length;
    var kwBegin = leftStr.length;
    while (kwBegin < tBegin && /\s/.test(str.charAt(kwBegin))) kwBegin++;
    var kwEnd = tBegin;
    while (kwEnd > kwBegin && /\s/.test(str.charAt(kwEnd - 1))) kwEnd--;
    if (kwEnd > kwBegin) spans.push({ s: base + kwBegin, e: base + kwEnd, c: 'op' });
    spans.push({ s: base + tBegin, e: base + tEnd, c: 'unit' });
    return { r: { v: left.r.v * r1 / r2, u: target, pct: false }, spans: spans, used: left.used };
  }

  /* ifadəni hesabla: { r, spans:[], used:bool } | null  (əvvəl çevirmə, sonra tarix, sonra rəqəm) */
  function evalExpr(str, base, ctx) {
    if (!/\S/.test(str)) return null;
    return evalConvert(str, base, ctx) || evalDate(str, base, ctx) || evalNumeric(str, base, ctx);
  }

  /* ---------- "ad = ifadə" bölmələri ---------- */
  function splitSegments(body) {
    // vergül + boşluq + hərf  → yeni təyin (ondalık vergül "1,5" toxunulmaz qalır)
    var segs = [];
    var re = /;|,(?=\s+[\p{L}_])/gu;
    var last = 0, m;
    while ((m = re.exec(body))) {
      segs.push({ s: last, e: m.index });
      last = m.index + 1;
    }
    segs.push({ s: last, e: body.length });
    return segs;
  }

  function parseDefs(body) {
    if (body.indexOf('=') === -1) return null;
    function tryParts(parts) {
      var defs = [];
      for (var i = 0; i < parts.length; i++) {
        var seg = body.slice(parts[i].s, parts[i].e);
        var eq = seg.indexOf('=');
        if (eq === -1) return null;
        var left = seg.slice(0, eq);
        var right = seg.slice(eq + 1);
        var name = left.trim();
        if (!name || !NAME_RE.test(name) || !/\S/.test(right)) return null;
        var nameStart = parts[i].s + left.indexOf(name);
        defs.push({
          name: name.replace(/\s+/g, ' '),
          key: normName(name),
          nameStart: nameStart,
          nameEnd: nameStart + name.length,
          rhsStart: parts[i].s + eq + 1,
          rhsEnd: parts[i].e
        });
      }
      return defs;
    }
    var split = splitSegments(body);
    var defs = split.length > 1 ? tryParts(split) : null;
    if (!defs) defs = tryParts([{ s: 0, e: body.length }]);
    return defs;
  }

  /* ---------- Adi sözün "bu sözdən yalnız vurğula" versiyası ---------- */
  function highlightVars(line, keys) {
    var spans = [];
    var i = 0;
    while (i < line.length) {
      var key = isAlnum(line.charAt(i)) ? matchVar(line, i, keys) : null;
      if (key) { spans.push({ s: i, e: i + key.length, c: 'var' }); i += key.length; }
      else i++;
    }
    return spans;
  }

  function sortKeys(vars) {
    return Object.keys(vars).sort(function (a, b) { return b.length - a.length; });
  }

  /* ==================================================================
     ƏSAS: bütün notu analiz et
     analyze(text, { rates:{usd:1.7,...}, today: Date })
     qaytarır: { lines:[{text, spans, result, soft, kind, checkbox}], names:[...] }
     ================================================================== */
  var CHECK_RE = /^[☐☑] ?/;

  function normResult(r) {
    if (r.date !== undefined) return { date: r.date, str: r.str, short: r.short };
    if (r.str) return { v: r.v, u: r.u, str: r.str };
    if (r.pct) return { v: r.v / 100, u: null };
    return { v: r.v, u: r.u };
  }
  function isNum(x) { return x && typeof x.v === 'number' && isFinite(x.v); }

  function analyze(text, opts) {
    opts = opts || {};
    var rawLines = String(text || '').split('\n');
    var vars = {};
    var rates = {};
    Object.keys(opts.rates || {}).forEach(function (k) { rates[k] = opts.rates[k]; });
    var ctx = { vars: vars, keys: [], rates: rates, today: midnight(opts.today || new Date()) };
    var blockVals = [];
    var out = [];
    var allNames = {};

    function stripCheck(line) { return line.replace(CHECK_RE, ''); }

    // Əvvəlcədən bütün təyin olunan adları topla (avtotamamlama üçün)
    rawLines.forEach(function (raw) {
      var body = stripCheck(raw).replace(/\s+$/, '');
      if (/=$/.test(body)) body = body.slice(0, -1);
      var d = parseDefs(body);
      if (d) d.forEach(function (x) { allNames[x.key] = x.name; });
    });

    rawLines.forEach(function (rawLine) {
      var cbm = CHECK_RE.exec(rawLine);
      var pre = cbm ? cbm[0].length : 0;
      var line = rawLine.slice(pre);
      var info = { text: rawLine, spans: [], result: null, soft: false, kind: 'text', checkbox: cbm ? cbm[0].charAt(0) : null };

      function finish() {
        if (pre) info.spans = info.spans.map(function (sp) { return { s: sp.s + pre, e: sp.e + pre, c: sp.c }; });
        out.push(info);
      }

      var trimmedEnd = line.replace(/\s+$/, '');
      var endsEq = /=$/.test(trimmedEnd);
      var body = endsEq ? trimmedEnd.slice(0, -1) : line;

      if (!/\S/.test(line)) {
        if (!pre) blockVals = [];
        finish();
        return;
      }

      /* 0) məzənnə sətri:  1 eur = 2 manat */
      var rm = RATE_RE.exec(line);
      if (rm && UNIT_ALIAS[lower(rm[1])] && UNIT_ALIAS[lower(rm[3])]) {
        var from = canonUnit(rm[1]), to = canonUnit(rm[3]);
        var num = parseFloat(rm[2].replace(',', '.'));
        var okRate = false;
        if (num > 0 && from !== to) {
          if (to === 'azn') { rates[from] = num; okRate = true; }
          else if (from === 'azn') { rates[to] = 1 / num; okRate = true; }
          else if (rates[to]) { rates[from] = num * rates[to]; okRate = true; }
        }
        if (okRate) {
          info.kind = 'rate';
          var lead0 = line.search(/\S/);
          info.spans = [{ s: lead0, e: lead0 + trimmedEnd.length - lead0, c: 'kw' }];
          finish();
          return;
        }
      }

      /* 1) təyin(lər)? */
      var defs = parseDefs(body);
      if (defs) {
        var temp = {};
        Object.keys(vars).forEach(function (k) { temp[k] = vars[k]; });
        var tctx = { vars: temp, keys: sortKeys(temp), rates: rates, today: ctx.today };
        var spans = [];
        var ok = true;
        var contrib = [];
        var lastRes = null, lastSimple = false;

        for (var i = 0; i < defs.length; i++) {
          var d = defs[i];
          var rhs = body.slice(d.rhsStart, d.rhsEnd);
          var ev = evalExpr(rhs, d.rhsStart, tctx);
          if (!ev) { ok = false; break; }
          var rv = normResult(ev.r);
          if (rv.date !== undefined) temp[d.key] = { name: d.name, date: rv.date };
          else if (isNum(rv)) temp[d.key] = { name: d.name, v: rv.v, u: rv.u };
          else temp[d.key] = { name: d.name, str: rv.str };
          tctx.keys = sortKeys(temp);
          spans.push({ s: d.nameStart, e: d.nameEnd, c: 'def' });
          spans = spans.concat(ev.spans);
          if (!ev.used && isNum(rv) && !rv.str) contrib.push({ v: rv.v, u: rv.u });
          lastRes = rv;
          lastSimple = ev.spans.every(function (sp) { return sp.c === 'num' || sp.c === 'unit'; }) &&
                       ev.spans.filter(function (sp) { return sp.c === 'num'; }).length === 1;
        }

        if (ok) {
          Object.keys(temp).forEach(function (k) { vars[k] = temp[k]; });
          ctx.keys = sortKeys(vars);
          info.kind = 'def';
          info.spans = spans;
          contrib.forEach(function (c) { blockVals.push(c); });
          if (endsEq) { info.result = lastRes; }
          else if (!lastSimple) { info.result = lastRes; info.soft = true; }
          finish();
          return;
        }
      }

      /* 2) "=" ilə bitən hesab sətri */
      if (endsEq) {
        var exprText = body;
        var trimmed = exprText.trim();
        var nk = normName(trimmed);

        // cəm = / yekun =   (əgər belə adlı dəyişən yoxdursa)
        if (SUM_WORDS.indexOf(nk) !== -1 && !vars[nk]) {
          var sum = 0, unit = null, count = 0;
          blockVals.forEach(function (bv) {
            sum += bv.v;
            unit = mergeUnit({ u: unit }, bv);
            count++;
          });
          info.kind = 'sum';
          var lead = exprText.indexOf(trimmed.charAt(0));
          info.spans = [{ s: lead, e: lead + trimmed.length, c: 'kw' }];
          if (count > 0) info.result = { v: sum, u: unit };
          blockVals = [];
          finish();
          return;
        }

        var ev2 = evalExpr(exprText, 0, ctx);
        if (ev2) {
          info.kind = 'calc';
          info.spans = ev2.spans;
          info.result = normResult(ev2.r);
          if (!ev2.used && isNum(info.result) && !info.result.str) blockVals.push({ v: info.result.v, u: info.result.u });
          finish();
          return;
        }
      }

      /* 3) adi mətn — yalnız tanınan dəyişənləri vurğula */
      info.spans = highlightVars(line, ctx.keys);
      finish();
    });

    var names = Object.keys(allNames).map(function (k) { return allNames[k]; });
    return { lines: out, names: names };
  }

  /* ---------- Rəqəm formatı ----------
     mode 'trunc' (defolt): 1.9999999999 → 1.99   (kəsir, yuvarlaqlamır)
     mode 'round'         : 1.9999999999 → 2
     Float səhvləri (0.1+0.2) əvvəlcə təmizlənir.
     group=false → minlik ayırıcısız (kopyalama üçün) */
  function formatNumber(v, mode, group) {
    if (!isFinite(v)) return '';
    v = Number(v.toPrecision(12));
    var neg = v < 0;
    var a = Math.abs(v);
    if (a >= 1e15) return String(v);
    var s;
    if (mode === 'round') {
      s = (Math.round((a + 1e-9) * 100) / 100).toFixed(2);
    } else {
      var f = a.toFixed(10);
      s = f.slice(0, f.indexOf('.') + 3);
    }
    if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (s === '0') neg = false;
    var parts = s.split('.');
    if (group !== false) parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
    return (neg ? '-' : '') + parts.join('.');
  }

  function formatResult(res, mode) {
    if (!res) return '';
    if (res.str) return res.str;
    var num = formatNumber(res.v, mode);
    if (!num) return '';
    if (res.u) {
      // $ € £ əvvəldə ($12), ₼ və söz vahidləri sonda (12 ₼, 12 manat)
      if (res.u.length === 1 && '$€£'.indexOf(res.u) !== -1) return res.u + num;
      return num + ' ' + res.u;
    }
    return num;
  }

  // Nəticəyə toxunanda kopyalanan mətn: vahidsiz və ayırıcısız rəqəm (tarix isə olduğu kimi)
  function copyText(res, mode) {
    if (!res) return '';
    if (res.short) return res.short;                       // tarix: 29.12.2026
    if (res.str && typeof res.v !== 'number') return res.str;
    return formatNumber(res.v, mode, false);
  }

  return {
    analyze: analyze,
    formatNumber: formatNumber,
    formatResult: formatResult,
    copyText: copyText,
    normName: normName,
    lower: lower
  };
});
