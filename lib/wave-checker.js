/* ART OF INTELLIGENCE - ZATCA Phase 2 (integration) wave checker.
   Runs entirely in the visitor's browser: nothing typed here is sent or stored.
   Sources (read 17 Dec 2026):
     Wave 25: https://zatca.gov.sa/en/MediaCenter/News/Pages/Wave25-E-invoicing.aspx (24 Jul 2026)
     Wave 24: revenue > SAR 375,000 in 2022/2023/2024, integrate by 30 Jun 2026
     Wave 23: revenue > SAR 750,000 in 2022/2023/2024, integrate 1 Jan - 31 Mar 2026
   Original work of ART OF INTELLIGENCE, 2026. */
(function (root) {
  'use strict';

  var WAVES = [
    { id: 23, threshold: 750000, years: [2022, 2023, 2024], deadline: '2026-03-31', deadlineAr: '31 مارس 2026' },
    { id: 24, threshold: 375000, years: [2022, 2023, 2024], deadline: '2026-06-30', deadlineAr: '30 يونيو 2026' },
    { id: 25, threshold: 187500, years: [2022, 2023, 2024, 2025], deadline: '2027-02-01', deadlineAr: '1 فبراير 2027' }
  ];
  var VAT_MANDATORY = 375000;
  var VAT_VOLUNTARY = 187500;

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  function toLatinDigits(s) {
    return String(s == null ? '' : s).replace(/[٠-٩۰-۹]/g, function (ch) {
      var i = AR_DIGITS.indexOf(ch);
      if (i < 0) { i = FA_DIGITS.indexOf(ch); }
      return String(i);
    });
  }

  /* "1,250,000" / "١٢٥٠٠٠٠" / "1.25 مليون" are not all supported: digits, separators and one decimal point only. */
  function parseAmount(s) {
    var t = toLatinDigits(s).replace(/[\s,،٬']/g, '').replace(/٫/g, '.');
    if (t === '') { return null; }
    if (!/^\d+(\.\d+)?$/.test(t)) { return NaN; }
    return parseFloat(t);
  }

  function riyadhMidnight(isoDate) {
    return new Date(isoDate + 'T00:00:00+03:00');
  }

  function daysUntil(isoDate, now) {
    var ms = riyadhMidnight(isoDate).getTime() - now.getTime();
    return Math.ceil(ms / 86400000);
  }

  function fmtSar(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' ريال';
  }

  /* input: { vat: 'yes'|'no'|'unsure', revenue: {2022: '...', ...}, notice: 'yes'|'no'|'unsure', kind: 'b2c'|'b2b'|'both' } */
  function evaluate(input, now) {
    now = now || new Date();
    var rev = {};
    var errors = [];
    var maxAll = null;
    [2022, 2023, 2024, 2025].forEach(function (y) {
      var v = parseAmount(input.revenue ? input.revenue[y] : '');
      if (v !== null && isNaN(v)) { errors.push('قيمة غير مفهومة لسنة ' + y + ': اكتب رقمًا بالريال فقط.'); v = null; }
      rev[y] = v;
      if (v !== null && (maxAll === null || v > maxAll)) { maxAll = v; }
    });
    var res = { errors: errors, wave: null, status: 'unknown', deadline: null, deadlineAr: null, daysLeft: null,
                headline: '', notes: [], checklist: [], revenue: rev };
    if (errors.length) { res.status = 'error'; return res; }
    if (maxAll === null) {
      res.status = 'error';
      res.errors.push('أدخل الإيرادات الخاضعة للضريبة لسنة واحدة على الأقل (كما في إقراراتك الضريبية).');
      return res;
    }

    function exceeds(w) {
      return w.years.some(function (y) { return rev[y] !== null && rev[y] > w.threshold; });
    }
    var hit = null;
    for (var i = 0; i < WAVES.length; i++) { if (exceeds(WAVES[i])) { hit = WAVES[i]; break; } }

    if (input.vat === 'no') {
      res.notes.push('مرحلة الربط والتكامل تخص المسجّلين في ضريبة القيمة المضافة. التسجيل إلزامي إذا تجاوزت توريداتك الخاضعة للضريبة '
        + fmtSar(VAT_MANDATORY) + ' سنويًا، واختياري من ' + fmtSar(VAT_VOLUNTARY) + '.');
      if (maxAll > VAT_MANDATORY) {
        res.notes.push('أحد الأرقام التي أدخلتها يتجاوز حد التسجيل الإلزامي: راجع وضع تسجيلك الضريبي مع محاسبك أولًا.');
      }
    }

    if (!hit) {
      res.status = 'not_targeted';
      res.headline = 'لا تبلغ إيراداتك المُدخلة حدّ أي مجموعة أُعلنت حتى الآن (أدنى حد معلن: أكثر من 187,500 ريال في 2022 إلى 2025).';
      res.notes.push('تبقى المرحلة الأولى (إصدار الفواتير وحفظها إلكترونيًا) واجبة على كل مسجّل في الضريبة منذ 4 ديسمبر 2021.');
      res.notes.push('الهيئة تُشعر كل مجموعة قبل موعد ربطها بستة أشهر على الأقل، فراقب بريدك المسجّل لديها.');
    } else {
      res.wave = hit.id;
      res.deadline = hit.deadline;
      res.deadlineAr = hit.deadlineAr;
      res.daysLeft = daysUntil(hit.deadline, now);
      if (hit.id === 25) {
        if (res.daysLeft > 0) {
          res.status = 'wave25_open';
          res.headline = 'إيراداتك المُدخلة تضعك على الأرجح في المجموعة 25: الربط مع منصة «فاتورة» في موعد أقصاه 1 فبراير 2027.';
        } else {
          res.status = 'wave25_passed';
          res.headline = 'إيراداتك المُدخلة تضعك على الأرجح في المجموعة 25، وموعدها (1 فبراير 2027) قد حلّ: إن لم تُكمل الربط فابدأ اليوم.';
        }
      } else {
        res.status = 'earlier_wave_passed';
        res.headline = 'إيراداتك المُدخلة تضعك على الأرجح في المجموعة ' + hit.id + ' أو مجموعة أسبق، وآخر موعد لها كان '
          + hit.deadlineAr + '. إن لم تكن منشأتك مربوطة بمنصة «فاتورة» بعد، فهذا أمر عاجل.';
      }
      if (hit.id === 25 && rev[2025] !== null && rev[2025] > hit.threshold &&
          [2022, 2023, 2024].every(function (y) { return rev[y] === null || rev[y] <= hit.threshold; })) {
        res.notes.push('سنة 2025 وحدها هي التي تُدخلك في المجموعة 25، وهذه أول مجموعة تُحتسب فيها سنة 2025.');
      }
      res.notes.push('إشعار الهيئة هو المرجع النهائي: الهيئة تُشعر المكلفين المستهدفين بموعد ربطهم.');
      if (input.notice === 'no') {
        res.notes.push('لم يصلك إشعار بعد؟ تحقق من البريد والجوال المسجّلين في بوابة الهيئة، فالإشعار يصل إليهما.');
      }
    }

    var kind = input.kind || 'both';
    var list = [];
    if (res.status === 'not_targeted') {
      list.push('تأكد أن فواتيرك تصدر من نظام إلكتروني (لا يدوي ولا Word/Excel) ومعها رمز QR، كما تطلب المرحلة الأولى.');
      list.push('احتفظ بإيرادات كل سنة جاهزة، فالحد نزل من 375,000 إلى 187,500 ريال في الموجة الأخيرة.');
    } else {
      list.push('اختر نظام فوترة يدعم الربط مع «فاتورة» (المرحلة الثانية) قبل الموعد بوقت كافٍ للتجربة.');
      list.push('جهّز الوصول إلى بوابة «فاتورة» لإصدار رمز التفعيل (OTP) الذي يطلبه النظام عند الربط.');
      if (kind === 'b2c' || kind === 'both') {
        list.push('فواتيرك للأفراد (مبسطة): يرسلها النظام إلى الهيئة خلال 24 ساعة من إصدارها، فتأكد أن نقطة البيع أو المتجر مربوط بالنظام.');
      }
      if (kind === 'b2b' || kind === 'both') {
        list.push('فواتيرك للمنشآت (ضريبية): يعتمدها النظام من الهيئة قبل إرسالها للعميل، فأدخل الرقم الضريبي والعنوان الوطني لكل عميل منشأة.');
      }
      list.push('انقل بيانات العملاء والمنتجات إلى النظام الجديد قبل الموعد، ثم أصدر فواتير تجريبية وراجع رمز QR فيها.');
    }
    res.checklist = list;
    return res;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  function bind() {
    var form = document.getElementById('wave-form');
    if (!form) { return; }
    var out = document.getElementById('wave-result');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var fd = new FormData(form);
      var input = {
        vat: fd.get('vat') || 'unsure',
        notice: fd.get('notice') || 'unsure',
        kind: fd.get('kind') || 'both',
        revenue: { 2022: fd.get('r2022'), 2023: fd.get('r2023'), 2024: fd.get('r2024'), 2025: fd.get('r2025') }
      };
      var r = evaluate(input, new Date());
      out.innerHTML = '';
      out.hidden = false;
      if (r.status === 'error') {
        var box = el('div', 'aoi-alert aoi-bad');
        r.errors.forEach(function (m) { box.appendChild(el('p', null, m)); });
        out.appendChild(box);
        return;
      }
      var tone = r.status === 'not_targeted' ? 'aoi-ok' : (r.status === 'wave25_open' ? 'aoi-warn' : 'aoi-bad');
      var head = el('div', 'aoi-alert ' + tone);
      head.appendChild(el('p', 'aoi-alert-title', r.headline));
      out.appendChild(head);
      if (r.daysLeft !== null && r.daysLeft > 0) {
        var cd = el('p', 'aoi-countdown');
        cd.appendChild(el('span', null, 'الأيام المتبقية حتى ' + r.deadlineAr + ':'));
        cd.appendChild(el('span', 'aoi-countdown-n', String(r.daysLeft)));
        out.appendChild(cd);
      }
      if (r.notes.length) {
        var ul = el('ul', 'aoi-list');
        r.notes.forEach(function (n) { ul.appendChild(el('li', null, n)); });
        out.appendChild(ul);
      }
      out.appendChild(el('h3', 'aoi-h3', 'خطواتك التالية'));
      var ol = el('ol', 'aoi-steps');
      r.checklist.forEach(function (n) { ol.appendChild(el('li', null, n)); });
      out.appendChild(ol);
      var next = document.getElementById('wave-next');
      if (next) { next.hidden = false; }
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  var api = { WAVES: WAVES, evaluate: evaluate, parseAmount: parseAmount, toLatinDigits: toLatinDigits, daysUntil: daysUntil };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') {
    window.AOIWave = api;
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', bind); } else { bind(); }
  }
})(this);
