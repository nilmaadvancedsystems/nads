# A vida da maquete: pessoas, cachorro, bicicletas, motos e carros que andam. Tudo se repete a cada T segundos sem emenda:
# quem anda por um caminho comprido aparece em k cópias iguais, e cada cópia termina a volta onde a seguinte começou.
T=10.0; FPS=60; NQ=int(T*FPS); rv=random.Random(77); POSES=16      # entre uma pose e a outra o filme calcula as do meio (filmar.py)
PELE2=['#C98E6B','#8A5A3E','#E3B08C','#A8714E','#6E4630']; CABELO=['#2B1A17','#4A2D22','#1E1A1C','#6B4326']; CAMISA=['#D8323A','#F2C14E','#3F86C8','#FFFFFF','#4FA878','#E5338A','#7A1620','#F58A4B','#7B5BC4','#36B3B0']; CALCA=['#3E4A63','#5C2B30','#6B5B55','#2B2427','#4F6FA0','#C9B79C']
def corpo_gente(fase,cam,cal,pel,cab,tipo):
    """uma pessoa andando para +x, em uma das poses do passo"""
    a=2*math.pi*fase; mc,ml,mp,mh=mat(cam,.7),mat(cal,.7),mat(pel,.6),mat(cab,.75); sap=mat('#3A2E30',.6); bob=.035*abs(math.cos(a))
    if tipo=='parado': a=math.pi/2; bob=0
    zq=.8+bob
    for s in (-1,1):
        th=.52*math.sin(a)*s if tipo!='parado' else 0; jo=max(0,math.cos(a)*s)*.75 if tipo!='parado' else 0
        jx,jz=.42*math.sin(th),zq-.42*math.cos(th); px,pz=jx+.4*math.sin(th-jo),jz-.4*math.cos(th-jo)
        cil((0,s*.1,zq),(jx,s*.1,jz),.105,mp if tipo=='vestido' else ml,8,.09); cil((jx,s*.1,jz),(px,s*.1,pz),.09,mp if tipo in('vestido','bermuda') else ml,8,.07); bola(px+.06,s*.1,pz+.02,.095,sap,1.6,.9,.7,2)
        ab=-.55*math.sin(a)*s if tipo!='parado' else .05*s; ox,oz=.24*math.sin(ab),1.33+bob-.26*math.cos(ab); mx,mz=ox+.24*math.sin(ab+.45),oz-.24*math.cos(ab+.45)
        cil((0,s*.27,1.33+bob),(ox,s*.3,oz),.075,mc,8); cil((ox,s*.3,oz),(mx,s*.3,mz),.06,mp,8); bola(mx,s*.3,mz,.07,mp,sub=2)
        if tipo=='sacola' and s==1: cx(mx-.16,mx+.16,-s*.3-.06 if False else s*.3-.06,s*.3+.06,mz-.48,mz-.08,mat('#F2C14E',.6),.03)
    cil((0,0,.78+bob),(0,0,1.4+bob),.24,mc,14,.2); bola(0,0,1.38+bob,.2,mc,1,1.25,.6,2)
    if tipo=='vestido': cil((0,0,.48+bob),(0,0,1.12+bob),.37,mc,16,.2)
    bola(.01,0,1.68+bob,.205,mp,sub=3); bola(-.035,0,1.735+bob,.215,mh,1,1,.86,3)
    if tipo=='vestido': bola(-.13,0,1.52+bob,.17,mh,.7,1.05,1.35,2)
    if tipo=='chapeu': cil((0,0,1.79+bob),(0,0,1.82+bob),.37,mat('#E8CF98',.8),22); cil((0,0,1.82+bob),(0,0,1.98+bob),.19,mat('#E8CF98',.8),18,.16)
    if tipo=='bone': bola(0,0,1.76+bob,.225,mat(rv.choice(['#D8323A','#2F5F9A','#26262C']),.6),1,1,.75,2); cx(.12,.4,-.13,.13,1.72+bob,1.76+bob,mat('#26262C',.6),.02)
    if tipo=='mochila': cx(-.42,-.18,-.17,.17,.95+bob,1.4+bob,mat(rv.choice(['#2F6DB5','#7B4BC4','#26262C']),.6),.08)
    if tipo=='sombrinha':
        cil((.12,.2,1.3+bob),(.12,.2,2.35+bob),.02,mat('#8D8A8C',.4),6); cil((.12,.2,2.12+bob),(.12,.2,2.45+bob),.78,mat(rv.choice(['#E5338A','#F2C14E','#4F86A6']),.6),10,.05)
TIPOS=['normal','vestido','bermuda','mochila','chapeu','sacola','bone','vestido','normal','sombrinha','bermuda','vestido','sacola','normal','mochila','chapeu','bone','vestido']
VIS=[]
for k,tp in enumerate(TIPOS):
    est=(CAMISA[(k*3)%10],CALCA[(k*2+k//6)%6],PELE2[(k*2)%5],CABELO[k%4]); sem=rv.random()
    for f in range(POSES): rv.seed(sem); molde('w%d_%d'%(k,f),lambda:corpo_gente(f/POSES,*est,tp))
    VIS.append(tp)
rv.seed(5)
def cachorro(fase,cor):
    m=mat(cor,.8); a=2*math.pi*fase
    cil((-.3,0,.42),(.28,0,.45),.15,m,12,.16); bola(.42,0,.62,.15,m,1.15,.9,1,2); bola(.56,0,.57,.075,mat('#2B2427'),1.2,1,.8,2); cil((-.3,0,.48),(-.52,0,.72+.05*math.sin(2*a)),.04,m,6)
    for s in (-1,1): bola(.36,s*.1,.72,.07,mat('#6B4326'),.6,.5,1.3,2)
    for x,p_ in ((-.24,0),(.22,math.pi)):
        for s in (-1,1): cil((x,s*.09,.4),(x+.18*math.sin(a+p_+(0 if s>0 else math.pi)),s*.09,.03),.05,m,6)
for f in range(POSES): molde('dog_%d'%f,lambda:cachorro(f/POSES,'#C98E5A'))
def sentado(cam,pel,z,capac,xq,xg,zg,pe=None):     # quem vai em cima da moto ou da bicicleta
    mc,mp,ml=mat(cam,.7),mat(pel,.6),mat('#3E4A63',.7)
    cil((xq,0,z),(xq+.16,0,z+.62),.2,mc,14,.19); bola(xq+.19,0,z+.86,.2,mp,sub=2)
    if capac: bola(xq+.18,0,z+.89,.245,mat(capac,.25,0,0,.8),1.05,1,1,3); bola(xq+.32,0,z+.88,.17,mat('#26323C',.1,.2,0,.8),.75,1.05,.7,2)
    else: bola(xq+.15,0,z+.93,.21,mat('#2B1A17',.7),1,1,.8,2)
    for s in (-1,1):
        cil((xq+.15,s*.2,z+.52),(xg,s*.3,zg),.065,mc,8,.055); jx,jz=xq+.42,z-.08; px,pz=(xq+.3,z-.5)
        if pe is not None: px,pz=.0+.17*math.cos(pe+(0 if s>0 else math.pi)),.38+.17*math.sin(pe+(0 if s>0 else math.pi)); jx,jz=xq+.36,(z+pz)/2+.2
        cil((xq,s*.12,z),(jx,s*.15,jz),.095,ml,8,.08); cil((jx,s*.15,jz),(px,s*.15,pz),.08,ml,8,.06); bola(px+.05,s*.15,pz,.08,mat('#2B2427'),1.5,.8,.7,2)
for k,(c_,ro,ca) in enumerate([('#D8323A','#3F86C8','#FFFFFF'),('#26262C','#F2C14E','#D8323A'),('#2F6DB5','#FFFFFF','#26262C'),('#FFFFFF','#4FA878','#F2C14E'),('#7A1620','#F58A4B','#E9ECEF')]):
    def _m(): moto2(c_,['cg','biz','trail','cg','biz'][k]); sentado(ro,PELE2[k%5],.98,ca,-.3,.36,1.14)
    molde('mq%d'%k,_m)
def bauzinho(): moto2('#D8323A','cg'); sentado('#D8323A',PELE2[0],.98,'#26262C',-.2,.36,1.14); cx(-.98,-.48,-.27,.27,.98,1.5,mat('#D8323A',.4),.06); cx(-.99,-.97,-.2,.2,1.1,1.4,mat('#FFFFFF',.4),.01)
molde('mq5',bauzinho)
for k,(c_,ro) in enumerate([('#2F6DB5','#F2C14E'),('#E5338A','#4FA878'),('#26262C','#D8323A')]):
    for f in range(POSES):
        def _b(): bici(c_); sentado(ro,PELE2[(k+1)%5],1.02,None,-.18,.37,1.06,2*math.pi*f/POSES)
        molde('cq%d_%d'%(k,f),_b)
# ---------- caminhos
class Rota:
    def __init__(s,pts,raio=5,freia=False):
        q=[Vector((a,b)) for a,b in pts]; r=[q[0]]
        for a,b,c in zip(q,q[1:],q[2:]):
            l=min(raio,(b-a).length*.48,(c-b).length*.48); p0,p1=b+(a-b).normalized()*l,b+(c-b).normalized()*l
            for k in range(9): t=k/8; r.append(p0*(1-t)**2+b*2*t*(1-t)+p1*t*t)
        r.append(q[-1]); P_=np.array([tuple(x) for x in r]); d=np.hypot(*np.diff(P_,axis=0).T); k=np.r_[True,d>1e-6]; s.p=P_[k]; s.s=np.r_[0,np.cumsum(np.hypot(*np.diff(s.p,axis=0).T))]; s.L=s.s[-1]
        if freia:      # diminui antes da curva e volta a andar depois: a régua do caminho fica mais comprida onde se anda devagar
            S_=np.arange(0,s.L,.5); p_=np.stack(s.em(S_),-1); a=np.unwrap(np.arctan2(*np.gradient(p_,axis=0).T[::-1])); m=7; g=np.abs(np.r_[a[m:],[a[-1]]*m]-np.r_[[a[0]]*m,a[:-m]]); v=1/(1+.95*np.minimum(1,g/1.25)); j=np.hanning(35); j/=j.sum(); v=np.convolve(np.pad(v,17,mode='edge'),j,'valid'); s.p=p_; s.s=np.r_[0,np.cumsum(.5/((v[1:]+v[:-1])/2))]; s.L=s.s[-1]
    def em(s,x): return np.interp(x,s.s,s.p[:,0]),np.interp(x,s.s,s.p[:,1])
    def dire(s,x,h=.6): a,b=s.em(np.clip(x-h,0,s.L)); c,d=s.em(np.clip(x+h,0,s.L)); return np.arctan2(d-b,c-a)
TG=np.arange(0,T,.125)      # os instantes em que se confere se alguém bate em alguém
FEITOS=[]; OCUPA=[]         # (instante) -> círculos ocupados: u, v, raio
def circulos(cls,r,k,fi,des=0):
    us,vs,rs=[],[],[]
    for j in range(k):
        x=r.L*(((TG/T+fi+j)/k)%1); a=r.dire(x); u,v=r.em(x)
        for off,ra in {'carro':((-1.5,1.15),(0,1.15),(1.5,1.15)),'grande':((-3.9,1.35),(-1.9,1.35),(0,1.35),(1.9,1.35),(3.9,1.35)),'moto':((-.75,.5),(0,.5),(.75,.5)),'gente':((0,.32),)}[cls]: us.append(u+off*np.cos(a)); vs.append(v+off*np.sin(a)); rs.append(np.full(TG.shape,ra))
    return np.array(us),np.array(vs),np.array(rs)
def folga(cls,c,quer=.2):
    m=99.
    for cl2,c2 in OCUPA:
        if cls=='gente' and cl2=='gente': continue
        d=np.hypot(c[0][:,None]-c2[0][None],c[1][:,None]-c2[1][None])-c[2][:,None]-c2[2][None]; m=min(m,d.min())
        if m<quer: return -9
    return m
def solta(cls,nome,pts,vel,quer,poses=None,passo=1.5,e=1,z=0,raio=5,fi=None,k=None):
    """põe alguém para andar: escolhe a hora de sair em que passa mais longe dos outros"""
    r=Rota(pts,dict(grande=9,carro=6.5).get(cls,raio),cls!='gente'); k=max(1,math.ceil(r.L/(2.25*T)-.05)) if cls=='gente' else max(1,round(r.L/(vel*T))); melhor=(-9,None)
    for x in ([fi] if fi is not None else [(q+rv.random())/180 for q in range(180)]):
        c=circulos(cls,r,k,x); f=min(folga(cls,c,quer),2.5)+rv.random()*1.2
        if f>melhor[0]: melhor=(f,x)
    if melhor[0]<0 and fi is None: print('SEM VAGA',cls,nome); return None
    fi=melhor[1]; OCUPA.append((cls,circulos(cls,r,k,fi))); os_=[poe(nome+('_0' if poses else ''),0,0,0,z,e) for _ in range(k)]; FEITOS.append(dict(r=r,k=k,fi=fi,o=os_,e=e,_nomes=[o.name for o in os_],nome=nome,poses=poses,passo=passo*e,z=z)); return fi
def no_quadro(n):
    t=n/NQ
    for m in FEITOS:
        if m.get('ciclos'): continue
        for j,o in enumerate(m['o']):
            x=m['r'].L*(((t+m['fi']+j)/m['k'])%1); u,v=m['r'].em(x); o.location=(u,-v,m['z']); o.rotation_euler=(0,0,-float(m['r'].dire(x,.5)))
            if m['poses']: o.instance_collection=MOLDE['%s_%d'%(m['nome'],int(x/m['passo']*POSES)%POSES)]
EG=1.32
def anda(quem,pts,quer=.5,raio=.9,**x): return solta('gente','w%d'%(quem%len(TIPOS)),pts,1.95,quer,poses=True,passo=1.5,e=x.pop('e',EG),z=x.pop('z',h0),raio=raio,**x)
def loja(u): return (u,-6.6)      # dentro da loja, atrás da porta
_anda=anda
def anda(quem,pts,**x):
    """entra e sai pela porta de verdade mais perto"""
    p_=[(u,-4.35-(-w-4.4)*.55) if u<55 and -5.02<w<-4.4 else (u,w) for u,w in pts]      # na calçada da avenida, no meio: longe da parede e das motos
    for e,n in ((0,1),(-1,-2)):
        (u,w),(u2,w2)=p_[e],p_[n]; l,pa=('S',-5.5) if w<-6.1 and w>-7 else ('S',37) if u>0 and 32<w<35 else ('O',-5.2) if u in(-3.6,-3) and w<0 else ('O',81.5) if u==83 else (None,0)
        ds=[q[2] for q in PORTAS if q[0]==l and abs(q[1]-pa)<1.6]
        if not ds: continue
        c=min(ds,key=lambda q:abs(q-(u if l=='S' else w)))
        if l=='S': p_[e]=(c,w); p_[n]=(c,w2) if abs(u2-u)<.8 else (u2,w2)
        else: p_[e]=(u,c); p_[n]=(u2,c) if abs(w2-w)<.8 else (u2,w2)
    return _anda(quem,p_,**x)
def calcada(pts,d=.85):
    """leva o caminho para cima da calçada: a d metros da beira da rua"""
    q=[]
    for a,b in zip(pts,pts[1:]):
        n=max(1,int(math.dist(a,b)//5))
        for i in range(n+(b==pts[-1])): q.append((a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))
    f=lambda u,w: float(_dist(np.array([u]),np.array([w]))[0][0]); s=[]
    for u,w in q:
        for _ in range(14):
            g=np.array([f(u+.6,w)-f(u-.6,w),f(u,w+.6)-f(u,w-.6)]); g=g/(np.linalg.norm(g)+1e-6); e=d-f(u,w); u+=float(g[0])*e*.7; w+=float(g[1])*e*.7
        s.append((round(u,2),round(w,2)))
    return s
# 1) o trânsito: a avenida é mão única para o poente; a rua de baixo, para o nascente
AV=[(188,-3.2),(128,-2.4),(80,-1.6),(58,-.4),(-71,-.4),(-149,.4),(-200,.6)]; AVM=[(a,b+2.0) for a,b in AV]
def c_(n,pts,v=8.0,q=.12,**x): return solta('carro',n,pts,v,q,**x)
def m_(n,pts,v=8.0,q=.12,e=1.12,**x): return solta('moto',n,pts,v,q,e=e,**x)
def g_(n,pts,v=8.0,q=.12): return solta('grande',n,pts,v,q)      # ônibus e caminhão
SUL=[(-200,31.5),(-149,34.4),(-72,41.2),(-18,42.8),(58,44.6),(80,48),(130,50),(190,52)]
g_('bus0',AV); g_('bau2',SUL)
for n in ('carro6','suv0','carro12'): c_(n,AV)
c_('carro1',[(188,-3.2),(128,-2.4),(80,-1.6),(58,-.4),(-2,-.4),(-9.0,-6),(-9.0,-62),(-16,-67.4),(-60,-65.6),(-152,-63.6),(-200,-63)])
c_('carro3',[(188,-3.2),(128,-2.4),(80,-1.6),(58,-.4),(-64,-.4),(-70.5,6),(-70.5,34),(-64,41.6),(-18,42.6),(58,44.6),(80,48),(130,50),(190,52)])
for n in ('suv3','carro8','carro5'): c_(n,SUL)
c_('pic0',[(190,-70),(71,-67.6),(63,-67.4),(57.4,-60),(57.4,-8),(50,-.4),(-71,-.4),(-149,.4),(-200,.6)])
c_('suv7',[(-200,-65.4),(-29,-69),(71,-70.4),(190,-73)]); c_('carro11',[(77.2,60),(77,40),(75.2,8),(75,-8),(74.6,-62),(82,-70.6),(190,-73)])
for n in ('mq0','mq5','mq2'): m_(n,AVM)
m_('mq1',[(188,-1.2),(128,-.4),(80,.4),(58,1.6),(-14.2,1.6),(-15.2,8),(-15.2,34),(-9,41.4),(58,43.2),(80,46.6),(130,48.6),(190,50.6)])
m_('mq3',SUL); m_('mq4',[(190,-70),(71,-67.6),(-9,-65.4),(-29,-65),(-152,-62),(-200,-61)]); m_('mq2',[(188,-1.2),(128,-.4),(80,.4),(58,1.6),(-3,1.6),(-9.0,-5),(-9.6,-60),(-16,-66),(-60,-65),(-200,-62)],q=.35)
solta('moto','cq0',[(120,-1),(80,.6),(58,2.6),(-19,2.0),(-60,2.0),(-149,3)],5.2,.45,poses=True,passo=4.4,e=1.2); solta('moto','cq1',[(-120,37),(-72,43),(-18,44.6),(49,46),(80,50),(130,52)],4.6,.4,poses=True,passo=4.4,e=1.2)
solta('moto','cq2',[(-63,18),(-60,26),(-46,27),(-30,25.6),(-23.4,20),(-34,17.4),(-50,17),(-63,18)],4.3,.3,poses=True,passo=4.4,e=1.15,z=.37)
# 2) quem atravessa na faixa: cada um escolhe a hora em que dá para passar entre os carros
F0=anda(1,[(.8,-6.4),(.8,-4.6),(-3.0,-4.3),(-3.0,7.9),(-7.0,8.4),(-7.3,11.4),(-7.3,23.6),(-3,23.6)],k=1,z=.2,quer=.12)
if F0 is not None:
    anda(6,[(1.7,-6.4),(1.7,-4.6),(-2.2,-4.2),(-2.2,7.9),(-6.6,8.3),(-6.9,11.4),(-6.9,23.2),(-3,23.2)],k=1,z=.2,quer=.12); anda(10,[(-3,24.4),(-7.6,24.4),(-7.6,10),(-6.8,8.0),(-3.9,7.8),(-3.9,-4.4),(-8,-5.9),(-12.6,-6.2),(-14.6,-4.3),(-17.6,-4.3),(-17.6,-6.4)],k=1,z=.2,quer=.12)
F1=anda(4,[(48,-6.4),(48,-4.5),(50.5,-4.3),(50.5,8.6),(51,38.2),(44,38.3),(42,34)],k=2,z=.2,quer=.12); anda(11,[(38,-6.4),(38,-4.7),(51.4,-4.4),(51.4,8.4),(51.6,24),(51.6,38.2),(51.6,50),(51.6,74)],k=2,z=.2,quer=.12)
# 3) quem entra e sai das lojas, a calçada da avenida e a travessa
for k,(a,b,l) in enumerate(((-73,-51.5,-4.9),(-47.4,-19.5,-4.55),(-35.2,-62,-4.7),(-19.8,-41,-4.95),(-57.4,-29.2,-4.6),(-64,-46.2,-4.8),(-29,-20.5,-4.7),(8.6,31.6,-4.85),(27.2,1.2,-4.6),(21.4,45,-4.4),(37.6,14.6,-4.55),(46,24.6,-4.4),(33,46.4,-4.4))): anda(k*5+2,[loja(a),(a,l),(b,l),loja(b)])
anda(7,[(-17.6,-6.6),(-17.6,-4.6),(-13.5,-4.8),(-13.5,-8),(-12.8,-9),(-8,-9.4),(-6.3,-12),(-6.3,-28.6),(-3.6,-28.6)],k=1,z=.25); anda(12,[(-3.6,-29.4),(-6.3,-29.4),(-6.3,-18.4),(-3.6,-18.4)]); anda(3,[(-3.6,-43),(-6.3,-43),(-6.3,-24),(-3.6,-24)]); anda(15,[(-3.6,-57),(-6.3,-57),(-6.3,-31.6),(-3.6,-31.6)],k=1); anda(9,[(-3.6,-8.4),(-6.3,-8.4),(-6.3,-30.4),(-3.6,-30.4)],k=1)
# 4) a praça do Mercado, o Mercado e a praça das árvores
ZM=.37
for k,q in enumerate(([(-3,23.4),(-13.4,23.6),(-15,20.4),(-21,20.4),(-30,18.4),(-52,18.8),(-61,20),(-66,20),(-66,30),(-61,34.4),(-21.4,34.6),(-21.4,46.6),(-23.4,49),(-23.4,76)],[(-21.8,47),(-21.8,34),(-28,25.6),(-44,26),(-56,20),(-34,18),(-21,9.6),(-10,9.6),(-7.0,12),(-7.2,24.4),(-3,24.4)],[(-81,26),(-77.2,26),(-77.2,13.4),(-66,13.2),(-58,18.4),(-40,28),(-26,24.4),(-20.9,34),(-20.9,47),(-23.8,49),(-23.8,76)])): anda(k*4+1,q,z=ZM,quer=.35)
anda(13,[(-57,17),(-42,16.6),(-25,15.6),(-22.4,20),(-29,26),(-42,27),(-58,26),(-57,17)],k=2,z=ZM); anda(16,[(-23,32.6),(-32,27.4),(-46,32.6),(-60,31),(-63,24),(-50,20.4),(-36,24),(-22,18),(-21.6,26),(-23,32.6)],k=2,z=ZM)
FK=anda(2,[(-44,21),(-39,17),(-34,19.6),(-35,23.6),(-41,25),(-44,21)],k=1,e=.98,z=ZM,raio=2.4)       # a criança correndo com o cachorro
if FK is not None: solta('gente','dog',[(-44,21),(-39,17),(-34,19.6),(-35,23.6),(-41,25),(-44,21)],2,.1,poses=True,passo=1.0,e=1.3,k=1,z=ZM,raio=2.4,fi=(FK+.07)%1)
anda(8,[(-3,22.8),(-7.4,22.8),(-7.4,31),(-6.8,38.2),(12,38.3),(14.6,38.2),(14.6,33)],k=1); anda(5,[(33.6,33),(33.6,38.2),(6.6,38.4),(1.4,38.2),(1.4,33)],k=1); anda(17,[(21,33),(21,38.1),(46.6,38.4),(46.6,33)],k=1); anda(0,[(27,33),(27,38.5),(8,38.5),(8,33)],k=1)
for k,q in enumerate(([(82,-12),(79.6,-12),(73.4,-14),(70.2,-20),(70.2,-52),(73.6,-56),(80.9,-55),(83,-55)],[(83,-38),(80.9,-38),(80.9,-12.4),(83,-12.4)],[(83,-26),(80.9,-26),(80.9,-58),(83,-58)],[(63.8,-60),(63.8,-8.4),(63.8,8.6),(63.8,36),(63.8,60)],[(70.6,36),(70.6,9),(76,6.4),(81.1,8.8),(81.1,20),(83,20)],[(83,11),(81.1,11),(81.1,33),(83,33)])): anda(k*3+4,q,z=.5 if k in(0,3,4) else h0,quer=.3)
for k,q in enumerate(([(-190,-3.6),(-79,-3.6),(-79,-4.6),(-73,-4.8),(-73,-6.6)],[(-152,-60),(-152,-8)],[(-3,-73.6),(60,-75),(120,-76)],[(-66,49),(-24,49.6),(10,50.4),(52,51.6)],[(50,50.8),(8,49.6),(-20,49),(-62,48.2)],[(-30,-73.4),(-140,-69.6)])): anda(k*7+3,q if k<2 else {4:[(51,74),(51,50)],5:[(-29,-77)]}.get(k,[])+calcada(q)+{3:[(51.6,50),(51.6,74)]}.get(k,[]),quer=.2)
# 5) mais gente circulando na praça, na frente do Mercado e nas calçadas
for k,q in enumerate(([(-63.6,12.4),(-50,16.4),(-36,15.4),(-22.6,12.2),(-21.6,19),(-36,20),(-52,19),(-63.8,17),(-63.6,12.4)],[(-22.4,31.6),(-30,32.8),(-46,27.6),(-62,32.6),(-64,28),(-48,24.6),(-34,28),(-22.4,31.6)],[(-62,11),(-23,11.2),(-22,14),(-60,16.6),(-62,11)],[(-34,32),(-34,11.4),(-36,11.4),(-36,32),(-34,32)],[(-49.6,11.6),(-49.6,32.4),(-51,32.4),(-51,11.6),(-49.6,11.6)])): anda(k*5+6,q,z=ZM,quer=.15,k=2)
for k,(a,b,l) in enumerate(((-77,-55,-4.6),(-53,-77.4,-4.85),(-33.4,-57,-4.9),(-43.6,-21.6,-4.8),(-21.4,-49,-4.6),(12.6,40.4,-4.6),(43.4,19.6,-4.4),(30,3.6,-4.75))): anda(k*7+5,[loja(a),(a,l),(b,l),loja(b)])
anda(6,[(-3,25),(-6.6,25.4),(-6.6,35),(-6.6,38.6),(22,38.8),(26.6,38.6),(26.6,34)],k=2); anda(14,[(45,34),(45,38.3),(20,38.2),(15,38.4),(15,34)],k=1); anda(9,[(-3,22),(-7.4,22),(-7.4,9.4),(-6.4,8.2),(20,8.2),(47,8.2),(50.5,9),(50.5,20),(46,20)],k=2)
anda(1,[(-3.6,-20),(-6.3,-20),(-6.3,-46),(-3.6,-46)],k=1); anda(4,[(-3.6,-54),(-6.3,-54),(-6.3,-14),(-3.6,-14)],k=2); anda(10,calcada([(-66,-60),(-18,-61.5)])+[(-13.6,-59),(-13.4,-55),(-13.4,-9),(-13.6,-4.8),(-19.8,-4.6),(-19.8,-6.6)],k=2)
# 6) quem fica no lugar e se mexe: conversa, varre a calçada, solta pipa
def falando(fase,cam,cal,pel,cab,tp):
    a=2*math.pi*fase; mc,ml,mp,mh=mat(cam,.7),mat(cal,.7),mat(pel,.6),mat(cab,.75); sap=mat('#3A2E30',.6); g=.5+.5*math.sin(a); dx=.03*math.sin(a)
    for s in (-1,1): cil((0,s*.12,.8),(.02,s*.13,.05),.1,mp if tp=='vestido' else ml,8,.075); bola(.07,s*.13,.05,.095,sap,1.6,.9,.7,2)
    cil((0,0,.78),(dx,0,1.4),.24,mc,14,.2); bola(dx,0,1.38,.2,mc,1,1.25,.6,2)
    if tp=='vestido': cil((0,0,.48),(0,0,1.12),.37,mc,16,.2); bola(dx-.13,0,1.52,.17,mh,.7,1.05,1.35,2)
    bola(dx+.01,0,1.68,.205,mp,sub=3); bola(dx-.035,0,1.735,.215,mh,1,1,.86,3)
    for s,q in ((1,g),(-1,.25*(1-g))):
        ex,ez=.12+.14*q,1.12; hx,hz=.3+.12*q,1.05+.42*q; cil((dx,s*.26,1.34),(ex,s*.32,ez),.075,mc,8); cil((ex,s*.32,ez),(hx,s*.26,hz),.06,mp,8); bola(hx,s*.26,hz,.07,mp,sub=2)
def varrendo(fase):
    a=2*math.pi*fase; falando(fase,'#36B3B0','#3E4A63','#A8714E','#2B1A17','vestido'); x=.55+.22*math.sin(2*a); cil((.3,.1,1.2),(x,.1,.15),.03,mat('#B98A5A',.7),6); cx(x-.1,x+.1,-.12,.32,.02,.2,mat('#E8CF98',.9),.03)
def pipa(fase):
    a=2*math.pi*fase; cr=random.Random(4); corpo_gente(0,'#F2C14E','#3F86C8',PELE2[1],CABELO[0],'parado'); x,y,z=4.6+.7*math.sin(a),-1.0+.9*math.cos(a),12.5+.6*math.sin(2*a)
    cil((.25,.2,1.5),(x,y,z),.018,mat('#FFFFFF',.6),4); K=[(x,y,z+.95),(x+.1,y+.75,z+.2),(x,y,z-.75),(x-.1,y-.75,z+.2)]
    for t_,c_ in (((0,1,2),'#E5338A'),((0,2,3),'#F2C14E')):
        me=bpy.data.meshes.new('pp'); me.from_pydata([(K[q][0],-K[q][1],K[q][2]) for q in t_]+[(K[q][0]+.05,-K[q][1],K[q][2]) for q in t_],[],[[0,1,2],[5,4,3]]); liga(me,'pp',mat(c_,.5))
    for q in range(6): bola(x-.12*q+.18*math.sin(a*2+q),y+.1*q,z-1.0-.42*q,.13,mat(['#3F86C8','#D8323A'][q%2],.5),1,1,.6,1)
for k in range(8):
    e_=(CAMISA[(k*3+1)%10],CALCA[k%6],PELE2[k%5],CABELO[(k+1)%4],['x','vestido'][k%2])
    for f in range(POSES): molde('fa%d_%d'%(k,f),lambda:falando(f/POSES,*e_))
for f in range(POSES): molde('va_%d'%f,lambda:varrendo(f/POSES)); molde('pi_%d'%f,lambda:pipa(f/POSES))
def fica(nome,u,v,ang,z,ciclos,fi,e=EG):
    o=poe(nome+'_0',u,v,ang,z,e); r=type('R',(),dict(p=np.zeros((0,2)),s=np.zeros(0),L=0))(); FEITOS.append(dict(r=r,k=1,fi=fi,o=[o],e=e,_nomes=[o.name],nome=nome,poses=True,passo=1,z=z,ciclos=ciclos,ang=ang))
_g=[]
for u,v in PARADOS:   # os que estão perto viram uma roda de conversa
    for g_ in _g:
        if math.dist(g_[0],(u,v))<1.9: g_.append((u,v)); break
    else: _g.append([(u,v)])
_i=0
for g_ in _g:
    if len(g_)==1: g_.append((g_[0][0]+1.0,g_[0][1]+.12))
    mu,mv=sum(q[0] for q in g_)/len(g_),sum(q[1] for q in g_)/len(g_)
    for u,v in g_: fica('fa%d'%(_i%8),u,v,math.degrees(math.atan2(-(mv-v),mu-u)),h0,rv.choice([4,5,6,7]),rv.random()); _i+=1
fica('va',-37,-4.7,200,h0,10,.2); fica('va',19.4,-4.7,170,h0,9,.6); fica('pi',-50.5,24.5,10,ZM,3,0,1.2)
# 8) quem está estacionado em cima da pista sai da frente
_and=set(x.name for m in FEITOS for x in m['o']); _pis=np.concatenate([np.stack(m['r'].em(np.arange(0,m['r'].L,.5)),-1) for m in FEITOS if m['nome'].startswith(('carro','suv','pic','bus','bau'))]); _pm=np.concatenate([np.stack(m['r'].em(np.arange(0,m['r'].L,.5)),-1) for m in FEITOS if m['nome'].startswith(('mq','cq'))]); _sai=[]
for o in list(bpy.data.objects):
    if o.type!='EMPTY' or o.instance_type!='COLLECTION' or o.name in _and or not o.instance_collection.name.startswith(('carro','suv','pic','bau')): continue
    u,v,a_=o.location.x,-o.location.y,-o.rotation_euler.z; q_=np.array([(u+math.cos(a_)*k*1.35,v+math.sin(a_)*k*1.35) for k in (-1,0,1)])
    d_=np.sqrt(((_pis[:,None,:]-q_[None])**2).sum(-1)).min(); d_=min(d_,np.sqrt(((_pm[:,None,:]-q_[None])**2).sum(-1)).min()+.85)
    if d_<(2.25 if -80<u<86 and -64<v<50 else 3.3): _sai.append((round(u),round(v),round(float(d_),1))); bpy.data.objects.remove(o)
print('ESTACIONADOS QUE SAIRAM',_sai)
# e o que está parado no caminho de quem anda a pé também sai (carro, moto e bicicleta)
_pe=np.concatenate([np.stack(m['r'].em(np.arange(0,m['r'].L,.3)),-1) for m in FEITOS if m['nome'].startswith(('w','dog'))]); _sai=[]
for o in list(bpy.data.objects):
    if o.type!='EMPTY' or o.instance_type!='COLLECTION' or o.name in _and: continue
    n_=o.instance_collection.name.replace('velho_',''); q_=dict(carro=(2.35,.95),suv=(2.5,1.05),pic=(2.6,1.0),bau=(4.1,1.25),moto=(1.0,.35),bici=(.95,.3)).get(n_.rstrip('0123456789'))
    if not q_: continue
    a_=o.rotation_euler.z; du,dv=_pe[:,0]-o.location.x,-_pe[:,1]-o.location.y; x_,y_=du*math.cos(a_)+dv*math.sin(a_),-du*math.sin(a_)+dv*math.cos(a_)
    if ((abs(x_)<q_[0]+.2)&(abs(y_)<q_[1]+.2)).sum()>1: _sai.append((n_,round(o.location.x),round(-o.location.y))); bpy.data.objects.remove(o)
print('NO CAMINHO DE QUEM ANDA A PE',len(_sai),_sai)
print('ANDANDO',sum(len(m['o']) for m in FEITOS),'de',len(FEITOS),'caminhos')
