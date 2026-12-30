# blender -b cidade.blend -P filmar.py -- <vista> <largura> <amostras> <pasta dos quadros> <primeiro> <ultimo> <passo> <pasta das peças>
# Tira os quadros do filme. A câmera não se mexe: por isso saem também duas "placas" da cidade vazia, uma com as mesmas amostras do filme
# e outra caprichada. No fim (fazer.sh), quadro = placa caprichada + (quadro - placa simples): o que está parado fica perfeito e não treme.
import bpy,sys,time,os,json,math,random,numpy as np
from mathutils import Vector
_T=time.time(); a=sys.argv[sys.argv.index('--')+1:]; VISTA,LG,AMO,PASTA,Q0,Q1,QP,D_=a[0],int(a[1]),int(a[2]),a[3],int(a[4]),int(a[5]),int(a[6]),a[7]
VISTAS=dict(larga=((8.2,-5.4),37,82,.6),alta=((-1.9,-6.6),38,48,1.14)); ALVO,ELEV,MEIO,PROP=VISTAS[VISTA]; S=bpy.data.scenes['Filme']; os.makedirs(PASTA,exist_ok=True)
el,az=math.radians(ELEV),math.radians(45); dist=620; alvo=Vector((ALVO[0],-ALVO[1],5)); c=S.camera; c.location=alvo+dist*Vector((-math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el))); c.rotation_euler=(alvo-c.location).to_track_quat('-Z','Y').to_euler(); c.data.angle=2*math.atan(MEIO/dist)
R=S.render; R.resolution_x=LG; R.resolution_y=int(LG*PROP)//2*2; R.use_persistent_data=True; R.film_transparent=False; R.image_settings.file_format='PNG'; R.image_settings.color_mode='RGB'; R.image_settings.compression=15; cy=S.cycles; cy.samples=AMO; cy.seed=3; cy.use_animated_seed=False; cy.use_adaptive_sampling=False
pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='OPTIX'; pr.get_devices()
for x in pr.devices: x.use=(x.type=='OPTIX')
cy.device='GPU'; cy.denoiser='OPTIX'; R.engine='CYCLES'
J=json.load(open(D_+'/vida.json')); NQ,POSES=J['NQ'],J['POSES']; FORMA={}
def forma(nome):      # as poses de uma figura: os pontos e as normais de cada uma
    if nome not in FORMA:
        co,no=[],[]
        for k in range(POSES):
            m=bpy.data.meshes['M_%s_%d'%(nome,k)]; q=np.empty(len(m.vertices)*3,'f4'); m.vertices.foreach_get('co',q); co.append(q); q=np.empty(len(m.loops)*3,'f4'); m.attributes['custom_normal'].data.foreach_get('vector',q); no.append(q)
        FORMA[nome]=(co,no,len(set(map(len,co)))==1 and len(set(map(len,no)))==1)
        if not FORMA[nome][2]: print('POSES DIFERENTES',nome,flush=True)
    return FORMA[nome]
for m in J['quem']:
    m['p']=np.array(m['p']); m['s']=np.array(m['s']); m['L']=m['s'][-1] if len(m['s']) else 0; m['o']=[bpy.data.objects[n] for n in m['o']]
    if m['poses'] and forma(m['nome'])[2]:
        for o in m['o']: o.data=bpy.data.meshes['M_%s_0'%m['nome']].copy()
# a roupa, a pele e o cabelo de cada um são sorteados por caminho: assim a mesma figura não se repete igual na praça
GRUPOS=[['#D8323A','#F2C14E','#3F86C8','#FFFFFF','#4FA878','#E5338A','#7A1620','#F58A4B','#7B5BC4','#36B3B0'],['#3E4A63','#5C2B30','#6B5B55','#2B2427','#4F6FA0','#C9B79C'],['#C98E6B','#8A5A3E','#E3B08C','#A8714E','#6E4630'],['#2B1A17','#4A2D22','#1E1A1C','#6B4326']]; TINTA={}
for me in bpy.data.meshes:
    if me.name.startswith(('M_w','M_fa')):
        for x in me.materials: TINTA.setdefault(x.name.split('.')[0],x)
for i,m in enumerate(J['quem']):
    if not m['nome'].startswith(('w','fa')): continue
    rr=random.Random(i*91+7); gira=[rr.randrange(len(g)) for g in GRUPOS]
    for o in m['o']:
        for q,x in enumerate(o.data.materials):
            for g,k in zip(GRUPOS,gira):
                n=x.name.split('.')[0]
                if n in g and g[(g.index(n)+k)%len(g)] in TINTA: o.data.materials[q]=TINTA[g[(g.index(n)+k)%len(g)]]; break
def pose(o,m,fase):
    x=(fase%1)*POSES; i=int(x)%POSES; t=x-int(x); co,no,igual=forma(m['nome'])
    if not igual: o.data=bpy.data.meshes['M_%s_%d'%(m['nome'],i)]; return
    j=(i+1)%POSES; me=o.data; me.vertices.foreach_set('co',co[i]*(1-t)+co[j]*t); me.attributes['custom_normal'].data.foreach_set('vector',no[i]*(1-t)+no[j]*t); me.update()
em=lambda m,x:(np.interp(x,m['s'],m['p'][:,0]),np.interp(x,m['s'],m['p'][:,1]))
def rumo(m,x,h): p,q=em(m,max(0,x-h)),em(m,min(m['L'],x+h)); return math.atan2(q[1]-p[1],q[0]-p[0])
ARV=[(o,o.rotation_euler.z,i) for i,o in enumerate(x for x in S.objects if x.type=='MESH' and x.data.name.startswith('M_oiti') and abs(x.location.x)<110 and -85<-x.location.y<75)]; print('ARVORES',len(ARV))
def no_quadro(n):
    for o,z,i in ARV:      # a brisa: a copa vai e volta bem de leve, cada árvore no seu tempo
        t=math.tau*n/NQ; o.rotation_euler=(.011*math.sin(3*t+i*2.4)+.005*math.sin(5*t+i),.011*math.sin(2*t+i*1.7)+.005*math.sin(4*t+i*.6),z)
    for m in J['quem']:
        if m['ciclos']: pose(m['o'][0],m,n/NQ*m['ciclos']+m['fi']); continue
        duas=m['nome'].startswith(('mq','cq')); h=1.1 if not m['poses'] else .5
        for j,o in enumerate(m['o']):
            x=m['L']*(((n/NQ+m['fi']+j)/m['k'])%1); u,v=em(m,x); r=rumo(m,x,h); o.location=(u,-v,m['z']); tomba=0
            if duas: d=rumo(m,min(m['L'],x+1.6),1.2)-rumo(m,max(0,x-1.6),1.2); d=(d+math.pi)%math.tau-math.pi; tomba=max(-.42,min(.42,d*.55))      # inclina na curva
            o.rotation_euler=(tomba,0,-r); o.scale=(m['e'],)*3
            if m['poses']: pose(o,m,x/m['passo'])
def tira(f):
    t0=time.time(); R.filepath=f; bpy.ops.render.render(write_still=True,scene='Filme'); return round(time.time()-t0,2)
print('ABERTA',round(time.time()-_T,1),len(bpy.data.objects),flush=True)
def todos(v):
    for m in J['quem']:
        for o in m['o']: o.hide_render=not v
if not os.path.exists(PASTA+'/placa-boa.png'):
    todos(False); print('PLACA',tira(PASTA+'/placa.png'),flush=True); cy.samples=192; print('PLACA BOA',tira(PASTA+'/placa-boa.png'),flush=True); cy.samples=AMO; todos(True)
for n in range(Q0,Q1,QP):
    f=PASTA+'/q%04d.png'%n
    if os.path.exists(f) and os.path.getsize(f)>1000: continue
    t0=time.time(); no_quadro(n); t1=time.time()-t0; print('QUADRO',n,round(t1,2),tira(f),flush=True)
