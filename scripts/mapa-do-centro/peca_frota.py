# A frota: cada veículo é uma casca arredondada (anéis ao longo do comprimento) com a cabine de vidro por cima. Todos olham para +x.
def _rr(a0,a1,b0,b1,r,n=5):      # retângulo de cantos redondos, no sentido anti-horário
    r=min(r,(a1-a0)*.49,(b1-b0)*.49); q=[]
    for ca,cb,g in ((a1-r,b0+r,-90),(a1-r,b1-r,0),(a0+r,b1-r,90),(a0+r,b0+r,180)):
        for k in range(n+1): t=math.radians(g+90*k/n); q.append((ca+r*math.cos(t),cb+r*math.sin(t)))
    return q
def _pele(aneis,m,nome='casca'):
    n=len(aneis[0]); vs=[p for a in aneis for p in a]; fs=[[i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j] for i in range(len(aneis)-1) for j in range(n)]+[list(range(n)),list(range((len(aneis)-1)*n,len(aneis)*n))]
    me=bpy.data.meshes.new(nome); me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); o=liga(me,nome,m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); return o
def casco(est,m): return _pele([[(x,y,z) for y,z in _rr(-w,w,zb,zt,r)] for x,w,zb,zt,r in est],m)      # x, meia largura, chão, topo, canto
def cabine(niv,m): return _pele([[(x,y,z) for x,y in _rr(x0,x1,-w,w,r)] for z,x0,x1,w,r in niv],m)      # altura, trás, frente, meia largura, canto
ESC='#23262B'; PNEU=lambda: mat('#232126',.8); LAT=lambda: mat('#D9DBE0',.28,.7); VID=lambda: mat('#22303A',.06,.25,0,.9)
def rodas(xs,W,r=.38,aro=LAT):
    for x in xs:
        for s in (-1,1):
            cil((x,s*(W-.32),r+.02),(x,s*(W+.012),r+.02),r+.075,mat('#17161A',.9),26); cil((x,s*(W-.26),r),(x,s*(W+.045),r),r,PNEU(),26)
            cil((x,s*(W+.03),r),(x,s*(W+.062),r),r*.66,aro(),22); cil((x,s*(W+.05),r),(x,s*(W+.075),r),r*.2,mat('#4A4E55',.4,.5),10)
            for k in range(5): a=k*math.tau/5; o=cil((x+r*.24*math.cos(a),s*(W+.056),r+r*.24*math.sin(a)),(x+r*.56*math.cos(a),s*(W+.056),r+r*.56*math.sin(a)),r*.05,mat('#5B6067',.5,.4),6)
def luzes(xf,xr,W,zf,zr,red=False,alto=.2):
    for s in (-1,1):
        if red: o=cil((xf-.06,s*W*.68,zf),(xf+.03,s*W*.68,zf),.15,mat('#FFF6DC',.15,0,1.1),18)
        else: bola(xf-.115,s*W*.68,zf-.01,.12,mat('#FFF6DC',.15,0,.9),.8,1.45,.62,2)
        bola(xr+.05,s*W*.78,zr,.13,mat('#D3202C',.2,0,.45),.5,1.05,alto/.17,2)
    for x,a in ((xf,1),(xr,-1)): cx(min(x-.03*a,x+.02*a),max(x-.03*a,x+.02*a),-.23,.23,.5,.64,mat('#F4F4F0',.5),.01)
def auto(cor,L=4.15,W=.88,cap=.93,cin=.98,por=.98,H=1.58,xb=(-1.95,1.02),xt=(-1.5,.28),r=.16,rt=.24,teto=None,red=False,plast=False,rack=False,rr=.37,ent=(1.28,-1.28),faixa=None,pil=(-.42,),carroca=None):
    t=mat(cor,.2,.08,0,1); tt=mat(teto,.2,.08,0,1) if teto else t; xf,xr=L/2,-L/2; pl=mat(ESC,.7); x0,x1=xb; y0,y1=xt
    casco([(xr,W*.84,.44,por-.14,r),(xr+.07,W*.94,.36,por-.04,r),(xr+.3,W,.3,por,r),(x0+.1,W,.29,cin,r),(x1-.1,W,.29,cin,r),(x1+.2,W,.29,min(cin,cap+.05),r),(xf-.42,W*.985,.3,cap,r),(xf-.12,W*.93,.34,cap-.09,r),(xf,W*.82,.42,cap-.2,r)],t)
    cabine([(cin-.08,x0,x1,W*.93,rt*.8),(cin+.02,x0,x1,W*.92,rt),((cin+H)/2,(x0+y0)/2-.03,(x1+y1)/2+.03,W*.86,rt),(H-.05,y0,y1,W*.78,rt)],VID())
    cabine([(H-.1,y0-.03,y1+.06,W*.8,rt),(H-.02,y0+.02,y1+.0,W*.775,rt),(H+.035,y0+.16,y1-.16,W*.66,rt)],tt)
    c1,c0=mat(cor,.25,.05,0,.6),W*.915
    for a,b,e in ((x1-.13,y1-.05,.036),(x0+.12,y0+.1,.06))+tuple((p,p+.03,.045) for p in pil):
        for s in (-1,1): cil((a,s*c0,cin-.02),(b,s*W*.79,H-.07),e,tt if teto else c1,8)
    for s in (-1,1):
        bola(x1-.22,s*(W+.07),cin+.1,.1,t,.75,1,.75,2); cx(xr+.55,xf-.72,min(s*W,s*(W+.012)),max(s*W,s*(W+.012)),.33,.4,pl,.004)
        for p in (x1-.2,)+tuple(pil): cx(p-.014,p+.014,min(s*W*.98,s*(W+.008)),max(s*W*.98,s*(W+.008)),.42,cin-.1,mat('#15151A',.7),.002)
        for p in (pil[0]+.14 if pil else 0,x1-.95): cx(p-.09,p+.09,min(s*W,s*(W+.022)),max(s*W,s*(W+.022)),cin-.2,cin-.165,LAT(),.005)
    cx(xf-.06,xf+.012,-W*.5,W*.5,cap-.36,cap-.25,mat('#17181C',.4),.02); cx(xf-.14,xf+.035,-W*.78,W*.78,.34,.46,pl,.04); cx(xr-.035,xr+.14,-W*.78,W*.78,.36,.46,pl,.04)
    if plast:
        for s in (-1,1): cx(xr+.25,xf-.3,min(s*(W-.02),s*(W+.035)),max(s*(W-.02),s*(W+.035)),.28,.47,pl,.02)
    if rack:
        for s in (-1,1): cil((y0+.15,s*W*.66,H+.07),(y1-.2,s*W*.66,H+.07),.025,mat('#C4C8CC',.3,.6),6)
    if faixa: 
        for s in (-1,1): cx(xr+.3,xf-.5,min(s*W,s*(W+.01)),max(s*W,s*(W+.01)),.62,.76,mat(faixa,.4),.003)
    luzes(xf,xr,W,cap-.19,por-.2,red); rodas(ent,W,rr); return t
def hatch(cor,**k): auto(cor,**k)
def seda(cor,**k): auto(cor,L=4.7,W=.92,por=1.0,xb=(-1.62,1.12),xt=(-.98,.34),H=1.56,ent=(1.45,-1.4),pil=(-.3,),**k)
def uno(cor,**k): auto(cor,L=3.8,W=.82,cap=.96,H=1.6,xb=(-1.8,.92),xt=(-1.6,.42),r=.09,rt=.12,ent=(1.17,-1.17),rr=.34,pil=(-.42,),**k)
def suv(cor,**k): auto(cor,L=4.45,W=.95,cap=1.12,cin=1.16,por=1.16,H=1.9,xb=(-2.08,1.02),xt=(-1.72,.36),r=.2,rt=.22,plast=True,rack=True,rr=.44,ent=(1.38,-1.38),pil=(-.42,-1.25),**k)
def fusca(cor):
    t=mat(cor,.18,.05,0,1); casco([(-2.0,.4,.5,.62,.1),(-1.85,.6,.4,.9,.22),(-1.45,.7,.34,1.12,.3),(-.9,.78,.3,1.14,.26),(.7,.78,.3,1.08,.26),(1.2,.66,.33,1.02,.3),(1.62,.56,.4,.86,.24),(1.8,.4,.5,.68,.1)],t)
    cabine([(1.0,-1.32,.84,.7,.3),(1.16,-1.22,.72,.69,.34),(1.42,-.98,.5,.61,.34),(1.55,-.8,.3,.52,.3)],VID()); cabine([(1.46,-.98,.46,.6,.34),(1.56,-.86,.32,.53,.32),(1.66,-.6,.08,.36,.26),(1.68,-.45,-.05,.2,.18)],t)
    for a,b in ((.68,.42),(-.28,-.26),(-1.12,-.86)):
        for s in (-1,1): cil((a,s*.71,1.06),(b,s*.585,1.52),.05,t,8)
    for x in (1.16,-1.2):
        for s in (-1,1): bola(x,s*.72,.52,.42,t,1.18,.52,1.0,3)
    for s in (-1,1): cx(-.8,.76,s*.86-.06,s*.86+.06,.3,.38,mat(ESC,.7),.03); cil((1.56,s*.66,.78),(1.66,s*.66,.78),.15,mat('#FFF6DC',.15,0,1.1),18); bola(-1.66,s*.7,.74,.1,mat('#D3202C',.2,0,.45),.6,.9,1.3,2)
    for x in (1.84,-2.0): cil((x,-.72,.44),(x,.72,.44),.06,LAT(),10)
    for x in (1.16,-1.2):
        for s in (-1,1): cil((x,s*.62,.35),(x,s*.965,.35),.35,PNEU(),24); cil((x,s*.95,.35),(x,s*.985,.35),.22,LAT(),20)
def kombi(cor,cima='#FAF6EE',**k): auto(cor,L=4.5,W=.94,cap=1.12,cin=1.16,por=1.16,H=1.98,xb=(-2.2,2.12),xt=(-2.08,1.88),r=.24,rt=.3,teto=cima,red=True,rr=.36,ent=(1.42,-1.35),pil=(1.02,.1,-.8),**k)
def van(cor,faixa=None): auto(cor,L=5.5,W=1.06,cap=1.22,cin=1.4,por=1.5,H=2.5,xb=(-2.7,1.86),xt=(-2.62,.98),r=.2,rt=.2,rr=.42,ent=(1.8,-1.7),pil=(.72,-.45,-1.6),faixa=faixa)
def picape(cor,cab=False,carga=None):
    L=5.2 if cab else 4.5; W=1.0 if cab else .9; t=mat(cor,.2,.08,0,1); x0=-.72 if cab else -.2; cin=1.14 if cab else 1.02; H=1.92 if cab else 1.64
    auto(cor,L=L,W=W,cap=1.1 if cab else .97,cin=cin,por=cin+.02,H=H,xb=(x0,1.36 if cab else 1.12),xt=(x0+.22,.72 if cab else .46),r=.16,rt=.18,rr=.45 if cab else .37,ent=(1.68,-1.58) if cab else (1.4,-1.36),pil=(.36,) if cab else (),plast=cab)
    xr=-L/2; cx(xr+.12,x0-.1,-W+.14,W-.14,cin-.02,cin+.03,mat('#2A2A2F',.8),.01)
    for q in ((xr+.03,x0-.04,-W+.02,-W+.14),(xr+.03,x0-.04,W-.14,W-.02),(xr+.03,xr+.14,-W+.02,W-.02)): cx(*q,cin-.06,cin+.12,t,.04)
    if carga=='sacos':
        for i in range(3):
            for j in range(3 if i<2 else 2): bola(xr+.55+i*.5,-.52+j*.52,cin+.22,.27,mat('#E6D6B4',.9),1,1,.72,2)
        bola(xr+.8,-.2,cin+.46,.26,mat('#DDCBA4',.9),1,1,.7,2)
    if carga=='frutas':
        for i in range(4):
            for j in range(4): bola(xr+.42+i*.4,-.52+j*.35,cin+.2,.2,mat(['#5E9C4A','#7DB35C','#F2A33B'][(i*j+i)%3],.5),1.1,1,1,2)
    if carga=='lona': casco([(xr+.1,W-.1,cin,cin+.34,.2),(xr+.6,W-.1,cin,cin+.5,.24),(x0-.15,W-.1,cin,cin+.44,.2)],mat('#3E6B8F',.8))
def furgao(cor):      # carro de entrega: cabine de carro com o baú atrás
    auto(cor,L=4.5,W=.88,cap=.98,cin=1.02,por=1.04,H=1.66,xb=(-.35,1.16),xt=(-.3,.46),r=.12,rt=.14,ent=(1.34,-1.38),rr=.35,pil=())
    casco([(-2.22,.84,.5,1.98,.12),(-2.1,.88,.46,2.02,.14),(-.38,.88,.46,2.0,.14),(-.2,.8,.5,1.8,.14)],mat(cor,.25,.05,0,.7)); cx(-1.9,-.7,-.9,.9,1.2,1.56,mat('#E5633A',.4),.01)
def caixaolateral(z0,z1,c): pass
def cavalo(cor):      # a cabine do caminhão
    t=mat(cor,.25,.05,0,.9); casco([(1.7,.98,.62,2.5,.16),(1.85,1.06,.56,2.58,.2),(3.2,1.06,.56,2.56,.2),(3.55,1.04,.56,1.6,.2),(3.68,.96,.62,1.5,.18)],t); g=VID()
    me=bpy.data.meshes.new('pb'); me.from_pydata([(3.6,-.92,1.55),(3.6,.92,1.55),(3.27,.86,2.42),(3.27,-.86,2.42),(3.5,-.92,1.55),(3.5,.92,1.55),(3.1,.86,2.42),(3.1,-.86,2.42)],[],[[0,1,2,3],[7,6,5,4],[0,3,7,4],[1,5,6,2],[3,2,6,7],[0,4,5,1]]); liga(me,'pb',g,.03,2)
    for s in (-1,1): cx(2.25,3.12,min(s*1.05,s*1.08),max(s*1.05,s*1.08),1.62,2.3,g,.02); cil((3.4,s*1.06,1.9),(3.45,s*1.3,1.95),.03,mat(ESC),6); cx(3.38,3.46,s*1.3-.1,s*1.3+.1,1.7,2.15,mat(ESC,.5),.03); bola(3.66,s*.74,.98,.17,mat('#FFF6DC',.15,0,1.1),.5,1.3,.9,2)
    cx(3.62,3.72,-.55,.55,.86,1.2,mat('#17181C',.4),.03); cx(3.56,3.78,-1.02,1.02,.5,.72,mat('#C9CDD2',.4,.4),.05); cx(-4.0,3.5,-.5,.5,.56,.82,mat(ESC,.8),.04)
    rodas((2.72,-1.75,-2.85),1.02,.5)
    for s in (-1,1): cx(-4.1,-4.02,s*.8-.2,s*.8+.2,.72,.9,mat('#D3202C',.3,0,.5),.02)
def bau(cor,cx_='#EDEFF1',letr=None):
    cavalo(cor); casco([(-4.1,1.14,.95,3.36,.08),(-4.05,1.2,.9,3.42,.1),(1.45,1.2,.9,3.42,.1),(1.52,1.14,.95,3.36,.08)],mat(cx_,.4,.1))
    for x in np.arange(-3.9,1.45,.44): cx(x,x+.05,-1.222,1.222,1.0,3.32,mat('#CBD0D4',.4,.15),.008)
    if letr: cx(-3.2,.8,-1.24,1.24,1.7,2.6,mat(letr,.4),.01)
def gaiola(cor):      # carroceria de madeira, com sacos
    cavalo(cor); md=mat('#A9713F',.75); mc=mat('#8A5730',.75); cx(-4.1,1.5,-1.2,1.2,.92,1.08,mc,.03)
    for z in (1.2,1.52,1.84):
        for q in ((-4.1,1.5,-1.22,-1.14),(-4.1,1.5,1.14,1.22),(-4.12,-4.04,-1.2,1.2),(1.42,1.5,-1.2,1.2)): cx(*q,z,z+.22,md,.02)
    for x in np.arange(-4.05,1.5,1.09):
        for s in (-1,1): cx(x,x+.1,s*1.22-.04,s*1.22+.04,1.0,2.12,mc,.01)
    for i in range(7):
        for j in range(3): bola(-3.65+i*.76,-.74+j*.74,1.62+.12*((i+j)%2),.5,mat(['#E6D6B4','#DDCBA4'][(i+j)%2],.9),.85,.8,.8,2)
def onibus(cor,cor2):
    t=mat('#FBFAF6',.22,.05,0,.9); L=9.6; W=1.26; g=VID(); casco([(-4.8,1.12,.5,2.95,.26),(-4.66,1.22,.42,3.12,.3),(-4.3,W,.4,3.16,.26),(4.2,W,.4,3.16,.26),(4.58,1.22,.42,3.08,.3),(4.78,1.12,.5,2.7,.3)],t)
    for s in (-1,1):
        cx(-4.45,4.3,min(s*W,s*(W+.02)),max(s*W,s*(W+.02)),1.62,2.6,g,.03)
        for x in np.arange(-3.5,4.0,1.16): cx(x-.035,x+.035,min(s*W,s*(W+.03)),max(s*W,s*(W+.03)),1.6,2.62,mat('#2B2F36',.5),.005)
        cx(-4.5,4.4,min(s*W,s*(W+.018)),max(s*W,s*(W+.018)),.98,1.4,mat(cor,.35,0,0,.6),.01); cx(-4.5,4.4,min(s*W,s*(W+.018)),max(s*W,s*(W+.018)),.78,.92,mat(cor2,.35,0,0,.6),.01)
        cil((4.6,s*1.2,2.6),(4.95,s*1.42,2.5),.035,mat(ESC),6); cx(4.88,5.0,s*1.42-.1,s*1.42+.1,1.95,2.5,mat(ESC,.5),.04); bola(4.74,s*.86,.86,.17,mat('#FFF6DC',.15,0,1.1),.5,1.4,.9,2); bola(-4.76,s*.92,1.2,.16,mat('#D3202C',.2,0,.45),.4,.9,1.7,2)
    for x in (3.55,-.55): cx(x-.45,x+.45,W+.01,W+.04,.5,2.6,mat('#2B3A45',.1,.2,0,.8),.02); cx(x-.02,x+.02,W+.03,W+.06,.5,2.6,mat('#C9CDD2'),.005)
    me=bpy.data.meshes.new('pb'); me.from_pydata([(4.82,-1.06,1.4),(4.82,1.06,1.4),(4.7,1.04,2.62),(4.7,-1.04,2.62),(4.6,-1.06,1.4),(4.6,1.06,1.4),(4.5,1.04,2.62),(4.5,-1.04,2.62)],[],[[0,1,2,3],[7,6,5,4],[0,3,7,4],[1,5,6,2],[3,2,6,7],[0,4,5,1]]); liga(me,'pb',g,.03,2)
    cx(-4.83,-4.7,-.95,.95,1.75,2.55,g,.04); cx(-4.82,-4.74,-.8,.8,1.02,1.4,mat(cor,.35,0,0,.6),.03)
    cx(4.55,4.7,-.72,.72,2.72,2.98,mat('#1B1D22',.4),.02); cx(4.68,4.72,-.6,.6,2.78,2.92,mat('#FFB13B',.4,0,1.2),.005); cx(-1.6,.6,-.72,.72,3.12,3.36,mat('#E3E6E8',.5),.08); cx(2.2,3.0,-.4,.4,3.13,3.22,mat('#D9DDE0',.5),.03); rodas((3.0,-2.75),W-.02,.52)
def moto2(cor,tipo='cg'):
    base=Matrix.Rotation(0,4,'Z'); t=mat(cor,.2,.05,0,1); p=mat('#222126',.7); a=mat('#B9BCC4',.3,.7); sc=tipo=='biz'; r=.29 if sc else .37 if tipo=='trail' else .335; e=.62 if not sc else .58
    for x in (-e,e): cil((x,-.065,r),(x,.065,r),r,p,24); cil((x,-.075,r),(x,.075,r),r*.62,mat('#8E9298',.4,.5),16); cil((x,-.085,r),(x,.085,r),r*.2,mat('#3B3D42',.5,.4),10)
    for s in (-1,1): cil((e,s*.07,r),(e-.24,s*.09,1.1),.03,a,8)
    if sc:
        casco([(-.72,.05,.72,.82,.04),(-.5,.13,.6,.88,.08),(-.1,.13,.42,.8,.08),(.1,.08,.4,.52,.05),(.3,.12,.42,.7,.06),(.38,.17,.45,1.02,.07),(.46,.12,.6,1.0,.06)],t); bola(-.32,0,.94,.2,p,1.9,.72,.4,2)
    else:
        bola(.12,0,.88,.21,t,1.45,.78,.78,3); bola(-.38,0,.9,.18,p,2.1,.72,.42,2); casco([(-.82,.04,.86,.94,.03),(-.6,.1,.78,.9,.05),(-.35,.1,.7,.86,.05)],t); bola(.05,0,.5,.21,mat('#5B5E64',.5,.4),1.15,.8,.95,2); cil((-.1,-.14,.4),(-.75,-.17,.46),.05,a,10); cil((.0,0,.78),(-.6,0,r),.04,p,8); cil((.32,0,.95),(.05,0,.4),.04,p,8)
        if tipo=='trail': cx(.4,.95,-.07,.07,.8,.85,t,.02)
        else: bola(e,0,r*1.98,.12,t,1.6,.6,.4,2)
    cil((e-.24,-.35,1.12),(e-.24,.35,1.12),.028,p,8); bola(e-.12,0,.98,.11,mat('#FFF6DC',.15,0,1.0),.75,1,1,2); bola(-.84 if not sc else -.72,0,.86,.06,mat('#D3202C',.2,0,.5),.7,1.2,.8,2)
    for s in (-1,1): cil((e-.25,s*.27,1.12),(e-.27,s*.34,1.28),.012,p,6); bola(e-.27,s*.34,1.31,.055,p,.5,1.2,.9,2)
def moto_parada(cor,tipo):      # apoiada no pezinho, pendendo para um lado
    antes=set(col.objects); moto2(cor,tipo); bpy.context.view_layer.update(); R_=Matrix.Rotation(.13,4,'X')
    for o in set(col.objects)-antes: o.matrix_world=R_@(o.matrix_world if o.matrix_world!=Matrix() or not o.location.length else o.matrix_basis)
B_,P_R,PT,CZ,VM,AZ='#F7F7F4','#BFC5CA','#23252B','#6F767D','#B81F2B','#2B5C9E'
FR={'carro0':lambda:hatch(B_),'carro1':lambda:seda(P_R),'carro2':lambda:hatch(VM),'carro3':lambda:uno('#9DB7C4'),'carro4':lambda:seda(PT),'carro5':lambda:uno(B_),'carro6':lambda:fusca('#5FA3C7'),'carro7':lambda:hatch(AZ),'carro8':lambda:seda('#7E1C2B'),'carro9':lambda:hatch(CZ),'carro10':lambda:fusca('#EFD9A3'),'carro11':lambda:hatch(B_,faixa='#F2C14E'),'carro12':lambda:uno('#C6402F'),'carro13':lambda:seda(B_),
 'suv0':lambda:suv(B_),'suv1':lambda:suv(CZ),'suv2':lambda:suv('#A33327'),'suv3':lambda:kombi('#5E9FA8'),'suv4':lambda:van(B_),'suv5':lambda:suv(PT),'suv6':lambda:kombi(B_,'#FAF6EE'),'suv7':lambda:van('#F4C63D',PT),'suv8':lambda:furgao(B_),
 'pic0':lambda:picape(B_,True),'pic1':lambda:picape(P_R,True,'lona'),'pic2':lambda:picape(VM,False,'sacos'),'pic3':lambda:picape(PT,True),'pic4':lambda:picape(B_,False,'frutas'),'pic5':lambda:picape('#3D7A5A',False),
 'bau0':lambda:bau(B_),'bau1':lambda:bau('#2F5F9A','#EDEFF1','#2F5F9A'),'bau2':lambda:gaiola('#C8452F'),'bus0':lambda:onibus('#C22A33','#F2C14E'),'bus1':lambda:onibus('#2F6DB5','#5FB59A')}
for n_,f_ in FR.items(): molde(n_,f_)
for k,(c_,tp_) in enumerate([('#C22A33','cg'),('#26262C','cg'),('#F4F4F0','biz'),('#2F6DB5','trail'),('#7A1620','biz'),('#E58A2B','trail'),('#D9DBE0','cg'),('#E5338A','biz')]): molde('moto%d'%k,lambda c_=c_,tp_=tp_:moto_parada(c_,tp_))
VC=['carro0','carro0','carro1','carro1','carro2','carro3','carro4','carro5','carro5','carro6','carro7','carro8','carro9','carro10','carro11','carro12','carro13','suv0','suv1','suv2','suv3','suv5','suv5','suv8','pic0','pic0','pic1','pic2','pic3','pic4','pic5']
print('FROTA',len(FR))
