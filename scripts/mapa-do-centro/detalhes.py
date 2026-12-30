# Os detalhes miúdos: portas, molduras, painéis, antenas, varais, piscinas, placas, setas no chão, postes e plantas.
rd=random.Random(314); PTS=['#8A5A48','#4F7F9A','#5F8F78','#A8544E','#6B6F7A','#C08A4E']; ROUPAS=['#E5338A','#F2C14E','#3F86C8','#FFFFFF','#4FA878','#D8323A','#7B5BC4']
def cilm(M,a,b,r,cor,n=6,r2=None): o=cil(a,b,r,mat(clareia(cor,longe(M)),.6),n,r2); o.matrix_world=M@o.matrix_world; return o
SV=mat('#2D4A6B',.12,.4,0,.6)
n_=dict(porta=0,painel=0,antena=0,varal=0)
for cu,cv_,w,l,an,h,tipo in CASAS:
    M=Matrix.Translation((cu,-cv_,0))@Matrix.Rotation(-an,4,'Z'); a,b=w/2,l/2; H=h+.3; f=longe(M); nd=int(h//3.05) if h>9 else 2 if h>5.6 else 1; perto=f<(1.01 if h>9 else .85)
    for f_,L in (('y',w),('x',l)):
        n=max(1,int((L-1.2)//3)); vao=L/n
        for i in range(n):      # moldura e peitoril em cada janela
            c=-L/2+vao*(i+.5)
            for d_ in range(nd):
                z0=1.3+d_*3.1; z1=z0+1.5
                if z1>H-.3 or not perto: continue
                if f_=='y': cxm(M,c-.88,c+.88,-b-.03,-b+.05,z0-.17,z1+.17,'#FFFFFF',.02); cxm(M,c-.98,c+.98,-b-.24,-b+.02,z0-.3,z0-.14,'#FFFFFF',.03); cxm(M,c-.04,c+.04,-b-.1,-b,z0,z1,'#FFFFFF',.01)
                else: cxm(M,-a-.03,-a+.05,c-.88,c+.88,z0-.17,z1+.17,'#FFFFFF',.02); cxm(M,-a-.24,-a+.02,c-.98,c+.98,z0-.3,z0-.14,'#FFFFFF',.03); cxm(M,-a-.1,-a,c-.04,c+.04,z0,z1,'#FFFFFF',.01)
        if n>1 and (f_=='y' or rd.random()<.5):      # a porta, com a marquise
            c=-L/2+vao*rd.randrange(1,n); g=min(.62,(vao-1.9)/2); pc=rd.choice(PTS); n_['porta']+=1
            if f_=='y': cxm(M,c-g-.1,c+g+.1,-b-.05,-b+.05,.3,2.75,'#FFFFFF',.02); cxm(M,c-g,c+g,-b-.1,-b,.3,2.62,pc,.03); cxm(M,c-g-.5,c+g+.5,-b-1.0,-b+.05,2.85,3.02,rd.choice(['#FFFFFF','#E2A48F','#CFC6C1']),.04)
            else: cxm(M,-a-.05,-a+.05,c-g-.1,c+g+.1,.3,2.75,'#FFFFFF',.02); cxm(M,-a-.1,-a,c-g,c+g,.3,2.62,pc,.03); cxm(M,-a-1.0,-a+.05,c-g-.5,c+g+.5,2.85,3.02,rd.choice(['#FFFFFF','#E2A48F','#CFC6C1']),.04)
    r=rd.random(); lon=w>=l
    if tipo=='laje' and min(w,l)>6:
        if r<.34:      # varal com roupa
            y=rd.uniform(-b*.5,b*.4); n_['varal']+=1
            for s in (-1,1): cilm(M,(s*a*.62,-y,H),(s*a*.62,-y,H+1.9),.05,'#B9AEAC')
            cilm(M,(-a*.62,-y,H+1.75),(a*.62,-y,H+1.75),.025,'#8D8A8C',4); x=-a*.55
            while x<a*.5: t=rd.uniform(.45,.85); cxm(M,x,x+t,y-.03,y+.03,H+rd.uniform(.55,.95),H+1.74,rd.choice(ROUPAS),.02); x+=t+.16
        elif r<.46:    # painéis no teto
            n_['painel']+=1
            for i in range(rd.choice([2,3,4])):
                for j in range(2):
                    x,y=-a+1+i*1.75,-b+1.0+j*2.3
                    if x+1.6<a-.5 and y+2<b-.4: o=cx(-.78,.78,-1.02,1.02,0,.07,mat(clareia('#3F5F86',f*.8),.15,.35,0,.5),.02); o.matrix_world=M@Matrix.Translation((x+.8,y+1.0,H+.55))@Matrix.Rotation(math.radians(14),4,'X')
    elif tipo!='laje' and r<.1 and min(w,l)>6.5:      # painéis na água do telhado que aparece
        inc=.32 if tipo=='telha' else .13; A=b if lon else a; B=a if lon else b; t=math.atan(inc); n_['painel']+=1
        for i in range(max(2,int(B//1.7))):
            for j in range(2):
                q=-B+1.2+i*1.72; d=A*(.68-.42*j)
                if q>B-1.0 or A<3.2: continue
                o=cx(-.78,.78,-1.02,1.02,0,.07,mat(clareia('#3F5F86',f*.8),.15,.35,0,.5),.02); z=H+(A-d)*inc+.42; o.matrix_world=M@(Matrix.Translation((q,-d,z))@Matrix.Rotation(t,4,'X') if lon else Matrix.Translation((-d,q,z))@Matrix.Rotation(-t,4,'Y')@Matrix.Rotation(math.pi/2,4,'Z'))
    if rd.random()<.36:      # antena parabólica
        x,y=rd.uniform(-a*.5,a*.5),rd.uniform(-b*.3,b*.6); z=H+(0 if tipo=='laje' else ((b-abs(y)) if lon else (a-abs(x)))*(.32 if tipo=='telha' else .13)); n_['antena']+=1
        cilm(M,(x,-y,z),(x,-y,z+.9),.05,'#B9AEAC'); cilm(M,(x,-y,z+.95),(x-.28,-y+.28,z+1.22),.14,'#F4F1EE',18,.62)
print('DETALHES',n_)
# piscinas nos quintais
np_=0
for t in range(5000):
    cu,cv_=rd.uniform(U0+20,U1-20),rd.uniform(V0+20,V1-20); w,l=rd.choice([(5.5,3.2),(3.2,5.5),(6.5,3.6)])
    if cabe(cu,cv_,w+1.6,l+1.6,0,3) and all(math.dist((cu,cv_),x)>4.8 for x in arvs):
        marca_(cu,cv_,w+1.4,l+1.4,0); np_+=1; prisma([(cu+(w/2+.6)*sx,cv_+(l/2+.6)*sy) for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))],h0-.1,h0+.12,mat('#F4EEE8',.7),.08); cx(cu-w/2,cu+w/2,cv_-l/2,cv_+l/2,h0,h0+.15,mat('#5FC3DE',.06,0,.12,.9),.05)
        for k in range(2): cx(cu+w/2+.2 if w>l else cu-1.2+k*1.3,(cu+w/2+.5) if w>l else cu-.6+k*1.3,cv_-l/2-1.6 if w<=l else cv_-1+k*1.2,cv_-l/2-.2 if w<=l else cv_-.4+k*1.2,h0+.1,h0+.32,mat('#FFFFFF',.6),.04)
    if np_>=16: break
# canteiros de arbustos nos quintais
for t in range(2600):
    u,v=rd.uniform(U0+4,U1-4),rd.uniform(V0+4,V1-4)
    if cabe(u,v,1.3,1.3,0,.9):
        marca_(u,v,1,1,0); f=longe(Matrix.Translation((u,-v,0)))
        for k in range(3): bola(u+rd.uniform(-.45,.45),v+rd.uniform(-.45,.45),h0+.35,rd.uniform(.38,.62),mat(_tom(rd.choice(['#7FA56B','#94B67D','#6B9160']),f*.7),.95),1,1,.85,2)
# setas e nomes no chão, quebra-molas, tampas
def seta(u,v,ang,e=1):
    q=[(-1.6,-.14),(.3,-.14),(.3,-.55),(1.6,0),(.3,.55),(.3,.14),(-1.6,.14)]; c,s=math.cos(math.radians(ang)),math.sin(math.radians(ang)); prisma([(u+(x*c+y*s)*e,v-(-(x*s)+y*c)*e) for x,y in q],-.05,.014,br_,0)
for u in (40,14,-26,-58): seta(u,-.4,180,1.2)
for u in (-52,8,40): seta(u,42.4,0,1.2)
for u in (120,-110): seta(u,-1 if u>0 else .6,180,1.2)
for v in (-24,-48): seta(-8.9,v,90,1.1)
seta(-15.2,18,-90,1.1); seta(-15.2,32,-90,1.1)
def lombada(u0,u1,v0,v1,ao):
    cx(u0,u1,v0,v1,-.05,.12,mat('#4A4448',.8),.1); n=int(((v1-v0) if ao=='v' else (u1-u0))/.9)
    for k in range(0,n,2):
        if ao=='v': cx(u0+.08,u1-.08,v0+k*.9,v0+k*.9+.9,0,.13,mat('#F2C14E',.6),.05)
        else: cx(u0+k*.9,u0+k*.9+.9,v0+.08,v1-.08,0,.13,mat('#F2C14E',.6),.05)
lombada(-90.6,-89.2,-2.6,6.0,'v'); lombada(100.4,101.8,-5.4,2.2,'v'); lombada(-12.8,-6.2,-52.6,-51.4,'u'); lombada(-100.6,-99.2,34,42,'v')
for u,v in ((-34,1.5),(20,1.6),(-9.4,-20),(-15.1,25),(57.4,-30),(-40,43),(30,45),(-90,.6),(110,-.6),(75,20)): cil((u,v,-.03),(u,v,.018),.42,mat('#8E8683',.7),20)
# postes e fios nas outras ruas
for linha,br in (([(-13.6,-10),(-13.6,-27),(-13.6,-44),(-13.6,-61)],(1.8,0)),([(-60,45.6),(-34,46.1),(-24.6,46.4),(4,47.0),(28,47.5),(50,48.0)],(0,-1.8)),([(81,-10),(81,-28),(81,-46),(81,-62)],(-1.8,0)),([(96,2.6),(120,2.8),(146,3)],(0,-1.8)),([(-88,-3.2),(-110,-3),(-134,-2.8)],(0,1.8)),([(-24,-73),(-48,-72),(-76,-70.6),(-104,-69.6),(-132,-68.6)],(0,1.8)),([(4,-73.6),(28,-74),(50,-74.6),(92,-76)],(0,1.8))):
    for p_ in linha: poste(*p_,br)
    for a_,b_ in zip(linha,linha[1:]): fio(a_,b_)
# placas de rua, PARE, lixeiras e vasos
def placa_rua(u,v,c='#2A5FB0'): cil((u,v,h0),(u,v,2.9),.05,mat('#B9BEC4',.4,.3),8); cx(u-.55,u+.55,v-.03,v+.03,2.45,2.85,mat(c,.4),.03); cx(u-.03,u+.03,v-.55,v+.55,2.05,2.42,mat(c,.4),.03)
for u,v in ((-14.4,-4.0),(-5.2,-3.9),(52.9,-4.6),(80.8,-7.8),(-20.4,9.2),(-66.2,9.2),(-20.6,35),(-7.2,9.2),(-23.9,48.4),(-13.9,47.6),(52,49.6)): placa_rua(u,v)
def pare(u,v,l_): cil((u,v,h0),(u,v,3.0),.05,mat('#B9BEC4',.4,.3),8); forma(l_,u if l_=='O' else v,[((v if l_=='O' else u)+.46*math.cos(math.pi/8+k*math.pi/4),2.95+.46*math.sin(math.pi/8+k*math.pi/4)) for k in range(8)],.05,.1,mat('#D8323A',.4),.02); letra(l_,(u if l_=='O' else v),(v if l_=='O' else u)-.36,(v if l_=='O' else u)+.36,2.95,'PARE',.26,'#FFFFFF','seguibl.ttf',.1,.02)
pare(-7.0,-9.6,'S'); pare(-19.8,35.2,'S'); pare(-23.6,47.4,'O'); pare(52.7,-9,'S')
for u,v in ((-40.2,-4.0),(-20.8,-4.0),(9.6,-4.0),(36.4,-4.1),(-64.4,11),(-22.4,30),(63.2,-12),(63.2,-34),(63.4,12),(-7.6,20),(-7.2,34.6)): cil((u,v,h0),(u,v,h0+.95),.27,mat('#5FA588',.5),16,.31); cil((u,v,h0+.9),(u,v,h0+1.0),.33,mat('#3E6B57',.5),16)
def vaso(u,v,e=1): cil((u,v,h0),(u,v,h0+.55*e),.26*e,mat('#C9704E',.7),14,.36*e); [bola(u+rd.uniform(-.14,.14),v+rd.uniform(-.14,.14),h0+(.8+k*.18)*e,.32*e,mat(rd.choice(['#6FA05F','#8DBB73']),.9),sub=2) for k in range(3)]
for u,v in ((-41.2,-5.1),(-26,-5.15),(10.9,-5.0),(52.6,-6),(-6.0,18.4),(-6.0,28.6),(80.6,-6.4),(80.7,-20)): vaso(u,v,1.15)
def cavalete(u,v,c): 
    for s in (-1,1): o=cx(-.32,.32,-.03,.03,0,1.0,mat(c,.5),.02); o.matrix_world=Matrix.Translation((u,-v+s*.2,h0))@Matrix.Rotation(s*.2,4,'X')
for u,c in ((-71,'#F2C14E'),(-48.6,'#D8323A'),(-31.2,'#7B4BC4'),(-26.4,'#F7D43A'),(14.6,'#E5338A'),(26.6,'#26262C')): cavalete(u,-4.45,c)
# frutas e sacos na porta do Mercado
for k,(v,c) in enumerate(((13.2,'#F2A33B'),(14.2,'#D8323A'),(15.2,'#8DBB73'),(32.2,'#F2C14E'),(33.2,'#C22A33'))):
    cx(-7.0,-6.2,v-.42,v+.42,h0,h0+.62,mat('#B98A5A',.8),.04)
    for i in range(3):
        for j in range(3): bola(-6.85+i*.25,v-.26+j*.26,h0+.68,.15,mat(c,.5),sub=2)
# exaustores e calha no telhado do Mercado; ar-condicionado e antena na Nilma
for u in (4,16,30,40): cil((u,23.6,11.3),(u,23.6,12.2),.5,mat('#D9DBE0',.35,.5),18); bola(u,23.6,12.35,.62,mat('#C4C8CC',.35,.5),1,1,.62,3)
for z in (8.0,11.7,15.4):
    for u in (3.05,9.1): cx(u-.5,u+.5,-22.35,-21.75,z,z+.62,mat('#F4F1EE',.5),.06); cil((u,-21.76,z+.31),(u,-21.7,z+.31),.22,mat('#8D8A8C'),16)
cil((11,-38,20.5),(11,-38,25.6),.09,mat('#D9DBE0',.4,.4),10,.05)
for k,z in enumerate((23.4,24.2,24.9)): cil((11-.9+k*.2,-38,z),(11+.9-k*.2,-38,z),.04,mat('#D9DBE0',.4,.4),6)
cil((-3.2,-37.4,21.9),(-3.2,-37.4,22.4),.06,mat('#D9DBE0',.4),8); cil((-3.2,-37.4,22.4),(-3.55,-37.05,22.75),.18,mat('#F4F1EE',.5),20,.75)
for u,v,z in ((0,-11,10.75),(4.5,-9.4,10.75),(30.6,-13,13.4)):
    for i in range(3): o=cx(-.78,.78,-1.02,1.02,0,.07,SV,.02); o.matrix_world=Matrix.Translation((u+i*1.7,-v,z+.42))@Matrix.Rotation(math.radians(14),4,'X')
# praça das árvores: caminho, bancos, flores e luminárias
for v0_,v1_ in ((-60.5,-8.4),(10.4,35.4)):
    cx(63.1,64.6,v0_,v1_,.3,.6,mat('#EFE3D8',.85),.03)
    for v in np.arange(v0_+4,v1_-2,8.2):
        cx(65.2,65.75,v-1,v+1,.98,1.08,mat('#A9694E',.6),.03); cx(65.8,65.9,v-1,v+1,1.15,1.6,mat('#A9694E',.6),.03); [cx(65.25,65.7,v+s*.8-.06,v+s*.8+.06,.55,1.0,mat('#5A4A4C',.6),.02) for s in (-1,1)]
        for k in range(12): bola(65.1+rd.uniform(-.2,.5),v+2.5+k*.26,.72,.17,mat(rd.choice(['#E5338A','#F2C14E','#D8323A','#FFFFFF']),.7),sub=1)
        cil((62.9,v+4.1,.5),(62.9,v+4.1,4.2),.07,mat('#5A5F66',.5,.3),10); bola(62.9,v+4.1,4.4,.32,mat('#FFF6DE',.3,0,1),sub=2)
zebra(-74.5,-68.3,11.6,15.4,'v')
