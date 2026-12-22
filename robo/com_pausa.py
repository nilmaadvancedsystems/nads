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
#
# A pessoa mexendo no PC (09/12/2026, Vitor: "quando eu estiver mexendo, esperar 10s de inatividade para continuar operando, quando
# eu clicar no botao windows barra de tarefas, ele pausar automaticamente"):
#   - o mouse ou o teclado de verdade (não o do robô: o Windows marca o que é injetado) nos últimos 10 s: o roteiro espera parado,
#     com o relógio parado, até 10 s sem ninguém mexer; depois volta à tela e ao campo de antes e segue (ESPERANDO). DESLIGADO no
#     mesmo dia (SEM_MEXER_S = 0: "desativa isso volta como antes"); o código fica para ligar de novo;
#   - o menu Iniciar aberto (o botão Windows da barra de tarefas ou a tecla): pausa de verdade, até o Continuar da barra.
# Os cliques na própria barra do robô não contam como mexer.
import ctypes
import os
import re
import runpy
import sys
import threading
import time

BARRA = 'nads-barra-do-robo'
# quanto tempo sem a pessoa mexer para o robô continuar; 0 = não espera (Vitor, 09/12/2026, no mesmo dia: o robô ficou 26 min
# parado num passo enquanto ele usava o PC; "desativa isso volta como antes"). O menu Iniciar continua pausando.
SEM_MEXER_S = 0
INICIAR = 'PAUSA: Pausado pelo menu Iniciar'
# A pausa quando ele mexe (10/12/2026, o Vitor: "olha eu mexendo e o robô interrompendo, cadê a fila do pause que eu pedi"): o mouse
# ou o teclado de verdade (o que o Windows não marca como injetado; a barra do robô não conta) pausa na hora, no mesmo campo, como o
# menu Iniciar, e só volta no Continuar (o play) da barra. Nada de voltar sozinho. Depois do play, 8 s para ele tirar a mão.
# DESLIGADO no mesmo dia (o Vitor: "eu não interrompo o robô se ele já startar"): o pedido que começou vai até o fim; quem não deixa
# começar com ele mexendo é o alterdata.js (ESPERA_QUEM_MEXE). O código fica para ligar de novo
PAUSA_QUANDO_MEXE = False
MEXENDO = 'PAUSA: Pausado: Vitor mexendo'
FOLGA_DO_PLAY_S = 8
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
        self.esperando_desde, self.onde, self.onde_em = None, None, -1e9     # esperando a pessoa; onde o robô estava no último passo
        self.sem_mexer_s = SEM_MEXER_S
        self.quando_mexe = PAUSA_QUANDO_MEXE
        self.solto_em = self.relogio()     # o começo do roteiro ou o último play: o que ele mexeu antes não conta
        self.trava = threading.RLock()

    def pausado(self):
        return os.path.exists(self.arquivo)

    def sem_a_tela(self):
        """O roteiro soltou a tela (alterdata_vez): ela é do outro pedido, e a pausa não guarda nem devolve lugar nenhum."""
        m = sys.modules.get('alterdata_vez')
        return bool(m and m.SOLTA['sim'])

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
                if not self.pendente and not self.sem_a_tela():
                    self.pendente, self.mexeu, self.mexeu_nela, self.foto = True, False, False, self.api.foto()
                return
            if self.sem_a_tela():
                return
            # o clique no próprio Pausar ainda está descendo no começo
            if agora - self.parado_desde > 0.5 and self.api.alguem_mexeu():
                self.mexeu = True
                self.mexeu_nela = self.mexeu_nela or self.api.na_janela(self.foto)
            elif not self.mexeu and agora - self.foto_em > 0.3:
                self.foto = self.api.foto() or self.foto
                self.foto_em = self.relogio()

    def descontar(self):
        """Quanto tempo ficou parado (pausado ou esperando a pessoa) até agora."""
        desde, esperando = self.parado_desde, self.esperando_desde
        agora = self.relogio()
        return self.parado_total + (agora - desde if desde is not None else 0) + (agora - esperando if esperando is not None else 0)

    def mexendo_agora(self):
        """A pessoa mexeu (mouse ou teclado de verdade) depois do começo do roteiro ou da folga do último play."""
        # 10/12/2026: logo depois do play, enquanto o roteiro volta à tela (pendente), o vigia pausava de novo pelo mouse de antes do play
        if not self.quando_mexe or self.pendente:
            return False
        sem = self.api.sem_mexer()
        if sem >= 1e8:
            return False
        mexeu_em = self.relogio() - sem
        return mexeu_em > self.solto_em + (FOLGA_DO_PLAY_S if self.solto_em_play else 0)

    solto_em_play = False

    def pausar_pelo_iniciar(self):
        """O menu Iniciar aberto pela pessoa, ou o mouse e o teclado dela: pausa de verdade (o alterdata.js também grava a pausa
        ao ler a linha) até o Continuar."""
        if self.pausado() or self.sem_a_tela():
            return False
        mexendo = self.mexendo_agora()
        if not mexendo and not self.api.menu_iniciar():
            return False
        try:
            open(self.arquivo, 'a').close()
        except OSError:
            pass
        with self.trava:
            # volta para onde o robô estava, não para o menu Iniciar
            if not self.pendente:
                self.pendente, self.foto, self.mexeu, self.mexeu_nela = True, self.onde, True, False
        self.dizer(MEXENDO if mexendo else INICIAR)
        return True

    def esperar_quem_mexe(self):
        """A pessoa mexeu nos últimos 10 s: espera parado até 10 s sem mexer e volta ao lugar de antes. True: virou pausa."""
        if self.sem_mexer_s <= 0 or self.api.sem_mexer() >= self.sem_mexer_s:
            return False
        f, nela = self.onde, False
        with self.trava:
            self.esperando_desde = self.relogio()
        self.dizer('PAUSA: esperando')
        try:
            while self.api.sem_mexer() < self.sem_mexer_s and not self.pausado():
                nela = nela or self.api.na_janela(f)
                self.pausar_pelo_iniciar()
                self.dormir(0.1)
        finally:
            with self.trava:
                self.parado_total += self.relogio() - self.esperando_desde
                self.esperando_desde = None
        if not self.pausado():
            falta = self.api.voltar(f, nela, False)
            if not falta:
                self.dizer('PAUSA: segue')
                return False
            self.dizer('PAUSA: ' + falta)     # o alterdata.js pausa ao ler a linha
            try:
                open(self.arquivo, 'a').close()
            except OSError:
                pass
        # vira a pausa de sempre, lembrando onde o robô estava (não onde a pessoa está)
        with self.trava:
            self.pendente, self.foto, self.mexeu, self.mexeu_nela = True, f, True, nela
        return True

    def portao(self):
        if self.sem_a_tela():
            while self.pausado():
                self.vigiar_uma_vez()
                self.dormir(0.05)
            self.vigiar_uma_vez()
            return
        self.pausar_pelo_iniciar()
        if self.pausado():
            if self.api.menu_aberto():
                return
        elif not self.pendente and not self.esperar_quem_mexe():
            self.dar_tempo_do_clique()
            if not self.pausado():
                # onde o robô está, no máximo a cada meio segundo (a foto passa pelas janelas do programa)
                if self.relogio() - self.onde_em > 0.5:
                    self.onde, self.onde_em = self.api.foto(com_campos=False) or self.onde, self.relogio()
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
            # o play: o que ele mexeu até aqui (e nos 8 s seguintes) não pausa de novo
            self.solto_em, self.solto_em_play = self.relogio(), True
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
            ('GetAsyncKeyState', ctypes.c_short, [ctypes.c_int]), ('WindowFromPoint', H, [w.POINT]),
        ):
            f = getattr(u, nome)
            f.restype, f.argtypes = res, args
        for nome, res, args in (('OpenProcess', w.HANDLE, [w.DWORD, w.BOOL, w.DWORD]), ('CloseHandle', w.BOOL, [w.HANDLE]),
                                ('QueryFullProcessImageNameW', w.BOOL, [w.HANDLE, w.DWORD, w.LPWSTR, ctypes.POINTER(w.DWORD)]),
                                ('GetModuleHandleW', w.HMODULE, [w.LPCWSTR])):
            f = getattr(self.k, nome)
            f.restype, f.argtypes = res, args
        # a última vez que a pessoa mexeu (o mouse ou o teclado de verdade), pelo relógio monotonic de verdade (o do roteiro é
        # descontado das pausas)
        self.relogio = time.monotonic
        self.mexeu_em = 0.0
        self.barra_cache = (0, None)

    def vigiar_entrada(self):
        """Os ganchos do mouse e do teclado (WH_MOUSE_LL, WH_KEYBOARD_LL): o que o Windows não marca como injetado é a pessoa."""
        w, u = self.w, self.u
        LRESULT = ctypes.c_ssize_t
        GANCHO = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_int, w.WPARAM, w.LPARAM)

        class MOUSE(ctypes.Structure):
            _fields_ = [('pt', w.POINT), ('mouseData', w.DWORD), ('flags', w.DWORD), ('time', w.DWORD), ('extra', ctypes.c_size_t)]

        class TECLA(ctypes.Structure):
            _fields_ = [('vk', w.DWORD), ('scan', w.DWORD), ('flags', w.DWORD), ('time', w.DWORD), ('extra', ctypes.c_size_t)]
        u.CallNextHookEx.restype, u.CallNextHookEx.argtypes = LRESULT, [w.HHOOK, ctypes.c_int, w.WPARAM, w.LPARAM]
        u.SetWindowsHookExW.restype, u.SetWindowsHookExW.argtypes = w.HHOOK, [ctypes.c_int, GANCHO, w.HINSTANCE, w.DWORD]
        u.GetMessageW.argtypes = [ctypes.POINTER(w.MSG), w.HWND, w.UINT, w.UINT]

        def do_mouse(n, wp, lp):
            try:
                if n == 0:
                    m = ctypes.cast(lp, ctypes.POINTER(MOUSE)).contents
                    if not m.flags & 0x1 and not self.na_barra(m.pt.x, m.pt.y):     # LLMHF_INJECTED: o robô
                        self.mexeu_em = self.relogio()
            except Exception:
                pass
            return u.CallNextHookEx(None, n, wp, lp)

        def do_teclado(n, wp, lp):
            try:
                if n == 0 and not ctypes.cast(lp, ctypes.POINTER(TECLA)).contents.flags & 0x10:     # LLKHF_INJECTED
                    self.mexeu_em = self.relogio()
            except Exception:
                pass
            return u.CallNextHookEx(None, n, wp, lp)

        def laco():
            self._ganchos = (GANCHO(do_mouse), GANCHO(do_teclado))     # guardados: o Windows chama enquanto o processo vive
            mod = self.k.GetModuleHandleW(None)
            if not (u.SetWindowsHookExW(14, self._ganchos[0], mod, 0) and u.SetWindowsHookExW(13, self._ganchos[1], mod, 0)):
                return
            msg = w.MSG()
            while u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                pass
        threading.Thread(target=laco, daemon=True).start()

    def sem_mexer(self):
        """Há quantos segundos a pessoa não mexe (sem os ganchos, nunca mexeu)."""
        return self.relogio() - self.mexeu_em if self.mexeu_em else 1e9

    def na_barra(self, x, y):
        agora = self.relogio()
        if agora - self.barra_cache[0] > 1:     # a barra quase não muda de lugar: o gancho tem de ser rápido
            h, r = self.u.FindWindowW(None, BARRA), self.w.RECT()
            self.barra_cache = (agora, (r.left, r.top, r.right, r.bottom) if h and self.u.GetWindowRect(h, ctypes.byref(r)) else None)
        b = self.barra_cache[1]
        return bool(b and b[0] <= x < b[2] and b[1] <= y < b[3])

    def programa(self, h):
        """O nome do executável da janela (minúsculo)."""
        pr = self.k.OpenProcess(0x1000, False, self.dono(h)[1])     # PROCESS_QUERY_LIMITED_INFORMATION
        if not pr:
            return ''
        try:
            b, n = ctypes.create_unicode_buffer(520), self.w.DWORD(520)
            return os.path.basename(b.value).lower() if self.k.QueryFullProcessImageNameW(pr, 0, b, ctypes.byref(n)) else ''
        finally:
            self.k.CloseHandle(pr)

    def menu_iniciar(self, h=None):
        """O menu Iniciar está aberto na frente (o botão Windows da barra de tarefas ou a tecla)?"""
        h = h or self.u.GetForegroundWindow()
        if not h or self.classe(h) != 'Windows.UI.Core.CoreWindow':
            return False
        return self.programa(h) == 'startmenuexperiencehost.exe' or self.titulo(h) in ('Iniciar', 'Start')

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

    def foto(self, com_campos=True):
        j = self.u.GetForegroundWindow()
        if not j or self.titulo(j) == BARRA or self.classe(j) in ('Shell_TrayWnd', 'Progman', 'WorkerW') or self.menu_iniciar(j):
            return None
        f = self.foco(j)
        cliente, tela = self.da_mdi(f)
        p = self.w.POINT()
        self.u.GetCursorPos(ctypes.byref(p))
        campos = {}
        for c in (self.filhas(tela or j)[:400] if com_campos else []):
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


# A digitação rápida (22/12/2026, o Vitor: "melhora esse delay nos inputs ... que ele digita algo, não que clica"): todo texto que um
# robô digita passa por aqui. O Windows põe as teclas em fila e nenhuma se perde; a pausa entre elas só fazia esperar (só os 60
# Backspaces de limpar uma caixa já passavam de 1 s). A pausa maior que PAUSA_DEVAGAR é de quem tenta de novo devagar: fica como está.
# As teclas de andar e de comando (setas, F7, Insert, Ctrl+C) também ficam como estão.
PAUSA_RAPIDA = 0.005
PAUSA_DEVAGAR = 0.08


def digita_texto(teclas):
    """Se a sequência escreve ou apaga numa caixa (e não só anda ou dá um comando)."""
    t = str(teclas or '')
    if re.search(r'\{(BACKSPACE|BS|BKSP|DEL|DELETE)( \d+)?\}', t, re.I):
        return True
    t = re.sub(r'\{[^{}]*\}', '', t)
    t = re.sub(r'[\^%]\+?.', '', t)      # Ctrl+letra e Alt+letra são comando
    return any(c.isalnum() for c in t)


def digitar_rapido(f):
    def nova(keys, pause=0.05, *a, **k):
        if pause is not None and pause <= PAUSA_DEVAGAR and digita_texto(keys):
            pause = min(pause, PAUSA_RAPIDA)
        return f(keys, pause, *a, **k)
    return nova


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
    trocas = [(mouse._perform_click_input, com_portao(mouse._perform_click_input)),
              (keyboard.send_keys, com_portao(digitar_rapido(keyboard.send_keys)))]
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
        win = Windows()
        p = Pausa(arquivo, win, lambda t: print(t, file=saida, flush=True))
        instalar(p)
        if SEM_MEXER_S > 0 or PAUSA_QUANDO_MEXE:     # os ganchos do mouse e do teclado: a espera e a pausa quando ele mexe
            win.vigiar_entrada()
        sys.modules['com_pausa'] = sys.modules['__main__']
        globals()['PAUSA'] = p

        def vigia():
            while True:
                try:
                    p.vigiar_uma_vez()
                    p.pausar_pelo_iniciar()     # também no meio de uma espera longa do roteiro
                except Exception:
                    pass
                dormir(0.05)
        threading.Thread(target=vigia, daemon=True).start()
    except Exception as e:     # sem a pausa na hora, o roteiro roda como antes
        print('DIAG: sem a pausa na hora: %s' % e, flush=True)
    runpy.run_path(roteiro, run_name='__main__')


if __name__ == '__main__':
    main()
