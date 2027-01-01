from model import *
R=[]
def T(name):
    def d(f):
        try: f(); R.append((name,'ok'))
        except Exception as x: R.append((name,f'BREAKS {type(x).__name__} {x}'))
    return d
def refuse(f,*a,**k):
    try: f(*a,**k)
    except Bad: return
    raise AssertionError('should be refused')
def base():
    d=DB(); d.wallet('EVD',start=300000); d.wallet('MTN',start=100000); d.wallet('SAV'); d.wallet('USD','USD')
    d.basket('Pay','income'); d.item('salary','Pay','in',[('2026-01',400000)],'month','2026-01-25')
    d.basket('Bills','spending'); d.item('power','Bills','out',[('2026-01',20000)],'month','2026-01-10')
    d.basket('Roof','savings'); d.item('roof','Roof','hold'); d.basket('Trip','savings'); d.item('trip','Trip','hold')
    return d
@T('sign: transfer with fee')
def _():
    d=base(); d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='MTN',amount=50000,fee=500)
    assert d.balance('EVD')==249500 and d.balance('MTN')==150000 and d.spending('2026-12')==500
@T('fee on a normal payment')
def _():
    d=base(); d.entry(type=OUT,date='2026-12-01',frm='MTN',amount=20000,fee=200,for_='power'); assert d.spending('2026-12')==20200 and d.dues('power','2026-12-31')[0][-1]['paid']==20000
@T('exchange XAF to USD')
def _():
    d=base(); refuse(d.entry,type=MOVE,date='2026-12-01',frm='EVD',to='USD',amount=61000)
    d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='USD',amount=61000,toAmount=100); assert d.balance('USD')==100 and d.balance('EVD')==239000
@T('24 USD item paid in XAF is fully paid')
def _():
    d=base(); d.item('sub','Bills','out',[('2026-01',24)],'month','2026-01-05',currency='USD'); d.entry(type=OUT,date='2026-12-05',frm='EVD',amount=14700,for_='sub',forAmount=24)
    assert d.dues('sub','2026-12-31')[0][-1]['paid']==24 and d.balance('EVD')==285300
@T('save, move a goal inside one wallet, spend it')
def _():
    d=base(); d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='SAV',amount=80000,for_='roof'); d.entry(type=HOLD,date='2026-12-02',frm='SAV',to='SAV',amount=30000,source='roof',for_='trip')
    assert (d.balance('SAV'),d.held('Roof'),d.held('Trip'),d.free('SAV'))==(80000,50000,30000,0)
    d.entry(type=OUT,date='2026-12-03',frm='SAV',amount=20000,source='roof',for_='power'); assert d.held('Roof')==30000 and d.free('SAV')==0
@T('goal kept in the everyday wallet')
def _():
    d=base(); d.entry(type=HOLD,date='2026-12-01',frm='EVD',to='EVD',amount=100000,for_='roof'); assert d.balance('EVD')==300000 and d.free('EVD')==200000 and d.spending('2026-12')==0
@T('spending from a savings wallet with no goal named is seen')
def _():
    d=base(); d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='SAV',amount=80000,for_='roof'); d.entry(type=OUT,date='2026-12-02',frm='SAV',amount=30000); assert d.free('SAV')==-30000
@T('goal moved to another bank keeps its total')
def _():
    d=base(); d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='SAV',amount=80000,for_='roof'); d.entry(type=MOVE,date='2026-12-02',frm='SAV',to='MTN',amount=80000,source='roof',for_='roof')
    assert d.held('Roof')==80000 and d.held('Roof','MTN')==80000 and d.held('Roof','SAV')==0
@T('salary paid straight into a savings goal')
def _():
    d=base(); d.entry(type=IN,date='2026-12-25',to='SAV',amount=400000,source='salary',for_='roof'); assert d.held('Roof')==400000 and d.income('2026-12')==400000 and d.got('salary')==400000
@T('salary of 24 Dec counts in January')
def _():
    d=base(); d.entry(type=IN,date='2026-12-24',to='EVD',amount=400000,source='salary',sourcePeriods=['2027-01'],countsIn='2027-01')
    assert d.income('2026-12')==0 and d.income('2027-01')==400000 and d.dues('salary','2027-01-31')[0][-1]['paid']==400000 and d.balance('EVD')==700000
    d.entry(type=OUT,date='2026-12-26',frm='EVD',amount=50000,source='salary',sourcePeriods=['2027-01'],countsIn='2027-01'); assert d.used('salary','2027-01')==50000 and d.used('salary','2026-12')==0
@T('issue 33: TV stand bought in December for a March item')
def _():
    d=base(); d.item('tv','Bills','out',[('2026-01',50000)],'once','2027-03-31'); d.entry(type=OUT,date='2026-12-22',frm='EVD',amount=55000,for_='tv'); o,l=d.dues('tv','2027-12-31'); assert o[0]['paid']==55000 and not l
@T('issue 16: deleting the payment un-pays the item')
def _():
    d=base(); e=d.entry(type=OUT,date='2026-12-10',frm='EVD',amount=20000,for_='power'); d.edit(e,1,status='deleted'); assert d.dues('power','2026-12-31')[0][-1]['paid']==0 and d.balance('EVD')==300000
@T('issue 18: skip then bring back')
def _():
    d=base(); d.change('skipped','power','2026-12'); assert d.dues('power','2026-12-31')[0][-1]['state']=='skipped'; d.c.clear(); assert d.dues('power','2026-12-31')[0][-1]['state']=='planned'
@T('two phones skip the same month: one record')
def _():
    d=base(); d.change('skipped','power','2026-12'); d.change('skipped','power','2026-12'); assert len(d.c)==1
@T('issue 22: due date moved into the next month, payment stays with it')
def _():
    d=base(); d.change('changed','power','2026-12',due='2027-01-03'); d.entry(type=OUT,date='2027-01-03',frm='EVD',amount=20000,for_='power',periods=['2026-12']); o,l=d.dues('power','2027-01-31'); assert o[11]['paid']==20000 and o[11]['due']=='2027-01-03' and o[12]['paid']==0
@T('new amount from June leaves the past alone')
def _():
    d=base(); d.i['power']['amounts'].append(('2026-06',25000)); o,_=d.dues('power','2026-12-31'); assert o[4]['plan']==20000 and o[5]['plan']==25000
@T('rent paid 3 months at once')
def _():
    d=base(); d.entry(type=OUT,date='2026-10-10',frm='EVD',amount=60000,for_='power',periods=['2026-10','2026-11','2026-12']); assert [x['paid'] for x in d.dues('power','2026-12-31')[0][-3:]]==[20000]*3
@T('part payments')
def _():
    d=base(); [d.entry(type=OUT,date=f'2026-12-{x}',frm='EVD',amount=8000,for_='power') for x in(10,20)]; assert d.dues('power','2026-12-31')[0][-1]['paid']==16000
@T('refund lowers spending, is not income')
def _():
    d=base(); d.entry(type=OUT,date='2026-12-10',frm='EVD',amount=20000,for_='power'); refuse(d.entry,type=IN,date='2026-12-12',to='EVD',amount=5000,for_='power'); d.entry(type=IN,date='2026-12-12',to='EVD',amount=5000,for_='power',refund=True)
    assert d.spending('2026-12')==15000 and d.income('2026-12')==0 and d.dues('power','2026-12-31')[0][-1]['paid']==15000
def debt(d,dir='owe'): d.basket('Loan','debt',direction=dir); d.item('lin','Loan','in' if dir=='owe' else 'out'); d.item('rep','Loan','out' if dir=='owe' else 'in',[('2026-01',50000)],'month','2026-11-15')
@T('loan received, spent, repaid')
def _():
    d=base(); debt(d); d.entry(type=IN,date='2026-10-01',to='EVD',amount=200000,source='lin'); d.entry(type=OUT,date='2026-10-05',frm='EVD',amount=20000,source='lin',for_='power'); d.entry(type=OUT,date='2026-11-15',frm='EVD',amount=50000,for_='rep',interest=4000)
    assert d.debt_left('Loan',10000)==160000 and d.income('2026-10')==0 and d.spending('2026-11')==4000
@T('repayment made outside Dredda')
def _():
    d=base(); debt(d); d.entry(type=OFF,date='2026-01-01',amount=200000,source='lin',reason='already owed'); d.entry(type=OFF,date='2026-11-15',amount=50000,for_='rep'); assert d.debt_left('Loan')==150000 and d.balance('EVD')==300000
@T('lender pays the shop directly')
def _():
    d=base(); debt(d); d.item('car','Bills','out',[('2026-01',900000)],'once','2026-10-01'); d.entry(type=OFF,date='2026-10-01',amount=900000,source='lin',for_='car'); assert d.debt_left('Loan')==900000 and d.dues('car','2026-12-31')[0][0]['paid']==900000 and d.balance('EVD')==300000
@T('money lent and paid back')
def _():
    d=base(); debt(d,'owed'); d.entry(type=OUT,date='2026-10-01',frm='EVD',amount=100000,for_='lin'); d.entry(type=IN,date='2026-11-15',to='EVD',amount=50000,source='rep'); assert d.debt_left('Loan')==50000 and d.income('2026-11')==0 and d.spending('2026-10')==0
@T('Akwa tontine: 168 due, 146 paid, 21 missed')
def _():
    d=base(); d.basket('Akwa','investment'); d.item('ak','Akwa','out',[('2026-07-01',5050)],'day','2026-07-01')
    d.change('before','ak','2026-07-01','2026-10-05'); d.change('missed','ak','2026-08-10','2026-08-23'); d.change('missed','ak','2026-11-16','2026-11-22')
    x=date(2026,10,6)
    while x<date(2026,12,15):
        k=x.isoformat(); x+=td(1)
        if '2026-11-16'<=k<='2026-11-22' or k in('2026-12-02','2026-12-03','2026-12-11','2026-12-12','2026-12-04','2026-12-10'): continue
        d.entry(type=OUT,date=k,frm='MTN',amount=5050,for_='ak')
    for k,ps in(('2026-12-04',('02','03','04')),('2026-12-10',('10','11','12'))): d.entry(type=OUT,date=k,frm='MTN',amount=15150,for_='ak',periods=['2026-12-'+p for p in ps])
    o,l=d.dues('ak','2026-12-15'); paid=[v for v in o if v['state']=='before' or v['paid']>=v['plan']]; assert (len(o),len(paid),sum(v['state']=='missed' for v in o),l)==(168,146,21,{}),(len(o),len(paid))
@T('issue 31: a weekday return keeps its own day')
def _():
    d=base(); d.basket('Bv','investment'); d.item('ret','Bv','in',[('2026-01',5050)],'weekday','2026-12-21'); d.entry(type=IN,date='2026-12-29',to='EVD',amount=5050,source='ret',sourcePeriods=['2026-12-24']); o={x['key']:x['paid'] for x in d.dues('ret','2026-12-31')[0]}; assert len(o)==9 and o['2026-12-24']==5050 and o['2026-12-21']==0
@T('one return covers several days')
def _():
    d=base(); d.basket('Bv','investment'); d.item('ret','Bv','in',[('2026-01',5050)],'weekday','2026-12-21'); d.entry(type=IN,date='2026-12-22',to='EVD',amount=10100,source='ret',sourcePeriods=['2026-12-21','2026-12-22']); o={x['key']:x['paid'] for x in d.dues('ret','2026-12-31')[0]}; assert o['2026-12-21']==5050==o['2026-12-22'],o
@T('reinvest returns')
def _():
    d=base(); d.basket('Farm','investment'); d.item('cap','Farm','out'); d.item('ret','Farm','in',[('2026-01',25000)],'month','2026-07-01'); d.entry(type=OUT,date='2026-06-01',frm='EVD',amount=200000,for_='cap'); d.entry(type=IN,date='2026-07-01',to='EVD',amount=25000,source='ret'); d.entry(type=OUT,date='2026-07-02',frm='EVD',amount=25000,source='ret',for_='cap')
    assert d.put('Farm')==225000 and d.brought('Farm')==25000 and d.got('ret')-d.used('ret')==0
@T('issue 30: income turned into a return keeps its payments')
def _():
    d=base(); d.item('bl','Pay','in',[('2026-01',5000)],'month','2026-10-01'); d.entry(type=IN,date='2026-11-01',to='EVD',amount=5000,source='bl'); d.basket('Bv','investment'); d.i['bl']['basket']='Bv'; assert d.brought('Bv')==5000
@T('balance check gap, later explained')
def _():
    d=base(); a=d.entry(type=ADJ,date='2026-12-15',frm='MTN',amount=10000,check='c1',reason='unexplained'); assert d.balance('MTN')==90000 and d.spending('2026-12')==0
    d.entry(type=OUT,date='2026-12-13',frm='MTN',amount=7000,explains=a); d.edit(a,1,amount=3000); assert d.balance('MTN')==90000 and d.spending('2026-12')==7000
@T('same entry sent twice by a bad connection')
def _():
    d=base(); [d.entry(id='x1',type=OUT,date='2026-12-01',frm='EVD',amount=1000) for _ in(1,2)]; assert d.balance('EVD')==299000
@T('two phones edit one entry')
def _():
    d=base(); e=d.entry(type=OUT,date='2026-12-01',frm='EVD',amount=1000); d.edit(e,1,amount=2000); refuse(d.edit,e,1,amount=3000); assert d.balance('EVD')==298000 and len(d.hist)==1
@T('schedule changed after payments: unmatched payment is seen')
def _():
    d=base(); d.item('gym','Bills','out',[('2026-01',1000)],'week','2026-12-07'); d.entry(type=OUT,date='2026-12-07',frm='EVD',amount=1000,for_='gym'); d.i['gym']['first']='2026-12-09'; o,l=d.dues('gym','2026-12-31'); assert l=={'2026-12-07':1000}
@T('late entry in a closed month')
def _():
    d=base(); d.closed.add('2026-11'); refuse(d.entry,type=OUT,date='2026-11-30',frm='EVD',amount=1000)
@T('goal spent with a fee')
def _():
    d=base(); d.entry(type=MOVE,date='2026-12-01',frm='EVD',to='SAV',amount=50000,for_='roof'); d.entry(type=MOVE,date='2026-12-02',frm='SAV',to='EVD',amount=49500,fee=500,source='roof'); assert d.held('Roof')==0 and d.balance('SAV')==0
@T('weekly payment made a day late, no period named')
def _():
    d=base(); d.item('gym','Bills','out',[('2026-01',1000)],'week','2026-12-07'); d.entry(type=OUT,date='2026-12-08',frm='EVD',amount=1000,for_='gym'); o,l=d.dues('gym','2026-12-31'); assert o[0]['paid']==1000,(l)
@T('paid twice a month')
def _():
    d=base(); d.item('wage','Pay','in',[('2026-01',90000)],'half','2026-12-15'); [d.entry(type=IN,date=x,to='EVD',amount=90000,source='wage') for x in('2026-12-15','2026-12-29')]; assert [x['paid'] for x in d.dues('wage','2026-12-31')[0]]==[90000,90000]
@T('extra payment with nothing open')
def _():
    d=base(); d.item('gym','Bills','out',[('2026-01',1000)],'week','2026-12-07'); [d.entry(type=OUT,date='2026-12-07',frm='EVD',amount=1000,for_='gym') for _ in(1,2)]; o,l=d.dues('gym','2026-12-08'); assert o[0]['paid']==2000 and not l
@T('one receipt, two baskets')
def _():
    d=base(); d.item('gift','Bills','out',[('2026-01',5000)],'once','2026-12-20'); [d.entry(type=OUT,date='2026-12-20',frm='EVD',amount=a,for_=f,group='g1') for a,f in((20000,'power'),(5000,'gift'))]; assert d.spending('2026-12')==25000
@T('expense part from salary, part from savings')
def _():
    d=base(); d.entry(type=HOLD,date='2026-12-01',frm='EVD',to='EVD',amount=10000,for_='roof'); [d.entry(type=OUT,date='2026-12-20',frm='EVD',amount=a,source=f,for_='power',group='g') for a,f in((12000,'salary'),(8000,'roof'))]; assert d.held('Roof')==2000 and d.dues('power','2026-12-31')[0][-1]['paid']==20000
@T('loan used to repay another loan')
def _():
    d=base(); debt(d); d.basket('L2','debt',direction='owe'); d.item('l2in','L2','in'); d.entry(type=IN,date='2026-10-01',to='EVD',amount=200000,source='lin'); d.entry(type=IN,date='2026-11-01',to='EVD',amount=150000,source='l2in'); d.entry(type=OUT,date='2026-11-15',frm='EVD',amount=150000,source='l2in',for_='rep'); assert d.debt_left('Loan')==50000 and d.debt_left('L2')==150000 and d.spending('2026-11')==0
@T('forgiven debt')
def _():
    d=base(); debt(d); d.entry(type=OFF,date='2026-01-01',amount=200000,source='lin'); d.entry(type=OFF,date='2026-12-01',amount=200000,for_='rep',reason='forgiven'); assert d.debt_left('Loan')==0 and d.spending('2026-12')==0
for r in R: print(f'{r[1]:<8} {r[0]}') if r[1]=='ok' else print(r[1],'|',r[0])
print(sum(r[1]=='ok' for r in R),'of',len(R))
