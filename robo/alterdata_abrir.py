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


def garantir(prog, prazo=90, log=print):
    """Já aberto: devolve a janela (e o "Guia", se estiver na frente, vai para depois). Fechado: abre pelo WPHD e espera."""
    if prog not in PROGRAMAS:
        raise Falha('programa desconhecido: ' + prog)
    botao_nome = PROGRAMAS[prog][0]
    # aberto e minimizado não é fechado (07/12/2026): sem isto, abria outro pelo WPHD
    proc.restaurar(lambda w: os.path.basename(proc.exe_da_janela(w)).startswith(PROGRAMAS[prog][1]))
    h = principal_do(prog)
    if h:
        _guia_ver_depois()
        log('PASSO: o ' + botao_nome + ' já estava aberto')
        return h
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
    prog = (sys.argv[1] if len(sys.argv) > 1 else '').lower()
    try:
        h = garantir(prog, log=lambda t: print(t, flush=True))
        print('RESULTADO: ' + json.dumps({'ok': True, 'janela': _classe(h) + ' "' + _texto(h)[:80] + '"'}, ensure_ascii=False), flush=True)
    except Falha as e:
        print('RESULTADO: ' + json.dumps({'ok': False, 'erro': str(e)}, ensure_ascii=False), flush=True)
        sys.exit(1)
