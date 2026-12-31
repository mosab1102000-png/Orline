# ORLINE v0.8.0 — API الأكاديمية
الأكاديمية تعليمية فقط. المصدر: public/academy-content.js من academy/curriculum.ar.txt. رقم المنهج 1، مستقل عن إصدار التطبيق 0.8.0.
- GET /api/state للضيف وGET /api/team/state للحساب التدريبي: academyProgress مفلتر لمعرف صاحب الحساب؛ لا بيانات طلاب آخرين. في النسخة المستقلة التخزين محلي فقط.
- POST /api/action أو /api/team/action وفق الوضع، باستخدام آلية الجلسات الحالية:
  - action academyRead, payload {target: "origins-1", contentVersion:1}؛ يسجل تاريخ القراءة مرة.
  - action academyBookmark, payload {target: "origins-1", contentVersion:1, bookmarked:true}؛ تعيين صريح للحفظ.
  - action academyQuiz, payload {target: "origins-1", contentVersion:1, choices: {"origins-1-q1":2,"origins-1-q2":2,"origins-1-q3":0}}. مثال تدريبي؛ معرّفات الإجابات هي فهارس خيارات المحتوى.
  - target للاختبار: معرف درس، module:<id> أو final. المحرك يتحقق من إصدار المنهج وشرط القراءة أو الاجتياز السابق، وكل معرف سؤال وفهرس اختيار. لا يقبل حقول الدرجة من العميل بوصفها حقيقة؛ يحسب النتيجة.
- سجل التقدم: ownerId, target, contentVersion, readAt, bookmarked, attempts, bestCorrect, passedAt, lastAt, last {target,correct,total,percent,passed,details}. آخر محاولة فقط وتاريخ أول اجتياز وأفضل نتيجة؛ ليس سجلًا تربويًا رسميًا. إعادة الاختبار الأقل لا تمحو أول اجتياز.
- كل دور معروف له تعليم مستقل؛ عملياته لا تحرّك المخزون أو النقد أو الأسعار أو القيد أو بوابات الإطلاق. الخادم يسجل إجراءات POST ضمن سلسلة التدقيق التجريبية الموجودة.
- حماية هوية: تقدم الخادم مفصول بحسب صاحب الجلسة؛ النسخة الثابتة لا تقدم حسابات حقيقية ولا شهادة مقاومة للتلاعب. الإجابات ضمن ملفات التعليم مثل أي منتج تعليمي للمراجعة الذاتية؛ لا ادعاء بمنصة امتحانات مقيدة أو معتمدة.
- الاستعادة: تمت إضافة تقدم الأكاديمية وحفظ الدرس إلى اختبار النسخ الاحتياطي والاستعادة.
