# Maquete do quarteirão, feita no Blender.  blender -b -P maquete.py -- <largura> <amostras> <saida.png>
import bpy,bmesh,json,math,random,sys,re
import numpy as np
from mathutils import Vector,Matrix
arg=sys.argv[sys.argv.index('--')+1:]; LARG,AM,SAIDA=int(arg[0]),int(arg[1]),arg[2]
D=arg[-1]
N_PATH=open(D+'/n.txt').read()
rnd=random.Random(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; col=S.collection
U0,U1,V0,V1=-196,188,-196,176
# ---------- materiais
def lin(h):
    h=h.lstrip('#'); return tuple(((c/12.92) if c<=.04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (0,2,4)))+(1,)
MATS={}
def mat(cor,r=.55,m=0,luz=0,verniz=0,nome=None):
    k=(cor,r,m,luz,verniz)
    if k in MATS: return MATS[k]
    x=bpy.data.materials.new(nome or cor); x.use_nodes=True
    b=next(n for n in x.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=lin(cor); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if verniz: b.inputs['Coat Weight'].default_value=verniz; b.inputs['Coat Roughness'].default_value=.12
    if luz: b.inputs['Emission Color'].default_value=lin(cor); b.inputs['Emission Strength'].default_value=luz
    MATS[k]=x; return x
VIDRO=lambda: mat('#5F8CA3',.09,.25,0,.6)
VITRINE=lambda: mat('#FFDDA8',.25,0,.75)
BRANCO='#FFF9F2'
def liga(me,nome,m,bev=0,seg=3,liso=True):
    o=bpy.data.objects.new(nome,me); col.objects.link(o)
    for x in (m if isinstance(m,(list,tuple)) else [m]): me.materials.append(x)
    if liso: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=.6; b.harden_normals=True
    elif liso:
        me.polygons.foreach_set('use_smooth',[False]*len(me.polygons))
    return o
def prisma(pts,z0,z1,m,bev=.12,seg=3):      # pts em (u,v)
    n=len(pts); vs=[(u,-v,z0) for u,v in pts]+[(u,-v,z1) for u,v in pts]
    me=bpy.data.meshes.new('p'); me.from_pydata(vs,[],[list(range(n)),list(range(n,2*n))]+[[i,(i+1)%n,n+(i+1)%n,n+i] for i in range(n)])
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    return liga(me,'p',m,bev,seg)
def cx(u0,u1,v0,v1,z0,z1,m,bev=.12,seg=3): return prisma([(u0,v0),(u1,v0),(u1,v1),(u0,v1)],z0,z1,m,min(bev,(u1-u0)*.45,(v1-v0)*.45,(z1-z0)*.45),seg)
# peça presa na parede: lado O (oeste, plano u) ou S (sul, plano v)
def pw(l,p,a,b,z0,z1,n0,n1,m,bev=.05,seg=2):
    return cx(p-n1,p-n0,a,b,z0,z1,m,bev,seg) if l=='O' else cx(a,b,p+n0,p+n1,z0,z1,m,bev,seg)
def forma(l,p,pts,n0,n1,m,bev=.06):         # contorno (s,z) espetado na parede
    n=len(pts); W=(lambda s,z,n_: (p-n_,-s,z)) if l=='O' else (lambda s,z,n_: (s,-(p+n_),z))
    vs=[W(s,z,n0) for s,z in pts]+[W(s,z,n1) for s,z in pts]
    me=bpy.data.meshes.new('f'); me.from_pydata(vs,[],[list(range(n)),list(range(n,2*n))]+[[i,(i+1)%n,n+(i+1)%n,n+i] for i in range(n)])
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    return liga(me,'f',m,bev,2)
def janela(l,p,a,b,z0,z1,quad=BRANCO,folhas=2,peit=True,vid=None):
    f=.2; mq=mat(quad,.5)
    pw(l,p,a,b,z0,z1,0,.1,mq,.04); pw(l,p,a+f,b-f,z0+f,z1-f,.08,.13,vid or VIDRO(),.01)
    for k in range(1,folhas): x=a+f+(b-a-2*f)*k/folhas; pw(l,p,x-.06,x+.06,z0+f,z1-f,.1,.2,mq,.02)
    for (q,w,y,z) in ((a,b,z1-f,z1),(a,b,z0,z0+f),(a,a+f,z0,z1),(b-f,b,z0,z1)): pw(l,p,q,w,y,z,.05,.24,mq,.04)
    if peit: pw(l,p,a-.15,b+.15,z0-.18,z0+.04,0,.42,mq,.05)
def fila(l,p,a,b,n,vao,z0,z1,**k):
    w=(b-a-vao*(n-1))/n
    for i in range(n): janela(l,p,a+i*(w+vao),a+i*(w+vao)+w,z0,z1,**k)
FONTES={}
def texto(l,p,s,z,t,tam,m,rel=.22,fonte='seguibl.ttf',n=.0,larg=1):
    c=bpy.data.curves.new('t','FONT'); c.body=t; c.size=tam; c.extrude=rel/2; c.bevel_depth=.02; c.align_x='CENTER'; c.align_y='CENTER'
    if fonte not in FONTES: FONTES[fonte]=bpy.data.fonts.load('C:/Windows/Fonts/'+fonte)
    c.font=FONTES[fonte]; c.materials.append(m); o=bpy.data.objects.new('t',c); col.objects.link(o)
    M=Matrix(((0,0,-1),(-1,0,0),(0,1,0))) if l=='O' else Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    o.matrix_world=Matrix.Translation((p-n-rel/2,-s,z) if l=='O' else (s,-(p+n+rel/2),z))@M.to_4x4()@Matrix.Diagonal((larg,1,1,1)); return o
def toldo(l,p,a,b,z,n,c1,c2,av=1.9,q=.8,barra=.45):
    w=(b-a)/n
    for i in range(n):
        s0,s1=a+i*w,a+i*w+w; m=mat(c1 if i%2==0 else c2,.7)
        W=(lambda s,d,h:(p-d,-s,h)) if l=='O' else (lambda s,d,h:(s,-(p+d),h))
        me=bpy.data.meshes.new('td'); vs=[];K=6
        for k in range(K+1):
            t=k/K; d=av*t; h=z-q*t**1.25
            vs+=[W(s0,d,h),W(s1,d,h)]
        fs=[[2*k,2*k+1,2*k+3,2*k+2] for k in range(K)]
        J=8; base=len(vs)
        for j in range(J+1): s=s0+w*j/J; vs+=[W(s,av,z-q),W(s,av+.02,z-q-barra*(.55+.45*math.sin(math.pi*j/J)))]
        fs+=[[base+2*j,base+2*j+2,base+2*j+3,base+2*j+1] for j in range(J)]
        me.from_pydata(vs,[],fs); o=liga(me,'td',m); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.07
def telhas(A,B,C,m,passo=.8,fiada=1.0):      # A->B beiral, A->C sobe a água; pontos em (u,v,z)
    A,B,C=[Vector((x[0],-x[1],x[2])) for x in (A,B,C)]; e=(B-A); g=(C-A); L,G=e.length,g.length; e/=L; g/=G; nrm=e.cross(g)
    if nrm.z<0: nrm=-nrm
    nt=max(2,round(L/passo)); nf=max(2,round(G/fiada)); K=8; na=nt*K
    vs=[];fs=[]
    for j in range(nf):
        for sub in (0,1):
            y=G*(j+sub)/nf+(0 if sub==0 else .12); lift=.2 if sub==0 else .06
            for i in range(na+1):
                a=2*math.pi*i/K; h=.15*(abs(math.cos(a/2))**.7)
                vs.append(A+e*(L*i/na)+g*min(y,G)+nrm*(h+lift))
    r=na+1
    for j in range(nf):
        for i in range(na): k=2*j*r+i; fs.append([k,k+1,k+r+1,k+r])
        if j: # espelho da fiada
            for i in range(na): k=2*j*r+i; q=(2*j-1)*r+i; fs.append([k,k+1,q+1,q])
    me=bpy.data.meshes.new('tl'); me.from_pydata([tuple(v) for v in vs],[],fs)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=liga(me,'tl',m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.08; s.offset=0; return o

cena=json.load(open(D+'/cidade.json'))
