# A Conferência INSS por Funcionário do Departamento Pessoal do Alterdata em planilha (10/12/2026, o "PESQUISAR INSS POR
# FUNCIONARIO" que o Vitor gravou; "mete bala"). O caminho gravado:
#   1. o DP (aberto, ou pelo WPHD: alterdata_abrir.py); a aba eSocial › "Conferências eSocial (Pré-fechamento)";
#   2. na "Conferências eSocial": a Empresa (o código + ENTER), o Mês/ano (MMAAAA + ENTER) e Filtrar;
#   3. Relatórios › "Conferência INSS por Funcionário" › Avançar › Concluir;
#   4. na "Visualizando impressão", Imprimir: "Imprimir para arquivo", o tipo "Xlsx Dados Arquivo", o arquivo no destino; OK.
# Só gera o relatório: não grava nada no DP.
#
# Uso: python alterdata_inss_funcionario.py <código> <MMAAAA> <destino .xlsx>
#   → RESULTADO: {"ok": true, "arquivo": "...", "bytes": n, "formato": "Xlsx Dados Arquivo"}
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
MESANO = ARGS[1] if len(ARGS) > 1 else ''
DESTINO = ARGS[2] if len(ARGS) > 2 else ''
uia = Desktop(backend='uia')
FORMATO = {'tipo': ''}

TELA = 'TfrmPreFechamentoTela'               # a "Conferências eSocial"
RELATORIOS = 'TPreFechamentoRelatoriosTela'  # a "Relatórios de Valores do eSocial"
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
        caminho, _ = alterdata_tela.foto(os.environ.get('ALTERDATA_TELA') or os.path.dirname(DESTINO), 'inss-funcionario')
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
    print('CLIQUE: ' + oque, flush=True)
    x0, y0, x1, y1 = win32gui.GetWindowRect(c)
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


def limpar_sobras():
    """O que sobrou de uma vez anterior (o Imprimir, a visualização, os Relatórios, a Conferências eSocial): fecha tudo, sem gravar."""
    for cls, oque in ((IMPRIMIR, 'o Imprimir'), (VISUALIZACAO, 'a visualização'), (RELATORIOS, 'os Relatórios de Valores do eSocial'), (TELA, 'a Conferências eSocial')):
        h = janela(cls)
        if h:
            passo('fechando ' + oque + ' da vez anterior')
            fechar(h, oque)
    for cls in (IMPRIMIR, VISUALIZACAO, RELATORIOS, TELA):
        if janela(cls):
            falhar('a janela ' + cls + ' da vez anterior não fechou')


# ---------------------------------------------------------------- o caminho
def abrir_conferencias(dp):
    import alterdata_faixa as fx
    import alterdata_processo as proc
    if not dp_respondendo(dp):
        falhar('o DP ficou "Não está respondendo" por 4 min')
    n = proc.tirar_outros_da_frente(dp, log=lambda t: None)
    if n:
        passo('minimizei ' + str(n) + ' janela(s) de outro programa do Alterdata que estava(m) na frente do DP')
    win32gui.ShowWindow(dp, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(dp)
    time.sleep(.6)
    import alterdata_dp_janela as dj
    passo('eSocial › Conferências eSocial (Pré-fechamento)')

    def clicar():
        try:
            fx.aba(_W(dp), 'eSocial')
            fx.botao(_W(dp), 'Conferências eSocial (Pré-fechamento)', pedacos=('confer', 'esocial', 'fechamento'))
        except Exception as e:
            falhar('não achei eSocial › Conferências eSocial (Pré-fechamento): ' + str(e)[:300])
    h = dj.abrir_pela_faixa(dp, clicar, lambda: janela(TELA), passo, segundos=45)
    if not h:
        falhar('cliquei em Conferências eSocial e a janela não abriu')
    time.sleep(1.5)
    return h


def campo(h, dentro):
    """O Edit de dentro do quadro (TSelecaoEmpresa, TSelecaoMesAno), pelo UI Automation."""
    for e in itens(h):
        if cls_uia(e) == dentro:
            eds = [x for x in itens_de(e) if tipo(x) == 'Edit']
            if eds:
                return eds[0]
    return None


def itens_de(e):
    try:
        return [x for x in e.descendants() if x.is_visible()]
    except Exception:
        return []


def filtrar(h):
    emp = esperar(lambda: campo(h, 'TSelecaoEmpresa'), 15)
    if not emp:
        diag('os quadros: ' + ' | '.join(sorted({cls_uia(e) for e in itens(h)}))[:1200])
        falhar('não achei a Empresa na Conferências eSocial')
    passo('empresa ' + CODIGO)
    mouse.click(coords=meio(emp))
    time.sleep(.2)
    keyboard.send_keys('{END}+{HOME}{DEL}' + str(int(CODIGO)) + '{ENTER}', pause=0.04)
    time.sleep(2)
    if not dp_respondendo(h, 120):
        falhar('o DP ficou "Não está respondendo" depois da empresa')
    aviso = avisos_do_dp(h)
    if aviso:
        falhar('depois da empresa, o DP avisou: ' + aviso)
    ma = esperar(lambda: campo(h, 'TSelecaoMesAno'), 10)
    if not ma:
        falhar('não achei o Mês/ano na Conferências eSocial')
    passo('mês/ano ' + MESANO[:2] + '/' + MESANO[2:])
    mouse.click(coords=meio(ma))
    time.sleep(.2)
    keyboard.send_keys('{HOME}' + MESANO + '{ENTER}', pause=0.05)
    time.sleep(1)
    lido = valor(ma)
    diag('o mês/ano na tela: ' + (lido or '(sem leitura)'))
    digitos = ''.join(ch for ch in lido if ch.isdigit())
    if digitos and digitos != MESANO:
        falhar('o mês/ano na tela (' + lido + ') não é o pedido (' + MESANO[:2] + '/' + MESANO[2:] + ')')
    b = filho(h, 'TcxButton', 'Filtrar')
    if not b:
        falhar('não achei o Filtrar')
    passo('Filtrar')
    clicar_janela(b, 'Filtrar')
    time.sleep(2)
    if not dp_respondendo(h):
        falhar('o DP ficou "Não está respondendo" por 4 min depois do Filtrar')
    aviso = avisos_do_dp(h)
    if aviso:
        falhar('depois do Filtrar, o DP avisou: ' + aviso)


def relatorio(h):
    import alterdata_faixa as fx
    passo('Relatórios')
    b = fx.botao_da_janela(_W(h), 'Relatórios')
    if b:
        fx.clicar(b)
    else:
        try:
            fx.botao(_W(h), 'Relatórios')
        except Exception as e:
            falhar('não achei o Relatórios na Conferências eSocial: ' + str(e)[:300])
    r = esperar(lambda: janela(RELATORIOS), 60, .5)
    if not r:
        falhar('cliquei em Relatórios e a "Relatórios de Valores do eSocial" não abriu')
    time.sleep(1)
    alvo = esperar(lambda: next((e for e in itens(r) if norm(nome(e)) == 'conferencia inss por funcionario'), None), 10)
    if not alvo:
        diag('as opções: ' + ' | '.join(nome(e) for e in itens(r) if tipo(e) == 'RadioButton')[:1200])
        falhar('não achei a "Conferência INSS por Funcionário"')
    passo('Conferência INSS por Funcionário')
    print('CLIQUE: Conferência INSS por Funcionário', flush=True)
    try:
        alvo.select()
    except Exception:
        mouse.click(coords=meio(alvo))
    time.sleep(.8)
    for rotulo in ('Avançar', 'Concluir'):
        bt = esperar(lambda: filho(r, 'TcxButton', rotulo), 20)
        if not bt:
            falhar('não achei o ' + rotulo + ' nos Relatórios')
        passo(rotulo)
        clicar_janela(bt, rotulo)
        time.sleep(1.5)
        aviso = avisos_do_dp(r)
        if aviso:
            falhar('depois do ' + rotulo + ', o DP avisou: ' + aviso)
    prev = esperar(lambda: janela(VISUALIZACAO), 240, 1)
    if not prev:
        aviso = avisos_do_dp(h)
        falhar('a visualização da Conferência INSS por Funcionário não abriu' + (' (o DP avisou: ' + aviso + ')' if aviso else ''))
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
    # o que o Vitor escolheu: "Xlsx Dados Arquivo"; sem ele, outro xlsx/xls de dados
    pref = [x for x in tipos if norm(x) == 'xlsx dados arquivo'] + [x for x in tipos if 'xlsx' in norm(x)] + [x for x in tipos if 'xls' in norm(x)]
    if not pref:
        falhar('não achei o "Xlsx Dados Arquivo" (tipos: ' + ' | '.join(tipos) + ')')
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
    if not CODIGO.isdigit() or len(MESANO) != 6 or not MESANO.isdigit() or not DESTINO:
        fim(ok=False, erro='uso: alterdata_inss_funcionario.py <código> <MMAAAA> <destino>')
    os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    try:
        dp = abrir.garantir('dp', log=lambda t: print(t, flush=True))
    except abrir.Falha as e:
        fim(ok=False, erro=str(e))
    limpar_sobras()
    tela = abrir_conferencias(dp)
    filtrar(tela)
    prev = relatorio(tela)
    exportar(prev)
    # fecha o que abriu (a próxima vez começa limpa); nada foi gravado no DP
    for cls in (VISUALIZACAO, RELATORIOS, TELA):
        fechar(janela(cls), cls)
    passo('Conferência INSS por Funcionário salva')
    fim(ok=True, arquivo=DESTINO, formato=FORMATO['tipo'], bytes=os.path.getsize(DESTINO))
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
