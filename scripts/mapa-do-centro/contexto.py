# A cidade em volta: quarteirões entre as ruas de verdade, em cores suaves. As construções daqui são cenário (o mapa aberto não traz o contorno delas).
rc=random.Random(21)
OCUP=np.zeros((int(V1-V0)+2,int(U1-U0)+2),bool)
def _dist(u,v):
    i=(v-(V0-.5))/P_; j=(u-(U0-.5))/P_; i=np.clip(i.astype(int),0,Dd.shape[0]-1); j=np.clip(j.astype(int),0,Dd.shape[1]-1); return Dd[i,j],Gd[i,j]
def pts_ret(cu,cv,w,l,an,n=None):
    s=np.linspace(-w/2,w/2,max(3,int(w)+1)); t=np.linspace(-l/2,l/2,max(3,int(l)+1)); S_,T=np.meshgrid(s,t); c,z=math.cos(an),math.sin(an); return cu+S_*c-T*z,cv+S_*z+T*c
def cabe(cu,cv,w,l,an,folga=1.7):
    u,v=pts_ret(cu,cv,w,l,an)
    if u.min()<U0+1.5 or u.max()>U1-1.5 or v.min()<V0+1.5 or v.max()>V1-1.5: return False
    a,g=_dist(u,v)
    if a.min()<folga or g.max()>-1: return False
    for n0,n1,m0,m1 in NUC:
        if ((u>n0)&(u<n1)&(v>m0)&(v<m1)).any(): return False
    return not OCUP[(v-V0).astype(int),(u-U0).astype(int)].any()
def marca_(cu,cv,w,l,an):
    u,v=pts_ret(cu,cv,w*1.0,l*1.0,an)
    for a in (-.35,.35):
        for b in (-.35,.35): OCUP[np.clip((v-V0+a).astype(int),0,OCUP.shape[0]-1),np.clip((u-U0+b).astype(int),0,OCUP.shape[1]-1)]=True
CP=['#F8F2EA','#F4EAE0','#F1E4DA','#FBF7F2','#EFE6DF','#F5EDE8']; CT=['#D9AC99','#D3A18D','#E0B8A8','#CD9A88','#DDB09F']; CC=['#E3DDD9','#D9D3D0','#EAE5E1','#CFCAC8']; CL=['#E9E3DE','#EFEAE6','#E2DBD5']
def longe(M):
    t=M.translation; d=math.hypot((t.x+4)*.95,(-t.y+8)); return round(max(0,min(1,(d-62)/95))*5)/5
def clareia(cor,f,alvo='#F7F2EE'):
    f*=.86; a=[int(cor[i:i+2],16) for i in (1,3,5)]; b=[int(alvo[i:i+2],16) for i in (1,3,5)]; return '#%02X%02X%02X'%tuple(round(x+(y-x)*f) for x,y in zip(a,b))
def solido(vs,fs,M,cor,bev=.1,r=.8):
    cor=clareia(cor,longe(M))
    me=bpy.data.meshes.new('q'); me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); o=liga(me,'q',mat(cor,r),bev,2); o.matrix_world=M; return o
def cxm(M,x0,x1,y0,y1,z0,z1,cor,bev=.1,r=.8): return solido([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],M,cor,bev,r)
def cons(cu,cv,w,l,an,h,tipo):
    M=Matrix.Translation((cu,-cv,0))@Matrix.Rotation(-an,4,'Z'); a,b=w/2,l/2; H=h+.3; par=rc.choice(CP); lon=w>=l
    if tipo=='laje':
        cxm(M,-a,a,-b,b,0,H,par,.12); cxm(M,-a-.1,a+.1,-b-.1,b+.1,H-.25,H+.05,'#FFFFFF',.05); t=.35
        for q in ((-a,-a+t,-b,b),(a-t,a,-b,b),(-a,a,-b,-b+t),(-a,a,b-t,b)): cxm(M,*q,H,H+.75,par,.06)
        cxm(M,-a+t,a-t,-b+t,b-t,H,H+.12,rc.choice(CL),0)
        if rc.random()<.7: x,y=rc.uniform(-a*.5,a*.4),rc.uniform(-b*.6,b*.5); cxm(M,x,x+min(3.4,a*.6),y,y+min(3,b*.5),H,H+2.1,par,.1)
        if rc.random()<.45: o=caixadagua_leve(M,rc.uniform(-a*.6,a*.6),rc.uniform(-b*.6,b*.6),H)
    else:
        inc=.32 if tipo=='telha' else .13; cor=rc.choice(CT if tipo=='telha' else CC); e=.6
        if lon: k=H+b*inc; solido([(-a,-b,0),(-a,b,0),(-a,b,H),(-a,0,k),(-a,-b,H),(a,-b,0),(a,b,0),(a,b,H),(a,0,k),(a,-b,H)],[[0,1,2,3,4],[5,6,7,8,9],[0,1,6,5],[1,2,7,6],[2,3,8,7],[3,4,9,8],[4,0,5,9]],M,par,.06)
        else: k=H+a*inc; solido([(-a,-b,0),(a,-b,0),(a,-b,H),(0,-b,k),(-a,-b,H),(-a,b,0),(a,b,0),(a,b,H),(0,b,k),(-a,b,H)],[[0,1,2,3,4],[5,6,7,8,9],[0,1,6,5],[1,2,7,6],[2,3,8,7],[3,4,9,8],[4,0,5,9]],M,par,.06)
        A,B=(b,a) if lon else (a,b); passo=1.1 if tipo=='telha' else 1.5; n=max(3,round(2*(B+e)/passo)); K=4
        for sg in (-1,1):
            vs=[];fs=[]; nf=max(2,round(A/2.2)) if tipo=='telha' else 1; row=n*K+1
            for j in range(nf):
                for sub in (0,1):
                    t=(j+sub)/nf; x=(A+e)*(1-t); z=H+(A-x)*inc if True else 0; lift=.24 if sub==0 else .1
                    for i in range(row):
                        y=-(B+e)+2*(B+e)*i/(row-1); zz=z+lift+(.11 if tipo=='telha' else .07)*abs(math.cos(math.pi*i/K)); vs.append((y,sg*x,zz) if lon else (sg*x,y,zz))
            for j in range(2*nf-1):
                for i in range(row-1): q=j*row+i; fs.append([q,q+1,q+row+1,q+row])
            me=bpy.data.meshes.new('t'); me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
            if sum(f.normal.z for f in bm.faces)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
            bm.to_mesh(me); bm.free(); o=liga(me,'t',mat(clareia(cor,longe(M)),.8)); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o.matrix_world=M; s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.18; s.offset=-1
    # janelas simples nas duas faces que aparecem (sul e poente)
    jm='#AFC3CE' if h>9 else '#C9D3D8'; nd=int(h//3.05) if h>9 else 2 if h>5.6 else 1
    for f_,(L,) in (('y',(w,)),('x',(l,))):
        n=max(1,int((L-1.2)//3)); vao=L/n
        for i in range(n):
            c=-L/2+vao*(i+.5)
            for d_ in range(nd):
                z0=1.3+d_*3.1; z1=z0+1.5
                if z1>H-.3: continue
                if f_=='y': cxm(M,c-.7,c+.7,-b-.06,-b+.1,z0,z1,jm,.02,.35)
                else: cxm(M,-a-.06,-a+.1,c-.7,c+.7,z0,z1,jm,.02,.35)
_cons=cons; CASAS=[]
def cons(cu,cv,w,l,an,h,tipo):      # vira a casa de modo que as janelas fiquem nas faces que aparecem (sul e poente)
    while an>math.pi/4+1e-3: an-=math.pi/2; w,l=l,w
    while an<=-math.pi/4+1e-3: an+=math.pi/2; w,l=l,w
    CASAS.append((cu,cv,w,l,an,h,tipo)); _cons(cu,cv,w,l,an,h,tipo)
def caixadagua_leve(M,x,y,z):
    o=cil((0,0,0),(0,0,1.5),.9,mat(clareia('#A9C2CC',longe(M)),.6),18,1.0); o.matrix_world=M@Matrix.Translation((x,y,z+.9)); return o
def sorteia(w,l):
    r=rc.random(); h=rc.choice([3.4,3.8,4.2,4.4,5,6.8,7.2]) if rc.random()<.93 else rc.choice([10,12.5])
    if h>9: return h,'laje'
    if max(w,l)>19: return rc.choice([4.6,5.4,6]),rc.choice(['zinco','zinco','laje'])
    return h,('telha' if r<.5 else 'laje' if r<.82 else 'zinco')
def oit(u,v): return 'oiti%d%s'%(rc.randrange(4),['','m','l'][min(2,int(longe(Matrix.Translation((u,-v,0)))*2.6))])
# frentes de rua
segs=[]
for q,w in cena['ruas']:
    for (ax,ay),(bx,by) in zip(q,q[1:]):
        L=math.hypot(bx-ax,by-ay)
        if L>8 and max(ax,bx)>U0-5 and min(ax,bx)<U1+5 and max(ay,by)>V0-5 and min(ay,by)<V1+5: segs.append((ax,ay,bx,by,w,L))
segs.sort(key=lambda s:-s[5]); nc=0
for ax,ay,bx,by,w,L in segs:
    dx,dy=(bx-ax)/L,(by-ay)/L; an=math.atan2(dy,dx)
    for lado in (-1,1):
        s=2
        while s<L-4:
            lw=rc.choice([7,8,8.5,9,10,11,12,14]); lp=rc.choice([10,12,13,15,17,19]); ok=False
            for dp in (lp,11,8):
                off=w+1.9+dp/2; cu=ax+dx*(s+lw/2)-dy*lado*off; cv=ay+dy*(s+lw/2)+dx*lado*off
                if U0<cu<U1 and V0<cv<V1 and cabe(cu,cv,lw-.25,dp,an): ok=True; break
            if ok: marca_(cu,cv,lw-.25,dp,an); cons(cu,cv,lw-.15,dp,an,*sorteia(lw,dp)); nc+=1; s+=lw+(0 if rc.random()<.8 else 2.5)
            else: s+=1.5
# miolo dos quarteirões
arvs=[]; ARV_E=[]
for t in range(52000):
    cu,cv=rc.uniform(U0,U1),rc.uniform(V0,V1); w,l=rc.choice([(9,8),(8,11),(12,9),(7,7),(16,9),(9,18),(6,8),(10,24),(5,6),(6,5),(8,14),(14,8)]); an=rc.choice([0,0,.02,-.03])
    if cabe(cu,cv,w+.7,l+.7,an,2.2): marca_(cu,cv,w,l,an); cons(cu,cv,w,l,an,*sorteia(w,l)); nc+=1
for t in range(11000):
    cu,cv=rc.uniform(U0+3,U1-3),rc.uniform(V0+3,V1-3)
    e_=rc.uniform(.45,.95)
    if cabe(cu,cv,e_*5.6,e_*5.6,0,1.0) and all(math.dist((cu,cv),x[:2])>2.6*(e_+x[2])+.3 for x in arvs): arvs.append((cu,cv,e_)); ARV_E.append((cu,cv,e_))
    if len(arvs)>560: break
for u,v,e_ in arvs: poe(oit(u,v),u,v,rc.uniform(0,360),0,e_)
arvs=[x[:2] for x in arvs]
for q in cena['verdes']:
    us=[a for a,b in q]; vs_=[b for a,b in q]; feitas_=[]
    for t in range(700):
        u,v=rc.uniform(max(min(us),U0+3),min(max(us),U1-3)) if min(us)<U1-3 and max(us)>U0+3 else 1e9,rc.uniform(min(vs_),max(vs_))
        if u>1e8 or not V0+3<v<V1-3: continue
        g=_dist(np.array([u]),np.array([v]))[1][0]
        if g>1.5 and all(math.dist((u,v),x)>6.6 for x in feitas_) and not any(a<u<b and c<v<d for a,b,c,d in NUC): feitas_.append((u,v)); poe(oit(u,v),u,v,rc.uniform(0,360),.2,rc.uniform(.85,1.2))
print('CASAS EM VOLTA',nc,'ARVORES',len(arvs))
