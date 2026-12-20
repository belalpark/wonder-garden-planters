# أحواض المدخل، وندر قاردن

صفحة تفاعلية ثلاثية الأبعاد لأربعة أحواض عند مدخل وندر قاردن (P01 وP02 وP03 وP06): طبقات الحوض كما نُفذت، ومشهد ري تُختصر مدته المعتادة في 6 ثوانٍ.

الرابط: https://wondergarden.aitcosa.net

## كيف يتحدث الموقع

كل دفع إلى `main` يشغّل `.github/workflows/publish.yml`:

1. الاختبارات: نموذج الماء `node test/sim.test.mjs`، وخريطة الطبقات وصورها `node test/layers-map.test.mjs`. إن فشل أحدها لا يُنشر شيء.
2. نسخ `site/` وإضافة رقم النسخة إلى روابط ملفاتها حتى لا يخلط المتصفح ملفات نسختين، وكتابة سياسة أمان المحتوى (CSP) في الصفحة لأن GitHub Pages لا ترسلها (`tools/stamp.mjs --csp`).
3. دفع الناتج إلى فرع `gh-pages` مع ملف `CNAME`، وGitHub Pages تنشره على الدومين خلال دقائق.

## المحتوى

- `site/` الصفحة كما تُنشر: HTML وCSS ووحدات JavaScript. مكتبة three.js r170 والخطوط تُحمَّل من jsdelivr، ومن unpkg إذا تعذّر.
- `site/data/garden.js` حدود الأحواض والأشجار والدعامات من المخطط التنفيذي WG-ASBUILT-00.dwg (البلوك DAWWEDSDASDAWS)، بالأمتار.
- `site/js/sim.js` نموذج الماء، و`test/sim.test.mjs` يقارنه بحسابات يدوية.
- `site/js/layers.js` مقطع «الطبقات والمشمع»: نصوص كل طبقة وصورتها من الموقع، و`site/data/layers-map.js` خريطة تحدد أي طبقة تحت المؤشر في صورة المنظور.
- `site/img/photos/` صور الموقع مقصوصة بلا وجوه ولا لوحات (`tools/crop_photos.py`).
- `tools/layers_render.py` صورة الطبقات في Blender (Cycles) وصورة ألوان مسطحة لكل طبقة، و`tools/layers_map.py` يحوّل الثانية إلى `layers-map.js`، و`tools/bake_sky.py` خريطة ضوء السماء على الأرض.

## التشغيل على جهازك

```
python3 -m http.server 8000 -d site
node test/sim.test.mjs
node test/layers-map.test.mjs
```

ثم افتح http://localhost:8000

## حدود الصفحة

قيم الري في الصفحة افتراضات قابلة للتعديل (تدفق الخرطوم 60 لتر/دقيقة، امتصاص التربة 25 مم/ساعة، احتجاز السطح 3 مم)، وليست قياسات من الموقع. الصفحة توضح آلية الطفح من فوق الحافة ولا تثبت كمية بعينها.
