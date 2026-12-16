# As notas do Fiscal para o Contábil (07/12/2026, as duas rotinas que o Vitor gravou): "importar" (Fiscal › Contábil › Exportar para o
# Contábil) e "desmarcar" (Fiscal › Contábil › Desmarcar Exportação). A regra dele: ao importar, o Alterdata marca a nota como importada,
# e nota importada não importa de novo; para reimportar, primeiro desmarca. As duas usam a mesma janela (TfrmExportacaoContabil):
#   Seleção de empresas (o código e Enter) › Avançar › Opções (o período e UM tipo)
#   desmarcar: › Desmarcar
#   importar: Aglutinar os valores das notas desmembradas e Gerar Lote no Sistema Contábil marcados › Avançar › a descrição do lote › Exportar
#   no fim, o aviso dos logs (OK) e Fechar.
#
# Uso: python alterdata_integracao_contabil.py <importar|desmarcar> <entradas|saidas|prestados|tomados> <código> <início> <fim> <pasta>
#      [--lote=ENTRADAS 10/2026] [--simular]
#   --lote: o nome do lote (só no importar, obrigatório: o robô não inventa lote); --simular: preenche, tira a foto e cancela.
# O robô só aperta o botão final com tudo lido de volta na tela: uma empresa só na lista, as duas datas, só o tipo pedido marcado e, no
# importar, "Liberar lançamentos" em Não. O que não dá para ler, ele não supõe: para antes. Escreve PASSO:/CLIQUE:/DIAG:/RESULTADO:.
import ctypes
import glob
import json
import os
import re
import sys
import tempfile
import time
import unicodedata

import win32con
import win32gui
import win32ui
from pywinauto import Desktop, keyboard, mouse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_abrir as abrir  # noqa: E402
import alterdata_faixa as fx  # noqa: E402
import alterdata_processo as proc  # noqa: E402
import alterdata_tela as tela  # noqa: E402
import alterdata_vez as vez  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
LOTE = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--lote=')), '').strip()
SIMULAR = '--simular' in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
ACAO, TIPO, CODIGO, INICIO, FIM, PASTA = (ARGS + [''] * 6)[:6]
FORM = 'TfrmExportacaoContabil'
TIPOS = {'entradas': 'Entrada', 'saidas': 'Saída', 'prestados': 'ISS', 'tomados': 'ISS Tomador'}
BOTAO_DA_FAIXA = {'importar': 'Exportar para o Contábil', 'desmarcar': 'Desmarcar Exportação'}
BOTAO_FINAL = {'importar': 'Exportar', 'desmarcar': 'Desmarcar'}
AGLUTINAR = 'Aglutinar os valores das notas desmembradas'
GERAR_LOTE = 'Gerar Lote no Sistema Contábil Alterdata'
LOGS = os.path.join(os.path.dirname(os.path.dirname(proc.CONTABIL)), 'Fiscal', 'Log_Integracao_Contabil')
PRINCIPAL = {'h': None}
MARCA = os.path.join(tempfile.gettempdir(), 'nads-integracao-contabil.json')   # a janela que o robô abriu e ainda não apertou o botão final
ABRI = {'sim': False, 'apertou': False}   # a janela é do robô; o botão final já foi apertado


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    print('CLIQUE: ' + t, flush=True)


def diag(t):
    t = ' '.join(str(t).split())
    while t:
        print('DIAG: ' + t[:260], flush=True)
        t = t[260:]


def fim(**r):
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)


def norm(t):
    t = unicodedata.normalize('NFD', str(t or '').replace('&', ''))
    return ' '.join(''.join(c for c in t if unicodedata.category(c) != 'Mn').lower().split())


def classe(h):
    try:
        return win32gui.GetClassName(h) or ''
    except Exception:
        return ''


def texto(h):
    """O texto de uma caixa de outro programa: o GetWindowText não lê, o WM_GETTEXT lê."""
    try:
        n = win32gui.SendMessage(h, win32con.WM_GETTEXTLENGTH, 0, 0)
        buf = ctypes.create_unicode_buffer(n + 1)
        ctypes.windll.user32.SendMessageW(h, win32con.WM_GETTEXT, n + 1, buf)
        return buf.value or ''
    except Exception:
        return ''


def filhos(h):
    """Os controles à mostra, de cima para baixo e da esquerda para a direita."""
    r = []
    try:
        win32gui.EnumChildWindows(h, lambda c, _: r.append(c) or True, None)
    except Exception:
        pass
    return sorted([c for c in r if win32gui.IsWindowVisible(c)], key=lambda c: (caixa(c)[1] // 12, caixa(c)[0]))


def caixa(h):
    try:
        return win32gui.GetWindowRect(h)
    except Exception:
        return (0, 0, 0, 0)


def do_fiscal_na_tela():
    """As janelas de cima do mesmo Fiscal, menos a principal."""
    pid = proc.pid_da_janela(PRINCIPAL['h'])
    r = []

    def ver(h, _):
        if win32gui.IsWindowVisible(h) and h != PRINCIPAL['h'] and classe(h) != 'TApplication' and proc.pid_da_janela(h) == pid:
            r.append(h)
        return True
    win32gui.EnumWindows(ver, None)
    return r


def janela():
    return next((h for h in do_fiscal_na_tela() if classe(h) == FORM), None)


def mensagens():
    return [h for h in do_fiscal_na_tela() if classe(h) in ('TMessageForm', '#32770')]


def esperar(teste, segundos, intervalo=.4):
    limite = time.time() + segundos
    while time.time() < limite:
        r = teste()
        if r:
            return r
        time.sleep(intervalo)
    return None


def botao(h, *nomes):
    alvo = [norm(n) for n in nomes]
    return next((c for c in filhos(h) if classe(c) in ('TBitBtn', 'TButton', 'TcxButton', 'Button') and norm(texto(c)) in alvo), None)


def apertar(b, oque):
    clique(oque)
    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    time.sleep(.8)


def uia_textos(h):
    """Os textos que a janela mostra ao UI Automation (a lista de empresas, o resultado, um aviso): [(tipo, texto)]."""
    r = []
    try:
        for e in Desktop(backend='uia').window(handle=h).descendants():
            t = (e.element_info.name or '').strip()
            try:
                t = t or str(e.iface_value.CurrentValue or '').strip()
            except Exception:
                pass
            if t:
                r.append((str(e.element_info.control_type), t))
    except Exception as e:
        diag('não li os textos da janela: ' + str(e)[:120])
    return r


def texto_da_mensagem(h):
    return ' / '.join([win32gui.GetWindowText(h) or ''] + [t for k, t in uia_textos(h) if k in ('Text', 'Edit', 'Document')])


def foto(nome):
    try:
        r = tela.foto(PASTA, nome)
        return (r[0] if isinstance(r, tuple) else r) or ''
    except Exception as e:
        diag('a foto não saiu: ' + str(e)[:120])
        return ''


def fechar_form():
    """Fecha a janela que o robô abriu: Não nas perguntas, Cancelar ou Fechar."""
    for m in mensagens():
        b = botao(m, 'Não', 'Cancelar') or botao(m, 'OK')
        if b:
            apertar(b, texto(b).replace('&', '') + ' no aviso')
    w = janela()
    if not w:
        return
    b = botao(w, 'Cancelar', 'Fechar')
    if b and win32gui.IsWindowEnabled(b):
        apertar(b, texto(b).replace('&', ''))
    esperar(lambda: not janela() or mensagens(), 6)
    for m in mensagens():   # "Deseja cancelar?" antes do botão final: nada foi feito, sim
        b = None if ABRI['apertou'] else botao(m, 'Sim')
        b = b or botao(m, 'OK', 'Não')
        if b:
            apertar(b, texto(b).replace('&', '') + ' (fechar a janela)')
    if janela() and not mensagens():
        win32gui.PostMessage(janela(), win32con.WM_CLOSE, 0, 0)


def marcar_janela(h):
    try:
        with open(MARCA, 'w', encoding='utf-8') as f:
            json.dump({'h': h, 'pid': proc.pid_da_janela(h) if h else 0}, f)
    except Exception:
        pass


def e_do_robo(h):
    """A janela aberta é de um pedido do robô que parou no meio (o prazo, 07/12/2026), antes do botão final: pode cancelar."""
    try:
        with open(MARCA, encoding='utf-8') as f:
            m = json.load(f)
        if m.get('h') == h and m.get('pid') == proc.pid_da_janela(h):
            return True
    except Exception:
        pass
    # ou já está na página do lote, antes do Exportar, com o mesmo nome que este pedido vai digitar
    b = botao(h, 'Exportar')
    return bool(LOTE and b and win32gui.IsWindowEnabled(b) and any(texto(e) == LOTE for e in edits(h)))


def falhar(motivo):
    vez.pegar(PRINCIPAL.get('h'))   # a foto e o fechar só com a tela
    f = foto('integracao-parou')
    # depois do botão final o Fiscal pode estar gravando: a janela fica como está
    if ABRI['sim'] and not ABRI['apertou']:
        try:
            fechar_form()
        except Exception:
            pass
    fim(ok=False, apertou=ABRI['apertou'], foto=f,
        erro=motivo + (' (o ' + BOTAO_FINAL.get(ACAO, 'botão final') + ' já tinha sido apertado: confira no Alterdata antes de pedir de novo)' if ABRI['apertou'] else ' (nada foi feito)'))


def clicar_em(x, y, oque):
    clique(oque)
    if not proc.garantir_ponto(PRINCIPAL['h'], x, y):
        falhar('outra janela está na frente de "' + oque + '" e não saiu; não cliquei')
    mouse.click(coords=(x, y))
    time.sleep(.4)


def edits(h):
    return [c for c in filhos(h) if classe(c).startswith('TcxCustomInner') and 'Edit' in classe(c) and win32gui.IsWindowEnabled(c)]


def digitar(w, c, teclas, oque):
    proc.trazer_para_frente(w)
    x0, y0, x1, y1 = caixa(c)
    clicar_em((x0 + x1) // 2, (y0 + y1) // 2, oque)
    keyboard.send_keys(teclas, pause=0.04, with_spaces=True)
    time.sleep(.6)


def avisos_no_meio(quando):
    for m in mensagens():
        t = texto_da_mensagem(m)
        falhar(quando + ', o Fiscal avisou: ' + t)


# ---------- as caixinhas (TcxCheckBox) e as bolinhas: o estado pelo UI Automation e pelo desenho na tela ----------
def _pelo_uia(c):
    try:
        e = Desktop(backend='uia').window(handle=c).wrapper_object()
    except Exception:
        return None
    try:
        return e.iface_toggle.CurrentToggleState == 1
    except Exception:
        pass
    try:
        return bool(e.iface_selection_item.CurrentIsSelected)
    except Exception:
        return None


def pedaco_da_tela(x, y, lado, alto=None):
    """O brilho (0 a 255) de cada ponto de um pedaço da tela, numa cópia só (07/12/2026: ponto a ponto levava segundos por caixinha)."""
    alto = alto or lado
    hdc = win32gui.GetDC(0)
    dc = win32ui.CreateDCFromHandle(hdc)
    mem = dc.CreateCompatibleDC()
    bmp = win32ui.CreateBitmap()
    try:
        bmp.CreateCompatibleBitmap(dc, lado, alto)
        mem.SelectObject(bmp)
        mem.BitBlt((0, 0), (lado, alto), dc, (x, y), win32con.SRCCOPY)
        b = bmp.GetBitmapBits(True)
        return [sum(b[i:i + 3]) / 3 for i in range(0, len(b) - 3, 4)]
    except Exception:
        return []
    finally:
        mem.DeleteDC()
        win32gui.DeleteObject(bmp.GetHandle())
        dc.DeleteDC()
        win32gui.ReleaseDC(0, hdc)


def _pelo_desenho(c):
    """O miolo do quadradinho (ou da bolinha) à esquerda do texto: escuro = marcado; None = outra janela na frente."""
    x0, y0, x1, y1 = caixa(c)
    alt = y1 - y0
    if classe(c) != 'TcxCheckBox':   # a bolinha: o controle é mais alto que ela; a medida vem das caixas de texto da janela (30 = 38)
        ref = next((e for e in filhos(janela()) if classe(e) == 'TcxCustomInnerTextEdit'), None) if janela() else None
        alt = (caixa(ref)[3] - caixa(ref)[1]) * 38 // 30 if ref else 0
    if alt < 10:
        return None
    meio_y, lado = (y0 + y1) // 2, alt * 13 // 38   # na tela dele, 26 de lado num controle de 38
    cx = x0 + lado + (max(1, alt // 19) if classe(c) == 'TcxCheckBox' else 0)
    if not proc.ponto_e_do(PRINCIPAL['h'], cx, meio_y):
        return None
    if classe(c) != 'TcxCheckBox':   # a bolinha marcada é cinza (161) e a vazia quase branca (250), medido na tela dele em 07/12/2026
        pts = pedaco_da_tela(cx - 3, meio_y - 3, 7)
        return sum(pts) / len(pts) < 205 if pts else None
    r = max(2, lado * 6 // 10)
    pts = pedaco_da_tela(cx - r, meio_y - r, 2 * r + 1)
    if not pts:
        return None
    escuros = sum(1 for p in pts if p < 130)
    return escuros / max(1, len(pts)) > .06


def estado(c):
    """Marcado, desmarcado ou None (não deu para ler). Pelo desenho; o UI Automation do Fiscal é lento e só entra quando o desenho não dá."""
    b = _pelo_desenho(c)
    return _pelo_uia(c) if b is None else b


def deixar(w, c, quero):
    """A caixinha marcada ou desmarcada, lida antes e depois. Só clica sabendo como ela está."""
    nome = texto(c).replace('&', '')
    for _ in range(2):
        proc.trazer_para_frente(w)
        e = estado(c)
        if e is None:
            falhar('não consegui ler se "' + nome + '" está marcado')
        if e == quero:
            return
        x0, y0, x1, y1 = caixa(c)
        clicar_em(x0 + (y1 - y0) // 2, (y0 + y1) // 2, ('marcar ' if quero else 'desmarcar ') + nome)
        # o Aglutinar avisa (o valor contábil não é exportado em empresas com outra configuração): só OK
        for m in mensagens() or (esperar(mensagens, 2) if nome == AGLUTINAR and quero else None) or []:
            t, ok = texto_da_mensagem(m), botao(m, 'OK')
            if not ok or botao(m, 'Sim', 'Não') or nome != AGLUTINAR:
                falhar('ao marcar "' + nome + '", o Fiscal avisou: ' + t)
            diag('o aviso do Aglutinar: ' + t)
            apertar(ok, 'OK')
        mouse.move(coords=(caixa(w)[0] + 20, caixa(w)[1] + 10))
        time.sleep(.4)
    if estado(c) != quero:
        falhar('"' + nome + '" não ficou ' + ('marcado' if quero else 'desmarcado'))


def caixinhas(w):
    return {norm(texto(c)): c for c in filhos(w) if classe(c) == 'TcxCheckBox'}


def avancar(w, chegou, onde):
    b = botao(w, 'Avançar')
    if not b or not win32gui.IsWindowEnabled(b):
        falhar('o Avançar não está ligado antes de ' + onde)
    apertar(b, 'Avançar')
    if not esperar(lambda: chegou() or mensagens(), 20):
        falhar('o Avançar não chegou em ' + onde)
    avisos_no_meio('ao avançar para ' + onde)
    time.sleep(.6)


def data_na_caixa(w, c, d):
    for teclas in ('{HOME}' + d.replace('/', ''), '^a{DEL}' + d.replace('/', ''), '{HOME}' + d.replace('/', '')):
        digitar(w, c, teclas + '{TAB}', 'período ' + d)
        avisos_no_meio('ao digitar a data ' + d)
        if texto(c) == d:
            return
        diag('a data não ficou ' + d + ' (ficou "' + texto(c) + '"): de novo')
    falhar('a data não ficou ' + d + ' (ficou "' + texto(c) + '")')


def linhas_da_lista(w, ce):
    """Quantas empresas a Seleção de empresas mostra: 0, 1, 2 (duas ou mais) ou None. A lista não se lê por texto (07/12/2026): vale a tinta
    da coluna Código, nas medidas da tela dele (o cabeçalho 44, cada linha 50, com a caixa de texto de 30)."""
    xc, yc, _, baixo = caixa(ce)
    u = (baixo - yc) / 30
    grades = [c for c in filhos(w) if 'grid' in norm(classe(c)) or 'treelist' in norm(classe(c))]
    grades = [c for c in grades if caixa(c)[1] >= baixo and caixa(c)[3] - caixa(c)[1] > 300 * u]
    if not grades:
        diag('não achei a lista de empresas: ' + ', '.join(sorted({classe(c) for c in filhos(w)})))
        return None
    x, y = caixa(grades[0])[:2]
    mouse.move(coords=(caixa(w)[0] + 20, caixa(w)[1] + 10))   # a dica da caixa do código sai da frente
    time.sleep(.8)

    def tinta(de, ate):
        x0, y0, l, a = int(x + 13 * u), int(y + de * u), int(132 * u), int((ate - de) * u)
        if not all(proc.ponto_e_do(PRINCIPAL['h'], px, py) for px in (x0, x0 + l) for py in (y0, y0 + a)):
            return None
        pts = pedaco_da_tela(x0, y0, l, a)
        return sum(1 for p in pts if p < 130) if pts else None
    primeira, resto = tinta(50, 92), tinta(98, 400)
    diag('a lista de empresas (' + classe(grades[0]) + '): tinta ' + str(primeira) + ' na primeira linha e ' + str(resto) + ' abaixo')
    if primeira is None or resto is None:
        return None
    return 2 if resto else 1 if primeira > 20 else 0


def log_do_fiscal(desde):
    """O que o Fiscal escreveu nos logs da integração desde o botão final."""
    partes = []
    try:
        novos = [a for a in glob.glob(os.path.join(LOGS, '**', '*'), recursive=True) if os.path.isfile(a) and os.path.getmtime(a) >= desde - 2]
        for a in sorted(novos, key=os.path.getmtime)[-4:]:
            with open(a, 'rb') as f:
                cru = f.read(200000)
            try:
                t = cru.decode('utf-8-sig')
            except UnicodeDecodeError:
                t = cru.decode('cp1252', 'replace')
            partes.append(os.path.basename(a) + ': ' + t.strip())
    except Exception as e:
        diag('não li o log da integração: ' + str(e)[:160])
    return '\n'.join(partes)[-3000:]


try:
    if ACAO not in BOTAO_FINAL or TIPO not in TIPOS or not CODIGO.isdigit() or not (INICIO and FIM and PASTA):
        fim(ok=False, erro='uso: alterdata_integracao_contabil.py <importar|desmarcar> <entradas|saidas|prestados|tomados> <código> <início> <fim> <pasta>')
    if ACAO == 'importar' and not re.fullmatch(r'[A-Z0-9][A-Z0-9 /]{2,39}', LOTE):
        fim(ok=False, erro='faltou o nome do lote (letras maiúsculas sem acento, números, espaço e barra)')
    principal = abrir.principal_do('fiscal')
    if not principal and proc.restaurar(proc.do_fiscal):
        principal = abrir.principal_do('fiscal')
    if not principal:
        fim(ok=False, erro='o Alterdata Fiscal não está aberto e logado: abra, entre e peça de novo')
    PRINCIPAL['h'] = principal
    if janela() and not mensagens() and e_do_robo(janela()):
        passo('cancelei a tela que o robô tinha deixado aberta')
        fechar_form()
        esperar(lambda: not janela(), 6)
        time.sleep(.6)
    if janela():
        fim(ok=False, erro='a tela "' + win32gui.GetWindowText(janela()) + '" já está aberta no Fiscal: feche e peça de novo (nada foi feito)')
    if not win32gui.IsWindowEnabled(principal):
        fim(ok=False, erro='o Fiscal está com outra janela aberta na frente (' + ', '.join(classe(h) for h in do_fiscal_na_tela()) + '): feche e peça de novo (nada foi feito)')
    proc.tirar_outros_da_frente(principal)
    win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(principal)
    time.sleep(.6)

    class _W:
        handle = principal
    passo('Fiscal › Contábil › ' + BOTAO_DA_FAIXA[ACAO])
    try:
        fx.aba(_W, 'Contábil')
        fx.botao(_W, BOTAO_DA_FAIXA[ACAO])
    except Exception as e:
        falhar('não achei Contábil › ' + BOTAO_DA_FAIXA[ACAO] + ': ' + str(e)[:250].replace('faixa de opções do Contábil', 'faixa de opções do Fiscal'))
    w = esperar(janela, 30)
    if not w:
        falhar('a tela de ' + BOTAO_DA_FAIXA[ACAO] + ' não abriu (a tela Nota Fiscal aberta no Fiscal pode deixar o botão desligado)')
    ABRI['sim'] = True
    marcar_janela(w)
    time.sleep(1)
    titulo = norm(win32gui.GetWindowText(w))
    if titulo.startswith('desmarca') != (ACAO == 'desmarcar'):
        falhar('abriu a tela "' + win32gui.GetWindowText(w) + '", que não é a de ' + BOTAO_DA_FAIXA[ACAO])

    # 1) a empresa
    ce = edits(w)
    if not ce:
        falhar('não achei a caixa do código da empresa')
    passo('empresa ' + CODIGO)
    # a certeza da empresa: a lista vazia, o código lido de volta na caixa, Enter, e a lista com uma linha só
    todos = next((c for k, c in caixinhas(w).items() if k.startswith('seleciona todos')), None)
    if todos:
        deixar(w, todos, False)
    antes = linhas_da_lista(w, ce[0])
    if antes != 0:
        falhar('a lista de empresas não estava vazia' if antes else 'não consegui ler a lista de empresas')
    digitar(w, ce[0], '^a{DEL}' + str(int(CODIGO)), 'código da empresa')
    if texto(ce[0]).strip() != str(int(CODIGO)):
        falhar('o código da empresa não ficou ' + CODIGO + ' (ficou "' + texto(ce[0]) + '")')
    keyboard.send_keys('{ENTER}')
    time.sleep(1.2)
    avisos_no_meio('ao digitar a empresa')
    depois = linhas_da_lista(w, ce[0])
    foto_empresa = foto('integracao-empresa') if SIMULAR else ''
    if depois != 1:
        falhar('a lista não ficou só com a empresa ' + CODIGO + (' (a empresa não existe no Fiscal?)' if depois == 0 else ''))

    # 2) o período e o tipo
    alvo = norm(TIPOS[TIPO])
    avancar(w, lambda: alvo in caixinhas(w), 'Opções')
    datas = edits(w)
    if len(datas) < 2:
        falhar('não achei as duas datas da Referência')
    passo('período ' + INICIO + ' a ' + FIM)
    data_na_caixa(w, datas[0], INICIO)
    data_na_caixa(w, datas[1], FIM)
    passo('tipo: ' + TIPOS[TIPO])
    cxs = caixinhas(w)
    mouse.move(coords=(caixa(w)[0] + 20, caixa(w)[1] + 10))
    time.sleep(.3)
    diag('as caixinhas: ' + ', '.join(texto(c).replace('&', '') + '=' + str(estado(c)) for c in cxs.values()))
    if SIMULAR:
        t0 = time.time()
        a = _pelo_desenho(cxs[alvo])
        t1 = time.time()
        b = _pelo_uia(cxs[alvo])
        diag('a leitura da caixinha: desenho ' + str(a) + ' em ' + format(t1 - t0, '.2f') + ' s; UI Automation ' + str(b) + ' em ' + format(time.time() - t1, '.2f') + ' s')
    opcoes = {norm(AGLUTINAR): True, norm(GERAR_LOTE): True} if ACAO == 'importar' else {}
    if any(k not in cxs for k in opcoes):
        falhar('não achei o Aglutinar ou o Gerar Lote na tela')
    # ao marcar Saída o Fiscal marca a Redução Z junto, e é para ir com ela (Vitor, 16/12/2026: a 429)
    junto = [k for k in cxs if k.startswith('reducao')] if TIPO == 'saidas' else []
    for k, c in cxs.items():
        if k != alvo and k not in opcoes and k not in junto:
            deixar(w, c, False)
    deixar(w, cxs[alvo], True)
    for k in [*junto, *opcoes]:
        deixar(w, cxs[k], True)
    # de novo, tudo junto, antes de seguir
    marcadas = sorted(k for k, c in caixinhas(w).items() if estado(c) is not False)
    if marcadas != sorted([alvo, *junto, *opcoes]):
        falhar('as caixinhas marcadas não são as pedidas (' + ', '.join(marcadas) + ')')
    if (texto(datas[0]), texto(datas[1])) != (INICIO, FIM):
        falhar('o período mudou na tela (' + texto(datas[0]) + ' a ' + texto(datas[1]) + ')')

    # 3) o lote (só no importar)
    if ACAO == 'importar':
        def grupo(pedaco):
            return next((c for c in filhos(w) if classe(c) == 'TcxGroupBox' and pedaco in norm(texto(c))), None)
        avancar(w, lambda: grupo('descricao do lote'), 'a página do lote')
        cl = edits(grupo('descricao do lote'))
        if not cl:
            falhar('não achei a caixa da descrição do lote')
        passo('lote ' + LOTE)
        for _ in range(2):
            digitar(w, cl[0], '^a{DEL}' + LOTE, 'descrição do lote')
            if texto(cl[0]) == LOTE:
                break
        if texto(cl[0]) != LOTE:
            falhar('a descrição do lote não ficou "' + LOTE + '" (ficou "' + texto(cl[0]) + '")')
        # as bolinhas como na gravação: Diária, partida simples Não, Liberar lançamentos Não
        for pedaco, opcao in (('data do lancamento', 'diaria'), ('partida simples', 'nao'), ('libera', 'nao')):
            g = next((c for c in filhos(w) if pedaco in norm(texto(c)) and any(norm(texto(f)) == opcao for f in filhos(c))), None)
            o = next((f for f in filhos(g) if norm(texto(f)) == opcao), None) if g else None
            e = estado(o) if o else None
            diag('a opção ' + pedaco + ' = ' + opcao + ': ' + str(e))
            if e is not True and not SIMULAR:
                falhar('não confirmei "' + pedaco + '" em "' + opcao + '"')

    final = botao(w, BOTAO_FINAL[ACAO])
    if not final or not win32gui.IsWindowEnabled(final):
        falhar('o botão ' + BOTAO_FINAL[ACAO] + ' não está ligado')
    if SIMULAR:
        f = foto('integracao-simulada')
        passo('simulação: tudo preenchido; cancelei sem ' + BOTAO_FINAL[ACAO].lower())
        fechar_form()
        fim(ok=True, simulado=True, foto=f, fotoEmpresa=foto_empresa)

    # 4) o botão final, e o aviso dos logs no fim
    passo(BOTAO_FINAL[ACAO].lower() + ': ' + TIPOS[TIPO] + ' da ' + CODIGO + ', ' + INICIO + ' a ' + FIM)
    desde = time.time()
    ABRI['apertou'] = True
    marcar_janela(0)
    apertar(final, BOTAO_FINAL[ACAO])
    # o texto dos avisos do Fiscal não se lê (só o título, 07/12/2026): o fim é a janela trocar o Cancelar pelo Fechar, como na gravação
    terminou, avisos, centralizou = False, 0, 0
    while time.time() < desde + 8 * 60 and not terminou:
        time.sleep(1)
        # exportando há um tempo sem perguntar nada: a tela fica para outro programa (os avisos daqui se respondem sem mouse)
        if time.time() - desde > 12 and not mensagens():
            vez.soltar()
        for m in mensagens():
            # "a empresa é Centralizadora, deseja seus resultados centralizados?": Sim para Todos (Vitor, 16/12/2026). O texto nem
            # sempre se lê: a pergunta se conhece pelos botões "para Todos"; lido outro texto, não responde.
            todos = botao(m, 'Sim para Todos')
            if todos and botao(m, 'Não para Todos'):
                t = texto_da_mensagem(m)
                if (' / ' in t and 'centraliz' not in norm(t)) or centralizou >= 3:
                    falhar('o Fiscal perguntou alguma coisa (veja a foto): ' + t + ' (não respondi; ensine a resposta)')
                centralizou += 1
                diag('a pergunta da centralizadora, Sim para Todos: ' + t + ' ' + ('' if vez.solta() else '(foto ' + os.path.basename(foto('integracao-centralizar-' + str(centralizou))) + ')'))
                apertar(todos, 'Sim para Todos')
                continue
            ok = botao(m, 'OK')
            if not ok or botao(m, 'Sim', 'Não'):
                falhar('o Fiscal perguntou alguma coisa (veja a foto): ' + texto_da_mensagem(m) + ' (não respondi; ensine a resposta)')
            avisos += 1
            diag('o Fiscal avisou: ' + texto_da_mensagem(m) + ('' if vez.solta() else ' (foto ' + os.path.basename(foto('integracao-aviso-' + str(avisos))) + ')'))
            apertar(ok, 'OK')
        if mensagens():
            continue
        w = janela()
        bf, be = (botao(w, 'Fechar'), botao(w, BOTAO_FINAL[ACAO])) if w else (None, None)
        # só depois do aviso dos logs: sem ele, a janela pode estar só escondida enquanto trabalha
        terminou = avisos > 0 and (not w or bool(bf and win32gui.IsWindowEnabled(bf) and not (be and win32gui.IsWindowEnabled(be))))
        if not terminou and avisos and be and win32gui.IsWindowEnabled(be):
            falhar('o Fiscal avisou e não seguiu (veja a foto)')
    vez.pegar(janela() or PRINCIPAL.get('h'))
    if not terminou:
        falhar('não terminou em 8 min')
    time.sleep(1)
    na_tela = ' | '.join(t for k, t in uia_textos(janela()) if k not in ('Button', 'TitleBar', 'MenuItem')) if janela() else ''
    f = foto('integracao-resultado')
    log = log_do_fiscal(desde)
    diag('o resultado na tela: ' + (na_tela[:900] or '(não li)'))
    if janela():
        b = botao(janela(), 'Fechar')
        if b:
            apertar(b, 'Fechar')
        esperar(lambda: not janela(), 8)
    fim(ok=True, semMovimento='sem movimento' in norm(na_tela + ' ' + log), leu=bool(na_tela or log), naTela=na_tela[:1500], log=log, foto=f)
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
