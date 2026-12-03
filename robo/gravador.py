# O Gravador de rotinas (02/12/2026, Vitor: "tem como montar um app pra dar play e salvar? com interface?"). A janelinha que
# junta o alterdata_ensinar.py e o sci_ensinar.py num app só, para o Vitor ensinar a rotina contábil inteira de uma vez:
#   - o nome da rotina e ▶ Gravar; gravando, a janela some e fica só a mini barra suspensa (Pausar, Nota, Parar), que o
#     Vitor arrasta para onde quiser; no Parar, a janela volta com o log (02/12/2026: "nao f12, ao gravar, fica um mini menu
#     suspenso, que eu posso clicar em parar e ele volta com a tela e o log");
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
    from alterdata_ensinar import KBDLL, MSLL, PROC, WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_LBUTTONDBLCLK, \
        WM_LBUTTONDOWN, WM_RBUTTONDOWN, WM_SYSKEYDOWN, janela_de_cima, kernel32, ler_uia, texto_da_tecla, user32  # noqa: E402

FOTO_L, FOTO_A = 1200, 800          # o pedaço da tela em volta do clique (pixels de verdade)
MAIOR_FOTO = 600 * 1024             # passou disso, a foto vai pela metade (o banco guarda até ~1 MB por documento)


def nome_para_arquivo(nome):
    """"Depreciação 363" → depreciacao-363 (sem acento, minúsculo, com hífens)."""
    s = unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:50] or 'rotina'


# ---------------------------------------------------------------- de qual programa é a janela

SHELL_DO_WINDOWS = ('explorer.exe', 'shellexperiencehost.exe', 'startmenuexperiencehost.exe', 'searchhost.exe', 'searchapp.exe',
                    'searchui.exe', 'shellhost.exe')


def sistema_da_janela(h):
    """'alterdata', 'sci', 'excel', 'windows' (a barra de tarefas, a área de trabalho e o Iniciar: é por lá que se abre o WPHD e os
    programas, 02/12/2026) ou None (fora deles: não grava)."""
    try:
        if ens_alt.do_alterdata(h):
            return 'alterdata'
    except Exception:
        pass
    # o WPHD e os módulos rodando como administrador: o Windows não diz o programa; o título diz
    try:
        if 'alterdata' in (win32gui.GetWindowText(janela_de_cima(h)) or '').lower():
            return 'alterdata'
    except Exception:
        pass
    try:
        if ens_sci.do_sci(h):
            return 'sci'
    except Exception:
        pass
    try:
        exe = os.path.basename(proc.exe_da_janela(h))
        if exe == 'excel.exe':
            return 'excel'
        if exe in SHELL_DO_WINDOWS:
            return 'windows'
    except Exception:
        pass
    return None


def fora(h):
    """Para o log do clique ignorado: só o programa e a classe da janela (nada do título)."""
    try:
        return (os.path.basename(proc.exe_da_janela(h)) or '(programa sem nome)') + ' · ' + win32gui.GetClassName(janela_de_cima(h))
    except Exception:
        return '?'



def de_login(h, sistema):
    try:
        if sistema == 'windows':
            return False
        # no Alterdata, só a janela de login de verdade (a classe): o título do WPHD tem palavras que o do SCI usa
        return ens_alt.de_login(h) if sistema == 'alterdata' else ens_sci.de_login(h)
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
        # rascunho até o Enviar para o Drive (02/12/2026, Vitor: "quando tiver 100% eu envio para o Drive"): o robô só sobe ensino-*
        self.base = 'rascunho-' + nome_para_arquivo(self.nome) + '-' + time.strftime('%Y%m%d-%H%M%S')
        self.pasta_fotos = os.path.join(PASTA, self.base + '-fotos')
        self.eventos = queue.Queue()
        self.novidades = queue.Queue()
        self.parar = threading.Event()        # o Parar da mini barra (ou o gancho que não ligou)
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
                if not self.pausada:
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
        if not sistema:
            return {'fora': fora(h)}
        if de_login(h, sistema):
            return {'fora': 'tela de login (não gravo)'}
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
                    if 'fora' in d:
                        # o clique ignorado vai no log (o programa e a classe), para quem ensina saber o que ficou de fora
                        self.linhas.append('   (clique ignorado: ' + d['fora'] + ')')
                        self.saida.append({'evento': 'ignorado', 'onde': d['fora']})
                        self.novidades.put('   (fora: ' + d['fora'] + ')')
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
        self.base = 'rascunho-' + nome_para_arquivo(nome) + '-demo'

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

# a janela com a cara do Windows (02/12/2026, Vitor: "uma interface clean que se adapta pelo display" e "parecendo que um app
# nativo do windows"): os controles do próprio Windows (ttk no tema vista), a fonte Segoe UI, o tamanho pela tela e pelo zoom
# do Windows (DPI), e reinicia sozinha quando o robô puxa o código novo (fora da gravação; gravando, espera salvar).
from tkinter import ttk  # noqa: E402

# as cores do Claude no escuro (02/12/2026, Vitor: "troca o icone para o icone do claude, deixa ele com a interface do claude dark")
FUNDO, CARTAO, BORDA, TEXTO, FRACO = '#262624', '#30302e', '#45443f', '#faf9f5', '#a6a39a'
LARANJA, LARANJA_ESCURO = '#d97757', '#c6613f'
VERMELHO, AMBAR, VERDE, CINZA = '#e5484d', '#e0a23a', '#5fb26a', FRACO
ICONE = os.path.join(PASTA_DO_ROTEIRO, 'gravador.ico')
ICONE_PNG = os.path.join(PASTA_DO_ROTEIRO, 'gravador.png')


def barra_escura(janela):
    """A barra de título escura do Windows 10/11 (DWMWA_USE_IMMERSIVE_DARK_MODE)."""
    if os.name != 'nt':
        return
    try:
        janela.update_idletasks()
        h = ctypes.windll.user32.GetParent(janela.winfo_id())
        v = ctypes.c_int(1)
        for attr in (20, 19):
            if ctypes.windll.dwmapi.DwmSetWindowAttribute(h, attr, ctypes.byref(v), ctypes.sizeof(v)) == 0:
                break
    except Exception:
        pass


def por_icone(janela):
    try:
        if os.name == 'nt' and os.path.exists(ICONE):
            janela.iconbitmap(default=ICONE)
        elif os.path.exists(ICONE_PNG):
            janela.iconphoto(True, tk.PhotoImage(file=ICONE_PNG))
    except Exception:
        pass
ARQUIVOS_DO_APP = ['gravador.py', 'alterdata_ensinar.py', 'sci_ensinar.py', 'alterdata_tela.py', 'alterdata_processo.py']


def versao_dos_arquivos():
    v = []
    for n in ARQUIVOS_DO_APP:
        try:
            v.append(os.path.getmtime(os.path.join(PASTA_DO_ROTEIRO, n)))
        except OSError:
            v.append(0)
    return v


class App:
    def __init__(self):
        self.r = tk.Tk()
        r = self.r
        r.title('Gravador de rotinas')
        self.g = None
        self.versao = versao_dos_arquivos()
        self.reiniciar_depois = False

        # o zoom do Windows: 1.0 em 100%, 2.0 em 200%
        try:
            self.s = max(1.0, r.winfo_fpixels('1i') / 96)
        except Exception:
            self.s = 1.0
        px = self.px = lambda n: int(round(n * self.s))

        if os.name == 'nt':
            # o ícone na barra de tarefas é o do Gravador, não o do Python
            try:
                ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('nads.GravadorDeRotinas')
            except Exception:
                pass
        por_icone(r)
        st = ttk.Style(r)
        st.theme_use('clam')   # o único tema do Tk que aceita as cores
        fam = 'Segoe UI' if os.name == 'nt' else 'Helvetica'
        base = 9 if os.name == 'nt' else 13
        semi = fam + (' Semibold' if os.name == 'nt' else '')
        self.fonte = (fam, base)
        bg = FUNDO
        st.configure('.', font=self.fonte, background=FUNDO, foreground=TEXTO, bordercolor=BORDA, darkcolor=FUNDO, lightcolor=FUNDO,
                     troughcolor=FUNDO, focuscolor=LARANJA, selectbackground=LARANJA, selectforeground=TEXTO, insertcolor=TEXTO)
        st.configure('TFrame', background=FUNDO)
        st.configure('TLabel', background=FUNDO, foreground=TEXTO)
        st.configure('Titulo.TLabel', font=('Georgia', base + 6))
        st.configure('Fraco.TLabel', foreground=FRACO)
        st.configure('TButton', background=CARTAO, foreground=TEXTO, bordercolor=BORDA, lightcolor=CARTAO, darkcolor=CARTAO,
                     padding=(px(10), px(4)), relief='flat', focusthickness=0)
        st.map('TButton', background=[('disabled', FUNDO), ('pressed', BORDA), ('active', '#3a3a37')],
               foreground=[('disabled', '#6b6a64')], bordercolor=[('active', '#5a5952')])
        st.configure('Grande.TButton', font=(semi, base + 1), padding=(px(12), px(7)), background=LARANJA, foreground='#ffffff',
                     bordercolor=LARANJA, lightcolor=LARANJA, darkcolor=LARANJA)
        st.map('Grande.TButton', background=[('pressed', LARANJA_ESCURO), ('active', '#e0866a')], bordercolor=[('active', '#e0866a')])
        st.configure('TEntry', fieldbackground=CARTAO, foreground=TEXTO, bordercolor=BORDA, lightcolor=CARTAO, darkcolor=CARTAO,
                     insertcolor=TEXTO, padding=(px(6), px(3)))
        st.map('TEntry', bordercolor=[('focus', LARANJA)], lightcolor=[('focus', LARANJA)], fieldbackground=[('disabled', FUNDO)],
               foreground=[('disabled', FRACO)])
        st.configure('Treeview', background=CARTAO, fieldbackground=CARTAO, foreground=TEXTO, bordercolor=BORDA, lightcolor=CARTAO,
                     darkcolor=CARTAO, rowheight=px(24))
        st.configure('Treeview.Heading', background=FUNDO, foreground=FRACO, bordercolor=BORDA, lightcolor=FUNDO, darkcolor=FUNDO,
                     relief='flat', font=(semi, base))
        st.map('Treeview.Heading', background=[('active', FUNDO)])
        st.configure('Vertical.TScrollbar', background=CARTAO, troughcolor=FUNDO, bordercolor=FUNDO, arrowcolor=FRACO,
                     lightcolor=CARTAO, darkcolor=CARTAO)
        st.configure('TSeparator', background=BORDA)
        r.configure(bg=bg)

        m = ttk.Frame(r, padding=(px(16), px(14), px(16), px(12)))
        m.pack(fill='both', expand=True)
        m.columnconfigure(0, weight=1)

        topo = ttk.Frame(m)
        topo.grid(row=0, column=0, sticky='ew')
        ttk.Label(topo, text='Gravador de rotinas', style='Titulo.TLabel').pack(side='left')
        self.ponto = tk.Label(topo, text='●', fg=FRACO, bg=bg, font=(fam, base + 3))
        self.ponto.pack(side='right')

        ttk.Label(m, text='Nome da rotina').grid(row=1, column=0, sticky='w', pady=(px(12), px(3)))
        self.nome = ttk.Entry(m)
        self.nome.grid(row=2, column=0, sticky='ew', ipady=px(2))
        self.nome.bind('<Return>', lambda e: self.alternar())
        self.nome.focus_set()

        acoes = ttk.Frame(m)
        acoes.grid(row=3, column=0, sticky='ew', pady=(px(10), 0))
        acoes.columnconfigure(0, weight=1)
        self.b_principal = ttk.Button(acoes, text='Gravar', style='Grande.TButton', command=self.alternar)
        self.b_principal.grid(row=0, column=0, sticky='ew')


        self.estado = ttk.Label(m, text='Clique em Gravar e faça a rotina no Alterdata, no SCI ou no Excel.', style='Fraco.TLabel')
        self.estado.grid(row=4, column=0, sticky='ew', pady=(px(8), 0))

        ttk.Separator(m).grid(row=5, column=0, sticky='ew', pady=(px(10), px(8)))

        lista = ttk.Frame(m)
        lista.grid(row=8, column=0, sticky='nsew')
        m.rowconfigure(8, weight=1)
        lista.columnconfigure(0, weight=1)
        lista.rowconfigure(0, weight=1)
        self.passos = ttk.Treeview(lista, columns=('passo',), show='headings', selectmode='none')
        self.passos.heading('passo', text='Passos gravados')
        self.passos.column('passo', stretch=True)
        sb = ttk.Scrollbar(lista, orient='vertical', command=self.passos.yview)
        self.passos.configure(yscrollcommand=sb.set)
        self.passos.grid(row=0, column=0, sticky='nsew')
        sb.grid(row=0, column=1, sticky='ns')

        ras = ttk.Frame(m)
        ras.grid(row=9, column=0, sticky='ew', pady=(px(10), 0))
        ras.columnconfigure(0, weight=1)
        ttk.Label(ras, text='Gravações não enviadas', style='Fraco.TLabel').grid(row=0, column=0, sticky='w')
        self.rascunhos = ttk.Treeview(ras, columns=('g',), show='', height=3, selectmode='browse')
        self.rascunhos.column('g', stretch=True)
        self.rascunhos.grid(row=1, column=0, sticky='ew', pady=(px(3), 0))
        bts = ttk.Frame(ras)
        bts.grid(row=1, column=1, sticky='n', padx=(px(6), 0), pady=(px(3), 0))
        self.b_enviar = ttk.Button(bts, text='Enviar para o Drive', style='Grande.TButton', command=self.enviar)
        self.b_enviar.pack(fill='x')
        ttk.Button(bts, text='Apagar', command=self.apagar_rascunho).pack(fill='x', pady=(px(4), 0))
        self.atualizar_rascunhos()

        pe = ttk.Frame(m)
        pe.grid(row=10, column=0, sticky='ew', pady=(px(10), 0))
        ttk.Label(pe, text='Não grava login nem senha.', style='Fraco.TLabel').pack(side='left')
        ttk.Button(pe, text='Abrir a pasta', command=self.abrir_pasta).pack(side='right')

        # o tamanho pela tela: um terço da largura, dois terços da altura, no canto direito
        sw, sh = r.winfo_screenwidth(), r.winfo_screenheight()
        w = max(px(380), min(px(520), int(sw * 0.3)))
        h = max(px(460), min(px(680), int(sh * 0.68)))
        r.geometry('%dx%d+%d+%d' % (w, h, max(0, sw - w - px(24)), max(0, int(sh * 0.08))))
        r.minsize(px(340), px(400))
        # a janela grande não fica por cima (02/12/2026: o robô digitou o período no nome da rotina); só a mini barra, gravando
        r.protocol('WM_DELETE_WINDOW', self.fechar)
        r.after(200, self.ciclo)
        r.after(5000, self.olhar_atualizacao)
        barra_escura(r)

    # --- os botões
    def mostrar_gravando(self, gravando):
        if gravando:
            self.r.withdraw()
            self.criar_mini()
        else:
            self.fechar_mini()
            self.b_principal.configure(text='Gravar')
            self.ponto.configure(fg=FRACO)
            self.r.deiconify()
            self.r.lift()

    # --- a mini barra suspensa: some a janela, fica só ela, por cima de tudo, arrastável
    def criar_mini(self):
        px, r = self.px, self.r
        mini = self.mini = tk.Toplevel(r)
        mini.overrideredirect(True)
        mini.attributes('-topmost', True)
        try:
            mini.attributes('-alpha', 0.96)
        except Exception:
            pass
        borda = tk.Frame(mini, bg=LARANJA)
        borda.pack(fill='both', expand=True)
        f = ttk.Frame(borda, padding=(px(10), px(6), px(6), px(6)))
        f.pack(fill='both', expand=True, padx=1, pady=1)
        bg = FUNDO
        self.mini_ponto = tk.Label(f, text='●', fg=VERMELHO, bg=bg, font=(self.fonte[0], self.fonte[1] + 3), cursor='fleur')
        self.mini_ponto.pack(side='left')
        self.mini_texto = ttk.Label(f, text='Gravando  0:00', width=16, cursor='fleur')
        self.mini_texto.pack(side='left', padx=(px(4), px(8)))
        self.mini_pausar = ttk.Button(f, text='Pausar', width=9, command=self.pausar)
        self.mini_pausar.pack(side='left')
        ttk.Button(f, text='Nota', width=6, command=self.nota_da_mini).pack(side='left', padx=(px(4), 0))
        ttk.Button(f, text='■ Parar', width=9, command=self.parar).pack(side='left', padx=(px(4), 0))
        # arrastar pelo ponto ou pelo texto
        def pegar(e):
            self._arraste = (e.x_root - mini.winfo_x(), e.y_root - mini.winfo_y())
        def mover(e):
            dx, dy = getattr(self, '_arraste', (0, 0))
            mini.geometry('+%d+%d' % (e.x_root - dx, e.y_root - dy))
        for w in (f, self.mini_ponto, self.mini_texto):
            w.bind('<ButtonPress-1>', pegar)
            w.bind('<B1-Motion>', mover)
        mini.update_idletasks()
        sw = r.winfo_screenwidth()
        mini.geometry('+%d+%d' % ((sw - mini.winfo_reqwidth()) // 2, px(8)))

    def fechar_mini(self):
        m, self.mini = getattr(self, 'mini', None), None
        if m:
            try:
                m.destroy()
            except Exception:
                pass

    def nota_da_mini(self):
        if not self.g:
            return
        from tkinter import simpledialog
        t = simpledialog.askstring('Nota', 'O que este passo faz?', parent=self.mini)
        if t and t.strip() and self.g:
            self.g.anotar(t)

    def alternar(self):
        if self.g:
            self.parar()
        else:
            self.gravar()

    def gravar(self):
        nome = self.nome.get().strip()
        if not nome:
            messagebox.showinfo('Gravador de rotinas', 'Dê um nome para a rotina (ex.: Depreciação 363).', parent=self.r)
            self.nome.focus_set()
            return
        self.passos.delete(*self.passos.get_children())
        self.g = (GravacaoDeMentira if DEMO else Gravacao)(nome)
        self.g.comecar()
        self.mostrar_gravando(True)

    def pausar(self):
        if self.g:
            self.g.pausada = not self.g.pausada
            if getattr(self, 'mini', None):
                self.mini_pausar.configure(text='Continuar' if self.g.pausada else 'Pausar')

    def parar(self, salvar=True):
        g, self.g = self.g, None
        if not g:
            return
        self.estado.configure(text='Salvando...', foreground=CINZA)
        self.r.update_idletasks()
        try:
            txt = g.terminar(salvar)
        except Exception as e:
            txt = ''
            messagebox.showerror('Gravador de rotinas', 'Não salvou: ' + type(e).__name__ + ': ' + str(e)[:200], parent=self.r)
        self.esvaziar(g)
        self.mostrar_gravando(False)
        if g.erro:
            self.estado.configure(text=g.erro, foreground=VERMELHO)
        elif salvar and txt:
            self.estado.configure(text='Salvo no PC: ' + str(g.cliques) + ' cliques. Quando estiver 100%, Enviar para o Drive.', foreground=VERDE)
            self.atualizar_rascunhos()
            self.ponto.configure(fg=VERDE)
        else:
            self.estado.configure(text='Descartado. Nada foi salvo.', foreground=CINZA)
        if self.reiniciar_depois:
            self.r.after(1500, self.reiniciar)

    def esvaziar(self, g):
        ultimo = None
        while True:
            try:
                t = g.novidades.get_nowait()
            except queue.Empty:
                break
            ultimo = self.passos.insert('', 'end', values=(t.strip() if not t.startswith('      ') else '      ' + t.strip(),))
        if ultimo:
            self.passos.see(ultimo)

    def ciclo(self):
        g = self.g
        if g:
            self.esvaziar(g)
            if g.parar.is_set():           # o gancho que não ligou
                self.parar()
            else:
                s = int(time.time() - g.inicio)
                cor = AMBAR if g.pausada else VERMELHO
                self.estado.configure(text=('Pausado' if g.pausada else 'Gravando') + '  ·  %d:%02d  ·  %d cliques'
                                      % (s // 60, s % 60, g.cliques), foreground=cor)
                if getattr(self, 'mini', None):
                    self.mini_texto.configure(text=('Pausado' if g.pausada else 'Gravando') + '  %d:%02d · %d' % (s // 60, s % 60, g.cliques))
                    # o ponto pisca enquanto grava
                    self.mini_ponto.configure(fg=cor if (g.pausada or s % 2 == 0) else '#e8a29a')
        self.r.after(200, self.ciclo)

    # --- a atualização: o robô puxou o código novo, a janela reabre com ele
    def olhar_atualizacao(self):
        if versao_dos_arquivos() != self.versao:
            if self.g:
                if not self.reiniciar_depois:
                    self.reiniciar_depois = True
                    self.estado.configure(text='Chegou uma versão nova: reabro depois de salvar.', foreground=AMBAR)
            else:
                self.reiniciar()
                return
        self.r.after(5000, self.olhar_atualizacao)

    def reiniciar(self):
        if self.g:
            return
        import subprocess
        try:
            time.sleep(1)   # o git pode estar no meio: espera o último arquivo
            subprocess.Popen([sys.executable, '-I', os.path.abspath(__file__)], cwd=PASTA_DO_ROTEIRO,
                             creationflags=getattr(subprocess, 'DETACHED_PROCESS', 0))
        except Exception:
            self.versao = versao_dos_arquivos()
            self.r.after(5000, self.olhar_atualizacao)
            return
        self.r.destroy()

    # --- os rascunhos: o Enviar para o Drive troca rascunho- por ensino- (o texto e a pasta das fotos); o robô do PC sobe em 30 s
    def lista_rascunhos(self):
        try:
            return sorted([n[:-4] for n in os.listdir(PASTA) if n.startswith('rascunho-') and n.endswith('.txt')], reverse=True)
        except OSError:
            return []

    def atualizar_rascunhos(self):
        self.rascunhos.delete(*self.rascunhos.get_children())
        for base in self.lista_rascunhos():
            partes = base[len('rascunho-'):].rsplit('-', 2)
            rotulo = partes[0].replace('-', ' ') + ('  ·  ' + partes[1][6:8] + '/' + partes[1][4:6] + ' ' + partes[2][:2] + ':' + partes[2][2:4] if len(partes) == 3 and len(partes[1]) == 8 else '')
            self.rascunhos.insert('', 'end', iid=base, values=(rotulo,))
        filhos = self.rascunhos.get_children()
        if filhos:
            self.rascunhos.selection_set(filhos[0])
        self.b_enviar.state(['!disabled'] if filhos else ['disabled'])

    def enviar(self):
        sel = self.rascunhos.selection()
        if not sel:
            return
        base = sel[0]
        novo = 'ensino-' + base[len('rascunho-'):]
        try:
            fotos = os.path.join(PASTA, base + '-fotos')
            if os.path.isdir(fotos):
                os.rename(fotos, os.path.join(PASTA, novo + '-fotos'))
            os.rename(os.path.join(PASTA, base + '.txt'), os.path.join(PASTA, novo + '.txt'))
        except OSError as e:
            messagebox.showerror('Gravador de rotinas', 'Não enviei: ' + str(e)[:200], parent=self.r)
            return
        self.estado.configure(text='Enviado: sobe para o nads em 30 s e chega no Drive em até 2 min.', foreground=VERDE)
        self.atualizar_rascunhos()

    def apagar_rascunho(self):
        sel = self.rascunhos.selection()
        if not sel or not messagebox.askyesno('Gravador de rotinas', 'Apagar esta gravação? Ela não foi enviada.', parent=self.r):
            return
        import shutil
        base = sel[0]
        shutil.rmtree(os.path.join(PASTA, base + '-fotos'), ignore_errors=True)
        try:
            os.remove(os.path.join(PASTA, base + '.txt'))
        except OSError:
            pass
        self.atualizar_rascunhos()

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
