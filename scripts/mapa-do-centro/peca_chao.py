# ---------- chão: distância até a rua dá o meio-fio arredondado
P=.25; R=16
xs=np.arange(U0-.5,U1+.5+P,P); ys=np.arange(V0-.5,V1+.5+P,P); X,Y=np.meshgrid(xs,ys)
cxm,cym,hx,hy=(U0+U1)/2,(V0+V1)/2,(U1-U0)/2,(V1-V0)/2
qx,qy=np.abs(X-cxm)-hx+R,np.abs(Y-cym)-hy+R
sd=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-R
fora=sd>0
gx,gy=np.gradient(sd,P)[1],np.gradient(sd,P)[0]; gl=np.hypot(gx,gy)+1e-9
X=np.where(fora,X-gx/gl*sd,X); Y=np.where(fora,Y-gy/gl*sd,Y); borda=np.where(fora,0,-sd)
d=np.full(X.shape,99.)
for q,w in cena['ruas']:
    for (ax,ay),(bx,by) in zip(q,q[1:]):
        if max(ax,bx)<U0-20 or min(ax,bx)>U1+20 or max(ay,by)<V0-20 or min(ay,by)>V1+20: continue
        dx,dy=bx-ax,by-ay; t=np.clip(((X-ax)*dx+(Y-ay)*dy)/(dx*dx+dy*dy+1e-9),0,1); dd=np.hypot(X-ax-t*dx,Y-ay-t*dy)-w
        k=1.6; h=np.clip(.5+.5*(d-dd)/k,0,1); d=d*(1-h)+dd*h-k*h*(1-h)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def dentro(X,Y,q):
    r=np.zeros(X.shape,bool)
    for (x1,y1),(x2,y2) in zip(q,q[1:]+q[:1]):
        c=((y1>Y)!=(y2>Y)); r^=c&(X<(x2-x1)*(Y-y1)/((y2-y1) or 1e-9)+x1)
    return r
vd=np.full(X.shape,-9.)
for q in cena['verdes']:
    m=np.full(X.shape,99.)
    for (ax,ay),(bx,by) in zip(q,q[1:]+q[:1]):
        dx,dy=bx-ax,by-ay; t=np.clip(((X-ax)*dx+(Y-ay)*dy)/(dx*dx+dy*dy+1e-9),0,1); m=np.minimum(m,np.hypot(X-ax-t*dx,Y-ay-t*dy))
    vd=np.maximum(vd,np.where(dentro(X,Y,q),m,-m))
vd=np.minimum(vd,d-1.6)
Z=.34*ss(0,.35,d)+.22*ss(0,.5,vd)-(1.0-np.sqrt(np.clip(1-(1-np.clip(borda/1.0,0,1))**2,0,1)))*1.0
nr,nc=X.shape; idx=np.arange(nr*nc).reshape(nr,nc)
F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
keep=~(fora[:-1,:-1]&fora[1:,:-1]&fora[1:,1:]&fora[:-1,1:]).reshape(-1); F=F[keep]
me=bpy.data.meshes.new('chao'); co=np.stack([X,-Y,Z],-1).reshape(-1,3)
me.vertices.add(len(co)); me.vertices.foreach_set('co',co.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel())
me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4)); me.update(calc_edges=True)
patio=np.minimum(d-2.6,9)
for n0,n1,m0,m1 in [(-68,53,8,39),(61,73,-65,39),(-14,-5,-62,-4),(-79,54,-8,-3)]: patio=np.where((X>n0)&(X<n1)&(Y>m0)&(Y<m1),-1,patio)
for nome,a in (('rua',d),('verde',vd),('patio',patio)):
    at=me.attributes.new(nome,'FLOAT','POINT'); at.data.foreach_set('value',a.ravel().astype('f4'))
chao=bpy.data.materials.new('chao'); chao.use_nodes=True; nt=chao.node_tree; bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value=.8
def no(t,**k):
    n=nt.nodes.new(t)
    for a,b in k.items(): setattr(n,a,b)
    return n
def rampa(at,pts):
    a=no('ShaderNodeAttribute',attribute_name=at); mr=no('ShaderNodeMapRange'); mr.inputs[1].default_value=-6; mr.inputs[2].default_value=6; nt.links.new(a.outputs['Fac'],mr.inputs[0])
    r=no('ShaderNodeValToRGB'); r.color_ramp.interpolation='LINEAR'; e=r.color_ramp.elements
    for i,(p,c) in enumerate(pts):
        x=e[i] if i<2 else e.new((p+6)/12); x.position=(p+6)/12; x.color=lin(c)
    nt.links.new(mr.outputs[0],r.inputs[0]); return r
ASF,CAL,GUIA,GRA='#C6BAB6','#F1E7DF','#FFFFFF','#B4C9A0'
r1=rampa('rua',[(-.02,ASF),(5.9,CAL),(.02,GUIA),(.55,GUIA),(.6,CAL)],); PATIO=1
# calçada com paginação de piso
geo=no('ShaderNodeNewGeometry'); br=no('ShaderNodeTexBrick'); br.offset=0; br.inputs['Color1'].default_value=(1,1,1,1); br.inputs['Color2'].default_value=(.93,.93,.93,1); br.inputs['Mortar'].default_value=(.8,.76,.75,1); br.inputs['Scale'].default_value=1; br.inputs['Mortar Size'].default_value=.035; br.inputs['Brick Width'].default_value=1.5; br.inputs['Row Height'].default_value=1.5
nt.links.new(geo.outputs['Position'],br.inputs['Vector'])
mx=no('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); ar=no('ShaderNodeAttribute',attribute_name='rua'); gt=no('ShaderNodeMath',operation='GREATER_THAN'); gt.inputs[1].default_value=.6
nt.links.new(ar.outputs['Fac'],gt.inputs[0]); nt.links.new(gt.outputs[0],mx.inputs[0]); nt.links.new(r1.outputs[0],mx.inputs[6]); nt.links.new(br.outputs[0],mx.inputs[7])
mg=no('ShaderNodeMix',data_type='RGBA'); av=no('ShaderNodeAttribute',attribute_name='verde'); g2=no('ShaderNodeMath',operation='GREATER_THAN'); g2.inputs[1].default_value=.25
nt.links.new(av.outputs['Fac'],g2.inputs[0]); nt.links.new(g2.outputs[0],mg.inputs[0]); mq=no('ShaderNodeMix',data_type='RGBA'); aq=no('ShaderNodeAttribute',attribute_name='patio'); gq=no('ShaderNodeMath',operation='GREATER_THAN'); gq.inputs[1].default_value=0; nt.links.new(aq.outputs['Fac'],gq.inputs[0]); nt.links.new(gq.outputs[0],mq.inputs[0]); nt.links.new(mx.outputs[2],mq.inputs[6]); rq=no('ShaderNodeTexNoise'); rq.inputs['Scale'].default_value=.09; cq=no('ShaderNodeValToRGB'); cq.color_ramp.elements[0].position=.46; cq.color_ramp.elements[0].color=lin('#E6D8C6'); cq.color_ramp.elements[1].position=.56; cq.color_ramp.elements[1].color=lin('#C9D2AE'); nt.links.new(geo.outputs['Position'],rq.inputs['Vector']); nt.links.new(rq.outputs[0],cq.inputs[0]); nt.links.new(cq.outputs[0],mq.inputs[7]); nt.links.new(mq.outputs[2],mg.inputs[6]); mg.inputs[7].default_value=lin(GRA); nt.links.new(mg.outputs[2],bs.inputs['Base Color'])
ruido=no('ShaderNodeTexNoise'); ruido.inputs['Scale'].default_value=9; bp=no('ShaderNodeBump'); bp.inputs['Strength'].default_value=.12; nt.links.new(ruido.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],bs.inputs['Normal'])
o=bpy.data.objects.new('chao',me); col.objects.link(o); me.materials.append(chao); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
def rr(e=0):
    q=[]
    for a0,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for k in range(17): a=(a0+k/16)*math.pi/2; q.append((cxm+sx*(hx-R)+(R-e)*math.cos(a),cym+sy*(hy-R)+(R-e)*math.sin(a)))
    return q
prisma(rr(0),-3.2,-.9,mat('#E9C9C0',.7),.05); prisma(rr(.9),-5.4,-3.0,mat('#C98F88',.7),.5,6)
h0=.34

Dd,Gd,P_=d,vd,P
