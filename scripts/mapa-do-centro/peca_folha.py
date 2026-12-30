def folha(cu,cz,ang,t,cor):
    pts=[]
    for k in range(15): x=k/14; pts.append((x*t,math.sin(math.pi*x)**.8*t*.2))
    pts+=[(x,-y) for x,y in pts[-2:0:-1]]; c,s=math.cos(ang),math.sin(ang)
    forma('S',v1-4,[(cu+x*c-y*s,cz+x*s+y*c) for x,y in pts],0,.55,mat(cor,.35,0,0,.5),.14)
