"""Writes site/sample-statement.pdf, a year of one invented person's bank account.
Needs reportlab. Every name, company and number is made up."""
import random
from datetime import date, timedelta
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

random.seed(20)
events = []
def on(d, text, debit=0.0, credit=0.0): events.append((d, text, debit, credit))
def monthly(day, text, debit=0.0, credit=0.0, months=range(1, 13), until=date(2026, 12, 20)):
    for m in months:
        d = date(2026, m, day)
        if d <= until: on(d, text.format(m=d.strftime("%b").upper(), n=random.randint(100000, 999999)), debit, credit)

monthly(1, "NEFT CR-KAVR0000112-KAVERI TEXTILES LTD-SALARY {m} 2026", credit=38500)
monthly(5, "ACH D- DEEPAM LIFE INS PREM-SAMPLE{n}", debit=2140)
monthly(7, "ACH D- INDIAN CLEARING CORP-NILGIRI MF SIP {n}", debit=2500)
monthly(10, "RENT UPI-SHANTHI NIVAS-REF {n}", debit=9500)
monthly(12, "TO RD INSTALMENT 00417700{n}", debit=1500)
monthly(15, "UPI-CITY POWER SUPPLY-BILL {n}", debit=1180)
monthly(18, "APY_SAMPLE{n}_{m}2026", debit=291)
monthly(22, "BIL/NILA MOBILE/POSTPAID/{n}", debit=399)
for m, a in ((3, 5000), (6, 5000), (9, 7000), (11, 6000)): on(date(2026, m, 3), f"IMPS-{random.randint(10**11, 10**12-1)}-RAGHAV EXAMPLE-MALB0000231-SELF", debit=a)
on(date(2026, 4, 8), "LOCKER RENT 2026-27 LKR NO 114", debit=2360)
on(date(2026, 5, 28), "PMJJBY RENEWAL 2026-27", debit=436)
on(date(2026, 5, 28), "PMSBY RENEWAL 2026-27", debit=20)
on(date(2026, 8, 21), "ACH C- GODAVARI STEELS LTD-FINAL DIV 2026", credit=1240)
on(date(2026, 9, 14), "ACH C- VARUNA FOODS LTD-INT DIV", credit=310)
on(date(2026, 7, 16), "ACH D- SANJEEVANI HEALTH INSURANCE-{0}".format(random.randint(10**6, 10**7-1)), debit=11420)
for m in (3, 6, 9): on(date(2026, m, 30), "INTEREST CREDIT", credit=round(random.uniform(180, 420), 2))
shops = ["UPI-SRI GANESH STORES", "UPI-MEDPOINT PHARMACY", "POS 4000XX1234 GREEN GROCER", "UPI-CITY BUS PASS", "UPI-ANNAPURNA TIFFIN", "ATM WDL-MAIN ROAD"]
d = date(2026, 1, 2)
while d < date(2026, 12, 19):
    s = random.choice(shops); a = random.choice([500, 1000, 2000]) if s.startswith("ATM") else round(random.uniform(40, 900), 2)
    on(d, f"{s}-{random.randint(10**8, 10**9-1)}", debit=a); d += timedelta(days=random.randint(3, 8))
on(date(2026, 12, 22), "ACH D- FILMHOUSE STREAMING", debit=299)
events.sort(key=lambda e: e[0])

c = canvas.Canvas("site/sample-statement.pdf", pagesize=A4, invariant=1)
c.setTitle("Sample statement (invented)"); c.setAuthor("Afterword")
W, H = A4; balance = 64210.55; page = 0; y = 0
money = lambda v: "{:,}".format(int(v)) if False else indian(v)
def indian(v):
    whole, cents = f"{v:.2f}".split("."); head, tail = whole[:-3], whole[-3:]
    parts = []
    while len(head) > 2: parts.insert(0, head[-2:]); head = head[:-2]
    if head: parts.insert(0, head)
    return ",".join(parts + [tail]) + "." + cents
def new_page():
    global page, y
    if page: c.showPage()
    page += 1; y = H - 50
    c.setFont("Helvetica-Bold", 15); c.drawString(40, y, "SAHYADRI BANK"); c.setFont("Helvetica", 8); c.drawRightString(W - 40, y, "SAMPLE. EVERY NAME AND NUMBER IS INVENTED"); y -= 22
    if page == 1:
        for a, b in (("Account Name : MR RAGHAV EXAMPLE", "IFSC : SAHY0000142"), ("Account No : XXXXXXXX0142", "Branch : MAIN ROAD"), ("Account Type : SAVINGS", "Nominee : NOT REGISTERED"), ("Period : 01/01/2026 to 24/12/2026", "Opening Balance : 64,210.55")):
            c.drawString(40, y, a); c.drawString(330, y, b); y -= 12
        y -= 8
    c.setFont("Helvetica-Bold", 8)
    for x, t in ((40, "Date"), (95, "Narration")): c.drawString(x, y, t)
    for x, t in ((400, "Withdrawal"), (475, "Deposit"), (555, "Balance")): c.drawRightString(x, y, t)
    c.line(40, y - 4, 555, y - 4); y -= 17; c.setFont("Helvetica", 8)
new_page()
for d, text, debit, credit in events:
    balance = round(balance - debit + credit, 2)
    lines = [text[i:i + 44] for i in range(0, len(text), 44)]
    if y - 10 * len(lines) < 45: new_page()
    c.drawString(40, y, d.strftime("%d/%m/%y")); c.drawString(95, y, lines[0])
    if debit: c.drawRightString(400, y, indian(debit))
    if credit: c.drawRightString(475, y, indian(credit))
    c.drawRightString(555, y, indian(balance))
    for extra in lines[1:]: y -= 10; c.drawString(95, y, extra)
    y -= 14
c.setFont("Helvetica-Oblique", 7); c.drawString(40, 30, "Sahyadri Bank is not a real bank. Made for the Afterword demonstration."); c.save()
print(len(events), "rows,", page, "pages, closing", balance)
