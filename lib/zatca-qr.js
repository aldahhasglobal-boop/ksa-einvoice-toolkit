/* ART OF INTELLIGENCE - Saudi e-invoice QR reader (TLV, Base64).
   Reads what is inside the QR of a ZATCA e-invoice and checks the visible fields.
   It does NOT verify the cryptographic signature and is not an official ZATCA validator.
   Runs entirely in the visitor's browser: the text or image never leaves the device.
   Field list: ZATCA E-Invoicing Simplified Guideline (QR contents), zatca.gov.sa.
   Original work of ART OF INTELLIGENCE, 2026. */
(function (root) {
  'use strict';

  var TAGS = {
    1: { ar: 'اسم البائع', text: true },
    2: { ar: 'الرقم الضريبي للبائع', text: true },
    3: { ar: 'تاريخ ووقت إصدار الفاتورة', text: true },
    4: { ar: 'إجمالي الفاتورة شاملًا الضريبة', text: true },
    5: { ar: 'إجمالي ضريبة القيمة المضافة', text: true },
    6: { ar: 'بصمة الفاتورة (Hash)', text: true },
    7: { ar: 'التوقيع الرقمي (ECDSA)', text: false },
    8: { ar: 'المفتاح العام للتوقيع', text: false },
    9: { ar: 'توقيع الهيئة على الختم التشفيري', text: false }
  };

  function b64ToBytes(input) {
    var s = String(input || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!s) { throw new Error('empty'); }
    if (!/^[A-Za-z0-9+/]+=*$/.test(s)) { throw new Error('not-base64'); }
    while (s.length % 4) { s += '='; }
    var bin;
    if (typeof atob === 'function') { bin = atob(s); } else { bin = Buffer.from(s, 'base64').toString('binary'); }
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { out[i] = bin.charCodeAt(i); }
    return out;
  }

  function hexToBytes(input) {
    var s = String(input || '').replace(/\s+/g, '');
    if (!/^([0-9a-fA-F]{2})+$/.test(s)) { throw new Error('not-hex'); }
    var out = new Uint8Array(s.length / 2);
    for (var i = 0; i < out.length; i++) { out[i] = parseInt(s.substr(i * 2, 2), 16); }
    return out;
  }

  function utf8(bytes) {
    if (typeof TextDecoder !== 'undefined') { return new TextDecoder('utf-8').decode(bytes); }
    return Buffer.from(bytes).toString('utf8');
  }

  function toHex(bytes, max) {
    var n = Math.min(bytes.length, max || bytes.length);
    var h = [];
    for (var i = 0; i < n; i++) { h.push(('0' + bytes[i].toString(16)).slice(-2)); }
    return h.join('') + (bytes.length > n ? '…' : '');
  }

  /* mode 'short': 1-byte length (ZATCA spec). mode 'ber': lengths >= 0x80 use the BER long form. */
  function parseTLV(bytes, mode) {
    var i = 0;
    var items = [];
    while (i < bytes.length) {
      if (i + 2 > bytes.length) { throw new Error('truncated'); }
      var tag = bytes[i];
      var len = bytes[i + 1];
      i += 2;
      if (mode === 'ber' && (len & 0x80)) {
        var n = len & 0x7f;
        if (n < 1 || n > 2 || i + n > bytes.length) { throw new Error('bad-length'); }
        len = 0;
        for (var k = 0; k < n; k++) { len = (len << 8) | bytes[i + k]; }
        i += n;
      }
      if (i + len > bytes.length) { throw new Error('truncated'); }
      items.push({ tag: tag, value: bytes.slice(i, i + len) });
      i += len;
    }
    return items;
  }

  function plausible(items) {
    if (!items.length) { return false; }
    var last = 0;
    for (var j = 0; j < items.length; j++) {
      var t = items[j].tag;
      if (t < 1 || t > 9 || t <= last) { return false; }
      last = t;
    }
    return items[0].tag === 1;
  }

  function decode(text) {
    var raw = String(text || '').trim();
    var candidates = [];
    try { candidates.push(b64ToBytes(raw)); } catch (e) { /* not base64 */ }
    try { candidates.push(hexToBytes(raw)); } catch (e2) { /* not hex */ }
    if (!candidates.length) {
      return { ok: false, error: 'النص ليس بصيغة Base64 التي تستخدمها فواتير الهيئة. انسخ محتوى رمز QR كما هو دون تعديل.' };
    }
    var items = null;
    var modes = ['short', 'ber'];
    for (var c = 0; c < candidates.length && !items; c++) {
      for (var m = 0; m < modes.length && !items; m++) {
        try {
          var p = parseTLV(candidates[c], modes[m]);
          if (plausible(p)) { items = p; }
        } catch (e3) { /* try next */ }
      }
    }
    if (!items) {
      return { ok: false, error: 'تعذّرت قراءة الحقول: المحتوى لا يطابق ترتيب حقول رمز QR في الفاتورة الإلكترونية السعودية (Tag-Length-Value).' };
    }
    var fields = {};
    items.forEach(function (it) {
      var meta = TAGS[it.tag];
      fields[it.tag] = {
        tag: it.tag,
        label: meta.ar,
        bytes: it.value.length,
        text: meta.text ? utf8(it.value) : null,
        hex: meta.text ? null : toHex(it.value, 24)
      };
    });
    return { ok: true, fields: fields, tags: items.map(function (x) { return x.tag; }) };
  }

  function check(decoded, now) {
    now = now || new Date();
    var f = decoded.fields;
    var out = [];
    function add(level, msg) { out.push({ level: level, msg: msg }); }
    [1, 2, 3, 4, 5].forEach(function (t) {
      if (!f[t] || !f[t].text) { add('bad', 'الحقل الإلزامي «' + TAGS[t].ar + '» غير موجود.'); }
    });
    if (f[2] && f[2].text) {
      if (/^3\d{13}3$/.test(f[2].text)) { add('ok', 'الرقم الضريبي من 15 رقمًا ويبدأ وينتهي بالرقم 3، كما هو شكل أرقام ضريبة القيمة المضافة في المملكة.'); }
      else { add('bad', 'الرقم الضريبي «' + f[2].text + '» لا يطابق الشكل المعتاد (15 رقمًا تبدأ وتنتهي بالرقم 3).'); }
    }
    if (f[3] && f[3].text) {
      var d = new Date(f[3].text);
      if (isNaN(d.getTime())) { add('bad', 'تاريخ الإصدار «' + f[3].text + '» ليس بصيغة تاريخ ووقت مفهومة (ISO 8601).'); }
      else if (d.getTime() > now.getTime() + 86400000) { add('warn', 'تاريخ الإصدار في المستقبل: راجع ساعة النظام الذي أصدر الفاتورة.'); }
      else { add('ok', 'تاريخ ووقت الإصدار مقروء: ' + f[3].text); }
    }
    var total = f[4] && f[4].text ? parseFloat(f[4].text) : NaN;
    var vat = f[5] && f[5].text ? parseFloat(f[5].text) : NaN;
    if (f[4] && isNaN(total)) { add('bad', 'إجمالي الفاتورة ليس رقمًا: «' + f[4].text + '».'); }
    if (f[5] && isNaN(vat)) { add('bad', 'إجمالي الضريبة ليس رقمًا: «' + f[5].text + '».'); }
    if (!isNaN(total) && !isNaN(vat)) {
      if (vat > total) { add('bad', 'مبلغ الضريبة أكبر من إجمالي الفاتورة.'); }
      else {
        var expected = total * 15 / 115;
        if (Math.abs(expected - vat) <= 0.05) { add('ok', 'الضريبة تساوي 15% من المبلغ قبل الضريبة (الفرق أقل من 5 هللات).'); }
        else { add('warn', 'الضريبة لا تساوي 15% من المبلغ قبل الضريبة (المتوقع نحو ' + expected.toFixed(2) + '). هذا طبيعي إن كانت في الفاتورة بنود معفاة أو خاضعة لنسبة صفر، وإلا فراجع الحساب.'); }
      }
    }
    var hasP2 = f[6] && f[7] && f[8];
    if (hasP2) {
      add('ok', 'رمز QR بصيغة المرحلة الثانية (الربط والتكامل): فيه البصمة والتوقيع والمفتاح العام.');
      if (f[9]) { add('info', 'وجود الحقل 9 (توقيع الهيئة على الختم) يدل غالبًا على فاتورة ضريبية مبسطة (للأفراد).'); }
    } else if (f[6] || f[7] || f[8] || f[9]) {
      add('warn', 'بعض حقول المرحلة الثانية موجود وبعضها ناقص (6 و7 و8): راجع إعدادات الربط في نظام الفوترة.');
    } else {
      add('warn', 'رمز QR بصيغة المرحلة الأولى فقط (5 حقول). يكفي قبل موعد ربط منشأتك، ولا يكفي بعده: فواتير المرحلة الثانية تحمل البصمة والتوقيع.');
    }
    add('info', 'هذه الأداة تقرأ الحقول وتفحص شكلها فقط، ولا تتحقق من صحة التوقيع التشفيري ولا من قبول الهيئة للفاتورة.');
    return out;
  }

  function sample() {
    function tlv(tag, str) {
      var b = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str) : Uint8Array.from(Buffer.from(str, 'utf8'));
      var out = new Uint8Array(b.length + 2);
      out[0] = tag; out[1] = b.length; out.set(b, 2);
      return out;
    }
    var parts = [tlv(1, 'مؤسسة مثال التجارية'), tlv(2, '300000000000003'), tlv(3, '2026-12-17T10:30:00Z'), tlv(4, '115.00'), tlv(5, '15.00')];
    var len = parts.reduce(function (a, p) { return a + p.length; }, 0);
    var all = new Uint8Array(len);
    var o = 0;
    parts.forEach(function (p) { all.set(p, o); o += p.length; });
    var bin = '';
    for (var i = 0; i < all.length; i++) { bin += String.fromCharCode(all[i]); }
    return typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  function render(text) {
    var out = document.getElementById('qr-result');
    out.innerHTML = '';
    out.hidden = false;
    var d = decode(text);
    if (!d.ok) {
      var bad = el('div', 'aoi-alert aoi-bad');
      bad.appendChild(el('p', null, d.error));
      out.appendChild(bad);
      return;
    }
    var table = el('table', 'aoi-table');
    var thead = el('thead');
    var hr = el('tr');
    ['الحقل', 'القيمة'].forEach(function (h) { hr.appendChild(el('th', null, h)); });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tb = el('tbody');
    d.tags.forEach(function (t) {
      var fl = d.fields[t];
      var tr = el('tr');
      tr.appendChild(el('td', null, t + ' · ' + fl.label));
      var v = fl.text !== null ? fl.text : (fl.bytes + ' بايت · ' + fl.hex);
      var td = el('td', 'aoi-mono', v);
      td.setAttribute('dir', 'auto');
      tr.appendChild(td);
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    out.appendChild(table);
    var checks = check(d, new Date());
    var ul = el('ul', 'aoi-checks');
    checks.forEach(function (c) { ul.appendChild(el('li', 'aoi-check-' + c.level, c.msg)); });
    out.appendChild(ul);
    var next = document.getElementById('qr-next');
    if (next) { next.hidden = false; }
  }

  function bind() {
    var form = document.getElementById('qr-form');
    if (!form) { return; }
    var ta = document.getElementById('qr-text');
    form.addEventListener('submit', function (ev) { ev.preventDefault(); render(ta.value); });
    var sampleBtn = document.getElementById('qr-sample');
    if (sampleBtn) { sampleBtn.addEventListener('click', function () { ta.value = sample(); render(ta.value); }); }
    var file = document.getElementById('qr-image');
    var note = document.getElementById('qr-image-note');
    if (file) {
      if (!('BarcodeDetector' in window)) {
        file.disabled = true;
        if (note) { note.textContent = 'متصفحك لا يدعم قراءة الصور هنا. افتح الصفحة من Chrome على أندرويد أو ماك، أو اقرأ الرمز بكاميرا جوالك وانسخ النص والصقه في الخانة.'; }
      } else {
        file.addEventListener('change', function () {
          var f = file.files && file.files[0];
          if (!f) { return; }
          var det;
          try { det = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {
            if (note) { note.textContent = 'تعذّر تشغيل قارئ الرموز في هذا المتصفح. الصق النص بدلًا من ذلك.'; }
            return;
          }
          createImageBitmap(f).then(function (bmp) { return det.detect(bmp); }).then(function (codes) {
            if (!codes || !codes.length) {
              if (note) { note.textContent = 'لم يُعثر على رمز QR في الصورة. جرّب صورة أوضح تقترب من الرمز.'; }
              return;
            }
            ta.value = codes[0].rawValue;
            if (note) { note.textContent = 'قُرئ الرمز من الصورة على جهازك.'; }
            render(ta.value);
          }).catch(function () {
            if (note) { note.textContent = 'تعذّرت قراءة الصورة. الصق النص بدلًا من ذلك.'; }
          });
        });
      }
    }
  }

  var api = { decode: decode, check: check, parseTLV: parseTLV, b64ToBytes: b64ToBytes, sample: sample, TAGS: TAGS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') {
    window.AOIQr = api;
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', bind); } else { bind(); }
  }
})(this);
