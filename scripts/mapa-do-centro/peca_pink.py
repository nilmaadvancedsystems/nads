# ---------- Pink Bijoux
u0,u1,v0,v1=-5,11.6,-22,-14.35; H=11.2; PK=mat('#E5338A',.35,0,0,.4)
predio(u0,u1,v0,v1,H,'#F9DDE4','#E3B3BF')
fila('O',u0,v0+.9,v1-.9,2,.9,8.6,10.3)
cx(u0-.8,u0+.3,v0+.1,v1-.1,3.6,8,PK,.28,5); cx(u0-.98,u0-.6,v0+.4,v1-.4,3.85,7.75,mat('#C81F72',.35,0,0,.4),.12)
OU=mat('#FFC93C',.28,.35); texto('O',u0-.98,(v0+v1)/2,6.55,'PINK',2.6,OU,.16); texto('O',u0-.98,(v0+v1)/2,4.75,'BIJOUX',1.6,mat('#FFFFFF',.4),.12,'segoeuib.ttf')
pw('O',u0,v0+.4,v1-.4,h0,3.7,0,.16,PK); pw('O',u0,v0+.9,v0+4.4,h0+.4,3.3,.1,.24,VITRINE()); pw('O',u0,v0+4.9,v1-.9,h0,3.3,.1,.22,VIDRO())
def brilhante(u,v,z,r):
    me=bpy.data.meshes.new('d'); n=8; vs=[];fs=[]
    for rr_,zz,of in ((.62,1.0,.5),(1,.62,0)): vs+=[(r*rr_*math.cos((k+of)*2*math.pi/n),r*rr_*math.sin((k+of)*2*math.pi/n),r*zz) for k in range(n)]
    vs.append((0,0,-r*.62)); fs.append(list(range(n)))
    for k in range(n): fs+=[[k,n+k,n+(k+1)%n],[k,n+(k+1)%n,(k+1)%n],[n+k,2*n,n+(k+1)%n]]
    me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=liga(me,'d',mat('#FF4FA0',.08,.15,.12,1),.05,2); o.location=(u,-v,z); o.rotation_euler=(.0,.12,.3)
cil((-1.6,-18.2,H),(-1.6,-18.2,H+.5),1.1,mat('#FFFFFF',.4),32,.8); brilhante(-1.6,-18.2,H+2.0,2.1)
