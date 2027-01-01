from datetime import date,timedelta as td
import calendar
def days(y,m,a,which):
    n=calendar.monthrange(y,m)[1]; return [d for d in range(a,n+1) if which=='every' or date(y,m,d).weekday()<5]
def state(behaviour,plan,spent,today,due=None,which=None):
    """today, due: dates. What Dredda says about one line."""
    if spent>plan: return ('over',spent-plan)
    if behaviour in('at_once','in_parts'):
        if spent>=plan: return ('paid',0)
        return ('overdue' if due and today>due else 'due',plan-spent)
    if behaviour=='if_needed': return ('not needed' if spent==0 else 'used',plan-spent)
    if spent==plan: return ('finished',0)
    if not which: return ('left',plan-spent)
    allp=len(days(today.year,today.month,1,which)); left=len(days(today.year,today.month,today.day,which))
    if not left: return ('left',plan-spent)
    return ('left',plan-spent,round((plan-spent)/left),left,round(plan/allp),allp)
J=lambda d:date(2027,1,d)
print('commute 1 Jan',state('bit_by_bit',20000,0,J(1),which='work'))
print('commute mid, 12000 spent',state('bit_by_bit',20000,12000,J(18),which='work'))
print('commute end, unspent',state('bit_by_bit',20000,15000,J(31),which='work'))
print('airtime finished',state('bit_by_bit',10000,10000,J(14))); print('airtime over',state('bit_by_bit',10000,12500,J(20)))
print('rent late',state('at_once',150000,0,J(8),J(5))); print('rent paid',state('at_once',150000,150000,J(8),J(5)))
print('fees parts',state('in_parts',90000,60000,J(20),J(31))); print('fees late',state('in_parts',90000,60000,date(2027,2,1),J(31)))
print('repair',state('if_needed',30000,0,J(31)))
# the entry that crosses the line: only the part above is over
def split(plan,before,amount): o=max(0,before+amount-plan)-max(0,before-plan); return amount-o,o
print('crossing',split(10000,9000,2500),'after',split(10000,11500,1000))
assert split(10000,9000,2500)==(1000,1500) and split(10000,11500,1000)==(0,1000)
