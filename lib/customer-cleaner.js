/* ART OF INTELLIGENCE - customer list cleaner for an accounting / e-invoicing import.
   Reads a CSV file or a range pasted from Excel, normalises Saudi mobile numbers, VAT and CR numbers,
   removes duplicates and returns a clean UTF-8 CSV plus a list of rows that need a human look.
   Runs entirely in the visitor's browser: the file never leaves the device.
   Original work of ART OF INTELLIGENCE, 2026. */
(function (root) {
  'use strict';

  var COLS = [
    { key: 'business', ar: 'الاسم التجاري', hints: ['الاسم التجاري', 'اسم المنشأة', 'اسم الشركة', 'المنشأة', 'الشركة', 'business', 'company', 'organization', 'organisation'] },
    { key: 'name', ar: 'اسم العميل', hints: ['اسم العميل', 'العميل', 'الاسم', 'اسم', 'name', 'client', 'customer', 'contact'] },
    { key: 'mobile', ar: 'الجوال', hints: ['الجوال', 'جوال', 'الهاتف', 'هاتف', 'mobile', 'phone', 'tel', 'whatsapp', 'واتساب'] },
    { key: 'email', ar: 'البريد الإلكتروني', hints: ['البريد', 'ايميل', 'إيميل', 'email', 'e-mail', 'mail'] },
    { key: 'vat', ar: 'الرقم الضريبي', hints: ['الرقم الضريبي', 'ضريبي', 'ضريبة', 'vat', 'tax'] },
    { key: 'cr', ar: 'السجل التجاري', hints: ['السجل التجاري', 'السجل', 'سجل', 'الرقم الموحد', 'cr', 'commercial'] },
    { key: 'city', ar: 'المدينة', hints: ['المدينة', 'مدينة', 'city'] },
    { key: 'address', ar: 'العنوان', hints: ['العنوان', 'عنوان', 'الحي', 'address', 'street'] }
  ];

  function toLatinDigits(s) {
    return String(s == null ? '' : s).replace(/[٠-٩]/g, function (ch) { return String(ch.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (ch) { return String(ch.charCodeAt(0) - 0x06F0); });
  }

  function clean(s) {
    return String(s == null ? '' : s).replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  }

  function detectDelimiter(text) {
    var first = text.split(/\r?\n/)[0] || '';
    var best = ',', n = -1;
    [',', ';', '\t', '،'].forEach(function (d) {
      var c = first.split(d).length - 1;
      if (c > n) { n = c; best = d; }
    });
    return best;
  }

  /* RFC 4180 style: quotes, doubled quotes, newlines inside quotes. */
  function parseCSV(text, delim) {
    text = String(text || '').replace(/^\ufeff/, '');
    delim = delim || detectDelimiter(text);
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else { q = false; }
        } else { cell += ch; }
      } else if (ch === '"') { q = true; }
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') { i++; }
        row.push(cell); cell = '';
        if (row.some(function (c) { return clean(c) !== ''; })) { rows.push(row); }
        row = [];
      } else { cell += ch; }
    }
    row.push(cell);
    if (row.some(function (c) { return clean(c) !== ''; })) { rows.push(row); }
    return rows;
  }

  function mapHeader(header) {
    var used = {};
    var map = {};
    COLS.forEach(function (col) {
      for (var h = 0; h < col.hints.length && map[col.key] === undefined; h++) {
        var hint = col.hints[h].toLowerCase();
        for (var i = 0; i < header.length; i++) {
          if (used[i]) { continue; }
          var cell = clean(header[i]).toLowerCase();
          if (!cell) { continue; }
          var hit = hint.length <= 3
            ? cell.split(/[^a-z\u0600-\u06ff]+/).indexOf(hint) >= 0
            : (cell === hint || cell.indexOf(hint) >= 0);
          if (hit) { map[col.key] = i; used[i] = true; break; }
        }
      }
    });
    return map;
  }

  function normMobile(s) {
    var raw = clean(toLatinDigits(s));
    if (!raw) { return { value: '', issue: null }; }
    var d = raw.replace(/[^\d+]/g, '');
    var digits = d.replace(/\D/g, '');
    var m;
    if ((m = digits.match(/^(?:00)?9665(\d{8})$/))) { return { value: '+9665' + m[1], issue: null }; }
    if ((m = digits.match(/^05(\d{8})$/))) { return { value: '+9665' + m[1], issue: null }; }
    if ((m = digits.match(/^5(\d{8})$/))) { return { value: '+9665' + m[1], issue: null }; }
    if (/^(?:00966|966|0)1\d{7,8}$/.test(digits)) { return { value: raw, issue: 'رقم أرضي: تُرك كما هو' }; }
    if (d.charAt(0) === '+' || /^00/.test(digits)) { return { value: raw, issue: 'رقم دولي غير سعودي: تُرك كما هو' }; }
    return { value: raw, issue: 'رقم جوال غير مكتمل أو غير مفهوم' };
  }

  function normVat(s) {
    var d = clean(toLatinDigits(s)).replace(/\D/g, '');
    if (!d) { return { value: '', issue: null }; }
    if (/^3\d{13}3$/.test(d)) { return { value: d, issue: null }; }
    return { value: d, issue: 'الرقم الضريبي ليس 15 رقمًا يبدأ وينتهي بالرقم 3' };
  }

  function normCr(s) {
    var d = clean(toLatinDigits(s)).replace(/\D/g, '');
    if (!d) { return { value: '', issue: null }; }
    if (/^\d{10}$/.test(d)) { return { value: d, issue: null }; }
    return { value: d, issue: 'رقم السجل/الرقم الموحد ليس 10 أرقام' };
  }

  function normEmail(s) {
    var e = clean(s).toLowerCase().replace(/\s/g, '');
    if (!e) { return { value: '', issue: null }; }
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) { return { value: e, issue: null }; }
    return { value: e, issue: 'بريد إلكتروني غير صالح الشكل' };
  }

  function process(text, opts) {
    opts = opts || {};
    var rows = parseCSV(text, opts.delimiter);
    if (rows.length < 2) { return { ok: false, error: 'الملف يحتاج صف عناوين وصفًا واحدًا من البيانات على الأقل.' }; }
    var header = rows[0];
    var map = mapHeader(header);
    if (map.name === undefined && map.business === undefined) {
      return { ok: false, error: 'لم نجد عمود الاسم. اجعل الصف الأول عناوين الأعمدة (مثل: الاسم، الجوال، البريد، الرقم الضريبي).', header: header };
    }
    var out = [], issues = [], seen = {}, dups = 0;
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var get = function (k) { return map[k] === undefined ? '' : row[map[k]]; };
      var rec = {
        business: clean(get('business')),
        name: clean(get('name')),
        city: clean(get('city')),
        address: clean(get('address'))
      };
      var mob = normMobile(get('mobile')), vat = normVat(get('vat')), cr = normCr(get('cr')), em = normEmail(get('email'));
      rec.mobile = mob.value; rec.vat = vat.value; rec.cr = cr.value; rec.email = em.value;
      var rowIssues = [mob.issue, vat.issue, cr.issue, em.issue].filter(Boolean);
      if (!rec.name && !rec.business) { rowIssues.push('صف بلا اسم'); }
      var key = rec.vat ? 'v:' + rec.vat : (rec.mobile ? 'm:' + rec.mobile : (rec.email ? 'e:' + rec.email : 'n:' + (rec.business + '|' + rec.name).toLowerCase()));
      if (seen[key]) { dups++; issues.push({ line: r + 1, name: rec.business || rec.name, issues: ['مكرر مع السطر ' + seen[key] + ': حُذف من الملف النظيف'] }); continue; }
      seen[key] = r + 1;
      if (rowIssues.length) { issues.push({ line: r + 1, name: rec.business || rec.name, issues: rowIssues }); }
      out.push(rec);
    }
    return { ok: true, records: out, issues: issues, duplicates: dups, inputRows: rows.length - 1,
             mapped: COLS.filter(function (c) { return map[c.key] !== undefined; }).map(function (c) { return { key: c.key, ar: c.ar, from: clean(header[map[c.key]]) }; }) };
  }

  function csvCell(v) {
    v = String(v == null ? '' : v);
    if (/^[=@\t\r]/.test(v) || /^[+\-](?![\d\s]+$)/.test(v)) { v = "'" + v; }
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function toCSV(records) {
    var lines = [COLS.map(function (c) { return csvCell(c.ar); }).join(',')];
    records.forEach(function (rec) { lines.push(COLS.map(function (c) { return csvCell(rec[c.key]); }).join(',')); });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  function issuesCSV(issues) {
    var lines = [['السطر في ملفك', 'الاسم', 'الملاحظة'].join(',')];
    issues.forEach(function (it) { lines.push([it.line, csvCell(it.name), csvCell(it.issues.join(' | '))].join(',')); });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  function downloadLink(text, filename, label) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var a = el('a', 'btn btn-primary', label);
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    return a;
  }

  function show(res) {
    var out = document.getElementById('cc-result');
    out.innerHTML = '';
    out.hidden = false;
    if (!res.ok) {
      var bad = el('div', 'aoi-alert aoi-bad');
      bad.appendChild(el('p', null, res.error));
      out.appendChild(bad);
      return;
    }
    var sum = el('div', 'aoi-alert ' + (res.issues.length ? 'aoi-warn' : 'aoi-ok'));
    var review = res.issues.filter(function (i) { return i.issues[0].indexOf('مكرر') !== 0; }).length;
    sum.appendChild(el('p', 'aoi-alert-title', 'الصفوف المقروءة: ' + res.inputRows + ' · في الملف النظيف: ' + res.records.length
      + ' · مكررات حُذفت: ' + res.duplicates + ' · تحتاج مراجعة: ' + review));
    out.appendChild(sum);
    var mapped = el('p', 'aoi-small', 'الأعمدة التي تعرّفنا عليها: ' + res.mapped.map(function (m) { return m.ar + ' ← «' + m.from + '»'; }).join('، '));
    out.appendChild(mapped);
    var actions = el('div', 'aoi-actions');
    actions.appendChild(downloadLink(toCSV(res.records), 'customers-clean.csv', 'نزّل الملف النظيف (CSV)'));
    if (res.issues.length) {
      var b = downloadLink(issuesCSV(res.issues), 'customers-review.csv', 'نزّل قائمة المراجعة');
      b.className = 'btn btn-ghost';
      actions.appendChild(b);
    }
    out.appendChild(actions);
    if (res.issues.length) {
      var table = el('table', 'aoi-table');
      var thead = el('thead'), hr = el('tr');
      ['السطر', 'الاسم', 'الملاحظة'].forEach(function (h) { hr.appendChild(el('th', null, h)); });
      thead.appendChild(hr); table.appendChild(thead);
      var tb = el('tbody');
      res.issues.slice(0, 50).forEach(function (it) {
        var tr = el('tr');
        tr.appendChild(el('td', null, String(it.line)));
        tr.appendChild(el('td', null, it.name || '—'));
        tr.appendChild(el('td', null, it.issues.join(' · ')));
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      out.appendChild(table);
      if (res.issues.length > 50) { out.appendChild(el('p', 'aoi-small', 'تُعرض أول 50 ملاحظة؛ القائمة كاملة في ملف المراجعة.')); }
    }
    var next = document.getElementById('cc-next');
    if (next) { next.hidden = false; }
  }

  function bind() {
    var form = document.getElementById('cc-form');
    if (!form) { return; }
    var file = document.getElementById('cc-file');
    var ta = document.getElementById('cc-text');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = file && file.files && file.files[0];
      if (f) {
        var reader = new FileReader();
        reader.onload = function () { show(process(String(reader.result))); };
        reader.onerror = function () { show({ ok: false, error: 'تعذّرت قراءة الملف. احفظه من Excel بصيغة «CSV UTF-8» ثم أعد المحاولة.' }); };
        reader.readAsText(f, 'utf-8');
      } else if (ta && ta.value.trim()) {
        show(process(ta.value));
      } else {
        show({ ok: false, error: 'اختر ملف CSV أو الصق الجدول من Excel في الخانة.' });
      }
    });
  }

  var api = { process: process, parseCSV: parseCSV, normMobile: normMobile, normVat: normVat, normCr: normCr, normEmail: normEmail, toCSV: toCSV, mapHeader: mapHeader };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') {
    window.AOIClean = api;
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', bind); } else { bind(); }
  }
})(this);
