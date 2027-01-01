# Dredda new design, as a tiny working model. Figures are always worked out from entries.
from datetime import date, timedelta as td
from collections import defaultdict
IN,OUT,MOVE,HOLD,OFF,ADJ='in','out','transfer','set_aside','off_book','adjustment'
class Bad(Exception): pass
class DB:
    def __init__(s): s.w={};s.b={};s.i={};s.e={};s.c={};s.closed=set();s.hist=[];s.n=0
    def wallet(s,id,cur='XAF',start=0):
        s.w[id]=dict(currency=cur)
        if start: s.entry(id='open-'+id,type=ADJ,date='2026-01-01',to=id,toAmount=start,reason='opening')
        return id
    def basket(s,id,type,**k): s.b[id]=dict(type=type,status='active',visibility='visible',**k); return id
    def item(s,id,basket,dir,amounts=None,repeat='once',first=None,last=None,**k):
        ok={'spending':{'out'},'income':{'in'},'savings':{'hold','out'},'transfer':{'move'},'debt':{'in','out'},'investment':{'in','out'}}
        if dir not in ok[s.b[basket]['type']]: raise Bad('direction')
        s.i[id]=dict(basket=basket,dir=dir,amounts=amounts or [],repeat=repeat,first=first,last=last,visibility='visible',**k); return id
    def entry(s,id=None,type=None,date=None,frm=None,to=None,amount=None,toAmount=None,fee=0,source=None,sourcePeriods=None,for_=None,periods=None,forAmount=None,refund=False,countsIn=None,**k):
        s.n+=1; id=id or f'e{s.n}'
        if id in s.e and s.e[id]['status']=='active': return id      # same ID saved twice: one entry
        if (amount or toAmount or 0)<=0: raise Bad('amount')
        shape={IN:(0,1),OUT:(1,0),MOVE:(1,1),HOLD:(1,1),OFF:(0,0)}
        if type in shape and shape[type]!=(int(frm is not None),int(to is not None)): raise Bad('wallets')
        if type==MOVE and frm==to: raise Bad('same wallet')
        if type==HOLD and frm!=to: raise Bad('set aside is inside one wallet')
        if type==MOVE and s.w[frm]['currency']!=s.w[to]['currency'] and toAmount is None: raise Bad('amount received')
        if type==OFF and not(source or for_): raise Bad('off book needs a link')
        for x in (source,for_):
            if x and x not in s.i: raise Bad('link')
        if type==IN and for_ and s.b[s.i[for_]['basket']]['type']=='spending' and not refund: raise Bad('refund?')
        if date[:7] in s.closed: raise Bad('closed month')
        if for_ and not periods: periods=s.pick(for_,date)
        if source and type in(IN,OFF) and not sourcePeriods: sourcePeriods=s.pick(source,date)
        s.e[id]=dict(type=type,date=date,frm=frm,to=to,amount=amount,toAmount=toAmount if toAmount is not None else amount,fee=fee,source=source,sourcePeriods=sourcePeriods or [],for_=for_,periods=periods or [],forAmount=forAmount,refund=refund,countsIn=countsIn,status='active',version=1,**k); return id
    def pick(s,i,d):   # the period is chosen when the entry is saved: that day's, else the nearest open one within one turn
        it=s.i[i]
        if it['repeat']=='once' or not it['first']: return []
        gap={'day':0,'weekday':3,'week':6}.get(it['repeat'])
        if gap is None and it['repeat']!='half': return [d[:7]]
        gap=gap if gap is not None else 14
        o=[x for x in s.dues(i,(date.fromisoformat(d)+td(gap)).isoformat())[0] if x['state']=='planned']
        ex=[x for x in o if x['key']==d]
        if ex: return [d]
        near=sorted((abs((date.fromisoformat(x['key'])-date.fromisoformat(d)).days),x['key']) for x in o if x['paid']<x['plan'])
        return [near[0][1]] if near and near[0][0]<=gap else []
    def edit(s,id,version,**k):
        e=s.e[id]
        if e['version']!=version: raise Bad('changed elsewhere')
        s.hist.append((id,dict(e))); e.update(k); e['version']+=1
    def change(s,kind,item,frm,to=None,**k): s.c[f'{item}__{frm}' if to is None else f'{item}__{frm}__{to}']=dict(kind=kind,item=item,frm=frm,to=to or frm,**k)
    A=property(lambda s:[e for e in s.e.values() if e['status']=='active'])
    # ---- figures
    def balance(s,w): return sum((e['toAmount'] if e['to']==w else 0)-((e['amount'] or 0)+e['fee'] if e['frm']==w else 0) for e in s.A)
    def bk(s,item): return s.i[item]['basket'] if item else None
    def held(s,b,w=None):
        t=0
        for e in s.A:
            if s.bk(e['for_'])==b and e['to'] and w in(None,e['to']): t+=e['toAmount']
            if s.bk(e['source'])==b and e['frm'] and w in(None,e['frm']): t-=e['amount']+e['fee']
        return t
    def free(s,w): return s.balance(w)-sum(s.held(b,w) for b,x in s.b.items() if x['type']=='savings')
    def brought(s,b): return sum(e['forAmount'] or e['toAmount'] for e in s.A if s.bk(e['source'])==b and e['type'] in(IN,OFF))
    def put(s,b): return sum(e['forAmount'] or e['amount'] for e in s.A if s.bk(e['for_'])==b and e['type'] in(OUT,OFF))
    def debt_left(s,b,interest=0):
        x,y=s.brought(b),s.put(b); return (x+interest-y) if s.b[b]['direction']=='owe' else (y+interest-x)
    def used(s,item,period=None): return sum(e['amount']+e['fee'] for e in s.A if e['source']==item and e['frm'] and (period is None or period in (e['sourcePeriods'] or [e['date'][:7]])))
    def got(s,item,period=None): return sum(e['toAmount'] for e in s.A if e['source']==item and e['type']==IN and (period is None or period in (e['sourcePeriods'] or [e['date'][:7]])))
    def key(s,i,d): return 'once' if s.i[i]['repeat']=='once' else d[:7] if s.i[i]['repeat'] in('month','quarter','year') else d
    def amount(s,i,d):
        a=[x for f,x in s.i[i]['amounts'] if f<=d]; return a[-1] if a else (s.i[i]['amounts'][0][1] if s.i[i]['amounts'] else 0)
    def dues(s,i,upto):
        it=s.i[i]; d=date.fromisoformat(it['first']); out=[]
        while d.isoformat()<=min(upto,it['last'] or '9999'):
            r=it['repeat']
            if not(r=='weekday' and d.weekday()>4):
                k=s.key(i,d.isoformat()); ch=[c for c in s.c.values() if c['item']==i and c['frm']<=k<=c['to']]
                o=dict(key=k,due=d.isoformat(),plan=s.amount(i,d.isoformat()),state='planned')
                for c in ch:
                    if c['kind'] in('skipped','missed','before'): o['state']=c['kind']
                    if c['kind']=='changed': o.update({x:c[x] for x in('due','plan') if x in c})
                out.append(o)
            if r=='once': break
            if r in('day','weekday'): d+=td(1)
            elif r=='week': d+=td(7)
            elif r=='half': d=d.replace(day=28) if d.day<28 else date(d.year+d.month//12,d.month%12+1,15)
            else:
                m=d.month-1+{'month':1,'quarter':3,'year':12}[r]; d=date(d.year+m//12,m%12+1,min(it.get('day',d.day),28))
        P=defaultdict(float); byplan={o['key']:o['plan'] for o in out}
        for e in s.A:
            if (e['for_'] if it['dir']!='in' else e['source'])!=i or (it['dir']=='in' and e['type'] not in(IN,OFF)): continue
            amt=(e['forAmount'] or (e['toAmount'] if it['dir']=='in' else e['amount']))*(-1 if e['refund'] else 1)
            ks=(e['periods'] if it['dir']!='in' else e['sourcePeriods']) or [s.key(i,e['date'])]
            for n,k in enumerate(ks):
                x=amt if n==len(ks)-1 else min(amt,byplan.get(k,0)); P[k]+=x; amt-=x
        for o in out: o['paid']=P.pop(o['key'],0)
        return out,dict(P)      # leftovers: payments that match no due day
    def income(s,m): return sum(e['toAmount'] for e in s.A if e['type']==IN and not e['refund'] and (not e['source'] or s.b[s.bk(e['source'])]['type'] in('income','investment')) and (e['countsIn'] or e['date'][:7])==m)
    def spending(s,m):
        t=0
        for e in s.A:
            if (e['countsIn'] or e['date'][:7])!=m: continue
            t+=e['fee']; ty=s.b[s.bk(e['for_'])]['type'] if e['for_'] else 'spending'
            if ty in('spending','savings') and e['type']==OUT: t+=e['amount']
            if ty=='debt' and e['type']==OUT: t+=e.get('interest',0)
            if e['refund']: t-=e['toAmount']
        return t
