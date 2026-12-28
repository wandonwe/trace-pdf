"""Replace the words of a page fixture with invented ones: same length, capitals, punctuation, digits and joints;
function words and the words layout rules look for stay. Geometry is untouched."""
import json,re,sys,hashlib,os
KEEP=set('''a an the and or but nor of in on at to for from by with without as is are was were be been being it its this that these those which who whom whose
we our they their he she his her not no than then there here when where while if so such both either each all any some more most less least very can may might must
should would could will shall has have had do does did also only between among after before during under over into through per via versus vs et al
figure figures fig table tables supplemental supplementary references reference abstract introduction background methods method materials results discussion conclusion conclusions
summary appendix acknowledgments acknowledgements disclosures disclosure conflicts keywords key abbreviations abbreviation essentials note notes section recommendations recommendation
cor loe class level doi http https www org com edu volume number vol no issue january february march april may june july august september october november december
received accepted published online copyright article articles original research review reviews commentary radiology journal page pages continued
mean median range total n p ci sd iqr hr or rr ms mm cm ml mg kg kv kvp ma mas kev min sec hour hours day days month months year years age sex men women male female patients patient
yes no none na md phd msc bsc department university hospital school college institute center centre address correspondence email e-mail author authors contributions guarantors
in on study data aim purpose objective objectives findings implications trial registration funding'''.split())
C='bcdfglmnprst';V='aeiou'
def fake(w):
    h=hashlib.sha256(w.lower().encode()).digest()
    out=''.join((C[h[i%32]%len(C)] if (i+h[31])%2 else V[h[i%32]%5]) for i in range(len(w)))
    return ''.join(o.upper() if c.isupper() else o for o,c in zip(out,w))
def text(t):
    t=re.sub(r"[A-Za-z]{3,}",lambda m:m[0] if m[0].lower() in KEEP or (m[0].isupper() and len(m[0])<=5) else fake(m[0]),t)
    n=[0]
    return re.sub(r"[\u4e00-\u9fff]{2,}",lambda m:''.join(chr(0x4e00+(int(hashlib.sha256((c).encode()).hexdigest(),16)%3000)) for c in m[0]),t)
SKIP={'id','type','translationMode','fontName','name','source','note','sourceSha256','extraction','confidence','kind','region','sourceKind'}
def walk(o,k=None):
    if isinstance(o,str): return o if k in SKIP else text(o)
    if isinstance(o,list): return [walk(v,k) for v in o]
    if isinstance(o,dict): return {a:walk(v,a) for a,v in o.items()}
    return o
if __name__=='__main__':
    src,dst=sys.argv[1:3]
    d=json.load(open(src)); 
    if isinstance(d,dict): d.pop('sourceSha256',None)
    json.dump(walk(d),open(dst,'w'),ensure_ascii=False,separators=(',',':'))
