from model import *
def base():
    d=DB(); d.wallet('MTN',start=45000); d.wallet('CSH',start=35000); d.basket('B','spending'); d.item('food','B','out',[('2026-01',50000)],'month','2026-01-01'); return d
def explain(d,a,x):   # real entry covers x of unexplained entry a
    e=d.e[a]; left=e['amount' if e['frm'] else 'toAmount']-x
    d.edit(a,e['version'],**({'status':'deleted'} if left==0 else {'amount':left,'toAmount':left}))
# 1 missing 10 000, 7 000 explained later, then the rest
d=base(); a=d.entry(type=ADJ,date='2026-12-15',frm='MTN',amount=10000); assert d.balance('MTN')==35000 and d.spending('2026-12')==0
d.entry(type=OUT,date='2026-12-13',frm='MTN',amount=7000,for_='food'); explain(d,a,7000); assert d.balance('MTN')==35000 and d.spending('2026-12')==7000
d.entry(type=OUT,date='2026-12-14',frm='MTN',amount=3000); explain(d,a,3000); assert d.balance('MTN')==35000 and d.spending('2026-12')==10000
# 2 extra money
d=base(); a=d.entry(type=ADJ,date='2026-12-15',to='CSH',amount=5000); assert d.balance('CSH')==40000 and d.income('2026-12')==0
# 3 one forgotten transfer explains two gaps
d=base(); a=d.entry(type=ADJ,date='2026-12-15',frm='MTN',amount=10000); b=d.entry(type=ADJ,date='2026-12-15',to='CSH',amount=10000)
d.entry(type=MOVE,date='2026-12-12',frm='MTN',to='CSH',amount=10000); explain(d,a,10000); explain(d,b,10000)
assert (d.balance('MTN'),d.balance('CSH'),d.spending('2026-12'))==(35000,45000,0)
# 4 backdated entry not linked: balance goes wrong
d=base(); d.entry(type=ADJ,date='2026-12-15',frm='MTN',amount=10000); d.entry(type=OUT,date='2026-12-13',frm='MTN',amount=7000); print('unlinked late entry leaves MTN at',d.balance('MTN'),'real 35000'); print('ok')
