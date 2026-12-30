# ---------- Nilma
u0,u1,v0,v1=-5,12.6,-39.6,-22.35; H=20.5; cv=(v0+v1)/2; a,b=cv-4,cv+4; VI=mat('#8E1F2A',.45,0,0,.25)
predio(u0,u1,v0,v1,H,'#FBEBD3','#D9BFA6',1.1)
cx(u0-.55,u1+.4,v0-.4,v1+.55,H-.25,H+1.25,VI,.16)
cx(u0+.4,u1-.5,v0+.5,v1-.4,H+1.1,H+1.4,mat('#E9CDB2',.8),.03)
for z in (5.7,9.4,13.1,16.8):
    fila('O',u0,v0+.7,a-.6,2,.5,z,z+2.5); fila('O',u0,b+.6,v1-.7,2,.5,z,z+2.5)
    if z>5.7: fila('S',v1,u0+1.2,u1-1.2,4,1.3,z,z+2.4)
    if z>6: 
        for q in ((v0,a),(b,v1)): pw('O',u0,*q,z-.75,z-.5,0,.16,mat('#EAD2B4',.7),.03)
        pw('S',v1,u0,u1,z-.75,z-.5,0,.16,mat('#EAD2B4',.7),.03)
for q0,q1,c1,c2 in ((v0,a-.1,'#2B2427','#3A3034'),(b+.1,v1,'#C22A33','#D8323A')):
    cx(u0-.35,u0+.2,q0,q1,h0,3.4,mat(c1,.4),.08); cx(u0-1.1,u0+.2,q0,q1,3.2,5.1,mat(c2,.35,0,0,.3),.18,4); pw('O',u0-.35,q0+.5,q1-.5,h0+.4,2.9,0,.1,VITRINE())
cx(u0-.7,u0+.2,a,b,h0,4,mat('#7A1620',.4),.1); pw('O',u0-.7,a+1.2,b-1.2,h0,3.3,0,.1,VIDRO()); pw('O',u0-.7,cv-.07,cv+.07,h0,3.3,.08,.16,mat(BRANCO)); 
cx(u0-1.7,u0+.2,a-.15,b+.15,3.9,19.6,mat('#FFFFFF',.35,0,0,.3),.45,6)
cx(u0-1.75,u0,a-.17,b+.17,3.86,4.25,VI,.12)
texto('O',u0-1.1,(v0+a)/2-.33,4.2,'TdeB!',1.22,mat('#FFFFFF',.4,0,.15),.14,'seguibl.ttf'); texto('O',u0-1.1,(b+v1)/2+.05,4.2,'YES NO',1.05,mat('#FFFFFF',.4,0,.15),.14,'seguibl.ttf')      # a TdeB! e a Yes No, no térreo
# o N da marca em relevo
def contorno(d):
    q=[];tk=re.findall(r'[MCLZ]|-?[\d.]+',d); i=0; c=None
    while i<len(tk):
        t=tk[i]; i+=1
        if t in 'ML': c=(float(tk[i]),float(tk[i+1])); i+=2; q.append(c)
        elif t=='C':
            while i<len(tk) and tk[i] not in 'MCLZ':
                p=[(float(tk[i+2*k]),float(tk[i+2*k+1])) for k in range(3)]; i+=6
                for s in range(1,9): s/=8; q.append(tuple((1-s)**3*c[k]+3*(1-s)**2*s*p[0][k]+3*(1-s)*s*s*p[1][k]+s**3*p[2][k] for k in (0,1)))
                c=p[2]
    return q
nv=contorno(N_PATH)
def marca(l,p,s,z,alt,rel):
    k=alt/1176
    for giro,m in ((0,mat('#D3252F',.25,0,0,.8)),(1,mat('#B9BCC4',.22,.75))):
        pts=[(720-x,1176-y) if giro else (x,y) for x,y in nv]; forma(l,p,[(s+(x-360)*k,z+(588-y)*k) for x,y in pts],-.05,rel,m,.09)
marca('O',u0-1.7,cv,12.9,9.4,.34); texto('O',u0-1.7,cv,6.35,'Nilma',2.9,mat('#7A1620',.35),.14,'segoeuib.ttf')
# terraço
for k in range(3): 
    for j in range(2): o=cx(2+k*3,4.7+k*3,-36+j*4.2,-32.6+j*4.2,H+1.7,H+1.85,mat('#2D4A6B',.1,.4,0,.6),.03)
caixadagua(9.5,-26,H+1.4); ar(1,-26,H+1.4)
