# blender -b cidade.blend -P atravessa.py -- <pasta> : quem passa por dentro de alguma coisa (gente, carro, moto, passarinho, fio, árvore, carro parado)
import bpy,sys,json,math,collections,re,time
from mathutils import Vector
D=sys.argv[-1]; S=bpy.data.scenes['Filme']; bpy.context.window.scene=S if bpy.context.window else S
J=json.load(open(D+'/vida.json')); movem={n for m in J['quem'] for n in m['o']}
vl=S.view_layers[0]
for n in movem: bpy.data.objects[n].hide_viewport=True
for o in S.objects:
    if o.is_shadow_catcher: o.hide_viewport=True
dg=vl.depsgraph; vl.update(); dg.update(); print('OBJ',len(S.objects),flush=True)
UP=Vector((0,0,1)); t0=time.time()
def dentro(u,v,z,fora=None):
    """dentro de um sólido: subindo, a primeira face encontrada está virada para cima. Devolve a altura dela"""
    ok,p,n,i,ob,_=S.ray_cast(dg,Vector((u,-v,z)),UP,distance=60)
    if ok and n.z>.05 and p.z-z>.03: return round(p.z,1),ob.name,(ob.data.materials[ob.data.polygons[i].material_index].name if ob.data.materials else '')
def seg(m,x):
    s,p=m['s'],m['p']; k=0
    while k<len(s)-2 and s[k+1]<x: k+=1
    t=(x-s[k])/((s[k+1]-s[k]) or 1); a,b=p[k],p[k+1]; L=math.hypot(b[0]-a[0],b[1]-a[1]) or 1; return a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,(b[0]-a[0])/L,(b[1]-a[1])/L
def junta(q):
    """junta pontos seguidos em trechos"""
    r=[]
    for x,u,v,h in q:
        if r and x-r[-1][1]<1.3: r[-1][1]=x; r[-1][3]=(round(u),round(v)); r[-1][4]=max(r[-1][4],h)
        else: r.append([x,x,(round(u),round(v)),(round(u),round(v)),h])
    return r
for i,m in enumerate(J['quem']):
    if m['ciclos'] or not m['s']:
        for n in m['o']:
            o=bpy.data.objects[n]; h=dentro(o.location.x,-o.location.y,m['z']+1.05)
            if h and h[0]>m['z']+1.35: print('PARADO DENTRO',i,m['nome'],round(o.location.x,1),round(-o.location.y,1),h)
        continue
    L=m['s'][-1]; carro=m['nome'].startswith(('carro','suv','pic','bus','bau')); meia=4.4 if m['nome'].startswith(('bus','bau')) else 2; ave=m['nome']=='ave'; q=[]; x=0
    while x<=L:
        u,v,a,b=seg(m,x)
        if abs(u)<150 and -110<v<90:
            pts=[(f*a*meia-s*b*1.0,f*b*meia+s*a*1.0) for f in (-1,0,1) for s in (-1,1)] if carro else ([(0,0),(-b*.8,a*.8),(b*.8,-a*.8)] if ave else [(0,0),(-b*.3,a*.3),(b*.3,-a*.3)])
            for du,dv in pts:
                h=dentro(u+du,v+dv,m['z'] if ave else 1.05 if carro else .8)
                if h and h[0]>(1.35 if carro else .95): q.append((x,u,v,h[0])); break
        x+=.6 if carro else .35
    r=junta(q); meio=[k for k in r if not(k[0]<2.6 or k[1]>L-2.6)]; ponta=[k for k in r if k not in meio]
    if meio: print('ATRAVESSA',i,m['nome'],[(k[2],k[3],round(k[1]-k[0],1),'alt',k[4]) for k in meio],flush=True)
print('MOVEIS',round(time.time()-t0),flush=True)
# fios
pares=[]; g=dict(poste=lambda *a:None,fio=lambda a,b:pares.append((a,b)),math=math)
for l in open(D+'/detalhes.py',encoding='utf8').read().split('\n'):
    if l.startswith('for linha,br in'): k=open(D+'/detalhes.py',encoding='utf8').read().split('\n'); j=k.index(l); exec('\n'.join(k[j:j+3]),g)
c=open(D+'/centro.py',encoding='utf8').read(); exec(re.search(r'^ps=.*$',c,re.M)[0],g); ps=g['ps']; pares+=list(zip(ps,ps[1:]))
for a,b in pares:
    for t in [k/30 for k in range(1,30)]:
        h=None
        for dz in (0,.35):
            z=8.6-dz-.9*4*t*(1-t); h=h or dentro(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z)
        if h and '5A4A4C' in h[2].upper(): h=None
        if h: print('FIO',a,b,'em',round(a[0]+(b[0]-a[0])*t),round(a[1]+(b[1]-a[1])*t),h); break
# o que está parado (carro, moto, árvore, gente) dentro de prédio
cont=collections.Counter()
for o in S.objects:
    if not o.name.startswith('i_') or o.name in movem: continue
    n=o.data.name; u,v=o.location.x,-o.location.y
    if abs(u)>150 or not -110<v<90: continue
    o.hide_viewport=True
par=[o for o in S.objects if o.name.startswith('i_') and o.name not in movem and o.hide_viewport]; vl.update(); dg.update()
for o in par:
    n=o.data.name; bb=[o.matrix_world@Vector(k) for k in o.bound_box]; us=[k.x for k in bb]; vs=[-k.y for k in bb]; cu,cv=sum(us)/8,sum(vs)/8
    f=.62 if 'arv' in n else .8; H=(max(k.z for k in bb)); z=H*.6 if 'arv' in n else 1.0; hs=[]
    M=o.matrix_world; bx=[Vector(k) for k in o.bound_box]; x0,x1=min(k.x for k in bx),max(k.x for k in bx); y0,y1=min(k.y for k in bx),max(k.y for k in bx)
    for sx in (-1,0,1):
        for sy in (-1,0,1):
            p=M@Vector(((x0+x1)/2+sx*(x1-x0)/2*f,(y0+y1)/2+sy*(y1-y0)/2*f,0)); h=dentro(p.x,-p.y,z)
            if h and h[0]>1.7: hs.append(h[0])
    if hs: print('PARADO',n,(round(cu),round(cv)),len(hs),'de 9, alt',max(hs)); cont[n.split('_')[1][:3]]+=1
print('FIM',dict(cont),round(time.time()-t0))
