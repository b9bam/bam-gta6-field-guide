def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def cr(a,b):
    la,lb=lum(a),lum(b)
    if la<lb: la,lb=lb,la
    return (la+0.05)/(lb+0.05)
def mix(fg,bg,a):
    f=[int(fg[i:i+2],16) for i in (1,3,5)]; b=[int(bg[i:i+2],16) for i in (1,3,5)]
    return '#%02X%02X%02X'%tuple(round(a*x+(1-a)*y) for x,y in zip(f,b))
T=dict(night='#1A1033',panel='#2B1450',panel2='#35185E',white='#FFFFFF',muted='#C9B8E8',gold='#FFC94A',teal='#19D3C5',orange='#FF8A3D',pink='#FF3E9A',pinklt='#FF7AB8')
T['line']=mix('#FFC94A','#1A1033',.6)
if __name__=='__main__':
    print(T['line'])
    for bg in ('night','panel','panel2'):
        print(bg,{k:round(cr(T[k],T[bg]),2) for k in ('white','muted','gold','teal','orange','pink','pinklt','line')})
    for bg in ('pink','orange','gold','teal','white'):
        print('on',bg,{k:round(cr(T[k],T[bg]),2) for k in ('night','white')})
    G={'A':'#5EE08A','B':'#FF6B6B','X':'#5AA9FF','Y':'#FFC94A'}
    for k,v in G.items(): print(k,v,{b:round(cr(v,T[b]),2) for b in('night','panel','panel2')})
    print('disabled muted-dim #8F82AD', {b:round(cr('#8F82AD',T[b]),2) for b in('night','panel')})
    print('sel panel2 vs panel',round(cr(T['panel2'],T['panel']),2),'panel vs night',round(cr(T['panel'],T['night']),2))
    print('line on panel', round(cr(T['line'],T['panel']),2), 'on panel2', round(cr(T['line'],T['panel2']),2))
    print('white on night glyph letter',round(cr('#FFFFFF','#1A1033'),2))
    print('teal on white', round(cr('#19D3C5','#FFFFFF'),2), 'night on white 18.01')
    print('dark teal text on white?', round(cr('#0B6E66','#FFFFFF'),2))
    print('og: gold on night',round(cr(T['gold'],T['night']),2))
    print('checkbox fill teal w/ night check', round(cr('#19D3C5','#1A1033'),2))
    print('error text orange on panel', round(cr(T['orange'],T['panel']),2))
