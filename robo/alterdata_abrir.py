# Abrir um programa do Alterdata pelo WPHD (02/12/2026, o "Abrir alguma aplicação do Alterdata" que o Vitor gravou: "se tiver o
# departamento pessoal aberto, já vai direto. Se caso não tiver, vai lá no sistema do WPHD ... e abre"; "replica nas outras
# aplicações"). O caminho gravado: na janela do WPHD (TfrmPrincipalPhd), aba Sistemas, o botão do programa (TcxButton com o nome,
# ex.: "Departamento Pessoal"); abre o programa e, às vezes, a janela "Guia" (TfrmAvaGuiaImpl): "Ver depois".
#
# Uso como módulo:  import alterdata_abrir; h = alterdata_abrir.garantir('dp')   → a janela principal do programa (ou levanta Falha)
# Uso solto:        python alterdata_abrir.py dp      → escreve RESULTADO: {"ok": true, "janela": "..."}
#                   python alterdata_abrir.py wphd    → só abre o WPHD e entra nele
#                   python alterdata_abrir.py fechar  → encerra o Contábil, o Fiscal, o DP e o WPHD (só a pedido)
#                   python alterdata_abrir.py reiniciar-contabil → encerra só o Contábil e abre de novo pelo WPHD (só a pedido)
#
# Do zero (23/12/2026, Vitor: "queria que vc abrisse a aplicacao wphd no windows e logasse se necessario"; "fechar os apps do
# alterdata pelo gerenciador de tarefas"): com o WPHD fechado, abre o WPHD pelo atalho (ou pelo .exe da pasta do Alterdata).
# A tela de login: só com a credencial nads-alterdata-robo do Windows, pelo alterdata_login.py (a senha não passa por aqui), uma
# tentativa. Sem a credencial, ou com ela já recusada uma vez, para e diz.
import glob
import json
import os
import subprocess
import sys
import threading
import time

import win32con
import win32gui
from pywinauto import mouse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_processo as proc  # noqa: E402

# o programa: o nome do botão no WPHD, o começo do .exe e um pedaço do título da janela principal
PROGRAMAS = {
    'dp': ('Departamento Pessoal', ('wdp',), ('departamento pessoal',)),
    'contabil': ('Contábil', ('wcont',), ('contábil', 'contabil')),
    'fiscal': ('Fiscal', ('wfiscal',), ('fiscal',)),
}


# o que o "fechar" encerra: só estes programas, da pasta do Alterdata e da sessão do robô (nada de serviço, banco ou atualizador)
# o WPHD é o AlterdataPack.exe, da pasta ALTERDATAPACK (visto no PC do Vitor em 23/12/2026)
WPHD = ('alterdatapack', 'wphd')
FECHAVEIS = ('wcont', 'wfiscal', 'wdp') + WPHD
CARREGANDO = 600     # o máximo, em segundos, que o programa já rodando tem para mostrar a janela (o Fiscal levou uns 5 min em 23/12/2026)
NAO_SAO = ('unins', 'atualiz', 'update', 'setup', 'instal', 'config', 'suporte', 'registr', 'servi', 'service')
ES_PASSWORD = 0x20
COMANDO_DA_SENHA = 'cmdkey /generic:nads-alterdata-robo /user:USUARIO /pass'


class Falha(Exception):
    """login: parou na tela de login (sem credencial, ou recusada)."""

    def __init__(self, texto, login=False):
        super().__init__(texto)
        self.login = login


def _topo():
    r = []
    win32gui.EnumWindows(lambda h, _: r.append(h) if win32gui.IsWindowVisible(h) else None, None)
    return r


def _texto(h):
    try:
        return win32gui.GetWindowText(h) or ''
    except Exception:
        return ''


def _classe(h):
    try:
        return win32gui.GetClassName(h) or ''
    except Exception:
        return ''


def principal_do(prog):
    """A janela principal do programa já aberta (pelo .exe; sem ler o .exe, pelo título), ou None."""
    _, exes, titulos = PROGRAMAS[prog]
    for h in _topo():
        c = _classe(h)
        if not c.startswith('TfrmPrincipal') or c == 'TfrmPrincipalPhd':
            continue
        exe = os.path.basename(proc.exe_da_janela(h))
        t = _texto(h).lower()
        if exe and exe.startswith(exes):
            return h
        if not exe and 'alterdata' in t and any(x in t for x in titulos):
            return h
    return None


def _wphd():
    for h in _topo():
        if _classe(h) == 'TfrmPrincipalPhd':
            return h
    return None


def _filhos(h):
    r = []

    def ver(c, _):
        r.append(c)
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    return r


def _clicar_janela(c):
    """Clica no meio do controle, só se ele estiver à vista: com outra janela por cima, não clica e devolve False (23/12/2026: o
    clique do DP caiu no Contábil, que tinha ficado na frente do WPHD)."""
    x0, y0, x1, y1 = win32gui.GetWindowRect(c)
    x, y = (x0 + x1) // 2, (y0 + y1) // 2
    ali = win32gui.WindowFromPoint((x, y))
    # a janela de cima tem de ser a mesma (não só o programa: o Guia atrás da principal do Fiscal é do mesmo programa)
    if not ali or win32gui.GetAncestor(ali, 2) != win32gui.GetAncestor(c, 2):     # GA_ROOT
        return False
    mouse.click(coords=(x, y))
    return True


def _botao(h, texto):
    alvo = texto.lower()
    for c in _filhos(h):
        if _classe(c) == 'TcxButton' and win32gui.IsWindowVisible(c) and _texto(c).replace('&', '').strip().lower() == alvo:
            return c
    return None


def _subir(h):
    """Põe a janela por cima das outras, também das do mesmo programa."""
    proc.trazer_para_frente(h)
    try:
        sem_mexer = win32con.SWP_NOMOVE | win32con.SWP_NOSIZE
        win32gui.SetWindowPos(h, win32con.HWND_TOP, 0, 0, 0, 0, sem_mexer)
        time.sleep(.3)
    except Exception:
        return False
    return True


def _guia_ver_depois():
    """A janela "Guia" que o Alterdata mostra ao abrir um programa: "Ver depois" (o caminho gravado)."""
    for h in _topo():
        if _classe(h) == 'TfrmAvaGuiaImpl':
            b = _botao(h, 'Ver depois')
            if not b:
                continue
            # o Guia pode ficar atrás da janela do programa (o Fiscal, 23/12/2026): vem para a frente antes do clique
            if _clicar_janela(b) or (_subir(h) and _clicar_janela(b)):
                time.sleep(.6)
                return True
    return False


# ---------- os programas rodando (23/12/2026) ----------
def eh_do_alterdata(caminho, comecos):
    """O .exe (caminho inteiro) é um dos programas (pelo começo do nome), da pasta do Alterdata, e não um ajudante dele."""
    c = str(caminho or '').replace('/', '\\').lower()
    n = c.rsplit('\\', 1)[-1]
    return '\\alterdata\\' in c and n.endswith('.exe') and n.startswith(tuple(comecos)) and not any(x in n for x in NAO_SAO)


def rodando(comecos=FECHAVEIS):
    """Os programas do Alterdata desta sessão do Windows: [(pid, caminho do .exe)]."""
    import win32process
    import win32ts
    minha = win32ts.ProcessIdToSessionId(os.getpid())
    proc._cache.clear()     # o número de um processo que saiu pode ser de outro agora
    r = []
    for pid in win32process.EnumProcesses():
        if not pid:
            continue
        try:
            if win32ts.ProcessIdToSessionId(pid) != minha:
                continue
        except Exception:
            continue
        exe = proc.exe_do_pid(pid)
        if eh_do_alterdata(exe, comecos):
            r.append((pid, exe))
    return r


def fechar(log=print, prazo=20, comecos=FECHAVEIS):
    """Encerra os programas do Alterdata, como o "Finalizar tarefa" do Gerenciador de Tarefas, um por um, pelo número do processo.
    O WPHD por último. Devolve os nomes do que fechou; o que não saiu vira Falha. comecos: quais (o normal é os quatro)."""
    alvos = sorted(rodando(comecos), key=lambda t: os.path.basename(t[1]).lower().startswith(WPHD))
    if not alvos:
        log('PASSO: não havia programa do Alterdata aberto')
        return []
    respostas = {}
    for pid, exe in alvos:
        nome = os.path.basename(exe)
        log('PASSO: fechando o ' + nome)
        r = subprocess.run(['taskkill', '/F', '/PID', str(pid)], capture_output=True, timeout=30, creationflags=0x08000000)
        if r.returncode:
            respostas[pid] = (r.stderr or r.stdout or b'').decode('cp850', 'replace').strip()[:120]
    limite = time.time() + prazo
    while time.time() < limite and rodando(comecos):
        time.sleep(.5)
    sobrou = rodando(comecos)
    saiu = [os.path.basename(e) for p, e in alvos if p not in {x for x, _ in sobrou}]
    if sobrou:
        raise Falha('não fechou: ' + ', '.join(os.path.basename(e) + (' (' + respostas[p] + ')' if respostas.get(p) else '') for p, e in sobrou)
                    + ('; fechou: ' + ', '.join(saiu) if saiu else ''))
    log('PASSO: conferi: nenhum programa do Alterdata rodando' if comecos == FECHAVEIS else 'PASSO: conferi: fechou')
    return saiu


# ---------- a tela de login ----------
def _tem_caixa_de_senha(h):
    for c in _filhos(h):
        k = _classe(c).lower()
        try:
            if ('edit' in k or 'mask' in k) and win32gui.IsWindowVisible(c) and win32gui.GetWindowLong(c, win32con.GWL_STYLE) & ES_PASSWORD:
                return True
        except Exception:
            pass
    return False


def login_do(comecos):
    """A tela de login à mostra de um destes programas (pelo .exe): a janela com "login" na classe. Sem a principal à mostra, também
    a que tem uma caixa de senha (com a principal aberta, uma caixa de senha é outra pergunta, não o login)."""
    minhas = [(h, _classe(h)) for h in _topo() if eh_do_alterdata(proc.exe_da_janela(h), comecos)]
    for h, c in minhas:
        if 'login' in c.lower() and not c.startswith('TfrmPrincipal'):
            return h
    if any(c.startswith('TfrmPrincipal') for _, c in minhas):
        return None
    return next((h for h, _ in minhas if _tem_caixa_de_senha(h)), None)


def entrar(h, nome, log=print):
    """Entra pela credencial do Windows (alterdata_login.py lê e preenche; aqui não passa senha). Uma tentativa; não deu, Falha."""
    log('PASSO: o ' + nome + ' pediu login; entrando com a credencial do Windows')
    env = dict(os.environ, ALTERDATA_PID=str(proc.pid_da_janela(h)), ALTERDATA_CLASSE_LOGIN=_classe(h))
    try:
        proc.trazer_para_frente(h)
    except Exception:
        pass
    try:
        r = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alterdata_login.py'), '--esperar', '20'],
                           capture_output=True, text=True, encoding='utf-8', env=env, timeout=150, creationflags=0x08000000)
        linha = next((x for x in r.stdout.splitlines() if x.startswith('RESULTADO:')), '')
        res = json.loads(linha[len('RESULTADO:'):].strip())
    except Exception as e:
        res = {'ok': False, 'erro': 'o login parou sem resultado (' + type(e).__name__ + ')'}
    if res.get('ok'):
        log('PASSO: entrei no ' + nome)
        return
    if res.get('semTela') and not win32gui.IsWindow(h):
        return     # a tela saiu sozinha: alguém entrou
    erro = str(res.get('erro', ''))
    if erro.startswith('sem a credencial'):
        raise Falha('o ' + nome + ' abriu na tela de login e a senha não está guardada neste PC. No PowerShell do PC, uma vez: '
                    + COMANDO_DA_SENHA + ' (com o usuário no lugar de USUARIO); depois peça de novo', login=True)
    raise Falha('o ' + nome + ' abriu na tela de login e não entrei: ' + erro[:300], login=True)


# ---------- o WPHD fechado: abrir ----------
def achar_wphd(log=print):
    """O que abrir: o atalho do WPHD (guarda os argumentos) ou, sem atalho, o .exe na pasta do Alterdata. '' se não achar."""
    pastas = []
    try:
        import win32com.client
        shell = win32com.client.Dispatch('WScript.Shell')
        for n in ('Desktop', 'AllUsersDesktop', 'Programs', 'AllUsersPrograms', 'StartMenu', 'AllUsersStartMenu'):
            try:
                pastas.append(str(shell.SpecialFolders(n) or ''))
            except Exception:
                pass
        pastas.append(os.path.join(os.environ.get('APPDATA', ''), 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'))
        vistos = set()
        for i, pasta in enumerate(pastas):
            if not pasta or not os.path.isdir(pasta):
                continue
            # a área de trabalho, só os atalhos dela; o menu Iniciar, com as subpastas
            for lnk in sorted(glob.glob(os.path.join(glob.escape(pasta), *([] if i < 2 else ['**']), '*.lnk'), recursive=True)):
                if lnk.lower() in vistos:
                    continue
                vistos.add(lnk.lower())
                try:
                    alvo = str(shell.CreateShortcut(lnk).TargetPath or '')
                except Exception:
                    continue
                if eh_do_alterdata(alvo, WPHD) and os.path.exists(alvo):
                    return lnk
    except Exception as e:
        log('PASSO: não li os atalhos (' + type(e).__name__ + '); procuro o programa na pasta')
    for raiz in (os.environ.get('ProgramFiles(x86)', ''), os.environ.get('ProgramFiles', '')):
        if not raiz:
            continue
        exes = [e for nome in ('AlterdataPack.exe', 'wphd*.exe') for e in glob.glob(os.path.join(glob.escape(raiz), 'Alterdata', '**', nome), recursive=True)
                if eh_do_alterdata(e, WPHD)]
        if exes:
            return sorted(exes, key=lambda e: (os.path.basename(e).lower() not in ('alterdatapack.exe', 'wphd.exe'), len(e)))[0]
    return ''


def _disparar(caminho):
    """Abre como o duplo clique (os.startfile: o programa não herda a saída do Python). Numa linha à parte: se o Windows parar numa
    pergunta (permissão de administrador), o robô não fica preso."""
    falhou = []

    def abrir():
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:
            pass
        try:
            os.startfile(caminho)
        except Exception as e:
            falhou.append(e)
    t = threading.Thread(target=abrir, daemon=True)
    t.start()
    t.join(5)
    return falhou


def garantir_wphd(prazo=120, log=print):
    """O WPHD aberto e logado: devolve a janela. Fechado: abre; na tela de login: entra pela credencial."""
    proc.restaurar(lambda w: eh_do_alterdata(proc.exe_da_janela(w), WPHD))
    w = _wphd()
    if w and not login_do(WPHD):
        return w
    if not w and not login_do(WPHD) and not rodando(WPHD):
        caminho = achar_wphd(log)
        if not caminho:
            raise Falha('o WPHD está fechado e não achei o atalho nem o programa dele neste PC')
        log('PASSO: o WPHD está fechado; abrindo por ' + os.path.basename(caminho))
        falhou = _disparar(caminho)
        if falhou:
            raise Falha('o Windows não abriu o WPHD: ' + str(falhou[0])[:200])
    limite, entrou = time.time() + prazo, False
    while time.time() < limite:
        time.sleep(1)
        h = login_do(WPHD)
        if h:
            if entrou:
                raise Falha('entrei no WPHD e a tela de login voltou: não tentei de novo', login=True)
            time.sleep(1)
            entrar(h, 'WPHD', log)
            entrou, limite = True, time.time() + prazo
            continue
        _guia_ver_depois()
        w = _wphd()
        if w:
            time.sleep(2)
            if login_do(WPHD):
                continue
            log('PASSO: o WPHD está aberto')
            return w
    vistas = [_classe(h) + ' "' + _texto(h)[:40] + '"' for h in _topo() if eh_do_alterdata(proc.exe_da_janela(h), WPHD)]
    raise Falha('o WPHD não mostrou a janela principal em ' + str(prazo) + ' s (' + ('janelas: ' + '; '.join(vistas) if vistas
                else 'rodando sem janela à mostra' if rodando(WPHD) else 'ele não ficou aberto; o Windows pode ter pedido permissão') + ')')


def janelas_do(prog):
    """Todas as janelas de cima do programa (pelo .exe), também as escondidas: [(h, classe, título, (x0, y0, x1, y1), visível, minimizada, travada)]."""
    import ctypes
    _, exes, _ = PROGRAMAS[prog]
    todas = []
    win32gui.EnumWindows(lambda h, _: todas.append(h), None)
    r = []
    for h in todas:
        try:
            exe = os.path.basename(proc.exe_da_janela(h)).lower()
        except Exception:
            exe = ''
        if not exe.startswith(exes):
            continue
        try:
            rc = win32gui.GetWindowRect(h)
        except Exception:
            rc = (0, 0, 0, 0)
        try:
            travada = bool(ctypes.windll.user32.IsHungAppWindow(h))
        except Exception:
            travada = False
        r.append((h, _classe(h), _texto(h), rc, bool(win32gui.IsWindowVisible(h)), bool(win32gui.IsIconic(h)), travada))
    return r


def _area_da_tela():
    """A área útil do monitor principal (sem a barra de tarefas): (x0, y0, x1, y1)."""
    try:
        import win32api
        return tuple(win32api.GetMonitorInfo(win32api.MonitorFromPoint((0, 0), 1))['Work'])
    except Exception:
        import ctypes
        u = ctypes.windll.user32
        return (0, 0, u.GetSystemMetrics(0), u.GetSystemMetrics(1))


def trazer_para_tela(prog, log=print):
    """A janela do programa fora da tela ou minimizada (10/12/2026: o DP do Vitor não abria pela barra de tarefas depois que a
    resolução do PC mudou para 1366x768): restaura, põe dentro da área da tela e traz para a frente. A travada (não responde) e a
    escondida ficam como estão: não fecha nem finaliza nada. Devolve a lista das janelas, em texto, para quem pediu ver."""
    import ctypes
    ax0, ay0, ax1, ay1 = _area_da_tela()
    aw, ah = ax1 - ax0, ay1 - ay0
    linhas, mexeu = [], []
    for h, cls, tit, (x0, y0, x1, y1), vis, mini, trav in janelas_do(prog):
        estado = 'travada' if trav else 'minimizada' if mini else 'visível' if vis else 'escondida'
        linhas.append('%s "%s" em %d,%d %dx%d, %s' % (cls, tit[:60], x0, y0, x1 - x0, y1 - y0, estado))
        # só as janelas de verdade: visíveis (ou minimizadas), com título, que respondem
        if trav or not vis or not tit.strip():
            continue
        if mini:
            win32gui.ShowWindow(h, win32con.SW_RESTORE)
            time.sleep(.8)
            x0, y0, x1, y1 = win32gui.GetWindowRect(h)
            mexeu.append('restaurei "' + tit[:40] + '"')
        # maximizada (o Windows põe a borda em -8 ou -16, fora da área) está na tela: não mexe
        if ctypes.windll.user32.IsZoomed(h):
            continue
        w, hh = x1 - x0, y1 - y0
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        fora = not (ax0 <= cx < ax1 and ay0 <= cy < ay1) or x0 < ax0 - 8 or y0 < ay0 - 8 or x1 > ax1 + 8 or y1 > ay1 + 8
        if fora and w > 0 and hh > 0:
            nw, nh = min(w, aw), min(hh, ah)
            win32gui.MoveWindow(h, ax0 + max(0, (aw - nw) // 2), ay0 + max(0, (ah - nh) // 2), nw, nh, True)
            mexeu.append('pus "' + tit[:40] + '" dentro da tela (estava em %d,%d %dx%d)' % (x0, y0, w, hh))
    p = principal_do(prog)
    if p and not any(j[0] == p and j[6] for j in janelas_do(prog)):
        try:
            proc.trazer_para_frente(p)
        except Exception:
            pass
    for m in mexeu:
        log('PASSO: ' + m)
    return linhas, mexeu


def garantir(prog, prazo=90, log=print):
    """Já aberto: devolve a janela (e o "Guia", se estiver na frente, vai para depois). Fechado: abre pelo WPHD e espera."""
    if prog not in PROGRAMAS:
        raise Falha('programa desconhecido: ' + prog)
    botao_nome = PROGRAMAS[prog][0]
    # aberto e minimizado não é fechado (07/12/2026): sem isto, abria outro pelo WPHD
    proc.restaurar(lambda w: os.path.basename(proc.exe_da_janela(w)).startswith(PROGRAMAS[prog][1]))
    try:
        trazer_para_tela(prog, log=log)
    except Exception as e:
        log('PASSO: não consegui olhar as janelas do programa: ' + type(e).__name__)
    exes = PROGRAMAS[prog][1]
    entrou = False
    lg = login_do(exes)
    if lg:     # já estava parado na tela de login
        entrar(lg, botao_nome, log)
        entrou = True
        limite = time.time() + prazo
        while time.time() < limite and not principal_do(prog):
            time.sleep(1)
            _guia_ver_depois()
    h = principal_do(prog)
    if h:
        _guia_ver_depois()
        log('PASSO: o ' + botao_nome + ' já estava aberto')
        return h
    # o processo está lá, mas sem a janela principal à mostra (escondida, travada): abrir outro pelo WPHD só complica; para e diz
    restos = [j for j in janelas_do(prog) if j[4] or j[5] or j[6]]
    if restos:
        raise Falha('o ' + botao_nome + ' está rodando sem a janela principal à mostra (não abri outro nem fechei nada): '
                    + '; '.join('%s "%s" %s' % (j[1], j[2][:40], 'travada' if j[6] else 'minimizada' if j[5] else 'visível') for j in restos)[:400])
    w = garantir_wphd(log=log)
    win32gui.ShowWindow(w, win32con.SW_RESTORE)
    # o SetForegroundWindow sozinho o Windows recusa com outro programa na frente (o Contábil recém-aberto)
    proc.trazer_para_frente(w)
    proc.tirar_outros_da_frente(w)
    time.sleep(.5)
    b = _botao(w, botao_nome)
    # o WPHD recém-aberto ainda desenha os botões (23/12/2026)
    ate = time.time() + 20
    while not b and time.time() < ate and not any(_classe(c) == 'TcxButton' and win32gui.IsWindowVisible(c) and botao_nome.lower() in _texto(c).replace('&', '').lower() for c in _filhos(w)):
        time.sleep(1)
        _guia_ver_depois()
        b = _botao(w, botao_nome)
    if not b:
        # o nome do botão pode ter mais palavras (ex.: "Escrita Fiscal"): vale o único botão visível que contém o nome (03/12/2026)
        alvo = botao_nome.lower()
        vis = [c for c in _filhos(w) if _classe(c) == 'TcxButton' and win32gui.IsWindowVisible(c) and _texto(c).replace('&', '').strip()]
        parecidos = [c for c in vis if alvo in _texto(c).replace('&', '').lower()]
        if len(parecidos) == 1:
            b = parecidos[0]
        else:
            raise Falha('não achei o botão "' + botao_nome + '" no WPHD (aba Sistemas); os botões à mostra: '
                        + ', '.join(sorted({_texto(c).replace('&', '').strip() for c in vis}))[:300])
    log('PASSO: abrindo o ' + botao_nome + ' pelo WPHD')
    if not _clicar_janela(b):
        proc.trazer_para_frente(w)
        time.sleep(1)
        if not _clicar_janela(b):
            raise Falha('o WPHD não veio para a frente: tem outra janela por cima do botão ' + botao_nome + ', e não cliquei')
    limite = time.time() + prazo
    maximo = time.time() + CARREGANDO     # o Contábil levou mais de 90 s para mostrar a janela (23/12/2026): rodando, espera mais
    aviso = time.time() + 60
    while time.time() < limite or (time.time() < maximo and rodando(exes)):
        time.sleep(1)
        if time.time() >= aviso:     # um passo por minuto: diz que está vivo e o prazo da fila não corta
            aviso += 60
            log('PASSO: o ' + botao_nome + ' ainda está carregando')
        _guia_ver_depois()
        lg = login_do(exes)
        if lg:
            if entrou:
                raise Falha('entrei no ' + botao_nome + ' e a tela de login voltou: não tentei de novo', login=True)
            time.sleep(1)
            entrar(lg, botao_nome, log)
            entrou, limite = True, time.time() + prazo
            continue
        h = principal_do(prog)
        if h:
            time.sleep(1.5)
            _guia_ver_depois()
            log('PASSO: o ' + botao_nome + ' abriu')
            return h
    raise Falha('cliquei no ' + botao_nome + ' do WPHD e ' + ('ele está rodando, mas não mostrou a janela em ' + str(CARREGANDO)
                if rodando(exes) else 'ele não abriu em ' + str(prazo)) + ' s')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(2)   # as posições em pixels reais
    except Exception:
        pass
    prog = (sys.argv[1] if len(sys.argv) > 1 else '').lower()
    try:
        antes = [l for l in (trazer_para_tela(prog, log=lambda t: None)[0] if prog in PROGRAMAS else [])]
    except Exception as e:
        antes = ['não li as janelas: ' + type(e).__name__ + ': ' + str(e)[:120]]
    dizer = lambda t: print(t, flush=True)   # noqa: E731
    try:
        if prog == 'fechar':
            print('RESULTADO: ' + json.dumps({'ok': True, 'fechados': fechar(log=dizer)}, ensure_ascii=False), flush=True)
            sys.exit(0)
        # 23/12/2026, o Vitor: "reinicia o contabil" (um lançamento aberto segurava a fila): só o Contábil; o DP, o Fiscal e o WPHD ficam
        if prog == 'reiniciar-contabil':
            fechar(log=dizer, comecos=PROGRAMAS['contabil'][1])
            time.sleep(2)
            prog = 'contabil'
        h = garantir_wphd(log=dizer) if prog == 'wphd' else garantir(prog, log=dizer)
        print('RESULTADO: ' + json.dumps({'ok': True, 'janela': _classe(h) + ' "' + _texto(h)[:80] + '"', 'janelas': antes[:30]}, ensure_ascii=False), flush=True)
    except Falha as e:
        print('RESULTADO: ' + json.dumps({'ok': False, 'erro': str(e), 'login': e.login, 'janelas': antes[:30]}, ensure_ascii=False), flush=True)
        sys.exit(1)
