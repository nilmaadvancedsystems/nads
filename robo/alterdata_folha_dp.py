# A folha de pagamento do Departamento Pessoal do Alterdata em planilha (10/12/2026, o "PUXAR FOLHA DE PAGAMENTO DO DP" que o Vitor
# gravou). O caminho gravado:
#   1. o DP (aberto, ou pelo WPHD: alterdata_abrir.py); a aba Folha › "Relatórios da Folha e Adiantamento" (abre a "Impressão de
#      Processos", às vezes atrás do DP);
#   2. "Folha de Pagamento" (página TipoImpressao) › "Folha" (página TipoListagem) › o mês no período (01mmaaaa ENTER) › Avançar;
#   3. na Seleção de Empresas, o código + ENTER (três vezes, como o Vitor) › Avançar, se o Visualizar ainda não apareceu › Visualizar;
#   4. na "Visualizando impressão", Imprimir: "Imprimir para arquivo", o tipo "XLS Relatório Arquivo" (o que deu certo nas férias e
#      no TRCT, com o cabeçalho de cada funcionário), o arquivo no destino; OK.
# Todos os funcionários da empresa no mês; quem filtra é o nads. Só gera o relatório: não grava nada.
# O resto (trazer a Impressão para a frente antes de cada clique, a dica do botão, voltar à primeira página do assistente, o formato)
# é o mesmo das férias (alterdata_ferias_dp.py), que já passou por isso na 49.
#
# Uso: python alterdata_folha_dp.py <código> <ddmmaaaa: dia 1 do mês> <destino .xls>
#   → RESULTADO: {"ok": true, "arquivo": "...", "bytes": n, "formato": "XLS Relatório Arquivo"}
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
DESTINO = ARGS[2] if len(ARGS) > 2 else ''
# 17/12/2026, o Vitor (a 429, o pró-labore): "ao invés de clicar em folha de pagamento, clica em folha geral e marque apenas a opção
# de sócios". Vem quando o pedido tem o "ate" depois da competência: o 4º argumento é o fim (mmaaaa) e a folha é a Geral, só sócios
ATE = ARGS[3] if len(ARGS) > 3 else ''
GERAL = bool(ATE) and ATE != INICIO[2:]
SOCIOS = {'marcado': False}
uia = Desktop(backend='uia')
FORMATO = {'tipo': ''}

TELA = 'TfrmImpressao'                       # a "Impressão de Processos" (Relatórios da Folha)
VISUALIZACAO = 'TAlterdataTppPrintPreview'
IMPRIMIR = 'TAlterdataPpPrintDialogPatch'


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
        caminho, _ = alterdata_tela.foto(os.environ.get('ALTERDATA_TELA') or os.path.dirname(DESTINO), 'folha-dp')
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


def janela(cls):
    for h in topo():
        if classe(h) == cls:
            return h
    return None


def filhos(h):
    r = []
    try:
        win32gui.EnumChildWindows(h, lambda c, _: r.append(c) or True, None)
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


def clicar_janela(c, oque):
    x0, y0, x1, y1 = win32gui.GetWindowRect(c)
    try:
        raiz = win32gui.GetAncestor(c, 2)
    except Exception:
        raiz = 0
    if raiz and classe(raiz) == TELA:
        na_frente(raiz, (x0 + x1) // 2, (y0 + y1) // 2)
    print('CLIQUE: ' + oque, flush=True)
    mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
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


def dp_respondendo(h, segundos=240):
    """Espera o DP sair do "Não está respondendo" antes de clicar."""
    import ctypes
    limite = time.time() + segundos
    while time.time() < limite:
        try:
            if not ctypes.windll.user32.IsHungAppWindow(h):
                return True
        except Exception:
            return True
        time.sleep(2)
    return False


class _W:
    def __init__(self, h):
        self.handle = h


def avisos_do_dp(h):
    """As mensagens do próprio DP (TMessageForm, #32770) que apareceram por cima: o texto delas, ou ''."""
    import alterdata_processo as proc
    pid = proc.pid_da_janela(h)
    for m in topo():
        if classe(m) in ('TMessageForm', '#32770') and m != h and proc.pid_da_janela(m) == pid:
            return ' '.join(texto(c) for c in filhos(m) if texto(c))[:300] or texto(m)
    return ''


def fechar(h, oque):
    """Fecha uma janela do DP sem gravar: o Cancelar/Fechar dela, senão o fechar do sistema."""
    if not h or not win32gui.IsWindow(h):
        return True
    b = next((c for c in filhos(h) if classe(c) in ('TcxButton', 'TButton') and norm(texto(c)) in ('cancelar', 'fechar', 'sair')), None)
    if b:
        win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    else:
        win32gui.PostMessage(h, win32con.WM_SYSCOMMAND, win32con.SC_CLOSE, 0)
    if esperar(lambda: not win32gui.IsWindow(h) or not win32gui.IsWindowVisible(h), 6):
        return True
    win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)
    ok = bool(esperar(lambda: not win32gui.IsWindow(h) or not win32gui.IsWindowVisible(h), 6))
    if not ok:
        diag(oque + ' não fechou')
    return ok


def fechar_visualizacao(pv):
    """A visualização do ReportBuilder não fecha com WM_CLOSE (02/12/2026, o TRCT; 10/12/2026, a folha da 49): o fechar do sistema,
    o Esc com ela na frente e, por último, o WM_CLOSE."""
    import alterdata_processo as _p
    for jeito in ('sistema', 'esc', 'close'):
        try:
            if jeito == 'sistema':
                win32gui.PostMessage(pv, win32con.WM_SYSCOMMAND, win32con.SC_CLOSE, 0)
            elif jeito == 'esc':
                win32gui.ShowWindow(pv, win32con.SW_SHOW)
                if not _p.principal_ou_login(pv):
                    _p.trazer_para_frente(pv)
                    time.sleep(.3)
                    if win32gui.GetForegroundWindow() == pv:
                        keyboard.send_keys('{ESC}')
            else:
                win32gui.PostMessage(pv, win32con.WM_CLOSE, 0, 0)
        except Exception:
            pass
        if esperar(lambda: not win32gui.IsWindow(pv) or not win32gui.IsWindowVisible(pv), 5):
            return True
    diag('a visualização não fechou')
    return False


def limpar_sobras():
    """O que sobrou de uma vez anterior (o Imprimir, a visualização, a Impressão de Processos): fecha tudo, sem gravar."""
    for cls, oque in ((IMPRIMIR, 'o Imprimir'), (VISUALIZACAO, 'a visualização'), (TELA, 'a Impressão de Processos')):
        h = janela(cls)
        if h:
            passo('fechando ' + oque + ' da vez anterior')
            if cls == VISUALIZACAO:
                fechar_visualizacao(h)
            else:
                fechar(h, oque)
    for cls in (IMPRIMIR, VISUALIZACAO, TELA):
        if janela(cls):
            falhar('a janela ' + cls + ' da vez anterior não fechou')


# ---------------------------------------------------------------- o caminho
def abrir_relatorios(dp):
    import alterdata_faixa as fx
    import alterdata_processo as proc
    if not dp_respondendo(dp):
        falhar('o DP ficou "Não está respondendo" por 4 min')
    n = proc.tirar_outros_da_frente(dp, log=lambda t: None)
    if n:
        passo('o DP na frente, sem minimizar os outros programas')
    win32gui.ShowWindow(dp, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(dp)
    time.sleep(.6)
    import alterdata_dp_janela as dj
    passo('Folha › Relatórios da Folha e Adiantamento')

    def clicar():
        try:
            fx.aba(_W(dp), 'Folha')
            fx.botao(_W(dp), 'Relatórios da Folha e Adiantamento', pedacos=('relat', 'folha'))
        except Exception as e:
            falhar('não achei Folha › Relatórios da Folha e Adiantamento: ' + str(e)[:300])
    h = dj.abrir_pela_faixa(dp, clicar, lambda: janela(TELA), passo)
    if not h:
        falhar('cliquei em Relatórios da Folha e a "Impressão de Processos" não abriu')
    # o Vitor teve de clicar na miniatura da barra de tarefas: a janela abre atrás; traz para a frente
    try:
        proc.trazer_para_frente(h)
    except Exception:
        pass
    time.sleep(1.5)
    return h


def por_nome(h, alvo, tipos=None, segundos=15):
    def achar():
        for e in itens(h):
            if norm(nome(e)).startswith(norm(alvo)) and (not tipos or tipo(e) in tipos):
                return e
        return None
    return esperar(achar, segundos)


def _raiz_no_ponto(x, y):
    try:
        return win32gui.GetAncestor(win32gui.WindowFromPoint((int(x), int(y))), 2)   # GA_ROOT
    except Exception:
        return 0


def na_frente(h, x, y):
    """O ponto (x, y) tem de cair na Impressão de Processos (10/12/2026, na 49: a janela abriu atrás do DP, o clique no Recibo caiu
    no DP e a seleção nunca apareceu). Não cai: traz a Impressão para a frente e olha de novo; não deu, para e diz."""
    import alterdata_processo as proc
    for _ in range(3):
        raiz = _raiz_no_ponto(x, y)
        if raiz == h:
            return
        # a dica (o "hint") de um botão em cima do ponto (10/12/2026, na 49: a TcxHintWindow do Recibo): tira o mouse de cima e,
        # se ainda estiver lá, clica assim mesmo (a dica some no clique)
        if 'hint' in classe(raiz).lower() or classe(raiz) == 'tooltips_class32':
            try:
                x0, y0, _, _ = win32gui.GetWindowRect(h)
                mouse.move(coords=(x0 + 40, y0 + 12))
            except Exception:
                pass
            time.sleep(.6)
            r2 = _raiz_no_ponto(x, y)
            if r2 == h or 'hint' in classe(r2).lower() or classe(r2) == 'tooltips_class32':
                return
            continue
        try:
            proc.trazer_para_frente(h)
        except Exception:
            pass
        time.sleep(.6)
    outra = _raiz_no_ponto(x, y)
    falhar('a "Impressão de Processos" não veio para a frente (no ponto do clique está ' + classe(outra) + ' "' + texto(outra)[:60] + '")')


def clicar_item(e, oque, h=None):
    x, y = meio(e)
    if h:
        na_frente(h, x, y)
    print('CLIQUE: ' + oque, flush=True)
    mouse.click(coords=(x, y))
    time.sleep(.8)


def radio_win32(h, comeco):
    """A opção pelo Windows (TcxRadioButton é uma janela de verdade), quando a árvore da acessibilidade não a mostra."""
    for c in filhos(h):
        try:
            if classe(c) == 'TcxRadioButton' and win32gui.IsWindowVisible(c) and norm(texto(c)).startswith(norm(comeco)[:50]):
                return c
        except Exception:
            continue
    return None


def avancar(h, oque):
    bt = esperar(lambda: filho(h, 'TcxButton', '&Avançar') or filho(h, 'TcxButton', 'Avançar'), 15)
    if not bt:
        falhar('não achei o Avançar (' + oque + ')')
    passo('Avançar')
    clicar_janela(bt, 'Avançar (' + oque + ')')
    time.sleep(1.5)
    if not dp_respondendo(h, 120):
        falhar('o DP ficou "Não está respondendo" depois do Avançar (' + oque + ')')
    aviso = avisos_do_dp(h)
    if aviso:
        falhar('depois do Avançar (' + oque + '), o DP avisou: ' + aviso)


def marcado(e):
    try:
        return e.get_toggle_state() == 1
    except Exception:
        return None


def pagina(h):
    """A página do assistente que está à mostra (TPage visível): TipoFerias, SelecaoReciboFerias, ParametrosFeriasZeradas..."""
    for c in filhos(h):
        try:
            if classe(c) == 'TPage' and win32gui.IsWindowVisible(c):
                return texto(c)
        except Exception:
            continue
    return ''


def _botao_exato(h, *nomes):
    for n in nomes:
        c = filho(h, 'TcxButton', n)
        if c:
            return c
    return None


def _janelas_dentro(h):
    return ' | '.join(sorted({classe(c) + ('"' + texto(c)[:40] + '"' if texto(c) else '') for c in filhos(h) if win32gui.IsWindowVisible(c)}))[:1200]


def _campos_do_periodo(h):
    """Os campos do período (TcxCustomInnerTextEdit dentro da TSelecaoPeriodo), da esquerda para a direita: o início e o fim
    (10/12/2026, na 49: o primeiro da lista do Windows era o fim, e o mês digitado ali voltava no ENTER)."""
    r = []
    for p in filhos(h):
        try:
            if classe(p) == 'TSelecaoPeriodo' and win32gui.IsWindowVisible(p):
                r += [c for c in filhos(p) if classe(c) == 'TcxCustomInnerTextEdit' and win32gui.IsWindowVisible(c)]
        except Exception:
            continue
    return sorted(set(r), key=lambda c: (win32gui.GetWindowRect(c)[1] // 20, win32gui.GetWindowRect(c)[0]))


def selecionar(h):
    # a Impressão pode abrir numa página de outra vez: volta até a primeira (TipoImpressao)
    for _ in range(6):
        pg = pagina(h)
        if not pg or pg == 'TipoImpressao':
            break
        vt = _botao_exato(h, '&Voltar', 'Voltar')
        if not vt or not win32gui.IsWindowEnabled(vt):
            break
        passo('Voltar (a Impressão estava em ' + pg + ')')
        clicar_janela(vt, 'Voltar')
        time.sleep(1)
    if GERAL:
        # 18/12/2026, o "COMO PUXAR RECIBO PRO-LABORE" que o Vitor gravou: a "Folha Geral" fica na primeira página (TipoImpressao), ao
        # lado da Folha de Pagamento; na página seguinte (TipoListagemFolhaGeral), nos Processos, desmarca "Todos" e marca só a
        # "Folha de Sócios"; depois o botão "Listagem" leva ao período
        fg = esperar(lambda: _botao_exato(h, 'Folha Geral', '&Folha Geral'), 15)
        if not fg:
            diag('a página: ' + pagina(h))
            diag('as janelas dentro: ' + _janelas_dentro(h))
            falhar('não achei a "Folha Geral" na Impressão de Processos')
        passo('Folha Geral')
        clicar_janela(fg, 'Folha Geral')
        if not esperar(lambda: _botao_exato(h, 'Listagem', '&Listagem'), 15):
            diag('a página depois da Folha Geral: ' + pagina(h))
            diag('as janelas dentro: ' + _janelas_dentro(h))
            falhar('cliquei na Folha Geral e o botão "Listagem" não apareceu; a página é ' + (pagina(h) or '?'))
        time.sleep(.5)
        so_socios(h, processos=True)
        if not SOCIOS['marcado']:
            falhar('não consegui deixar só a "Folha de Sócios" marcada nos Processos da Folha Geral')
        passo('Listagem')
        clicar_janela(_botao_exato(h, 'Listagem', '&Listagem'), 'Listagem')
    else:
        fp = esperar(lambda: _botao_exato(h, 'Folha de Pagamento', '&Folha de Pagamento'), 15)
        if not fp:
            diag('a página: ' + pagina(h))
            diag('as janelas dentro: ' + _janelas_dentro(h))
            falhar('não achei a "Folha de Pagamento" na Impressão de Processos')
        passo('Folha de Pagamento')
        clicar_janela(fp, 'Folha de Pagamento')
        fo = esperar(lambda: pagina(h) == 'TipoListagem' and _botao_exato(h, 'Folha', '&Folha'), 15)
        if not fo:
            diag('a página depois da Folha de Pagamento: ' + pagina(h))
            diag('as janelas dentro: ' + _janelas_dentro(h))
            falhar('cliquei na Folha de Pagamento e o botão "Folha" (TipoListagem) não apareceu; a página é ' + (pagina(h) or '?'))
        passo('Folha')
        clicar_janela(fo, 'Folha')
    eds = esperar(lambda: _campos_do_periodo(h), 15)
    if not eds:
        diag('a página depois da Folha: ' + pagina(h))
        diag('as janelas dentro: ' + _janelas_dentro(h))
        falhar('não achei o período da folha (a página é ' + (pagina(h) or '?') + ')')
    # 10/12/2026, na 49: o mês digitado não pegou (caiu no campo do fim) e a folha saiu do mês de hoje. Agora: o início (o campo da
    # esquerda) com o dia 1 e o fim (o da direita) com o último dia do mês, lidos pelo UI Automation, e só segue com os dois na tela
    import calendar
    MA = ATE if GERAL else INICIO[2:]
    FIM = '%02d' % calendar.monthrange(int(MA[2:]), int(MA[:2]))[1] + MA
    def datas_na_tela():
        return [''.join(ch for ch in valor(e) if ch.isdigit()) for e in itens(h) if tipo(e) == 'Edit' and sum(ch.isdigit() for ch in valor(e)) >= 8]

    def ok():
        ds = datas_na_tela()
        return INICIO in ds and (len(eds) < 2 or FIM in ds)

    def digitar(ed, data, oque):
        for jeito in ('{HOME}', '^a', '{HOME}+{END}{DEL}{HOME}'):
            x0, y0, x1, y1 = win32gui.GetWindowRect(ed)
            na_frente(h, (x0 + x1) // 2, (y0 + y1) // 2)
            clicar_janela(ed, oque)
            time.sleep(.3)
            keyboard.send_keys(jeito + data, pause=0.05)
            time.sleep(.5)
            if data in datas_na_tela():
                return True
        return False
    passo('período ' + INICIO + ' a ' + FIM)
    if not digitar(eds[0], INICIO, 'início do período'):
        falhar('o início ' + INICIO + ' não ficou no período (na tela: ' + ' | '.join(datas_na_tela()) + ')')
    if len(eds) > 1 and not digitar(eds[1], FIM, 'fim do período'):
        falhar('o fim ' + FIM + ' não ficou no período (na tela: ' + ' | '.join(datas_na_tela()) + ')')
    keyboard.send_keys('{TAB}', pause=0.05)
    time.sleep(.8)
    diag('o período na tela: ' + ' | '.join(datas_na_tela()))
    # 18/12/2026, a 429 no pró-labore: na Folha Geral, sair do início com o TAB põe o fim no último dia do mesmo mês (31/01), por
    # cima do fim já digitado. Então o fim entra de novo depois do TAB, e sem outro TAB (o Avançar sai do campo)
    for _ in range(2):
        if ok() or len(eds) < 2:
            break
        passo('o fim voltou para ' + ' | '.join(datas_na_tela()) + '; digitando o fim de novo')
        digitar(eds[1], FIM, 'fim do período')
        time.sleep(.6)
        diag('o período na tela: ' + ' | '.join(datas_na_tela()))
    if not ok():
        falhar('o período não ficou de ' + INICIO + ' a ' + FIM + ' (na tela: ' + ' | '.join(datas_na_tela()) + ')')
    passo('o período na tela: ' + INICIO[:2] + '/' + INICIO[2:4] + '/' + INICIO[4:] + ' a ' + FIM[:2] + '/' + FIM[2:4] + '/' + FIM[4:])
    if GERAL:
        so_socios(h)
    avancar(h, 'período da folha')
    if GERAL:
        time.sleep(1)
        so_socios(h)


def so_socios(h, processos=False):
    """Na Folha Geral, só a opção de sócios marcada (as outras caixas de quem entra na folha, desmarcadas). Nos Processos
    (processos=True, a página TipoListagemFolhaGeral), como o Vitor: desmarca "Todos" e todo outro processo, marca a "Folha de Sócios"."""
    def ler():
        cxs = [e for e in itens(h) if tipo(e) in ('CheckBox', 'RadioButton') and nome(e)]
        return cxs, [e for e in cxs if 's' + 'ocio' in norm(nome(e))]
    cxs, soc = ler()
    diag('as opções na página ' + (pagina(h) or '?') + ': ' + ' | '.join(tipo(e)[0] + ':' + nome(e)[:40] + '=' + str(marcado(e)) for e in cxs)[:1500])
    if not soc:
        return
    if processos:
        for e in cxs:
            if norm(nome(e)).strip() == 'todos' and marcado(e):
                clicar_item(e, 'desmarcar Todos', h)
                time.sleep(.6)
        cxs, soc = ler()
    for e in cxs:
        quero = e in soc
        if e not in soc and tipo(e) == 'RadioButton':
            continue
        chaves = ('liquido', 'salario', 'adiantamento', 'ferias', 'rescis', 'autonom', 'complementar', 'resilic', 'todos') if processos \
            else ('funcion', 'autonom', 'empregad', 'estagi', 'contribuint', 'diretor', 'aprendiz', 'socio')
        if e not in soc and not any(k in norm(nome(e)) for k in chaves):
            continue
        if marcado(e) is not quero:
            clicar_item(e, ('marcar ' if quero else 'desmarcar ') + nome(e), h)
            time.sleep(.4)
    cxs, soc = ler()
    if processos:
        diag('os processos depois: ' + ' | '.join(nome(e)[:30] + '=' + str(marcado(e)) for e in cxs)[:1500])
    SOCIOS['marcado'] = bool(soc) and all(marcado(e) for e in soc)
    passo('só sócios: ' + ', '.join(nome(e) for e in soc))


def empresa(h):
    def campo():
        for e in itens(h):
            if tipo(e) == 'Edit' and cls_uia(e) == 'TcxCustomInnerTextEdit':
                return e
        return None
    ed = esperar(campo, 15)
    if not ed:
        diag('os campos: ' + ' | '.join(cls_uia(e) for e in itens(h) if tipo(e) == 'Edit')[:800])
        falhar('não achei o Código na Seleção de Empresas')
    passo('empresa ' + CODIGO)
    na_frente(h, *meio(ed))
    mouse.click(coords=meio(ed))
    time.sleep(.2)
    keyboard.send_keys('{END}+{HOME}{DEL}' + str(int(CODIGO)) + '{ENTER}{ENTER}{ENTER}', pause=0.06)
    time.sleep(1.5)
    # 10/12/2026, na 49: a folha veio só com um funcionário (o de código mais baixo); o que a página mostra depois dos ENTERs
    campos = [classe(c) + '="' + texto(c)[:30] + '"' for c in filhos(h) if win32gui.IsWindowVisible(c) and classe(c) in ('TcxCustomInnerTextEdit', 'TEdit', 'TcxCheckBox', 'TcxRadioButton', 'TCheckBox', 'TRadioButton', 'TLabel', 'TcxLabel') and texto(c).strip()]
    passo('a página da empresa: ' + (pagina(h) or '?') + ' · ' + ' | '.join(campos)[:160])
    diag('a página da empresa: ' + (pagina(h) or '?') + ' · ' + ' | '.join(campos)[:1000])
    aviso = avisos_do_dp(h)
    if aviso:
        falhar('depois da empresa, o DP avisou: ' + aviso)
    # até o Visualizar (10/12/2026, na 49: o ENTER depois do código às vezes já avança, e um Avançar a mais passava da página do
    # Visualizar): olha antes de cada Avançar e anota as páginas por onde passou
    def achar_vis():
        return filho(h, 'TcxButton', '&Visualizar') or filho(h, 'TcxButton', 'Visualizar')
    paginas = []
    vis = esperar(achar_vis, 4)
    for _ in range(4):
        if vis:
            break
        paginas.append(pagina(h) or '?')
        bt = filho(h, 'TcxButton', '&Avançar') or filho(h, 'TcxButton', 'Avançar')
        if not bt or not win32gui.IsWindowEnabled(bt):
            break
        avancar(h, 'empresa' if len(paginas) == 1 else 'até o Visualizar')
        vis = esperar(achar_vis, 15)
    if not vis:
        diag('as páginas: ' + ' › '.join(paginas + [pagina(h) or '?']))
        diag('os botões: ' + ' | '.join(sorted({texto(c) + ('' if win32gui.IsWindowEnabled(c) else ' (apagado)') for c in filhos(h) if classe(c) == 'TcxButton' and win32gui.IsWindowVisible(c)}))[:800])
        diag('as janelas dentro: ' + ' | '.join(sorted({classe(c) + ('"' + texto(c)[:40] + '"' if texto(c) else '') for c in filhos(h) if win32gui.IsWindowVisible(c)}))[:1200])
        falhar('não achei o Visualizar (a página é ' + (pagina(h) or '?') + ')')
    passo('Visualizar')
    clicar_janela(vis, 'Visualizar')
    import win32process
    pid = win32process.GetWindowThreadProcessId(h)[1]

    def do_dp():
        r = []
        def cb(w, _):
            try:
                if win32gui.IsWindowVisible(w) and win32process.GetWindowThreadProcessId(w)[1] == pid:
                    r.append(w)
            except Exception:
                pass
            return True
        win32gui.EnumWindows(cb, None)
        return r
    antes = set(do_dp())

    def a_visualizacao():
        p = janela(VISUALIZACAO)
        if p:
            return p
        # 18/12/2026, a Folha Geral do pró-labore: a visualização pode vir noutra classe; qualquer janela nova do DP com cara de
        # visualização (Preview/Visualiza no nome da classe ou no título) serve
        for w in do_dp():
            if w not in antes and any(k in (classe(w) + ' ' + texto(w)).lower() for k in ('preview', 'visualiz')):
                return w
        return None
    prev = esperar(a_visualizacao, 240, 1)
    if not prev:
        diag('as janelas do DP: ' + ' | '.join(classe(w) + '"' + texto(w)[:40] + '"' for w in do_dp())[:1500])
        aviso = avisos_do_dp(h)
        falhar('a visualização da folha não abriu' + (' (o DP avisou: ' + aviso + ')' if aviso else ''))
    time.sleep(3)
    return prev


def exportar(prev):
    global DESTINO
    from pywinauto.controls.win32_controls import ComboBoxWrapper, EditWrapper
    win32gui.ShowWindow(prev, win32con.SW_MAXIMIZE)
    time.sleep(1)
    its = itens(prev)
    bts = sorted([e for e in its if tipo(e) == 'Button' and caixa(e)[1] - win32gui.GetWindowRect(prev)[1] < 160], key=lambda e: caixa(e)[0])
    if not bts:
        falhar('não achei o Imprimir na visualização')
    passo('Imprimir (para arquivo)')
    d = None
    for tentativa in range(3):
        try:
            win32gui.SetForegroundWindow(prev)
        except Exception:
            pass
        mouse.click(coords=meio(bts[0]))
        d = esperar(lambda: janela(IMPRIMIR), 15)
        if d:
            break
        diag('o Imprimir não abriu na tentativa ' + str(tentativa + 1))
    if not d:
        falhar('a janela Imprimir não abriu')
    time.sleep(.8)
    caixas = [c for c in filhos(d) if classe(c) == 'TCheckBox']
    certas = sorted([c for c in caixas if norm(texto(c)) in ('imprimir para arquivo', 'cbxprinttofile')], key=lambda c: win32gui.GetWindowRect(c)[1])
    cb = certas[-1] if certas else None

    def combo_arquivo():
        for c in filhos(d):
            if classe(c) == 'TComboBox':
                try:
                    if any('arquivo' in norm(x) or 'file' in norm(x) for x in ComboBoxWrapper(c).item_texts()):
                        return c
                except Exception:
                    pass
        return None
    cx = combo_arquivo()
    for _ in range(4):
        if cx and win32gui.IsWindowEnabled(cx):
            break
        if cb and not win32gui.SendMessage(cb, win32con.BM_GETCHECK, 0, 0):
            print('CLIQUE: Imprimir para arquivo', flush=True)
            win32gui.PostMessage(cb, win32con.BM_CLICK, 0, 0)
        time.sleep(.8)
        cx = combo_arquivo()
    if not cx or not win32gui.IsWindowEnabled(cx):
        diag('as caixinhas do Imprimir: ' + ' | '.join('"' + texto(c) + '"' for c in caixas))
        falhar('o "Imprimir para arquivo" não ligou o tipo do arquivo')
    tipos = ComboBoxWrapper(cx).item_texts()
    diag('os tipos do arquivo: ' + ' | '.join(tipos))
    # 10/12/2026, na 49: o "Xlsx Dados Arquivo" traz só as verbas, sem o cabeçalho de cada recibo (o funcionário, o gozo). O
    # "XLS Relatório Arquivo" (o do TRCT) mantém o desenho do recibo; sem ele, outro de relatório, e só por último os de dados
    rel = [x for x in tipos if 'relat' in norm(x) and 'xls' in norm(x)]
    pref = sorted(rel, key=lambda x: (norm(x) != 'xls relatorio arquivo', 'xlsx' in norm(x))) + [x for x in tipos if 'xls' in norm(x) and x not in rel]
    if not pref:
        falhar('não achei o "XLS Relatório Arquivo" (tipos: ' + ' | '.join(tipos) + ')')
    FORMATO['tipo'] = pref[0]
    DESTINO = os.path.splitext(DESTINO)[0] + ('.xlsx' if 'xlsx' in norm(pref[0]) else '.xls')
    try:
        ComboBoxWrapper(cx).select(pref[0])
    except Exception as e:
        falhar('não escolhi o tipo do arquivo: ' + type(e).__name__)
    passo('formato ' + pref[0])
    time.sleep(.6)

    def texto_do_campo(c):
        try:
            return EditWrapper(c).text_block()
        except Exception:
            return ''

    def onde_do_arquivo():
        ty = win32gui.GetWindowRect(cx)[1]
        cands = sorted([c for c in filhos(d) if classe(c) == 'TEdit' and win32gui.IsWindowVisible(c) and win32gui.GetWindowRect(c)[1] > ty],
                       key=lambda c: win32gui.GetWindowRect(c)[1] - ty)
        for c in cands:
            t = texto_do_campo(c)
            if '\\' in t or t.lower().endswith(('.xls', '.xlsx', '.pdf', '.txt', '.csv')):
                return c
        return cands[0] if cands else None
    onde = esperar(onde_do_arquivo, 5)
    if not onde:
        falhar('não achei o "Onde" do arquivo')
    if os.path.exists(DESTINO):
        os.remove(DESTINO)
    try:
        EditWrapper(onde).set_edit_text(DESTINO)
    except Exception:
        win32gui.SendMessage(onde, win32con.WM_SETTEXT, 0, DESTINO)
    time.sleep(.4)
    if os.path.basename(DESTINO).lower() not in texto_do_campo(onde).lower():
        falhar('o "Onde" não ficou com o arquivo pedido (' + texto_do_campo(onde) + ')')
    ok = filho(d, 'TButton', 'OK')
    if not ok:
        falhar('não achei o OK do Imprimir')
    passo('salvando a planilha')
    clicar_janela(ok, 'OK (salvar a planilha)')
    if not esperar(lambda: os.path.exists(DESTINO) and os.path.getsize(DESTINO) > 0, 180, .7):
        falhar('a planilha não apareceu em ' + DESTINO)
    t0 = -1
    while os.path.getsize(DESTINO) != t0:   # espera terminar de escrever
        t0 = os.path.getsize(DESTINO)
        time.sleep(1)


try:
    if not CODIGO.isdigit() or len(INICIO) != 8 or not INICIO.isdigit() or not DESTINO:
        fim(ok=False, erro='uso: alterdata_folha_dp.py <código> <01mmaaaa> <destino>')
    os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    try:
        dp = abrir.garantir('dp', log=lambda t: print(t, flush=True))
    except abrir.Falha as e:
        fim(ok=False, erro=str(e))
    limpar_sobras()
    tela = abrir_relatorios(dp)
    selecionar(tela)
    prev = empresa(tela)
    exportar(prev)
    # fecha o que abriu (a próxima vez começa limpa); nada foi gravado no DP
    if janela(VISUALIZACAO):
        fechar_visualizacao(janela(VISUALIZACAO))
    fechar(janela(TELA), TELA)
    passo('folha geral (sócios) salva' if GERAL else 'folha de pagamento salva')
    if GERAL and not SOCIOS['marcado']:
        diag('não achei a opção de sócios: a folha saiu com todos')
    fim(ok=True, arquivo=DESTINO, formato=FORMATO['tipo'], bytes=os.path.getsize(DESTINO), geral=GERAL, socios=SOCIOS['marcado'])
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
