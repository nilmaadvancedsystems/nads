# blender -b cidade.blend -P telhados.py -- <larga|alta> <saida.pgm> : o recorte dos telhados contra o vinho do site.
# Fica branca a casa inteira (ou a árvore) cujo pé está abaixo da linha; o que está acima dela sai preto, e o site pinta de vinho.
import bpy,sys,json,math,numpy as np,collections
from mathutils import Vector
VISTA,SAI=sys.argv[-2:]; PASTA=bpy.path.abspath('//')
(AU,AV),EL,MEIO,PROP,W,LINHA,LIXA={       # a mesma câmera do filmar.py; a linha (0 = alto da imagem); os cantos a alisar (x0,y0,x1,y1)
    'larga':((8.2,-5.4),37,82,.6,2560,.21,((544,300,760,410),(1880,320,2070,400))),
    'alta':((-1.9,-6.6),38,48,1.14,1080,.19,())}[VISTA]
CU,CV,R2,P,REGRA=8.2,-5.4,math.sqrt(2),.4,85
S=bpy.data.scenes['Filme']
for m in json.load(open(PASTA+'vida.json'))['quem']:
    for n in m['o']: bpy.data.objects[n].hide_viewport=True
for o in S.objects:
    if o.is_shadow_catcher: o.hide_viewport=True
vl=S.view_layers[0]; vl.update(); dg=vl.depsgraph; dg.update()
# 1. a altura da cidade vista de cima, em quadradinhos de 40 cm (s = para longe da câmera, r = para o lado)
s=np.arange(-130,-20,P); r=np.arange(-96,96,P); H=np.zeros((len(s),len(r)),'f4')
for i,a in enumerate(s):
    for j,b in enumerate(r):
        du,dv=(b-a)/R2,(a+b)/R2; ok,p,*_=S.ray_cast(dg,Vector((CU+du,-(CV+dv),80)),Vector((0,0,-1)))
        if ok: H[i,j]=p.z
# 2. o que a câmera vê em cada ponto do alto da imagem
e=math.radians(EL); se,ce=math.sin(e),math.cos(e); alvo=Vector((AU,-AV,5)); CAM=alvo+620*Vector((-ce/R2,-ce/R2,se))
k=MEIO/620/max(1,PROP)      # o ângulo da câmera vale para o lado maior da imagem
fr=(alvo-CAM).normalized(); di=fr.cross(Vector((0,0,1))).normalized(); ci=di.cross(fr); h=int(W*PROP*.31); G=np.zeros((h,W,3),'f4')
for y in range(h):
    c=(1-2*(y+.5)/(W*PROP))*k*PROP
    for x in range(W):
        ok,p,*_=S.ray_cast(dg,CAM,(fr+di*((2*(x+.5)/W-1)*k)+ci*c).normalized())
        if ok: du,dv=p.x-CU,-p.y-CV; G[y,x]=((dv-du)/R2,(du+dv)/R2,p.z)
# 3. separa cada casa (tudo que é alto e encosta) e decide uma por uma
alto=H>.6; L=np.zeros(H.shape,'i4'); n=0
for i,j in zip(*np.nonzero(alto)):
    if L[i,j]: continue
    n+=1; f=[(i,j)]; L[i,j]=n
    while f:
        a,b=f.pop()
        for c,q in ((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
            if 0<=c<H.shape[0] and 0<=q<H.shape[1] and alto[c,q] and not L[c,q]: L[c,q]=n; f.append((c,q))
s0=((AV-AU)-(CV-CU))/R2; ALT=2*MEIO*(PROP if PROP<1 else 1)      # onde o alvo cai em s, e quantos metros cabem de alto a baixo
fica=np.zeros(n+1,bool)
for q in range(1,n+1): fica[q]=.5+((np.percentile(s[np.nonzero(L==q)[0]],REGRA)-s0)*se+5*ce)/ALT>LINHA
fica[np.unique(L[-1])]=True      # quem encosta no fim da medida está perto de nós: fica
I=np.clip(((G[...,0]-s[0])/P).round().astype(int),0,len(s)-1); K=np.clip(((G[...,1]-r[0])/P).round().astype(int),0,len(r)-1); z=G[...,2]
de=np.abs(np.diff(G[...,:2],axis=0,prepend=G[:1,:,:2])).max(2); parede=(de<.03)|(np.roll(de,-1,0)<.03); firme=(z>.55)|(parede&(z>.02)); lab=np.zeros((h,W),'i4')
for a,b in ((0,0),(0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1),(2,0),(-2,0),(0,2),(0,-2)):
    q=L[np.clip(I+a,0,len(s)-1),np.clip(K+b,0,len(r)-1)]; lab=np.where((lab==0)&firme,q,lab)
M=np.where(lab>0,fica[lab],(np.arange(h)[:,None]+.5)/(W*PROP)>LINHA)|(G[...,0]>s[-1]-.5)
def ligado(M,de):      # o que está ligado a estes pontos
    V=np.zeros(M.shape,bool); f=collections.deque(de)
    for q in de: V[q]=True
    while f:
        a,b=f.popleft()
        for c,q in ((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
            if 0<=c<M.shape[0] and 0<=q<M.shape[1] and M[c,q] and not V[c,q]: V[c,q]=True; f.append((c,q))
    return V
M=ligado(M,[(h-1,b) for b in range(W) if M[h-1,b]]); M=~ligado(~M,[(0,b) for b in range(W) if not M[0,b]])      # tira o que ficou solto no ar e tapa os furos
def cresce(M,n):
    for q in range(n):
        N=M.copy(); N[1:]|=M[:-1]; N[:-1]|=M[1:]; N[:,1:]|=M[:,:-1]; N[:,:-1]|=M[:,1:]
        if q%2: N[1:,1:]|=M[:-1,:-1]; N[:-1,:-1]|=M[1:,1:]; N[1:,:-1]|=M[:-1,1:]; N[:-1,1:]|=M[1:,:-1]
        M=N
    return M
for x0,y0,x1,y1 in LIXA: C=M[y0:y1,x0:x1]; C=cresce(~cresce(~C,9),9); M[y0:y1,x0:x1]=~cresce(~cresce(C,14),14)
open(SAI,'wb').write(b'P5 %d %d 255\n'%(W,h)+(M*255).astype('u1').tobytes()); print('CASAS',n,'FICAM',int(fica.sum()))
