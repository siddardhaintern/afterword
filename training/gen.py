"""Builds labelled sentences from real bank, insurer and name lists, mixed with real Hindi, English and Hinglish text."""
import json,csv,gzip,random,re,unicodedata
csv.field_size_limit(10**9)
TOK=re.compile(r"[\u0900-\u097f]+|[a-z]+(?:'[a-z]+)?|\d+|[^\s]")
def toks(s): return TOK.findall(unicodedata.normalize("NFC",s).lower().replace("’","'").replace("‘","'"))
TAGS=["O"]+[f"{p}-{t}" for t in ("bank","insurance","mobile","epf","tax","aadhaar") for p in "BI"]
R=random.Random(7)
reg=[n.strip() for n in json.load(open("data/banks/banknames.json",encoding="utf8")).values()]
BANKS=sorted({n for n in reg if 3<len(n)<60 and not re.search(r"reserve bank|clearing|npci|treasury",n,re.I)})
R.shuffle(BANKS); HELD=BANKS[:200]; BANKS=BANKS[200:]
REGION=[n for n in BANKS if re.search(r"gramin|grameen|grama|tamil|andhra|kerala|punjab|bengal|bihar|uttar|gujarat|odisha|assam|telangana|rajasthan|karnataka|madhya|maharashtra",n,re.I)]
BIG="""SBI|State Bank of India|State Bank|HDFC|HDFC Bank|ICICI|ICICI Bank|Axis|Axis Bank|Kotak|Kotak Mahindra Bank|Kotak Bank|PNB|Punjab National Bank|Bank of Baroda|BoB|Baroda Bank|Canara|Canara Bank|Union Bank|Union Bank of India|Bank of India|BOI|Indian Bank|Indian Overseas Bank|IOB|Central Bank|Central Bank of India|UCO|UCO Bank|IDBI|IDBI Bank|Yes Bank|IDFC|IDFC First|IDFC First Bank|Federal Bank|IndusInd|IndusInd Bank|Bandhan|Bandhan Bank|RBL|RBL Bank|AU Small Finance Bank|AU Bank|Ujjivan|Equitas|South Indian Bank|Karnataka Bank|Karur Vysya|KVB|City Union Bank|CUB|Dhanlaxmi Bank|DCB|DCB Bank|CSB|J&K Bank|Jammu and Kashmir Bank|Bank of Maharashtra|Punjab and Sind Bank|Saraswat|Saraswat Bank|Cosmos Bank|SVC Bank|TJSB|Abhyudaya Bank|HSBC|Citibank|Standard Chartered|DBS|Deutsche Bank|Paytm Payments Bank|Airtel Payments Bank|India Post Payments Bank|IPPB|Fino|Jio Payments Bank|Sahyadri Bank|Sahyadri|Kerala Bank|Nainital Bank|ESAF|Jana|Suryoday|Utkarsh|Tamilnad Mercantile Bank|TMB""".split("|")
HB="एसबीआई|स्टेट बैंक|भारतीय स्टेट बैंक|एचडीएफसी|एचडीएफसी बैंक|आईसीआईसीआई बैंक|एक्सिस बैंक|कोटक बैंक|कोटक महिंद्रा बैंक|पंजाब नेशनल बैंक|पीएनबी|बैंक ऑफ बड़ौदा|केनरा बैंक|यूनियन बैंक|बैंक ऑफ इंडिया|इंडियन बैंक|इंडियन ओवरसीज बैंक|सेंट्रल बैंक|यूको बैंक|आईडीबीआई बैंक|यस बैंक|फेडरल बैंक|बंधन बैंक|इंडसइंड बैंक|ग्रामीण बैंक|सहकारी बैंक|बैंक ऑफ महाराष्ट्र|कर्नाटक बैंक".split("|")
INS="LIC|LIC of India|Life Insurance Corporation|SBI Life|HDFC Life|HDFC Ergo|ICICI Prudential|ICICI Pru|ICICI Lombard|Kotak Life|Kotak Mahindra Life|Max Life|Axis Max Life|Tata AIA|Tata AIA Life|Bajaj Allianz|Bajaj Allianz Life|Bajaj Life|Birla Sun Life|Aditya Birla Sun Life|ABSL|Reliance Nippon|Reliance Nippon Life|PNB MetLife|Met Life|Canara HSBC|Canara HSBC Life|Star Union Dai-ichi|SUD Life|IndiaFirst Life|India First|Future Generali|Edelweiss Tokio|Edelweiss Life|Shriram Life|Exide Life|Aviva|Aviva Life|Bharti AXA|Ageas Federal|Aegon Life|Pramerica|Pramerica Life|Sahara Life|Bandhan Life|Star Health|New India Assurance|Oriental Insurance|United India Insurance|National Insurance|Niva Bupa|Care Health|Acko|Go Digit|Digit Life|Postal Life Insurance|PLI|Deepam Life|Deepam".split("|")
HI="एलआईसी|एसबीआई लाइफ|एचडीएफसी लाइफ|मैक्स लाइफ|टाटा एआईए|बजाज लाइफ|जीवन बीमा निगम|रिलायंस निप्पॉन|कोटक लाइफ|आईसीआईसीआई प्रूडेंशियल".split("|")
MOB="Jio|Reliance Jio|Airtel|Bharti Airtel|Vodafone|Vodafone Idea|Idea|Vi|BSNL|MTNL|Nila Mobile|Nila".split("|"); HM="जियो|एयरटेल|बीएसएनएल|वोडाफोन|आइडिया|वीआई".split("|")
EPF="PF|EPF|EPFO|provident fund|UAN|employees provident fund|pf account".split("|"); HE="पीएफ|भविष्य निधि|ईपीएफ|प्रोविडेंट फंड".split("|")
TAX="PAN|PAN card|pancard|income tax|income tax return|ITR|tax return|pan number".split("|"); HT="पैन|पैन कार्ड|आयकर|इनकम टैक्स".split("|")
AAD="Aadhaar|Aadhar|Adhaar|Adhar|Aadhaar card|aadhar card|adhar card".split("|"); HA="आधार|आधार कार्ड".split("|")
SUF=["bank","co-operative bank","cooperative bank","sahakari bank","gramin bank","small finance bank","urban co-op bank"]
names=[n.strip() for n in open("data/names/x/Names.txt",encoding="utf8",errors="replace") if n.strip().isalpha()]
def shorten(n):
    n=re.sub(r"\b(ltd|limited|the)\b\.?","",n,flags=re.I); n=re.sub(r"\s+"," ",n).strip()
    w=n.split()
    if len(w)>2 and R.random()<.35: n=" ".join(w[:R.randint(2,len(w))])
    if R.random()<.3: n=re.sub(r"co-?operative|co\.?op(?:erative)?\.?","cooperative",n,flags=re.I)
    if R.random()<.15: n=re.sub(r"\s*bank\b.*","",n,flags=re.I) or n
    return n
def typo(w):
    if len(w)<4 or re.search(r"[\u0900-\u097f]",w): return w
    i=R.randrange(len(w)-1); k=R.random()
    if k<.3: return w[:i]+w[i+1]+w[i]+w[i+2:]
    if k<.6: return w[:i]+w[i+1:]
    if k<.8: return w[:i]+w[i]+w[i:]
    return w[:i]+R.choice("aeiouhkl")+w[i+1:]
def ent(t,h,held=False):
    if h and R.random()<.8: return R.choice(dict(b=HB,i=HI,m=HM,p=HE,t=HT,a=HA)[t])
    if t=="b":
        if held: return shorten(R.choice(HELD))
        k=R.random(); return R.choice(BIG) if k<.44 else shorten(R.choice(REGION)) if k<.52 else shorten(R.choice(BANKS)) if k<.92 else R.choice(names)+" "+R.choice(SUF)
    e=R.choice(dict(i=INS,m=MOB,p=EPF,t=TAX,a=AAD)[t])
    if R.random()<.06: e=re.sub("Life",R.choice(["lyf","lief","lif"]),e).replace("Vodafone",R.choice(["vodaphone","vodafon"]))
    return e
WHO="my father|my mother|dad|mom|papa|my husband|my wife|he|she|my brother|my uncle|grandfather|amma|appa|my late father|my son|mother|father|baba|my aunt".split("|")
REL="my mother|me|my brother|my sister|his wife|her husband|my name|the son|my dad|myself|his daughter|mom".split("|")
HW="papa|mummy|pitaji|mere pati|meri patni|dada ji|nana ji|bhai|chacha|maa|bua|mausi|dadi|unka|uska|mere papa".split("|"); HR="mummy|main|meri maa|bhai|patni|beta|beti|papa|didi|wife|mera bhai".split("|")
DW="पिताजी|माँ|मेरे पति|मेरी पत्नी|दादाजी|नानी|भाई|चाचा|उनका|पापा|मेरे पिता".split("|"); DR="मैं|मेरी माँ|मेरा भाई|पत्नी|बेटा|मेरी बहन|मम्मी".split("|")
# {b} bank etc.; {-b} is mentioned but not held. A trailing @y/@n/@u is what the clause says about the nominee.
EN=dict(b="""{W} had an account in {b}|{W} had a savings account at {b}|{b} account|account with {b}|fixed deposit in {b}|{W} kept money in {b}|{W} banked with {b}|{b} passbook is with me|there is a locker at {b}|{W}'s salary came to {b}|money is lying in {b}|pension account at {b}|{b}|{W} was with {b}|deposits in {b}|a joint account with {b}|{W} used {b}|an account at {b}, branch {N}|an old account of {W} at {b}|current account in {b}|{b} is where the savings are|bank is {b}|bank was {b}""",
i="""{W} had a policy with {i}|{i} policy|a term plan from {i}|{i} insurance|life cover from {i}|{W} took an insurance policy from {i}|{i} pol|{W} paid premium to {i}|there is a {i} policy|insured with {i}|{W} had {i}|{i}|{i} for life cover|we found a {i} bond""",
m="""{W} had a {m} number|{m} sim|phone was {m}|mobile is on {m}|{m} connection|{m} postpaid|{W} used {m}|the {m} number must be closed|{m}|phone on {m}|{m} bill still comes|we already closed the {m} connection|{m} number was cancelled last week|{m} sim is still active|OTPs still come on {m}|{W}'s phone number is {m}""",
p="""{W} had {p}|{p} from the factory|there is {p} money|{p} is pending|{p} from his job|his {p}|{p}|{p} balance to claim""",
t="""{t}|{W} had a {t}|{W} filed {t}|his {t} must be closed|the {t} is with us|paid tax with {t}|{t} is pending""",
a="""{a}|{W} had an {a}|{a} must be locked|{a} is with me|his {a}""")
HG=dict(b="""{H} ka {b} me khata tha|{H} ka account {b} mein tha|{b} me FD hai|{b} mein paise hain|{b} ka khata|{b} account hai|{H} ke paise {b} me hain|{b} ki passbook mili|{b} me joint account tha|{b} me savings thi|bank {b} hai|{H} ki pension {b} me aati thi|{b} wala khata""",
i="""{H} ki {i} policy thi|{i} ki policy hai|{i} ka bima tha|{H} ne {i} se policy li thi|{i} policy|{i} me bima|{H} ka {i} tha|{i} wali policy""",
m="""{H} ka number {m} ka tha|{m} ka sim|{m} number band karna hai|phone {m} par hai|{m} ka number chalu hai|{m} sim hai""",
p="""{H} ka {p} pending hai|{p} ka paisa nikalna hai|{p} bhi tha|company ka {p}""",t="""{t} band karna hai|{H} ka {t} hai|{t} bhi hai""",a="""{a} card hai|{H} ka {a} band karna hai|{a} bhi hai""")
DV=dict(b="""{D} का {b} में खाता था|{b} में पैसे हैं|{b} में एफडी है|{b} का खाता|{b} में बचत खाता था|{D} की पेंशन {b} में आती थी""",
i="""{D} की {i} पॉलिसी थी|{i} की पॉलिसी है|{i} का बीमा था|{i} में बीमा""",m="""{D} का नंबर {m} का था|{m} का सिम|{m} मोबाइल|{m} नंबर बंद करना है|फ़ोन {m} पर है""",
p="""{p} का पैसा निकालना है|{D} का {p} था|{p} भी है""",t="""{t} बंद करना है|{t} भी था|{t}""",a="""{a} बंद करना है|{a} भी था|{a}""")
NOM=dict(e=dict(y="""nominee is {R}|with {R} as nominee|{R} is the nominee|nominated {R}|I am the nominee|nominee registered|where {R} was nominated|{R} as nominee|nominee was added|nomination in favour of {R}""",
n="""no nominee|without a nominee|nominee not given|no one was nominated|nobody is nominee|there was no nominee|he never added a nominee|nominee is missing|no nomination|nominee was not registered|nominee not there""",
u="""not sure about nominee|don't know if there is a nominee|nominee unknown|is there a nominee?|we don't know the nominee|have to check the nominee"""),
g=dict(y="""nominee {G} hai|nominee {G} hain|{G} nominee hai|nominee bana hua hai|usme nominee {G} hai|nominee me {G} ka naam hai""",
n="""nominee nahi hai|koi nominee nahi|nominee nahi tha|usme nominee nahi|nominee ka naam nahi dala|bina nominee ke|nominee nahi banaya""",
u="""nominee pata nahi|nominee ka pata nahi|nominee hai ya nahi pata nahi|nominee check karna hai"""),
d=dict(y="""नॉमिनी {E} हूँ|नॉमिनी {E} है|{E} नॉमिनी है|नॉमिनी दर्ज है""",n="""नॉमिनी नहीं है|नॉमिनी नहीं था|कोई नॉमिनी नहीं|नॉमिनी दर्ज नहीं है""",u="""नॉमिनी का पता नहीं|नॉमिनी पता नहीं|नॉमिनी है या नहीं, पता नहीं"""))
NEG=dict(e="""{W} had no {X}|no {X}|no {X} that we know of|never opened anything at {X}|we already closed {X}|{W} did not have {X}|we asked {X} but nothing was there|there was nothing at {X}|{X} was closed years ago|not {X}|{W} worked at {X} for years|{W} retired from {X}|{W} was an agent of {X}|{X} has already settled|{W} left {X} long ago|the {X} branch is near our house""",
g="""{X} me khata nahi tha|{X} nahi tha|{X} pehle hi band ho gaya|{X} me kuch nahi|{H} {X} me naukri karte the""",d="""{X} में खाता नहीं था|{X} नहीं था|{X} पहले ही बंद हो गया""")
FILL=dict(e="{O}|{O}, {O}|{O} and {O}|the {O} is in his name|the {O} has not come|we have the {O}|{O} is also pending|{W} had a {O}|what about the {O}|we need help|please help|i am confused|what should we do first|{W} died last week|{W} passed away on 3 december 2026|he left no will|{N} was his name|my sister is abroad|we have the death certificate|his wife is {N}|{W} was 72|{W} worked for {C}|his employer was {C}|{W} was in {C}|they had two children|the funeral is over|we live in {N}|he owned a small shop|she drew a pension|he had a car loan|there is some gold and a house|I walked by the river bank|it was a bank holiday|he ran a pan shop|the bank called my phone|call me on my phone|she did all the paperwork|someone rang my mobile|do you keep my data?|thank you|is my aadhaar safe with you?|this policy of yours is confusing".replace("this policy of yours is confusing","sorry for the long message").split("|"),
g="gaon me rehte hai|hum log bahar rehte hai|ghar me sab pareshan hai|{H} nahi rahe|{H} ka accident ho gaya|bahut mushkil time hai|{H} ne kuch bataya nahi tha|{O}|{O} bhi hai|{H} ka {O} hai|{O}, {O}|{O} ka kya kare|madad chahiye|kya karna hai|{H} guzar gaye|pichle hafte death hui|kuch samajh nahi aa raha|certificate mil gaya hai|ghar bhi unke naam hai|{N} naam tha|pehle kya kare".split("|"),d="{D} नहीं रहे।|{D} नहीं रहीं।|हम गाँव में रहते हैं|घर में सब परेशान हैं|मदद चाहिए|क्या करना है|पिछले हफ्ते देहांत हुआ|मृत्यु प्रमाण पत्र मिल गया|उनका नाम {N} था|कुछ समझ नहीं आ रहा".split("|"))
GEN=dict(e=dict(b="a bank account|his bank|fixed deposits|savings account|money in the bank",i="life insurance|an insurance policy|some policy",m="a mobile number|his phone number|a sim card|his mobile"),
g=dict(b="bank me khata|bank ka paisa",i="bima tha|koi policy thi",m="phone number band karna hai|unka mobile"),d=dict(b="बैंक में खाता|बैंक का पैसा",i="जीवन बीमा था|बीमा पॉलिसी",m="मोबाइल नंबर|उनका फ़ोन नंबर"))
TN=dict(b="bank",i="insurance",m="mobile",p="epf",t="tax",a="aadhaar")
OTH="ration card|राशन कार्ड|driving licence|voter id|passport|gas connection|electricity bill|tax refund|refund|house papers|car|scooter|credit card bill|gold loan|locker key|demat account|mutual funds|shares|death certificate|water bill|rent agreement|landline|pension book|hospital bill|marriage certificate|will|post office savings|chit fund|GST number|school fees|TV connection|newspaper bill|property tax receipt|loan from a friend|cash at home|email account".split("|")
def fill(s): return re.sub(r"\{([WRHGDENCO])\}",lambda m:R.choice(dict(W=WHO,R=REL,H=HW,G=HR,D=DW,E=DR,N=names,C=CO,O=OTH)[m[1]]),s)
class Out:
    def __init__(s): s.t=[];s.y=[];s.n=[]
    def add(s,text,tag=None,noisy=0):
        w=toks(text)
        if noisy: w=[x if R.random()>noisy else typo(x) for x in w]
        a=len(s.t)
        for i,x in enumerate(w): s.t.append(x); s.y.append(TAGS.index(("B-" if i==0 else "I-")+tag) if tag else 0); s.n.append(-1)
        return (a,len(s.t))
def clause(o,l,held,noise,slots):
    T={"e":EN,"g":HG,"d":DV}[l]
    k=R.choices("bimpta",[42,20,16,9,7,6])[0]; h=l=="d"
    if k in "bim" and R.random()<.07: slots.append((*o.add(R.choice(GEN[l][k].split("|")),TN[k],noise),k)); return
    tpl=fill(R.choice(T[k].split("|"))); a,b=tpl.split("{"+k+"}",1) if "{"+k+"}" in tpl else ("",tpl)
    o.add(a,None,noise); e=ent(k,h,held); sp=o.add(e,TN[k],noise*1.6); slots.append((*sp,k)); o.add(b.replace("{"+k+"}",e),None,noise)
CO="Infosys|Tata Motors|Tata Steel|Wipro|Reliance Industries|Indian Railways|the railways|Maruti|BHEL|ONGC|TCS|Mahindra|a cement factory|Godrej|the post office|Coal India|Amul|Bajaj Auto|Bajaj Finance|L&T|the municipality|HAL|Birla Cement|Hero Motors|a school|Tata Power|Asian Paints|the army".split("|")
WHY="for salary|for pension|for the house loan|for daily use|for savings|in our town|since 1998|for tax|near the market|for the children".split("|")
# Patterns: {X}{Y}{Z} organisations; the letter after each gives the nominee: y, n, u; "-" means not theirs.
PAT={"e":["never had anything at {X-}, only {Yu}","not {X-} but {Yu}","{X-} said no, it was {Yu}","there is nothing in {X-}, everything is in {Yu}","the {Xy} account has {R} as nominee but the {Yn} one has none","the {Xn} one has nobody, the {Yy} one has {R} as nominee","{Xy} and {Yn}, nominee only in {Xy}","{Xy} has a nominee, {Yn} does not","{Xy} has a nominee but {Yn} doesn't","{Xn} has no nominee. {Yy} does, it is {R}","both {Xu} and {Yu}, and one more in {Zu}","one in {Xu} and one in {Yu}","a {Xu} and a {Yu} one too","{Xu} {Y9}, {Yu} {Y9}","{Xu} {Y9} and {Yu} {Y9}","accounts: {Xu}, {Yu}, {Zu}","{Xn} and {Yn}, neither has a nominee","{Xy} and {Yy}, I am nominee in each","{W} moved from {X-} to {Yu}","{X-} became {Yu}","it was {X-} earlier, now it is {Yu}","old {X-} passbook, now {Yu}","{X-} merged into {Yu}","{W} moved everything from {X-} to {Yu}, {R} is nominee there".replace("{Yu}, {R}","{Yy}, {R}"),"{W} banked with {X-} for years but moved everything to {Yy}, {R} is the nominee there","used {X-} before, but now only {Yu}","the {X-} one is now {Yu}","{Xy} policy and {Yy} account, {R} is nominee in all of them","for {Xy} the nominee is {R}, for {Yn} nothing was filled","{Xy}, nominee {R}. {Yn}, nominee blank","one at {Xy} with {R} as nominee and one at {Yn} with none","{Xu} is the bank and {Yu} too, nothing else","{W} asked {X-}, they had no record, then found {Yu}","{W} worked for {C} and saved in {Xu}","{W} worked for {C}, salary in {Xu}","{C} was the employer, {Xu} the bank","{W} was a clerk in {X-} but saved with {Yu}"],
"g":["{X-} me kuch nahi, sirf {Yu} me hai","{X-} nahi, {Yu} tha","{Xy} me nominee hai, {Yn} me nahi","{Xy} me nominee hai par {Yn} me nahi hai","{Xy} aur {Yn} dono me khata hai, {Xy} me nominee {G} hai aur {Yn} me nahi","{Xn} aur {Yy}, {Xn} me nominee nahi, {Yy} me hai","{Xn} me nominee nahi hai lekin {Yy} me {G} hai","{Xu} aur {Yu} dono me khata","ek {Xu} me aur ek {Yu} me","teen khate: {Xu}, {Yu}, {Zu}","{H} {C} me kaam karte the, khata {Xu} me","pehle {X-} tha ab {Yu} hai","{H} ka khata {X-} me tha ab {Yu} ho gaya","{X-} ab {Yu} ban gaya","{Xy} aur {Yy}, nominee sab me {G} hai","{Xy} me khata tha, {Yy} bhi tha, sab me nominee {G} hai","{Xn} aur {Yn}, kisi me nominee nahi"],
"d":["{X-} में कुछ नहीं, सिर्फ {Yu} में है","{Xy} में नॉमिनी है, {Yn} में नहीं","{Xu} और {Yu} दोनों में खाता","एक {Xu} में और एक {Yu} में"]}
BACK={"e":[("no nominee in the {k}","n"),("nominee is there in the {k}","y"),("the {k} has no nominee","n"),("nominee only in the {k}","y"),("{R} is nominee in the {k}","y"),("the {k} has {R} as nominee","y"),("in the {k} there is no nominee","n")],"g":[("{k} me nominee nahi hai","n"),("{k} me nominee {G} hai","y"),("nominee sirf {k} me hai","y")],"d":[("{k} में नॉमिनी नहीं है","n"),("{k} में नॉमिनी {E} है","y")]}
KN={"e":dict(b=["bank","account","bank account"],i=["policy","insurance"]),"g":dict(b=["bank","khata","account"],i=["policy","bima"]),"d":dict(b=["बैंक","खाते"],i=["पॉलिसी","बीमा"])}
def pattern(held):
    l=R.choices("egd",[60,28,12])[0]; noise=R.choice([0,0,0,.05,.12]); o=Out(); h=l=="d"; per=[]
    if R.random()<.35: o.add(filler(l),None,noise); o.add(".")
    if R.random()<.3:
        b,i=ent("b",h,held),ent("i",h); q,v=R.choice(BACK[l]); kk=R.choice("bi"); nb,ni=(v,"u") if kk=="b" else ("u",v)
        if "only" in q or "sirf" in q: nb,ni=("y","n") if kk=="b" else ("n","y")
        ks=[("b",b,nb),("i",i,ni)]; R.shuffle(ks)
        for j,(k,e,n) in enumerate(ks):
            t=R.choice(["{W} had ","","an account in " if k=="b" else "a policy from "] if l=="e" else [""]); o.add(fill(t),None,noise); per.append((*o.add(e,TN[k],noise),n)); o.add({"e":{"b":R.choice([" account",""]),"i":" policy"},"g":{"b":" me khata","i":" ki policy"},"d":{"b":" में खाता","i":" की पॉलिसी"}}[l][k],None,noise); o.add(R.choice(["and",","] if l=="e" else ["aur",","] if l=="g" else ["और",","]) if j==0 else R.choice([",","."]))
        o.add(fill(q.replace("{k}",R.choice(KN[l][kk]))),None,noise)
    else:
        p=R.choice(PAT[l]); p=p.replace("{C}",R.choice(CO)); 
        while "{Y9}" in p: p=p.replace("{Y9}",R.choice(WHY),1)
        kd={c:("b" if R.random()<.75 else "i") for c in "XYZ"}
        if re.search("account|khata|bank|खाता",p): kd=dict.fromkeys("XYZ","b")
        nm={c:ent(kd[c],h,held) for c in "XYZ"}; p=fill(p)
        for part in re.split(r"(\{[XYZ][ynu-]\})",p):
            m=re.match(r"\{([XYZ])([ynu-])\}",part)
            if not m: o.add(part,None,noise)
            elif m[2]=="-": o.add(nm[m[1]],None,noise)
            else: per.append((*o.add(nm[m[1]],TN[kd[m[1]]],noise),m[2]))
    if R.random()<.5: o.add(R.choice([".",",","and"] if l=="e" else [".",","])); clause_s=[]; clause(o,l,held,noise,clause_s); per+=[(a,b,"u") for a,b,k in clause_s if k in "bi"]
    if R.random()<.3: o.add(".")
    for a,b,v in per:
        for j in range(a,b): o.n[j]=dict(y=1,n=2,u=0)[v]
    return o.t[:70],o.y[:70],o.n[:70]
REALF={"e":[],"g":[],"d":[]}
def loadreal(lines):
    for x in lines:
        w=toks(x)
        if 3<=len(w)<=16: REALF["d" if re.search(r"[\u0900-\u097f]",x) else "g" if re.search(r"\b(hai|ka|ki|ke|me|mein|ko|karo|kya|se|mera|liye|hain|nahi)\b",x,re.I) else "e"].append(x)
def filler(l):
    return R.choice(REALF[l]) if REALF[l] and R.random()<.5 else fill(R.choice(FILL[l]))
def sentence(held=False):
    if R.random()<.27: return pattern(held)
    l=R.choices("egd",[58,27,15])[0]; noise=R.choice([0,0,0,.05,.12]); o=Out(); per=[]; J={"e":[",","and",".","also",", and","but",";","&","plus"],"g":["aur",",","aur ek",".","bhi","lekin"],"d":["और",",","।"]}[l]
    n=R.choices([0,1,2,3,4],[8,34,33,17,8])[0]
    if n==0 or R.random()<.3: o.add(filler(l),None,noise); o.add(R.choice([".",",","","."]))
    if R.random()<.06 and n>1:   # one remark for all
        s=[]; 
        for i in range(n): clause(o,l,held,noise,s); o.add(R.choice(J) if i<n-1 else ",")
        v=R.choice("yn"); q=fill(R.choice(NOM[l][v].split("|"))); o.add(q+{"e":" in both","g":" dono me","d":" दोनों में"}[l],None,noise)
        for a,b,k in s:
            if k in "bi": per.append((a,b,v))
        n=0
    for i in range(n):
        if R.random()<.13:
            k=R.choices("bim",[5,3,2])[0]; t=fill(R.choice([z for z in NEG[l].split("|") if k!="m" or not re.search("closed|band|बंद",z)])); a,b=t.split("{X}"); o.add(a,None,noise); o.add(ent(k,l=="d",held),None,noise); o.add(b,None,noise); o.add(R.choice(J))
        v="-"; s=[]; r=R.random()
        if r<.12 and l!="d":   # the remark comes first
            v=R.choice("yn"); e=ent("b",False,held)
            pre,post={("e","y"):(R.choice(["the nominee for the ","i am nominee at ","i am the nominee in ",R.choice(REL)+" is nominee in "]),R.choice([""," account"," deposit"])),("e","n"):(R.choice(["no nominee on the ","nobody is nominee in ","there is no nominee at ","without any nominee in "]),R.choice([" account"," deposit",""])),("g","y"):("nominee "+R.choice(HR)+" hai ",R.choice([" me"," khate me"])),("g","n"):("nominee nahi hai ",R.choice([" me"," khate me"]))}[(l,v)]
            o.add(pre,None,noise); a,b=o.add(e,"bank",noise); o.add(post + (" is "+R.choice(REL) if pre.startswith("the nominee") else ""),None,noise); per.append((a,b,v))
        else:
            clause(o,l,held,noise,s)
            if s[0][2] in "bi" and R.random()<.55:
                v=R.choices("ynu",[4,4,2])[0]; o.add(R.choice([","," ",".","and",",","with"] if l=="e" else [","," ",".","aur","par"] if l=="g" else [","," ","और","।"])); o.add(fill(R.choice(NOM[l][v].split("|"))),None,noise)
            if s[0][2] in "bi": per.append((*s[0][:2],v))
        if i<n-1: o.add(R.choice(J))
    if R.random()<.18: o.add(R.choice([".",","])); o.add(filler(l),None,noise)
    if R.random()<.35: o.add(".")
    for a,b,v in per:
        for j in range(a,b): o.n[j]={"y":1,"n":2,"u":0,"-":0}[v]
    return o.t[:70],o.y[:70],o.n[:70]
KW=re.compile(r"\bbank|\blic\b|\bjio\b|airtel|vodafone|bsnl|aa?dh?aa?r|\bpan\b|insur|policy|provident|\bpf\b|income tax|\bsbi\b|\bitr\b|\bidea\b|\bvi\b|nominee|बैंक|बीमा|आधार|पैन|एयरटेल|जियो|आयकर|एलआईसी|नॉमिनी|पॉलिसी|आइडिया",re.I)
def real():
    out=[]
    for l in ("en","hi"): out+=[json.loads(x)["text"] for x in gzip.open(f"data/massive/{l}.json.gz","rt",encoding="utf8")]
    for f in ("train","validation"): out+=[x.split("\t")[1] for x in open(f"data/top/x/Human Annotated Data/{f}.tsv",encoding="utf8").read().splitlines()[1:] if "\t" in x]
    r=list(csv.DictReader(open("data/comi/NER_test.csv",encoding="utf8"))); c=max(r[0],key=lambda k:len(set(toks(str(r[0][k])))) if "ent" in k.lower() or "text" in k.lower() else 0)
    out+=[x[c] for x in r if x[c]]
    out=[x for x in dict.fromkeys(out) if not KW.search(x) and 1<len(toks(x))<=70]; R.shuffle(out); return out
if __name__=="__main__":
    rl=real(); test,train=rl[:3000],rl[3000:]; loadreal(train); print("real lines",len(rl),"banks",len(BANKS),"held out",len(HELD))
    D=[sentence() for _ in range(125000)]+[(toks(x),[0]*len(toks(x)),[-1]*len(toks(x))) for x in train[:22000]]; D=[d for d in D if d[0]]; R.shuffle(D)
    H=[d for d in (sentence(True) for _ in range(3000)) if d[0]]
    json.dump(dict(train=D,held=H,real=[(toks(x),[0]*len(toks(x)),[-1]*len(toks(x))) for x in test]),open("set.json","w",encoding="utf8"),ensure_ascii=False)
    for d in H[:14]: print(" ".join(w+("/"+TAGS[y]+("" if n<0 else "?yn"[n]) if y else "") for w,y,n in zip(*d)))
