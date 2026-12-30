# ---------- luz, câmera e saída
def luz(nome,tipo,rot,e,cor,**k):
    l=bpy.data.lights.new(nome,tipo); l.energy=e; l.color=cor
    for a_,b_ in k.items(): setattr(l,a_,b_)
    o=bpy.data.objects.new(nome,l); o.rotation_euler=rot; col.objects.link(o); return o
def dire(x,y,z): return Vector((x,y,z)).to_track_quat('-Z','Y').to_euler()
luz('sol','SUN',dire(.80,.22,-.95),3.5,(1,.92,.82),angle=math.radians(7)); luz('enche','SUN',dire(-.1,.9,-.55),.55,(1,.86,.86),angle=math.radians(40))
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; nw=w.node_tree; bg=next(n for n in nw.nodes if n.type=='BACKGROUND')
tc=nw.nodes.new('ShaderNodeTexCoord'); sx=nw.nodes.new('ShaderNodeSeparateXYZ'); rp=nw.nodes.new('ShaderNodeValToRGB'); nw.links.new(tc.outputs['Generated'],sx.inputs[0]); nw.links.new(sx.outputs['Z'],rp.inputs[0]); nw.links.new(rp.outputs[0],bg.inputs[0])
e=rp.color_ramp.elements; e[0].position=0; e[0].color=lin('#F3DDD6'); e[1].position=.6; e[1].color=lin('#CFE3F2'); x=e.new(.18); x.color=lin('#FFF2E6'); bg.inputs[1].default_value=.62
o=cx(-400,500,-400,400,-7.2,-7,mat('#FFFFFF'),0); o.is_shadow_catcher=True
cam=bpy.data.cameras.new('c'); co_=bpy.data.objects.new('c',cam); col.objects.link(co_); S.camera=co_
alvo=Vector((ALVO[0],-ALVO[1],5)); el,az=math.radians(ELEV),math.radians(45); dist=620
co_.location=alvo+dist*Vector((-math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el))); co_.rotation_euler=(alvo-co_.location).to_track_quat('-Z','Y').to_euler()
cam.clip_end=3000; cam.angle=2*math.atan(MEIO/dist)
S.render.resolution_x=LARG; S.render.resolution_y=int(LARG*PROP); S.render.film_transparent=True; S.render.engine='CYCLES'
cy=S.cycles; cy.samples=AM; cy.use_denoising=True; cy.max_bounces=6; cy.use_adaptive_sampling=True
pr=bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX','CUDA'):
    try: pr.compute_device_type=t; pr.get_devices(); 
    except Exception: continue
    for x in pr.devices: x.use=(x.type==t)
    if any(x.use for x in pr.devices): cy.device='GPU'; cy.denoiser='OPTIX' if t=='OPTIX' else 'OPENIMAGEDENOISE'; break
print('APARELHO',cy.device,pr.compute_device_type)
S.view_settings.view_transform='Khronos PBR Neutral'; S.view_settings.exposure=-.05
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'; S.render.filepath=SAIDA
from bpy_extras.object_utils import world_to_camera_view as wc
bpy.context.view_layer.update(); r={}
for n,p in dict(nilma=(-4,-31,24),farma=(-30,-5,2),pink=(-1.6,-18.2,14),mercado=(30,37.5,5)).items(): c=wc(S,co_,Vector((p[0],-p[1],p[2]))); r[n]=(round(c.x,4),round(1-c.y,4))
print('PONTOS',json.dumps(r)); json.dump(r,open(D+'/pontos.json','w'))
bpy.ops.render.render(write_still=True)
