# ksa-einvoice-toolkit

**English** · [العربية](#بالعربية)

Small, dependency-free helpers for Saudi e-invoicing (ZATCA / Fatoora). They run in Node or in the browser and make **no network calls**.

| Module | What it does |
|---|---|
| `qr` | Decodes the QR of a Saudi e-invoice (TLV in Base64; hex and base64url accepted). Shows seller, VAT number, timestamp, totals and the Phase 2 fields (hash, signature, public key, ZATCA stamp signature) and checks their **shape**: VAT number pattern, ISO date, 15% consistency, Phase 1 vs Phase 2 layout. |
| `wave` | From taxable revenue per year, the likely Phase 2 integration wave (23, 24, 25), its deadline and a checklist. |
| `customers` | CSV in, clean CSV out: Saudi mobiles to `+9665…`, VAT (15 digits, starts and ends with 3) and CR (10 digits) checks, duplicates removed, CSV-injection guard. |

> **Not an official ZATCA validator.** The QR reader does not verify cryptographic signatures or ZATCA acceptance. Wave data follows ZATCA's public announcements (Wave 25: taxable revenue above SAR 187,500 in any of 2022-2025, integrate by 1 Feb 2027); the taxpayer's own ZATCA notice is the authority. Not tax advice. Not affiliated with ZATCA.

## Install

Straight from this repository (no npm registry needed), Node 16+:

```bash
npm install github:aldahhasglobal-boop/ksa-einvoice-toolkit
```

## Quick start (every example below is executed by `npm test`)

```js
const T = require('ksa-einvoice-toolkit');

const qr = 'ASTZhdik2LPYs9ipINmF2KvYp9mEINin2YTYqtis2KfYsdmK2KkCDzMwMDAwMDAwMDAwMDAwMwMUMjAyNi0xMi0xN1QxMDozMDowMFoEBjExNS4wMAUFMTUuMDA=';
const d = T.qr.decode(qr);           // { ok: true, fields: { 1: {...}, 2: {...}, ... } }
d.fields[2].text;                    // '300000000000003'      (seller VAT number)
d.fields[4].text;                    // '115.00'               (total with VAT)
d.fields[5].text;                    // '15.00'                (VAT)
d.fields[1].bytes;                   // 36  -> the Arabic seller name is 19 characters but 36 UTF-8 bytes
T.qr.check(d).map(c => c.level);     // ['ok','ok','ok','warn','info']  -> warn = Phase 1 layout only (5 tags)

T.wave.evaluate({ vat: 'yes', kind: 'both', revenue: { 2024: '240000' } }).wave;      // 25 (deadline '2027-02-01')
T.customers.process(require('fs').readFileSync('examples/customers.csv', 'utf8'));   // 3 rows -> 2 kept, 1 duplicate, issues listed
```

## CLI

```bash
npx ksa-einvoice qr ASTZhdik2LPYs9ipINmF2KvYp9mEINin2YTYqtis2KfYsdmK2KkCDzMwMDAwMDAwMDAwMDAwMwMUMjAyNi0xMi0xN1QxMDozMDowMFoEBjExNS4wMAUFMTUuMDA=
npx ksa-einvoice wave 2024=240000
npx ksa-einvoice clean examples/customers.csv > clean.csv
```

## Common QR errors this helps explain

- The Base64 decodes but TLV lengths are wrong: Arabic text was measured in **characters** instead of **UTF-8 bytes**.
- Tags missing or out of order: 1 seller, 2 VAT number, 3 timestamp, 4 total with VAT, 5 VAT amount; 6-9 for Phase 2.
- VAT number not 15 digits starting and ending with 3; VAT amount not consistent with 15%.
- A Phase 1 QR (5 tags) still printed after the business's Phase 2 deadline.

## Free library vs. hosted API on Apify

This library is free (Apache-2.0). If you need the QR reader **as a service** instead of code, the same reader runs as a paid actor on Apify:
**[Saudi E-Invoice QR Reader (ZATCA Fatoora)](https://apify.com/art-of-intelligence/saudi-einvoice-qr-reader)**

| | This library | Apify actor |
|---|---|---|
| Where it runs | your code, your machine | hosted, nothing to install or maintain |
| Input | one QR string at a time in your code | up to 10,000 invoices per run: QR texts, invoice images (PNG/JPG URLs; the QR is found on the full page), **PDF invoices (every page, scanned PDFs included) and ZIP batches**, via HTTP API or the Apify console |
| Output | JS objects | dataset you can export as JSON, CSV or Excel; in `full` mode also Phase 2 QR signature verification and a one-page check report (SUMMARY + REPORT.csv: bad VAT number shape, VAT not 15%, Phase 1 only, duplicates, unreadable) |
| Automation | you build it | schedules, webhooks, ready connectors (n8n, Make, Zapier through Apify) and AI agents through the Apify MCP server: `https://mcp.apify.com?tools=art-of-intelligence/saudi-einvoice-qr-reader` |
| Price | free | pay per event, no subscription: USD 0.002 per decoded invoice (`checks: basic`, about USD 2 per 1,000); `checks: full` (the default) adds USD 0.02 per readable invoice for the advanced check (about USD 22 per 1,000 in total). Current prices are on the actor page. |

Free online versions in Arabic for single invoices: https://art-of-intelligence.web.app/ar/tools

## Tests

```bash
npm test     # unit test + every README example
```

## Licence

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE). The project names and logos are not licensed for endorsement (Apache-2.0 section 6).

---

## بالعربية

أدوات صغيرة مفتوحة المصدر للفوترة الإلكترونية في السعودية (هيئة الزكاة والضريبة والجمارك / «فاتورة»)، تعمل في Node أو المتصفح **دون أي اتصال بالشبكة** ودون مكتبات خارجية.

- **قارئ رمز QR (`qr`)**: يفك رمز QR في الفاتورة (TLV بترميز Base64) ويعرض اسم البائع والرقم الضريبي والتاريخ والإجماليات وحقول المرحلة الثانية، ثم يفحص **شكلها**: نمط الرقم الضريبي، صيغة التاريخ، اتساق الضريبة مع 15%، وهل الرمز بصيغة المرحلة الأولى أم الثانية.
- **فاحص الموجة (`wave`)**: من الإيرادات الخاضعة للضريبة لكل سنة يحدد موجة الربط المرجحة (23 أو 24 أو 25) وموعدها وقائمة تجهيز.
- **منظّف ملف العملاء (`customers`)**: يوحّد أرقام الجوال إلى ‎+9665…‎ ويفحص الرقم الضريبي (15 رقمًا يبدأ وينتهي بالرقم 3) والسجل التجاري (10 أرقام) ويحذف المكرر ويحمي من حقن الصيغ في CSV.

> **ليست أداة تحقق رسمية من الهيئة**: لا تتحقق من التوقيع التشفيري ولا من قبول الهيئة للفاتورة، وليست استشارة ضريبية. إشعار الهيئة للمكلّف هو المرجع النهائي لموعد الربط. المشروع مستقل وغير تابع للهيئة.

### التثبيت

```bash
npm install github:aldahhasglobal-boop/ksa-einvoice-toolkit
```

### مثال قابل للتحقق

```bash
npx ksa-einvoice qr ASTZhdik2LPYs9ipINmF2KvYp9mEINin2YTYqtis2KfYsdmK2KkCDzMwMDAwMDAwMDAwMDAwMwMUMjAyNi0xMi0xN1QxMDozMDowMFoEBjExNS4wMAUFMTUuMDA=
```

النتيجة: البائع «مؤسسة مثال التجارية»، الرقم الضريبي 300000000000003، الإجمالي 115.00، الضريبة 15.00، وتنبيه بأن الرمز بصيغة المرحلة الأولى (5 حقول). كل الأمثلة في هذا الملف يشغّلها الأمر `npm test`.

### المكتبة المجانية أم الخدمة على Apify؟

المكتبة مجانية (ترخيص Apache-2.0). وإن احتجت القارئ **كخدمة جاهزة** لمعالجة عدد كبير من الفواتير عبر واجهة HTTP، مع تصدير النتائج إلى JSON أو CSV أو Excel وجدولة تلقائية وربط مع n8n وMake وZapier، فاستخدم النسخة المدفوعة على Apify (الدفع لكل نتيجة دون اشتراك: 0.002 دولار لكل فاتورة مقروءة في وضع `basic`، أي نحو دولارين لكل 1,000؛ والوضع `full` الافتراضي يضيف 0.02 دولار لكل فاتورة مقروءة مقابل الفحص المتقدم، أي نحو 22 دولاراً لكل 1,000. الأسعار الحالية في صفحة الأداة):
https://apify.com/art-of-intelligence/saudi-einvoice-qr-reader

النسخة على Apify تقرأ أيضاً **صور الفواتير وملفات PDF (كل الصفحات، والممسوحة ضوئياً) وحزم ZIP** مباشرة، وتتحقق في وضع `full` من توقيع رمز المرحلة الثانية، وتُخرج تقرير فحص من صفحة واحدة: صيغة الرقم الضريبي، ضريبة لا تساوي 15%، رموز المرحلة الأولى، التكرار، والصور غير المقروءة.

الأدوات المجانية على الإنترنت لفاتورة واحدة: https://art-of-intelligence.web.app/ar/tools

صُنع في جدة بواسطة ART OF INTELLIGENCE.
