from model import *
class S(DB):
    def item(s,id,basket,dir,*a,**k):
        if dir=='hold' and s.b[basket].get('self'):
            t=s.b[basket]['type']; s.b[basket]['type']='savings'; r=super().item(id,basket,dir,*a,**k); s.b[basket]['type']=t; return r
        return super().item(id,basket,dir,*a,**k)
    def put_back(s,b): return sum(e['toAmount'] for e in s.A if s.bk(e['for_'])==b and e['type'] in(HOLD,MOVE))+sum(e['amount'] for e in s.A if s.bk(e['for_'])==b and e['type']==OFF)
    def self_left(s,b): return s.brought(b)-s.put_back(b)
    def free(s,w): return s.balance(w)-sum(s.held(b,w) for b,x in s.b.items() if x['type']=='savings' or x.get('self'))
def base():
    d=S(); d.wallet('EVD',start=300000); d.basket('B','spending'); d.item('pocket','B','out',[('2026-01',30000)],'month','2027-01-01')
    d.basket('Me','debt',direction='owe',self=True); d.item('owe','Me','in'); d.item('back','Me','hold'); return d
d=base()
# unplanned 40 000, added to what you owe yourself
d.entry(type=OUT,date='2027-01-10',frm='EVD',amount=40000,why='necessary',group='g'); d.entry(type=OFF,date='2027-01-10',amount=40000,source='owe',group='g')
assert (d.balance('EVD'),d.spending('2027-01'),d.self_left('Me'),d.free('EVD'))==(260000,40000,40000,260000)
# February: cut pocket money to 20 000 and put 10 000 back
d.change('changed','pocket','2027-02',plan=20000); d.entry(type=HOLD,date='2027-02-28',frm='EVD',to='EVD',amount=10000,for_='back')
assert (d.balance('EVD'),d.spending('2027-02'),d.self_left('Me'),d.free('EVD'),d.held('Me'))==(260000,0,30000,250000,10000)
# a later emergency uses what was put back
d.entry(type=OUT,date='2027-03-02',frm='EVD',amount=8000,source='back'); assert d.held('Me')==2000 and d.self_left('Me')==30000
# let the rest go
d.entry(type=OFF,date='2027-03-03',amount=30000,for_='back',reason='let go'); assert d.self_left('Me')==0 and d.held('Me')==2000 and d.balance('EVD')==252000
# delete the expense and its pair together
d=base(); ids=[d.entry(type=OUT,date='2027-01-10',frm='EVD',amount=40000,group='g'),d.entry(type=OFF,date='2027-01-10',amount=40000,source='owe',group='g')]
[d.edit(i,1,status='deleted') for i in ids]; assert d.self_left('Me')==0 and d.balance('EVD')==300000
print('all hold')
