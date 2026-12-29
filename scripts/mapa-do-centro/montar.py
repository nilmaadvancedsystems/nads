# montar.py -- <pasta das peças> : constrói a cidade inteira, junta as peças em poucas malhas e guarda em cidade.blend (abre rápido e filma rápido)
import sys,time,os,json
_T=time.time(); D_=sys.argv[-1]; VISTA='larga'
sys.argv=[sys.argv[0],'--','1920','32',D_+'/x',D_]; _abre=lambda n: exec(compile(open(D_+'/'+n,encoding='utf8').read(),n,'exec'),globals())
def diz(*a): print('MONTA',round(time.time()-_T,1),*a,flush=True)
_abre('centro.py'); _abre('contexto.py'); _abre('detalhes.py'); _abre('vida.py'); diz('peças',len(bpy.data.objects))
ALVO,ELEV,MEIO,PROP=(2,-12),37,112,.6; _luz=open(D_+'/peca_luz.py',encoding='utf8').read().replace('bpy.ops.render.render(write_still=True)',''); exec(compile(_luz,'luz','exec'),globals())
no_quadro(0); bpy.context.view_layer.update(); raiz=S.collection
for c in MOLDE.values(): raiz.children.link(c)
bpy.context.view_layer.update(); vl=bpy.context.view_layer
def escolhe(os_):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in os_: o.select_set(True)
    vl.objects.active=os_[0]
geo_=[o for o in vl.objects if o.type in('MESH','FONT','CURVE') and not o.is_shadow_catcher]; print(len(geo_))
bpy.ops.object.select_all(action='DESELECT') if bpy.ops.object.select_all.poll() else None
escolhe(geo_); bpy.ops.object.convert(target='MESH'); diz('convertidas',len(geo_))
def junta(nome,pares):
    """junta malhas prontas numa só, na mão (o join do Blender leva minutos com tanta peça)"""
    co,no,vi,ls,mi,mats,ix,nv,nl=[],[],[],[],[],[],{},0,0
    for me,M in pares:
        a_,b_,c_=len(me.vertices),len(me.loops),len(me.polygons)
        if not c_: continue
        M=np.array(M); q=np.empty(a_*3,'f4'); me.vertices.foreach_get('co',q); co.append(q.reshape(-1,3)@M[:3,:3].T+M[:3,3])
        q=np.empty(b_*3,'f4'); me.corner_normals.foreach_get('vector',q); q=q.reshape(-1,3)@np.linalg.inv(M[:3,:3]); no.append(q/(np.linalg.norm(q,axis=1,keepdims=True)+1e-12))
        q=np.empty(b_,'i4'); me.loops.foreach_get('vertex_index',q); vi.append(q+nv); q=np.empty(c_,'i4'); me.polygons.foreach_get('loop_start',q); ls.append(q+nl); q=np.empty(c_,'i4'); me.polygons.foreach_get('material_index',q)
        mp=[]
        for m in me.materials:
            if m.name not in ix: ix[m.name]=len(mats); mats.append(m)
            mp.append(ix[m.name])
        mi.append(np.array(mp or [0],'i4')[np.minimum(q,max(0,len(mp)-1))]); nv+=a_; nl+=b_
    me=bpy.data.meshes.new(nome); co=np.concatenate(co); vi=np.concatenate(vi); ls=np.concatenate(ls)
    me.vertices.add(nv); me.vertices.foreach_set('co',co.astype('f4').ravel()); me.loops.add(nl); me.loops.foreach_set('vertex_index',vi); me.polygons.add(len(ls)); me.polygons.foreach_set('loop_start',ls)
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index',np.concatenate(mi)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.ones(len(ls),bool))
    at=me.attributes.new('custom_normal','FLOAT_VECTOR','CORNER'); at.data.foreach_set('vector',np.concatenate(no).astype('f4').ravel()); return me
UM={}
for nome,c in MOLDE.items(): UM[nome]=junta('M_'+nome,[(o.data,o.matrix_world) for o in c.objects if o.type=='MESH']); UM[nome].use_fake_user=True
diz('moldes',len(UM)); dos_moldes=set(o.name for c in MOLDE.values() for o in c.objects)
parado=[o for o in vl.objects if o.type=='MESH' and not o.is_shadow_catcher and o.name!='chao' and o.name not in dos_moldes]
for k in range(0,len(parado),1500): raiz.objects.link(bpy.data.objects.new('parado%d'%k,junta('parado%d'%k,[(o.data,o.matrix_world) for o in parado[k:k+1500]])))
diz('paradas juntas',len(parado))
LEVA=[o for o in bpy.data.objects if o.name.startswith('parado') and o.type=='MESH']+[o for o in vl.objects if (o.type in('LIGHT','CAMERA') or o.name=='chao' or o.is_shadow_catcher)]
anda_=set(o.name for m in FEITOS for o in m['o']); troca={}; FORA=[]
for o in [o for o in bpy.data.objects if o.type=='EMPTY' and o.instance_type=='COLLECTION']:
    nome=o.instance_collection.name.replace('velho_',''); n=bpy.data.objects.new('i_'+o.name,UM[nome]); n.matrix_basis=o.matrix_world.copy(); LEVA.append(n)
    if o.name in anda_: troca[o.name]=(n.name,o.scale[0])
diz('lugares',len(LEVA))
_n=[[troca[nm][0] for nm in m['_nomes']] for m in FEITOS] if '_nomes' in FEITOS[0] else None
json.dump(dict(NQ=NQ,POSES=POSES,quem=[dict(p=m['r'].p.tolist(),s=m['r'].s.tolist(),k=m['k'],fi=m['fi'],o=n_,e=m['e'],nome=m['nome'],poses=bool(m['poses']),passo=m['passo'],z=m['z'],ciclos=m.get('ciclos',0),ang=m.get('ang',0)) for m,n_ in zip(FEITOS,_n)]),open(D_+'/vida.json','w'))
N=bpy.data.scenes.new('Filme'); N.world=S.world; N.render.engine='CYCLES'; N.camera=S.camera
for g in ('render','cycles','view_settings','display_settings'):
    de,pa=getattr(S,g),getattr(N,g)
    for p in de.bl_rna.properties:
        if p.is_readonly or p.type in('POINTER','COLLECTION'): continue
        try: setattr(pa,p.identifier,getattr(de,p.identifier))
        except Exception: pass
for o in LEVA: N.collection.objects.link(o)
bpy.data.libraries.write(D_+'/cidade.blend',{N}|set(UM.values()),fake_user=True); diz('guardada',len(LEVA),os.path.getsize(D_+'/cidade.blend')//2**20,'MB')
