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
        self.mexeu_em, self.iniciar = None, False     # a pessoa no mouse ou no teclado (time.monotonic); o menu Iniciar aberto
    def foto(self, com_campos=True): return self.agora
    def sem_mexer(self): return 1e9 if self.mexeu_em is None else time.monotonic() - self.mexeu_em
    def menu_iniciar(self): return self.iniciar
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

# desligado (o padrão desde 09/12/2026): a pessoa mexendo não segura o robô
t, d, p = novo()
t.mexeu_em = time.monotonic()
t0 = time.monotonic()
p.portao()
assert time.monotonic() - t0 < .2 and d == [], d

# ligado: a pessoa mexendo (09/12/2026): espera parado até ficar sem mexer, com o relógio parado, e volta ao lugar de antes
t, d, p = novo()
p.sem_mexer_s = .3
p.portao()     # o robô na consulta
t.mexeu_em, t.agora = time.monotonic(), 'Chrome'
th = rodar(p)
time.sleep(.15)
assert th.is_alive() and d == ['PAUSA: esperando'], d
t.mexeu_em = time.monotonic()     # continua mexendo
time.sleep(.2)
assert th.is_alive()
th.join(2)
assert not th.is_alive() and d == ['PAUSA: esperando', 'PAUSA: segue'] and t.voltas == [('consulta', False, False)], (d, t.voltas)
assert .4 < p.descontar() < .9, p.descontar()

# mexeu na própria tela do robô e não deu para voltar igual: vira a pausa, que pede para conferir
t, d, p = novo()
p.sem_mexer_s = .2
p.portao()
t.respostas = ['CONFIRA: volte ao campo em consulta', '']
t.mexeu_em = time.monotonic()
th = rodar(p)
th.join(.6)
assert th.is_alive() and d[:2] == ['PAUSA: esperando', 'PAUSA: CONFIRA: volte ao campo em consulta'] and os.path.exists(ARQ), d
assert t.voltas[0] == ('consulta', True, False), t.voltas
continuar()
th.join(2)
assert not th.is_alive() and d[-1] == 'PAUSA: segue' and t.voltas[-1][0] == 'consulta', (d, t.voltas)

# o menu Iniciar aberto: pausa de verdade, e o Continuar volta para onde o robô estava (não para o menu)
t, d, p = novo()
p.portao()
t.iniciar, t.agora = True, 'Iniciar'
th = rodar(p)
time.sleep(.2)
assert th.is_alive() and os.path.exists(ARQ) and d[0] == 'PAUSA: Pausado pelo menu Iniciar', d
t.iniciar = False
continuar()
th.join(2)
assert not th.is_alive() and t.voltas[-1][0] == 'consulta' and d[-1] == 'PAUSA: segue', (d, t.voltas)
print('ok: o Pausar para na hora e volta ao mesmo lugar; espera a pessoa parar de mexer; o menu Iniciar pausa')
