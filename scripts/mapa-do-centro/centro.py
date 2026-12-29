# O centro de Taiobeiras em maquete: as lojas como aparecem no Street View (mar/2026), as ruas do OpenStreetMap.
import sys
_D=sys.argv[-1]
def _x(n): exec(compile(open(_D+'/peca_'+n+'.py',encoding='utf8').read(),n,'exec'),globals())
_x('lib'); _x('chao'); h0=.34; _x('casas'); _x('veic'); _x('folha')
# ---------- moldes repetidos (carro, moto, gente, árvore, barraca)
MOLDE={}
def molde(nome,fn):
    global col
    if nome in MOLDE: MOLDE[nome].name='velho_'+nome
    c=bpy.data.collections.new(nome); velho=col; col=c; fn(); col=velho; MOLDE[nome]=c
def poe(nome,u,v,ang=0,z=0,e=1):
    o=bpy.data.objects.new('i',None); o.instance_type='COLLECTION'; o.instance_collection=MOLDE[nome]; o.location=(u,-v,z); o.rotation_euler=(0,0,math.radians(ang)); o.scale=(e,e,e); col.objects.link(o); return o
# ---------- letreiro que se ajusta à placa
def letra(l,p,a,b,zc,t,alt,cor,fonte='seguibl.ttf',n=0,rel=.16,r=.4,m=0,luz=0):
    o=texto(l,p,(a+b)/2,zc,t,alt/.7,mat(cor,r,m,luz),rel,fonte,n); bpy.context.view_layer.update()
    w=max(v[0] for v in o.bound_box)-min(v[0] for v in o.bound_box); k=min(1,(b-a)/w)
    if k<1: o.matrix_world=o.matrix_world@Matrix.Diagonal((k,k if k>.72 else (k+.72)/2 if k<.72 else k,1,1))
    return o
def placa(l,p,a,b,z0,z1,cor,n=.35,r=.4,bev=.1): pw(l,p,a,b,z0,z1,-.05,n,mat(cor,r,0,0,.25),bev,3)
def refletor(l,p,s,z):
    m=mat('#4A4448',.5)
    if l=='S': cil((s,p+.1,z),(s,p+1.0,z+.7),.05,m,8); bola(s,p+1.1,z+.62,.17,mat('#FFF1CF',.3,0,1),sub=2)
    else: cil((p-.1,s,z),(p-1.0,s,z+.7),.05,m,8); bola(p-1.1,s,z+.62,.17,mat('#FFF1CF',.3,0,1),sub=2)
PROD=['#D8323A','#F2C14E','#4F86A6','#FFFFFF','#5FA588','#E5338A','#8E5BA6','#F0A58F','#2F6DB5']
def vitrine(l,p,a,b,z1=3.1,moldura='#FFFFFF',cheia=True,n=0):
    pw(l,p,a,b,h0,z1,n,n+.08,mat('#4A3236',.6),.01); pw(l,p,a+.15,b-.15,h0+.2,z1-.15,n+.05,n+.11,VITRINE(),.01)
    if cheia:
        x=a+.35
        while x<b-.5:
            w=rnd.uniform(.3,.6)
            for z in (h0+.3,h0+1.15,h0+1.95):
                if z+.6<z1-.2 and rnd.random()<.72: pw(l,p,x,min(x+w,b-.3),z,z+rnd.uniform(.35,.62),n+.1,n+.2,mat(rnd.choice(PROD),.6),.03)
            x+=w+.15
    for q in (a,b-.13): pw(l,p,q,q+.13,h0,z1,n,n+.2,mat(moldura,.5),.02)
PORTAS=[('O',-5.7,-31.0)]      # onde dá para entrar: lado, parede, meio da porta
def porta_vidro(l,p,a,b,z1=3.1,n=0): PORTAS.append((l,p,(a+b)/2)); pw(l,p,a,b,h0,z1,n,n+.1,mat('#33262A',.5),.01); pw(l,p,a+.15,b-.15,h0,z1-.2,n+.05,n+.13,VIDRO(),.01); c=(a+b)/2; pw(l,p,c-.05,c+.05,h0,z1-.2,n+.1,n+.18,mat('#D9DBE0'),.01)
def corpo(l,p,a,b,prof,H,par,teto='#D8CBC4',mur=.8):
    q=(a,b,p-prof,p) if l=='S' else (p,p+prof,a,b); predio(*q,H,par,teto,mur); cobre(*q,H,l)
rt=random.Random(9)
def cobre(u0,u1,v0,v1,H,l):   # telha ondulada por trás da platibanda, caixa d'água e ar-condicionado
    if H>10: caixadagua(u0+(u1-u0)*.3,v0+3,H+.1); ar(u0+1,v1-4,H+.12); return
    m=mat(rt.choice(['#D6CDC8','#C9C0BC','#E0D8D2','#CBA897','#C7B7AE']),.6); u0+=.4;u1-=.4;v0+=.4;v1-=.4; f=rt.uniform(.62,.8)
    if l=='S': telhas((u0,v1,H+.12),(u1,v1,H+.12),(u0,v0+(v1-v0)*(1-f),H+.6),m,.55,3.2); caixadagua(u0+1.4,v0+1.5,H+.1); ar(u1-1.9,v0+.9,H+.12)
    else: telhas((u0,v0,H+.12),(u0,v1,H+.12),(u0+(u1-u0)*f,v0,H+.6),m,.55,3.2); caixadagua(u1-1.6,v0+1.6,H+.1); ar(u1-3,v1-1.4,H+.12)
def telhado4(u0,u1,v0,v1,z,k,m,passo=.8,beira=.6):   # quatro águas
    u0-=beira;u1+=beira;v0-=beira;v1+=beira; W,L=v1-v0,u1-u0
    if L>=W: r0,r1=(u0+W/2,(v0+v1)/2),(u1-W/2,(v0+v1)/2)
    else: r0,r1=((u0+u1)/2,v0+L/2),((u0+u1)/2,v1-L/2)
    q=[(u0,v0),(u1,v0),(u1,v1),(u0,v1)]
    faces=[(q[0],q[1],r0,r1),(q[2],q[3],r1,r0),(q[3],q[0],r0,r0),(q[1],q[2],r1,r1)] if L>=W else [(q[3],q[0],r1,r0),(q[1],q[2],r0,r1),(q[0],q[1],r0,r0),(q[2],q[3],r1,r1)]
    for A,B,C,D_ in faces: agua(A+(z,),B+(z,),C+(z+k,),D_+(z+k,),m,passo)
    for A,B in ((q[0],r0),(q[1],r1 if L>=W else r0),(q[2],r1),(q[3],r0 if L>=W else r1),(r0,r1)): cil((*A,z+.14 if A in q else z+k+.2),(*B,z+k+.2),.2,m,10)
def agua(A,B,C,Dd,m,passo=.8,fiada=1.0):    # beiral A-B, cumeeira C-Dd
    A,B,C,Dd=[Vector((x[0],-x[1],x[2])) for x in (A,B,C,Dd)]; L=(B-A).length; e=(B-A)/L; g=(C-A)-e*((C-A).dot(e)); G=g.length; g/=G; nr_=e.cross(g); nr_=nr_ if nr_.z>0 else -nr_
    a1=(C-A).dot(e); b1=(Dd-A).dot(e); nt=max(2,round(L/passo)); K=8; na=nt*K; nf=max(2,round(G/fiada)); vs=[];fs=[]
    for j in range(nf):
        for sub in (0,1):
            t=(j+sub)/nf; lift=.2 if sub==0 else .06; lo,hi=a1*t,L+(b1-L)*t
            for i in range(na+1):
                s=min(max(L*i/na,lo),hi); an=2*math.pi*s/(L/nt); vs.append(A+e*s+g*(G*t)+nr_*(.13*(abs(math.cos(an/2))**.7)+lift))
    r=na+1
    for j in range(2*nf-1):
        for i in range(na): k=j*r+i; fs.append([k,k+1,k+r+1,k+r])
    me=bpy.data.meshes.new('ag'); me.from_pydata([tuple(v) for v in vs],[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if sum(f.normal.z*f.calc_area() for f in bm.faces)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
    bm.to_mesh(me); bm.free(); o=liga(me,'ag',m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
TERRA=['#C98873','#BE7C68','#D29A85','#C28A78']; ZINCO=['#CFC6C1','#BFB6B3','#DAD0C9','#B9AEAC']
def galpao(u0,u1,v0,v1,h,par,tel,ns=True,incl=.16):   # barracão de telha ondulada
    m=mat(par,.75); mt=mat(tel,.55,.1); um,vm=(u0+u1)/2,(v0+v1)/2; H=h+h0
    if ns:
        k=H+(u1-u0)*incl; forma('S',v1,[(u0,0),(u0,H),(um,k),(u1,H),(u1,0)],-(v1-v0),0,m,.08); telhas((u0-.3,v0-.3,H),(u0-.3,v1+.3,H),(um,v0-.3,k),mt,.5,4); telhas((u1+.3,v0-.3,H),(u1+.3,v1+.3,H),(um,v0-.3,k),mt,.5,4)
        for t in (.3,.7): 
            y=v0+(v1-v0)*t
            for sgn in (-1,1): pass
    else:
        k=H+(v1-v0)*incl; forma('O',u0,[(v0,0),(v0,H),(vm,k),(v1,H),(v1,0)],-(u1-u0),0,m,.08); telhas((u0-.3,v1+.3,H),(u1+.3,v1+.3,H),(u0-.3,vm,k),mt,.5,4); telhas((u0-.3,v0-.3,H),(u1+.3,v0-.3,H),(u0-.3,vm,k),mt,.5,4)
    if v1-v0>6: fila('S',v1,u0+1,u1-1,max(1,int((u1-u0)//4)),1.6,1.6,2.9)
def casinha(u0,u1,v0,v1,h,q=None): casa(u0,u1,v0,v1,h,rnd.choice(PAR),q or rnd.choice(TERRA))
PAR[:]=['#FBEFE4','#F6E2D3','#F3D6CC','#FFF7EE','#EFD9C6','#E9CFC6']
# ---------- pintura das ruas
br_=mat('#FFF6EE',.7)
def tinta(u0,u1,v0,v1,z=.012): cx(u0,u1,v0,v1,-.05,z,br_,0)
def dentro_mapa(u,v): return U0+2<u<U1-2 and V0+2<v<V1-2
def tracos(q):   # faixa tracejada no meio da rua
    for (ax,ay),(bx,by) in zip(q,q[1:]):
        L=math.hypot(bx-ax,by-ay); n=int(L//4.6)
        for k in range(n):
            t=(k+.5)*4.6; x,y=ax+(bx-ax)*t/L,ay+(by-ay)*t/L
            if not(U0+2<x<U1-2 and V0+2<y<V1-2): continue
            if any(q2 is not q and min(_ds((x,y),a,b) for a,b in zip(q2,q2[1:]))<w2+2.5 for q2,w2 in cena['ruas']): continue
            o=cx(-1.05,1.05,-.11,.11,-.05,.012,br_,0); o.matrix_world=Matrix.Translation((x,-y,0))@Matrix.Rotation(-math.atan2(by-ay,bx-ax),4,'Z')
def _ds(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]; t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy+1e-9))); return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
for q,w in cena['ruas']:
    if q[0] not in ([-13.8,1.4],[-66,39.2]): tracos(q)
def zebra(u0,u1,v0,v1,ao):   # listras ao longo de 'ao'
    if ao=='u':
        k=v0
        while k+.62<=v1: tinta(u0,u1,k,k+.62); k+=1.22
    else:
        k=u0
        while k+.62<=u1: tinta(k,k+.62,v0,v1); k+=1.22
zebra(-4.6,-1.9,-3.4,6.4,'u'); zebra(-12.8,-6.2,-7.6,-5.2,'v'); zebra(49.6,52.2,-3.4,6.4,'u'); zebra(-18,-12,8.2,10.8,'v'); zebra(53.8,61,-8.4,-5.8,'v'); zebra(73,80,-8.4,-5.8,'v'); zebra(-22.8,-20.2,38.4,45.6,'u'); zebra(50.2,52.8,40,47,'u'); zebra(-12.8,-6.2,-62.4,-60,'v')
# ---------- AV. DA LIBERDADE, lado de cima, do poente para a travessa
PREDIOS=[]; _predio=predio
def predio(u0,u1,v0,v1,*a,**k): PREDIOS.append((u0,u1,v0,v1)); return _predio(u0,u1,v0,v1,*a,**k)
P=-5.5
_L=[('brito',9.4),('galeria',2.2),('newemb',7.4),('verde',4.3),('taio',5.5),('gourmet',6.3),('pabrin',6.1),('betel',5.5),('globo',7.0)]; _LJ={}; _q=-25.4
for n_,w_ in reversed(_L): _LJ[n_]=(_q-w_,_q-.08); _q-=w_
# Drogarias Brito
a,b=_LJ['brito']; corpo('S',P,a,b,16,5.6,'#FFFFFF'); placa('S',P,a+.1,b-.1,3.9,8.4,'#22408F',.5); placa('S',P,a+1.2,b-3.4,4.1,8.2,'#FFFFFF',.8,bev=.4)
placa('S',P+.8,a+1.7,a+4,4.9,7.4,'#22408F',.12); letra('S',P,a+1.8,a+3.9,6.15,'B',1.9,'#FFFFFF',n=.92); letra('S',P,a+4.3,b-3.7,6.95,'DROGARIAS',.75,'#D8323A',n=.8); letra('S',P,a+4.3,b-3.7,5.55,'BRITO',1.35,'#22408F',n=.8)
for i in range(3): letra('S',P,b-3,b-.5,7.2-i*.95,('3845-1766','9163-4747','9958-8000')[i],.5,'#FFFFFF',n=.5)
for i in range(3): vitrine('S',P,a+.5+i*2.95,a+3.1+i*2.95,3.4)
for x in (a+.2,a+3.3,a+6.25,b-.2): pw('S',P,x-.2,x+.2,h0,3.9,0,.35,mat('#FFFFFF'))
for i in range(4): refletor('S',P,a+1.2+i*2.2,8.4)
# Galeria Lanches (corredor) e New Embalagens
a,b=_LJ['galeria']; corpo('S',P,a,b,12,4.4,'#F6E2D3'); placa('S',P,a+.1,b-.1,3.3,6.1,'#D8323A',.4); letra('S',P,a+.3,b-.3,5.0,'Galeria',.75,'#FFF4D6','segoescb.ttf',.4); letra('S',P,a+.3,b-.3,4.1,'Lanches',.6,'#FFE08A','segoescb.ttf',.4); pw('S',P,a+.4,b-.4,h0,3.1,0,.06,mat('#4A3236'))
a,b=_LJ['newemb']; corpo('S',P,a,b,16,5.2,'#2A4BB0'); placa('S',P,a+.05,b-.05,3.6,7.2,'#2A4BB0',.45)
el=[((a+b)/2+3.5*math.cos(t*math.pi/16),5.75+1.0*math.sin(t*math.pi/16)) for t in range(32)]; forma('S',P+.45,el,0,.18,mat('#F1F3F6',.4),.05); letra('S',P,a+1.2,b-1.2,5.75,'NEW EMBALAGENS',.95,'#26262C','impact.ttf',.63); letra('S',P,a+.8,b-.8,4.2,'Tudo para Festas e Doceria',.5,'#FFFFFF','segoescb.ttf',.45)
for i in range(2): vitrine('S',P,a+.5+i*3.3,a+3.2+i*3.3,3.2,'#2A4BB0')
for i in range(3): refletor('S',P,a+1.2+i*2.4,7.2)
# Sacolão Cheiro Verde
a,b=_LJ['verde']; corpo('S',P,a,b,13,4.8,'#2E8A4E'); placa('S',P,a+.05,b-.05,3.7,6.4,'#2E8A4E',.4); letra('S',P,a+.4,b-.4,5.45,'CHEIRO VERDE',.75,'#FFFFFF','georgiab.ttf',.4); letra('S',P,a+1,b-1,4.4,'SACOLÃO',.5,'#D7F0C8','seguibl.ttf',.4)
pw('S',P,a+.4,b-.4,h0,3.3,0,.06,mat('#3A4A38')); toldo('S',P,a-.1,b+.1,3.75,5,'#37A862','#37A862',2.3,1.0)
FR=['#E0503C','#F2A33A','#F7D154','#7DB35A','#8E3B63','#C9D86A']
def caixote(u,v,z=h0,cor=None):
    cx(u,u+.85,v,v+.6,z,z+.35,mat('#B9875F',.8),.04); f_=mat(cor or rnd.choice(FR),.45)
    for i in range(6): bola(u+.15+(i%3)*.27,v+.17+(i//3)*.27,z+.4,.15,f_,sub=2)
for i in range(4): caixote(a+.3+i*.92,P+.35); caixote(a+.3+i*.92,P+.15,h0+.5)
# Taiô Farma
a,b=_LJ['taio']; corpo('S',P,a,b,16,6.2,'#FFFFFF'); placa('S',P,a+.05,b-.05,4.4,8.6,'#FFFFFF',.45); placa('S',P,a,b,8.5,8.8,'#22408F',.55); placa('S',P,a-.05,b+.05,3.6,4.35,'#E0392E',.7)
letra('S',P,a+1.7,b-.3,7.4,'Taiô',1.25,'#2A4BB0','seguibl.ttf',.45); letra('S',P,a+1.4,b-.3,5.75,'Farma',1.15,'#E0392E','seguibl.ttf',.45); letra('S',P,a+.8,b-.3,3.98,'9 9120-2000',.42,'#FFFFFF',n=.7)
for (x,z) in ((a+.9,7.4),(a+.9,6.6),(a+.5,7.0),(a+1.25,6.7)): forma('S',P+.45,[(x+.42*math.cos(t*math.pi/8),z+.42*math.sin(t*math.pi/8)) for t in range(16)],0,.16,mat('#E0392E' if x>a+.6 else '#2A4BB0',.4),.03)
for x in (a+.35,b-.35): pw('S',P,x-.35,x+.35,h0,3.6,0,.3,mat('#E0392E',.4))
vitrine('S',P,a+.9,a+2.7,3.4); porta_vidro('S',P,a+2.8,b-.9,3.4)
# Restaurante Espaço Gourmet
a,b=_LJ['gourmet']; corpo('S',P,a,b,15,4.4,'#34303A'); placa('S',P,a+.05,b-.05,3.5,5.9,'#2B2427',.45); placa('S',P+.4,a+1.7,b-1.7,3.75,5.65,'#C22A33',.12,bev=.5); letra('S',P,a+1.9,b-1.9,4.75,'Espaço Gourmet',.95,'#FFFFFF','segoescb.ttf',.54); letra('S',P,a+2,b-2,5.4,'RESTAURANTE',.32,'#FFE9C9','seguibl.ttf',.54)
for (x,c) in ((a+.55,'#E0A040'),(a+1.1,'#7DB35A'),(b-.55,'#E0503C'),(b-1.1,'#F2C14E')): forma('S',P+.4,[(x+.42*math.cos(t*math.pi/8),4.4+rnd.uniform(-.3,.3)+.42*math.sin(t*math.pi/8)) for t in range(16)],0,.1,mat(c,.5),.02)
porta_vidro('S',P,a+1.8,a+3.9,3.1); pw('S',P,a+4.6,b-.8,1.5,3.1,.02,.1,VIDRO()); pw('S',P,a+4.5,b-.7,h0,1.4,0,.2,mat('#C22A33',.5)); pw('S',P,a+.4,a+1.4,h0,1.4,0,.2,mat('#C22A33',.5))
# Pabrin Papelaria
a,b=_LJ['pabrin']; corpo('S',P,a,b,16,5.4,'#FBF7F2'); placa('S',P,a+.05,b-.05,4.6,7.3,'#FFFFFF',.7); placa('S',P,a,b,3.6,4.6,'#D8323A',.95,bev=.3); letra('S',P,a+.5,a+2.4,6.1,'pa',1.35,'#23407F','segoeprb.ttf',.7); letra('S',P,a+2.3,b-1.9,5.75,'brin',1.35,'#D8323A','segoeprb.ttf',.7); letra('S',P,b-2.6,b-.3,6.55,'PAPELARIA',.42,'#D8323A',n=.7); letra('S',P,b-2.6,b-.3,5.9,'E PRESENTES',.36,'#D8323A',n=.7)
for i in range(4): vitrine('S',P,a+.25+i*1.4,a+1.55+i*1.4,3.5,cheia=i!=2)
# Betel Papelaria
a,b=_LJ['betel']; corpo('S',P,a,b,16,5.2,'#FBF7F2'); placa('S',P,a+.05,b-.05,3.6,7.3,'#C22F3A',.45); placa('S',P+.4,a+.7,b-.7,3.9,6.6,'#FBF0B8',.2,bev=.25); letra('S',P,a+1,b-1,5.0,'BETEL',1.15,'#26262C','ariblk.ttf',.6); letra('S',P,a+1,b-1,4.25,'PAPELARIA • PRESENTES',.32,'#C22F3A',n=.6)
for i in range(3): forma('S',P+.6,[(a+1.6+x*.32,5.95+i*.2+.35*math.sin(x/10*math.pi)*(.6+i*.2)) for x in range(9)]+[(a+1.6+x*.32,5.86+i*.2+.35*math.sin(x/10*math.pi)*(.6+i*.2)) for x in range(8,-1,-1)],0,.08,mat('#C22F3A'),.01)
vitrine('S',P,a+.3,a+1.9,3.4); porta_vidro('S',P,a+2.0,a+3.5,3.4); vitrine('S',P,a+3.6,b-.3,3.4)
# 10zão da Variedade (roxo) e a sorveteria Chiquinha, com o banner do Globo das Utilidades por cima (foto do dono, 29/12/2026)
a,b=_LJ['globo']; corpo('S',P,a,b,15,10.6,'#E9DCC6','#CDBFAE'); fila('S',P,a+.8,b-.8,3,.8,8.2,9.9); fila('O',a,P-13.5,P-1.5,4,1.2,8.0,9.8); m_=a+4.5; RX='#5A2FA8'
placa('S',P,a+.05,b-.05,5.75,7.55,'#2A2A2F',.3); letra('S',P+.3,a+.5,b-2.7,6.65,'GLOBO',.75,'#FFFFFF','ariblk.ttf',0,.08); letra('S',P+.3,b-2.6,b-.3,6.6,'DAS UTILIDADES',.34,'#FFFFFF',n=0,rel=.06); cx(a-.05,b+.05,P-.1,P+.75,5.4,5.72,mat('#F6F1E8',.6),.05)
placa('S',P,a+.02,m_,3.3,5.35,RX,.75,.3); letra('S',P+.75,a+.3,a+1.95,4.45,'10',1.35,'#F7A23B','seguibl.ttf',0,.14); letra('S',P+.75,a+1.75,m_-.15,4.62,'ZÃO',.72,'#F7A23B','seguibl.ttf',0,.12); letra('S',P+.75,a+1.8,m_-.2,3.85,'DA VARIEDADE',.42,'#F7A23B','seguibl.ttf',0,.1)
for q in (a+.02,m_-.55): pw('S',P,q,q+.53,h0,3.4,0,.6,mat(RX,.35))
vitrine('S',P,a+.6,a+2.6,3.3,RX); porta_vidro('S',P,a+2.65,m_-.6,3.3)
for k,(x,z,c_) in enumerate([(.95,1.0,'#F49AB5'),(1.5,1.1,'#7FD0CE'),(2.05,.95,'#F49AB5'),(1.2,1.65,'#7FD0CE'),(1.8,1.7,'#F6C5D5'),(1.5,2.25,'#F49AB5')]): bola(a+x,P+.3,z,.27,mat(c_,.3),sub=2)
placa('S',P,m_+.05,b-.05,3.5,5.35,'#F7D43A',.6,.3); forma('S',P+.6,[(m_+.08,3.53),(m_+1.0,3.53),(m_+.08,5.3)],0,.05,mat('#7B4BC4',.4),.01); forma('S',P+.6,[(b-.08,5.32),(b-.9,5.32),(b-.08,3.7)],0,.05,mat('#59C3E6',.4),.01); letra('S',P+.65,m_+.3,b-.3,4.4,'CHIQUINHA',.62,'#E3337F','seguibl.ttf',0,.12)
pw('S',P,m_+.1,b-.1,h0,3.45,0,.05,mat('#F4F1EA')); porta_vidro('S',P,m_+.9,b-.4,3.1); pw('S',P,m_+.15,m_+.75,h0,2.7,.05,.16,mat('#E3337F',.5))

# D'Farma, na esquina da travessa: branca, três andares, letreiro azul e a flor
u0,u1,v0,v1=-25.3,-13.7,-18.5,-5.5; H=10.2; W=mat('#FFFFFF',.45); AZ=mat('#2340A0',.35)
predio(u0,u1,v0,v1,H,'#FFFFFF','#DCE3E8',.8)
for z in (6.2,8.3): fila('S',v1,u0+.9,u1-.9,3,1,z,z+1.35,quad='#E4EBF0'); 
fila('O',u0,v0+1,v1-1,4,.9,8.5,9.7,quad='#E4EBF0')
cx(u0+.05,u1+.6,v0+.4,v1+1.0,3.3,5.75,W,.4,6); cx(u0+.03,u1+.62,v0+.38,v1+1.02,3.26,3.5,mat('#2B4BA8',.4),.08)
letra('S',v1+1.0,u0+1.2,u1-.4,4.6,"d'farma",1.75,'#2340A0','seguibl.ttf',0,.2)
vitrine('S',v1,u0+.4,u0+3.6,3.2); porta_vidro('S',v1,u0+4,u0+7,3.2); vitrine('S',v1,u0+7.4,u1-.5,3.2)
for x in (u0+.2,u0+3.8,u0+7.2,u1-.2): pw('S',v1,x-.2,x+.2,h0,3.3,0,.35,W)
fc=(u0+u1)/2; fz=H+1.5; _antes=set(bpy.data.objects)
for a_,cor,t in ((172,'#2F9E63',3.3),(8,'#2F9E63',3.3),(148,'#7CC07A',3.4),(32,'#7CC07A',3.4),(122,'#D8323A',3.7),(58,'#D8323A',3.7),(90,'#E8505A',4.1)): folha(fc,fz,math.radians(a_),t,cor)
bpy.context.view_layer.update(); _g=Matrix.Translation((fc,-(v1-4),0))@Matrix.Rotation(math.radians(-45),4,'Z')@Matrix.Translation((-fc,v1-4,0))
for o in set(bpy.data.objects)-_antes: o.matrix_world=_g@o.matrix_world   # a flor olha para quem ve o mapa
cx(fc-1.4,fc+1.4,v1-4.4,v1-3,H,H+1.0,W,.15); ar(u0+1.5,v0+2,H+.15); caixadagua(u0+3,v0+6,H+.1,'#C9D6DE')
# ---------- depois da travessa: a esquina da Look com o Comercial Santos
u0,u1,v0,v1=-5,11.6,-14.2,-5.5; H=10.6; VV=mat('#6FA7A6',.09,.25,0,.6)
predio(u0,u1,v0,v1,H,'#EFE0C4','#CDB9A2')
for z in (5.6,8.1): fila('O',u0,v0+.9,v1-.9,2,1.2,z,z+1.8,vid=VV); fila('S',v1,u0+1.1,u1-1.1,4,1.2,z,z+1.8,vid=VV)
cx(u0-.35,3.4,v0,v1+.35,h0,4.9,mat('#2B2427',.4),.12); placa('O',u0-.35,v0+.8,v1-.4,3.2,4.75,'#F0348A',.4); letra('O',u0-.35,v0+1.4,v1-1,4.0,'Look',1.15,'#FFFFFF','segoescb.ttf',.4)
placa('S',v1+.35,u0+.4,3.0,3.2,4.75,'#F0348A',.4); letra('S',v1+.35,u0+1,2.6,4.0,'Look',1.15,'#FFFFFF','segoescb.ttf',.4)
vitrine('O',u0-.35,v0+.8,v1-.6,2.9,'#2B2427'); vitrine('S',v1+.35,u0+.6,u0+3.6,2.9,'#2B2427'); porta_vidro('S',v1+.35,u0+4,u0+7.6,2.9)
placa('S',v1,3.5,u1-.05,3.9,5.3,'#8E9296',.45); letra('S',v1,4,u1-.4,4.6,'COMERCIAL SANTOS',.75,'#FFFFFF','seguibl.ttf',.45); toldo('S',v1,3.5,u1,3.95,5,'#4F9A78','#4F9A78',2.0,.8)
pw('S',v1,3.9,u1-.4,h0,3.3,0,.06,mat('#4A3236'))
for i in range(5): cx(4.4+i*1.2,5.3+i*1.2,v1+.1,v1+.9,h0,h0+rnd.choice([.5,.9,1.2]),mat(rnd.choice(['#F4F1EA','#D9C7A8','#4F86A6','#D8A24A']),.8),.12)
caixadagua(u0+12,v0+3,H+.1); ar(u0+3,v0+3,H+.15)
_x('pink'); _x('nilma')
# ---------- a travessa acima do escritório: Multimix, RaroZ, Kamilla
X=-5
def corpoO(a,b,prof,H,par,teto='#D8CBC4',mur=.8): corpo('O',X,a,b,prof,H,par,teto,mur)
a,b=-47.4,-39.75; corpoO(a,b,15,4.8,'#F3E4DC'); placa('O',X,a+.05,b-.05,3.4,6.4,'#D8323F',.6); letra('O',X,a+.4,b-.4,5.15,'MultiMix',1.35,'#FFFFFF','seguibl.ttf',.6,.22); letra('O',X,a+1,b-1,3.95,'utilidades',.5,'#FFD9DC','segoescb.ttf',.6); vitrine('O',X,a+.6,b-3.2,3.2); porta_vidro('O',X,b-3,b-.6,3.2)
a,b=-52.4,-47.5; corpoO(a,b,14,5.6,'#5A4640'); placa('O',X,a+.1,b-.1,3.6,5.7,'#1F1B1E',.4); letra('O',X,a+.6,b-.5,4.65,'RAROZ',.95,'#E3B65A','georgiab.ttf',.4,m=.5,r=.3); vitrine('O',X,a+.4,a+2.6,3.3,'#2B2427'); porta_vidro('O',X,a+2.8,b-.4,3.3)
a,b=-61.4,-52.5; corpoO(a,b,14,8.6,'#454149'); fila('O',X,a+1,b-1,2,1.4,6.3,7.9); cx(X-.25,X+.2,a,b,h0,5.6,mat('#F2CB55',.5),.1); placa('O',X-.25,a+.5,b-.5,3.9,5.4,'#FFFFFF',.35); letra('O',X-.25,a+.8,b-.8,4.65,'Kamilla Modas',.95,'#C22F6A','segoescb.ttf',.35); toldo('O',X-.25,a+.7,a+4.2,3.9,4,'#F2CB55','#F7DB85',1.5,.8); toldo('O',X-.25,b-4.2,b-.7,3.9,4,'#F2CB55','#F7DB85',1.5,.8); vitrine('O',X-.25,a+.8,a+4,3.1); vitrine('O',X-.25,b-4,b-.8,3.1)
# ---------- Av. da Liberdade depois da esquina
def lj(w):
    global _u
    a=_u; _u+=w; return a,_u-.08
_u=11.75
a,b=lj(6); corpo('S',P,a,b,13,5.6,'#D9CE8E'); pw('S',P,a,b,h0,6.6,0,.14,mat('#D9CE8E',.6))
for q in ((a,a+.45,h0,6.6),(b-.45,b,h0,6.6),(a,b,6.2,6.7),(a,b,3.5,3.9)): pw('S',P,*q,.05,.4,mat('#D22F77',.4))
letra('S',P,a+.6,b-.6,5.35,'Sônia',1.25,'#D22F77','segoeprb.ttf',.16); letra('S',P,a+2.4,b-.6,4.4,'kids',.95,'#2F6DB5','segoeprb.ttf',.16); vitrine('S',P,a+.7,a+2.6,3.3,'#D22F77',n=.1); vitrine('S',P,a+3.2,b-.7,3.3,'#D22F77',n=.1)
a,b=lj(5.2); corpo('S',P,a,b,13,5.4,'#EF7A2E'); placa('S',P,a,b,3.6,6.6,'#EF7A2E',.45); letra('S',P,a+.7,b-.7,5.1,'Mix Taiô',1.15,'#FFFFFF','seguibl.ttf',.45,.24); porta_vidro('S',P,a+1,b-1.6,3.3)
for x in (a+.4,b-.7): pw('S',P,x-.35,x+.35,h0,3.6,0,.35,mat('#EF7A2E'))
a,b=lj(7); corpo('S',P,a,b,14,8.4,'#EFE8DD'); fila('S',P,a+1,b-1,2,1.6,6,7.7); cx(a-.05,b+.05,P-.2,P+1.3,5.2,5.5,mat('#DDD3C6'),.06)
rnd2=random.Random(3)
for i in range(7):
    for j in range(8): pw('S',P,a+i*.99,a+i*.99+.95,h0+j*.62,h0+j*.62+.58,0,.05,mat(rnd2.choice(['#EADFCB','#F2EADB','#DFCFB4','#F6EFE4']),.6),.015)
placa('S',P,a+.4,a+3.4,3.7,4.95,'#6B5F58',.3); letra('S',P,a+.6,a+3.2,4.3,'Volponi',.7,'#F5C84B','segoescb.ttf',.3); placa('S',P,a+3.7,b-.6,3.7,4.95,'#26262C',.45); letra('S',P,a+3.9,b-.8,4.3,'FASTCELL',.55,'#F08A4B','seguibli.ttf',.45); vitrine('S',P,a+.8,a+3,3.3,n=.05); porta_vidro('S',P,a+3.9,b-1.2,3.3,n=.05)
a,b=lj(9); corpo('S',P,a,b,15,13.2,'#F4F1EC','#CFC8C2')
for z in (5.6,8.2,10.8):
    cx(a-.04,b+.04,P-15.04,P+.04,z+.1,z+1.7,mat('#A79F98',.7),.03); fila('S',P,a+1,a+3.4,1,1,z+.1,z+1.7); fila('S',P,b-3.4,b-1,1,1,z+.1,z+1.7); fila('S',P,a+4.1,a+5,1,1,z+.6,z+1.5,folhas=1); fila('O',a,P-13,P-1,4,1.6,z+.1,z+1.7)
cx(a-.05,b+.05,P-.2,P+1.4,4.9,5.2,mat('#4A4448'),.06); pw('S',P,a+.05,a+4.5,h0,4.9,0,.2,mat('#1F1B1E',.25,0,0,.6)); placa('S',P+.2,a+.4,a+4.2,3.6,4.8,'#1F1B1E',.25); letra('S',P+.2,a+.6,a+4,4.2,'GIL FASHION',.7,'#F3E7C9','bahnschrift.ttf',.25); vitrine('S',P+.2,a+.4,a+2.2,3.3,'#1F1B1E'); porta_vidro('S',P+.2,a+2.4,a+4.2,3.3)
pw('S',P,a+4.55,b-.05,h0,4.9,0,.2,mat('#CFC5B8',.6)); letra('S',P+.2,a+5,b-.5,4.15,'reveste',.75,'#3A3034','seguibl.ttf',0); vitrine('S',P+.2,a+4.9,a+6.7,3.3); vitrine('S',P+.2,a+7,b-.4,3.3)
a,b=lj(4.9); corpo('S',P,a,b,13,7.6,'#C98468','#CDB9A2'); pw('S',P,a,b,h0,6.4,0,.3,mat('#26262C',.3,0,0,.5)); letra('S',P,a+.4,b-.4,5.2,'KAPRICHO',.85,'#E9EDF2','framdit.ttf',.3,m=.5,r=.3); vitrine('S',P+.3,a+.4,a+2.5,3.6,'#26262C'); porta_vidro('S',P+.3,a+2.7,b-.4,3.6)
a,b=lj(8.2); H=10.8; corpo('S',P,a,b,15,H-2.4,'#F3E6DC','#D2A08E',.2); RS=mat('#E9B7A2',.6)
for x in (a+.4,b-.4,(a+b)/2): cil((x,P-.4,h0),(x,P-.4,H),.45,RS,20)
for x in (P-14.4,P-7.5): cil((b-.4,x,h0),(b-.4,x,H),.45,RS,20)
for i in range(3): 
    c=a+1.7+i*2.4; pw('S',P,c-.75,c+.75,5.9,7.1,0,.12,mat('#FFFFFF')); forma('S',P,[(c+.75*math.cos(t*math.pi/10),7.1+.55*math.sin(t*math.pi/10)) for t in range(11)],0,.12,mat('#FFFFFF')); pw('S',P,c-.6,c+.6,6.05,7.15,.08,.16,VIDRO())
fila('O',a,P-13,P-1.5,4,1.3,5.9,7.4)
for q in np.arange(a+.3,b-.2,.42): cil((q,P-.25,H-2.2),(q,P-.25,H-1.35),.05,mat('#FFFFFF'),6)
cx(a,b,P-.35,P-.15,H-1.4,H-1.25,mat('#FFFFFF'),.03); telhado4(a,b,P-15,P,H,2.2,mat('#BE7C68',.7),.8,.7)
cx(a+.1,b+.9,P-14,P+.9,3.7,5.5,mat('#6E2349',.35,0,0,.4),.35,6); letra('S',P+.9,a+1,b-.4,4.85,'VISUAL',.95,'#F5E3A6','segoeuib.ttf',0,.2); letra('S',P+.9,a+3.2,b-.4,4.05,'MODAS',.45,'#F5E3A6','segoeuib.ttf',0,.16); vitrine('S',P,a+.7,a+3.6,3.5); vitrine('S',P,a+4.4,b-.8,3.5)
# ---------- PRAÇA JOAQUIM TEIXEIRA, lado do nascente (de frente para nós)
X=81.3; v=-5.6
def lo(w):
    global v
    b=v; v-=w; return v+.08,b
a,b=lo(5.2); cx(X,X+12,a,b,0,4.2,mat('#F7F1E8',.7)); telhado4(X,X+12,a-4.6,b,4.2,2.0,mat('#C28A78',.7),.8,.7); pw('O',X,a+.5,a+2.2,h0,3.1,0,.1,mat('#C9C4BF',.5)); forma('O',X,[((a+b)/2+1+.95*math.cos(t*math.pi/3+.52),2.4+.95*math.sin(t*math.pi/3+.52)) for t in range(6)],0,.12,mat('#3F6B4A',.4)); letra('O',X,a+2.6,b-.4,2.45,'SACOLÃO',.42,'#F7E7B5',n=.13); pw('S',b,X+2,X+4,1.4,2.8,0,.1,mat('#C9C4BF')); pw('S',b,X+6,X+8,1.4,2.8,0,.1,mat('#C9C4BF'))
a,b=lo(4.6); cx(X-.2,X+12,a,b,0,4.2,mat('#23222A',.4)); placa('O',X-.2,a,b,3.2,4.4,'#1E2A78',.3); forma('O',X-.2,[((a+b)/2-.8+1.05*math.cos(t*math.pi/12),3.9+1.05*math.sin(t*math.pi/12)) for t in range(24)],.3,.5,mat('#2A45B8',.3),.05); letra('O',X-.2,(a+b)/2-1.6,(a+b)/2,3.95,'NV',.75,'#FFFFFF',n=.5); vitrine('O',X-.2,a+.3,a+2.2,3,'#23222A'); porta_vidro('O',X-.2,a+2.4,b-.3,3)
a,b=lo(9.4); corpoO(a,b,14,8,'#EFECEA'); fila('O',X,a+1,b-1,3,1.3,5.6,7.2); cx(X-1.1,X+.1,a,b,4.7,4.95,mat('#DAD4CF'),.06); pw('O',X,a,b,h0,1.6,0,.08,mat('#B98A5A',.7)); placa('O',X,a+1,b-1,3.4,4.55,'#4A2C22',.3); letra('O',X,a+1.4,b-1.4,4.0,'Doce Aroma',.8,'#FFE9C9','segoescb.ttf',.3); porta_vidro('O',X,a+1.4,a+3.8,3.1); vitrine('O',X,a+5.2,b-1.2,3.1)
a,b=lo(9); corpoO(a,b,14,7.8,'#B9B5B4'); fila('O',X,a+1,b-1,3,1.3,5.7,7.1); placa('O',X,a+.1,b-.1,3.4,5.3,'#FFFFFF',.35); placa('O',X+.0,a+4.4,b-.3,3.6,5.1,'#F08A2E',.45); placa('O',X,a+3.5,a+5,3.6,5.1,'#A6CC3A',.5); letra('O',X,a+.4,a+3.4,4.35,'Lima Limão',.75,'#EF7A2E','segoeprb.ttf',.35); letra('O',X,a+5.1,b-.5,4.35,'one store',.7,'#FFFFFF','segoeuib.ttf',.45); vitrine('O',X,a+.6,a+3.6,3.2); vitrine('O',X,a+4.4,a+6.8,3.2); pw('O',X,b-1.6,b-.5,h0,3,0,.1,mat('#8D9AA0'))
a,b=lo(9.4); corpoO(a,b,14,8,'#EDEFF1'); fila('O',X,a+1,b-1,3,1.3,5.9,7.4); pw('O',X,a,b,h0,3.8,0,.1,mat('#2F5FA0',.6)); pw('O',X,a,b,h0,1.4,.05,.14,mat('#B0404A',.6)); placa('O',X,a+.05,b-.05,3.7,5.5,'#D9485A',.6); letra('O',X,a+1.2,b-.8,4.6,'CONSTRU COSTA',.85,'#FFFFFF','impact.ttf',.6); pw('O',X,a+1,a+4,h0,3.2,.08,.18,mat('#4A3236')); pw('O',X,b-4,b-1,h0,3.2,.08,.18,mat('#4A3236'))
a,b=lo(10.4); corpoO(a,b,14,5.6,'#2A45A0'); placa('O',X,a+.05,b-.05,3.9,7,'#F6F7FA',.5); pw('O',X,a,b,6.95,7.3,.0,.6,mat('#22408F')); letra('O',X,a+3.6,b-.7,5.75,'REDE',.5,'#D8323A','seguibli.ttf',.5); letra('O',X,a+2.6,b-.7,4.85,'ALBATROZ',.95,'#22408F','seguibli.ttf',.5)
forma('O',X+0,[(a+1,5.4),(a+1.7,6.2),(a+2.6,6.4),(a+3.4,6.1),(a+2.7,5.9),(a+2.2,5.3),(a+1.6,5.6)],.5,.65,mat('#D8323A'),.03); vitrine('O',X,a+.5,a+3.6,3.3); porta_vidro('O',X,a+4,a+6.2,3.3); vitrine('O',X,a+6.6,b-.5,3.3)
for x in (a+.25,a+3.8,a+6.4,b-.25): pw('O',X,x-.2,x+.2,h0,3.9,0,.35,mat('#D8323A'))
a,b=lo(8); corpoO(a,b,13,5.2,'#F3D6CC'); placa('O',X,a+.3,b-.3,3.5,5,'#5B4A8A',.35); letra('O',X,a+.8,b-.8,4.25,'Link moda',.8,'#FFFFFF','segoescb.ttf',.35); vitrine('O',X,a+.8,a+3.8,3.1); vitrine('O',X,a+4.4,b-.8,3.1)
# sul da Conrado Rocha
for (a,b,H,par,cor,t,ct,f) in ((6.2,14.4,5.2,'#F6E2D3','#3E8E8A','Di Casa Decor','#FFFFFF','segoescb.ttf'),(14.6,22.4,7.8,'#EFECEA','#2A45A0','HS Calçados','#FFFFFF','seguibli.ttf'),(22.6,30,5,'#F3D6CC','#E0A040','Premium','#3A3034','georgiab.ttf'),(30.2,37,7.4,'#FBEFE4','#C22A33','','#FFFFFF','seguibl.ttf')):
    X=81.7+3*(b+.5)/47.5      # a rua vai abrindo para o nascente
    corpoO(a,b,13,H,par); placa('O',X,a+.3,b-.3,3.5,5,cor,.35); vitrine('O',X,a+.6,(a+b)/2-.2,3.1); vitrine('O',X,(a+b)/2+.3,b-.6,3.1)
    if t: letra('O',X,a+.8,b-.8,4.25,t,.8,ct,f,.35)
    if H>7: fila('O',X,a+1,b-1,3,1,5.7,7.1)
    caixadagua(X+8,(a+b)/2,H)
# ---------- MERCADO MUNICIPAL
u0,u1,v0,v1=-5.5,49.3,10.2,37; vm=(v0+v1)/2; A=6.2; CR=mat('#BCCFA0',.7); TB=mat('#B7A69C',.6)
cx(u0,u1,v0,v1,0,A,CR,.15); cx(u0-.06,u1+.06,v0-.06,v1+.06,0,1.7,mat('#8E8987',.85),.05); cx(u0-.15,u1+.15,v0-.15,v1+.15,A+.1,A+.42,mat('#F3EFE6',.6),.1)
telhado4(u0+1.2,u1-1.2,v0+1.2,v1-1.2,A+.1,5.2,TB,.9,0)
LU=mat('#F3EFE6',.35)   # telhas claras no meio do telhado
for (c,s_) in ((12,-1),(20,1),(26,-1),(33,1)):
    vv=vm+s_*5.6; z_=A+.1+5.2*(1-5.6/((v1-v0-2.4)/2))+.32; o=cx(-1.1,1.1,-2.2,2.2,0,.08,LU,.02); o.location=(c,-vv,z_); o.rotation_euler=(s_*math.atan(5.2/((v1-v0-2.4)/2)),0,0)
v0f,v1f=vm-9,vm+9; LJ='#E98F45'; capa=mat('#F6F6DE',.6); PED=mat('#8E8987',.85)
par=[(v0f,0),(v0f,8.6),(v0f+1.6,8.6),(vm-2.2,10.5),(vm+2.2,10.5),(v1f-1.6,8.6),(v1f,8.6),(v1f,0)]
forma('O',u0,par,-.9,.45,CR,.12); q=par[1:-1]
for x,y in zip(q,q[1:]): a_=(u0+.2,x[0],x[1]+.06); b_=(u0+.2,y[0],y[1]+.06); cil(a_,b_,.28,capa,12); bola(*a_,.28,capa,sub=2); bola(*b_,.28,capa,sub=2)
pw('O',u0-.45,v0f,v1f,0,1.7,0,.1,PED); pw('O',u0-.45,v0f,v1f,1.7,1.95,0,.13,mat(LJ,.5)); FE=mat('#C9CCCB',.45,.2)
def rolo(l,p,a,b,z1=3.7):   # porta de aço de enrolar
    pw(l,p,a-.12,b+.12,h0-.1,z1+.12,0,.07,mat('#F4F1EA',.6)); pw(l,p,a,b,h0-.1,z1,.04,.12,FE)
    for z in np.arange(.45,z1-.05,.2): pw(l,p,a,b,z,z+.07,.1,.18,FE,.03)
arco=lambda r,h:[(vm-r,h0)]+[(vm-r*math.cos(math.pi*k/24),h+r*.72*math.sin(math.pi*k/24)) for k in range(25)]+[(vm+r,h0)]
forma('O',u0-.45,arco(5.0,2.7),0,.42,mat(LJ,.5),.1); forma('O',u0-.45,arco(4.25,2.7),.3,.45,mat('#3E3A34',.8),.02)
for i in range(-8,9):
    for j in range(0,14):
        s=vm+i*.52+(j%2)*.26; z=.7+j*.4
        if abs(s-vm)<4.05 and z<2.7+4.2*.72*math.sqrt(max(0,1-((s-vm)/4.25)**2))-.1 and not(abs(s-vm)<2.9 and z<4.3): pw('O',u0-.45,s-.2,s+.2,z-.1,z+.1,.4,.53,mat('#E4E8CF',.8),.03)
forma('O',u0-.45,[(vm-2.9,h0),(vm-2.9,4.2),(vm+2.9,4.2),(vm+2.9,h0)],.38,.62,mat('#4FA24B',.45),.05); pw('O',u0-.45,vm-2.5,vm+2.5,h0,3.85,.55,.66,mat('#4A3A34',.6,0,.12),.02)
for c in (v0f+2,v1f-2):
    ci=lambda r:[(c+r*math.cos(k*math.pi/16),4.5+r*math.sin(k*math.pi/16)) for k in range(32)]
    forma('O',u0-.45,ci(1.2),0,.16,CR,.05); forma('O',u0-.45,ci(1.0),.1,.2,mat('#3E3A34',.7),.02)
    for k in (-.6,-.2,.2,.6): pw('O',u0-.45,c+k-.06,c+k+.06,3.7,5.3,.16,.28,mat('#E4E8CF'),.02); pw('O',u0-.45,c-.8,c+.8,4.5+k-.06,4.5+k+.06,.16,.28,mat('#E4E8CF'),.02)
letra('O',u0-.45,vm-7.4,vm+7.4,8.05,'MERCADO MUNICIPAL',.98,'#45484A','seguibl.ttf',0,.16); letra('O',u0-.45,vm-4.6,vm+4.6,6.95,'LÚCIO MIRANDA',.5,'#45484A','seguibl.ttf',0,.12)
for a_,b_,z_,w_ in ((-.09,.09,9.0,1.05),(-.5,-.32,9.0,.75),(.32,.5,9.0,.75),(-1.9,-.9,9.0,.18),(.9,1.9,9.0,.18)): pw('O',u0-.45,vm+a_,vm+b_,z_,z_+w_,0,.14,mat(LJ,.5),.03)
for a_,b_ in ((v0+.8,v0+3.4),(v1-3.4,v1-.8)): rolo('O',u0,a_,b_)
MQ=mat('#FFFFFF',.55)
for a_,b_ in ((v0-.1,v0f-.05),(v1f+.05,v1+.1)): pw('O',u0,a_,b_,4.15,4.4,0,1.15,MQ,.05); pw('O',u0,a_,b_,1.7,1.92,0,.12,mat(LJ,.5))
pw('S',v1,u0,u1,4.15,4.4,0,1.15,MQ,.05); pw('S',v1,u0,u1,1.7,1.92,0,.12,mat(LJ,.5))
def aberta(l,p,a,b,z1=3.7):   # a mesma porta, levantada: dentro, a luz do boxe e a mercadoria
    pw(l,p,a-.12,b+.12,h0-.1,z1+.12,0,.07,mat('#F4F1EA',.6)); pw(l,p,a,b,h0-.1,z1,.05,.09,mat('#4B3428',.7,0,.1),.01); pw(l,p,a+.1,b-.1,2.0,3.1,.08,.1,mat('#FFD9A0',.4,0,.7),.01); pw(l,p,a,b,z1-.4,z1+.05,.05,.32,FE,.1)
    for k in range(5): pw(l,p,a+.2+k*.55,a+.62+k*.55,1.0,1.5+.2*(k%2),.09,.14,mat(['#D8323A','#F2C14E','#5E9C4A','#F2A33B','#C9704E'][k],.6),.02)
    PORTAS.append((l,p,(a+b)/2))
for i in range(9): a_=u0+2.0+i*5.9; (aberta if i in (1,2,4,5,7,8) else rolo)('S',v1,a_,a_+3.1)
for v_ in (v0+1.6,v1-1.6): cil((u0-.1,v_,5.2),(u0-1.9,v_,7.3),.05,mat('#A9A3A3',.5),8); cx(u0-2.7,u0-1.8,v_-.13,v_+.13,7.25,7.4,mat('#D9DBE0',.4),.03)

# ---------- moldes
def _tom(c,f): return '#%02X%02X%02X'%tuple(round(int(c[i:i+2],16)*(1-f)+int('#E9ECE0'[i:i+2],16)*f) for i in (1,3,5))
def _oiti(sem,claro=0):
    def f():
        global rnd
        velho=rnd; rnd=random.Random(sem); cil((0,0,0),(0,0,3.2),.26,mat('#8A6A58',.85),10,.18)
        a_,b_,c_=[('#7F9F6B','#93B07C','#6B8C5E'),('#86A471','#9DB786','#708F62'),('#7A9A6C','#8FAC80','#66865C'),('#8CA873','#A3BB8A','#769466')][sem%4]; a_,b_,c_=[_tom(x,claro) for x in (a_,b_,c_)]
        t=bpy.data.textures.get('n2') or bpy.data.textures.new('n2','CLOUDS'); t.noise_scale=.5
        t.noise_scale=.34; o=bola(0,0,4.7,2.7,mat(c_,.95),1,1,.72,5); m=o.modifiers.new('d','DISPLACE'); m.texture=t; m.strength=.7
        for k in range(62):
            an=k*2.399; y=1-1.85*(k+.5)/62; rr_=math.sqrt(1-y*y); R=2.75+rnd.uniform(-.25,.2); r=rnd.uniform(.5,.86)
            o=bola(math.cos(an)*rr_*R,math.sin(an)*rr_*R,4.75+y*1.95,r,mat(rnd.choice([a_,a_,b_,b_ if y>.1 else c_]),.95),sub=3); m=o.modifiers.new('d','DISPLACE'); m.texture=t; m.strength=.62; m.mid_level=.5
        rnd=velho
    return f
for k in range(4): molde('oiti%d'%k,_oiti(k)); molde('oiti%dm'%k,_oiti(k,.38)); molde('oiti%dl'%k,_oiti(k,.68))
CORES=['#FFFFFF','#E9ECEF','#C8CDD2','#8D9297','#3E4449','#C22A33','#2F5F9A','#F3F1EC']
for k,c_ in enumerate(CORES): molde('carro%d'%k,lambda c_=c_:carro(0,0,c_)); molde('suv%d'%k,lambda c_=c_:carro(0,0,c_,van=True))
for k,c_ in enumerate(['#D8323A','#26262C','#FFFFFF','#2F6DB5','#7A1620']): molde('moto%d'%k,lambda c_=c_:moto(0,0,c_))
for k in range(16): molde('p%d'%k,lambda:gente(0,0,0))
def bici(cor):
    m=mat('#3A3337',.6); t=mat(cor,.35)
    for x in (-.55,.55):
        c=bmesh.new(); me=bpy.data.meshes.new('r'); K=20; vs=[];fs=[]
        for i in range(K):
            for j in range(6): a_=2*math.pi*i/K; b_=2*math.pi*j/6; r=.33+.045*math.cos(b_); vs.append((x+r*math.cos(a_),.045*math.sin(b_),.36+r*math.sin(a_)))
        for i in range(K):
            for j in range(6): fs.append([i*6+j,((i+1)%K)*6+j,((i+1)%K)*6+(j+1)%6,i*6+(j+1)%6])
        me.from_pydata(vs,[],fs); liga(me,'r',m)
    for a_,b_ in (((-.55,0,.36),(-.15,0,.8)),((-.15,0,.8),(.4,0,.85)),((.4,0,.85),(.55,0,.36)),((-.05,0,.38),(.4,0,.8)),((-.05,0,.38),(-.18,0,.95)),((-.55,0,.36),(-.05,0,.38)),((.4,0,.8),(.37,0,1.05))): cil(a_,b_,.035,t,8)
    cil((.37,-.25,1.05),(.37,.25,1.05),.03,m,8); bola(-.18,0,1.0,.11,m,1.4,.8,.5,2)
for k,c_ in enumerate(['#D8323A','#2F6DB5','#E5338A','#26262C']): molde('bici%d'%k,lambda c_=c_:bici(c_))
# ---------- picape e caminhão baú
def picape(cor):
    t_=mat(cor,.22,.1,0,1); g=mat('#33424E',.08,.3,0,.8); p_=mat('#2B2427',.7)
    cx(-2.55,2.5,-.98,.98,.45,1.12,t_,.2,4); cx(-2.45,-.55,-.86,.86,1.1,1.2,mat('#4A4448',.8),.03)
    for q in ((-2.55,-.5,-.98,-.84),(-2.55,-.5,.84,.98),(-2.55,-2.42,-.98,.98)): cx(*q,1.05,1.36,t_,.05)
    prisma([(-.6,-.86),(1.25,-.86),(1.25,.86),(-.6,.86)],1.1,1.86,g,.22,4); cx(-.5,.85,-.78,.78,1.8,1.92,t_,.06)
    for x in (-1.6,1.6):
        for s in (-1,1): cil((x,s*.74,.45),(x,s*1.03,.45),.45,p_,24); cil((x,s*1.0,.45),(x,s*1.06,.45),.25,mat('#D9DBE0',.3,.6),20)
    for s in (-.65,.65): bola(2.45,s,.85,.14,mat('#FFF3C4',.2,0,1.2),.5,1.2,.8,2); bola(-2.52,s*1.25,.9,.12,mat('#D8323A',.2,0,.5),.4,.8,1.3,2)
for k,c_ in enumerate(['#FFFFFF','#C8CDD2','#C22A33','#3E4449']): molde('pic%d'%k,lambda c_=c_:picape(c_))
def baú(cor):
    b_=mat('#FFFFFF',.4,0,0,.5); g=mat('#26323C',.08,.3,0,.8); p_=mat('#2B2427',.7)
    cx(1.9,3.7,-1.05,1.05,.6,2.5,mat(cor,.3,0,0,.8),.22,4); pw('O',-3.72,-.9,.9,1.6,2.25,-.05,.05,g) if False else cx(3.55,3.74,-.88,.88,1.55,2.25,g,.06); cx(2.3,3.3,-1.08,1.08,1.6,2.2,g,.05); cx(-3.9,3.6,-.6,.6,.5,.8,p_,.05)
    cx(-4.0,1.75,-1.2,1.2,.9,3.5,mat('#D5D9DC',.4,.2),.1,3)
    for x in np.arange(-3.8,1.7,.36): cx(x,x+.06,-1.23,1.23,1.0,3.4,mat('#BFC4C8',.4,.2),.01)
    for x in (-2.7,-1.7,2.8):
        for s in (-1,1): cil((x,s*.8,.5),(x,s*1.12,.5),.5,p_,24); cil((x,s*1.08,.5),(x,s*1.15,.5),.27,mat('#D9DBE0',.3,.6),20)
    for s in (-.75,.75): bola(3.7,s,.95,.15,mat('#FFF3C4',.2,0,1.2),.5,1.3,.8,2); cx(-4.06,-3.98,s-.18,s+.18,.75,.95,mat('#D8323A',.3,0,.5),.02)
molde('bau0',lambda:baú('#FFFFFF')); molde('bau1',lambda:baú('#2F5F9A'))
_x('frota')
# ---------- a praça do Mercado, como nas fotos do dono (29/12/2026): o meio livre, de bloquete, carro só nas beiradas, poucas árvores e sem a feira
ZP=h0+.03; prisma([(-65.4,9.8),(-21,9.8),(-21,33.6),(-65.4,33.6)],h0-.1,ZP,mat('#CDBDB4',.85),.02)
for k,q in enumerate(np.arange(10.4,33.4,.6)): cx(-65.3,-21.1,q,q+.035,ZP-.02,ZP+.004,mat('#BBA99F',.9),0)   # as juntas do bloquete
for q in np.arange(-64.8,-21.2,1.2): cx(q,q+.035,9.9,33.5,ZP-.02,ZP+.004,mat('#BBA99F',.9),0)
ARV=((-60.5,14.5,.92),(-46.5,13.2,1.0),(-31.5,13.6,.95),(-53.5,29.6,.98),(-38.5,30.2,.9),(-25.6,28.4,.86))
for u,v,e_ in ARV: poe('oiti%d'%rnd.randrange(4),u,v,rnd.uniform(0,360),ZP-.05,e_); cx(u-.8,u+.8,v-.8,v+.8,ZP-.05,ZP+.02,mat('#A88672',.9),.02)
for u,s_ in ((-56,1),(-41,-1),(-27.5,1)):   # postes de braço curvo, com o pé branco
    m=mat('#B9BEC4',.4,.3); cil((u,21.5,ZP),(u,21.5,ZP+1.5),.24,mat('#FFFFFF',.6),16,.22); cil((u,21.5,ZP+1.4),(u,21.5,8.6),.1,m,10,.08)
    for s in (-1,1):
        q=[(u+s*x,21.5,z) for x,z in ((0,8.5),(.35,9.2),(.9,9.6),(1.6,9.75))]
        for a_,b_ in zip(q,q[1:]): cil(a_,b_,.06,m,8)
        cx(min(u+s*1.4,u+s*2.4),max(u+s*1.4,u+s*2.4),21.33,21.67,9.66,9.8,mat('#E9ECEF',.4),.04)
# as vagas amarelas na frente do Mercado, com o caminhão
AMA=mat('#F2C14E',.7)
for a_,b_ in ((12.6,21.1),(26.4,36.2)):
    for q in np.arange(a_,b_+.1,2.8): cx(-13.3,-8.6,q-.07,q+.07,-.05,.014,AMA,0)
    cx(-13.37,-13.23,a_-.07,b_-(b_-a_)%2.8+.07,-.05,.014,AMA,0)
    for q in np.arange(a_+1.4,b_-.6,2.8): poe(rnd.choice(VC),-11.0,q,rnd.choice([0,0,180])+rnd.uniform(-3,3)) if rnd.random()<.85 else None
for a_,b_ in ((12.4,20.6),(21,30.4)): 
    for q in ((-19.1,-16.9,a_,a_+.14),(-19.1,-16.9,b_-.14,b_),(-17.0,-16.86,a_,b_)): cx(*q,-.05,.014,AMA,0)
poe('bau0',-18.0,25.8,-90); poe('pic1',-18.0,16.4,-90)
for q in (22.0,22.7,25.4): poe('bici%d'%rnd.randrange(4),-7.6,q,rnd.choice([85,95]),h0,1.1)
for u in np.arange(-62.5,-23,3.1):
    if rnd.random()<.88: poe(rnd.choice(VC),u,37.6,62+rnd.uniform(-2,2))
# ---------- os prédios de trás, do outro lado da rua de baixo
predio(-13.1,-7.6,48.2,60,10.6,'#5C8AC6','#CDD6E2'); fila('S',60,-12.8,-8.2,2,.8,6.8,8.8); fila('S',60,-12.8,-8.2,2,.8,3.4,5.2); fila('O',-13.1,49.5,59,3,1.2,6.8,8.8); fila('O',-13.1,49.5,59,3,1.2,3.4,5.2); caixadagua(-9.5,51,10.7); vitrine('O',-13.1,49.1,52.3,2.75); porta_vidro('O',-13.1,53,54.7,2.75); rolo('O',-13.1,55.5,58.7,2.7); vitrine('S',60,-12.6,-8.4,2.75)
predio(-7.5,1.4,48.2,60,12.4,'#E9E1D0','#D9CFC2'); fila('S',60,-6.8,.7,3,.8,8.2,10.4); fila('S',60,-6.8,.7,3,.8,4.6,6.8); caixadagua(-1.4,51.5,12.5); ar(-6,56,12.55)
predio(-50,-37.6,48.2,61,7.6,'#F1F1EE','#D5CFCB'); cx(-50.08,-37.5,48.1,61.08,0,3.4,mat('#2B5FB4',.6),.05); fila('O',-50,49.6,60,3,1.2,4.4,6.2); fila('S',61,-49,-38.6,3,1.2,4.4,6.2); caixadagua(-41,57,7.7)
# ---------- quem está parado: conversando, olhando vitrine, no banco da praça
PARADOS=[(-49.5,-4.9),(-48.7,-4.75),(-29,-4.8),(-28.1,-4.95),(4.6,-4.7),(15.2,-4.8),(33.6,-4.75),(34.4,-4.95),(-7.4,14),(-6.9,14.6),(-7.2,31),(-6.8,31.6),(8,38.2),(-46.2,18.9),(-45.5,19.5),(-46.4,19.9),(-30,29.6),(-29.2,30.1),(-58.4,30.4),(21.3,38.1),(22.1,38.35),(40,38.2),(-5.65,-22),(-5.7,-45)]
# ---------- carros: estacionados de bico na feira, em fila nas ruas e andando
for u in np.arange(-63.5,-20,3.1):
    if rnd.random()<.86: poe(rnd.choice(VC),u,4.7,-62+rnd.uniform(-2,2))
for u in np.arange(14,48,5.2):
    if rnd.random()<.7: poe(rnd.choice(VC),u,5.5,180)
for u in list(np.arange(-76,-19,1.25))+list(np.arange(-3,52,1.3)):
    r_=rnd.random()
    if r_<.5: poe('moto%d'%rnd.randrange(5),u,-3.05,rnd.choice([70,75,80,-105]),0)
    elif r_<.72: poe('bici%d'%rnd.randrange(4),u,-3.3,rnd.choice([80,95]),0)
for u in np.arange(-60,48,5.6):
    if rnd.random()<.6 and not -20<u<-9: poe(rnd.choice(VC),u,45.2,0)
for v in np.arange(-60,36,5.4):
    if -8<v<8: continue
    if rnd.random()<.66: poe(rnd.choice(VC),54.7,v,-90)
    if rnd.random()<.66: poe(rnd.choice(VC),79.4,v,90)
for v in np.arange(-60,-9,1.5):
    if rnd.random()<.55: poe('moto%d'%rnd.randrange(5),-12.2,v,rnd.choice([10,170]),0)
for q,w in cena['ruas']:   # poucos carros nas outras ruas
    for (ax,ay),(bx,by) in zip(q,q[1:]):
        L=math.hypot(bx-ax,by-ay)
        for t in np.arange(8,L-8,13):
            x,y=ax+(bx-ax)*t/L,ay+(by-ay)*t/L; nx,ny=-(by-ay)/L,(bx-ax)/L; sg=rnd.choice([-1,1]); x+=nx*sg*(w-1.25); y+=ny*sg*(w-1.25)
            if U0+6<x<U1-6 and V0+6<y<V1-6 and not(-80<x<86 and -64<y<50) and rnd.random()<.5: poe(rnd.choice(VC),x,y,-math.degrees(math.atan2(by-ay,bx-ax))+(180 if sg<0 else 0))
# ---------- praça: árvores grandes, bancos, trailer
for v in np.arange(-59,-8,7.4): poe('oiti%d'%rnd.randrange(4),66.9+rnd.uniform(-.8,.8),v,rnd.uniform(0,360),.3,rnd.uniform(1.0,1.25))
for u,v,e_ in ((66.5,14,1.5),(68.5,21.5,1.6),(65.6,28.5,1.45),(68.6,34.5,1.1)): poe('oiti%d'%rnd.randrange(4),u,v,rnd.uniform(0,360),.3,e_)
# ---------- postes com fio
def poste(u,v,braco):
    m=mat('#C9BFBA',.7); cil((u,v,h0),(u,v,9),.17,m,12,.12); cil((u,v,8.2),(u+braco[0],v+braco[1],8.7),.06,m,8); bola(u+braco[0],v+braco[1],8.65,.26,mat('#FFF1CF',.3,0,1),1.4,1.4,.5); cx(u-.9,u+.9,v-.06,v+.06,8.4,8.55,m,.02)
def fio(a,b):
    for dz in (0,.35):
        q_=[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,8.6-dz-.9*4*t*(1-t)) for t in np.linspace(0,1,12)]
        c=bpy.data.curves.new('fio','CURVE'); c.dimensions='3D'; c.bevel_depth=.03; s_=c.splines.new('POLY'); s_.points.add(11)
        for p_,x in zip(s_.points,q_): p_.co=(x[0],-x[1],x[2],1)
        c.materials.append(mat('#5A4A4C')); col.objects.link(bpy.data.objects.new('fio',c))
ps=[(-77,-4.1),(-59.6,-4.1),(-38.6,-4.1),(-25.4,-4.1),(-14.2,-4.2),(11.8,-4.2),(29.7,-4.2),(52.6,-4.5)]
for p_ in ps: poste(*p_,(0,1.8))
for a_,b_ in zip(ps,ps[1:]): fio(a_,b_)
NUC=[(-79.4,-13,-22.2,-3),(-6,13,-62.8,-4),(11,54,-21.8,-3),(80,96,-62.5,5),(80,99,5,38),(-15,4.5,46.5,64.5),(-52,-35.5,46.5,63),(-68,53,8.5,38.5),(61.5,73,-64.5,38.5)]
for u0_,u1_,v0_,v1_ in PREDIOS:
    x_,y_=np.meshgrid(np.linspace(u0_,u1_,12),np.linspace(v0_,v1_,12)); m_=Dd[((y_-(V0-.5))/P_).astype(int),((x_-(U0-.5))/P_).astype(int)].min()
    if m_<.3: print('EM CIMA DA RUA',[round(q,1) for q in (u0_,u1_,v0_,v1_)],round(float(m_),2))
print('PREDIOS CONFERIDOS',len(PREDIOS))
