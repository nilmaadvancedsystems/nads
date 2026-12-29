# ---------- árvores, carros, motos, gente
VERD=[('#6FA06B','#8FBE7E'),('#7DAE74','#A3CC8C'),('#5E9468','#86B77E')]
def arvore(u,v,h):
    z=.4; cil((u,v,z),(u,v,z+h*.55),.2*h/5,mat('#8A5A48',.8),10,.13*h/5); a_,b_=rnd.choice(VERD); r=h*.34
    dtx=bpy.data.textures.get('n') or bpy.data.textures.new('n','CLOUDS'); dtx.noise_scale=.55
    for k in range(9):
        an=k*2.4; rr_=r*(.0 if k==0 else .62); zz=z+h*.68+(r*.45 if k==0 else math.sin(k*1.7)*r*.42)
        o=bola(u+math.cos(an)*rr_,v+math.sin(an)*rr_,zz,r*(.8 if k==0 else .56),mat(b_ if k%3==0 else a_,.85),sub=4); m=o.modifiers.new('d','DISPLACE'); m.texture=dtx; m.strength=r*.38; m.texture_coords='GLOBAL'
def carro(u,v,cor,dr=1,eixo='u',van=False):
    P0=[]; base=Matrix.Translation((u,-v,0))@Matrix.Rotation(0 if eixo=='u' and dr>0 else math.pi if eixo=='u' else math.pi/2*dr,4,'Z')
    def peca(x0,x1,w0,w1,z0,z1,m,bev,topo=1,rec=0):
        vs=[(x0,-w0,z0),(x1,-w0,z0),(x1,w0,z0),(x0,w0,z0),(x0+rec*.6,-w1,z1),(x1-rec*1.2,-w1,z1),(x1-rec*1.2,w1,z1),(x0+rec*.6,w1,z1)]
        me=bpy.data.meshes.new('k'); me.from_pydata(vs,[],[[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]); o=liga(me,'k',m,bev,5); o.matrix_world=base
    t=mat(cor,.22,.1,0,1); g=mat('#33424E',.08,.3,0,.8); hh=2.5 if van else 1.75
    peca(-2.3,2.3,.98,.95,.38,1.12,t,.28); peca(-2.0 if not van else -2.25,1.25 if not van else 1.9,.92,.76,1.0,hh,g,.16,rec=.42); peca(-1.62 if not van else -2.0,.62 if not van else 1.2,.74,.7,hh-.1,hh+.06,t,.07)
    for x in (-.45,): peca(x-.06,x+.06,.95,.79,1.0,hh-.02,t,.02)
    for x in (-1.45,1.45):
        for s in (-1,1):
            o=cil((0,-s*.72,0),(0,-s*1.0,0),.42,mat('#2B2427',.7),24); o.matrix_world=base@Matrix.Translation((x,0,.42))@o.matrix_world
            o=cil((0,-s*.98,0),(0,-s*1.04,0),.24,mat('#D9DBE0',.3,.6),20); o.matrix_world=base@Matrix.Translation((x,0,.42))@o.matrix_world
    for s in (-.62,.62): peca2=bola(0,0,0,.16,mat('#FFF3C4',.2,0,1.2),.5,1,.8,2); peca2.matrix_world=base@Matrix.Translation((2.22,s,.82))@Matrix.Diagonal((.5,1.2,.8,1)); q_=bola(0,0,0,.15,mat('#D8323A',.2,0,.5),sub=2); q_.matrix_world=base@Matrix.Translation((-2.24,s,.85))@Matrix.Diagonal((.4,1.2,.8,1))
def moto(u,v,cor,ang=0):
    base=Matrix.Translation((u,-v,0))@Matrix.Rotation(ang,4,'Z')@Matrix.Rotation(.12,4,'X')
    def p(o): o.matrix_world=base@o.matrix_world
    for x in (-.62,.62): p(cil((x,-.07,.34),(x,.07,.34),.33,mat('#2B2427',.7),20))
    t=mat(cor,.25,0,0,.8); o=bola(.1,0,.82,.3,t,1.3,.6,.7); bpy.context.view_layer.update(); p(o); o=bola(-.4,0,.86,.26,mat('#2B2427',.6),1.7,.65,.4); bpy.context.view_layer.update(); p(o)
    p(cil((.62,0,.34),(.38,0,1.12),.05,mat('#B9BCC4',.3,.7),10)); p(cil((.38,-.36,1.12),(.38,.36,1.12),.045,mat('#2B2427'),10)); o=bola(.05,0,.5,.24,mat('#8D8A8C',.4,.5),1.2,.7,.9); bpy.context.view_layer.update(); p(o)
PELE=['#C98E6B','#8A5A3E','#E3B08C','#A8714E']; ROUPA=['#D8323A','#F2C14E','#4F86A6','#FFFFFF','#5FA588','#E5338A','#7A1620','#F0A58F']
def gente(u,v,z=h0):
    e=1.12; c1,c2,p=mat(rnd.choice(ROUPA),.7),mat(rnd.choice(['#3E4A63','#5C2B30','#6B5B55','#2B2427']),.7),mat(rnd.choice(PELE),.6)
    for s in (-.11,.11): cil((u+s,v+s,z),(u+s,v+s,z+.8*e),.1,c2,10)
    cil((u,v,z+.72*e),(u,v,z+1.38*e),.26,c1,16,.19); bola(u,v,z+1.38*e,.19,c1,sub=2); bola(u,v,z+1.66*e,.2,p,sub=3); bola(u-.03,v-.03,z+1.72*e,.21,mat(rnd.choice(['#2B1A17','#4A2D22','#1E1A1C'])),1,1,.85,3)
    for s in (-1,1): cil((u+s*.24,v-s*.12,z+1.32*e),(u+s*.33,v-s*.18,z+.78*e),.07,c1,8)
