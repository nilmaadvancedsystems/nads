# Abrir um programa do Alterdata pelo WPHD (02/12/2026, o "Abrir alguma aplicação do Alterdata" que o Vitor gravou: "se tiver o
# departamento pessoal aberto, já vai direto. Se caso não tiver, vai lá no sistema do WPHD ... e abre"; "replica nas outras
# aplicações"). O caminho gravado: na janela do WPHD (TfrmPrincipalPhd), aba Sistemas, o botão do programa (TcxButton com o nome,
# ex.: "Departamento Pessoal"); abre o programa e, às vezes, a janela "Guia" (TfrmAvaGuiaImpl): "Ver depois".
#
# Uso como módulo:  import alterdata_abrir; h = alterdata_abrir.garantir('dp')   → a janela principal do programa (ou levanta Falha)
# Uso solto:        python alterdata_abrir.py dp      → escreve RESULTADO: {"ok": true, "janela": "..."}
#
# Nunca digita senha: se o programa abrir na tela de login, para e diz.
import json
import os
import sys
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


class Falha(Exception):
    pass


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
    x0, y0, x1, y1 = win32gui.GetWindowRect(c)
    mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))


def _botao(h, texto):
    alvo = texto.lower()
    for c in _filhos(h):
        if _classe(c) == 'TcxButton' and win32gui.IsWindowVisible(c) and _texto(c).replace('&', '').strip().lower() == alvo:
            return c
    return None


def _guia_ver_depois():
    """A janela "Guia" que o Alterdata mostra ao abrir um programa: "Ver depois" (o caminho gravado)."""
    for h in _topo():
        if _classe(h) == 'TfrmAvaGuiaImpl':
            b = _botao(h, 'Ver depois')
            if b:
                _clicar_janela(b)
                time.sleep(.6)
                return True
    return False


def _login_na_tela():
    return any('login' in _classe(h).lower() for h in _topo())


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
    w = _wphd()
    if not w:
        raise Falha('o ' + botao_nome + ' não está aberto e o WPHD também não (abra o WPHD e entre nele)')
    win32gui.ShowWindow(w, win32con.SW_RESTORE)
    try:
        win32gui.SetForegroundWindow(w)
    except Exception:
        pass
    time.sleep(.5)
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
    _clicar_janela(b)
    limite = time.time() + prazo
    while time.time() < limite:
        time.sleep(1)
        _guia_ver_depois()
        h = principal_do(prog)
        if h:
            time.sleep(1.5)
            _guia_ver_depois()
            log('PASSO: o ' + botao_nome + ' abriu')
            return h
        if _login_na_tela():
            raise Falha('o ' + botao_nome + ' abriu na tela de login: entre nele (o robô não digita senha) e peça de novo')
    raise Falha('cliquei no ' + botao_nome + ' do WPHD e ele não abriu em ' + str(prazo) + ' s')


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
    try:
        h = garantir(prog, log=lambda t: print(t, flush=True))
        print('RESULTADO: ' + json.dumps({'ok': True, 'janela': _classe(h) + ' "' + _texto(h)[:80] + '"', 'janelas': antes[:30]}, ensure_ascii=False), flush=True)
    except Falha as e:
        print('RESULTADO: ' + json.dumps({'ok': False, 'erro': str(e), 'janelas': antes[:30]}, ensure_ascii=False), flush=True)
        sys.exit(1)
