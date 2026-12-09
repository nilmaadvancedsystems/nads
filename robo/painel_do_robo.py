# A barra suspensa do robô no PC (07/12/2026, Vitor: "enquanto o robo estiver rodando, tem como deixar um botao suspenso de pausa
# ou de parar ele? com os segundos que ele ta rodando ... onde eu vejo a fila la no pc"; e "deixa interface windows, bem windows
# 11"). Só aparece com o robô trabalhando, com pedido na fila ou pausado.
#
#   Pausar     para na hora, no campo em que está, e segura a fila; o Continuar volta ao mesmo campo da mesma tela (com_pausa.py);
#   Parar      para agora o que está fazendo e segura a fila (o que não pode parar no meio, uma importação, termina);
#   Continuar  a fila volta a andar;  Limpar fila  cancela os que esperam (pede um segundo clique).
#
# Fica EM CIMA DA BARRA DE TAREFAS, e só anda para os lados: o robô clica pela posição na tela e um clique dele cairia nela em
# qualquer outro lugar. Nunca pega o foco (o robô digita na janela da frente), e a lista da fila deixa o clique passar.
# Presa pela direita, com botões de largura fixa: o texto muda de tamanho e os botões não saem do lugar.
#
# O visual é o do Windows 11: o tema (claro ou escuro) e a cor de destaque são os do PC, a letra é a Segoe UI Variable e os ícones,
# os Segoe Fluent Icons. O tkinter não suaviza as curvas, então os cantos e o anel são desenhados ponto a ponto aqui (sem o Pillow).
#
# Quem manda é o painel-do-robo.js: cada linha que chega é o estado (JSON); cada linha que sai é um comando. Fechou a entrada,
# fecha a barra.
import ctypes
import json
import math
import os
import queue
import sys
import threading
import time

WIN = os.name == 'nt'
GUARDADO = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~'), 'nads-alterdata', 'painel.json')

if WIN:
    import winreg
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass

import tkinter as tk  # noqa: E402
from tkinter import font as tkfont  # noqa: E402

LONGE = '+-20000+-20000'
ESCURO = dict(fundo='#2c2c2c', borda='#454545', texto='#ffffff', fraco='#c5c5c5', apagado='#7a7a7a', botao='#3a3a3a', sobre='#424242', contorno='#484848',
              trilho='#454545', verde='#6ccb5f', amarelo='#fce100', vermelho='#ff99a4', perigo='#c42b1c', perigo2='#d13f31', destaque='#60cdff', no_destaque='#000000')
CLARO = dict(fundo='#f9f9f9', borda='#d0d0d0', texto='#1b1b1b', fraco='#5f5f5f', apagado='#a0a0a0', botao='#ffffff', sobre='#f3f3f3', contorno='#d6d6d6',
             trilho='#dedede', verde='#0f7b0f', amarelo='#9d5d00', vermelho='#c42b1c', perigo='#c42b1c', perigo2='#d13f31', destaque='#005fb8', no_destaque='#ffffff')
PAUSA, TOCA, PARA, LIXO, LISTA, CERTO = '', '', '', '', '', ''
QUADROS = 30


def do_registro(chave, valor):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, 'Software\\Microsoft\\Windows\\CurrentVersion\\' + chave) as k:
            return winreg.QueryValueEx(k, valor)[0]
    except Exception:
        return None


def cores_do_windows():
    if not WIN:
        return ESCURO
    claro = do_registro('Themes\\Personalize', 'SystemUsesLightTheme') == 1
    c = dict(CLARO if claro else ESCURO)
    paleta = do_registro('Explorer\\Accent', 'AccentPalette')     # 8 cores RGBA, da mais clara à mais escura
    if paleta and len(paleta) >= 20:
        i = 16 if claro else 4
        c['destaque'] = '#%02x%02x%02x' % tuple(paleta[i:i + 3])
    return c


def tempo(s):
    s = max(0, int(s))
    return '%d:%02d' % (s // 60, s % 60) if s < 3600 else '%d:%02d:%02d' % (s // 3600, s // 60 % 60, s % 60)


def misturar(a, b, t):
    t = min(1, max(0, t))
    return '#%02x%02x%02x' % tuple(round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t) for i in (1, 3, 5))


def pintar(lar, alt, cor):
    """Uma imagem em que cor(x, y) dá a cor de cada ponto."""
    img = tk.PhotoImage(width=lar, height=alt)
    img.put(' '.join('{' + ' '.join(cor(x + .5, y + .5) for x in range(lar)) + '}' for y in range(alt)))
    return img


def arredondado(lar, alt, raio, cheio, contorno, fundo, traco):
    def cor(x, y):
        dx, dy = max(abs(x - lar / 2) - lar / 2 + raio, 0), max(abs(y - alt / 2) - alt / 2 + raio, 0)
        dentro = raio - math.hypot(dx, dy) if dx and dy else min(x, y, lar - x, alt - y)
        if dentro > traco + 1:
            return cheio
        return misturar(fundo, misturar(contorno, cheio, dentro - traco + .5), dentro + .5)
    return pintar(lar, alt, cor)


def anel(lado, grosso, quadro, cor_arco, trilho, fundo):
    raio = (lado - grosso) / 2 - .5
    comeco = 2 * math.pi * quadro / QUADROS

    def cor(x, y):
        x, y = x - lado / 2, y - lado / 2
        base = misturar(fundo, trilho, grosso / 2 - abs(math.hypot(x, y) - raio) + .5)
        a = (math.atan2(y, x) - comeco) % (2 * math.pi)
        tam = math.pi * .6
        if a <= tam:
            d = abs(math.hypot(x, y) - raio)
        else:     # as pontas redondas
            d = min(math.hypot(x - raio * math.cos(g), y - raio * math.sin(g)) for g in (comeco, comeco + tam))
        return misturar(base, cor_arco, grosso / 2 - d + .5)
    return pintar(lado, lado, cor)


class Painel:
    def __init__(self):
        self.r = r = tk.Tk()
        r.withdraw()
        self.escala = ctypes.windll.user32.GetDpiForSystem() / 96 if WIN else 1
        familias = set(tkfont.families(r))
        primeira = lambda *nomes: next((n for n in nomes if n in familias), nomes[-1])  # noqa: E731
        self.f_texto = primeira('Segoe UI Variable Text', 'Segoe UI', 'Helvetica')
        self.f_forte = primeira('Segoe UI Variable Text Semibold', 'Segoe UI Semibold', 'Helvetica')
        self.f_icone = primeira('Segoe Fluent Icons', 'Segoe MDL2 Assets', 'Helvetica')
        self.fontes, self.imagens = {}, {}
        self.cor, self.cor_em = cores_do_windows(), time.monotonic()
        self.entrada = queue.Queue()
        self.estado, self.recebido = {}, time.monotonic()
        self.fim_ate = self.lista_ate = self.limpar_ate = self.aviso_ate = 0
        self.mudou_em = self.armado_em = 0     # o clique repetido no Parar não pode cair no Limpar fila
        self.arraste = None
        self.sobre = self.apertado = None
        self.zonas = {}     # nome: (x0, x1, ação)
        self.feito = self.feito_lista = None
        self.frente = 0     # a janela em que o robô está (para devolver o foco, se o clique na barra o pegar)
        self.direita = None
        try:
            with open(GUARDADO, encoding='utf-8') as a:
                self.direita = float(json.load(a)['direita'])     # a fração da largura: vale na tela do PC e na do acesso remoto
        except Exception:
            pass
        self.barra = self.janela()
        self.lista = self.janela(passa=True)
        t = self.barra.tela
        t.bind('<Motion>', self.passou)
        t.bind('<Leave>', lambda e: self.passou(None))
        t.bind('<ButtonPress-1>', self.apertou)
        t.bind('<B1-Motion>', self.arrastar)
        t.bind('<ButtonRelease-1>', self.soltou)
        threading.Thread(target=self.ouvir, daemon=True).start()
        self.girar()
        self.rodar_anel()

    def px(self, n):
        return int(round(n * self.escala))

    def fonte(self, n, familia=None):
        k = (familia or self.f_texto, n)
        if k not in self.fontes:
            self.fontes[k] = tkfont.Font(self.r, family=k[0], size=-self.px(n))
        return self.fontes[k]

    def janela(self, passa=False):
        j = tk.Toplevel(self.r)
        j.overrideredirect(True)
        j.geometry(LONGE)
        j.attributes('-topmost', True)
        if passa:
            j.attributes('-alpha', 0.98)
        j.tela = tk.Canvas(j, highlightthickness=0, bd=0)
        j.tela.pack(fill='both', expand=True)
        j.update_idletasks()
        j.h = 0
        if WIN:
            u = ctypes.windll.user32
            u.GetAncestor.restype = ctypes.c_void_p
            j.h = u.GetAncestor(ctypes.c_void_p(j.winfo_id()), 2)
            # sem foco (NOACTIVATE), fora do Alt+Tab (TOOLWINDOW); a lista também deixa o clique passar (TRANSPARENT)
            if not passa:
                u.SetWindowTextW(ctypes.c_void_p(j.h), 'nads-barra-do-robo')     # o com_pausa.py acha a barra por este nome
            est = u.GetWindowLongW(ctypes.c_void_p(j.h), -20) | 0x08000000 | 0x80 | (0x80020 if passa else 0)
            u.SetWindowLongW(ctypes.c_void_p(j.h), -20, est)
        self.vestir(j)
        return j

    def vestir(self, j):
        j.tela.configure(bg=self.cor['fundo'])
        if j.h:     # os cantos redondos e a borda fina do Windows 11 (no 10 fica reta)
            b = self.cor['borda']
            for atributo, valor in ((33, 2), (34, int(b[5:7] + b[3:5] + b[1:3], 16))):
                try:
                    ctypes.windll.dwmapi.DwmSetWindowAttribute(ctypes.c_void_p(j.h), atributo, ctypes.byref(ctypes.c_int(valor)), 4)
                except Exception:
                    pass

    def imagem(self, chave, fazer):
        if chave not in self.imagens:
            self.imagens[chave] = fazer()
        return self.imagens[chave]

    def devolver_foco(self):
        if not WIN:
            return
        u = ctypes.windll.user32
        u.GetForegroundWindow.restype = ctypes.c_void_p
        h = u.GetForegroundWindow() or 0
        if h not in (self.barra.h, self.lista.h):
            self.frente = h
        elif self.frente:
            u.SetForegroundWindow(ctypes.c_void_p(self.frente))

    # ---------- os cliques
    def mandar(self, comando):
        try:
            print(json.dumps({'comando': comando}), flush=True)
        except Exception:
            self.r.destroy()

    def pausar(self):
        self.mandar('continuar' if self.estado.get('pausado') else 'pausar')

    def parar(self):
        agora, rodando = time.monotonic(), self.estado.get('rodando')
        if rodando:
            if rodando.get('podeParar'):
                self.mandar('parar')
            else:
                self.aviso_ate = agora + 4
        elif self.estado.get('pausado') and self.estado.get('fila') and agora - self.mudou_em > 1.5:
            if agora < self.limpar_ate:
                if agora - self.armado_em > .6:
                    self.limpar_ate = 0
                    self.mandar('limpar')
            else:
                self.armado_em, self.limpar_ate = agora, agora + 5

    def abrir_lista(self):
        self.lista_ate = 0 if time.monotonic() < self.lista_ate else time.monotonic() + 8

    def zona(self, e):
        return next((n for n, (a, b, _) in self.zonas.items() if e and a <= e.x < b and 0 <= e.y < self.barra.tela.winfo_height()), None)

    def passou(self, e):
        z = self.zona(e)
        if z != self.sobre:
            self.sobre = z
            self.barra.tela.configure(cursor='hand2' if z else '')
            self.desenhar()

    def apertou(self, e):
        self.devolver_foco()
        # vale ao apertar, não ao soltar (08/12/2026): o robô puxava o mouse entre um e outro, e o Pausar não pegava
        self.apertado = self.zona(e)
        if self.apertado:
            self.zonas[self.apertado][2]()
            self.desenhar()
        self.arraste = None if self.apertado else e.x_root - self.barra.winfo_x() - self.barra.winfo_width()

    def arrastar(self, e):
        if self.arraste is not None:
            self.direita = (e.x_root - self.arraste) / max(1, self.lugar()[0])
            self.desenhar()

    def soltou(self, e):
        self.apertado = None
        if self.arraste is not None and self.direita is not None:
            try:
                os.makedirs(os.path.dirname(GUARDADO), exist_ok=True)
                with open(GUARDADO, 'w', encoding='utf-8') as a:
                    json.dump({'direita': self.direita}, a)
            except Exception:
                pass
        self.arraste = None

    # ---------- o lugar: a barra de tarefas embaixo; sem ela (escondida ou de lado), o título da janela, no alto
    def lugar(self):
        """(largura da tela, y, altura, onde a barra acaba à direita)"""
        larg, alt = self.r.winfo_screenwidth(), self.r.winfo_screenheight()
        if WIN:
            u = ctypes.windll.user32
            larg, alt = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
            ret = (ctypes.c_long * 4)()
            u.FindWindowW.restype = u.FindWindowExW.restype = ctypes.c_void_p
            t = u.FindWindowW('Shell_TrayWnd', None)
            if t and u.GetWindowRect(ctypes.c_void_p(t), ret):
                x0, y0, x1, y1 = ret
                if x1 - x0 > larg * .8 and y0 > alt / 2 and alt - y0 >= self.px(24):
                    # o lugar de início é o espaço vazio antes do relógio: no canto esquerdo ela cobria o Iniciar e os ícones
                    rel = u.FindWindowExW(ctypes.c_void_p(t), None, 'TrayNotifyWnd', None)
                    fim = ret[0] if rel and u.GetWindowRect(ctypes.c_void_p(rel), ret) and larg * .5 < ret[0] < larg else larg * .8
                    return larg, y0 + self.px(2), alt - y0 - self.px(4), fim - self.px(12)
            return larg, 0, self.px(28), larg * .7
        return larg, alt - self.px(160), self.px(44), larg * .8

    def por(self, j, x, y, lar, alt):
        g = '%dx%d+%d+%d' % (lar, alt, x, y)
        if getattr(j, 'g', '') != g:
            j.g = g
            j.geometry(g)
        if j.h:   # a barra de tarefas também fica por cima de tudo: volta para a frente dela, sem pegar o foco
            ctypes.windll.user32.SetWindowPos(ctypes.c_void_p(j.h), ctypes.c_void_p(-1), 0, 0, 0, 0, 0x0013)

    def esconder(self, j):
        if getattr(j, 'g', '') != LONGE:
            j.g = LONGE
            j.geometry(LONGE)

    # ---------- o desenho
    def caber(self, texto, fonte, lar):
        t = str(texto or '')
        if fonte.measure(t) <= lar:
            return t
        while t and fonte.measure(t + '…') > lar:
            t = t[:-1]
        return t.rstrip() + '…'

    def botao(self, nome, x, lar, alt, icone, texto, estilo, acao):
        """Um botão do Windows 11. estilo: normal, destaque, perigo, apagado"""
        c, t, sobre = self.cor, self.barra.tela, self.sobre == nome
        h = min(self.px(32), alt - self.px(4))
        cheio, letra, do_icone = {
            'normal': (c['sobre'] if sobre else c['botao'], c['texto'], c['vermelho'] if icone == PARA else c['texto']),
            'destaque': (misturar(c['destaque'], c['fundo'], .1 if sobre else 0), c['no_destaque'], c['no_destaque']),
            'perigo': (c['perigo2'] if sobre else c['perigo'], '#ffffff', '#ffffff'),
            'apagado': (misturar(c['fundo'], c['botao'], .5), c['apagado'], c['apagado']),
        }[estilo]
        contorno = c['contorno'] if estilo in ('normal', 'apagado') else misturar(cheio, '#ffffff', .12)
        img = self.imagem(('b', lar, h, cheio, contorno), lambda: arredondado(lar, h, self.px(4), cheio, contorno, c['fundo'], max(1, self.px(1))))
        t.create_image(x, (alt - h) // 2, image=img, anchor='nw')
        fi, ft = self.fonte(12, self.f_icone), self.fonte(13)
        junto = fi.measure(icone) + self.px(7) + ft.measure(texto)
        x0 = x + (lar - junto) // 2
        t.create_text(x0, alt // 2, text=icone, font=fi, fill=do_icone, anchor='w')
        t.create_text(x0 + fi.measure(icone) + self.px(7), alt // 2, text=texto, font=ft, fill=letra, anchor='w')
        self.zonas[nome] = (x, x + lar, acao)

    def desenhar(self):
        e, agora, c, px = self.estado, time.monotonic(), self.cor, self.px
        rodando, fila, pausado = e.get('rodando'), e.get('fila') or [], bool(e.get('pausado'))
        if not rodando and not fila and not pausado and agora > self.fim_ate:
            self.esconder(self.barra)
            self.esconder(self.lista)
            return
        larg, y, alt, fim = self.lugar()
        relogio = ''
        if rodando:
            parado = rodando.get('parado')
            relogio = tempo(rodando.get('seg', 0) + (0 if parado else agora - self.recebido))
            nome, etapa = rodando.get('nome'), rodando.get('etapa') or 'Começando'
            if pausado:
                nome, etapa = rodando.get('volte') or nome, 'Depois, Continuar' if rodando.get('volte') else 'Pausado aqui' if parado else 'Pausando'
            if agora < self.aviso_ate:
                etapa = 'Este não para no meio'
        elif pausado:
            # pausado porque o Vitor está mexendo no PC (09/12/2026): começa sozinho com 15 s sem mexer, ou no Continuar
            nome, etapa = (list(e.get('aviso') or []) + ['', ''])[:2] if e.get('aviso') else ('Robô pausado', 'Nada roda até continuar')
        elif fila:
            # o Contábil pedindo login (09/12/2026): o robô não digita senha; a barra diz e o pedido espera alguém entrar
            nome, etapa = (list(e.get('aviso') or []) + ['', ''])[:2] if e.get('aviso') else ('Robô', 'Esperando para começar')
        else:
            nome, etapa = 'Robô terminou', 'O PC está livre'
        etapa = str(etapa)[:1].upper() + str(etapa)[1:]
        sinal = 'pausa' if pausado and (not rodando or rodando.get('parado')) else 'anel' if rodando or fila else 'certo'
        if rodando:
            segundo = (PARA, 'Parar', 'normal' if rodando.get('podeParar') else 'apagado')
        elif pausado and fila:
            segundo = (LIXO, 'Confirmar', 'perigo') if agora < self.limpar_ate else (LIXO, 'Limpar fila', 'normal')
        else:
            segundo = (PARA, 'Parar', 'apagado')

        novo = (relogio, nome, etapa, sinal, segundo, len(fila), pausado, alt, self.sobre, id(c))
        if novo != self.feito:
            self.feito = novo
            t = self.barra.tela
            t.delete('all')
            self.zonas = {}
            uma = alt < px(36)
            f_nome, f_etapa, f_rel = self.fonte(12 if uma else 13, self.f_forte), self.fonte(12), self.fonte(14, self.f_forte)
            x, lado, meio = px(14), px(18), alt // 2
            if sinal == 'anel':
                t.create_image(x + lado // 2, meio, tags='anel', image=self.quadro())
            else:
                t.create_text(x + lado // 2, meio, text=PAUSA if sinal == 'pausa' else CERTO, font=self.fonte(16, self.f_icone), fill=c['amarelo' if sinal == 'pausa' else 'verde'])
            x += lado + px(12)
            if relogio:
                lr = f_rel.measure('0' * len(relogio.replace(':', '')) + ':' * relogio.count(':'))
                t.create_text(x, meio, text=relogio, font=f_rel, fill=c['texto'], anchor='w')
                x += lr + px(12)
            lt = px(330 if pausado and rodando and rodando.get('volte') else 170)     # o recado da volta é mais comprido
            if uma:
                t.create_text(x, meio, text=self.caber(nome, f_nome, lt), font=f_nome, fill=c['texto'], anchor='w')
            else:
                t.create_text(x, meio - px(8), text=self.caber(nome, f_nome, lt), font=f_nome, fill=c['texto'], anchor='w')
                t.create_text(x, meio + px(9), text=self.caber(etapa, f_etapa, lt), font=f_etapa, fill=c['fraco'], anchor='w')
            x += lt + px(10)
            if fila:
                txt = '%d na fila' % len(fila)
                lf = self.fonte(12).measure(txt) + px(40)
                self.botao('fila', x, lf, alt, LISTA, txt, 'normal', self.abrir_lista)
                x += lf + px(6)
            self.botao('pausar', x, px(104), alt, TOCA if pausado else PAUSA, 'Continuar' if pausado else 'Pausar', 'destaque' if pausado else 'normal', self.pausar)
            x += px(104 + 6)
            self.botao('parar', x, px(108), alt, *segundo, self.parar)
            self.largura = x + px(108 + 8)
        lar = self.largura
        direita = self.direita * larg if self.direita is not None else fim
        x = int(min(max(0, direita - lar), larg - lar))
        self.por(self.barra, x, y, lar, alt)

        if not fila or agora >= self.lista_ate:
            self.esconder(self.lista)
            return
        linhas = list(fila[:12])
        novo = (tuple(linhas), len(fila), id(c))
        if novo != self.feito_lista:
            self.feito_lista = novo
            t = self.lista.tela
            t.delete('all')
            f = self.fonte(13)
            t.create_text(px(16), px(22), text='Fila do robô', font=self.fonte(14, self.f_forte), fill=c['texto'], anchor='w')
            yy = px(50)
            for i, n in enumerate(linhas):
                t.create_text(px(16), yy, text=str(i + 1), font=f, fill=c['fraco'], anchor='w')
                t.create_text(px(42), yy, text=self.caber(n, f, px(242)), font=f, fill=c['texto'], anchor='w')
                yy += px(26)
            if len(fila) > 12:
                t.create_text(px(42), yy, text='e mais %d' % (len(fila) - 12), font=f, fill=c['fraco'], anchor='w')
                yy += px(26)
            self.alto_da_lista = yy - px(6)
        a = self.alto_da_lista
        self.por(self.lista, min(x, larg - px(300)), y - a - px(12) if y > a else y + alt + px(8), px(300), a)

    # ---------- o anel
    def quadro(self):
        c, n = self.cor, int(time.monotonic() * 24) % QUADROS
        return self.imagem(('a', n, id(c)), lambda: anel(self.px(18), max(2, self.px(2.5)), n, c['destaque'], c['trilho'], c['fundo']))

    def rodar_anel(self):
        try:
            if getattr(self.barra, 'g', LONGE) != LONGE and self.barra.tela.find_withtag('anel'):
                self.barra.tela.itemconfigure('anel', image=self.quadro())
        except tk.TclError:
            return
        self.r.after(50, self.rodar_anel)

    def ouvir(self):
        try:
            for linha in sys.stdin.buffer:
                try:
                    self.entrada.put(json.loads(linha.decode('utf-8')))
                except ValueError:
                    pass
        except Exception:
            pass
        self.entrada.put(None)

    def girar(self):
        agora = time.monotonic()
        try:
            while True:
                novo = self.entrada.get_nowait()
                if novo is None:
                    self.r.destroy()     # o robô saiu (reinício, atualização): a barra sai junto e volta com ele
                    return
                if bool(self.estado.get('rodando')) != bool(novo.get('rodando')) or self.estado.get('pausado') != novo.get('pausado'):
                    self.mudou_em, self.limpar_ate = agora, 0
                if self.estado.get('rodando') and not novo.get('rodando'):
                    self.fim_ate = agora + 5
                self.estado, self.recebido = novo, agora
        except queue.Empty:
            pass
        try:
            if agora - self.cor_em > 10:     # trocou o tema ou a cor de destaque do Windows
                self.cor_em = agora
                c = cores_do_windows()
                if c != self.cor:
                    self.cor, self.feito, self.feito_lista = c, None, None
                    self.imagens.clear()
                    self.vestir(self.barra)
                    self.vestir(self.lista)
            self.devolver_foco()
            self.desenhar()
        except tk.TclError:
            return
        self.r.after(250, self.girar)


if __name__ == '__main__':
    Painel().r.mainloop()
