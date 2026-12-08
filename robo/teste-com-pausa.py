# python3 robo/teste-com-pausa.py: o Pausar na hora (com_pausa.py), sem o Windows
import os
import sys
import tempfile
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from com_pausa import Pausa  # noqa: E402

ARQ = os.path.join(tempfile.mkdtemp(), 'pausado.txt')


class Tela:
    def __init__(self):
        self.agora, self.mexendo, self.menu, self.barra, self.voltas, self.respostas = 'consulta', False, False, False, [], []
    def foto(self): return self.agora
    def alguem_mexeu(self): return self.mexendo
    def na_janela(self, f): return self.agora == f
    def menu_aberto(self): return self.menu
    def mouse_na_barra(self): return self.barra
    def voltar(self, f, nela, conferido):
        self.voltas.append((f, nela, conferido))
        return self.respostas.pop(0) if self.respostas else ''


def pausar(): open(ARQ, 'w').close()
def continuar(): os.path.exists(ARQ) and os.remove(ARQ)
def novo():
    continuar()
    t, ditos = Tela(), []
    return t, ditos, Pausa(ARQ, t, ditos.append)
def rodar(p):
    th = threading.Thread(target=p.portao, daemon=True)
    th.start()
    return th


# sem pausa, passa direto
t, d, p = novo()
p.portao()
assert d == [] and t.voltas == []

# pausado: para; a tela que ainda abria vale; a que a pessoa abriu depois, não; o relógio do roteiro não anda
pausar()
th = rodar(p)
time.sleep(.2)
t.agora = 'lançamento'
time.sleep(.5)
t.mexendo = True
time.sleep(.1)
t.agora = 'Chrome'
time.sleep(.2)
assert th.is_alive() and d == ['PAUSA: parado']
continuar()
th.join(2)
assert not th.is_alive() and t.voltas == [('lançamento', True, False)] and d[-1] == 'PAUSA: segue', (t.voltas, d)
assert .9 < p.descontar() < 1.4, p.descontar()

# não deu para voltar: continua pausado; o CONFIRA deixa passar no segundo Continuar
t, d, p = novo()
t.respostas = ['CONFIRA os campos de X', '']
pausar()
th = rodar(p)
time.sleep(.1)
continuar()
time.sleep(.2)
assert th.is_alive() and d[-1] == 'PAUSA: CONFIRA os campos de X'
pausar()
time.sleep(.2)
continuar()
th.join(2)
assert not th.is_alive() and [v[2] for v in t.voltas] == [False, True]

# com um menu aberto, a pausa espera o próximo passo
t, d, p = novo()
pausar()
t.menu = True
p.portao()
assert d == []

# pausou e continuou antes do próximo clique: o relógio volta a andar e a tela é conferida no clique
t, d, p = novo()
pausar()
p.vigiar_uma_vez()
continuar()
p.vigiar_uma_vez()
x = p.descontar()
time.sleep(.1)
assert p.descontar() == x
p.portao()
assert len(t.voltas) == 1
p.portao()
assert len(t.voltas) == 1

# o mouse em cima da barra segura uma vez só, e o Pausar nessa hora pega
t, d, p = novo()
t.barra = True
th = rodar(p)
time.sleep(.2)
assert th.is_alive()
pausar()
time.sleep(.2)
assert d == ['PAUSA: parado']
continuar()
th.join(2)
t0 = time.monotonic()
p.portao()
assert time.monotonic() - t0 < .5
print('ok: o Pausar para na hora e volta ao mesmo lugar')
