from pathlib import Path
import re,json,hashlib
root=Path(__file__).resolve().parents[1]
sources={
'nasa':['NASA Science — أصل الذهب الكوني','https://science.nasa.gov/universe/stars/neutron-stars/magnetars/where-does-gold-come-from-nasa-data-has-clues/'],
'rsc':['Royal Society of Chemistry — Au, 79','https://periodic-table.rsc.org/element/79/Gold'],
'usgs':['USGS — الذهب والرواسب الطبيعية','https://pubs.usgs.gov/gip/prospect1/goldgip.html'],
'varna':['بلدية فارنا — كنز المقبرة النحاسية','https://visit.varna.bg/en/varna_oldest_gold_treasure_in_the_world.html'],
'met':['The Metropolitan Museum of Art — Gold in Ancient Egypt','https://www.metmuseum.org/zh/essays/gold-in-ancient-egypt'],
'abydos':['المتحف العالمي للآثار المصرية — JE 35054، صور وأساور جر','https://www.globalegyptianmuseum.org/record.aspx?id=15319&lan=A'],
'egyMuseum':['المتحف المصري — المجموعات الأثرية','https://egyptianmuseumcairo.eg/'],
'currency':['World Gold Council — الذهب والنقود','https://www.gold.org/history-gold/gold-as-currency'],
'standard':['World Gold Council — قاعدة الذهب','https://www.gold.org/history-gold/the-classical-gold-standard'],
'fed':['Federal Reserve History — نافذة الذهب 1971','https://www.federalreservehistory.org/essays/gold-convertibility-ends'],
'etf':['World Gold Council — صناديق الذهب المتداولة','https://www.gold.org/goldhub/research/market-primer/gold-backed-etfs'],
'lbma':['LBMA — الوحدات والمواصفات والحسابات','https://www.lbma.org.uk/publications/the-otc-guide/annexes'],
'allocated':['LBMA — تعريفات السوق والحسابات المخصصة','https://www.lbma.org.uk/publications/the-code/annex-3-wholesale-precious-metals-spot-forward-and-deposits-in-precious-metals-basic-market-definitions'],
'accounts':['LBMA — حسابات المعادن النفيسة','https://www.lbma.org.uk/publications/the-otc-guide/precious-metal-accounts/'],
'products':['World Gold Council — أشكال الاقتناء والاستثمار','https://www.gold.org/goldhub/how-to-invest'],
'gram':['World Gold Council — نموذج عوامل عائد الذهب','https://www.gold.org/goldhub/tools/gold-return-attribution-model'],
'drivers':['World Gold Council — العوامل المحركة للذهب','https://www.gold.org/goldhub/research/what-drives-gold'],
'sourcing':['LBMA — مراجعة مخاطر سلسلة التوريد','https://www.lbma.org.uk/publications/responsible-gold-guidance-v9/step-2-identify-and-assess-supply-chain-risks'],
'xrf':['LBMA — إرشادات الفحص المادي وحدوده','https://www.lbma.org.uk/good-delivery/physical-market-guidelines'],
'gov':['جهاز حماية المستهلك المصري — كيف تتقدم بشكوى','https://cpa.gov.eg/ar-eg/كيف-تتقدم-بشكوى'],
'fra':['الهيئة العامة للرقابة المالية المصرية — تحذير 6 مايو 2025','https://fra.gov.eg/fra_news/الرقابة-المالية-تطلق-تحذير-بشأن-ما-تم-2/'],
'fraFunds':['الهيئة العامة للرقابة المالية المصرية — صناديق الاستثمار','https://fra.gov.eg/صناديق-الاستثمار/'],
'cfd':['FCA البريطانية — مخاطر عقود الفروقات (للتعريف العام)','https://www.fca.org.uk/firms/contract-for-differences'],
'edu':['ORLINE Academy — أمثلة وحسابات افتراضية من إعداد المنهج، وليست بيانات خارجية أو أسعار حية',None]
}
mods=[];final=[];m=l=None

def question(id,parts):
    assert len(parts)==5,(id,parts)
    text,good,bad1,bad2,why=parts
    opts=[good,bad1,bad2]
    assert len(set(opts))==3
    shift=int(hashlib.sha256(id.encode()).hexdigest()[:4],16)%3
    opts=opts[-shift:]+opts[:-shift] if shift else opts
    return dict(id=id,text=text,options=opts,correct=opts.index(good),explanation=why)
for n,line in enumerate((root/'academy/curriculum.ar.txt').read_text().splitlines(),1):
    if not line: continue
    try:
        if line.startswith('@module|'):
            _,id,title,level,desc,art=line.split('|');m=dict(id=id,title=title,level=level,description=desc,art=art,lessons=[]);mods.append(m)
        elif line.startswith('@lesson|'):
            _,title,objective,art,labels=line.split('|'); lid=f'{m["id"]}-{len(m["lessons"])+1}'
            l=dict(id=lid,title=title,objective=objective,art=art,labels=[a.strip() for a in re.split(r'،|(?<!\d),|,(?!\d)',labels)],sections=[],terms=[],questions=[],sources=[]);m['lessons'].append(l)
        elif line.startswith('@final|'):
            _,mid,*parts=line.split('|');q=question('final-'+mid,parts);q['moduleId']=mid;final.append(q)
        elif line[0]=='#':
            a,b=line[1:].split('|');l['sections'].append([a,b])
        elif line[0]=='!':
            l['activity']=line[1:].split('|');assert len(l['activity'])==2
        elif line[0]=='=':
            l['terms'].append(line[1:].split('|'))
        elif line[0]=='~':
            l['sources']=line[1:].split(',');assert all(s in sources for s in l['sources'])
        elif line[0]=='?':
            l['questions'].append(question(l['id']+'-q'+str(len(l['questions'])+1),line[1:].split('|')))
        else:raise ValueError(line)
    except Exception as e:raise ValueError(f'Line {n}: {e}') from e
assert len(mods)==13 and len(final)==13
for m in mods:
    assert len(m['lessons'])==3
    for l in m['lessons']:
        assert len(l['sections'])==4 and len(l['terms'])==2 and len(l['questions'])==3 and l['activity'] and l['sources'] and 3<=len(l['labels'])<=5,l
# Escape less-than even if newly authored content later contains markup; keep inline bundle safe.
def enc(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
(root/'public/academy-content.js').write_text('// Generated from academy/curriculum.ar.txt. Edit authoring text and rebuild with python3 academy/build-content.py.\nexport const ACADEMY_CONTENT_VERSION=1;\nexport const ACADEMY_SOURCES='+enc(sources)+';\nexport const ACADEMY_MODULES='+enc(mods)+';\nexport const ACADEMY_FINAL='+enc(final)+';\n')
print(f'{len(mods)} modules, {sum(len(m["lessons"]) for m in mods)} lessons, {sum(len(l["questions"]) for m in mods for l in m["lessons"])+len(final)} distinct questions; {len(sources)-1} external references.')
