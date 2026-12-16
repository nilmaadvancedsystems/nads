# Mexer num lote do Contábil (16/12/2026, o Vitor ensinando): Lançamentos › Abrir › a empresa e Enter › os lotes (rola até o certo;
# clicando na coluna, ordena pelo número) › duplo clique no lote. Dentro: o campo do nome, Liberar, Fechar e Apagar Lote (que pede
# para digitar CONFIRMA ou CONFIRMO, conforme a tela, e Enter).
#
# Uso: python alterdata_lote.py <código> <ver|renomear|apagar> <código do lote> [--nome=ENTRADAS 10/2026] [--novo-nome=x] [--liberar]
# "ver" não muda nada. Apagar não tem volta: só o pedido "apagar", com o lote e o nome conferidos na tela.
import ctypes
import json
import os
import re
import sys
import time
import unicodedata

import win32api
import win32con
import win32gui
from pywinauto import Desktop, keyboard, mouse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_abrir as abrir  # noqa: E402
import alterdata_faixa as fx  # noqa: E402
import alterdata_processo as proc  # noqa: E402
import alterdata_tela as tela  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
CODIGO, ACAO, LOTE = (ARGS + [''] * 3)[:3]
NOME = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--nome=')), '')
FOTOS = []


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    print('CLIQUE: ' + t, flush=True)


def diag(t):
    t = ' '.join(str(t).split())
    while t:
        print('DIAG: ' + t[:260], flush=True)
        t = t[260:]


def fotografar(nome):
    try:
        r = tela.foto(os.environ.get('ALTERDATA_TELA', ''), 'lote-' + nome)
        f = r[0] if isinstance(r, tuple) else r
        if f:
            FOTOS.append(f)
    except Exception as e:
        diag('a foto não saiu: ' + str(e)[:120])


def fim(**r):
    r.setdefault('fotos', FOTOS)
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)


def norm(t):
    return ''.join(c for c in unicodedata.normalize('NFD', str(t or '')) if unicodedata.category(c) != 'Mn').lower().strip()


def classe(h):
    try:
        return win32gui.GetClassName(h) or ''
    except Exception:
        return ''


def texto(h):
    try:
        n = win32gui.SendMessage(h, win32con.WM_GETTEXTLENGTH, 0, 0)
        buf = ctypes.create_unicode_buffer(n + 1)
        ctypes.windll.user32.SendMessageW(h, win32con.WM_GETTEXT, n + 1, buf)
        return buf.value or ''
    except Exception:
        return ''


def filhos(h):
    r = []
    try:
        win32gui.EnumChildWindows(h, lambda c, _: r.append(c) or True, None)
    except Exception:
        pass
    return r


def topo():
    r = []
    win32gui.EnumWindows(lambda h, _: r.append(h) if win32gui.IsWindowVisible(h) else None, None)
    return r


def janelas(principal):
    """As telas do Contábil: as de fora e as de dentro da principal."""
    pid = proc.pid_da_janela(principal)
    r = [h for h in topo() if h != principal and proc.pid_da_janela(h) == pid and classe(h).startswith(('Tfrm', 'TForm', 'TMessage', '#32770'))]
    r += [h for h in filhos(principal) if win32gui.IsWindowVisible(h) and classe(h).startswith('Tfrm')]
    return r


def descrever(w, quando):
    r = win32gui.GetWindowRect(w)
    diag(quando + ': ' + classe(w) + ' "' + texto(w)[:60] + '" ' + str(r))
    n = 0
    for c in filhos(w):
        if not win32gui.IsWindowVisible(c):
            continue
        x0, y0, x1, y1 = win32gui.GetWindowRect(c)
        t = texto(c)[:40]
        diag('  ' + classe(c) + (' "' + t + '"' if t else '') + ' @' + str(x0) + ',' + str(y0) + ' ' + str(x1 - x0) + 'x' + str(y1 - y0))
        n += 1
        if n >= 45:
            break


def da_classe(principal, cls):
    return next((h for h in janelas(principal) if classe(h) == cls), None)


def e_da_tela(w, x, y):
    """O ponto é da tela w? (a de trás não recebe o clique: em 16/12/2026 o duplo clique foi parar na tela inicial)"""
    try:
        h = win32gui.WindowFromPoint((x, y))
        while h:
            if h == w:
                return True
            h = win32gui.GetParent(h)
    except Exception:
        pass
    return False


def clicar_em(w, x, y, oque, duplo=False):
    """Só clica se o ponto for da tela: senão, traz ela para a frente; continuando coberta, para sem clicar."""
    if not e_da_tela(w, x, y):
        proc.trazer_para_frente(w)
        time.sleep(.6)
        if not e_da_tela(w, x, y):
            fotografar('coberta')
            fim(ok=False, erro='a tela do lote está coberta por outra janela em "' + oque + '"; não cliquei')
    clique(oque)
    (mouse.double_click if duplo else mouse.click)(coords=(x, y))


def meio(h):
    x0, y0, x1, y1 = win32gui.GetWindowRect(h)
    return (x0 + x1) // 2, (y0 + y1) // 2


def responder_nao(principal):
    """Um aviso ou pergunta do Contábil na frente: diz o que é e responde Não/Cancelar; só com OK, aperta o OK."""
    for m in janelas(principal):
        if classe(m) not in ('TMessageForm', '#32770'):
            continue
        partes = [texto(m)] + [texto(c) for c in filhos(m)]
        diag('o Contábil perguntou: ' + ' / '.join(p for p in partes if p))
        botoes = {norm(texto(c).replace('&', '')): c for c in filhos(m) if texto(c)}
        b = botoes.get('nao') or botoes.get('cancelar') or botoes.get('ok')
        if b:
            win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
            time.sleep(1)


def pergunta_na_frente(principal):
    """(janela, texto) do aviso/pergunta do Contábil, ou (None, ''). O texto vem pelo UI Automation (o rótulo não tem janela)."""
    m = next((h for h in janelas(principal) if classe(h) in ('TMessageForm', '#32770', 'TfrmMensagem')), None)
    if not m:
        return None, ''
    partes = [texto(m)] + [texto(c) for c in filhos(m)]
    try:
        for e in Desktop(backend='uia').window(handle=m).descendants():
            n = (e.window_text() or '').strip()
            if n and n not in partes:
                partes.append(n)
    except Exception:
        pass
    return m, ' / '.join(p for p in partes if p)


def abrir_tela(principal):
    """Lançamentos › Abrir, a tela "Abertura de Lançamentos" com a empresa pedida."""
    w = da_classe(principal, 'TfrmDlgAbertLote')
    if not w:
        class _W:
            handle = principal
        passo('Lançamentos › Abrir')
        try:
            fx.liberar(_W())
            fx.aba(_W(), 'Lançamentos')
            clique('Abrir')
            fx.botao(_W(), 'Abrir')
        except Exception as e:
            fotografar('sem-abrir')
            fim(ok=False, erro='não achei Lançamentos › Abrir: ' + str(e)[:300])
        limite = time.time() + 20
        while time.time() < limite and not w:
            time.sleep(.5)
            w = da_classe(principal, 'TfrmDlgAbertLote')
        if not w:
            fim(ok=False, erro='a tela Abertura de Lançamentos não abriu')
        time.sleep(1.5)

    proc.trazer_para_frente(w)
    time.sleep(.8)

    def codigo_na_tela():
        return next((texto(c) for c in filhos(w) if classe(c) == 'TcxTextEdit' and texto(c).strip().isdigit()), '')
    if int(codigo_na_tela() or 0) != int(CODIGO):
        passo('empresa ' + CODIGO)
        keyboard.send_keys(str(int(CODIGO)) + '{ENTER}', pause=0.08)
        time.sleep(4)
    if int(codigo_na_tela() or 0) != int(CODIGO):
        descrever(w, 'a empresa não entrou')
        fotografar('empresa')
        fim(ok=False, erro='a empresa na tela não é a ' + CODIGO + ' (está "' + codigo_na_tela() + '")')
    return w


def rotulo(w, pedaco):
    return next((c for c in filhos(w) if win32gui.IsWindowVisible(c) and pedaco in norm(texto(c).replace('&', ''))), None)


def buscar_lote(w):
    """O código do lote na busca "Código/Descrição": a grade fica só com ele (a data de abertura e o status aparecem na linha)."""
    r = rotulo(w, 'codigo/descricao')
    caixa = None
    if r:
        y = meio(r)[1]
        caixa = next((c for c in filhos(w) if classe(c) == 'TcxTextEdit' and abs(meio(c)[1] - y) < 25), None)
    if not caixa:
        descrever(w, 'sem a busca')
        fim(ok=False, erro='não achei a busca Código/Descrição')
    passo('buscando o lote ' + LOTE)
    clicar_em(w, *meio(caixa), 'busca do lote')
    time.sleep(.3)
    keyboard.send_keys('{END}+{HOME}{DEL}', pause=0.03)
    keyboard.send_keys(LOTE.zfill(5), pause=0.08)
    time.sleep(2.5)
    fotografar('busca')


def barra_do_lote(principal):
    """A barra da tela do lote (só com um lote aberto): {'liberar', 'fechar', 'apagar lote'...}. Os nomes só valem na linha do
    "Apagar Lote": o "Fechar" da janela do Contábil fica de fora."""
    els = []
    for e in Desktop(backend='uia').window(handle=principal).descendants():
        try:
            n = norm(e.window_text().replace('&', ''))
            if n in ('apagar lote', 'liberar', 'fechar', 'cancelar', 'editar') and e.is_visible():
                r = e.rectangle()
                els.append((n, (r.left + r.right) // 2, (r.top + r.bottom) // 2))
        except Exception:
            pass
    apagar = next((x for x in els if x[0] == 'apagar lote'), None)
    if not apagar:
        return {}
    return {n: (x, y) for n, x, y in els if abs(y - apagar[2]) < 40}


def campos_do_lote(principal, barra):
    """O número e o nome do lote aberto: as caixas logo abaixo da barra."""
    y_barra = barra['apagar lote'][1]
    caixas = [c for c in filhos(principal) if win32gui.IsWindowVisible(c) and classe(c) == 'TcxTextEdit' and 0 <= meio(c)[1] - y_barra < 70]
    cod = next((c for c in caixas if re.match(r'^[0-9]{5}$', texto(c).strip())), None)
    if not cod:
        return '', '', None
    resto = [c for c in caixas if c != cod and meio(c)[0] > meio(cod)[0]]
    nome = max(resto, key=lambda c: win32gui.GetWindowRect(c)[2] - win32gui.GetWindowRect(c)[0]) if resto else None
    return texto(cod).strip(), texto(nome).strip() if nome else '', nome


def fechar_lote(principal):
    barra = barra_do_lote(principal)
    if not barra:
        return
    if 'fechar' not in barra:
        fim(ok=False, erro='há um lote aberto e não achei o Fechar dele')
    clicar_em(principal, *barra['fechar'], 'Fechar o lote')
    time.sleep(2.5)
    m, t = pergunta_na_frente(principal)
    if m:
        # não responde sem saber o que é: fotografa, diz o texto e deixa a pergunta na tela
        diag('ao fechar o lote, o Contábil perguntou: ' + t)
        fotografar('pergunta')
        fim(ok=False, erro='ao fechar o lote o Contábil perguntou: ' + t + ' (não respondi)')
    time.sleep(1)


def abrir_lote(principal, w):
    """O Ok da tela de abertura abre o lote que a busca marcou; o número e o nome são conferidos na tela do lote."""
    ok = next((c for c in filhos(w) if win32gui.IsWindowVisible(c) and norm(texto(c).replace('&', '')) == 'ok'), None)
    if not ok:
        fim(ok=False, erro='não achei o Ok da tela de abertura')
    passo('abrindo o lote ' + LOTE)
    clicar_em(w, *meio(ok), 'Ok (abrir o lote)')
    barra = {}
    limite = time.time() + 60
    while time.time() < limite and not barra:
        time.sleep(1.5)
        responder_nao(principal)
        barra = barra_do_lote(principal)
    if not barra:
        fotografar('nao-abriu')
        fim(ok=False, erro='o lote não abriu')
    time.sleep(2)
    cod, nome, caixa_nome = campos_do_lote(principal, barra)
    diag('na tela: lote ' + cod + ' "' + nome + '"; barra: ' + ', '.join(barra))
    fotografar('lote')
    if cod != LOTE.zfill(5) or (NOME and norm(nome) != norm(NOME)):
        fechar_lote(principal)
        fim(ok=False, erro='o lote que abriu é o ' + (cod or '?') + ' "' + nome + '", não o ' + LOTE.zfill(5) + (' "' + NOME + '"' if NOME else '') + ' (só abri e fechei)')
    return barra, caixa_nome


try:
    if not (CODIGO.isdigit() and ACAO in ('ver', 'renomear', 'apagar') and LOTE.isdigit()):
        fim(ok=False, erro='uso: alterdata_lote.py <código> <ver|renomear|apagar> <lote>')
    if ACAO != 'ver':
        fim(ok=False, erro='o robô ainda está aprendendo a tela do lote: por enquanto só o "ver" (nada foi feito)')
    principal = abrir.principal_do('contabil')
    if not principal:
        fim(ok=False, erro='o Alterdata Contábil não está aberto')
    proc.tirar_outros_da_frente(principal)
    win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(principal)
    time.sleep(.6)

    fechar_lote(principal)   # um lote que ficou aberto de antes
    w = abrir_tela(principal)
    buscar_lote(w)
    abrir_lote(principal, w)
    fechar_lote(principal)
    fim(ok=True, visto=True)
except SystemExit:
    raise
except Exception as e:
    fotografar('erro')
    fim(ok=False, erro='o roteiro do lote parou: ' + type(e).__name__ + ': ' + str(e)[:200])
