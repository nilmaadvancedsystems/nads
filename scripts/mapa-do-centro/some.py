# python some.py vida.json : quem aparece ou some no meio da rua, à vista da câmera deitada
import json,math,sys
J=json.load(open(sys.argv[1]))
def tela(u,v,z=1): du,dv=u-8.2,v+5.4; return .5+(du+dv)/1.41421/164,.5+((dv-du)/1.41421*.6018-(z-5)*.7986)/98.4
for i,m in enumerate(J['quem']):
    if not m['s']: continue
    a,b=m['p'][0],m['p'][-1]
    if math.dist(a,b)<.3: continue
    for nm,(u,v) in (('ini',a),('fim',b)):
        x,y=tela(u,v); dentro=(-20<v<-5.9 and -80<u<50) or (-5.2<u<49 and 10.6<v<36.6) or (-5.0<u<10 and v<-6) or u>81.9
        if -.02<x<1.02 and 0<y<1.03 and not dentro: print(i,m['nome'],nm,(round(u,1),round(v,1)),round(x,2),round(y,2),'k',m['k'])
