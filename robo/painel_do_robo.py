# A barra suspensa do robô no PC (07/12/2026, Vitor: "enquanto o robo estiver rodando, tem como deixar um botao suspenso de pausa
# ou de parar ele? com os segundos que ele ta rodando ... onde eu vejo a fila la no pc"). Só aparece com o robô trabalhando, com
# pedido na fila ou pausado.
#
#   Pausar     termina o que está fazendo e segura a fila;
#   Parar      para agora o que está fazendo e segura a fila (o que não pode parar no meio, uma importação, termina);
#   Continuar  a fila volta a andar;  Limpar fila  cancela os que esperam (pede um segundo clique).
#
# Fica EM CIMA DA BARRA DE TAREFAS, e só anda para os lados: o robô clica pela posição na tela e um clique dele cairia nela em
# qualquer outro lugar. Nunca pega o foco (o robô digita na janela da frente), e a lista da fila deixa o clique passar.
#
# Quem manda é o painel-do-robo.js: cada linha que chega é o estado (JSON); cada linha que sai é um comando. Fechou a entrada,
# fecha a barra. Para ver fora do Windows: PAINEL_DEMO=1 python3 painel_do_robo.py
import ctypes
import json
import os
import queue
import sys
import threading
import time

WIN = os.name == 'nt'
DEMO = os.environ.get('PAINEL_DEMO') == '1'
GUARDADO = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~'), 'nads-alterdata', 'painel.json')

if WIN:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass

import tkinter as tk  # noqa: E402

FUNDO, BORDA, TEXTO, FRACO = '#161b22', '#30363d', '#f0f6fc', '#9198a1'
VERDE, AMARELO, VERMELHO, BOTAO = '#3fb950', '#d29922', '#da3633', '#2d333b'
LONGE = '+-20000+-20000'


def tempo(s):
    s = max(0, int(s))
    return '%d:%02d' % (s // 60, s % 60) if s < 3600 else '%d:%02d:%02d' % (s // 3600, s // 60 % 60, s % 60)


def curto(t, n):
    t = str(t or '')
    return t if len(t) <= n else t[:n - 1].rstrip() + '…'


class Painel:
    def __init__(self):
        self.r = r = tk.Tk()
        r.withdraw()
        self.escala = ctypes.windll.user32.GetDpiForSystem() / 96 if WIN else 1
        self.entrada = queue.Queue()
        self.estado, self.recebido = {}, time.monotonic()
        self.fim_ate = self.lista_ate = self.limpar_ate = 0
        self.arraste = None
        self.frente = 0     # a janela em que o robô está (para devolver o foco, se o clique na barra o pegar)
        self.x = None
        try:
            with open(GUARDADO, encoding='utf-8') as a:
                self.x = float(json.load(a)['x'])     # a fração da largura: vale na tela do PC e na do acesso remoto
        except Exception:
            pass
        self.barra = self.janela()
        self.montar()
        self.lista = self.janela(passa=True)
        self.linhas = tk.Label(self.lista.dentro, bg=FUNDO, fg=TEXTO, justify='left', anchor='w', font=self.fonte(12))
        self.linhas.pack(padx=self.px(12), pady=self.px(8))
        threading.Thread(target=self.ouvir, daemon=True).start()
        self.girar()

    def px(self, n):
        return int(round(n * self.escala))

    def fonte(self, n, peso='normal'):
        return ('Segoe UI' if WIN else 'Helvetica', -self.px(n), peso)

    def janela(self, passa=False):
        j = tk.Toplevel(self.r, bg=BORDA)
        j.overrideredirect(True)
        j.geometry(LONGE)
        j.attributes('-topmost', True)
        if passa:
            j.attributes('-alpha', 0.97)
        j.dentro = tk.Frame(j, bg=FUNDO)
        j.dentro.pack(fill='both', expand=True, padx=1, pady=1)
        j.update_idletasks()
        j.h = 0
        if WIN:
            u = ctypes.windll.user32
            u.GetAncestor.restype = ctypes.c_void_p
            j.h = u.GetAncestor(ctypes.c_void_p(j.winfo_id()), 2)
            # sem foco (NOACTIVATE), fora do Alt+Tab (TOOLWINDOW); a lista também deixa o clique passar (TRANSPARENT)
            est = u.GetWindowLongW(ctypes.c_void_p(j.h), -20) | 0x08000000 | 0x80 | (0x80020 if passa else 0)
            u.SetWindowLongW(ctypes.c_void_p(j.h), -20, est)
        return j

    def botao(self, cor, acao):
        b = tk.Label(self.barra.dentro, bg=cor, fg=TEXTO, font=self.fonte(12, 'bold'), padx=self.px(10), cursor='hand2')
        b.bind('<ButtonPress-1>', lambda e: self.devolver_foco())
        b.bind('<ButtonRelease-1>', lambda e: acao() if 0 <= e.x < b.winfo_width() and 0 <= e.y < b.winfo_height() else None)
        return b

    def montar(self):
        f = self.barra.dentro
        self.ponto = tk.Label(f, text='●', bg=FUNDO, fg=VERDE, font=self.fonte(13))
        self.relogio = tk.Label(f, bg=FUNDO, fg=TEXTO, font=self.fonte(15, 'bold'), width=5)
        meio = tk.Frame(f, bg=FUNDO)
        self.nome = tk.Label(meio, bg=FUNDO, fg=TEXTO, font=self.fonte(12, 'bold'), anchor='w', pady=0, bd=0, width=26)
        self.etapa = tk.Label(meio, bg=FUNDO, fg=FRACO, font=self.fonte(11), anchor='w', pady=0, bd=0)
        self.nome.pack(fill='x')
        self.etapa.pack(fill='x')
        self.fila = tk.Label(f, bg=FUNDO, fg=AMARELO, font=self.fonte(12, 'bold'), cursor='hand2', width=9)   # largura fixa: os botões não andam de lugar
        self.fila.bind('<ButtonRelease-1>', lambda e: self.abrir_lista())
        self.b_pausar = self.botao(BOTAO, self.pausar)
        self.b_parar = self.botao(VERMELHO, self.parar)
        self.ponto.pack(side='left', padx=(self.px(10), self.px(5)))
        self.relogio.pack(side='left', padx=(0, self.px(8)))
        meio.pack(side='left', padx=(0, self.px(10)))
        self.fila.pack(side='left', padx=(0, self.px(10)))
        self.b_pausar.pack(side='left', fill='y', pady=self.px(5), padx=(0, self.px(5)))
        self.b_parar.pack(side='left', fill='y', pady=self.px(5), padx=(0, self.px(6)))
        for w in (f, self.ponto, self.relogio, meio, self.nome, self.etapa):
            w.bind('<ButtonPress-1>', lambda e: setattr(self, 'arraste', e.x_root - self.barra.winfo_x()))
            w.bind('<B1-Motion>', self.arrastar)
            w.bind('<ButtonRelease-1>', self.soltar)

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
        rodando = self.estado.get('rodando')
        if rodando:
            if rodando.get('podeParar'):
                self.mandar('parar')
        elif self.estado.get('fila'):
            if time.monotonic() < self.limpar_ate:
                self.limpar_ate = 0
                self.mandar('limpar')
            else:
                self.limpar_ate = time.monotonic() + 4
                self.desenhar()

    def abrir_lista(self):
        self.lista_ate = 0 if time.monotonic() < self.lista_ate else time.monotonic() + 8
        self.desenhar()

    def arrastar(self, e):
        if self.arraste is not None:
            self.x = (e.x_root - self.arraste) / max(1, self.r.winfo_screenwidth())
            self.desenhar()

    def soltar(self, _):
        self.arraste = None
        try:
            os.makedirs(os.path.dirname(GUARDADO), exist_ok=True)
            with open(GUARDADO, 'w', encoding='utf-8') as a:
                json.dump({'x': self.x if self.x is not None else 0}, a)
        except Exception:
            pass

    # ---------- o lugar: a barra de tarefas embaixo; sem ela (escondida ou de lado), o título da janela, no alto
    def lugar(self):
        larg, alt = self.r.winfo_screenwidth(), self.r.winfo_screenheight()
        if WIN:
            u = ctypes.windll.user32
            larg, alt = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
            ret = (ctypes.c_long * 4)()
            u.FindWindowW.restype = ctypes.c_void_p
            t = u.FindWindowW('Shell_TrayWnd', None)
            if t and u.GetWindowRect(ctypes.c_void_p(t), ret):
                x0, y0, x1, y1 = ret
                if x1 - x0 > larg * .8 and y0 > alt / 2 and alt - y0 >= self.px(24):
                    # o lugar de início é o espaço vazio antes do relógio: no canto esquerdo ela cobria o Iniciar e os ícones
                    u.FindWindowExW.restype = ctypes.c_void_p
                    rel = u.FindWindowExW(ctypes.c_void_p(t), None, 'TrayNotifyWnd', None)
                    fim = ret[0] if rel and u.GetWindowRect(ctypes.c_void_p(rel), ret) and larg * .5 < ret[0] < larg else larg * .8
                    return larg, y0 + self.px(2), alt - y0 - self.px(4), (fim - self.px(12) - self.barra.winfo_reqwidth()) / larg
            return larg, 0, self.px(28), 0.4
        return larg, alt - self.px(160), self.px(44), 0.005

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
    def desenhar(self):
        e, agora = self.estado, time.monotonic()
        rodando, fila, pausado = e.get('rodando'), e.get('fila') or [], bool(e.get('pausado'))
        if not rodando and not fila and not pausado and agora > self.fim_ate:
            self.esconder(self.barra)
            self.esconder(self.lista)
            return
        larg, y, alt, padrao = self.lugar()
        if rodando:
            self.relogio.configure(text=tempo(rodando.get('seg', 0) + agora - self.recebido))
            nome, etapa = rodando.get('nome'), 'pausa depois deste' if pausado else rodando.get('etapa') or 'começando'
        elif pausado:
            self.relogio.configure(text='')
            nome, etapa = 'Robô pausado', 'nada roda até Continuar'
        elif fila:
            self.relogio.configure(text='')
            nome, etapa = 'Robô', 'esperando para começar'
        else:
            self.relogio.configure(text='')
            nome, etapa = 'Robô', 'terminou: o PC está livre'
        self.ponto.configure(fg=AMARELO if pausado else VERDE)
        self.nome.configure(text=curto(nome, 26))
        self.etapa.configure(text=curto(etapa, 30))
        if alt < self.px(34):
            self.etapa.pack_forget()
        elif not self.etapa.winfo_manager():
            self.etapa.pack(fill='x')
        self.fila.configure(text='%d na fila' % len(fila) if fila else '')
        self.b_pausar.configure(text='Continuar' if pausado else 'Pausar', bg='#238636' if pausado else BOTAO)
        if rodando:
            pode = rodando.get('podeParar')
            self.b_parar.configure(text='Parar' if pode else 'Não para no meio', bg=VERMELHO if pode else BOTAO, fg=TEXTO if pode else FRACO)
        elif pausado and fila:
            self.b_parar.configure(text='Confirmar?' if agora < self.limpar_ate else 'Limpar fila', bg=VERMELHO, fg=TEXTO)
        mostra = bool(rodando or (pausado and fila))
        if mostra and not self.b_parar.winfo_manager():
            self.b_parar.pack(side='left', fill='y', pady=self.px(5), padx=(0, self.px(6)))
        elif not mostra and self.b_parar.winfo_manager():
            self.b_parar.pack_forget()
        self.barra.update_idletasks()
        lar = self.barra.winfo_reqwidth()
        x = int(min(max(0, (self.x if self.x is not None else padrao) * larg), larg - lar))
        self.por(self.barra, x, y, lar, alt)
        if fila and agora < self.lista_ate:
            linhas = ['%dº  %s' % (i + 1, curto(n, 48)) for i, n in enumerate(fila[:12])]
            if len(fila) > 12:
                linhas.append('e mais %d' % (len(fila) - 12))
            self.linhas.configure(text='\n'.join(linhas))
            self.lista.update_idletasks()
            a = self.lista.winfo_reqheight()
            self.por(self.lista, x, y - a - self.px(6) if y > a else y + alt + self.px(6), self.lista.winfo_reqwidth(), a)
        else:
            self.esconder(self.lista)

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
        try:
            while True:
                novo = self.entrada.get_nowait()
                if novo is None:
                    self.r.destroy()     # o robô saiu (reinício, atualização): a barra sai junto e volta com ele
                    return
                if self.estado.get('rodando') and not novo.get('rodando'):
                    self.fim_ate = time.monotonic() + 5
                self.estado, self.recebido = novo, time.monotonic()
        except queue.Empty:
            pass
        try:
            self.devolver_foco()
            self.desenhar()
        except tk.TclError:
            return
        self.r.after(250, self.girar)


if __name__ == '__main__':
    Painel().r.mainloop()
