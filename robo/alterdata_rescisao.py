# O TRCT (recibo de rescisão) do Departamento Pessoal do Alterdata em planilha (02/12/2026, o "Consultar e corrigir rescisões DP
# e contábil" que o Vitor gravou). O caminho gravado:
#   1. o DP (aberto, ou pelo WPHD: alterdata_abrir.py); a aba Rescisão › Relatórios de Rescisão (abre a "Impressão de Processos");
#   2. TRCT(Recibo); a Empresa (Enter) e o PERÍODO antes de marcar ("coloca o periodo antes de marcar os funcionarios que estao
#      naquele periodo"); marca os funcionários do período; Avançar;
#   3. Visualizar; a pergunta "WDP - TRCT" ("0" termo de quitação, já vem 0): OK;
#   4. na visualização, Imprimir: "Imprimir para arquivo", tipo "XLS Dados Arquivo", o arquivo no destino; OK.
# Só gera o relatório: não grava nada no DP.
#
# Uso: python alterdata_rescisao.py <código> <início dd/mm/aaaa> <fim dd/mm/aaaa> <destino .xls>
#   → RESULTADO: {"ok": true, "arquivo": "...", "bytes": n, "funcionarios": [...]}
import json
import os
import sys
import time
import unicodedata

import win32con
import win32gui
from pywinauto import Desktop, keyboard, mouse

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_abrir as abrir  # noqa: E402

ARGS = sys.argv[1:]
CODIGO = ARGS[0] if ARGS else ''
INICIO = ARGS[1] if len(ARGS) > 1 else ''
FIM = ARGS[2] if len(ARGS) > 2 else ''
DESTINO = ARGS[3] if len(ARGS) > 3 else ''
uia = Desktop(backend='uia')
FORMATO = {'tipo': ''}


def passo(t):
    print('PASSO: ' + t, flush=True)


def diag(t):
    t = ' '.join(str(t).split())
    while t:
        print('DIAG: ' + t[:260], flush=True)
        t = t[260:]


def fim(**r):
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)


def falhar(motivo):
    try:
        import alterdata_tela
        caminho, _ = alterdata_tela.foto(os.environ.get('ALTERDATA_TELA') or os.path.dirname(DESTINO), 'rescisao')
        if caminho:
            motivo += ' (foto ' + caminho + ')'
    except Exception:
        pass
    fim(ok=False, erro=motivo)


def norm(t):
    t = unicodedata.normalize('NFD', str(t or '')).encode('ascii', 'ignore').decode().lower()
    return ' '.join(t.replace('&', '').replace(':', ' ').split())


def esperar(teste, segundos, intervalo=0.4):
    limite = time.time() + segundos
    while time.time() < limite:
        x = teste()
        if x:
            return x
        time.sleep(intervalo)
    return None


def topo():
    r = []
    win32gui.EnumWindows(lambda h, _: r.append(h) if win32gui.IsWindowVisible(h) else None, None)
    return r


def classe(h):
    try:
        return win32gui.GetClassName(h)
    except Exception:
        return ''


def texto(h):
    try:
        return win32gui.GetWindowText(h) or ''
    except Exception:
        return ''


def janela(cls, titulo=None):
    for h in topo():
        if classe(h) == cls and (titulo is None or norm(titulo) in norm(texto(h))):
            return h
    return None


def filhos(h):
    r = []

    def ver(c, _):
        r.append(c)
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    return r


def filho(h, cls=None, txt=None):
    for c in filhos(h):
        try:
            if not win32gui.IsWindowVisible(c):
                continue
        except Exception:
            continue
        if cls and classe(c) != cls:
            continue
        if txt is not None and norm(texto(c)) != norm(txt):
            continue
        return c
    return None


def clicar_janela(c, oque, duplo=False):
    print('CLIQUE: ' + oque, flush=True)
    x0, y0, x1, y1 = win32gui.GetWindowRect(c)
    (mouse.double_click if duplo else mouse.click)(coords=((x0 + x1) // 2, (y0 + y1) // 2))
    time.sleep(.4)


def itens(h):
    try:
        todos = uia.window(handle=h).descendants()
    except Exception:
        return []
    r = []
    for e in todos:
        try:
            if e.is_visible():
                rc = e.rectangle()
                if rc.right > rc.left and rc.bottom > rc.top:
                    r.append(e)
        except Exception:
            pass
    return r


def nome(e):
    try:
        return (e.element_info.name or '').strip()
    except Exception:
        return ''


def tipo(e):
    try:
        return str(e.element_info.control_type or '')
    except Exception:
        return ''


def cls_uia(e):
    try:
        return e.element_info.class_name or ''
    except Exception:
        return ''


def caixa(e):
    try:
        r = e.rectangle()
        return r.left, r.top, r.right, r.bottom
    except Exception:
        return 0, 0, 0, 0


def meio(e):
    l, t, r, b = caixa(e)
    return (l + r) // 2, (t + b) // 2


def valor(e):
    try:
        v = e.get_value() if hasattr(e, 'get_value') else ''
        if v:
            return str(v)
    except Exception:
        pass
    try:
        return (e.window_text() or '').strip()
    except Exception:
        return ''


def limpar_e_digitar(e, txt, fim_='{TAB}'):
    mouse.click(coords=meio(e))
    time.sleep(.2)
    keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 30}', pause=0.01)
    keyboard.send_keys(txt + fim_, pause=0.04)


class _W:
    def __init__(self, h):
        self.handle = h


# ---------------------------------------------------------------- o caminho

def responder_trct():
    """A pergunta "WDP - TRCT" ("0" termo de quitação, já vem 0): OK pelo próprio botão. True se respondeu uma."""
    achou = []
    win32gui.EnumWindows(lambda h, _: achou.append(h) if classe(h) == 'TForm' and 'trct' in norm(texto(h)) else None, None)
    for q in achou:
        ok = next((c for c in filhos(q) if classe(c) == 'TButton' and norm(texto(c)) == 'ok'), None)
        if ok:
            print('CLIQUE: OK (TRCT com termo de quitação)', flush=True)
            win32gui.PostMessage(ok, win32con.BM_CLICK, 0, 0)
            return True
    return False


def fechar_visualizacao(pv):
    """A visualização do ReportBuilder não fecha com WM_CLOSE (02/12/2026): o fechar do sistema, o Esc na frente e, por último, o WM_CLOSE."""
    for jeito in ('sistema', 'esc', 'close'):
        try:
            if jeito == 'sistema':
                win32gui.PostMessage(pv, win32con.WM_SYSCOMMAND, win32con.SC_CLOSE, 0)
            elif jeito == 'esc':
                try:
                    win32gui.ShowWindow(pv, win32con.SW_SHOW)
                    win32gui.SetForegroundWindow(pv)
                except Exception:
                    pass
                time.sleep(.3)
                keyboard.send_keys('{ESC}')
            else:
                win32gui.PostMessage(pv, win32con.WM_CLOSE, 0, 0)
        except Exception:
            pass
        if esperar(lambda: not win32gui.IsWindow(pv) or not win32gui.IsWindowVisible(pv), 5):
            return True
    diag('a visualização não fechou')
    return False


def dp_respondendo(dp, segundos=240):
    """Espera o DP sair do "Não está respondendo" (a janela Ghost do Windows) antes de clicar."""
    import ctypes
    limite = time.time() + segundos
    while time.time() < limite:
        try:
            if not ctypes.windll.user32.IsHungAppWindow(dp):
                return True
        except Exception:
            return True
        time.sleep(2)
    return False


def tirar_da_frente(dp):
    """Minimiza as janelas do Alterdata de outros programas (03/12/2026: a Consulta de Movimentos do Contábil, maximizada, ficou na
    frente do DP e o menu não foi clicado). Minimiza a dona de cada uma (a janela principal do programa), que leva junto as filhas;
    as telas continuam abertas, só minimizadas."""
    import ctypes
    import win32process
    try:
        meu = win32process.GetWindowThreadProcessId(dp)[1]
    except Exception:
        return
    feitas = set()
    for h in abrir._topo():
        try:
            if win32process.GetWindowThreadProcessId(h)[1] == meu or not win32gui.GetClassName(h).startswith('Tfrm'):
                continue
            if win32gui.GetClassName(h) == 'TfrmPrincipalPhd':
                continue
            dona = ctypes.windll.user32.GetAncestor(h, 3) or h   # GA_ROOTOWNER
            if dona in feitas:
                continue
            feitas.add(dona)
            win32gui.ShowWindow(dona, win32con.SW_MINIMIZE)
            if dona != h:
                win32gui.ShowWindow(h, win32con.SW_MINIMIZE)
        except Exception:
            continue
    if feitas:
        passo('minimizei ' + str(len(feitas)) + ' janela(s) de outro programa do Alterdata que estava(m) na frente do DP')
        time.sleep(.8)


def abrir_impressao(dp):
    """A "Impressão de Processos": já aberta na primeira página (o TRCT(Recibo) à mostra, sem visualização), continua dali; aberta em
    outra página, fecha (Cancelar) e abre de novo."""
    ja = janela('TfrmImpressao')
    if ja and not janela('TAlterdataTppPrintPreview') and not janela('TAlterdataPpPrintDialogPatch') and filho(ja, 'TcxButton', 'TRCT(Recibo)'):
        passo('a Impressão de Processos já estava aberta: continuo dali')
        return ja
    # o que sobrou de uma vez anterior (02/12/2026: a visualização e a Impressão ficaram abertas e o TRCT(Recibo) não aparecia).
    # A visualização só fecha depois de carregar, e ela espera as perguntas do TRCT: OK em cada uma, depois fecha tudo
    limite = time.time() + 120
    ultima_pergunta = 0
    passou = False
    while time.time() < limite:
        sobras = False
        d = janela('TAlterdataPpPrintDialogPatch')
        if d:
            sobras = True
            b = filho(d, 'TButton', 'Cancelar')
            win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0) if b else win32gui.PostMessage(d, win32con.WM_CLOSE, 0, 0)
            time.sleep(.8)
        if responder_trct():
            sobras = True
            ultima_pergunta = time.time()
            time.sleep(.6)
            continue
        pv = janela('TAlterdataTppPrintPreview')
        if pv:
            sobras = True
            if time.time() - ultima_pergunta < 4:
                time.sleep(.5)
                continue
            fechar_visualizacao(pv)
        velha = janela('TfrmImpressao')
        if velha and not janela('TAlterdataTppPrintPreview'):
            sobras = True
            b = filho(velha, 'TcxButton', 'Cancelar')
            clicar_janela(b, 'Cancelar (a Impressão de Processos que estava aberta)') if b else win32gui.PostMessage(velha, win32con.WM_CLOSE, 0, 0)
            esperar(lambda: not janela('TfrmImpressao'), 6)
        if not sobras:
            break
        if not passou:
            passo('fechando o que sobrou da vez anterior')
            passou = True
        time.sleep(.5)
    if janela('TfrmImpressao') or janela('TAlterdataTppPrintPreview'):
        falhar('a Impressão de Processos da vez anterior não fechou')
    import alterdata_faixa as fx
    if not dp_respondendo(dp):
        falhar('o DP ficou "Não está respondendo" por 4 min')
    tirar_da_frente(dp)
    win32gui.ShowWindow(dp, win32con.SW_MAXIMIZE)
    try:
        win32gui.SetForegroundWindow(dp)
    except Exception:
        pass
    time.sleep(.6)
    passo('Rescisão › Relatórios de Rescisão')
    try:
        fx.aba(_W(dp), 'Rescisão')
        fx.botao(_W(dp), 'Relatórios de Rescisão')
    except Exception as e:
        falhar('não achei Rescisão › Relatórios de Rescisão: ' + str(e)[:200])
    # o DP pode ficar "Não está respondendo" carregando (02/12/2026, com o SPED do Fiscal rodando junto): espera até 4 min
    h = esperar(lambda: janela('TfrmImpressao'), 240, 1)
    if not h:
        falhar('cliquei em Relatórios de Rescisão e a Impressão de Processos não abriu')
    time.sleep(1)
    return h


def selecionar(h):
    b = esperar(lambda: filho(h, 'TcxButton', 'TRCT(Recibo)'), 10)
    if not b:
        falhar('não achei o TRCT(Recibo)')
    passo('TRCT (Recibo)')
    clicar_janela(b, 'TRCT(Recibo)')
    time.sleep(1.2)
    its = itens(h)
    x0, y0, _, _ = win32gui.GetWindowRect(h)
    edits = sorted([e for e in its if tipo(e) == 'Edit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    diag('as caixas: ' + ' | '.join(cls_uia(e) + '@' + str(caixa(e)[0] - x0) + ',' + str(caixa(e)[1] - y0) + ' ' + str(caixa(e)[2] - caixa(e)[0]) + 'w=' + valor(e)[:20] for e in edits))
    if not edits:
        falhar('não achei a caixa da Empresa')
    emp = edits[0]
    passo('empresa ' + CODIGO)
    limpar_e_digitar(emp, str(int(CODIGO)), '{ENTER}')
    time.sleep(2)
    # o período: as duas datas da linha de baixo da empresa (a terceira é a Homologação)
    its = itens(h)
    edits = sorted([e for e in its if tipo(e) == 'Edit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    ey = caixa(emp)[1]
    abaixo = [e for e in edits if caixa(e)[1] > ey + 20]
    if not abaixo:
        falhar('não achei o período')
    linha_y = caixa(abaixo[0])[1]
    datas = sorted([e for e in abaixo if abs(caixa(e)[1] - linha_y) < 15], key=lambda e: caixa(e)[0])
    # a caixa de fora e a de dentro no mesmo lugar: uma por posição
    unicas, vistos = [], []
    for e in datas:
        if any(abs(caixa(e)[0] - v) < 10 for v in vistos):
            continue
        vistos.append(caixa(e)[0])
        unicas.append(e)
    if len(unicas) < 2:
        falhar('não achei as duas datas do período (achei ' + str(len(unicas)) + ')')
    passo('período ' + INICIO + ' a ' + FIM)
    for e, d in zip(unicas[:2], (INICIO, FIM)):
        mouse.click(coords=meio(e))
        time.sleep(.2)
        keyboard.send_keys('{HOME}' + d.replace('/', '') + '{TAB}', pause=0.04)
        time.sleep(.5)
    lidos = [valor(e) for e in unicas[:2]]
    diag('o período na tela: ' + ' a '.join(x or '(sem leitura)' for x in lidos))
    if all(lidos) and not (INICIO in lidos[0] and FIM in lidos[1]):
        falhar('o período na tela (' + ' a '.join(lidos) + ') não é o pedido (' + INICIO + ' a ' + FIM + ')')
    time.sleep(1.5)
    # a lista dos funcionários do período carrega depois da data (03/12/2026: o DP lento, recém-destravado, e o Seleciona Todos
    # marcou a lista ainda vazia): espera o DP responder antes de marcar
    if not dp_respondendo(h):
        falhar('o DP ficou "Não está respondendo" por 4 min depois do período')
    time.sleep(1)
    # os funcionários do período: as linhas da grade (o nome e a demissão), para o resultado e o log
    its = itens(h)
    linhas = [nome(e) for e in its if tipo(e) in ('DataItem', 'ListItem', 'TreeItem') and nome(e)]
    diag('a grade: ' + ' | '.join(linhas[:30]))
    # marcar: "Seleciona Todos" (com o período, só os do período)
    t = next((e for e in its if norm(nome(e)).startswith('seleciona todos')), None)
    c = filho(h, None, 'Seleciona Todos') or filho(h, None, 'Seleciona &Todos')
    def marcada(e):
        try:
            return e.get_toggle_state() == 1
        except Exception:
            return None
    if t:
        passo('marcando os funcionários do período (Seleciona Todos)')
        # o Seleciona Todos liga e desliga (02/12/2026: na janela reaproveitada já estava marcado e o clique desmarcou):
        # desmarcado, um clique; marcado, desmarca e marca de novo (para valer o período novo)
        if marcada(t):
            mouse.click(coords=meio(t))
            time.sleep(.6)
        mouse.click(coords=meio(t))
        time.sleep(.6)
        if marcada(t) is False:
            mouse.click(coords=meio(t))
            time.sleep(.6)
        diag('Seleciona Todos marcado: ' + str(marcada(t)))
    elif c:
        passo('marcando os funcionários do período (Seleciona Todos)')
        clicar_janela(c, 'Seleciona Todos')
    else:
        falhar('não achei o Seleciona Todos')
    time.sleep(.8)
    return linhas


def avancar_e_visualizar(h):
    b = filho(h, 'TcxButton', 'Avançar') or filho(h, 'TcxButton', '&Avançar')
    if not b:
        falhar('não achei o Avançar')
    passo('Avançar')
    clicar_janela(b, 'Avançar')
    time.sleep(1.5)
    import alterdata_processo as proc
    pid_dp = proc.pid_da_janela(h)
    # só os avisos do próprio DP (02/12/2026: uma janela de ajuste de hora de outro programa parecia aviso)
    for m in [x for x in topo() if classe(x) in ('TMessageForm', '#32770') and x != h and proc.pid_da_janela(x) == pid_dp]:
        falhar('depois do Avançar, o DP avisou: ' + ' '.join(texto(c) for c in filhos(m) if texto(c))[:300])
    # o Visualizar: até 90 s com o DP lento (03/12/2026: em 10 s não apareceu); um aviso do DP no meio para e diz qual
    v = None
    limite = time.time() + 90
    cliques, ultimo = 1, time.time()
    while time.time() < limite:
        v = filho(h, 'TcxButton', 'Visualizar')
        if v:
            break
        # o Avançar que não passou: clica de novo (03/12/2026, o Vitor: "clica em avançar novamente"), até 3 vezes
        if time.time() - ultimo > 8 and cliques < 3:
            b2 = filho(h, 'TcxButton', 'Avançar') or filho(h, 'TcxButton', '&Avançar')
            if b2 and dp_respondendo(h, 5):
                cliques += 1
                passo('Avançar de novo (' + str(cliques) + 'ª vez)')
                clicar_janela(b2, 'Avançar')
                ultimo = time.time()
        for m in [x for x in topo() if classe(x) in ('TMessageForm', '#32770') and x != h and proc.pid_da_janela(x) == pid_dp]:
            falhar('depois do Avançar, o DP avisou: ' + ' '.join(texto(c) for c in filhos(m) if texto(c))[:300])
        if not dp_respondendo(h):
            falhar('o DP ficou "Não está respondendo" por 4 min depois do Avançar')
        time.sleep(1)
    if not v:
        falhar('não achei o Visualizar em 90 s (o Avançar não passou: algum funcionário marcado?)')
    passo('Visualizar')
    clicar_janela(v, 'Visualizar')
    # a pergunta do TRCT ("0" termo de quitação, já vem 0): OK; pode vir uma por funcionário
    prev = None
    limite = time.time() + 120
    while time.time() < limite:
        if responder_trct():
            time.sleep(.8)
            continue
        prev = janela('TAlterdataTppPrintPreview')
        if prev:
            break
        time.sleep(.5)
    if not prev:
        falhar('a visualização do TRCT não abriu')
    # as outras perguntas do TRCT (uma por funcionário) vêm depois que a visualização abre; sem resposta, ela fica em "Acessando
    # os dados..." (02/12/2026): responde até ficar 6 s sem pergunta
    sossego = time.time()
    limite = time.time() + 180
    while time.time() < limite and time.time() - sossego < 6:
        if responder_trct():
            sossego = time.time()
        time.sleep(.5)
    time.sleep(2)
    return prev


def exportar(prev):
    win32gui.ShowWindow(prev, win32con.SW_MAXIMIZE)
    time.sleep(1)
    its = itens(prev)
    bts = sorted([e for e in its if tipo(e) == 'Button' and any('TppToolbar' in str(x) for x in [cls_uia(e.parent())])], key=lambda e: caixa(e)[0])
    if not bts:
        bts = sorted([e for e in its if tipo(e) == 'Button' and caixa(e)[1] - win32gui.GetWindowRect(prev)[1] < 160], key=lambda e: caixa(e)[0])
    diag('a barra da visualização: ' + ' | '.join((nome(e) or cls_uia(e)) + '@' + str(caixa(e)[0]) for e in bts[:10]))
    if not bts:
        falhar('não achei o Imprimir na visualização')
    passo('Imprimir (para arquivo)')
    # o relatório pode ainda estar montando: espera e, sem a janela, clica de novo (até 3 vezes)
    d = None
    for tentativa in range(3):
        try:
            win32gui.SetForegroundWindow(prev)
        except Exception:
            pass
        mouse.click(coords=meio(bts[0]))
        d = esperar(lambda: janela('TAlterdataPpPrintDialogPatch'), 15)
        if d:
            break
        diag('o Imprimir não abriu na tentativa ' + str(tentativa + 1) + '; janelas: ' + ' | '.join(classe(x) + ' "' + texto(x)[:30] + '"' for x in topo()[:12]))
    if not d:
        falhar('a janela Imprimir não abriu')
    time.sleep(.8)
    caixas = [c for c in filhos(d) if classe(c) == 'TCheckBox']
    diag('as caixinhas do Imprimir: ' + ' | '.join('"' + texto(c) + '"' + ('' if win32gui.IsWindowEnabled(c) else ' (desligada)') + '@' + ','.join(str(v) for v in win32gui.GetWindowRect(c)[:2]) for c in caixas))
    # a certa: "Imprimir para arquivo" (ou o nome interno cbxPrintToFile); nunca "Abrir arquivo" nem "Opções avançadas" (desligadas)
    # duas caixinhas se chamam cbxPrintToFile (02/12/2026: a do Agrupar, em cima, e a do Imprimir para arquivo, embaixo): a mais
    # de baixo, logo acima do Tipo
    certas = sorted([c for c in caixas if norm(texto(c)) in ('imprimir para arquivo', 'cbxprinttofile')], key=lambda c: win32gui.GetWindowRect(c)[1])
    cb = certas[-1] if certas else None
    if not cb:
        outras = [c for c in caixas if win32gui.IsWindowEnabled(c) and norm(texto(c)) not in ('agrupar', 'abrir arquivo', 'opcoes avancadas')]
        cb = outras[0] if len(outras) == 1 else None
    if not cb:
        falhar('não achei o "Imprimir para arquivo"')
    from pywinauto.controls.win32_controls import ComboBoxWrapper, EditWrapper

    def combo_xls():
        for c in filhos(d):
            if classe(c) == 'TComboBox':
                try:
                    if any('arquivo' in norm(x) or 'file' in norm(x) for x in ComboBoxWrapper(c).item_texts()):
                        return c
                except Exception:
                    pass
        return None
    cx = combo_xls()
    # marcar "Imprimir para arquivo" até o tipo ligar (o clique no quadradinho, à esquerda; 02/12/2026: o tipo ficou desligado)
    for tentativa in range(4):
        if cx and win32gui.IsWindowEnabled(cx):
            break
        if win32gui.SendMessage(cb, win32con.BM_GETCHECK, 0, 0):
            time.sleep(.6)
        else:
            print('CLIQUE: Imprimir para arquivo', flush=True)
            win32gui.PostMessage(cb, win32con.BM_CLICK, 0, 0)
            time.sleep(.8)
        cx = combo_xls()
    if not cx or not win32gui.IsWindowEnabled(cx):
        falhar('o "Imprimir para arquivo" não ligou o tipo do arquivo')
    # o formato (02/12/2026: o "XLS Dados Arquivo" sai vazio no TRCT): o XLS do relatório; sem ele, o PDF
    itens_tipo = ComboBoxWrapper(cx).item_texts()
    diag('os tipos do arquivo: ' + ' | '.join(itens_tipo))
    pref = [x for x in itens_tipo if 'xls' in norm(x) and 'dados' not in norm(x) and 'data' not in norm(x)] + \
        [x for x in itens_tipo if 'pdf' in norm(x)] + [x for x in itens_tipo if 'xls' in norm(x)]
    if not pref:
        falhar('nenhum tipo de arquivo que eu leia: ' + ' | '.join(itens_tipo))
    FORMATO['tipo'] = pref[0]
    global DESTINO
    DESTINO = os.path.splitext(DESTINO)[0] + ('.pdf' if 'pdf' in norm(pref[0]) else '.xls')
    tipo_ok = False
    for c in [cx]:
        try:
            w = ComboBoxWrapper(c)
            w.select(FORMATO['tipo'])
            tipo_ok = True
            passo('formato ' + FORMATO['tipo'])
            break
        except Exception as e:
            diag('o tipo: ' + type(e).__name__)
    if not tipo_ok:
        falhar('não escolhi o tipo do arquivo')
    time.sleep(.6)
    def texto_do_campo(c):
        # o texto de um campo de outro programa só vem pelo WM_GETTEXT (o GetWindowText devolve vazio)
        try:
            return EditWrapper(c).text_block()
        except Exception:
            return ''

    def onde_do_arquivo():
        # o "Onde": o TEdit logo abaixo do Tipo (o combo do XLS), no mesmo quadro
        ty = win32gui.GetWindowRect(cx)[1]
        cands = sorted([c for c in filhos(d) if classe(c) == 'TEdit' and win32gui.IsWindowVisible(c) and win32gui.GetWindowRect(c)[1] > ty],
                       key=lambda c: win32gui.GetWindowRect(c)[1] - ty)
        for c in cands:
            t = texto_do_campo(c)
            if '\\' in t or t.lower().endswith(('.xls', '.pdf', '.txt', '.csv')):
                return c
        return cands[0] if cands else None
    onde = esperar(onde_do_arquivo, 5)
    if not onde:
        diag('os campos do Imprimir: ' + ' | '.join(classe(c) + '="' + texto(c)[:50] + '"' for c in filhos(d) if win32gui.IsWindowVisible(c))[:1500])
        falhar('não achei o "Onde" do arquivo')
    if os.path.exists(DESTINO):
        os.remove(DESTINO)
    try:
        EditWrapper(onde).set_edit_text(DESTINO)
    except Exception:
        win32gui.SendMessage(onde, win32con.WM_SETTEXT, 0, DESTINO)
    time.sleep(.4)
    diag('o arquivo: ' + texto_do_campo(onde))
    if os.path.basename(DESTINO).lower() not in texto_do_campo(onde).lower():
        falhar('o "Onde" não ficou com o arquivo pedido (' + texto_do_campo(onde) + ')')
    ok = filho(d, 'TButton', 'OK')
    if not ok:
        falhar('não achei o OK do Imprimir')
    passo('salvando a planilha')
    clicar_janela(ok, 'OK (salvar a planilha)')
    # imprimir para arquivo refaz o relatório e pergunta o TRCT de novo (02/12/2026): OK em cada pergunta enquanto espera o arquivo
    def arquivo_pronto():
        responder_trct()
        return os.path.exists(DESTINO) and os.path.getsize(DESTINO) > 0
    pronto = esperar(arquivo_pronto, 180, .7)
    if not pronto:
        falhar('a planilha não apareceu em ' + DESTINO)
    t0 = -1
    while os.path.getsize(DESTINO) != t0:   # espera terminar de escrever
        t0 = os.path.getsize(DESTINO)
        time.sleep(1)
    # fecha a visualização e a Impressão de Processos (a próxima começa limpa)
    fechar_visualizacao(prev)
    imp = janela('TfrmImpressao')
    if imp:
        b = filho(imp, 'TcxButton', 'Cancelar')
        clicar_janela(b, 'Cancelar (fechar a Impressão de Processos)') if b else win32gui.PostMessage(imp, win32con.WM_CLOSE, 0, 0)


try:
    if not CODIGO.isdigit() or not (INICIO and FIM and DESTINO):
        fim(ok=False, erro='uso: alterdata_rescisao.py <código> <início> <fim> <destino>')
    os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    try:
        dp = abrir.garantir('dp', log=lambda t: print(t, flush=True))
    except abrir.Falha as e:
        fim(ok=False, erro=str(e))
    h = abrir_impressao(dp)
    funcionarios = selecionar(h)
    prev = avancar_e_visualizar(h)
    exportar(prev)
    passo('TRCT salvo')
    fim(ok=True, arquivo=DESTINO, formato=FORMATO['tipo'], bytes=os.path.getsize(DESTINO), funcionarios=funcionarios[:30])
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
