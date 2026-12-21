# As notas do Alterdata Fiscal pelo robô do servidor (16/11/2026, Vitor: "queria ensinar o robo do servidor a pegar entradas,
# saidas e tomados e prestados da etapa de importacao"). O caminho que o Vitor passou:
#   - Entradas e Saídas: Lançamentos → Notas Fiscais e Produtos → a empresa, o tipo (Entrada / Saída), notas canceladas: Não,
#     o período (um mês ou o lote) → Filtrar → "Exportar dados em Excel" (canto superior) → Salvar;
#   - Tomados e Prestados: Lançamentos → ISS, Receitas e Deduções → a empresa, ISS Saída (prestados) ou Tomador (tomados),
#     o período → Filtrar → Exportar dados em Excel → Salvar.
# A planilha é a mesma que a pessoa sobe na Importação da Tarefa.
#
# O robô nunca viu essas telas: não há posição medida. Tudo é achado pelo NOME que o Alterdata expõe ao UI Automation (como a
# faixa de opções do Contábil, alterdata_faixa.py) e pelo rótulo ao lado de cada campo ("Empresa", "Período"…). Cada tela nova
# vai para o log (DIAG: os itens com tipo, nome e posição), e o erro diz o que faltou: é assim que o roteiro aprende a tela.
#
# Travas (nada além de filtrar e exportar):
# - só preenche empresa, tipo, canceladas e período; só clica em Filtrar, no Exportar dados em Excel e no Salvar;
# - nunca clica em Gravar, Incluir, Excluir, Alterar, Confirmar nem em Sim; pergunta depois do Salvar ("abrir o arquivo?") leva Não;
# - o login do Fiscal só com a credencial do robô (nads-alterdata-robo), uma tentativa, pelo alterdata_login.py;
# - qualquer janela inesperada: para, conta o que viu e fecha só a janela da consulta que abriu.
#
# Uso: python alterdata_fiscal.py <entradas|saidas|tomados|prestados> <código> <dd/mm/aaaa início> <dd/mm/aaaa fim> <caminho .xls>
#      python alterdata_fiscal.py --ver <entradas|…> <código>   (só abre a tela e conta o que tem nela; não filtra nem exporta)
# Escreve PASSO:/CLIQUE:/DIAG: e, no fim, RESULTADO: {"ok":true,"arquivo":…,"bytes":…} ou {"ok":false,"erro":"…"}.
import glob
import json
import os
import subprocess
import sys
import time
import unicodedata

import win32api
import win32con
import win32gui
from pywinauto import Desktop, keyboard, mouse

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_processo as proc  # noqa: E402
import alterdata_vez as vez  # noqa: E402

SO_VER = '--ver' in sys.argv
ARGS = [a for a in sys.argv[1:] if a != '--ver']
RELATORIO = ARGS[0] if ARGS else ''
CODIGO = ARGS[1] if len(ARGS) > 1 else ''
INICIO = ARGS[2] if len(ARGS) > 2 else ''
FIM = ARGS[3] if len(ARGS) > 3 else ''
DESTINO = ARGS[4] if len(ARGS) > 4 else ''
NOTAS = RELATORIO in ('entradas', 'saidas')
TELA = 'Notas Fiscais e Produtos' if NOTAS else 'ISS, Receitas e Deduções'
PEDACOS_DA_TELA = ('notas', 'produtos') if NOTAS else ('iss', 'receitas')
# onde o Fiscal fica instalado (o Contábil fica em Pack\Diamond\Contabil\wcont.exe); ALTERDATA_WFISCAL manda
PACK = os.path.dirname(os.path.dirname(proc.CONTABIL))
PROIBIDOS = ('gravar', 'incluir', 'excluir', 'alterar', 'confirmar', 'sim', 'apagar', 'cancelar nota', 'transmitir')

uia = Desktop(backend='uia')


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    print('CLIQUE: ' + t, flush=True)


def diag(t):
    # o log do robô corta a linha em 300 caracteres: vai em pedaços
    t = ' '.join(str(t).split())
    while t:
        print('DIAG: ' + t[:260], flush=True)
        t = t[260:]


def fim(**r):
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)


def norm(t):
    t = unicodedata.normalize('NFD', str(t or '')).encode('ascii', 'ignore').decode().lower()
    return ' '.join(t.replace('&', '').replace('…', '').replace('...', '').replace(':', ' ').replace('?', ' ').split())


def esperar(teste, segundos, intervalo=0.4):
    limite = time.time() + segundos
    while time.time() < limite:
        x = teste()
        if x:
            return x
        time.sleep(intervalo)
    return None


# ---------- as janelas do Fiscal ----------
def topo_do_fiscal():
    r = []

    def junta(h, _):
        try:
            if win32gui.IsWindowVisible(h) and proc.do_fiscal(h):
                x0, y0, x1, y1 = win32gui.GetWindowRect(h)
                if x1 > x0 and y1 > y0 and win32gui.GetClassName(h) != 'TApplication':
                    r.append(h)
        except Exception:
            pass
        return True

    win32gui.EnumWindows(junta, None)
    return r


def descrever(h):
    try:
        x0, y0, x1, y1 = win32gui.GetWindowRect(h)
        return win32gui.GetClassName(h) + ' "' + (win32gui.GetWindowText(h) or '')[:40] + '" ' + str(x1 - x0) + 'x' + str(y1 - y0)
    except Exception:
        return '?'


def login_do_fiscal():
    return next((h for h in topo_do_fiscal() if win32gui.GetClassName(h).startswith('TfrmLogin')), None)


def principal_do_fiscal():
    hs = [h for h in topo_do_fiscal() if win32gui.GetClassName(h).startswith('Tfrm') and not win32gui.GetClassName(h).startswith('TfrmLogin')]
    if not hs:
        return None
    pref = [h for h in hs if win32gui.GetClassName(h) == 'TfrmPrincipal']

    def area(h):
        x0, y0, x1, y1 = win32gui.GetWindowRect(h)
        return (x1 - x0) * (y1 - y0)
    return max(pref or hs, key=area)


def exe_do_fiscal():
    if os.environ.get('ALTERDATA_WFISCAL'):
        return os.environ['ALTERDATA_WFISCAL']
    achados = []
    for pasta in glob.glob(os.path.join(PACK, '*')):
        if 'fisc' not in os.path.basename(pasta).lower() or not os.path.isdir(pasta):
            continue
        for exe in glob.glob(os.path.join(pasta, '*.exe')):
            n = os.path.basename(exe).lower()
            if any(x in n for x in ('unins', 'atualiz', 'update', 'setup', 'instal', 'config', 'suporte', 'registr')):
                continue
            achados.append(exe)
    diag('o Fiscal em ' + PACK + ': ' + (', '.join(achados) or 'nenhum .exe numa pasta com "fisc" no nome; pastas: ' + ', '.join(os.path.basename(p) for p in glob.glob(os.path.join(PACK, '*')))))
    # o programa do Fiscal é o wfiscal.exe (16/11/2026, no PC do Vitor: na pasta também há o wfiscal1, o importanfe, o DIEF…)
    certo = [e for e in achados if os.path.basename(e).lower() == 'wfiscal.exe']
    w = [e for e in achados if os.path.basename(e).lower().startswith('w')]
    return (certo or w or achados or [''])[0]


def tem_credencial():
    r = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alterdata_login.py'), '--tem'],
                       capture_output=True, text=True, encoding='utf-8', timeout=60)
    return 'TEM: sim' in (r.stdout or '')


def entrar_no_fiscal():
    """O Fiscal aberto e logado: devolve a janela principal (abre e entra com o usuário do robô se precisar)."""
    p = principal_do_fiscal()
    if p:
        # o Fiscal aberto e logado (uma tela de login de outro Fiscal ao lado não importa)
        return p
    # sem a credencial do robô neste PC, abrir o Fiscal não adianta: ele pararia na tela de login (16/11/2026)
    if not tem_credencial():
        fim(ok=False, erro='o Alterdata Fiscal não está aberto e logado neste ' + ('servidor' if os.environ.get('ARQ_SO_SERVIDOR') == '1' else 'PC')
            + ' (e o robô não tem a credencial para entrar): abra o Fiscal, entre e peça de novo')
    if not login_do_fiscal():
        exe = exe_do_fiscal()
        if not exe or not os.path.exists(exe):
            fim(ok=False, erro='o Alterdata Fiscal não está aberto e não achei o programa dele (' + (exe or PACK) + ')')
        passo('abrindo o Alterdata Fiscal')
        clique('abrindo ' + os.path.basename(exe))
        subprocess.Popen([exe], cwd=os.path.dirname(exe), creationflags=0x00000008)   # DETACHED_PROCESS
        h = esperar(lambda: login_do_fiscal() or principal_do_fiscal(), 180, 1)
        if not h:
            fim(ok=False, erro='abri o Alterdata Fiscal e nem a tela de login nem a principal apareceram em 3 min (janelas: ' + '; '.join(descrever(x) for x in topo_do_fiscal()) + ')')
        time.sleep(2)
    lg = login_do_fiscal()
    if lg:
        passo('entrando no Fiscal com o usuário do robô')
        clique('login do Fiscal')
        env = dict(os.environ, ALTERDATA_PID=str(proc.pid_da_janela(lg)))
        r = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alterdata_login.py')],
                           capture_output=True, text=True, encoding='utf-8', env=env, timeout=150)
        linha = next((l for l in r.stdout.splitlines() if l.startswith('RESULTADO:')), '')
        try:
            res = json.loads(linha[len('RESULTADO:'):].strip())
        except Exception:
            res = {'ok': False, 'erro': 'o login parou sem resultado'}
        if not res.get('ok'):
            # login=True só quando a senha foi tentada e recusada: a fila para os próximos (a conta pode ser bloqueada)
            tentou = not str(res.get('erro', '')).startswith('sem a credencial') and not res.get('semTela')
            fim(ok=False, login=tentou, erro='o login do robô no Fiscal não deu: ' + str(res.get('erro', ''))[:200])
    p = esperar(lambda: not login_do_fiscal() and principal_do_fiscal(), 120, 1)
    if not p:
        fim(ok=False, erro='o Fiscal não abriu a janela principal depois do login (janelas: ' + '; '.join(descrever(x) for x in topo_do_fiscal()) + ')')
    time.sleep(3)   # acabou de abrir: deixa carregar
    return p


# ---------- os itens de uma janela pelo UI Automation ----------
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


def classe(e):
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


def itens(h):
    try:
        todos = uia.window(handle=h).descendants()
    except Exception:
        return []
    r = []
    for e in todos:
        try:
            if e.is_visible():
                l, t, rr, b = caixa(e)
                if rr > l and b > t:
                    r.append(e)
        except Exception:
            pass
    return r


def contar_tela(h, rotulo):
    """O que tem na janela (para o log): tipo, classe, nome, valor e posição de cada item, os de nome ou de entrada primeiro."""
    x0, y0, _, _ = win32gui.GetWindowRect(h)
    linhas = []
    for e in itens(h):
        n, t = nome(e), tipo(e)
        if not n and t not in ('Edit', 'ComboBox', 'CheckBox', 'RadioButton', 'Button', 'DataItem', 'MenuItem'):
            continue
        l, tp, r, b = caixa(e)
        linhas.append(t + '/' + classe(e) + ('"' + n[:30] + '"' if n else '') + ('=' + valor(e)[:20] if t in ('Edit', 'ComboBox') else '') + '@' + str(l - x0) + ',' + str(tp - y0) + ' ' + str(r - l) + 'x' + str(b - tp))
    diag(rotulo + ' (' + descrever(h) + '), ' + str(len(linhas)) + ' itens: ' + ' | '.join(linhas[:90]))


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


def entrada(e):
    t, c = tipo(e), classe(e).lower()
    return t in ('Edit', 'ComboBox') or 'edit' in c or 'combo' in c or 'date' in c or 'mask' in c


def rotulo_achado(its, *comecos):
    """O rótulo (Text/Static, ou qualquer item não clicável) cujo nome começa com um dos começos."""
    cs = [norm(x) for x in comecos]
    for e in its:
        if tipo(e) in ('Text', 'Pane', 'Group', 'Custom', '') and any(norm(nome(e)).startswith(c) for c in cs):
            return e
    for e in its:
        if not entrada(e) and tipo(e) not in ('Button', 'MenuItem') and any(norm(nome(e)).startswith(c) for c in cs):
            return e
    return None


def entradas_ao_lado(its, rot, n=1):
    """As caixas à direita do rótulo, na mesma linha (as de dentro de outra caixa não contam), da esquerda para a direita."""
    l, t, r, b = caixa(rot)
    cy = (t + b) // 2
    cands = []
    for e in its:
        if not entrada(e):
            continue
        el, et, er, eb = caixa(e)
        if el >= r - 4 and abs((et + eb) // 2 - cy) <= 12 and el - r < 500:
            cands.append(e)
    # a caixa de fora e a de dentro (TcxTextEdit e o TcxCustomInnerTextEdit): fica a de fora, sem repetir a posição
    vistos, r2 = [], []
    for e in sorted(cands, key=lambda e: caixa(e)[0]):
        el = caixa(e)[0]
        if any(abs(el - v) < 8 for v in vistos):
            continue
        vistos.append(el)
        r2.append(e)
    return r2[:n]


JANELA = {'h': None}   # a janela principal do Fiscal: os cliques só caem nela (alterdata_processo.garantir_ponto, 03/12/2026)


def clicar(e, oque):
    clique(oque)
    if norm(nome(e)) in PROIBIDOS:
        falhar('ia clicar em "' + nome(e) + '", que não é permitido ao robô')
    x, y = meio(e)
    if JANELA['h'] and not proc.garantir_ponto(JANELA['h'], x, y):
        falhar('outra janela está na frente de "' + oque + '" e não saiu; não cliquei')
    mouse.click(coords=(x, y))
    time.sleep(.3)


def digitar(e, texto, oque):
    clicar(e, oque)
    keyboard.send_keys('^a{DEL}', pause=0.02)
    keyboard.send_keys(texto, pause=0.03, with_spaces=True)   # só números, datas e "Não": nada que o send_keys leia como tecla
    keyboard.send_keys('{TAB}', pause=0.02)
    time.sleep(.6)


# ---------- mensagens e limpeza ----------
FORM = {'h': None}


def mensagens():
    return [h for h in topo_do_fiscal() if win32gui.GetClassName(h) in ('TMessageForm', '#32770') and (win32gui.GetWindowText(h) or '') not in ('Salvar', 'Salvar como')]


def texto_da_mensagem(h):
    partes = []

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c) and win32gui.GetClassName(c) not in ('Button', 'TButton', 'TBitBtn', 'TcxButton'):
                t = (win32gui.GetWindowText(c) or '').strip()
                if t:
                    partes.append(t)
        except Exception:
            pass
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    if not partes:
        try:
            partes = [nome(e) for e in itens(h) if tipo(e) == 'Text' and nome(e)]
        except Exception:
            pass
    return ' '.join(partes)[:300] or (win32gui.GetWindowText(h) or '')


def botao_win32(h, *rotulos):
    rs = [norm(r) for r in rotulos]
    achou = []

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c) and norm(win32gui.GetWindowText(c)) in rs:
                achou.append(c)
        except Exception:
            pass
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    return achou[0] if achou else None


def responder_nao(h):
    b = botao_win32(h, 'Não', 'Nao', 'Cancelar', 'OK', 'Fechar')
    if b:
        x0, y0, x1, y1 = win32gui.GetWindowRect(b)
        mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
    else:
        win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)


def limpar():
    for h in topo_do_fiscal():
        if (win32gui.GetWindowText(h) or '') in ('Salvar', 'Salvar como'):
            b = botao_win32(h, 'Cancelar')
            if b:
                win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    for h in mensagens():
        responder_nao(h)
    if FORM['h']:
        try:
            win32gui.PostMessage(FORM['h'], win32con.WM_CLOSE, 0, 0)   # é só consulta: nada a gravar
            esperar(lambda: not win32gui.IsWindow(FORM['h']) or not win32gui.IsWindowVisible(FORM['h']), 6)   # o próximo pedido vem logo atrás
        except Exception:
            pass


def falhar(motivo):
    vez.pegar(JANELA['h'])   # a foto e o fechar só com a tela
    try:
        if FORM['h'] and win32gui.IsWindow(FORM['h']):
            contar_tela(FORM['h'], 'a tela quando parou')
    except Exception:
        pass
    try:
        import alterdata_tela
        motivo = alterdata_tela.resumo_do_erro(motivo, 'fiscal-' + RELATORIO)
    except Exception:
        pass
    try:
        limpar()
    except Exception:
        pass
    fim(ok=False, erro=motivo)


def mensagem_na_frente(quando):
    for h in mensagens():
        falhar('o Alterdata Fiscal mostrou uma mensagem ' + quando + ': ' + texto_da_mensagem(h))


# ---------- abrir a tela ----------
def janelas_tfrm_dentro(h):
    r = []

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c) and win32gui.GetClassName(c).startswith('Tfrm'):
                r.append(c)
        except Exception:
            pass
        return True
    try:
        win32gui.EnumChildWindows(h, ver, None)
    except Exception:
        pass
    return r


def abrir_a_tela(principal):
    antes_topo = set(topo_do_fiscal())
    antes_dentro = set(janelas_tfrm_dentro(principal))
    caminho = 'Lançamentos → ' + TELA
    passo('abrindo ' + caminho)
    feito = False
    erros = []
    # 1) a faixa de opções (como no Contábil)
    try:
        import alterdata_faixa as fx
        try:
            fechadas = fx.liberar(win32_da(principal))
            if fechadas:
                print('TELA: o Fiscal estava travado por ' + ', '.join(fechadas) + ' (janela na frente da principal): fechei', flush=True)
        except fx.Falha as e:
            falhar(str(e).replace('Contábil', 'Fiscal'))
        clique('aba Lançamentos')
        fx.aba(win32_da(principal), 'Lançamentos')
        if not botao_ligado(principal) and nota_fiscal_aberta(principal):
            falhar(NOTA_ABERTA)
        clique(TELA)
        fx.botao(win32_da(principal), TELA, pedacos=PEDACOS_DA_TELA)
        feito = True
    except Exception as e:
        erros.append('faixa: ' + str(e)[:300])
    # 2) o menu de cima (Lançamentos ▸ …)
    if not feito:
        try:
            menu_por_nome(principal, ['Lançamentos', TELA])
            feito = True
        except Exception as e:
            erros.append('menu: ' + str(e)[:300])
    if not feito:
        contar_tela(principal, 'a janela principal do Fiscal')
        falhar('não achei ' + caminho + ' (' + ' · '.join(erros) + ')')

    fechados = []

    def nova():
        # os avisos do Alterdata que abrem junto (16/11/2026, no PC do Vitor: a "Apresentação" da Reforma Tributária, só
        # com o Fechar, abriu no lugar da tela): fecha e continua esperando a tela de verdade
        fechar_avisos(fechados)
        for h in topo_do_fiscal():
            if h not in antes_topo and h != principal and win32gui.GetClassName(h).startswith('Tfrm') and not eh_aviso(h):
                return h
        for h in janelas_tfrm_dentro(principal):
            if h not in antes_dentro and not eh_aviso(h):
                return h
        return None
    h = esperar(nova, 20)
    if not h and not mensagens() and not nota_fiscal_aberta(principal):
        # o clique não abriu a tela (07/12/2026, os Tomados da 287 logo depois dos Prestados, com a consulta anterior ainda fechando): de novo, uma vez
        print('TELA: ' + TELA + ' não abriu em 20 s; cliquei de novo', flush=True)
        try:
            proc.trazer_para_frente(principal)
            fx.botao(win32_da(principal), TELA, pedacos=PEDACOS_DA_TELA)
        except Exception as e:
            print('TELA: o segundo clique não deu: ' + str(e)[:200], flush=True)
        h = esperar(nova, 30)
    if fechados:
        print('TELA: fechei o aviso do Alterdata (' + ', '.join(fechados) + ')', flush=True)
        diag('fechei os avisos do Alterdata: ' + ', '.join(fechados))
    if not h:
        mensagem_na_frente('ao abrir ' + TELA)
        if nota_fiscal_aberta(principal):
            falhar(NOTA_ABERTA)
        falhar('cliquei em ' + caminho + ' e nenhuma janela nova abriu (janelas: ' + '; '.join(descrever(x) for x in topo_do_fiscal()) + ')')
    FORM['h'] = h
    time.sleep(1.5)
    fechar_avisos(fechados)
    return h


NOTA_ABERTA = 'a tela Nota Fiscal está aberta no Alterdata Fiscal e deixa o botão "' + TELA + '" desligado: feche essa tela e peça de novo'


def botao_ligado(principal):
    """O botão da tela na faixa está ligado (na dúvida, sim)."""
    try:
        import alterdata_faixa as fx
        b = next((e for e in fx._faixa(win32_da(principal)).descendants(control_type='Button') if nome(e).replace('&', '') == TELA), None)
        return b is None or b.is_enabled()
    except Exception:
        return True


def nota_fiscal_aberta(principal):
    """A tela Nota Fiscal (a lista de notas de uma empresa) aberta no Fiscal deixa cinza os botões "Notas Fiscais e Produtos" e "ISS,
    Receitas e Deduções" (07/12/2026, a 287: o clique não abria nada). Ela põe a aba "Nota Fiscal" a mais na faixa. O robô não fecha: é de
    quem está usando o Fiscal."""
    try:
        import alterdata_faixa as fx
        return any(nome(t).replace('&', '') == 'Nota Fiscal' for t in fx._faixa(win32_da(principal)).descendants(control_type='TabItem'))
    except Exception:
        return False


AVISOS = ('aviso', 'apresentacao', 'notificacao', 'novidade', 'tour', 'dica', 'propaganda', 'informativo')


def eh_aviso(h):
    """Uma janela de aviso do Alterdata (apresentação, novidade, reforma tributária…): pelo nome da classe ou por só ter o Fechar."""
    try:
        cls = norm(win32gui.GetClassName(h))
    except Exception:
        return False
    if any(a in cls for a in AVISOS):
        return True
    return False


def fechar_avisos(fechados):
    for h in topo_do_fiscal():
        if not eh_aviso(h):
            continue
        nomecls = win32gui.GetClassName(h)
        b = None
        for e in itens(h):
            if tipo(e) == 'Button' and norm(nome(e)) in ('fechar', 'ok', 'ver depois', 'agora nao', 'nao mostrar', 'pular'):
                b = e
                break
        if b:
            clique('Fechar (' + nomecls + ')')
            mouse.click(coords=meio(b))
        else:
            win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)
        if nomecls not in fechados:
            fechados.append(nomecls)
        time.sleep(.8)


class _W:
    """O mínimo de uma janela do pywinauto (win32) que o alterdata_faixa.py usa: o handle."""

    def __init__(self, h):
        self.handle = h


def win32_da(h):
    return _W(h)


def menu_por_nome(principal, caminho):
    """Lançamentos ▸ item: o item de menu pelo nome (barra de menu do Windows ou do DevExpress)."""
    pid = proc.pid_da_janela(principal)
    for i, alvo in enumerate(caminho):
        achado = None
        limite = time.time() + 6
        while time.time() < limite and not achado:
            janelas = [principal] + [h for h in topo_do_fiscal() if h != principal and proc.pid_da_janela(h) == pid]
            for h in janelas:
                for e in itens(h):
                    if tipo(e) in ('MenuItem', 'Button', 'ListItem', 'TreeItem', 'Hyperlink') and norm(nome(e)) == norm(alvo):
                        achado = e
                        break
                if achado:
                    break
            if not achado:
                time.sleep(.3)
        if not achado:
            raise RuntimeError('não achei o item "' + alvo + '"')
        clicar(achado, alvo)
        time.sleep(.8)


# ---------- preencher ----------
def escolher_opcao(its, nomes, oque):
    """Uma opção (botão de rádio, item de lista, aba, caixa de marcar) pelo nome; devolve True se clicou."""
    ns = [norm(x) for x in nomes]
    for e in its:
        if tipo(e) in ('RadioButton', 'ListItem', 'TabItem', 'CheckBox', 'Button', 'DataItem') and norm(nome(e)) in ns:
            clicar(e, oque + ': ' + nome(e))
            return True
    return False


def combo_ao_lado(its, comecos, texto, oque):
    rot = rotulo_achado(its, *comecos)
    if not rot:
        return False
    cx = entradas_ao_lado(its, rot, 1)
    if not cx:
        return False
    digitar(cx[0], texto, oque + ': ' + texto)
    return True


BOTOES = {}


def preencher(h):
    its = itens(h)
    # o Exportar guardado agora, com a grade vazia (17/11/2026, Vitor: "um delay imenso": depois do Filtrar, achar o botão lia cada
    # linha da grade pelo UI Automation; 35 s parado em "exportando")
    BOTOES['exportar'] = next((e for e in its if 'excel' in norm(nome(e)) and ('export' in norm(nome(e)) or 'dados' in norm(nome(e))) and tipo(e) not in ('Text', 'Pane', 'Window')), None)
    contar_tela(h, 'a tela ' + TELA)
    if SO_VER:
        fim(ok=True, so_ver=True)

    # O que o Vitor ensinou (17/11/2026, robo/alterdata_ensinar.py no PC dele, a tela TfrmConsultaNotasCDFiscais "Consulta de
    # Notas Fiscais e Produtos"): a empresa é uma caixa com botão (TcxButtonEdit) no alto à esquerda, digita o código e Enter;
    # o período são duas datas (TcxDateEdit) UMA EMBAIXO DA OUTRA, digitadas só com os números (ddmmaaaa); o tipo e as
    # canceladas são botões de opção ("&Entrada"/"&Saída" e "Não", num TcxRadioGroup ao lado); depois o "&Filtrar".
    def por_classe(cls):
        return sorted([e for e in itens(h) if classe(e) == cls], key=lambda e: (caixa(e)[1], caixa(e)[0]))

    def interna(e):
        """A caixa de dentro (onde se digita) de uma caixa do DevExpress; sem ela, a própria."""
        try:
            for f2 in e.descendants():
                if tipo(f2) == 'Edit' or 'inner' in classe(f2).lower():
                    return f2
        except Exception:
            pass
        return e

    # a empresa
    passo('empresa ' + CODIGO)
    caixas_emp = por_classe('TcxButtonEdit')
    if caixas_emp:
        alvo = interna(caixas_emp[0])
    else:
        rot = rotulo_achado(its, 'empresa', 'emp.', 'cod. empresa', 'codigo da empresa')
        cx = entradas_ao_lado(its, rot, 1) if rot else []
        if not cx:
            cx = sorted([e for e in its if entrada(e)], key=lambda e: (caixa(e)[1] // 10, caixa(e)[0]))[:1]
        if not cx:
            falhar('não achei o campo da empresa')
        alvo = cx[0]
    # a empresa conferida depois de digitar (03/12/2026, o Vitor: "não está selecionando a empresa"): o código lido da caixa pelo
    # Windows (WM_GETTEXT); não ficou, digita de novo (até 3 vezes); continua errada, para (não puxa a empresa errada)
    def ler_caixa(e):
        try:
            hd = e.handle
        except Exception:
            hd = None
        if not hd:
            return valor(e)
        try:
            import ctypes
            n = win32gui.SendMessage(hd, win32con.WM_GETTEXTLENGTH, 0, 0)
            buf = ctypes.create_unicode_buffer(n + 1)
            ctypes.windll.user32.SendMessageW(hd, win32con.WM_GETTEXT, n + 1, buf)
            return (buf.value or '').strip() or valor(e)
        except Exception:
            return valor(e)
    digitos = lambda t: ''.join(ch for ch in str(t or '') if ch.isdigit())
    emp_lida = ''
    for tentativa in range(3):
        if tentativa:
            proc.trazer_para_frente(JANELA['h'] or h)
            diag('a empresa não ficou ' + CODIGO + ' (ficou "' + emp_lida + '"): de novo')
        clicar(alvo, 'campo Empresa: ' + str(int(CODIGO)))
        keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 10}', pause=0.03)
        keyboard.send_keys(str(int(CODIGO)) + '{ENTER}', pause=0.06)
        time.sleep(1.5)
        mensagem_na_frente('ao escolher a empresa ' + CODIGO)
        emp_lida = ler_caixa(alvo)
        if not digitos(emp_lida) or int(digitos(emp_lida)) == int(CODIGO):
            break
    diag('a empresa na tela: "' + emp_lida + '"')
    if digitos(emp_lida) and int(digitos(emp_lida)) != int(CODIGO):
        falhar('a empresa na tela (' + emp_lida + ') não é a pedida (' + CODIGO + '); não puxei')
    its = itens(h)

    # o tipo
    if NOTAS:
        quero = ('Entrada', 'Entradas') if RELATORIO == 'entradas' else ('Saída', 'Saídas', 'Saida', 'Saidas')
        passo('tipo ' + quero[0])
        radios = [e for e in its if tipo(e) == 'RadioButton']
        diag('as opções da tela: ' + ' | '.join(nome(e) + '@' + str(caixa(e)[0]) + ',' + str(caixa(e)[1]) for e in radios))
        tipo_r = next((e for e in radios if norm(nome(e)) in [norm(q) for q in quero]), None)
        if tipo_r:
            clicar(tipo_r, 'tipo: ' + nome(tipo_r).replace('&', ''))
        elif not escolher_opcao(its, quero, 'tipo') and not combo_ao_lado(its, ('tipo',), quero[0], 'tipo'):
            falhar('não achei onde escolher o tipo ' + quero[0])
        passo('notas canceladas: não')
        # o "Não" das canceladas: o botão de opção "Não" mais perto, à direita do tipo (a tela pode ter outros "Não")
        naos = [e for e in radios if norm(nome(e)) == 'nao']
        if tipo_r and naos:
            tx, ty = caixa(tipo_r)[0], caixa(tipo_r)[1]
            perto = sorted([e for e in naos if caixa(e)[0] > tx], key=lambda e: (abs(caixa(e)[1] - ty), caixa(e)[0] - tx))
            nao = (perto or sorted(naos, key=lambda e: abs(caixa(e)[1] - ty)))[0]
            clicar(nao, 'notas canceladas: Não')
        elif naos:
            clicar(naos[0], 'notas canceladas: Não')
        else:
            diag('não achei o "Não" das canceladas: segui com o que a tela já tinha')
    else:
        # a tela do ISS como o Vitor ensinou (17/11/2026, TfrmConsultaISSFatDed "Consulta de movimento de ISS / Faturamento e
        # Deduções"): "ISS Saída" (os prestados) ou "ISS Tomador" (os tomados), depois "Referência" (a data da competência)
        quero = ('ISS Tomador', 'Tomador', 'Tomados', 'Serviços Tomados') if RELATORIO == 'tomados' else ('ISS Saída', 'ISS Saida', 'Saída', 'Saida', 'Prestados', 'Serviços Prestados')
        passo('tipo ' + quero[0])
        radios = [e for e in its if tipo(e) == 'RadioButton']
        diag('as opções da tela: ' + ' | '.join(nome(e) for e in radios))
        ref = next((e for e in radios if norm(nome(e)) == 'referencia'), None)
        if not escolher_opcao(its, quero, 'tipo') and not combo_ao_lado(its, ('tipo', 'iss', 'operacao', 'movimento'), quero[0], 'tipo'):
            chave = 'tomad' if RELATORIO == 'tomados' else 'saida'
            alvo = next((e for e in its if chave in norm(nome(e)) and tipo(e) not in ('Text', 'Pane', 'Window', 'Edit')), None)
            if not alvo:
                falhar('não achei onde escolher ' + quero[0])
            clicar(alvo, 'tipo: ' + nome(alvo))
        if ref:
            time.sleep(.3)
            clicar(ref, 'data pela Referência')
        else:
            diag('não achei o "Referência": segui com a data que a tela já tinha')
    time.sleep(.5)
    its = itens(h)

    # o período: as duas datas (TcxDateEdit), a de cima é o início
    passo('período ' + INICIO + ' a ' + FIM)
    datas = por_classe('TcxDateEdit')
    if len(datas) < 2:
        rot = rotulo_achado(its, 'periodo', 'data', 'competencia', 'de ')
        datas = entradas_ao_lado(its, rot, 2) if rot else []
    if len(datas) < 2:
        datas = sorted([e for e in its if entrada(e) and len(valor(e)) >= 8 and valor(e).count('/') == 2], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if len(datas) < 2:
        falhar('não achei as duas datas do período')
    datas = datas[:2]

    # a data do DevExpress não diz o valor ao UI Automation (17/11/2026: voltava vazio) e o GetWindowText não lê caixa de outro
    # programa: o WM_GETTEXT na caixa e na de dentro (03/12/2026: sem ler, as Entradas da 237 saíram com o período velho)
    def wm_texto(hd):
        try:
            import ctypes
            n = win32gui.SendMessage(hd, win32con.WM_GETTEXTLENGTH, 0, 0)
            buf = ctypes.create_unicode_buffer(n + 1)
            ctypes.windll.user32.SendMessageW(hd, win32con.WM_GETTEXT, n + 1, buf)
            return (buf.value or '').strip()
        except Exception:
            return ''

    def texto_da_data(c):
        v = valor(c)
        if v and v.count('/') == 2:
            return v
        try:
            hd = c.handle
        except Exception:
            hd = None
        if not hd:
            return ''
        t = wm_texto(hd)
        if t.count('/') == 2:
            return t
        filhos_t = []

        def ver(x, _):
            tx = wm_texto(x)
            if tx.count('/') == 2:
                filhos_t.append(tx)
            return True
        try:
            win32gui.EnumChildWindows(hd, ver, None)
        except Exception:
            pass
        return filhos_t[0] if filhos_t else ''

    def aviso_com_ok(quando):
        # o "Aviso" do Fiscal (o Vitor clica em OK, 03/12/2026): só OK; vai para o log e segue
        for m in mensagens():
            b = botao_win32(m, 'OK')
            if b and not botao_win32(m, 'Sim') and not botao_win32(m, 'Não', 'Nao'):
                diag(quando + ', o Fiscal avisou: ' + texto_da_mensagem(m) + ' (OK)')
                clique('OK (aviso do Fiscal)')
                win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
                time.sleep(1)

    # a de cima é o início, a de baixo o fim (o caminho gravado de novo pelo Vitor em 03/12/2026); cada uma conferida depois de
    # digitar e digitada de novo se não pegou (até 3 vezes)
    def caixa_de_dentro_win32(c):
        try:
            hd = c.handle
        except Exception:
            return None
        achou = []
        try:
            win32gui.EnumChildWindows(hd, lambda x, _: achou.append(x) or True, None)
        except Exception:
            pass
        return achou[0] if achou else hd

    # três jeitos, cada um conferido (03/12/2026: só os dois primeiros números entravam, o dia; o mês e o ano ficavam os de antes):
    # 1) os números a partir do começo (o que sempre funcionou); 2) a caixa limpa e a data inteira com as barras, devagar;
    # 3) o texto posto direto na caixa de dentro (WM_SETTEXT) e o Tab para o Fiscal aceitar
    lidos = []
    for c, d in zip(datas, (INICIO, FIM)):
        lido = ''
        for tentativa in range(3):
            if tentativa:
                proc.trazer_para_frente(JANELA['h'] or h)
                diag('a data não ficou ' + d + ' (ficou "' + (lido or 'sem leitura') + '"): de novo, jeito ' + str(tentativa + 1))
            clicar(interna(c), 'período ' + d)
            if tentativa == 0:
                keyboard.send_keys('{HOME}' + d.replace('/', '') + '{TAB}', pause=0.05)
            elif tentativa == 1:
                keyboard.send_keys('{HOME}+{END}{DEL}', pause=0.05)
                keyboard.send_keys(d + '{TAB}', pause=0.12)
            else:
                dentro = caixa_de_dentro_win32(c)
                if dentro:
                    win32gui.SendMessage(dentro, win32con.WM_SETTEXT, 0, d)
                time.sleep(.2)
                keyboard.send_keys('{END}{TAB}', pause=0.05)
            time.sleep(.7)
            aviso_com_ok('ao digitar a data ' + d)
            lido = texto_da_data(c)
            if not lido or lido == d:
                break
        lidos.append(lido)
    diag('as datas na tela depois de digitar: ' + ' a '.join(x or '(sem leitura)' for x in lidos))
    if all(lidos) and not (lidos[0] == INICIO and lidos[1] == FIM):
        falhar('o período na tela (' + ' a '.join(lidos) + ') não é o pedido (' + INICIO + ' a ' + FIM + ')')
    aviso_com_ok('ao preencher o período')
    mensagem_na_frente('ao preencher o período')

    # Filtrar; o aviso que aparece depois (o Vitor clicou em OK) vai para o log e leva OK
    passo('filtrando')
    its = itens(h)
    f = next((e for e in its if norm(nome(e)) in ('filtrar', 'pesquisar', 'consultar') and tipo(e) in ('Button', 'MenuItem', 'SplitButton', 'Custom', 'Text')), None)
    if not f:
        falhar('não achei o Filtrar')
    clicar(f, 'Filtrar')
    # o aviso vem logo depois do Filtrar; sem aviso em 20 s, segue (o Exportar espera a consulta terminar)
    limite = time.time() + 20
    while time.time() < limite:
        time.sleep(1.5)
        ms = mensagens()
        if not ms:
            continue
        texto = texto_da_mensagem(ms[0])
        diag('depois do Filtrar, o Fiscal avisou: ' + texto)
        t = norm(texto)
        if any(x in t for x in ('nenhum', 'nao ha', 'nao foram encontrad', 'nao existe', 'sem registro')):
            responder_nao(ms[0])
            falhar('o Fiscal não achou notas: ' + texto)
        b = botao_win32(ms[0], 'OK')
        if b:
            clique('OK (aviso do Fiscal)')
            win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
        else:
            responder_nao(ms[0])
        time.sleep(1)
        break
    time.sleep(2)
    vez.enquanto_travado(JANELA['h'], 10 * 60)   # a consulta grande: a tela fica para outro programa enquanto o Fiscal carrega


def achar_exportar(h, principal):
    if BOTOES.get('exportar'):
        b = BOTOES['exportar']
        BOTOES['exportar'] = None   # se não abrir, procura de novo na próxima volta
        return b
    for w in (h, principal):
        for e in itens(w):
            n = norm(nome(e))
            if 'excel' in n and ('export' in n or 'dados' in n or n == 'excel') and tipo(e) not in ('Text', 'Pane', 'Window'):
                return e
    return None


def salvar_como():
    for x in topo_do_fiscal():
        if (win32gui.GetWindowText(x) or '') in ('Salvar', 'Salvar como') or win32gui.GetClassName(x) == '#32770' and 'salvar' in norm(win32gui.GetWindowText(x)):
            return x
    # o "Salvar como" pode ser de outro processo (o Windows): pelo título
    for t in ('Salvar como', 'Salvar'):
        x = win32gui.FindWindow('#32770', t)
        if x and win32gui.IsWindowVisible(x):
            return x
    return None


def exportar(h, principal):
    passo('exportando para o Excel')
    pasta = os.path.dirname(DESTINO)
    antes = set(glob.glob(os.path.join(pasta, '*')))
    sv = None
    limite = time.time() + 120
    tentou_menu = False
    while time.time() < limite and not sv:
        b = achar_exportar(h, principal)
        if not b:
            time.sleep(2)
            continue
        clicar(b, 'Exportar dados em Excel')
        sv = esperar(salvar_como, 8, .2)
        if sv:
            break
        msgs = mensagens()
        if msgs:
            falhar('o Alterdata Fiscal mostrou uma mensagem ao exportar: ' + texto_da_mensagem(msgs[0]))
        # o botão abriu uma lista: o item com "excel"
        if not tentou_menu:
            tentou_menu = True
            pid = proc.pid_da_janela(principal)
            for x in topo_do_fiscal():
                if x in (h, principal) or proc.pid_da_janela(x) != pid:
                    continue
                for e in itens(x):
                    if 'excel' in norm(nome(e)):
                        clicar(e, nome(e))
                        sv = esperar(salvar_como, 8)
                        break
                if sv:
                    break
    if not sv:
        falhar('a janela Salvar não abriu depois do Exportar dados em Excel (2 min)')
    # a caixa "Nome:" do "Salvar como" do Windows (a gravação do Vitor, 17/11/2026: o controle 1148, um Edit dentro do ComboBox)
    nomecx = None
    edits = []

    def ver(c, _):
        try:
            if win32gui.GetClassName(c) == 'Edit' and win32gui.IsWindowVisible(c):
                pai = win32gui.GetParent(c)
                ids = (win32gui.GetDlgCtrlID(c), win32gui.GetDlgCtrlID(pai) if pai else 0, win32gui.GetDlgCtrlID(win32gui.GetParent(pai)) if pai and win32gui.GetParent(pai) else 0)
                edits.append((c, 1148 in ids))
        except Exception:
            pass
        return True
    win32gui.EnumChildWindows(sv, ver, None)
    nomecx = next((c for c, eh in edits if eh), None) or (edits[0][0] if edits else None)
    if not nomecx:
        falhar('não achei o Nome na janela Salvar')
    win32gui.SendMessage(nomecx, win32con.WM_SETTEXT, 0, DESTINO)
    time.sleep(.3)
    b = botao_win32(sv, 'Salvar')
    if not b:
        falhar('não achei o botão Salvar')
    clique('Salvar')
    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    # depois do Salvar: "deseja abrir o arquivo?" leva Não; "já existe, substituir?" não acontece (a pasta é nova)
    novo = None
    tamanhos = []
    limite = time.time() + 120
    gravando = time.time()
    while time.time() < limite:
        time.sleep(.5)
        if time.time() - gravando > 30 and not mensagens():
            vez.soltar()
        for m in mensagens():
            vez.pegar(principal)
            # a pergunta depois do Salvar (a gravação: "Informação", Sim/Não; o Vitor clicou em Sim e o Excel abriu): o robô
            # responde Não (não abre nada); o texto vai para o log
            diag('depois do Salvar, o Fiscal perguntou: ' + texto_da_mensagem(m))
            clique('Não (não abrir o arquivo)')
            responder_nao(m)
            time.sleep(.8)
        novos = [p for p in glob.glob(os.path.join(pasta, '*')) if p not in antes and not p.lower().endswith(('.tmp', '.~tmp')) and not os.path.basename(p).startswith('~$')]
        if novos:
            novo = max(novos, key=os.path.getmtime)
            t = os.path.getsize(novo)
            tamanhos.append(t)
            if t > 0 and tamanhos[-2:] == [t, t]:
                break
    vez.pegar(principal)
    if not novo or os.path.getsize(novo) <= 0:
        falhar('a planilha não apareceu na pasta depois do Salvar')
    return novo


try:
    if RELATORIO not in ('entradas', 'saidas', 'tomados', 'prestados') or not CODIGO.isdigit():
        fim(ok=False, erro='uso: alterdata_fiscal.py <entradas|saidas|tomados|prestados> <código> <início> <fim> <destino>')
    if not SO_VER and not (INICIO and FIM and DESTINO):
        fim(ok=False, erro='faltou o período ou o destino')
    if not SO_VER:
        os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    try:
        import alterdata_tela
        t = alterdata_tela.preparar_tela()
        if t:
            print('TELA: ' + t, flush=True)
    except Exception as e:
        print('TELA: não preparei a tela: ' + type(e).__name__, flush=True)
    principal = entrar_no_fiscal()
    JANELA['h'] = principal
    # os outros programas do Alterdata saem da frente e o Fiscal vem para a frente (03/12/2026: o Contábil por cima pegava os
    # cliques nas datas e as Entradas da 237 saíram com o período velho)
    proc.tirar_outros_da_frente(principal)
    win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(principal)
    time.sleep(.6)
    for m in mensagens():
        responder_nao(m)
    fechar_avisos([])
    form = abrir_a_tela(principal)
    preencher(form)
    arquivo = exportar(form, principal)
    passo('planilha salva')
    limpar()
    fim(ok=True, arquivo=arquivo, bytes=os.path.getsize(arquivo))
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
