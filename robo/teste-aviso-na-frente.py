# python3 robo/teste-aviso-na-frente.py: o aviso de outro programa na frente do botão (alterdata_processo.garantir_ponto), sem o Windows
import os
import sys
import types

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TOPO, FUNDO = 8, 1
con = types.SimpleNamespace(GWL_EXSTYLE=-20, WS_EX_TOPMOST=TOPO, HWND_BOTTOM=FUNDO, SWP_NOMOVE=2, SWP_NOSIZE=1, SWP_NOACTIVATE=16)
gui = types.SimpleNamespace()
api = types.SimpleNamespace(GetSystemMetrics=lambda i: (2940, 1846)[i])
sys.modules.update(win32con=con, win32gui=gui, win32api=api, win32process=types.SimpleNamespace())
import alterdata_processo as p  # noqa: E402

CONTABIL, AVISO, OUTRO = 10, 20, 30
pilha, janelas, mandadas, relogio = [], {}, [], [0.0]


def montar(exe, ret=(2300, 1480, 2920, 1722), topo=True, some_em=None, teimoso=False):
    janelas.clear()
    janelas[CONTABIL] = dict(exe=r'c:\program files (x86)\alterdata\pack\diamond\contabil\wcont.exe', ret=(0, 0, 2940, 1846), topo=False)
    janelas[AVISO] = dict(exe=exe, ret=ret, topo=topo, some_em=some_em, teimoso=teimoso)
    pilha[:] = [AVISO, CONTABIL]
    mandadas.clear()
    relogio[0] = 0.0


def no_ponto(_):
    some = janelas[AVISO].get('some_em')
    if some is not None and relogio[0] >= some and AVISO in pilha:
        pilha.remove(AVISO)
    return pilha[0]


def para_tras(w, onde, *_):
    assert onde == FUNDO
    mandadas.append(w)
    if not janelas[w].get('teimoso'):
        pilha.remove(w)
        pilha.append(w)


gui.WindowFromPoint = no_ponto
gui.GetWindowLong = lambda w, _: TOPO if janelas[w]['topo'] else 0
gui.GetWindowRect = lambda w: janelas[w]['ret']
gui.SetWindowPos = para_tras
p._raiz = lambda w: w
p.pid_da_janela = lambda w: w
p.exe_da_janela = lambda w: janelas[w]['exe']
p.tirar_outros_da_frente = lambda h, log=None: 0
p.trazer_para_frente = lambda h: True
import time  # noqa: E402
time.sleep = lambda s: relogio.__setitem__(0, relogio[0] + s)
time.time = lambda: relogio[0]

BROTHER = r'c:\program files (x86)\brother\iprint&scan\brother iprint&scan.exe'
montar(BROTHER)
assert p.garantir_ponto(CONTABIL, 2600, 1600) and mandadas == [AVISO], 'o aviso do Brother vai para trás e o ponto fica livre'
montar(BROTHER, teimoso=True)
assert not p.garantir_ponto(CONTABIL, 2600, 1600) and relogio[0] <= p.AVISO_ESPERA_S + 1, 'o aviso que volta sempre: desiste no prazo'
montar(r'c:\windows\systemapps\shellexperiencehost.exe', some_em=5)
assert p.garantir_ponto(CONTABIL, 2600, 1600) and not mandadas, 'o aviso do Windows: só espera sumir'
montar(r'c:\windows\explorer.exe')
assert not p.garantir_ponto(CONTABIL, 2600, 1600) and not mandadas, 'o do Windows que não some: não mexe e desiste'
for exe, ret, topo, qual in ((BROTHER, (0, 0, 2940, 1846), True, 'a janela grande'), (BROTHER, (2300, 1480, 2920, 1722), False, 'a que não é sempre visível'),
                             (r'c:\python312\pythonw.exe', (1500, 1750, 2380, 1840), True, 'a barra do robô'),
                             (r'c:\program files (x86)\alterdata\pack\dp\wdp.exe', (2300, 1480, 2920, 1722), True, 'a do Alterdata')):
    montar(exe, ret, topo)
    assert not p.garantir_ponto(CONTABIL, 2600, 1600) and not mandadas and relogio[0] == 0, qual + ' fica como está, sem esperar'
montar(BROTHER)
pilha[:] = [CONTABIL, AVISO]
assert p.garantir_ponto(CONTABIL, 2600, 1600) and not mandadas, 'ponto livre: não mexe em nada'
print('teste-aviso-na-frente: ok')
