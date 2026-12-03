# Substituir contas pela Manutenção do Contábil (03/12/2026, a rotina "Substituicao de contas no contabil" que o Vitor gravou):
# troca uma conta por outra em todo o movimento do período (ex.: o ano inteiro lançado em "Fretes e Carretos" errado). NÃO é o
# "alterar lançamento em lote" (Ajustes em bloco da Consulta de Movimentos, que mexe só nas linhas filtradas e se desfaz depois):
# esta é a troca em massa, que exige cuidado. O caminho gravado: aba Manutenção › Ferramentas › Substitui Contas (o assistente
# TfrmWizardSubstituiContas) › Avançar › a empresa, "Substituir de" (a conta de hoje) e "Para" (a conta certa) digitadas direto (sem
# a pesquisa), o Lote em branco, o Período de Apuração, a caixa "Substituir todo Movimento a partir da última Data de Fechamento"
# desmarcada › Concluir › Fechar; volta para a tela inicial do Contábil.
#
# Uso: python alterdata_substituir_contas.py <código> <de> <para> <início dd/mm/aaaa> <fim dd/mm/aaaa> [--nome-tem=x] [--simular]
#   --nome-tem: a trava do nome (só conclui se o nome da conta "Para" tiver o pedaço); --simular: preenche, confere e cancela.
# Escreve PASSO:/CLIQUE:/DIAG: e, no fim, RESULTADO: {...}. Nunca digita a palavra "Confirma" (a ajuda: o Contábil pede quando uma
# conta exige centro de custo e a outra não): para e diz.
import ctypes
import json
import os
import sys
import time
import unicodedata

import win32con
import win32gui
from pywinauto import Desktop, keyboard, mouse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_abrir as abrir  # noqa: E402
import alterdata_processo as proc  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
NOME_TEM = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--nome-tem=')), '')
SIMULAR = '--simular' in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
CODIGO, DE, PARA, INICIO, FIM = (ARGS + [''] * 5)[:5]
WIZ = 'TfrmWizardSubstituiContas'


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
    return ''.join(c for c in unicodedata.normalize('NFD', str(t or '')) if unicodedata.category(c) != 'Mn').lower().strip()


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
    r = []
    try:
        win32gui.EnumChildWindows(h, lambda c, _: r.append(c) or True, None)
    except Exception:
        pass
    return r


def caixa(h):
    return win32gui.GetWindowRect(h)


def topo():
    r = []
    win32gui.EnumWindows(lambda h, _: r.append(h) if win32gui.IsWindowVisible(h) else None, None)
    return r


def janela(cls):
    return next((h for h in topo() if classe(h) == cls), None)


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
    for c in filhos(h):
        if classe(c) in ('TBitBtn', 'TButton', 'TcxButton', 'Button') and win32gui.IsWindowVisible(c) and norm(texto(c).replace('&', '')) in alvo:
            return c
    return None


def apertar(b, oque):
    clique(oque)
    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    time.sleep(.8)


PRINCIPAL = {'h': None}


def mensagens():
    """Os avisos e perguntas do próprio Contábil (as janelas de outros programas não contam)."""
    pid = proc.pid_da_janela(PRINCIPAL['h']) if PRINCIPAL['h'] else None
    r = []
    for h in topo():
        if classe(h) in ('TMessageForm', '#32770') and (pid is None or proc.pid_da_janela(h) == pid):
            r.append(h)
    return r


def texto_da_mensagem(h):
    partes = [win32gui.GetWindowText(h) or '']
    try:
        for e in Desktop(backend='uia').window(handle=h).descendants():
            n = (e.window_text() or '').strip()
            if n and n not in partes and e.element_info.control_type in ('Text', 'Edit', 'Document'):
                partes.append(n)
    except Exception:
        pass
    return ' / '.join(p for p in partes if p)


def cancelar_assistente():
    w = janela(WIZ)
    if not w:
        return
    for m in mensagens():
        b = botao(m, 'Não', 'Nao', 'Cancelar', 'Cancel')
        if b:
            apertar(b, 'Não/Cancelar no aviso')
    b = botao(w, 'Cancelar', 'Fechar')
    if b and win32gui.IsWindowEnabled(b):
        apertar(b, texto(b).replace('&', ''))
    esperar(lambda: not janela(WIZ), 6)
    for m in mensagens():
        b = botao(m, 'Sim', 'OK')   # "Deseja cancelar?": sim, cancelar (nada foi substituído)
        if b:
            apertar(b, 'Sim (cancelar o assistente)')
    if janela(WIZ):
        win32gui.PostMessage(janela(WIZ), win32con.WM_CLOSE, 0, 0)


def falhar(motivo, fechar=True):
    if fechar:
        try:
            cancelar_assistente()
        except Exception:
            pass
    fim(ok=False, erro=motivo)


def tirar_outros_da_frente(principal):
    """O DP ou o Fiscal por cima do Contábil (03/12/2026): minimiza (continuam abertos)."""
    meu = proc.pid_da_janela(principal)
    feitas = set()
    for h in topo():
        try:
            c = classe(h)
            if win32gui.IsIconic(h) or not c.startswith('Tfrm') or c == 'TfrmPrincipalPhd' or proc.pid_da_janela(h) == meu:
                continue
            if '\\alterdata\\' not in proc.exe_da_janela(h):
                continue
            dona = ctypes.windll.user32.GetAncestor(h, 3) or h
            if dona not in feitas:
                feitas.add(dona)
                win32gui.ShowWindow(dona, win32con.SW_MINIMIZE)
        except Exception:
            continue
    if feitas:
        print('TELA: minimizei ' + str(len(feitas)) + ' janela(s) de outro programa do Alterdata', flush=True)
        time.sleep(.6)


def grupo(w, *pedacos):
    for c in filhos(w):
        if classe(c) == 'TGroupBox' and all(p in norm(texto(c)) for p in pedacos):
            return c
    return None


def caixas_do(g, classes=('TEdit', 'TMaskEdit')):
    cs = [c for c in filhos(g) if classe(c) in classes and win32gui.IsWindowVisible(c)]
    return sorted(cs, key=lambda c: (caixa(c)[1] // 15, caixa(c)[0]))


def digitar(c, txt, oque, fim_='{TAB}'):
    x0, y0, x1, y1 = caixa(c)
    clique(oque)
    mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
    time.sleep(.2)
    keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 30}', pause=0.01)
    keyboard.send_keys(txt + fim_, pause=0.04)
    time.sleep(.6)


def digitar_conferindo(w, c, txt, oque, ler=None, fim_='{TAB}'):
    """Digita e lê de volta; não ficou, traz o assistente para a frente e digita de novo (até 3 vezes)."""
    ler = ler or (lambda: ''.join(ch for ch in texto(c) if ch.isdigit()))
    alvo = ''.join(ch for ch in txt if ch.isdigit())
    for vez in range(3):
        try:
            win32gui.SetForegroundWindow(w)
        except Exception:
            pass
        digitar(c, txt, oque, fim_)
        for m in mensagens():
            t = texto_da_mensagem(m)
            b = botao(m, 'OK')
            if b:
                apertar(b, 'OK')
            falhar('ao digitar ' + oque + ', o Contábil avisou: ' + t)
        if ler() == alvo:
            return
        diag(oque + ' não ficou ' + txt + ' (ficou "' + texto(c) + '"): de novo')
    falhar(oque + ' não ficou ' + txt + ' (ficou "' + texto(c) + '")')


def linhas_de(cs):
    """As caixas agrupadas por linha (o código à esquerda, o nome à direita)."""
    rows = []
    for c in cs:
        y = caixa(c)[1]
        for r in rows:
            if abs(caixa(r[0])[1] - y) < 15:
                r.append(c)
                break
        else:
            rows.append([c])
    return [sorted(r, key=lambda c: caixa(c)[0]) for r in rows]


try:
    if not (CODIGO.isdigit() and DE.isdigit() and PARA.isdigit() and INICIO and FIM):
        fim(ok=False, erro='uso: alterdata_substituir_contas.py <código> <de> <para> <início> <fim>')
    if DE == PARA:
        fim(ok=False, erro='a conta "de" e a "para" são a mesma (' + DE + ')')
    if any(classe(h).startswith('TfrmLogin') for h in topo()):
        fim(ok=False, erro='o Alterdata Contábil está na tela de login')
    principal = abrir.principal_do('contabil')
    if not principal:
        fim(ok=False, erro='o Alterdata Contábil não está aberto')
    PRINCIPAL['h'] = principal
    tirar_outros_da_frente(principal)
    win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
    try:
        win32gui.SetForegroundWindow(principal)
    except Exception:
        pass
    time.sleep(.6)

    # o assistente: já aberto, continua dali; senão, Manutenção › Substitui Contas
    w = janela(WIZ)
    if w:
        passo('o assistente da Substituição de Contas já estava aberto: continuo dali')
    else:
        import alterdata_faixa as fx

        class _W:
            def __init__(self, h):
                self.handle = h
        passo('Manutenção › Substitui Contas')
        try:
            fx.aba(_W(principal), 'Manutenção')
            fx.botao(_W(principal), 'Substitui Contas')
        except Exception as e:
            falhar('não achei Manutenção › Substitui Contas: ' + str(e)[:200], fechar=False)
        w = esperar(lambda: janela(WIZ), 30)
        if not w:
            falhar('o assistente da Substituição de Contas não abriu', fechar=False)
        time.sleep(1)
    try:
        win32gui.SetForegroundWindow(w)
    except Exception:
        pass
    # a primeira página (a apresentação): Avançar
    if not grupo(w, 'empresa') or not win32gui.IsWindowVisible(grupo(w, 'empresa')):
        b = botao(w, 'Avançar >', 'Avançar')
        if not b:
            falhar('não achei o Avançar do assistente')
        apertar(b, 'Avançar')
        esperar(lambda: grupo(w, 'empresa') and win32gui.IsWindowVisible(grupo(w, 'empresa')), 10)
    g_emp, g_contas, g_lote, g_per = grupo(w, 'empresa'), grupo(w, 'contas'), grupo(w, 'lote'), grupo(w, 'periodo')
    if not (g_emp and g_contas and g_per):
        falhar('a tela do assistente não está como a gravada (faltam os grupos Empresa, Contas ou Período)')

    # a empresa
    ce = caixas_do(g_emp)
    if not ce:
        falhar('não achei a caixa da empresa')
    passo('empresa ' + CODIGO)
    digitar_conferindo(w, ce[0], str(int(CODIGO)), 'empresa', ler=lambda: str(int(''.join(ch for ch in texto(ce[0]) if ch.isdigit()) or 0)))
    time.sleep(.8)
    nome_emp = next((texto(c) for c in caixas_do(g_emp)[1:] if texto(c).strip()), '')

    # as contas: a linha de cima é o "Substituir de", a de baixo o "Para"; o código à esquerda, o nome à direita
    linhas = linhas_de(caixas_do(g_contas, ('TEdit',)))
    if len(linhas) < 2:
        falhar('não achei as caixas "Substituir de" e "Para"')
    (c_de, *resto_de), (c_para, *resto_para) = linhas[0], linhas[1]
    passo('substituir de ' + DE)
    digitar_conferindo(w, c_de, DE, 'conta "Substituir de"')
    time.sleep(.8)
    passo('para ' + PARA)
    digitar_conferindo(w, c_para, PARA, 'conta "Para"')
    time.sleep(.8)
    nome_de = next((texto(c) for c in resto_de if texto(c).strip()), '')
    nome_para = next((texto(c) for c in resto_para if texto(c).strip()), '')

    # o lote em branco (o Vitor: "a gente não coloca o número do lote")
    if g_lote:
        cl = caixas_do(g_lote, ('TEdit',))
        if cl and texto(cl[0]).strip():
            passo('lote em branco')
            digitar(cl[0], '', 'lote (em branco)')

    # o período (a máscara: dígitos a partir do começo)
    datas = caixas_do(g_per, ('TMaskEdit',))
    if len(datas) < 2:
        falhar('não achei as datas do Período de Apuração')
    passo('período ' + INICIO + ' a ' + FIM)
    for c, d in zip(datas[:2], (INICIO, FIM)):
        for vez in range(3):
            x0, y0, x1, y1 = caixa(c)
            clique('período ' + d)
            mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
            keyboard.send_keys('{HOME}' + d.replace('/', '') + '{TAB}', pause=0.04)
            time.sleep(.5)
            if texto(c) == d:
                break
            diag('a data não ficou ' + d + ' (ficou "' + texto(c) + '"): de novo')
        if texto(c) != d:
            falhar('a data não ficou ' + d + ' (ficou "' + texto(c) + '")')
    # "Substituir todo Movimento a partir da última Data de Fechamento": desmarcada (vale o período)
    for cb in filhos(g_per):
        if classe(cb) in ('TCheckBox', 'TcxCheckBox') and win32gui.SendMessage(cb, win32con.BM_GETCHECK, 0, 0) == 1:
            apertar(cb, 'desmarcar "Substituir todo Movimento a partir da última Data de Fechamento"')

    # a conferência antes do Concluir
    lido = {'empresa': texto(ce[0]), 'nomeEmpresa': nome_emp, 'de': texto(c_de), 'nomeDe': nome_de, 'para': texto(c_para), 'nomePara': nome_para,
            'inicio': texto(datas[0]), 'fim': texto(datas[1])}
    diag('na tela: ' + json.dumps(lido, ensure_ascii=False))
    if not nome_de or nome_de.strip().isdigit():
        falhar('o Contábil não mostrou o nome da conta ' + DE + ' (não existe no plano?)')
    if not nome_para or nome_para.strip().isdigit():
        falhar('o Contábil não mostrou o nome da conta ' + PARA + ' (não existe no plano?)')
    if NOME_TEM and norm(NOME_TEM) not in norm(nome_para):
        falhar('a conta ' + PARA + ' é "' + nome_para + '", sem "' + NOME_TEM + '" no nome')
    if SIMULAR:
        passo('simulação: tudo preenchido e conferido; cancelei sem concluir')
        cancelar_assistente()
        fim(ok=True, simulado=True, **lido)

    # Concluir
    b = botao(w, 'Concluir')
    if not b:
        falhar('não achei o Concluir')
    passo('substituindo ' + DE + ' (' + nome_de + ') por ' + PARA + ' (' + nome_para + ') de ' + INICIO + ' a ' + FIM)
    apertar(b, 'Concluir')
    limite = time.time() + 15 * 60
    pronto = False
    while time.time() < limite:
        time.sleep(1)
        for m in mensagens():
            t = texto_da_mensagem(m)
            # pede para digitar "Confirma" (a ajuda: centro de custo obrigatório numa conta e na outra não): o robô não digita
            if any(classe(c) in ('TEdit', 'Edit') for c in filhos(m)) or 'confirma' in norm(t) and 'digite' in norm(t):
                falhar('o Contábil pediu para digitar a confirmação: ' + t + ' (não digitei; nada foi substituído)')
            ok = botao(m, 'OK')
            if ok and not botao(m, 'Sim', 'Não', 'Nao'):
                diag('depois do Concluir, o Contábil disse: ' + t)
                apertar(ok, 'OK')
                continue
            falhar('depois do Concluir, o Contábil perguntou: ' + t + ' (respondi Não; ensine a resposta)')
        bc, bf = botao(w, 'Concluir'), botao(w, 'Fechar')
        if not janela(WIZ):
            pronto = True
            break
        if bf and win32gui.IsWindowEnabled(bf) and (not bc or not win32gui.IsWindowEnabled(bc)):
            pronto = True
            break
    if not pronto:
        falhar('a substituição não terminou em 15 min', fechar=False)
    # o que o assistente escreveu no fim (a lista do que foi trocado)
    log = ''
    if janela(WIZ):
        for c in filhos(w):
            if classe(c) in ('TMemo', 'TRichEdit', 'TListBox', 'TcxMemo') and texto(c).strip():
                log = texto(c).strip()
                break
    diag('o assistente disse: ' + (log[:1500] or '(nada escrito)'))
    passo('substituído: ' + DE + ' → ' + PARA)
    # Fechar e voltar para a tela inicial do Contábil
    if janela(WIZ):
        bf = botao(w, 'Fechar')
        if bf:
            apertar(bf, 'Fechar')
        esperar(lambda: not janela(WIZ), 8)
        if janela(WIZ):
            win32gui.PostMessage(janela(WIZ), win32con.WM_CLOSE, 0, 0)
    passo('fechei o assistente: de volta à tela inicial do Contábil')
    fim(ok=True, **lido, log=log[:3000])
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
