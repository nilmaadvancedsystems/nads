# python3 -B robo/teste-alterdata-abrir.py — abrir o WPHD do zero, entrar e fechar (23/12/2026), com um Windows de mentira: roda no Mac.
import os
import sys
import tempfile
import types

falso = {n: types.ModuleType(n) for n in ('win32con', 'win32gui', 'win32api', 'win32process', 'win32ts', 'win32cred', 'pywinauto')}
falso['pywinauto'].mouse = types.SimpleNamespace(click=lambda **k: None)
falso['win32con'].GWL_STYLE = -16
falso['win32con'].SW_RESTORE = 9
sys.modules.update(falso)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import alterdata_abrir as a  # noqa: E402

PASTA = 'C:\\Program Files (x86)\\Alterdata\\Pack\\Diamond\\'

# só os quatro programas, da pasta do Alterdata; nada de serviço, atualizador ou programa de outro
sim = ['Contabil\\wcont.exe', 'Fiscal\\wfiscal.exe', 'DP\\wdp.exe', 'WPHD\\WPhd.exe', 'ALTERDATAPACK\\AlterdataPack.exe']
nao = ['WPHD\\wphdAtualiza.exe', 'Servicos\\wdpservice.exe', 'Contabil\\unins000.exe', 'Banco\\postgres.exe']
assert all(a.eh_do_alterdata(PASTA + x, a.FECHAVEIS) for x in sim)
assert not any(a.eh_do_alterdata(PASTA + x, a.FECHAVEIS) for x in nao)
assert not a.eh_do_alterdata('C:\\Outro\\wdp.exe', a.FECHAVEIS)
assert not a.eh_do_alterdata('', a.FECHAVEIS)

# fechar: o WPHD por último, por número de processo; o que não sai vira erro
vivos = {4: PASTA + sim[3].lower(), 1: PASTA + sim[0].lower(), 2: PASTA + sim[1].lower()}
teimoso, mortos = set(), []
a.time = types.SimpleNamespace(time=__import__('time').time, sleep=lambda s: None)
a.rodando = lambda comecos=a.FECHAVEIS: [(p, e) for p, e in vivos.items() if a.eh_do_alterdata(e.replace('/', '\\'), comecos)]
a.os = types.SimpleNamespace(**{k: getattr(os, k) for k in ('environ', 'getpid')}, path=__import__('ntpath'))


def taskkill(cmd, **k):
    assert cmd[:3] == ['taskkill', '/F', '/PID'] and len(cmd) == 4, cmd
    pid = int(cmd[3])
    mortos.append(pid)
    if pid not in teimoso:
        vivos.pop(pid)
    return types.SimpleNamespace(returncode=1 if pid in teimoso else 0, stderr=b'Acesso negado', stdout=b'')


a.subprocess = types.SimpleNamespace(run=taskkill)
assert a.fechar(log=lambda t: None) == ['wcont.exe', 'wfiscal.exe', 'wphd.exe'] and mortos == [1, 2, 4]
assert a.fechar(log=lambda t: None) == []
# reiniciar o Contábil: fecha só ele; o DP, o Fiscal e o WPHD ficam
vivos.update({1: PASTA + sim[0].lower(), 2: PASTA + sim[1].lower(), 4: PASTA + sim[3].lower()})
assert a.fechar(log=lambda t: None, comecos=a.PROGRAMAS['contabil'][1]) == ['wcont.exe'] and sorted(vivos) == [2, 4]
vivos.clear()
vivos[7] = PASTA + sim[2].lower()
teimoso.add(7)
try:
    a.fechar(log=lambda t: None, prazo=.05)
    raise SystemExit('devia falhar')
except a.Falha as e:
    assert 'wdp.exe (Acesso negado)' in str(e), e
vivos.clear()

# o WPHD: fechado → abre → tela de login → entra uma vez → a principal aparece
tela = {'login': False, 'principal': False}
abriu, entrou = [], []
a.proc.restaurar = lambda eh: False
a.proc.exe_da_janela = lambda h: ''
a._topo = lambda: []
a._guia_ver_depois = lambda: False
a._wphd = lambda: 10 if tela['principal'] else None
a.login_do = lambda c: 20 if tela['login'] else None
a.achar_wphd = lambda log=print: 'C:\\x\\WPHD.lnk'


def disparar(c):
    abriu.append(c)
    tela['login'] = True
    return []


def entrar(h, nome, log=print):
    entrou.append(nome)
    tela.update(login=False, principal=True)


a._disparar, certo = disparar, a.entrar
a.entrar = entrar
assert a.garantir_wphd(log=lambda t: None) == 10 and len(abriu) == 1 and entrou == ['WPHD']
assert a.garantir_wphd(log=lambda t: None) == 10 and len(abriu) == 1, 'aberto: não abre outro'

# o login que volta depois de entrar: não tenta a segunda vez
tela.update(login=True, principal=False)
entrou.clear()
a.entrar = lambda h, nome, log=print: entrou.append(nome)
try:
    a.garantir_wphd(log=lambda t: None)
    raise SystemExit('devia falhar')
except a.Falha as e:
    assert e.login and entrou == ['WPHD']

# o programa que demora a mostrar a janela: rodando, espera além dos 90 s; sem rodar, desiste nos 90 s
relogio = {'t': 0.0}
a.time = types.SimpleNamespace(time=lambda: relogio['t'], sleep=lambda s: relogio.__setitem__('t', relogio['t'] + s))
a.trazer_para_tela = lambda prog, log=print: ([], None)
a.janelas_do = lambda prog: []
a.garantir_wphd = lambda log=print: 10
a._botao = lambda w, nome: 11
cliques, por_cima = [], {'pid': 5}
a.mouse = types.SimpleNamespace(click=lambda coords: cliques.append(coords))
a.win32gui.GetWindowRect = lambda c: (0, 0, 20, 10)
a.win32gui.WindowFromPoint = lambda p: 99
a.win32gui.GetAncestor = lambda h, q: por_cima['pid'] if h == 99 else 5
a.proc.trazer_para_frente = lambda h: True
a.proc.tirar_outros_da_frente = lambda h, log=None: 0
a.login_do = lambda c: None
a.win32gui.ShowWindow = lambda *x: None
a.principal_do = lambda prog: 30 if relogio['t'] > 130 else None
a.rodando = lambda c=(): [(1, 'wcont.exe')]
assert a.garantir('contabil', log=lambda t: None) == 30 and cliques == [(10, 5)]
# outra janela por cima do botão: não clica
relogio['t'], por_cima['pid'] = 0.0, 7
try:
    a.garantir('dp', log=lambda t: None)
    raise SystemExit('devia falhar')
except a.Falha as e:
    assert 'não cliquei' in str(e) and len(cliques) == 1
por_cima['pid'] = 5
relogio['t'], a.principal_do, a.rodando = 0.0, lambda prog: None, lambda c=(): []
try:
    a.garantir('contabil', log=lambda t: None)
    raise SystemExit('devia falhar')
except a.Falha as e:
    assert 'não abriu em 90 s' in str(e) and relogio['t'] < 120

# a credencial recusada: a mesma não vale de novo; gravada outra vez, vale
fonte = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alterdata_login.py'), encoding='utf-8').read()
trecho = fonte[fonte.index('def gravada_em'):fonte.index("if '--tem'")]
esp = {'os': os, 'RECUSADA': os.path.join(tempfile.mkdtemp(), 'x', 'recusada.txt')}
exec(trecho, esp)
velha, nova = {'LastWritten': '2026-12-23 09:00'}, {'LastWritten': '2026-12-23 10:00'}
assert not esp['foi_recusada'](velha)
esp['marcar_recusada'](esp['gravada_em'](velha))
assert esp['foi_recusada'](velha) and not esp['foi_recusada'](nova)
esp['desmarcar_recusada']()
assert not esp['foi_recusada'](velha)
print('abrir, entrar e fechar o Alterdata: ok')
