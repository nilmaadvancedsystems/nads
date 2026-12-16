# Mexer num lote do Contábil (16/12/2026, o Vitor ensinando): Lançamentos › Abrir › a empresa e Enter › os lotes (rola até o certo;
# clicando na coluna, ordena pelo número) › duplo clique no lote. Dentro: o campo do nome, Liberar, Fechar e Apagar Lote (que pede
# para digitar CONFIRMA ou CONFIRMO, conforme a tela, e Enter).
#
# Uso: python alterdata_lote.py <código> <ver|renomear|apagar> <código do lote> [--nome=ENTRADAS 10/2026] [--novo-nome=x] [--liberar]
# "ver" não muda nada. Apagar não tem volta: só o pedido "apagar", com o lote e o nome conferidos na tela.
import ctypes
import json
import os
import sys
import time
import unicodedata

import win32api
import win32con
import win32gui
from pywinauto import keyboard, mouse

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

    class _W:
        handle = principal
    antes = set(janelas(principal))
    passo('Lançamentos › Abrir')
    try:
        fx.liberar(_W())
        fx.aba(_W(), 'Lançamentos')
        clique('Abrir')
        fx.botao(_W(), 'Abrir')
    except Exception as e:
        fotografar('sem-abrir')
        fim(ok=False, erro='não achei Lançamentos › Abrir: ' + str(e)[:300])
    time.sleep(3)
    novas = [h for h in janelas(principal) if h not in antes]
    diag('telas novas: ' + ', '.join(classe(h) for h in novas))
    w = novas[0] if novas else None
    if w:
        descrever(w, 'a tela do Abrir')
    fotografar('abrir')
    passo('empresa ' + CODIGO)
    keyboard.send_keys(str(int(CODIGO)) + '{ENTER}', pause=0.08)
    time.sleep(4)
    agora = [h for h in janelas(principal) if h not in antes]
    diag('telas depois da empresa: ' + ', '.join(classe(h) for h in agora))
    if agora:
        descrever(agora[0], 'depois da empresa')
    fotografar('empresa')
    fim(ok=True, visto=True)
except SystemExit:
    raise
except Exception as e:
    fotografar('erro')
    fim(ok=False, erro='o roteiro do lote parou: ' + type(e).__name__ + ': ' + str(e)[:200])
