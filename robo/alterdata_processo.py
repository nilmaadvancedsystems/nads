# De qual programa do Alterdata é uma janela (16/11/2026, Vitor: o robô passa a puxar as notas no Alterdata Fiscal).
# O Contábil e o Fiscal são programas diferentes, mas montados do mesmo jeito: os dois podem ter uma janela TfrmPrincipal
# e uma TfrmLogin. Sem olhar o programa, o Fiscal aberto no servidor virava "dois Contábil abertos" e o balancete parava.
# Aqui: o caminho do .exe da janela (só pergunta ao Windows; não manda mensagem para a janela, então não trava).
import os

import win32api
import win32con
import win32process

CONTABIL = os.environ.get('ALTERDATA_WCONT', r'C:\Program Files (x86)\Alterdata\Pack\Diamond\Contabil\wcont.exe')
_cache = {}


def exe_do_pid(pid):
    """O caminho do .exe do processo, em minúsculas ('' se o Windows não disser)."""
    if pid in _cache:
        return _cache[pid]
    caminho = ''
    try:
        h = win32api.OpenProcess(0x1000, False, pid)   # PROCESS_QUERY_LIMITED_INFORMATION
        try:
            caminho = win32process.GetModuleFileNameEx(h, 0)
        finally:
            win32api.CloseHandle(h)
    except Exception:
        try:
            h = win32api.OpenProcess(win32con.PROCESS_QUERY_INFORMATION | win32con.PROCESS_VM_READ, False, pid)
            try:
                caminho = win32process.GetModuleFileNameEx(h, 0)
            finally:
                win32api.CloseHandle(h)
        except Exception:
            caminho = ''
    _cache[pid] = (caminho or '').lower()
    return _cache[pid]


def pid_da_janela(h):
    return win32process.GetWindowThreadProcessId(h)[1]


def exe_da_janela(h):
    try:
        return exe_do_pid(pid_da_janela(h))
    except Exception:
        return ''


def do_contabil(h):
    """A janela é do Contábil (o wcont.exe). Sem saber o programa, vale como do Contábil (como era antes)."""
    exe = exe_da_janela(h)
    return not exe or os.path.basename(exe) == os.path.basename(CONTABIL).lower()


def do_contabil_certo(h):
    """A janela é do Contábil, com certeza (o programa lido é o wcont.exe). Para as mensagens: uma janela de outro programa (ou
    de um programa que o Windows não deixa ler) não é pergunta do Contábil (18/11/2026: uma janela vazia de outro programa no PC
    do Vitor parava o Importar no Alterdata com "o Alterdata mostrou uma mensagem: ")."""
    exe = exe_da_janela(h)
    return bool(exe) and os.path.basename(exe) == os.path.basename(CONTABIL).lower()


def do_fiscal(h):
    """A janela é de um programa do Alterdata cuja pasta ou nome fala de fiscal (Pack\\Diamond\\Fiscal…, wfiscal.exe…)."""
    exe = exe_da_janela(h)
    if '\\alterdata\\' not in exe or os.path.basename(exe) == os.path.basename(CONTABIL).lower():
        return False
    return 'fisc' in exe.split('\\alterdata\\', 1)[1]


# ---------------------------------------------------------------- a janela da frente (03/12/2026)
# Os robôs do Contábil, do Fiscal e do DP dividem a mesma tela. Um programa do Alterdata por cima do outro fazia os cliques caírem
# na janela errada e o que se digitava ir para outro lugar (o Contábil por cima do Fiscal: as datas das Entradas da 237 não
# pegaram e as notas saíram só até 29/08; o DP por cima do Contábil: a empresa virou "30112"). Uma regra só, para todos os robôs:
# antes de mexer, os outros programas do Alterdata saem da frente (minimizados, continuam abertos) e a janela vem para a frente
# de um jeito que o Windows aceita; antes de cada clique, o ponto tem de ser do programa certo.

def _raiz(h):
    import ctypes
    try:
        return ctypes.windll.user32.GetAncestor(h, 2) or h   # GA_ROOT
    except Exception:
        return h


def trazer_para_frente(h):
    """Restaura (se minimizada) e põe a janela na frente. O SetForegroundWindow sozinho o Windows recusa quando outro programa
    está na frente; ligado ao fio da janela da frente (AttachThreadInput), ele aceita. Devolve se ficou na frente."""
    import ctypes
    import time
    import win32gui
    u = ctypes.windll.user32
    try:
        if win32gui.IsIconic(h):
            win32gui.ShowWindow(h, win32con.SW_RESTORE)
        frente = u.GetForegroundWindow()
        meu = ctypes.windll.kernel32.GetCurrentThreadId()
        dele = u.GetWindowThreadProcessId(frente, None) if frente else 0
        ligado = bool(dele and dele != meu and u.AttachThreadInput(meu, dele, True))
        try:
            u.BringWindowToTop(h)
            u.SetForegroundWindow(h)
        finally:
            if ligado:
                u.AttachThreadInput(meu, dele, False)
    except Exception:
        pass
    time.sleep(.3)
    try:
        f = win32gui.GetForegroundWindow()
        return bool(f) and pid_da_janela(f) == pid_da_janela(h)
    except Exception:
        return False


def tirar_outros_da_frente(h, log=None):
    """Minimiza as janelas dos OUTROS programas do Alterdata (Contábil, Fiscal, DP; o WPHD fica) que estejam à mostra. Devolve
    quantas minimizou."""
    import ctypes
    import time
    import win32gui
    meu = pid_da_janela(h)
    feitas = set()

    def ver(w, _):
        try:
            if not win32gui.IsWindowVisible(w) or win32gui.IsIconic(w):
                return True
            c = win32gui.GetClassName(w)
            if not c.startswith('Tfrm') or c == 'TfrmPrincipalPhd' or pid_da_janela(w) == meu:
                return True
            if '\\alterdata\\' not in exe_da_janela(w):
                return True
            dona = ctypes.windll.user32.GetAncestor(w, 3) or w   # GA_ROOTOWNER
            if dona not in feitas:
                feitas.add(dona)
                win32gui.ShowWindow(dona, win32con.SW_MINIMIZE)
        except Exception:
            pass
        return True
    win32gui.EnumWindows(ver, None)
    if feitas:
        (log or (lambda t: print('TELA: ' + t, flush=True)))('minimizei ' + str(len(feitas)) + ' janela(s) de outro programa do Alterdata que estava(m) na frente')
        time.sleep(.6)
    return len(feitas)


def texto_da_caixa(hd, serve):
    """O texto de uma caixa do DevExpress (ou da de dentro) pelo WM_GETTEXT, que lê caixa de outro programa (o UI Automation e o
    GetWindowText voltam vazios). serve(texto) diz se é o que se procura; '' sem leitura."""
    import ctypes
    import win32gui

    def ler(h):
        try:
            n = win32gui.SendMessage(h, win32con.WM_GETTEXTLENGTH, 0, 0)
            buf = ctypes.create_unicode_buffer(n + 1)
            ctypes.windll.user32.SendMessageW(h, win32con.WM_GETTEXT, n + 1, buf)
            return (buf.value or '').strip()
        except Exception:
            return ''
    if not hd:
        return ''
    todos = [hd]
    try:
        win32gui.EnumChildWindows(hd, lambda x, _: todos.append(x) or True, None)
    except Exception:
        pass
    return next((t for t in map(ler, todos) if serve(t)), '')


# ---------------------------------------------------------------- o programa minimizado (07/12/2026)
# O Contábil e o Fiscal minimizados (pela pessoa ou pelo tirar_outros_da_frente) escondem todas as janelas: só a TApplication fica,
# recolhida. O robô não via a TfrmPrincipal e dizia "fechado" com o programa aberto, e o pedido ficava parado na fila.

def minimizados(eh):
    """As TApplication recolhidas dos programas que eh(janela) aceita, com a principal (escondida) e sem tela de login: [(app, pid)]."""
    import win32gui
    apps, classes = [], {}

    def ver(w, _):
        try:
            c, pid = win32gui.GetClassName(w), pid_da_janela(w)
            classes.setdefault(pid, set()).add(c)
            if c == 'TApplication' and win32gui.IsWindowVisible(w) and win32gui.IsIconic(w) and eh(w):
                apps.append((w, pid))
        except Exception:
            pass
        return True
    win32gui.EnumWindows(ver, None)
    return [(w, pid) for w, pid in apps if 'TfrmPrincipal' in classes[pid] and not any(c.startswith('TfrmLogin') for c in classes[pid])]


def _principal_a_mostra(eh):
    import win32gui
    r = []

    def ver(w, _):
        try:
            if win32gui.GetClassName(w) == 'TfrmPrincipal' and win32gui.IsWindowVisible(w) and eh(w):
                r.append(w)
        except Exception:
            pass
        return True
    win32gui.EnumWindows(ver, None)
    return bool(r)


def restaurar(eh):
    """O programa está aberto, só que minimizado: traz de volta (o mesmo que clicar nele na barra do Windows). Devolve se trouxe."""
    import time
    import win32gui
    if _principal_a_mostra(eh):
        return False
    for w, _ in minimizados(eh):
        win32gui.PostMessage(w, win32con.WM_SYSCOMMAND, win32con.SC_RESTORE, 0)
        limite = time.time() + 8
        while time.time() < limite:
            if _principal_a_mostra(eh):
                time.sleep(.8)
                print('TELA: o programa estava minimizado; trouxe de volta', flush=True)
                return True
            time.sleep(.2)
    return False


def ponto_e_do(h, x, y):
    """O ponto (x, y) da tela é de uma janela do mesmo programa que h (o clique vai cair nele)."""
    import win32gui
    try:
        w = win32gui.WindowFromPoint((int(x), int(y)))
        return bool(w) and pid_da_janela(_raiz(w)) == pid_da_janela(h)
    except Exception:
        return True


def garantir_ponto(h, x, y):
    """Antes de clicar: o ponto tem de ser do programa de h. Não é: os outros programas saem da frente e h vem para a frente;
    devolve se ficou livre (quem chama decide parar)."""
    if ponto_e_do(h, x, y):
        return True
    tirar_outros_da_frente(h)
    trazer_para_frente(h)
    return ponto_e_do(h, x, y)
