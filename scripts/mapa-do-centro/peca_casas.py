# ---------- casas da vizinhança, no barro rosado
PAR=['#F7E3DB','#F3D3CB','#EFC7C1','#FAEBDF','#E9BDB6']; TEL=['#B8625A','#C4746A','#A9524E','#CB8377']
def porta(l,p,a,b,z1,cor): pw(l,p,a-.18,b+.18,h0,z1+.18,0,.14,mat(BRANCO)); pw(l,p,a,b,h0,z1,.1,.2,mat(cor,.4),.03)
def casa(u0,u1,v0,v1,h,par,tel,ao=None):
    m=mat(par,.75); mt=mat(tel,.7); um,vm=(u0+u1)/2,(v0+v1)/2; e=.7; ao=ao or (u1-u0>=v1-v0)
    cx(u0-.15,u1+.15,v0-.15,v1+.15,0,h0+.5,mat('#C98F88',.8),.05)
    H=h+h0
    if ao:
        k=H+(v1-v0)*.3; forma('O',u0,[(v0,h0),(v0,H),(vm,k),(v1,H),(v1,h0)],-(u1-u0),0,m,.08); s=(k-H)/(vm-v0)*e
        telhas((u0-e,v1+e,H-s),(u1+e,v1+e,H-s),(u0-e,vm,k),mt); telhas((u0-e,v0-e,H-s),(u1+e,v0-e,H-s),(u0-e,vm,k),mt)
        cil((u0-e,vm,k+.25),(u1+e,vm,k+.25),.27,mt)
    else:
        k=H+(u1-u0)*.3; forma('S',v1,[(u0,h0),(u0,H),(um,k),(u1,H),(u1,h0)],-(v1-v0),0,m,.08); s=(k-H)/(um-u0)*e
        telhas((u0-e,v0-e,H-s),(u0-e,v1+e,H-s),(um,v0-e,k),mt); telhas((u1+e,v0-e,H-s),(u1+e,v1+e,H-s),(um,v0-e,k),mt)
        cil((um,v0-e,k+.25),(um,v1+e,k+.25),.27,mt)
    pc=rnd.choice(['#9C3A40','#7A4A50','#5F7F86','#B8625A'])
    porta('O',u0,v1-3.1,v1-1.7,3,pc)
    n=int((v1-v0-4)//2.6); 
    if n>0: fila('O',u0,v0+1,v1-4,n,.9,1.5,3)
    n=max(1,int((u1-u0-1)//3.2)); fila('S',v1,u0+1.1,u1-1.1,n,1.3,1.5,3)
    if h>5: fila('O',u0,v0+1.2,v1-1.2,max(2,int((v1-v0-1)//3)),1.1,4.4,6); fila('S',v1,u0+1.1,u1-1.1,n,1.3,4.4,6)
def cil(a,b,r,m,vert=16,r2=None):
    A,B=Vector((a[0],-a[1],a[2])),Vector((b[0],-b[1],b[2])); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=vert,radius1=r,radius2=r if r2 is None else r2,depth=(B-A).length)
    me=bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); o=liga(me,'c',m,min(r,.12)*.4,2); o.matrix_world=Matrix.Translation((A+B)/2)@(B-A).to_track_quat('Z','Y').to_matrix().to_4x4(); return o
def bola(u,v,z,r,m,sx=1,sy=1,sz=1,sub=3):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r); me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    o=liga(me,'b',m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o.matrix_world=Matrix.Translation((u,-v,z))@Matrix.Diagonal((sx,sy,sz,1)); return o
def predio(u0,u1,v0,v1,H,par,teto='#D8B2A9',mur=.8):   # caixa com platibanda
    m=mat(par,.72); cx(u0,u1,v0,v1,0,H,m,.18,4); t=.35
    cx(u0-.12,u1+.12,v0-.12,v1+.12,H-.35,H+.1,mat(BRANCO,.6),.08)
    for r in ((u0,u0+t,v0,v1),(u1-t,u1,v0,v1),(u0,u1,v0,v0+t),(u0,u1,v1-t,v1)): cx(*r,H,H+mur,m,.08)
    cx(u0+t,u1-t,v0+t,v1-t,H,H+.14,mat(teto,.85),0)
def caixadagua(u,v,z,cor='#7FA3B5'): cil((u,v,z),(u,v,z+.35),1.0,mat('#D9C3BB')); cil((u,v,z+.35),(u,v,z+1.75),.85,mat(cor,.5),24,1.0); cil((u,v,z+1.75),(u,v,z+2.0),1.06,mat(cor,.5),24,.7)
def ar(u,v,z): cx(u,u+1.3,v,v+.8,z,z+1,mat('#F4F1EE',.5),.1); cil((u+.65,v+.8,z+.5),(u+.65,v+.86,z+.5),.36,mat('#8D8A8C'),20)
