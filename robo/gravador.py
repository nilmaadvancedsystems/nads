# O Gravador de rotinas (02/12/2026, Vitor: "tem como montar um app pra dar play e salvar? com interface?"). A janelinha que
# junta o alterdata_ensinar.py e o sci_ensinar.py num app só, para o Vitor ensinar a rotina contábil inteira de uma vez:
#   - o nome da rotina, ▶ Gravar, ⏸ Pausar, ■ Parar e salvar e Descartar (o F12 também para e salva);
#   - grava os cliques e o que foi digitado no Alterdata (Contábil e Fiscal), no SCI e no Excel, cada um com o sistema;
#   - a cada clique, uma foto do pedaço da tela em volta do mouse, com o ponto do clique marcado de vermelho;
#   - a Nota: um texto que ele escreve no meio da gravação ("aqui seleciono só as linhas sem contrapartida") e entra na ordem;
#   - a lista ao vivo do que já foi gravado.
# O arquivo fica em C:\nads\robo\ensino\ensino-<rotina>-<data>.txt (as fotos na pasta ...-fotos ao lado); o robô do PC sobe os
# dois para o banco (robosEnsino) sozinho, e quem escreve os roteiros lê de lá.
#
# O que NÃO grava: nada fora desses programas (a própria janelinha também não), nada numa tela de login e nada digitado num campo
# de senha. Só lê o mouse e o teclado: não clica, não digita e não mexe no robô que está rodando.
#
# Uso: o atalho "Gravador de rotinas" na área de trabalho (o robô do PC cria), ou gravador.cmd, ou: pythonw gravador.py
# Para ver a janela fora do Windows (sem gravar nada): GRAVADOR_DEMO=1 python3 gravador.py
import ctypes
import json
import os
import queue
import re
import sys
import threading
import time
import unicodedata

PASTA_DO_ROTEIRO = os.path.dirname(os.path.abspath(__file__))
DEMO = os.environ.get('GRAVADOR_DEMO') == '1' or os.name != 'nt'
ROBO_INSTALADO = r'C:\nads\robo'
PASTA = os.path.join(ROBO_INSTALADO if os.path.isdir(ROBO_INSTALADO) else PASTA_DO_ROTEIRO, 'ensino')

# no pythonw não existe console: o que os módulos do ensinar escrevem vai para um log na pasta do ensino
if sys.stdout is None or sys.stderr is None:
    os.makedirs(PASTA, exist_ok=True)
    _log = open(os.path.join(PASTA, 'gravador.log'), 'a', encoding='utf-8')
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log

if not DEMO:
    # os pixels de verdade (o PC do Vitor está com 200% de zoom): o mouse, a janela debaixo dele e a foto no mesmo tamanho
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

import tkinter as tk  # noqa: E402
from tkinter import messagebox  # noqa: E402

if not DEMO:
    import ctypes.wintypes as wt  # noqa: E402

    import win32api  # noqa: E402
    import win32con  # noqa: E402
    import win32gui  # noqa: E402
    import win32ui  # noqa: E402
    sys.path.insert(0, PASTA_DO_ROTEIRO)   # o -I tira a pasta do roteiro do caminho
    import alterdata_ensinar as ens_alt  # noqa: E402
    import alterdata_processo as proc  # noqa: E402
    import alterdata_tela  # noqa: E402
    import sci_ensinar as ens_sci  # noqa: E402
    from alterdata_ensinar import KBDLL, MSLL, PROC, VK_F12, WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_LBUTTONDBLCLK, \
        WM_LBUTTONDOWN, WM_RBUTTONDOWN, WM_SYSKEYDOWN, janela_de_cima, kernel32, ler_uia, texto_da_tecla, user32  # noqa: E402

FOTO_L, FOTO_A = 1200, 800          # o pedaço da tela em volta do clique (pixels de verdade)
MAIOR_FOTO = 600 * 1024             # passou disso, a foto vai pela metade (o banco guarda até ~1 MB por documento)


def nome_para_arquivo(nome):
    """"Depreciação 363" → depreciacao-363 (sem acento, minúsculo, com hífens)."""
    s = unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:50] or 'rotina'


# ---------------------------------------------------------------- de qual programa é a janela

def sistema_da_janela(h):
    """'alterdata', 'sci', 'excel' ou None (fora deles: não grava)."""
    try:
        if ens_alt.do_alterdata(h):
            return 'alterdata'
    except Exception:
        pass
    try:
        if ens_sci.do_sci(h):
            return 'sci'
    except Exception:
        pass
    try:
        if os.path.basename(proc.exe_da_janela(h)) == 'excel.exe':
            return 'excel'
    except Exception:
        pass
    return None


def de_login(h, sistema):
    try:
        return ens_sci.de_login(h) if sistema != 'alterdata' else (ens_alt.de_login(h) or ens_sci.de_login(h))
    except Exception:
        return True   # na dúvida, não grava


# ---------------------------------------------------------------- a foto em volta do clique

def recorte(cx, cy):
    """O pedaço da tela em volta de (cx, cy), cru (BGRA), tirado na hora do clique: mostra o que estava debaixo do mouse."""
    vx = win32api.GetSystemMetrics(win32con.SM_XVIRTUALSCREEN)
    vy = win32api.GetSystemMetrics(win32con.SM_YVIRTUALSCREEN)
    vw = win32api.GetSystemMetrics(win32con.SM_CXVIRTUALSCREEN)
    vh = win32api.GetSystemMetrics(win32con.SM_CYVIRTUALSCREEN)
    w, h = min(FOTO_L, vw), min(FOTO_A, vh)
    x = max(vx, min(cx - w // 2, vx + vw - w))
    y = max(vy, min(cy - h // 2, vy + vh - h))
    hdesk = win32gui.GetDesktopWindow()
    hdc = win32gui.GetWindowDC(hdesk)
    dc = win32ui.CreateDCFromHandle(hdc)
    mem = dc.CreateCompatibleDC()
    bmp = win32ui.CreateBitmap()
    bmp.CreateCompatibleBitmap(dc, w, h)
    mem.SelectObject(bmp)
    mem.BitBlt((0, 0), (w, h), dc, (x, y), win32con.SRCCOPY)
    bits = bmp.GetBitmapBits(True)
    mem.DeleteDC()
    dc.DeleteDC()
    win32gui.ReleaseDC(hdesk, hdc)
    win32gui.DeleteObject(bmp.GetHandle())
    return {'w': w, 'h': h, 'bits': bits, 'px': cx - x, 'py': cy - y}


def marcar(r):
    """O anel vermelho no ponto do clique."""
    b = bytearray(r['bits'])
    w, h, px, py = r['w'], r['h'], r['px'], r['py']
    for dy in range(-16, 17):
        for dx in range(-16, 17):
            d2 = dx * dx + dy * dy
            if 144 <= d2 <= 256 or d2 <= 4:
                x, y = px + dx, py + dy
                if 0 <= x < w and 0 <= y < h:
                    i = (y * w + x) * 4
                    b[i:i + 3] = b'\x20\x20\xe0'   # BGR
    return bytes(b)


def metade(w, h, bits):
    nw, nh = w // 2, h // 2
    out = bytearray(nw * nh * 4)
    for y in range(nh):
        linha = bits[(2 * y) * w * 4:(2 * y + 1) * w * 4]
        out[y * nw * 4:(y + 1) * nw * 4] = b''.join(linha[x * 8:x * 8 + 4] for x in range(nw))
    return nw, nh, bytes(out)


def salvar_foto(r, caminho):
    bits = marcar(r)
    png = alterdata_tela._png(r['w'], r['h'], bits)
    if len(png) > MAIOR_FOTO:
        png = alterdata_tela._png(*metade(r['w'], r['h'], bits))
    with open(caminho, 'wb') as f:
        f.write(png)


# ---------------------------------------------------------------- a gravação

class Gravacao:
    """Os ganchos do mouse e do teclado numa linha de execução própria; o trabalhador descreve cada clique e junta as teclas.
    A janela lê `novidades` (o texto de cada passo) para mostrar ao vivo."""

    def __init__(self, nome):
        self.nome = nome.strip()
        self.base = 'ensino-' + nome_para_arquivo(self.nome) + '-' + time.strftime('%Y%m%d-%H%M%S')
        self.pasta_fotos = os.path.join(PASTA, self.base + '-fotos')
        self.eventos = queue.Queue()
        self.novidades = queue.Queue()
        self.parar = threading.Event()        # o F12 ou o botão
        self.pausada = False
        self.saida, self.linhas = [], []
        self.inicio = time.time()
        self.cliques = 0
        self.erro = ''

    # --- os ganchos (rápidos: só põem na fila)
    def ao_mouse(self, n, w, l):
        try:
            if n == 0 and not self.pausada and w in (WM_LBUTTONDOWN, WM_RBUTTONDOWN, WM_LBUTTONDBLCLK):
                m = ctypes.cast(l, ctypes.POINTER(MSLL)).contents
                try:
                    foto = recorte(m.pt.x, m.pt.y)
                except Exception:
                    foto = None
                self.eventos.put(('clique', m.pt.x, m.pt.y, 'direito' if w == WM_RBUTTONDOWN else 'duplo' if w == WM_LBUTTONDBLCLK else '', foto))
        except Exception:
            pass
        return user32.CallNextHookEx(None, n, w, l)

    def ao_teclado(self, n, w, l):
        try:
            if n == 0 and w in (WM_KEYDOWN, WM_SYSKEYDOWN):
                k = ctypes.cast(l, ctypes.POINTER(KBDLL)).contents
                if k.vk == VK_F12:
                    self.parar.set()
                elif not self.pausada:
                    fg = user32.GetForegroundWindow()
                    if not ens_sci.no_campo_de_senha(fg):   # a senha nem entra na fila
                        self.eventos.put(('tecla', int(k.vk), fg))
        except Exception:
            pass
        return user32.CallNextHookEx(None, n, w, l)

    def ouvir(self):
        pm, pk = PROC(self.ao_mouse), PROC(self.ao_teclado)
        mod = kernel32.GetModuleHandleW(None)
        hm = user32.SetWindowsHookExW(WH_MOUSE_LL, pm, mod, 0) or user32.SetWindowsHookExW(WH_MOUSE_LL, pm, None, 0)
        hk = user32.SetWindowsHookExW(WH_KEYBOARD_LL, pk, mod, 0) or user32.SetWindowsHookExW(WH_KEYBOARD_LL, pk, None, 0)
        if not hm or not hk:
            self.erro = 'não consegui ouvir o mouse e o teclado (erro ' + str(ctypes.get_last_error()) + ')'
            self.parar.set()
            return
        msg = wt.MSG()
        user32.PeekMessageW.argtypes = [ctypes.POINTER(wt.MSG), wt.HWND, ctypes.c_uint, ctypes.c_uint, ctypes.c_uint]
        while not self.parar.is_set():
            while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
                user32.TranslateMessage(ctypes.byref(msg))
                user32.DispatchMessageW(ctypes.byref(msg))
            time.sleep(.02)
        user32.UnhookWindowsHookEx(hm)
        user32.UnhookWindowsHookEx(hk)

    # --- o trabalhador (devagar: o UI Automation e a foto)
    def descrever(self, x, y):
        h = user32.WindowFromPoint(wt.POINT(x, y))
        if not h:
            return None
        sistema = sistema_da_janela(h)
        if not sistema or de_login(h, sistema):
            return None
        topo = janela_de_cima(h)
        d = {'sistema': sistema, 'janela': win32gui.GetClassName(topo), 'titulo': (win32gui.GetWindowText(topo) or '')[:60],
             'classe_win32': win32gui.GetClassName(h)}
        try:
            x0, y0, _, _ = win32gui.GetWindowRect(topo)
            d['na_janela'] = [x - x0, y - y0]
        except Exception:
            pass
        if not (user32.GetWindowLongW(h, -16) & 0x20):   # o texto do campo de senha (ES_PASSWORD) não vai para o arquivo
            try:
                d['texto_win32'] = (win32gui.GetWindowText(h) or '')[:60]
            except Exception:
                pass
        d.update(ler_uia(x, y))
        return d

    def anotar(self, texto):
        self.eventos.put(('nota', texto.strip()))

    def trabalhar(self):
        digitando, ultimo = [], [None]

        def soltar_teclas():
            if digitando:
                t = ''.join(digitando)
                self.linhas.append('   digitou: ' + t)
                self.saida.append({'evento': 'digitou', 'texto': t, 'no': ultimo[0]})
                self.novidades.put('      digitou: ' + t)
                digitando.clear()
        while not self.parar.is_set() or not self.eventos.empty():
            try:
                ev = self.eventos.get(timeout=.2)
            except queue.Empty:
                continue
            try:
                if ev[0] == 'nota':
                    soltar_teclas()
                    self.linhas.append('   NOTA: ' + ev[1])
                    self.saida.append({'evento': 'nota', 'texto': ev[1]})
                    self.novidades.put('   ✎ ' + ev[1])
                elif ev[0] == 'clique':
                    soltar_teclas()
                    d = self.descrever(ev[1], ev[2])
                    if not d:
                        continue
                    self.cliques += 1
                    n = self.cliques
                    if ev[4]:
                        try:
                            os.makedirs(self.pasta_fotos, exist_ok=True)
                            nome_foto = '%03d.png' % n
                            salvar_foto(ev[4], os.path.join(self.pasta_fotos, nome_foto))
                            d['foto'] = nome_foto
                        except Exception as e:
                            d['erro_foto'] = type(e).__name__
                    ultimo[0] = d.get('nome') or d.get('classe')
                    linha = (str(n) + '. [' + d['sistema'] + '] clique' + (' ' + ev[3] if ev[3] else '') + ' em ' + (d.get('tipo') or '?')
                             + ' "' + (d.get('nome') or '') + '"' + ' (' + (d.get('classe') or d.get('classe_win32', '')) + ')'
                             + ' na janela ' + d['janela'] + (' "' + d['titulo'] + '"' if d['titulo'] else '')
                             + (' @' + str(d['na_janela'][0]) + ',' + str(d['na_janela'][1]) if 'na_janela' in d else '')
                             + (' · dentro de ' + ' < '.join(d.get('dentro_de', [])) if d.get('dentro_de') else '')
                             + (' · texto "' + d['texto_win32'] + '"' if d.get('texto_win32') else '')
                             + (' · foto ' + d['foto'] if d.get('foto') else '')
                             + (' · ' + d['erro_uia'] if d.get('erro_uia') else ''))
                    self.linhas.append(linha)
                    self.saida.append({'evento': 'clique', 'botao': ev[3] or 'esquerdo', **d})
                    self.novidades.put(str(n) + '. ' + d['sistema'] + ' · ' + (ev[3] + ' ' if ev[3] else '') + '"'
                                       + (d.get('nome') or d.get('texto_win32') or d.get('classe') or '?') + '"'
                                       + (' em ' + d['titulo'] if d['titulo'] else ''))
                else:
                    fg = ev[2]
                    sistema = sistema_da_janela(fg) if fg else None
                    if not sistema or de_login(fg, sistema):
                        continue
                    t = texto_da_tecla(ev[1])
                    if t:
                        digitando.append(t)
            except Exception as e:
                self.novidades.put('   (um passo não saiu: ' + type(e).__name__ + ')')
        soltar_teclas()

    def comecar(self):
        os.makedirs(PASTA, exist_ok=True)
        self.t_trab = threading.Thread(target=self.trabalhar, daemon=True)
        self.t_ouvir = threading.Thread(target=self.ouvir, daemon=True)
        self.t_trab.start()
        self.t_ouvir.start()

    def terminar(self, salvar=True):
        self.parar.set()
        self.t_ouvir.join(timeout=5)
        self.t_trab.join(timeout=30)
        if not salvar:
            return ''
        txt = os.path.join(PASTA, self.base + '.txt')
        with open(txt, 'w', encoding='utf-8') as f:
            f.write('A rotina "' + self.nome + '" ensinada em ' + time.strftime('%d/%m/%Y %H:%M') + ' no '
                    + os.environ.get('COMPUTERNAME', '?') + ' (Gravador de rotinas)\n')
            if os.path.isdir(self.pasta_fotos):
                f.write('fotos: ' + self.base + '-fotos\\ (uma por clique, o ponto do clique em vermelho)\n')
            f.write('\n' + '\n'.join(self.linhas) + '\n\n')
            f.write(json.dumps(self.saida, ensure_ascii=False, indent=1))
        return txt


class GravacaoDeMentira:
    """Só para ver a janela fora do Windows (GRAVADOR_DEMO=1): passos inventados, nada é gravado."""

    def __init__(self, nome):
        self.nome, self.novidades, self.parar, self.pausada, self.cliques, self.erro = nome, queue.Queue(), threading.Event(), False, 0, ''
        self.inicio = time.time()
        self.base = 'ensino-' + nome_para_arquivo(nome) + '-demo'

    def comecar(self):
        def falso():
            for t in ['1. alterdata · "Consultas" em Alterdata Contábil', '2. alterdata · "Lançamentos" em Alterdata Contábil',
                      '3. alterdata · "Empresa" em Consulta de Movimentos', '      digitou: 363{TAB}17004']:
                time.sleep(.3)
                if t[0].isdigit():
                    self.cliques += 1
                self.novidades.put(t)
        threading.Thread(target=falso, daemon=True).start()

    def anotar(self, texto):
        self.novidades.put('   ✎ ' + texto.strip())

    def terminar(self, salvar=True):
        return os.path.join(PASTA, self.base + '.txt') if salvar else ''


# ---------------------------------------------------------------- a janela

COR = {'fundo': '#f6f7f9', 'texto': '#1d2430', 'fraco': '#6b7280', 'verde': '#16a34a', 'vermelho': '#dc2626', 'ambar': '#d97706', 'borda': '#d7dbe2'}


class App:
    def __init__(self):
        self.r = tk.Tk()
        self.r.title('Gravador de rotinas')
        self.r.configure(bg=COR['fundo'])
        self.r.attributes('-topmost', True)
        self.r.minsize(420, 420)
        self.g = None
        f = ('Segoe UI', 10) if os.name == 'nt' else ('Helvetica', 13)
        fb = (f[0], f[1], 'bold')
        self.f, self.fb = f, fb

        topo = tk.Frame(self.r, bg=COR['fundo'])
        topo.pack(fill='x', padx=12, pady=(12, 6))
        tk.Label(topo, text='Nome da rotina', bg=COR['fundo'], fg=COR['fraco'], font=f).pack(anchor='w')
        self.nome = tk.Entry(topo, font=f, relief='solid', bd=1)
        self.nome.pack(fill='x', pady=(2, 0), ipady=3)
        self.nome.focus_set()

        bot = tk.Frame(self.r, bg=COR['fundo'])
        bot.pack(fill='x', padx=12, pady=6)
        self.b_gravar = tk.Button(bot, text='●  Gravar', font=fb, fg='white', bg=COR['vermelho'], activebackground=COR['vermelho'],
                                  activeforeground='white', relief='flat', padx=12, pady=4, command=self.gravar)
        self.b_gravar.pack(side='left')
        self.b_pausar = tk.Button(bot, text='❚❚  Pausar', font=f, relief='flat', padx=10, pady=4, state='disabled', command=self.pausar)
        self.b_pausar.pack(side='left', padx=(6, 0))
        self.b_parar = tk.Button(bot, text='■  Parar e salvar', font=fb, relief='flat', padx=10, pady=4, state='disabled', command=self.parar)
        self.b_parar.pack(side='left', padx=(6, 0))
        self.b_descartar = tk.Button(bot, text='Descartar', font=f, relief='flat', fg=COR['fraco'], padx=8, pady=4, state='disabled',
                                     command=self.descartar)
        self.b_descartar.pack(side='right')

        self.estado = tk.Label(self.r, text='Pronto para gravar. O F12 também para e salva.', bg=COR['fundo'], fg=COR['fraco'], font=f,
                               anchor='w', justify='left')
        self.estado.pack(fill='x', padx=12)

        nota = tk.Frame(self.r, bg=COR['fundo'])
        nota.pack(fill='x', padx=12, pady=(8, 4))
        self.nota = tk.Entry(nota, font=f, relief='solid', bd=1)
        self.nota.pack(side='left', fill='x', expand=True, ipady=3)
        self.nota.bind('<Return>', lambda e: self.anotar())
        self.b_nota = tk.Button(nota, text='✎  Nota', font=f, relief='flat', padx=8, state='disabled', command=self.anotar)
        self.b_nota.pack(side='left', padx=(6, 0))
        tk.Label(self.r, text='A nota explica o passo ("aqui seleciono só as sem contrapartida") e entra na ordem da gravação.',
                 bg=COR['fundo'], fg=COR['fraco'], font=(f[0], f[1] - 1), anchor='w', justify='left', wraplength=520).pack(fill='x', padx=12)

        lista = tk.Frame(self.r, bg=COR['borda'], bd=0)
        lista.pack(fill='both', expand=True, padx=12, pady=8)
        self.passos = tk.Listbox(lista, font=f, relief='flat', bd=0, highlightthickness=0, activestyle='none')
        sb = tk.Scrollbar(lista, command=self.passos.yview)
        self.passos.configure(yscrollcommand=sb.set)
        sb.pack(side='right', fill='y')
        self.passos.pack(side='left', fill='both', expand=True, padx=1, pady=1)

        pe = tk.Frame(self.r, bg=COR['fundo'])
        pe.pack(fill='x', padx=12, pady=(0, 10))
        tk.Label(pe, text='Grava o Alterdata, o SCI e o Excel. Não grava login nem senha.', bg=COR['fundo'], fg=COR['fraco'],
                 font=(f[0], f[1] - 1)).pack(side='left')
        tk.Button(pe, text='Abrir a pasta', font=(f[0], f[1] - 1), relief='flat', fg=COR['fraco'], command=self.abrir_pasta).pack(side='right')

        self.r.protocol('WM_DELETE_WINDOW', self.fechar)
        self.r.geometry('560x560')
        self.r.after(150, self.ciclo)

    def botoes(self, gravando):
        self.b_gravar.configure(state='disabled' if gravando else 'normal')
        for b in (self.b_pausar, self.b_parar, self.b_descartar, self.b_nota):
            b.configure(state='normal' if gravando else 'disabled')
        self.nome.configure(state='disabled' if gravando else 'normal')

    def gravar(self):
        nome = self.nome.get().strip()
        if not nome:
            messagebox.showinfo('Gravador de rotinas', 'Dê um nome para a rotina (ex.: Depreciação 363).', parent=self.r)
            self.nome.focus_set()
            return
        self.passos.delete(0, 'end')
        self.g = (GravacaoDeMentira if DEMO else Gravacao)(nome)
        self.g.comecar()
        self.botoes(True)
        self.b_pausar.configure(text='❚❚  Pausar')

    def pausar(self):
        if not self.g:
            return
        self.g.pausada = not self.g.pausada
        self.b_pausar.configure(text='▶  Continuar' if self.g.pausada else '❚❚  Pausar')

    def anotar(self):
        t = self.nota.get().strip()
        if self.g and t:
            self.g.anotar(t)
            self.nota.delete(0, 'end')

    def parar(self, salvar=True):
        g, self.g = self.g, None
        if not g:
            return
        self.estado.configure(text='Salvando...', fg=COR['fraco'])
        self.r.update_idletasks()
        try:
            txt = g.terminar(salvar)
        except Exception as e:
            txt = ''
            messagebox.showerror('Gravador de rotinas', 'Não salvou: ' + type(e).__name__ + ': ' + str(e)[:200], parent=self.r)
        self.esvaziar(g)
        self.botoes(False)
        if g.erro:
            self.estado.configure(text=g.erro, fg=COR['vermelho'])
        elif salvar and txt:
            self.estado.configure(text='Salvo: ' + str(g.cliques) + ' cliques em ' + os.path.basename(txt)
                                  + '. Sobe sozinho para o nads em até 1 minuto.', fg=COR['verde'])
        else:
            self.estado.configure(text='Descartado. Nada foi salvo.', fg=COR['fraco'])

    def descartar(self):
        if self.g and messagebox.askyesno('Gravador de rotinas', 'Jogar fora esta gravação?', parent=self.r):
            pasta_fotos = getattr(self.g, 'pasta_fotos', '')
            self.parar(salvar=False)
            if pasta_fotos and os.path.isdir(pasta_fotos):
                import shutil
                shutil.rmtree(pasta_fotos, ignore_errors=True)

    def esvaziar(self, g):
        while True:
            try:
                t = g.novidades.get_nowait()
            except queue.Empty:
                return
            self.passos.insert('end', t)
            self.passos.see('end')

    def ciclo(self):
        g = self.g
        if g:
            self.esvaziar(g)
            if g.parar.is_set():           # o F12 (ou o gancho que não ligou)
                self.parar()
            else:
                s = int(time.time() - g.inicio)
                self.estado.configure(text=('⏸ Pausado' if g.pausada else '● Gravando') + '  ·  ' + '%d:%02d' % (s // 60, s % 60)
                                      + '  ·  ' + str(g.cliques) + ' cliques  ·  F12 para e salva',
                                      fg=COR['ambar'] if g.pausada else COR['vermelho'])
        self.r.after(200, self.ciclo)

    def abrir_pasta(self):
        os.makedirs(PASTA, exist_ok=True)
        try:
            os.startfile(PASTA)
        except Exception:
            messagebox.showinfo('Gravador de rotinas', PASTA, parent=self.r)

    def fechar(self):
        if self.g:
            r = messagebox.askyesnocancel('Gravador de rotinas', 'Está gravando. Salvar antes de fechar?', parent=self.r)
            if r is None:
                return
            self.parar(salvar=r)
        self.r.destroy()


if __name__ == '__main__':
    App().r.mainloop()
