import json,math,bisect,collections
J=json.load(open('vida.json')); NQ=J['NQ']; V=[]
def em(m,x):
    s=m['s']; p=m['p']; i=min(max(bisect.bisect_right(s,x)-1,0),len(s)-2); t=(x-s[i])/((s[i+1]-s[i]) or 1); return p[i][0]+(p[i+1][0]-p[i][0])*t,p[i][1]+(p[i+1][1]-p[i][1])*t
def veic(n): return n.split('_')[0]
nomes=collections.Counter(veic(m['nome'] or '?') for m in J['quem']); print(nomes)
tipo=lambda m:'v' if not m['poses'] and not m['nome'].startswith(('mq','cq')) else ('m' if m['nome'].startswith(('mq','cq')) else 'g')
def circ(m,x,L):
    u,v=em(m,x)
    if L==0: return [(u,v)]
    a=em(m,max(0,x-.5)); b=em(m,min(m['s'][-1],x+.5)); d=math.hypot(b[0]-a[0],b[1]-a[1]) or 1; ux,uy=(b[0]-a[0])/d,(b[1]-a[1])/d; return [(u+ux*k*L,v+uy*k*L) for k in ((-2.8,-1.9,-1,0,1,1.9,2.8) if m['nome'].startswith(('bus','bau')) else (-1,0,1))]
R=dict(v=(1.35,1.05),m=(.6,.45),g=(0,.32)); pior={}
for n in range(0,NQ,4):
    P=[]
    for i,m in enumerate(J['quem']):
        if m['ciclos'] or not m['s'] or m['nome'].startswith('ave'): continue
        t=tipo(m)
        for j in range(len(m['o'])): P.append((i,j,t,circ(m,m['s'][-1]*(((n/NQ+m['fi']+j)/m['k'])%1),R[t][0])))
    G=collections.defaultdict(list)
    for q in P: G[(int(q[3][len(q[3])//2][0]//6),int(q[3][len(q[3])//2][1]//6))].append(q)
    for q in P:
        if q[2]=='g': continue
        c=q[3][len(q[3])//2]; gx,gy=int(c[0]//6),int(c[1]//6)
        for a in (-1,0,1):
            for b in (-1,0,1):
                for w in G.get((gx+a,gy+b),()):
                    if w[:2]==q[:2] or (w[2]!='g' and w[:2]<q[:2]): continue
                    d=min(math.dist(x,y) for x in q[3] for y in w[3])-R[q[2]][1]-R[w[2]][1]
                    k=(q[0],w[0])
                    if d<pior.get(k,(0,))[0]: pior[k]=(round(d,2),n,q[2]+w[2],J['quem'][q[0]]['nome'],J['quem'][w[0]]['nome'],tuple(round(z) for z in c))
print(len(pior)); [print(v) for v in sorted(pior.values())[:20]]
