# O Pausar na hora (08/12/2026, Vitor: "botao suspenso de pause nao funciona" e "Usa como regra, pausou, o usuario deve retornar ao
# mesmo campo da mesma tela"). No PC com a barra do robô, todo roteiro roda por aqui:
#
#   python -I com_pausa.py <arquivo da pausa> <roteiro.py> [argumentos do roteiro]
#
# O arquivo da pausa existe = pausado (quem cria e apaga é o alterdata.js, pelos botões da barra). Antes de cada clique, tecla ou
# ordem a uma janela, o roteiro olha o arquivo; pausado, fica parado ali e o relógio dele também para (os prazos não vencem).
# Ao Continuar, volta para a mesma tela e o mesmo campo, e segue de onde estava:
#   - não conseguiu voltar: continua pausado e a barra diz para qual tela voltar (VOLTE);
#   - a pessoa mexeu na tela do robô durante a pausa (fechou, abriu outra, mudou um campo): continua pausado e pede para deixar como
#     estava; o segundo Continuar segue (CONFIRA).
# Com um menu ou uma lista aberta, a pausa espera o próximo passo: eles fecham sozinhos e o clique seguinte cairia em outro lugar.
#
# O mouse em cima da barra segura o robô por um instante, para dar tempo de clicar.
import ctypes
import os
import re
import runpy
import sys
import threading
import time

BARRA = 'nads-barra-do-robo'
ABERTOS = re.compile(r'^#32768$|ComboLBox|Popup|DropDown', re.I)
CAMPOS = re.compile(r'edit|memo|combo', re.I)
# as mensagens que mexem na tela (as de ler o texto passam direto): texto, fechar, comando, menu do sistema, clique, teclas, mouse, lista
MEXEM = {0x000C, 0x0010, 0x0111, 0x0112, 0x00F1, 0x00F5, 0x014E, 0x0186} | set(range(0x0100, 0x0109)) | set(range(0x0201, 0x020F))


class Pausa:
    """A pausa, sem o Windows (api), para dar para testar."""

    def __init__(self, arquivo, api, dizer, relogio=time.monotonic, dormir=time.sleep):
        self.arquivo, self.api, self.dizer, self.relogio, self.dormir = arquivo, api, dizer, relogio, dormir
        self.parado_total, self.parado_desde = 0.0, None     # o relógio do roteiro
        self.foto, self.pendente = None, False     # onde ele estava; pendente: ainda não voltou para lá
        self.mexeu = self.mexeu_nela = False     # a pessoa mexeu em algo; e na própria janela do robô
        self.segurou, self.foto_em = False, 0
        self.trava = threading.RLock()

    def pausado(self):
        return os.path.exists(self.arquivo)

    def vigiar_uma_vez(self):
        """Guarda onde o robô está enquanto ninguém mexe: a janela que ainda abria quando a pessoa pausou também vale."""
        with self.trava:
            agora = self.relogio()
            if not self.pausado():
                if self.parado_desde is not None:
                    self.parado_total, self.parado_desde = self.parado_total + agora - self.parado_desde, None
                return
            if self.parado_desde is None:
                self.parado_desde = agora
                if not self.pendente:
                    self.pendente, self.mexeu, self.mexeu_nela, self.foto = True, False, False, self.api.foto()
                return
            # o clique no próprio Pausar ainda está descendo no começo
            if agora - self.parado_desde > 0.5 and self.api.alguem_mexeu():
                self.mexeu = True
                self.mexeu_nela = self.mexeu_nela or self.api.na_janela(self.foto)
            elif not self.mexeu and agora - self.foto_em > 0.3:
                self.foto = self.api.foto() or self.foto
                self.foto_em = self.relogio()

    def descontar(self):
        """Quanto tempo ficou parado até agora."""
        desde = self.parado_desde
        return self.parado_total + (self.relogio() - desde if desde is not None else 0)

    def portao(self):
        if self.pausado():
            if self.api.menu_aberto():
                return
        elif not self.pendente:
            self.dar_tempo_do_clique()
            return
        # (pausou e continuou antes de o roteiro chegar a um clique: confere a tela do mesmo jeito)
        self.vigiar_uma_vez()
        self.dizer('PAUSA: parado')
        conferido = False
        while True:
            while self.pausado():
                self.vigiar_uma_vez()
                self.dormir(0.05)
            self.vigiar_uma_vez()
            falta = self.api.voltar(self.foto, self.mexeu_nela, conferido)
            if not falta:
                break
            conferido = falta.startswith('CONFIRA')
            self.dizer('PAUSA: ' + falta)
            # o alterdata.js pausa de novo ao ler a linha
            ate = self.relogio() + 10
            while not self.pausado() and self.relogio() < ate:
                self.dormir(0.05)
        with self.trava:
            self.pendente, self.foto = False, None
        self.dizer('PAUSA: segue')

    def dar_tempo_do_clique(self):
        if not self.api.mouse_na_barra():
            self.segurou = False
            return
        if self.segurou:
            return
        self.segurou = True     # uma vez só: o mouse esquecido em cima da barra não deixa o robô lento
        ate = self.relogio() + 3
        while self.relogio() < ate and self.api.mouse_na_barra():
            self.dormir(0.05)
            if self.pausado():
                self.portao()
                return


class Windows:
    def __init__(self):
        from ctypes import wintypes as w
        self.w = w
        self.u = u = ctypes.WinDLL('user32')     # só desta classe: os tipos daqui não mudam os dos roteiros
        self.k = ctypes.WinDLL('kernel32')
        self.PROC = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)

        class GUI(ctypes.Structure):
            _fields_ = [('cbSize', w.DWORD), ('flags', w.DWORD), ('hwndActive', w.HWND), ('hwndFocus', w.HWND), ('hwndCapture', w.HWND),
                        ('hwndMenuOwner', w.HWND), ('hwndMoveSize', w.HWND), ('hwndCaret', w.HWND), ('rcCaret', w.RECT)]

        class LUGAR(ctypes.Structure):
            _fields_ = [('length', w.UINT), ('flags', w.UINT), ('showCmd', w.UINT), ('a', w.POINT), ('b', w.POINT), ('c', w.RECT)]
        self.GUI, self.LUGAR = GUI, LUGAR
        H, L = w.HWND, ctypes.c_ssize_t
        for nome, res, args in (
            ('GetForegroundWindow', H, []), ('GetParent', H, [H]), ('GetAncestor', H, [H, w.UINT]), ('GetLastActivePopup', H, [H]), ('FindWindowW', H, [w.LPCWSTR, w.LPCWSTR]),
            ('GetWindowThreadProcessId', w.DWORD, [H, ctypes.POINTER(w.DWORD)]), ('GetGUIThreadInfo', w.BOOL, [w.DWORD, ctypes.POINTER(GUI)]),
            ('IsWindow', w.BOOL, [H]), ('IsHungAppWindow', w.BOOL, [H]), ('IsWindowVisible', w.BOOL, [H]), ('IsWindowEnabled', w.BOOL, [H]), ('SetForegroundWindow', w.BOOL, [H]), ('SetFocus', H, [H]),
            ('AttachThreadInput', w.BOOL, [w.DWORD, w.DWORD, w.BOOL]), ('GetWindowPlacement', w.BOOL, [H, ctypes.POINTER(LUGAR)]), ('SetWindowPlacement', w.BOOL, [H, ctypes.POINTER(LUGAR)]),
            ('GetClassNameW', ctypes.c_int, [H, w.LPWSTR, ctypes.c_int]), ('GetWindowTextW', ctypes.c_int, [H, w.LPWSTR, ctypes.c_int]),
            ('SendMessageTimeoutW', L, [H, w.UINT, ctypes.c_size_t, ctypes.c_void_p, w.UINT, w.UINT, ctypes.POINTER(ctypes.c_size_t)]),
            ('EnumWindows', w.BOOL, [self.PROC, w.LPARAM]), ('EnumChildWindows', w.BOOL, [H, self.PROC, w.LPARAM]),
            ('GetCursorPos', w.BOOL, [ctypes.POINTER(w.POINT)]), ('SetCursorPos', w.BOOL, [ctypes.c_int, ctypes.c_int]), ('GetWindowRect', w.BOOL, [H, ctypes.POINTER(w.RECT)]),
            ('GetAsyncKeyState', ctypes.c_short, [ctypes.c_int]),
        ):
            f = getattr(u, nome)
            f.restype, f.argtypes = res, args

    def classe(self, h):
        b = ctypes.create_unicode_buffer(256)
        self.u.GetClassNameW(h, b, 256)
        return b.value

    def titulo(self, h):
        b = ctypes.create_unicode_buffer(256)
        self.u.GetWindowTextW(h, b, 256)
        return b.value.strip()

    def texto(self, h):
        """O texto do campo, sem travar se o Alterdata não responde (None)."""
        b, r = ctypes.create_unicode_buffer(2048), ctypes.c_size_t()
        return b.value if self.u.SendMessageTimeoutW(h, 0x000D, 2048, b, 2, 200, ctypes.byref(r)) else None

    def dono(self, h):
        p = self.w.DWORD()
        return self.u.GetWindowThreadProcessId(h, ctypes.byref(p)), p.value

    def foco(self, h):
        g = self.GUI()
        g.cbSize = ctypes.sizeof(g)
        return g.hwndFocus if self.u.GetGUIThreadInfo(self.dono(h)[0], ctypes.byref(g)) else None

    def filhas(self, h):
        l = []
        self.u.EnumChildWindows(h, self.PROC(lambda x, _: l.append(x) or True), 0)
        return l

    def da_mdi(self, h):
        """(o MDIClient, a tela de dentro) em que o campo está."""
        while h:
            pai = self.u.GetParent(h)
            if pai and self.classe(pai).upper() == 'MDICLIENT':
                return pai, h
            h = pai
        return None, None

    def lugar(self, h):
        l = self.LUGAR()
        l.length = ctypes.sizeof(l)
        return l if self.u.GetWindowPlacement(h, ctypes.byref(l)) else None

    def telas_abertas(self, j):
        """As telas de dentro (MDI) e as janelas do mesmo programa."""
        processo, l = self.dono(j)[1], set()
        for c in self.filhas(j):
            pai = self.u.GetParent(c)
            if pai and self.u.IsWindowVisible(c) and self.classe(pai).upper() == 'MDICLIENT':
                l.add(c)
        self.u.EnumWindows(self.PROC(lambda h, _: (self.u.IsWindowVisible(h) and self.dono(h)[1] == processo and l.add(h)) or True), 0)
        return l

    def foto(self):
        j = self.u.GetForegroundWindow()
        if not j or self.titulo(j) == BARRA or self.classe(j) in ('Shell_TrayWnd', 'Progman', 'WorkerW'):
            return None
        f = self.foco(j)
        cliente, tela = self.da_mdi(f)
        p = self.w.POINT()
        self.u.GetCursorPos(ctypes.byref(p))
        campos = {}
        for c in self.filhas(tela or j)[:400]:
            if self.u.IsWindowVisible(c) and CAMPOS.search(self.classe(c)):
                campos[c] = self.texto(c)
                if campos[c] is None:     # o programa está ocupado: não espera campo por campo
                    break
        return dict(janela=j, nome=self.titulo(tela or j) or self.titulo(j) or 'a tela de antes', foco=f, cliente=cliente, tela=tela, telas=self.telas_abertas(j),
                    lugar=self.lugar(j), lugar_tela=self.lugar(tela) if tela else None, campos=campos, mouse=(p.x, p.y))

    def na_janela(self, f):
        j = self.u.GetForegroundWindow()
        return bool(f and j and self.dono(j)[1] == self.dono(f['janela'])[1])

    def voltar(self, f, mexeu_nela, conferido):
        """Volta à mesma tela e ao mesmo campo; '' = voltou; senão, o que a pessoa precisa fazer."""
        if not f:
            return ''
        u, j = self.u, f['janela']
        viva = lambda h: h and u.IsWindow(h) and u.IsWindowVisible(h)  # noqa: E731
        if not viva(j) or (f['tela'] and not viva(f['tela'])):
            # fechou sozinha (o passo do robô terminou com a pausa já dada): o roteiro segue; se foi a pessoa, ela reabre
            return 'CONFIRA: volte para ' + f['nome'] if mexeu_nela and not conferido else ''
        ate = time.monotonic() + 30
        while u.IsHungAppWindow(j) and time.monotonic() < ate:
            time.sleep(0.2)
        if u.IsHungAppWindow(j):
            return 'VOLTE quando o programa responder'
        novas = self.telas_abertas(j) - f['telas']
        if novas and mexeu_nela and not conferido:
            return 'CONFIRA: feche o que abriu e volte para ' + f['nome']
        self.por_no_lugar(j, f['lugar'])
        # abriu um aviso por cima (a janela fica travada): é ele que o roteiro vai tratar
        alvo = j if u.IsWindowEnabled(j) else u.GetLastActivePopup(j) or j
        if not self.na_frente(alvo):
            return 'VOLTE para ' + f['nome']
        # a tela que o próprio robô estava abrindo quando a pessoa pausou: fica nela
        if alvo != j or novas:
            return ''
        eu, dela = self.k.GetCurrentThreadId(), self.dono(j)[0]
        u.AttachThreadInput(eu, dela, True)
        try:
            if f['tela']:
                r = ctypes.c_size_t()
                u.SendMessageTimeoutW(f['cliente'], 0x0222, f['tela'], None, 2, 2000, ctypes.byref(r))
                self.por_no_lugar(f['tela'], f['lugar_tela'])
            if f['foco'] and u.IsWindow(f['foco']) and self.foco(j) != f['foco']:
                u.SetFocus(f['foco'])
                time.sleep(0.1)
        finally:
            u.AttachThreadInput(eu, dela, False)
        if mexeu_nela and not conferido:
            if f['foco'] and self.foco(j) != f['foco']:
                return 'CONFIRA: volte ao campo em ' + f['nome']
            if any(t is not None and (not u.IsWindow(c) or self.texto(c) not in (t, None)) for c, t in f['campos'].items()):
                return 'CONFIRA os campos de ' + f['nome']
        u.SetCursorPos(*f['mouse'])
        return ''

    def na_frente(self, h):
        """Traz a janela para a frente (o Windows só deixa quem está ligado à janela da frente de agora)."""
        u, eu = self.u, self.k.GetCurrentThreadId()
        for _ in range(10):
            da_frente = u.GetForegroundWindow()
            if da_frente == h:
                return True
            outra = self.dono(da_frente)[0] if da_frente and not u.IsHungAppWindow(da_frente) else 0
            preso = bool(outra and outra != eu and u.AttachThreadInput(eu, outra, True))
            try:
                u.SetForegroundWindow(h)
            finally:
                if preso:
                    u.AttachThreadInput(eu, outra, False)
            time.sleep(0.1)
        return u.GetForegroundWindow() == h

    def por_no_lugar(self, h, antes):
        agora = self.lugar(h)
        igual = lambda r: (r.showCmd, r.c.left, r.c.top, r.c.right, r.c.bottom)  # noqa: E731
        if antes and agora and igual(antes) != igual(agora):
            self.u.SetWindowPlacement(h, ctypes.byref(antes))
            time.sleep(0.2)

    def menu_aberto(self):
        j = self.u.GetForegroundWindow()
        processo, achei = self.dono(j)[1], []

        def ver(h, _):
            if self.u.IsWindowVisible(h) and ABERTOS.search(self.classe(h)) and self.dono(h)[1] == processo:
                r = self.w.RECT()
                self.u.GetWindowRect(h, ctypes.byref(r))
                if r.right - r.left > 4 and r.bottom - r.top > 4:
                    achei.append(h)
            return True
        self.u.EnumWindows(self.PROC(ver), 0)
        return bool(achei)

    def alguem_mexeu(self):
        return not self.mouse_na_barra() and any(self.u.GetAsyncKeyState(v) & 0x8000 for v in range(1, 255))

    def mouse_na_barra(self):
        h = self.u.FindWindowW(None, BARRA)
        if not h:
            return False
        p, r = self.w.POINT(), self.w.RECT()
        self.u.GetCursorPos(ctypes.byref(p))
        self.u.GetWindowRect(h, ctypes.byref(r))
        return r.left <= p.x < r.right and r.top <= p.y < r.bottom


def instalar(p):
    """Põe o portão antes de tudo o que mexe na tela e para o relógio do roteiro na pausa."""
    for nome in ('time', 'monotonic', 'perf_counter'):
        setattr(time, nome, (lambda f: lambda: f() - p.descontar())(getattr(time, nome)))

    def com_portao(f, quando=None):
        def nova(*a, **k):
            if quando is None or quando(*a):
                p.portao()
            return f(*a, **k)
        return nova
    import win32gui
    import pywinauto  # noqa: F401
    from pywinauto import keyboard, mouse
    trocas = [(f, com_portao(f)) for f in (mouse._perform_click_input, keyboard.send_keys)]
    for m in list(sys.modules.values()):
        if getattr(m, '__name__', '').startswith('pywinauto'):
            for nome, valor in list(vars(m).items()):
                for velha, nova in trocas:
                    if valor is velha:
                        setattr(m, nome, nova)
    mexe = lambda h, msg, *a: msg in MEXEM  # noqa: E731
    for nome, quando in (('PostMessage', mexe), ('SendMessage', mexe), ('SendMessageTimeout', mexe), ('ShowWindow', None), ('SetForegroundWindow', None)):
        setattr(win32gui, nome, com_portao(getattr(win32gui, nome), quando))


def main():
    arquivo, roteiro = sys.argv[1:3]
    sys.argv = [roteiro] + sys.argv[3:]
    saida = sys.stdout
    saida.reconfigure(encoding='utf-8')
    try:
        dormir = time.sleep
        p = Pausa(arquivo, Windows(), lambda t: print(t, file=saida, flush=True))
        instalar(p)
        sys.modules['com_pausa'] = sys.modules['__main__']
        globals()['PAUSA'] = p

        def vigia():
            while True:
                try:
                    p.vigiar_uma_vez()
                except Exception:
                    pass
                dormir(0.05)
        threading.Thread(target=vigia, daemon=True).start()
    except Exception as e:     # sem a pausa na hora, o roteiro roda como antes
        print('DIAG: sem a pausa na hora: %s' % e, flush=True)
    runpy.run_path(roteiro, run_name='__main__')


if __name__ == '__main__':
    main()
