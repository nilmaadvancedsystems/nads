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
    """Põe o programa de h na frente dos outros do Alterdata como um clique nele na barra de tarefas, SEM minimizar ninguém (Vitor,
    16/12/2026: "não precisa minimizar para o app parar de responder, só clicar um e outro na barra de tarefas"): o outro pode estar
    carregando ou exportando atrás, e minimizado ele escondia as próprias janelas. As janelas dos outros vão para o fundo da pilha, sem
    ativar. Devolve quantas estavam à mostra."""
    import ctypes
    import time
    import win32con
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
                win32gui.SetWindowPos(dona, win32con.HWND_BOTTOM, 0, 0, 0, 0,
                                      win32con.SWP_NOMOVE | win32con.SWP_NOSIZE | win32con.SWP_NOACTIVATE)
        except Exception:
            pass
        return True
    win32gui.EnumWindows(ver, None)
    if feitas:
        (log or (lambda t: print('TELA: ' + t, flush=True)))('passei para a frente de ' + str(len(feitas)) + ' janela(s) de outro programa do Alterdata, sem minimizar')
        trazer_para_frente(h)
        time.sleep(.4)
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
    return ponto_e_do(h, x, y) or tirar_aviso_da_frente(h, x, y)


# O aviso de outro programa por cima de tudo (22/12/2026, a 309): o "Atualização de Aplicativo" do Brother iPrint&Scan, no canto de
# baixo à direita, tapou o Atualizar da Consulta de Movimentos e o pedido parou, com a troca já gravada. Trazer o Contábil para a
# frente não adianta: o aviso é "sempre visível". Ele vai para trás, sem clicar nele e sem fechar (o aviso é do Vitor). Só a janela
# pequena, sempre visível e de outro programa; a do Alterdata, a barra do robô e as do Windows, nunca: a do Windows some sozinha.
AVISO_ESPERA_S = 12


def janela_do_ponto(x, y):
    import win32gui
    try:
        return _raiz(win32gui.WindowFromPoint((int(x), int(y)))) or None
    except Exception:
        return None


def aviso_pequeno(w):
    """A janela é um aviso: sempre visível, pequena (até um sexto da tela) e não é do Alterdata nem a barra do robô (o Python)."""
    import win32gui
    try:
        if not w or not win32gui.GetWindowLong(w, win32con.GWL_EXSTYLE) & win32con.WS_EX_TOPMOST:
            return False
        l, t, r, b = win32gui.GetWindowRect(w)
        tela = win32api.GetSystemMetrics(0) * win32api.GetSystemMetrics(1)
        exe = exe_da_janela(w)
        return (r - l) * (b - t) * 6 <= tela and '\\alterdata\\' not in exe and 'python' not in exe.rsplit('\\', 1)[-1]
    except Exception:
        return False


def tirar_aviso_da_frente(h, x, y, log=None):
    """Tira do ponto o aviso de outro programa (vai para trás) ou espera o do Windows sumir. Devolve se o ponto ficou livre."""
    import time
    import win32gui
    dizer = log or (lambda t: print('TELA: ' + t, flush=True))
    limite, ditas = time.time() + AVISO_ESPERA_S, set()
    while time.time() < limite:
        if ponto_e_do(h, x, y):
            return True
        w = janela_do_ponto(x, y)
        if not aviso_pequeno(w):
            return False
        exe = exe_da_janela(w)
        do_windows = not exe or '\\windows\\' in exe
        if w not in ditas:
            ditas.add(w)
            dizer('o aviso de ' + (exe.rsplit('\\', 1)[-1] or 'outro programa') + ' estava na frente: ' + ('esperando sumir' if do_windows else 'foi para trás, sem fechar'))
        if not do_windows:
            try:
                win32gui.SetWindowPos(w, win32con.HWND_BOTTOM, 0, 0, 0, 0, win32con.SWP_NOMOVE | win32con.SWP_NOSIZE | win32con.SWP_NOACTIVATE)
            except Exception:
                pass
        time.sleep(.4)
    return ponto_e_do(h, x, y)


# ---------------------------------------------------------------- o ESC e o fechar só onde pode (09/12/2026)
# O que aconteceu (09/12/2026, das 15:03 às 15:19 de Brasília): a limpeza depois de um erro (alterdata_limpar.py) mandava fechar
# (WM_CLOSE) toda janela do Alterdata que não fosse exatamente a TfrmPrincipal, e o WPHD é a TfrmPrincipalPhd: o WPHD recebia o
# "fechar" quatro vezes seguidas, perguntava se era para sair (TMessageForm) e ficava na frente do Contábil; todo pedido seguinte
# parava com "a janela TfrmPrincipalPhd está na frente" e, no fim, o Contábil fechou. O Vitor: "de alguma maneira o robô tá
# querendo fechar o Alterdata, pode ser muitos ESCs ou algo do tipo". A regra, para todos os robôs:
#   - ESC e fechar só numa janela do Contábil ou do Fiscal (pelo .exe), e nunca numa janela principal (TfrmPrincipal*, o WPHD
#     inclusive), nem na de login, nem na TApplication;
#   - o ESC pelo teclado só sai com a janela certa na frente; se ela não vier para a frente, não sai ESC nenhum;
#   - a pergunta leva Não/Cancelar/Fechar, nessa ordem; OK só no aviso que não tem Sim.

def _classe(h):
    import win32gui
    try:
        return win32gui.GetClassName(h) or ''
    except Exception:
        return ''


def principal_ou_login(h):
    """A janela não pode levar ESC nem fechar: a principal de qualquer programa do Alterdata (o WPHD é a TfrmPrincipalPhd), a de
    login e a TApplication."""
    c = _classe(h)
    return c.startswith('TfrmPrincipal') or c.startswith('TfrmLogin') or c == 'TApplication'


def do_contabil_ou_fiscal(h):
    """A janela é do Contábil (wcont.exe) ou do Fiscal, com certeza (o .exe lido). O WPHD, o DP e outro programa não são."""
    return do_contabil_certo(h) or do_fiscal(h)


def pode_fechar(h):
    """ESC ou WM_CLOSE nesta janela não fecha o Alterdata: é do Contábil/Fiscal e não é principal, login nem TApplication."""
    import win32gui
    try:
        return bool(h) and win32gui.IsWindow(h) and not principal_ou_login(h) and do_contabil_ou_fiscal(h)
    except Exception:
        return False


def botao_na_ordem(h, rotulos):
    """O primeiro botão visível da janela na ordem dos rótulos (a ordem vale: Não antes de Cancelar antes de OK), ou None."""
    import win32gui
    achou = {}

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c):
                t = (win32gui.GetWindowText(c) or '').replace('&', '').strip().lower()
                achou.setdefault(t, c)
        except Exception:
            pass
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    for r in rotulos:
        c = achou.get(r.replace('&', '').strip().lower())
        if c:
            return c
    return None


def botao_para_nao(h):
    """Na pergunta do Contábil: Não, Cancelar ou Fechar; OK só no aviso sem Sim (um "Deseja sair? OK/Cancelar" leva Cancelar)."""
    b = botao_na_ordem(h, ('Não', 'Nao', 'No', 'Cancelar', 'Cancel', 'Fechar'))
    if b:
        return b
    if botao_na_ordem(h, ('Sim', 'Yes')):
        return None
    return botao_na_ordem(h, ('OK', 'Ok'))


def esc_seguro(h, log=None):
    """Um ESC só na janela h: ela tem de poder fechar (pode_fechar) e estar na frente. Devolve se mandou."""
    import time
    import win32gui
    from pywinauto import keyboard
    diz = log or (lambda t: print('TELA: ' + t, flush=True))
    if not pode_fechar(h):
        diz('não mandei ESC: a janela ' + _classe(h) + ' não é uma janela do Contábil que se fecha')
        return False
    trazer_para_frente(h)
    time.sleep(.2)
    f = win32gui.GetForegroundWindow()
    if f != h and _raiz(f) != h:
        diz('não mandei ESC: a janela da frente é ' + _classe(f) + ', não a ' + _classe(h))
        return False
    keyboard.send_keys('{ESC}')
    return True


def esc_no_menu(menu, log=None):
    """O menu aberto da faixa (TdxBarSubMenuControl) fecha com ESC; só manda com o menu ainda à mostra e a janela da frente do
    Contábil (o menu fica com o teclado). Devolve se mandou."""
    import win32gui
    from pywinauto import keyboard
    diz = log or (lambda t: print('TELA: ' + t, flush=True))
    try:
        if not (win32gui.IsWindow(menu) and win32gui.IsWindowVisible(menu)) or not do_contabil_ou_fiscal(menu):
            return False
        f = win32gui.GetForegroundWindow()
        if not do_contabil_ou_fiscal(f):
            diz('não mandei ESC no menu: a janela da frente é ' + _classe(f) + ', de outro programa')
            return False
    except Exception:
        return False
    keyboard.send_keys('{ESC}')
    return True
