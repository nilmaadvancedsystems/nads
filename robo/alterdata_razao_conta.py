# O razão de UMA conta do Alterdata Contábil pelo robô (17/11/2026, Vitor gravou o caminho com o alterdata_ensinar.py: "como
# puxar um razao que upa no nads"; "ate o botao de exportar para excel ta certo, o resto de gravar nos diretorios corretos vc
# orienta ele"). É o arquivo que a pessoa sobe na linha "Razão" de cada banco na Importação da Tarefa. O caminho ensinado:
#   aba Consultas → Lançamentos (a janela TfrmConsultaMovimento "Consulta de Movimentos / Lançamentos") → a empresa (a primeira
#   caixa, Enter) → a conta contábil (a caixa da conta) → as duas datas lado a lado (TcxMaskEdit, ddmmaaaa) → Consultar →
#   Imprimir → Exportar para excel → o "Salvar" do Windows com o caminho que o robô dá.
# Usa o Contábil JÁ ABERTO E LOGADO (nunca digita login nem senha). Travas: só preenche empresa, conta e período e só clica em
# Consultar, Imprimir › Exportar para excel e Salvar; pergunta depois do Salvar leva Não; janela inesperada: para e conta.
#
# Uso: python alterdata_razao_conta.py <código> <conta contábil> <dd/mm/aaaa início> <dd/mm/aaaa fim> <caminho .xls>
# Escreve PASSO:/CLIQUE:/DIAG: e, no fim, RESULTADO: {"ok":true,"arquivo":…,"bytes":…} ou {"ok":false,"erro":"…"}.
import ctypes
import glob
import json
import re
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

# o "só consultar" (Vitor, 02/12/2026, ensinando do zero: "ir em lançamentos, selecionar empresa, conta, período e pesquisar, faz
# isso e para"): preenche, clica em Consultar e para com a tela aberta, sem exportar e sem fechar nada (nem no erro)
SO_CONSULTAR = '--so-consultar' in sys.argv
# a contrapartida em bloco (02/12/2026, o "Alterar contas em lote" que o Vitor gravou): consulta, marca todas as linhas, Ajustes em
# bloco › Contrapartida, a conta nova, Gravar e Atualizar; a tela fica aberta
CONTRAPARTIDA = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--contrapartida=')), '')
# a trava do nome: só grava se o nome da conta nova no Alterdata tiver este pedaço ("deprecia"); sem ele, não grava
NOME_TEM = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--nome-tem=')), '')
# a pesquisa (02/12/2026, a rescisão: "lá embaixo, no pesquisa, você vai colocar o nome do funcionário"): depois do Consultar, o
# texto na "Localização avançada" filtra as linhas da consulta
PESQUISA = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--pesquisa=')), '')
# o lançamento (03/12/2026, o Vitor ensinando a corrigir a rescisão): {"acao": "explorar"} abre o lançamento da primeira linha da
# consulta (duplo clique), descreve a tela e fecha sem gravar; os outros jeitos vêm depois de ver a tela
LANC = json.loads(next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--lancamento=')), '') or '{}')
# a pesquisa pelo valor quando o pedido não traz nenhuma (09/12/2026, a 66: o editarDebito de 31/03 veio sem pesquisa, o robô abriu só as
# 12 primeiras linhas de março do banco e deu "não achei na consulta"; o mesmo pedido com a pesquisa "5.062,64" achou na linha 1). Vale
# para quem procura um lançamento pelo valor; no múltiplo, pelo total (valorTotal), que é o que a linha do banco mostra


def com_milhar(v):
    v = str(v or '').strip()
    return v if '.' in v or not re.match(r'^\d+,\d{2}$', v) else re.sub(r'\B(?=(\d{3})+,)', '.', v)


if not PESQUISA and LANC.get('acao') in ('editarDebito', 'editarValor', 'excluir', 'dividirPartida') and (LANC.get('valorTotal') or LANC.get('valor')):
    PESQUISA = com_milhar(LANC.get('valorTotal') or LANC.get('valor'))
# exportar e deixar a consulta aberta (03/12/2026, a rotina única da rescisão: "não quero que você feche, abre de novo")
MANTER = '--manter' in sys.argv
# o caminho por onde começar a preencher (07/12/2026, Vitor: "ao bugar, tenta outros caminhos"): a fila pede o 2 quando o 1 deu errado
CAMINHO = int(next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--caminho=')), '1'))
ARGS = [a for a in sys.argv[1:] if a not in ('--so-consultar', '--manter') and not a.startswith(('--caminho=', '--contrapartida=', '--nome-tem=', '--pesquisa=', '--lancamento='))]
CODIGO = ARGS[0] if ARGS else ''
CONTA = ARGS[1] if len(ARGS) > 1 else ''
INICIO = ARGS[2] if len(ARGS) > 2 else ''
FIM = ARGS[3] if len(ARGS) > 3 else ''
DESTINO = ARGS[4] if len(ARGS) > 4 else ''
RELATORIO = 'razao-conta'
TELA = 'Lançamentos'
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
    # a regra do Vitor (03/12/2026): "sempre apagar essa pesquisa quando alterar o lançamento e finalizar a conciliação, sempre!"
    if r.get('ok') and (r.get('alterado') or r.get('conciliado') or r.get('inserido')) and FORM.get('h'):
        try:
            if not limpar_pesquisa(FORM['h'], obrigatorio=False):
                r['aviso'] = 'a pesquisa não zerou no fim'
        except SystemExit:
            raise
        except Exception as e:
            r['aviso'] = 'a pesquisa no fim: ' + str(e)[:100]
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
            if win32gui.IsWindowVisible(h) and proc.do_contabil(h) and '\\alterdata\\' in proc.exe_da_janela(h):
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


JANELA = {'h': None}   # a janela principal do Contábil: os cliques só caem nela (alterdata_processo.garantir_ponto, 03/12/2026)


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
    time.sleep(.3)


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


def texto_copiado(m):
    """A mensagem de um aviso padrão do Delphi (TMessageForm): o rótulo não tem janela, mas o Ctrl+C do aviso copia o texto."""
    try:
        import win32clipboard
        win32clipboard.OpenClipboard()
        try:
            win32clipboard.EmptyClipboard()
        finally:
            win32clipboard.CloseClipboard()
        try:
            win32gui.SetForegroundWindow(m)
        except Exception:
            pass
        time.sleep(.4)
        keyboard.send_keys('^c')
        time.sleep(.6)
        win32clipboard.OpenClipboard()
        try:
            return ' '.join(str(win32clipboard.GetClipboardData(win32con.CF_UNICODETEXT)).split())[:400]
        finally:
            win32clipboard.CloseClipboard()
    except Exception:
        return ''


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
    # na ordem (09/12/2026): Não, Cancelar, Fechar; OK só no aviso sem Sim. Antes valia o primeiro botão achado, e numa pergunta
    # "OK/Cancelar" o OK podia sair na frente. Só nas mensagens do Contábil (mensagens() já filtra): o WPHD nunca é respondido
    b = proc.botao_para_nao(h)
    if b:
        x0, y0, x1, y1 = win32gui.GetWindowRect(b)
        mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
    elif proc.pode_fechar(h) and not proc.botao_na_ordem(h, ('Sim', 'Yes')):
        win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)
    else:
        diag('a mensagem "' + texto_da_mensagem(h)[:80] + '" só tem Sim: não respondi')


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
        except Exception:
            pass
        # o aviso de fechar sem atualizar (03/12/2026, o Vitor: "quando der esse aviso ... você clica não, atualiza, depois você fecha")
        for _ in range(8):
            time.sleep(.5)
            ms = mensagens()
            if ms:
                for m in ms:
                    diag('ao fechar a consulta, o Contábil avisou: ' + texto_da_mensagem(m) + ' → Não, Atualizar e fecho')
                    responder_nao(m)
                time.sleep(.8)
                atualizar_consulta(FORM['h'])
                try:
                    win32gui.PostMessage(FORM['h'], win32con.WM_CLOSE, 0, 0)
                except Exception:
                    pass
                time.sleep(1.5)
                for m in mensagens():
                    diag('de novo ao fechar a consulta, o Contábil avisou: ' + texto_da_mensagem(m))
                    responder_nao(m)
                break
            try:
                if not win32gui.IsWindow(FORM['h']) or not win32gui.IsWindowVisible(FORM['h']):
                    break
            except Exception:
                break


def atualizar_depois_de_gravar(h):
    """O Atualizar logo depois do Gravar. A janela fechar não prova que gravou (22/12/2026, a 309: um aviso na frente do Atualizar deu
    erro e a troca, que parecia gravada, não estava no razão). Sem o Atualizar, o pedido termina em erro dizendo para conferir no razão
    antes de repetir: nem "gravado" sem prova, nem repetir às cegas."""
    try:
        a = h and next((e for e in itens(h) if norm(nome(e)).replace('&', '') == 'atualizar' and tipo(e) == 'Button'), None)
        livre = a and (not JANELA['h'] or proc.garantir_ponto(JANELA['h'], *meio(a)))
    except Exception:
        a = livre = None
    if not livre:
        falhar('cliquei no Gravar e a janela fechou, mas não consegui atualizar a consulta (' + ('outra janela na frente do Atualizar' if a else 'não achei o Atualizar') + '): confira no razão se gravou antes de repetir')
    clicar(a, 'Atualizar')
    time.sleep(1.5)


def atualizar_consulta(h):
    """O Atualizar (o botão de baixo) da Consulta de Movimentos."""
    try:
        a = next((e for e in itens(h) if norm(nome(e)).replace('&', '') == 'atualizar' and tipo(e) == 'Button'), None)
    except Exception:
        a = None
    if a:
        clicar(a, 'Atualizar')
        time.sleep(2)
        return True
    return False


def falhar(motivo):
    vez.pegar(FORM['h'] or JANELA['h'])   # a foto e o fechar só com a tela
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
    if not SO_CONSULTAR and not CONTRAPARTIDA and not LANC:   # no "só consultar" e na contrapartida, a tela fica onde parou
        try:
            limpar()
        except Exception:
            pass
    fim(ok=False, erro=motivo)


def mensagem_na_frente(quando):
    for h in mensagens():
        falhar('o Alterdata Fiscal mostrou uma mensagem ' + quando + ': ' + texto_da_mensagem(h))




def salvar_como():
    for x in topo_do_fiscal():
        if win32gui.GetClassName(x) == '#32770' and 'salvar' in norm(win32gui.GetWindowText(x)):
            return x
    for t in ('Salvar', 'Salvar como'):
        x = win32gui.FindWindow('#32770', t)
        if x and win32gui.IsWindowVisible(x):
            return x
    return None


def meses_do_periodo():
    """'09/2026' ou '01/2026 a 09/2026' (o período pedido)."""
    a, b = INICIO[3:], FIM[3:]
    return a if a == b else a + ' a ' + b


def principal_do_contabil():
    hs = [h for h in topo_do_fiscal() if win32gui.GetClassName(h) == 'TfrmPrincipal']
    # mais de um Contábil aberto (Vitor, 19/11/2026): usa um deles, o que não está travado por uma janela
    hs.sort(key=lambda h: 0 if win32gui.IsWindowEnabled(h) else 1)
    if len(hs) > 1:
        print('TELA: ' + str(len(hs)) + ' Contábil abertos: usei um deles', flush=True)
    return hs[0] if hs else None


class _W:
    def __init__(self, h):
        self.handle = h


def consulta_aberta(principal):
    """A Consulta de Movimentos que já está aberta neste Contábil (dentro da principal ou solta), ou None."""
    pid = proc.pid_da_janela(principal)
    for h in janelas_dentro(principal):
        if win32gui.GetClassName(h) == 'TfrmConsultaMovimento':
            return h
    for h in topo_do_fiscal():
        if win32gui.GetClassName(h) == 'TfrmConsultaMovimento' and proc.pid_da_janela(h) == pid and win32gui.IsWindowVisible(h):
            return h
    return None


def abrir_a_consulta(principal):
    # já na tela (02/12/2026, Vitor: "pede ele para ler se esta na tela e so prosseguir, ao inves de inciar tudo do zero"): sem a
    # faixa de opções, a mesma janela
    h = consulta_aberta(principal)
    if h:
        passo('a Consulta de Movimentos já estava aberta: continuo dali')
        FORM['h'] = h
        try:
            if win32gui.IsIconic(h):   # o roteiro do DP minimiza o Contábil que esteja na frente dele (03/12/2026)
                win32gui.ShowWindow(h, win32con.SW_RESTORE)
            proc.trazer_para_frente(h)
        except Exception:
            pass
        # um lançamento feito antes deixa a consulta por atualizar (03/12/2026): Atualizar antes de mexer nela
        atualizar_consulta(h)
        for m in mensagens():
            diag('depois do Atualizar, o Contábil avisou: ' + texto_da_mensagem(m))
            responder_nao(m)
        return h
    antes = set(topo_do_fiscal())
    import alterdata_faixa as fx
    passo('abrindo Consultas → Lançamentos')
    try:
        fechadas = fx.liberar(_W(principal))
        if fechadas:
            print('TELA: o Contábil estava travado por ' + ', '.join(fechadas) + ': fechei', flush=True)
        clique('aba Consultas')
        fx.aba(_W(principal), 'Consultas')
        clique('Lançamentos')
        fx.botao(_W(principal), 'Lançamentos')
    except Exception as e:
        falhar('não achei Consultas → Lançamentos: ' + str(e)[:300])

    # com mais de um Contábil aberto (19/11/2026), só as janelas do Contábil escolhido; a consulta que já estava aberta nele é
    # reaproveitada (o Contábil traz a mesma para a frente em vez de abrir outra; antes o robô esperava uma nova e desistia)
    pid = proc.pid_da_janela(principal)
    def nova():
        # o Contábil sem o banco (30/11/2026, a 581: a "Falha na conexão com o banco de dados" vinha como a consulta nova e o erro
        # saía "não achei a caixa da empresa"): diz o que é, sem mexer no aviso (fechar pode encerrar o Contábil)
        for h in topo_do_fiscal():
            if win32gui.GetClassName(h) == 'TfrmTelaFalhaConexaoBanco' and proc.pid_da_janela(h) == pid:
                falhar('o Contábil está com a "Falha na conexão com o banco de dados" na tela: veja a conexão do Alterdata e peça de novo')
        for h in topo_do_fiscal():
            if h not in antes and h != principal and proc.pid_da_janela(h) == pid and win32gui.GetClassName(h).startswith('Tfrm') and 'aviso' not in win32gui.GetClassName(h).lower():
                return h
        for h in janelas_dentro(principal):
            if win32gui.GetClassName(h) == 'TfrmConsultaMovimento':
                return h
        for h in topo_do_fiscal():
            if win32gui.GetClassName(h) == 'TfrmConsultaMovimento' and proc.pid_da_janela(h) == pid:
                return h
        return None
    h = esperar(nova, 40)
    if not h:
        mensagem_na_frente('ao abrir a consulta de lançamentos')
        falhar('cliquei em Consultas → Lançamentos e a consulta não abriu (janelas: ' + '; '.join(descrever(x) for x in topo_do_fiscal()) + ')')
    FORM['h'] = h
    time.sleep(1.5)
    return h


def janelas_dentro(h):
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


BOTOES = {}


def valor_da_caixa(e, its):
    """O texto da caixa: a de fora (TcxTextEdit/TcxMaskEdit) vem vazia no UI Automation; o texto está na de dentro, no mesmo lugar."""
    v = valor(e)
    if v:
        return v
    l, t, r, b = caixa(e)
    for x in its:
        if x is e or tipo(x) != 'Edit':
            continue
        xl, xt, xr, xb = caixa(x)
        if xl >= l - 2 and xr <= r + 2 and xt >= t - 2 and xb <= b + 2:
            v = valor(x)
            if v:
                return v
    return ''


def limpar_e_digitar(e, texto, oque, fim='{TAB}'):
    # o Ctrl+A não limpa as caixas da Consulta (02/12/2026: a conta virou "31010120261700417004"): o fim e os Backspaces
    clicar(e, oque)
    keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 30}', pause=0.01)
    keyboard.send_keys(texto + fim, pause=0.04)


def tirar_outros_da_frente(principal):
    """Os outros programas do Alterdata (o DP, o Fiscal) saem da frente do Contábil: a regra comum de todos os robôs
    (alterdata_processo.tirar_outros_da_frente, 03/12/2026)."""
    proc.tirar_outros_da_frente(principal)


def para_frente(h):
    # a consulta na frente antes de digitar (02/12/2026: a visualização do DP aberta por cima pegava os cliques do período)
    try:
        win32gui.ShowWindow(h, win32con.SW_RESTORE if win32gui.IsIconic(h) else win32con.SW_SHOW)
    except Exception:
        pass
    proc.trazer_para_frente(h)


AVISO = {'texto': '', 'foto': ''}


def responder_aviso(quando):
    """Um aviso do Contábil no meio do preenchimento: tira a foto (o texto dele quase nunca se lê), responde Não/Cancelar/OK e diz que
    havia um. Aqui ainda não se gravou nada: é só a consulta."""
    ms = mensagens()
    for m in ms:
        AVISO['texto'] = texto_da_mensagem(m)
        try:
            import alterdata_tela
            AVISO['foto'] = alterdata_tela.foto(os.environ.get('ALTERDATA_TELA', ''), 'aviso')[0] if os.environ.get('ALTERDATA_TELA') else ''
        except Exception:
            pass
        diag(quando + ', o Contábil avisou: ' + AVISO['texto'] + ' (respondi e sigo por outro caminho)')
        responder_nao(m)
        time.sleep(.6)
    return bool(ms)


def do_aviso():
    return (' (o Contábil avisou: ' + AVISO['texto'] + (', foto ' + AVISO['foto'] if AVISO['foto'] else '') + ')') if AVISO['texto'] else ''


def por_na_caixa(e, texto, oque, caminho, fim_tecla):
    """Os caminhos para pôr um código numa caixa da Consulta:
    1 = clicar, limpar e digitar;  2 = digitar e sair pela outra tecla;  3 = escrever direto na caixa, sem teclado;
    4 = o 2 devagar, só quando os outros não entraram (22/12/2026, o Vitor: "melhora esse delay nos inputs"; antes o 2 era sempre devagar)."""
    if caminho == 1:
        return limpar_e_digitar(e, texto, oque, fim_tecla)
    outra = '{TAB}' if fim_tecla == '{ENTER}' else '{ENTER}'
    clicar(e, oque + ' (caminho ' + str(caminho) + ')')
    if caminho in (2, 4):
        devagar = caminho == 4
        time.sleep(.5 if devagar else .1)
        keyboard.send_keys('{END}{BACKSPACE 30}{DEL 5}', pause=0.015)
        time.sleep(.3 if devagar else .05)
        keyboard.send_keys(texto, pause=0.15 if devagar else 0.02)
        time.sleep(.3 if devagar else .05)
        keyboard.send_keys(outra)
        return
    # a caixa de dentro, com o foco (o clique acabou de pôr): o texto entra de uma vez
    alvo = win32gui.WindowFromPoint(meio(e))
    if not alvo or 'edit' not in win32gui.GetClassName(alvo).lower():
        return limpar_e_digitar(e, texto, oque, fim_tecla)
    win32gui.SendMessage(alvo, win32con.EM_SETSEL, 0, -1)
    ctypes.windll.user32.SendMessageW(ctypes.c_void_p(alvo), 0x00C2, 1, ctypes.c_wchar_p(texto))   # EM_REPLACESEL
    time.sleep(.3)
    keyboard.send_keys(fim_tecla)


def caminhos():
    # o 2 primeiro (07/12/2026, à noite: em 2 das 3 consultas a empresa não entrou pelo 1 e entrou pelo 2)
    return (2, 1, 3, 4) if CAMINHO == 1 else (3, 4, 2, 1)


def esperar_valor(h, e, serve, segundos, oque):
    """Espera a caixa ficar com o valor pedido, em vez de ler uma vez só (07/12/2026, Vitor: "robô tá embolando todo em conferir
    conta de novo": com o servidor lento, a caixa lida 1 s depois vinha vazia, e o robô apagava e digitava por cima do que o Contábil
    ainda procurava). Devolve (serviu, o que está na caixa)."""
    limite, v = time.time() + segundos, ''
    while True:
        if not contabil_ocupado(1):
            if responder_aviso(oque):
                return False, valor_da_caixa(e, itens(h))
            v = valor_da_caixa(e, itens(h))
            if serve(v):
                return True, v
        if time.time() > limite:
            return False, v
        time.sleep(.3)


def esperar_empresa_carregar(h, mascaras, segundos=8):
    """Escolhida a empresa, o Contábil ainda procura o último mês dela e troca o período sozinho (na 237 vem 02/2202; na 175, 08/5018).
    Só se digita o resto com ele livre e o período parado em três leituras seguidas."""
    limite, antes, iguais = time.time() + segundos, None, 0
    while time.time() < limite and iguais < 2:
        if contabil_ocupado(1):
            antes, iguais = None, 0
        else:
            its = itens(h)
            agora = [valor_da_caixa(m, its) for m in mascaras[:2]]
            iguais = iguais + 1 if agora == antes else 0
            antes = agora
        time.sleep(.3)
    diag('a empresa carregou com o período ' + ' a '.join(antes or ['(sem leitura)']))


def preencher(h):
    para_frente(h)
    # a tela é lida UMA vez, aqui, com a grade vazia (18/11/2026, Vitor: "ta com um delay antes de clicar em exportar": cada leitura
    # da tela inteira pelo UI Automation leva segundos; a descrição completa da tela só vai para o log quando dá erro, no falhar)
    x0, y0, _, _ = win32gui.GetWindowRect(h)
    its = itens(h)
    # o Imprimir guardado agora, com a grade vazia (17/11/2026, Vitor: "um delay imenso para salvar em excel": depois do Consultar,
    # achar o botão lia cada linha da grade pelo UI Automation)
    BOTOES['imprimir'] = next((e for e in its if norm(nome(e)) == 'imprimir' and tipo(e) in ('Button', 'MenuItem', 'SplitButton')), None)
    textos = sorted([e for e in its if classe(e) == 'TcxTextEdit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    mascaras = sorted([e for e in its if classe(e) == 'TcxMaskEdit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    diag('as caixas: ' + ' | '.join(classe(e) + '@' + str(caixa(e)[0] - x0) + ',' + str(caixa(e)[1] - y0) + ' ' + str(caixa(e)[2] - caixa(e)[0]) + 'w' for e in textos + mascaras))
    if not textos:
        falhar('não achei a caixa da empresa')
    emp = textos[0]
    so_digitos = lambda v: ''.join(ch for ch in str(v or '') if ch.isdigit())
    na_tela = so_digitos(valor_da_caixa(emp, its))
    if na_tela and int(na_tela) == int(CODIGO):
        passo('empresa ' + CODIGO + ' (já estava na tela)')
    else:
        passo('empresa ' + CODIGO)
        # conferida logo depois de digitar (03/12/2026: o que se digitava foi parar noutra caixa e só se via no fim)
        for caminho in caminhos():
            para_frente(h)
            por_na_caixa(emp, str(int(CODIGO)), 'campo Empresa: ' + str(int(CODIGO)), caminho, '{ENTER}')
            time.sleep(.15)   # o esperar_valor logo abaixo espera a caixa ficar certa
            certo, v = esperar_valor(h, emp, lambda t: so_digitos(t) and int(so_digitos(t)) == int(CODIGO), 4, 'ao escolher a empresa ' + CODIGO)
            if certo:
                break
            diag('a empresa não ficou ' + CODIGO + ' (ficou "' + v + '") pelo caminho ' + str(caminho) + ': tento outro')
            tirar_outros_da_frente(principal_do_contabil() or h)
        else:
            falhar('a empresa ' + CODIGO + ' não entrou na caixa da Empresa por nenhum dos 4 caminhos (ficou "' + (v or 'vazia') + '")' + do_aviso())
        esperar_empresa_carregar(h, mascaras)
    # a conta: a caixa estreita da mesma linha, depois da empresa (as largas são os nomes que o Alterdata mostra)
    textos = sorted([e for e in its if classe(e) == 'TcxTextEdit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    linha = sorted([e for e in textos if abs(caixa(e)[1] - caixa(emp)[1]) < 15 and caixa(e)[0] > caixa(emp)[0] + 5], key=lambda e: caixa(e)[0])
    estreitas = [e for e in linha if caixa(e)[2] - caixa(e)[0] < 250]
    conta = (estreitas or linha)[:1]
    # na tela pequena (31/12/2026, a 389: a área remota em 1024x768) a caixa do nome da empresa também fica estreita, e o robô punha
    # a conta nela. A linha é sempre: código da empresa, nome da empresa, código da conta, nome da conta
    pequena = len(linha) >= 3 and conta[0] is linha[0]
    if pequena:
        conta = [linha[1]]
    if not conta:
        falhar('não achei a caixa da conta')
    if so_digitos(valor_da_caixa(conta[0], its)) == so_digitos(CONTA):
        passo('conta ' + CONTA + ' (já estava na tela)')
    else:
        passo('conta ' + CONTA)
        # a caixa larga ao lado mostra o nome da conta: só aparece depois que o Contábil achou a conta de verdade
        nome_conta = linha[2] if pequena else next((e for e in linha if caixa(e)[0] > caixa(conta[0])[0] + 5 and caixa(e)[2] - caixa(e)[0] >= 250), None)
        for caminho in caminhos():
            para_frente(h)
            por_na_caixa(conta[0], CONTA, 'campo Conta: ' + CONTA, caminho, '{TAB}')
            time.sleep(.15)
            certo, v = esperar_valor(h, conta[0], lambda t: so_digitos(t) == so_digitos(CONTA) and (caminho != 3 or bool(nome_conta and valor_da_caixa(nome_conta, itens(h)))), 6, 'ao escolher a conta ' + CONTA)
            if certo:
                break
            diag('a conta não ficou ' + CONTA + ' (ficou "' + v + '"); a janela da frente: ' + descrever(win32gui.GetForegroundWindow()) + ', pelo caminho ' + str(caminho) + ': tento outro')
            tirar_outros_da_frente(principal_do_contabil() or h)
        else:
            # a conta não entrou: para aqui, com a foto, em vez de seguir para o período e embolar mais
            falhar('a conta ' + CONTA + ' não entrou na caixa da Conta por nenhum dos 4 caminhos (ficou "' + (v or 'vazia') + '")' + do_aviso())
    mascaras = sorted([e for e in its if classe(e) == 'TcxMaskEdit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    if len(mascaras) < 2:
        falhar('não achei as duas datas do período')
    if INICIO in valor_da_caixa(mascaras[0], its) and FIM in valor_da_caixa(mascaras[1], its):
        passo('período ' + INICIO + ' a ' + FIM + ' (já estava na tela)')
    else:
        passo('período ' + INICIO + ' a ' + FIM)
        para_frente(h)
        for c, d in zip(mascaras[:2], (INICIO, FIM)):
            clicar(c, 'período ' + d)
            keyboard.send_keys('{HOME}' + d.replace('/', '') + '{TAB}', pause=0.04)
            time.sleep(.4)
            # não pegou (a data de antes ficou, ou o clique não chegou na caixa): seleciona tudo e digita de novo, até 3 vezes
            for vez in range(3):
                if d in valor_da_caixa(c, itens(h)):
                    break
                diag('a data não ficou ' + d + ' (ficou "' + valor_da_caixa(c, itens(h)) + '"): de novo')
                para_frente(h)
                clicar(c, 'período ' + d + ' (de novo)')
                keyboard.send_keys('{HOME}+{END}{DEL}' + d.replace('/', '') + '{TAB}', pause=0.04 + .06 * vez)   # cada vez mais devagar
                time.sleep(.5)
    # o que está na tela antes do Consultar: empresa, conta e período têm de ser os pedidos (02/12/2026: a conta errada não passa)
    its2 = itens(h)
    v_emp, v_conta = so_digitos(valor_da_caixa(emp, its2)), so_digitos(valor_da_caixa(conta[0], its2))
    diag('na tela: empresa ' + v_emp + ', conta ' + v_conta)
    if v_emp and int(v_emp) != int(CODIGO):
        falhar('a empresa na tela (' + v_emp + ') não é a pedida (' + CODIGO + ')')
    if v_conta != so_digitos(CONTA):
        falhar('a conta na tela (' + (v_conta or 'vazia') + ') não é a pedida (' + CONTA + ')')
    lidos = [valor_da_caixa(c, its2) for c in mascaras[:2]]
    diag('o período na tela: ' + ' a '.join(x or '(sem leitura)' for x in lidos))
    if not (INICIO in lidos[0] and FIM in lidos[1]):
        falhar('o período na tela (' + ' a '.join(lidos) + ') não é o pedido (' + INICIO + ' a ' + FIM + ')')
    mensagem_na_frente('ao preencher o período')
    passo('consultando')
    f = next((e for e in its if norm(nome(e)) == 'consultar' and tipo(e) == 'Button'), None)
    if not f:
        f = next((e for e in itens(h) if norm(nome(e)) == 'consultar' and tipo(e) == 'Button'), None)
    if not f:
        falhar('não achei o Consultar')
    clicar(f, 'Consultar')
    # só uma olhada rápida no aviso (17/11/2026, Vitor: "apos clicar em consultar, tem um delay imenso para salvar em excel": esperava
    # até 20 s por um aviso que, com movimento, nunca vem); o aviso que vier depois é tratado no Exportar (checar_aviso)
    # 3 s (Vitor, 17/11/2026: "apos a consulta, ja aparece o aviso")
    limite = time.time() + 3
    while time.time() < limite:
        time.sleep(.5)
        checar_aviso('depois do Consultar')
    # os lançamentos demoram uns 10 s para aparecer depois do Consultar, com a janela já respondendo (15/12/2026, Vitor: "ele não
    # espera os lançamentos aparecerem"; o Exportar antes disso derrubava o Contábil): espera 15 s, olhando os avisos
    passo('esperando os lançamentos aparecerem')
    limite = time.time() + 15
    while time.time() < limite:
        time.sleep(1)
        checar_aviso('esperando os lançamentos')
    # a grade de uma conta grande demora a carregar: só segue com o Contábil livre
    esperar_contabil_livre('carregar a consulta', 40 * 60)   # o razão grande: até 40 min, com a fila sabendo que está vivo


def descrever_janela(d, rotulo):
    dx0, dy0, _, _ = win32gui.GetWindowRect(d)
    diag(rotulo + ': ' + ' | '.join(tipo(e) + '/' + classe(e) + ('"' + nome(e)[:30] + '"' if nome(e) else '') + ('=' + str(valor(e))[:30] if tipo(e) == 'Edit' and valor(e) else '') + '@' + str(caixa(e)[0] - dx0) + ',' + str(caixa(e)[1] - dy0) for e in itens(d))[:1800])


def hist_bloco(d, campo_contra):
    """Na Alteração em bloco: marca a caixa do histórico e põe o código pedido (o nome do histórico tem de aparecer ao lado)."""
    cod = str(LANC.get('historicoCodigo'))
    descrever_janela(d, 'a Alteração em bloco antes do histórico')
    cx = next((e for e in itens(d) if tipo(e) == 'CheckBox' and 'hist' in norm(nome(e))), None)
    if not cx:
        fechar_sem_gravar(d)
        falhar('na Alteração em bloco não achei a caixa do histórico: não gravei')
    try:
        marcada = cx.get_toggle_state() == 1
    except Exception:
        marcada = False
    if not marcada:
        clicar(cx, 'caixa ' + nome(cx))
        time.sleep(.8)
    descrever_janela(d, 'depois de marcar o histórico')
    y_cx = caixa(cx)[1]
    contra_y = caixa(campo_contra)[1]
    eds = sorted([e for e in itens(d) if (classe(e) in ('TcxCustomInnerTextEdit', 'TcxButtonEdit') or tipo(e) == 'Edit') and abs(caixa(e)[1] - contra_y) > 15
                  and (caixa(e)[2] - caixa(e)[0]) < 400], key=lambda e: (abs(caixa(e)[1] - y_cx), caixa(e)[0]))
    if not eds:
        fechar_sem_gravar(d)
        falhar('na Alteração em bloco não achei o campo do histórico: não gravei')
    campo = eds[0]
    passo('histórico ' + cod)
    clicar(campo, 'campo do histórico')
    keyboard.send_keys('^a{DEL}' + cod + '{ENTER}', pause=0.05)
    time.sleep(1.2)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        fechar_sem_gravar(d)
        falhar('o Alterdata não aceitou o histórico ' + cod + ': ' + t)
    cy = caixa(campo)[1]
    largas = [e for e in itens(d) if tipo(e) == 'Edit' and abs(caixa(e)[1] - cy) < 15 and caixa(e)[0] > caixa(campo)[2] - 5]
    nome_h = next((valor(e) for e in largas if valor(e) and not str(valor(e)).isdigit()), '')
    descrever_janela(d, 'depois do histórico')
    diag('o histórico ' + cod + ' na tela: "' + str(nome_h)[:80] + '"')
    if not nome_h:
        fechar_sem_gravar(d)
        falhar('o Alterdata não mostrou o texto do histórico ' + cod + ': não gravei')


def alterar_contrapartida(h):
    """Ajustes em bloco › Contrapartida em todas as linhas da consulta (o caminho gravado pelo Vitor em 02/12/2026): marca a caixa do
    cabeçalho da grade, Ajustes em bloco, Contrapartida, a conta nova, Gravar e Atualizar. Só grava se o Alterdata mostrar o nome da
    conta nova (conta que não existe não passa)."""
    time.sleep(1.5)
    its = itens(h)
    x0, y0, _, _ = win32gui.GetWindowRect(h)
    caixas = [e for e in its if tipo(e) == 'CheckBox' and not nome(e)]
    diag('as caixinhas: ' + ' | '.join(classe(e) + '@' + str(caixa(e)[0] - x0) + ',' + str(caixa(e)[1] - y0) for e in caixas))
    # a do cabeçalho: a de cima de tudo dentro da grade (a "Consolidado" tem nome e fica na linha da empresa)
    caixas = sorted([e for e in caixas if caixa(e)[1] - y0 > 250], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if not caixas:
        falhar('não achei a caixinha de marcar todas as linhas (a consulta trouxe linhas?)')
    # com pesquisa, só vai com ela na caixa (11/12/2026, a 66): sem o filtro, o bloco pegaria todas as linhas do período
    if PESQUISA:
        cx = caixa_da_pesquisa(h, its)
        ficou = valor_da_caixa(cx, its) if cx else ''
        diag('a pesquisa na tela antes do bloco: "' + str(ficou)[:60] + '"')
        if norm(ficou) != norm(PESQUISA):
            falhar('a pesquisa "' + PESQUISA + '" não ficou na tela (está "' + str(ficou)[:40] + '"): não troquei nada')
    passo('marcando todas as linhas')
    clicar(caixas[0], 'marcar todas')
    time.sleep(.6)
    try:
        if caixas[0].get_toggle_state() != 1:
            clicar(caixas[0], 'marcar todas (de novo)')
            time.sleep(.6)
    except Exception:
        pass
    aj = next((e for e in its if norm(nome(e)) == 'ajustes em bloco'), None)
    if not aj:
        falhar('não achei o Ajustes em bloco')
    passo('Ajustes em bloco › Contrapartida')
    clicar(aj, 'Ajustes em bloco')

    def menu():
        for m in topo_do_fiscal():
            if win32gui.GetClassName(m) == 'TdxBarSubMenuControl' and win32gui.IsWindowVisible(m):
                c = next((e for e in itens(m) if norm(nome(e)) == 'contrapartida'), None)
                if c:
                    return c
        return None
    item = esperar(menu, 6)
    if not item:
        falhar('o menu do Ajustes em bloco não mostrou a Contrapartida')
    clicar(item, 'Contrapartida')

    def dialogo():
        for d in topo_do_fiscal():
            if win32gui.GetClassName(d) == 'TfrmAlteraContraPartida' and win32gui.IsWindowVisible(d):
                return d
        return None
    d = esperar(lambda: dialogo() or (mensagens() and 'msg'), 10)
    if d == 'msg' or not d:
        avisos = ' / '.join(texto_da_mensagem(m) for m in mensagens())
        falhar('a janela Alteração em bloco não abriu' + (': o Contábil disse "' + avisos + '"' if avisos else ''))
    dits = itens(d)
    dx0, dy0, _, _ = win32gui.GetWindowRect(d)
    edits = sorted([e for e in dits if classe(e) in ('TcxCustomInnerTextEdit', 'TcxButtonEdit') or tipo(e) == 'Edit'], key=lambda e: (caixa(e)[1] // 20, caixa(e)[0]))
    if not edits:
        falhar('não achei o campo da contrapartida')
    passo('contrapartida ' + CONTRAPARTIDA)
    clicar(edits[0], 'campo Contrapartida')
    keyboard.send_keys('^a{DEL}' + CONTRAPARTIDA + '{ENTER}', pause=0.05)
    time.sleep(1.2)
    for m in mensagens():
        falhar('o Alterdata não aceitou a conta ' + CONTRAPARTIDA + ': ' + texto_da_mensagem(m))
    # o nome da conta na caixa larga ao lado: sem ele, a conta não existe e nada é gravado
    ctop = caixa(edits[0])[1]
    largas = [e for e in itens(d) if tipo(e) == 'Edit' and abs(caixa(e)[1] - ctop) < 15 and caixa(e)[0] > caixa(edits[0])[2] - 5]
    nome_conta = next((valor(e) for e in largas if valor(e) and not valor(e).isdigit()), '')
    diag('a conta ' + CONTRAPARTIDA + ' na tela: "' + nome_conta + '"')
    if not nome_conta:
        falhar('o Alterdata não mostrou o nome da conta ' + CONTRAPARTIDA + ' (não existe no plano?): não gravei')
    if NOME_TEM and norm(NOME_TEM) not in norm(nome_conta):
        falhar('a conta ' + CONTRAPARTIDA + ' é "' + nome_conta + '", sem "' + NOME_TEM + '" no nome: não gravei')
    # o histórico junto (17/12/2026, a 429, o Vitor: "tinha que marcar a opção de alterar histórico, aí você deixa igual ao histórico
    # de a prazo"): lancamento { acao: 'bloco', historicoCodigo: '00194' } marca a caixa do histórico e põe o código; simular=true
    # preenche, descreve a janela e cancela
    if LANC.get('acao') == 'bloco' and LANC.get('historicoCodigo'):
        hist_bloco(d, edits[0])
    g = next((e for e in itens(d) if norm(nome(e)) == 'gravar' and tipo(e) == 'Button'), None)
    if not g:
        falhar('não achei o Gravar da Alteração em bloco')
    if LANC.get('simular') is True:
        diag('simulei: a Alteração em bloco ficou preenchida e cancelei sem gravar')
        fechar_sem_gravar(d)
        fim(ok=True, consultado=True, contrapartida=CONTRAPARTIDA, nomeConta=nome_conta, simulado=True)
    passo('gravando (' + nome_conta + ')')
    clique('Gravar')
    mouse.click(coords=meio(g))   # o Gravar só aqui, na Alteração em bloco pedida (o clicar() barra o Gravar)

    def fechou():
        if mensagens():
            return 'msg'
        return 'ok' if not dialogo() else None
    r = esperar(fechou, 60, .5)
    for m in mensagens():
        t = texto_da_mensagem(m)
        diag('depois do Gravar, o Contábil disse: ' + t)
        if any(p in norm(t) for p in ('sucesso', 'alterad', 'conclu', 'realizad')):
            b = botao_win32(m, 'OK', 'Fechar')
            if b:
                x_0, y_0, x_1, y_1 = win32gui.GetWindowRect(b)
                mouse.click(coords=((x_0 + x_1) // 2, (y_0 + y_1) // 2))
            time.sleep(.5)
        else:
            falhar('depois do Gravar, o Contábil perguntou/avisou: ' + t)
    if dialogo():
        falhar('a Alteração em bloco continua aberta depois do Gravar' + (' (' + str(r) + ')' if r else ''))
    passo('atualizando a consulta')
    atualizar_depois_de_gravar(h)
    return nome_conta


def caixa_da_pesquisa(h, its=None):
    """A caixa da "Localização avançada" (embaixo do período), ou None."""
    its = its or itens(h)
    rot = next((e for e in its if norm(nome(e)).startswith('localizacao avancada')), None)
    if not rot:
        return None
    l, t, r, b = caixa(rot)
    cands = sorted([e for e in its if tipo(e) == 'Edit' and caixa(e)[0] >= r - 4 and abs((caixa(e)[1] + caixa(e)[3]) // 2 - (t + b) // 2) < 15], key=lambda e: caixa(e)[0])
    return cands[0] if cands else None


def limpar_pesquisa(h, obrigatorio=True):
    """Zera a Localização avançada (03/12/2026, o Vitor: "ir lá no inputzinho da pesquisa e zerar também antes de pesquisar"; e,
    no mesmo dia: "sempre apagar essa pesquisa quando alterar o lançamento e finalizar a conciliação, sempre!"). Vale antes de toda
    consulta e no fim de todo lançamento alterado, inserido ou conciliado (o fim() chama). Confere que a caixa ficou vazia: em
    03/12/2026 o "2.790,86" ficou lá depois do "zerando", a grade veio filtrada e o Insert seguinte não abriu. Tenta três jeitos;
    se não zerar, para (obrigatorio) ou só avisa (no fim, quando o lançamento já foi gravado)."""
    def lido():
        its = itens(h)
        cx = caixa_da_pesquisa(h, its)
        return cx, (valor_da_caixa(cx, its).strip() if cx else '')
    cx, v = lido()
    if not cx or not v:
        return True
    passo('zerando a pesquisa que ficou na tela ("' + v[:40] + '")')
    try:
        proc.trazer_para_frente(h)
    except Exception:
        pass
    for jeito in range(3):
        clique('Localização avançada' + (' (de novo)' if jeito else ''))
        if jeito == 2:
            mouse.double_click(coords=meio(cx))
        else:
            mouse.click(coords=meio(cx))
        time.sleep(.3)
        if jeito == 1:
            # o texto direto na caixa de dentro (WM_SETTEXT), e a tecla para o Contábil perceber a mudança
            its = itens(h)
            for e in its:
                if tipo(e) != 'Edit':
                    continue
                el, et, er, eb = caixa(e)
                l, t, r, b = caixa(cx)
                if el >= l - 2 and er <= r + 2 and et >= t - 2 and eb <= b + 2:
                    try:
                        hw = getattr(e, 'handle', None)
                        if hw:
                            win32gui.SendMessage(hw, win32con.WM_SETTEXT, 0, '')
                    except Exception:
                        pass
            keyboard.send_keys('{END}{BACKSPACE 60}{ENTER}', pause=0.01)
        elif jeito == 2:
            keyboard.send_keys('^a{DEL}{END}{BACKSPACE 60}{ENTER}', pause=0.02)
        else:
            keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 60}{ENTER}', pause=0.01)
        time.sleep(1.2)
        cx2, v = lido()
        cx = cx2 or cx
        if not v:
            passo('pesquisa zerada')
            return True
        diag('a pesquisa não zerou (jeito ' + str(jeito + 1) + '): ainda "' + v[:40] + '"')
    if obrigatorio:
        falhar('não consegui zerar a pesquisa da Localização avançada (ficou "' + v[:40] + '")')
    return False


def pesquisar(h, texto):
    """A "Localização avançada" (a caixa de pesquisa embaixo do período): o texto e Enter; a grade fica só com as linhas dele."""
    its = itens(h)
    if not any(norm(nome(e)).startswith('localizacao avancada') for e in its):
        falhar('não achei a Localização avançada')
    cx = caixa_da_pesquisa(h, its)
    if not cx:
        falhar('não achei a caixa da Localização avançada')
    cands = [cx]
    passo('pesquisando "' + texto + '"')
    clique('Localização avançada')
    mouse.click(coords=meio(cands[0]))
    time.sleep(.2)
    keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 60}', pause=0.01)
    keyboard.send_keys(texto.replace('{', '').replace('}', '').replace('+', ' ').replace('^', ' ').replace('%', ' ').replace('~', ' '), pause=0.03, with_spaces=True)
    keyboard.send_keys('{ENTER}', pause=0.05)
    time.sleep(.4)   # 18/12/2026: era 1,5 s; 22/12/2026: 0,8 s; o esperar_contabil_livre logo abaixo segura a grade grande
    # a grade filtra devagar com muitos lançamentos (09/12/2026): espera o Contábil terminar antes de abrir as linhas
    esperar_contabil_livre('filtrar a pesquisa', 90)
    for m in mensagens():
        diag('depois da pesquisa, o Contábil disse: ' + texto_da_mensagem(m))


def escala(h):
    """As medidas foram tiradas na tela de 200% (03/12/2026, 2940x1846); a tela pode mudar (o acesso remoto em 1366x768, 100%):
    o fator pelo DPI da janela (192 = 200%)."""
    # o DPI do monitor (03/12/2026: o Contábil não é "DPI aware" e o GetDpiForWindow dele responde 96 mesmo na tela de 200%;
    # as caixas eram procuradas na metade da distância). Sem o do monitor, o da janela.
    try:
        import ctypes
        mon = ctypes.windll.user32.MonitorFromWindow(h, 2)   # MONITOR_DEFAULTTONEAREST
        dx, dy = ctypes.c_uint(), ctypes.c_uint()
        if mon and ctypes.windll.shcore.GetDpiForMonitor(mon, 0, ctypes.byref(dx), ctypes.byref(dy)) == 0 and dx.value:
            return dx.value / 192.0
    except Exception:
        pass
    try:
        import ctypes
        d = ctypes.windll.user32.GetDpiForWindow(h)
        if d:
            return d / 192.0
    except Exception:
        pass
    return 1.0


def linha_da_grade(h, n=1):
    """O meio da linha n da grade (pnlDados), contando do cabeçalho; sem ler a grade (o cxGrid não aparece no UI Automation)."""
    its = itens(h)
    pn = next((e for e in its if nome(e) == 'pnlDados'), None)
    if not pn:
        falhar('não achei a grade da consulta (pnlDados)')
    l, t, r, b = caixa(pn)
    k = escala(h)
    # a linha pela caixinha do cabeçalho (o fim dela é o fim do cabeçalho); o clique na coluna Descrição (03/12/2026: na coluna
    # Data, o duplo clique abria o editor da data em vez do lançamento)
    _, y0, _, _ = win32gui.GetWindowRect(h)
    hdr = sorted([e for e in its if tipo(e) == 'CheckBox' and not nome(e) and caixa(e)[1] - y0 > 250 * k and caixa(e)[1] >= t - 5],
                 key=lambda e: caixa(e)[1])
    topo_linhas = caixa(hdr[0])[3] if hdr else t + int(40 * k)
    return (l + int(1900 * k), topo_linhas + int((17 + (n - 1) * 34) * k))


def janela_nova(antes, prazo=15):
    def nova():
        for x in topo_do_fiscal():
            try:
                if x not in antes and win32gui.IsWindowVisible(x) and not win32gui.GetClassName(x).startswith(('TdxBar', 'tooltips')):
                    return x
            except Exception:
                continue
        return None
    return esperar(nova, prazo, .3)


SELECAO_DE_LOTE = 'TfrmSelecionaFormaLancamentoNoLote'


def selecao_de_lote_aberta():
    return next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x) == SELECAO_DE_LOTE), None)


def fechar_sem_gravar(f):
    """Fecha o lançamento sem gravar: Cancelar/Fechar se houver, senão Esc; a pergunta de salvar leva Não; por fim WM_CLOSE."""
    b = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') in ('cancelar', 'fechar', 'sair')), None)
    selecao = win32gui.GetClassName(f) == SELECAO_DE_LOTE
    if b:
        clique(nome(b))
        mouse.click(coords=meio(b))
    elif selecao:
        # a Seleção de lote (09/12/2026, a 66 às 19:13 UTC: ela aberta e depois o Contábil fechou): nunca ESC; o fechar só nela
        win32gui.PostMessage(f, win32con.WM_CLOSE, 0, 0)
    else:
        proc.esc_seguro(f)   # 09/12/2026: o ESC só com o lançamento na frente (antes ia para a janela que estivesse na frente)
    for _ in range(10):
        time.sleep(.6)
        for m in mensagens():
            diag('ao fechar o lançamento, o Contábil perguntou: ' + texto_da_mensagem(m))
            responder_nao(m)
        if not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f):
            return True
    win32gui.PostMessage(f, win32con.WM_CLOSE, 0, 0)
    time.sleep(1)
    for m in mensagens():
        responder_nao(m)
    return not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f)


def explorar_lancamento(h):
    """Duplo clique na primeira linha da consulta: descreve a tela do lançamento e fecha sem gravar."""
    time.sleep(1.5)
    antes = set(topo_do_fiscal())
    x, y = linha_da_grade(h, 1)
    passo('abrindo o lançamento da primeira linha (duplo clique)')
    clique('primeira linha da grade')
    mouse.double_click(coords=(x, y))
    f = janela_nova(antes)
    if not f:
        avisos = ' / '.join(texto_da_mensagem(m) for m in mensagens())
        falhar('o duplo clique na linha não abriu o lançamento' + (': ' + avisos if avisos else ''))
    time.sleep(1.5)
    contar_tela(f, 'o lançamento aberto')
    fechou = fechar_sem_gravar(f)
    passo('fechei o lançamento sem gravar' if fechou else 'o lançamento não fechou')
    fim(ok=False, erro='explorei a tela do lançamento (nada gravado)' + ('' if fechou else '; ela ficou aberta'))


def explorar_lote(h):
    """A lupa do lote (03/12/2026, o Vitor: "tem que avisar ele para pesquisar primeiro antes de sair criando"): Insert, a Seleção de
    lote, o Abrir e a lupa ao lado do código; descreve a lista que abrir e fecha tudo sem gravar. Para aprender a pesquisar o lote."""
    time.sleep(1.5)
    antes = set(topo_do_fiscal())
    x, y = linha_da_grade(h, 1)
    passo('selecionando a primeira linha e Insert')
    clique('primeira linha da grade')
    mouse.click(coords=(x, y))
    time.sleep(.6)
    keyboard.send_keys('{INSERT}')
    sel = janela_nova(antes, 12)
    if not sel or win32gui.GetClassName(sel) != 'TfrmSelecionaFormaLancamentoNoLote':
        if sel:
            fechar_sem_gravar(sel)
        falhar('o Insert não abriu a Seleção de lote')
    time.sleep(1)
    try:
        proc.trazer_para_frente(sel)
    except Exception:
        pass
    its = itens(sel)
    radio = {norm(nome(e)).replace('&', ''): e for e in its if tipo(e) == 'RadioButton'}
    if 'abrir' in radio:
        r = radio['abrir']
        mouse.click(coords=(caixa(r)[0] + 30, (caixa(r)[1] + caixa(r)[3]) // 2))
        time.sleep(.6)
    contar_tela(sel, 'a Seleção de lote com o Abrir')
    # a lupa: o botão sem nome logo à direita da caixa do código (a de baixo, mais à esquerda)
    its = itens(sel)
    caixas = sorted([e for e in its if classe(e) == 'TcxCustomInnerTextEdit'], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    cod = min([e for e in caixas if caixa(e)[1] > caixa(caixas[0])[1] + 20], key=lambda e: caixa(e)[0]) if len(caixas) > 1 else None
    lupa = None
    if cod:
        l, t, r_, b = caixa(cod)
        cands = [e for e in its if tipo(e) == 'Button' and not nome(e) and caixa(e)[0] >= r_ - 10 and abs((caixa(e)[1] + caixa(e)[3]) // 2 - (t + b) // 2) < 20]
        lupa = min(cands, key=lambda e: caixa(e)[0]) if cands else None
    if not lupa:
        fechar_sem_gravar(sel)
        falhar('não achei a lupa do lote')
    antes2 = set(topo_do_fiscal())
    clique('lupa do lote')
    mouse.click(coords=meio(lupa))
    time.sleep(2)
    nova = janela_nova(antes2, 8)
    foto_lotes = ''
    if nova:
        # com lote (07/12/2026): pesquisa pela descrição e devolve a foto da lista (antes de reimportar, o lote antigo ainda está lá?)
        # ">" no fim do texto = mostrar o fim da lista (rola com a rodinha antes da foto)
        texto = str(LANC.get('lote') or '')
        rolar, texto = texto.endswith('>'), texto.rstrip('>')
        cx = caixa_em(nova, 702, 88) if texto else None
        if cx:
            passo('pesquisando o lote "' + texto + '"')
            clicar(cx, 'pesquisa do lote')
            keyboard.send_keys(_teclas(texto) + '{ENTER}', pause=0.03, with_spaces=True)
            time.sleep(2.5)
        # a lista esticada até o pé da tela (Vitor, 16/12/2026: "usa o scroll ou digita só /2026"): os 40 lotes do ano numa foto só
        try:
            l, t, r_, b = win32gui.GetWindowRect(nova)
            win32gui.MoveWindow(nova, l, 0, r_ - l, win32api.GetSystemMetrics(win32con.SM_CYFULLSCREEN), True)
            time.sleep(1.2)
        except Exception as e:
            diag('a lista dos lotes não esticou: ' + str(e)[:120])
        if rolar:
            l, t, r_, b = win32gui.GetWindowRect(nova)
            mouse.scroll(coords=((l + r_) // 2, (t + b) // 2), wheel_dist=-60)   # a rodinha só rola, não escolhe nada
            time.sleep(1.2)
        contar_tela(nova, 'o que a lupa abriu')
        try:
            import alterdata_tela
            foto_lotes = alterdata_tela.foto(os.environ.get('ALTERDATA_TELA', ''), 'lotes')[0] if os.environ.get('ALTERDATA_TELA') else ''
        except Exception as e:
            diag('a foto dos lotes não saiu: ' + str(e)[:120])
    else:
        diag('a lupa não abriu janela nova; as popups: ' + ', '.join(win32gui.GetClassName(x) for x in janelas('TcxPopupEditPopupWindow')) if 'janelas' in globals() else 'a lupa não abriu janela nova')
        contar_tela(sel, 'a Seleção de lote depois da lupa')
    for m in mensagens():
        diag('o Contábil disse: ' + texto_da_mensagem(m))
        responder_nao(m)
    if nova and win32gui.IsWindow(nova):
        fechar_sem_gravar(nova)
    for x in topo_do_fiscal():   # a lista que a lupa deixou aberta: o ESC só nela (09/12/2026)
        if 'popup' in win32gui.GetClassName(x).lower() or 'menu' in win32gui.GetClassName(x).lower():
            proc.esc_no_menu(x)
    time.sleep(.6)
    ok = fechar_sem_gravar(sel) if win32gui.IsWindow(sel) and win32gui.IsWindowVisible(sel) else True
    passo('fechei sem gravar' if ok else 'a Seleção de lote não fechou')
    fim(ok=False, erro='explorei a lupa do lote (nada gravado' + ('; foto ' + foto_lotes if foto_lotes else '') + ')')


def explorar_insert(h):
    """O Insert numa linha da consulta (o caminho do Vitor para um lançamento novo): descreve cada janela que abrir (a do lote/
    movimento e a do lançamento) e fecha tudo sem gravar."""
    time.sleep(1.5)
    antes = set(topo_do_fiscal())
    x, y = linha_da_grade(h, 1)
    passo('selecionando a primeira linha e Insert')
    clique('primeira linha da grade')
    mouse.click(coords=(x, y))
    time.sleep(.6)
    keyboard.send_keys('{INSERT}')
    abertas = []
    for _ in range(2):
        f = janela_nova(antes | set(abertas), 12)
        if not f:
            break
        time.sleep(1.5)
        abertas.append(f)
        contar_tela(f, 'a janela do Insert ' + str(len(abertas)))
        for m in mensagens():
            diag('o Contábil disse: ' + texto_da_mensagem(m))
    if not abertas:
        avisos = ' / '.join(texto_da_mensagem(m) for m in mensagens())
        falhar('o Insert não abriu nada' + (': ' + avisos if avisos else ''))
    ok = all(fechar_sem_gravar(f) for f in reversed(abertas))
    passo('fechei sem gravar' if ok else 'alguma janela não fechou')
    fim(ok=False, erro='explorei o Insert (nada gravado)' + ('' if ok else '; ficou janela aberta'))


def _teclas(t):
    return ''.join('{' + c + '}' if c in '+^%~(){}[]' else c for c in t)


def caixa_em(f, dx, dy, cls='TcxCustomInnerTextEdit'):
    """A caixa no lugar visto na tela do lançamento (03/12/2026), em relação à janela, com folga."""
    fx0, fy0, _, _ = win32gui.GetWindowRect(f)
    # a escala da consulta (a principal do Contábil), não a da janela do lançamento: a do lançamento importado devolve outro DPI
    # e as caixas eram procuradas na metade da distância (03/12/2026: tudo vinha vazio)
    k = escala(FORM['h'] if FORM.get('h') and win32gui.IsWindow(FORM['h']) else (JANELA['h'] or f))
    for e in itens(f):
        if classe(e) == cls:
            l, t, _, _ = caixa(e)
            if abs(l - fx0 - dx * k) <= 20 * k + 2 and abs(t - fy0 - dy * k) <= 20 * k + 2:
                return e
    return None


def cancelar_e_falhar(f, motivo):
    """O lançamento que não gravou nunca fica aberto para o próximo pedido (09/12/2026, a 49: o PIS de 66,65 ficou em "Lançamentos
    (Cadastramento)" depois do Gravar, o pedido seguinte continuou dele e o razão da 66 parou com "há um lançamento aberto"): Cancelar
    sem gravar (a pergunta de salvar leva Não) e para com o motivo."""
    try:
        contar_tela(f, 'o lançamento que não gravou')
    except Exception:
        pass
    fechou = fechar_sem_gravar(f) if win32gui.IsWindow(f) else True
    falhar(motivo + (' (cancelei sem gravar)' if fechou else ' (não consegui cancelar: o lançamento ficou aberto)'))


def esperar_gravar(f):
    """Depois do Gravar: a "Confirmação" (03/12/2026: "Mês/Ano do lançamento diferente do Mês/Ano de Processamento atual. Deseja
    continuar?"; o Vitor: "é só você clicar sim") leva Sim; um aviso de sucesso leva OK; outro aviso para. Gravou quando a tela
    fecha ou limpa o valor para o próximo lançamento (aí fecha a tela em branco)."""
    limite = time.time() + 40
    while time.time() < limite:
        time.sleep(.8)
        for m in mensagens():
            titulo_m = win32gui.GetWindowText(m) or ''
            t = texto_da_mensagem(m)
            if norm(titulo_m) == 'confirmacao' and botao_win32(m, 'Sim'):
                diag('depois do Gravar, a Confirmação: Sim')
                clique('Sim (Confirmação)')
                win32gui.PostMessage(botao_win32(m, 'Sim'), win32con.BM_CLICK, 0, 0)
                time.sleep(1)
                continue
            diag('depois do Gravar, o Contábil disse: ' + t)
            if any(p in norm(t) for p in ('sucesso', 'incluid', 'gravad', 'conclu', 'realizad')):
                bb = botao_win32(m, 'OK', 'Fechar')
                if bb:
                    win32gui.PostMessage(bb, win32con.BM_CLICK, 0, 0)
                time.sleep(.5)
            else:
                # o aviso depois do Gravar (o lote em uso, 09/12/2026): nunca o OK; o Não/Cancelar, se tiver, e o lançamento cancelado
                b_nao = proc.botao_na_ordem(m, ('Não', 'Nao', 'No', 'Cancelar', 'Cancel'))
                if not b_nao:
                    falhar(motivo_sem_gravar() + ' (depois do Gravar, o Contábil avisou: ' + t + '; não cliquei em OK, o aviso e o lançamento ficaram na tela)')
                win32gui.PostMessage(b_nao, win32con.BM_CLICK, 0, 0)
                time.sleep(1)
                cancelar_e_falhar(f, motivo_sem_gravar() + ' (depois do Gravar, o Contábil avisou: ' + t + ')')
        if not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f):
            return
        if mensagens():
            continue
        e = caixa_em(f, 668, 98)
        if e is not None and valor(e) in ('', '0,00'):
            time.sleep(.5)
            fechar_sem_gravar(f)
            return
    cancelar_e_falhar(f, motivo_sem_gravar() + ' (o Gravar não gravou: o lançamento continuou preenchido)')


def motivo_sem_gravar():
    """O lançamento novo que não grava é o lote em uso (09/12/2026, o Vitor: lançamento novo é por planilha importada)."""
    return 'lote em uso, mande por planilha' if LANC.get('acao') == 'inserir' else 'o lançamento não gravou'


def retomar_insert():
    """O lançamento novo que ficou na tela de uma vez anterior (03/12/2026: parou na Confirmação): se a tela "Lançamentos
    (Cadastramento)" estiver aberta com a mesma data, valor e contas do pedido, cancela sem gravar (09/12/2026) e o inserir começa do zero."""
    f = next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')
              and 'cadastramento' in norm(win32gui.GetWindowText(x) or '')), None)
    if not f:
        return False
    v = {k: valor(caixa_em(f, *xy) or f) for k, xy in (('data', (196, 98)), ('valor', (668, 98)), ('debito', (28, 254)), ('credito', (28, 334)))}
    diag('o lançamento que ficou aberto: ' + json.dumps(v, ensure_ascii=False))
    if (v['data'], sem_milhar(v['valor']), v['debito'], v['credito']) != (LANC.get('data'), sem_milhar(LANC.get('valor')), LANC.get('debito'), LANC.get('credito')):
        falhar('há um lançamento aberto no Contábil diferente do pedido (' + json.dumps(v, ensure_ascii=False) + '): não mexi')
    # 09/12/2026: o que ficou preenchido é de um Gravar que não gravou (o lote em uso): não continua dali (gravava de novo no mesmo lote
    # em uso e ficava aberto outra vez); cancela sem gravar e o inserir segue do zero
    passo('o lançamento de uma vez anterior estava preenchido na tela: cancelo sem gravar e começo do zero')
    if not fechar_sem_gravar(f):
        falhar('o lançamento de uma vez anterior está aberto e não cancelou: feche no Contábil')
    return False


def lote_existente(sel, radio, lote):
    """Pesquisa o lote antes de criar (03/12/2026, o Vitor: "tem que avisar ele para pesquisar primeiro antes de sair criando"; cada
    Novo fazia outro "LANCAMENTOS DO NADS"). Abrir, a lupa (a "Pesquisa de Seleção de lote"), a descrição na pesquisa, Enter, e com
    algum registro encontrado, o Selecionar; confere que o código do lote veio para a caixa do Abrir. True = o lote existente está
    escolhido; False = não achou (a pesquisa fica fechada e o caminho segue para o Novo)."""
    try:
        proc.trazer_para_frente(sel)
    except Exception:
        pass
    r = radio['abrir']
    mouse.click(coords=(caixa(r)[0] + 30, (caixa(r)[1] + caixa(r)[3]) // 2))
    time.sleep(.6)
    its = itens(sel)
    caixas = sorted([e for e in its if classe(e) == 'TcxCustomInnerTextEdit'], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if len(caixas) < 2:
        return False
    cod = min([e for e in caixas if caixa(e)[1] > caixa(caixas[0])[1] + 20], key=lambda e: caixa(e)[0])
    l, t, r_, b = caixa(cod)
    cands = [e for e in its if tipo(e) == 'Button' and not nome(e) and caixa(e)[0] >= r_ - 10 and abs((caixa(e)[1] + caixa(e)[3]) // 2 - (t + b) // 2) < 20]
    if not cands:
        diag('não achei a lupa do lote: sigo para o Novo')
        return False
    lupa = min(cands, key=lambda e: caixa(e)[0])
    passo('pesquisando o lote "' + lote + '"')
    antes = set(topo_do_fiscal())
    clique('lupa do lote')
    mouse.click(coords=meio(lupa))
    pq = esperar(lambda: next((x for x in topo_do_fiscal() if x not in antes and win32gui.IsWindowVisible(x) and win32gui.GetClassName(x) == 'TPesquisaGeralView'), None), 10, .3)
    if not pq:
        diag('a lupa do lote não abriu a pesquisa: sigo para o Novo')
        return False
    time.sleep(1)

    def fechar_pesquisa():
        if win32gui.IsWindow(pq) and win32gui.IsWindowVisible(pq):
            fechar_sem_gravar(pq)

    def encontrados():
        for e in itens(pq):
            m = re.search(r'(\d+)\s+registros?\s+encontrad', nome(e) or '', re.I)
            if m:
                return int(m.group(1))
        return None
    cx = caixa_em(pq, 702, 88)
    if not cx:
        fechar_pesquisa()
        diag('não achei a caixa da pesquisa do lote: sigo para o Novo')
        return False
    # só um lote achado serve (07/12/2026, 287: a pesquisa não filtrou, vieram 412, e o Selecionar pegou outro lote; o Alterdata recusou)
    n = None
    for _ in range(3):
        clicar(cx, 'pesquisa do lote')
        keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 60}', pause=0.01)
        keyboard.send_keys(_teclas(lote), pause=0.03, with_spaces=True)
        keyboard.send_keys('{ENTER}', pause=0.05)
        time.sleep(2)
        n = esperar(lambda: encontrados() if encontrados() == 1 else None, 4, .5) or encontrados()
        diag('a pesquisa do lote "' + lote + '": ' + str(n) + ' encontrado(s), na caixa "' + valor(cx) + '"')
        if n == 1 or (n is not None and n < 1):
            break
    if n and n != 1:
        fechar_pesquisa()
        fechar_sem_gravar(sel)
        falhar('a pesquisa do lote "' + lote + '" trouxe ' + str(n) + ' lotes, e não um só; não escolhi nenhum (peça pelo código do lote)')
    if not n:
        fechar_pesquisa()
        passo('o lote "' + lote + '" ainda não existe')
        return False
    bt = next((e for e in itens(pq) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'selecionar'), None)
    if not bt:
        fechar_pesquisa()
        falhar('não achei o Selecionar da pesquisa do lote')
    clique('Selecionar (pesquisa do lote)')
    mouse.click(coords=meio(bt))
    fechada = lambda: not (win32gui.IsWindow(pq) and win32gui.IsWindowVisible(pq))
    if not esperar(fechada, 4, .3):
        # o Selecionar não pegou: o duplo clique na 1ª linha (07/12/2026, Vitor: "tem que dar duplo clique depois de pesquisar")
        gr = min([e for e in itens(pq) if classe(e) == 'TcxGridSite'], key=lambda e: caixa(e)[1], default=None)
        for y in (30, 42, 54) if gr else ():
            clique('duplo clique na 1ª linha (pesquisa do lote)')
            mouse.double_click(coords=(caixa(gr)[0] + int(120 * escala(pq) * 2), caixa(gr)[1] + int(y * escala(pq) * 2)))
            if esperar(fechada, 2, .3):
                break
    time.sleep(.6)
    caixas = sorted([e for e in itens(sel) if classe(e) == 'TcxCustomInnerTextEdit'], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    cod = min([e for e in caixas if caixa(e)[1] > caixa(caixas[0])[1] + 20], key=lambda e: caixa(e)[0]) if len(caixas) > 1 else None
    codigo = valor(cod).strip() if cod else ''
    if not codigo:
        fechar_pesquisa()
        falhar('escolhi o lote "' + lote + '" na pesquisa, mas o código não veio para a Seleção de lote')
    passo('o lote "' + lote + '" já existe: abrir o ' + codigo)
    return True


def inserir_lancamento(h):
    """Um lançamento novo (03/12/2026, o Vitor: "clica em Insert"; o lote separado do NADS "para a gente ter controle do que você
    lançou"): Insert numa linha da consulta, a Seleção de lote (Novo com a descrição, ou Abrir com o código), e na tela do lançamento
    a data, o valor, o débito, o crédito e o histórico. Confere tudo na tela (as contas com nome; a credora com a trava do nome) antes
    do Gravar; qualquer coisa fora disso fecha sem gravar."""
    data, vl, deb, cred = LANC.get('data', ''), LANC.get('valor', ''), LANC.get('debito', ''), LANC.get('credito', '')
    hist = LANC.get('historico', '')
    # o lote (04/12/2026, Vitor: "não vai ser mais importação nads, vai ser em um lote existente MOVIMENTO [ANO], criou vários e vários
    # lotes do nads"): sempre o MOVIMENTO do ano da data do lançamento, já existente, pela pesquisa; o "LANCAMENTOS DO NADS" saiu.
    # Só o código do lote (números) abre direto; o Novo não é mais usado (não achou, fecha sem gravar)
    pedido = str(LANC.get('lote', '') or '').strip()
    ano = data[-4:] if re.match(r'^\d{2}/\d{2}/\d{4}$', data) else time.strftime('%Y')
    lote = pedido if pedido.isdigit() else 'MOVIMENTO ' + ano
    time.sleep(1.5)
    # a Seleção de lote que ficou aberta de uma vez anterior (03/12/2026: a descrição não entrou, o Selecionar não andou e a janela
    # ficou na tela): continua por ela, sem outro Insert
    sel = selecao_de_lote_aberta()
    if sel:
        # 09/12/2026: a Seleção de lote que ficou aberta é de um inserir que parou nela (o lote em uso); fecha só ela e para
        contar_tela(sel, 'a Seleção de lote que ficou aberta')
        fechou = fechar_sem_gravar(sel)
        falhar('lote em uso, mande por planilha (a Seleção de lote estava aberta de uma vez anterior: '
               + ('fechei só ela, nada gravado' if fechou else 'não fechou, feche no Contábil') + ')')
    else:
        antes = set(topo_do_fiscal())
        x, y = linha_da_grade(h, 1)
        passo('selecionando a primeira linha e Insert')
        clique('primeira linha da grade')
        mouse.click(coords=(x, y))
        time.sleep(.6)
        keyboard.send_keys('{INSERT}')
        sel = janela_nova(antes, 12)
    if not sel or win32gui.GetClassName(sel) != 'TfrmSelecionaFormaLancamentoNoLote':
        if sel:
            contar_tela(sel, 'abriu')
            fechar_sem_gravar(sel)
        falhar('o Insert não abriu a Seleção de lote')
    time.sleep(1)
    its = itens(sel)
    radio = {norm(nome(e)).replace('&', ''): e for e in its if tipo(e) == 'RadioButton'}
    caixas = sorted([e for e in its if classe(e) == 'TcxCustomInnerTextEdit'], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if 'novo' not in radio or 'abrir' not in radio or len(caixas) < 2:
        contar_tela(sel, 'a Seleção de lote')
        fechar_sem_gravar(sel)
        falhar('a Seleção de lote não está como a conhecida (Novo/Abrir)')
    if lote.isdigit():
        passo('lote: abrir o ' + lote)
        r = radio['abrir']
        mouse.click(coords=(caixa(r)[0] + 30, (caixa(r)[1] + caixa(r)[3]) // 2))
        time.sleep(.5)
        cod = min([e for e in caixas if caixa(e)[1] > caixa(caixas[0])[1] + 20], key=lambda e: caixa(e)[0])
        limpar_e_digitar(cod, lote, 'código do lote')
    elif not lote_existente(sel, radio, lote):
        fechar_sem_gravar(sel)
        falhar('não achei o lote "' + lote + '" já existente no Alterdata; não criei outro (fechei a Seleção de lote)')
    time.sleep(.8)
    b = next((e for e in itens(sel) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'selecionar'), None)
    if not b:
        fechar_sem_gravar(sel)
        falhar('não achei o Selecionar da Seleção de lote')
    antes2 = set(topo_do_fiscal())
    clique('Selecionar')
    mouse.click(coords=meio(b))
    f = None
    limite = time.time() + 20
    while time.time() < limite and not f:
        time.sleep(.5)
        for m in mensagens():
            t = texto_da_mensagem(m)
            # a foto com o aviso na tela, antes de responder (03/12/2026: a "Informação" não se lê pelo texto; a fila manda a foto)
            ft = ''
            try:
                import alterdata_tela
                pasta_tela = os.environ.get('ALTERDATA_TELA', '')
                if pasta_tela:
                    ft = alterdata_tela.foto(pasta_tela, 'aviso-lote')[0]
            except Exception:
                pass
            # o lote em uso por outro usuário (09/12/2026, o Vitor: o aviso só aparece no "inserir", e nem sempre; a importação não tem
            # esse aviso). O robô NÃO clica OK (o OK entra no lote que outra pessoa está usando): para e diz para mandar por planilha.
            # Só Não/Cancelar, se o aviso tiver; com só o OK, o aviso fica na tela para a pessoa ver
            b_nao = proc.botao_na_ordem(m, ('Não', 'Nao', 'No', 'Cancelar', 'Cancel'))
            if b_nao:
                win32gui.PostMessage(b_nao, win32con.BM_CLICK, 0, 0)
                time.sleep(.8)
                if win32gui.IsWindow(sel) and not mensagens():
                    fechar_sem_gravar(sel)
            falhar('lote em uso, mande por planilha (ao selecionar o lote "' + lote + '", o Contábil avisou: ' + t
                   + ('; não cliquei em OK, o aviso ficou na tela' if not b_nao else '') + (' · foto ' + ft if ft else '') + ')')
        f = next((x for x in topo_do_fiscal() if x not in antes2 and win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')), None)
    if not f:
        if win32gui.IsWindow(sel) and win32gui.IsWindowVisible(sel):
            contar_tela(sel, 'a Seleção de lote depois do Selecionar')
            fechar_sem_gravar(sel)
        falhar('lote em uso, mande por planilha (a tela do lançamento não abriu depois do Selecionar; fechei só a Seleção de lote)')
    titulo = win32gui.GetWindowText(f) or ''
    passo('tela do lançamento: ' + titulo[:80])
    time.sleep(1.5)

    def desistir(motivo):
        contar_tela(f, 'o lançamento quando desisti')
        fechar_sem_gravar(f)
        falhar(motivo + ' (fechei sem gravar)')
    campos = {'data': caixa_em(f, 196, 98), 'valor': caixa_em(f, 668, 98), 'debito': caixa_em(f, 28, 254), 'credito': caixa_em(f, 28, 334),
              'historico': caixa_em(f, 286, 402, 'TcxCustomInnerMemo')}
    falta = [k for k, v in campos.items() if not v]
    if falta:
        desistir('não achei na tela do lançamento: ' + ', '.join(falta))
    passo('data ' + data + ', valor ' + vl + ', débito ' + deb + ', crédito ' + cred)
    limpar_e_digitar(campos['data'], data, 'data')
    time.sleep(.4)
    limpar_e_digitar(campos['valor'], vl, 'valor')
    time.sleep(.4)
    limpar_e_digitar(campos['debito'], deb, 'conta devedora')
    time.sleep(1.2)
    limpar_e_digitar(campos['credito'], cred, 'conta credora')
    time.sleep(1.2)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil avisou ao preencher: ' + t)
    # o histórico padrão passa vazio antes do texto, como no editarDebito (07/12/2026, 287: o texto ficou vazio na tela); se o texto
    # ainda assim não ficar, mais uma vez
    for _ in range(2):
        padrao = caixa_em(f, 28, 410)
        if padrao is not None:
            limpar_e_digitar(padrao, '', 'histórico padrão (vazio)')
            time.sleep(.6)
        if mensagens():
            break
        clicar(caixa_em(f, 286, 402, 'TcxCustomInnerMemo') or campos['historico'], 'histórico')
        time.sleep(.3)
        keyboard.send_keys('^a{DEL}', pause=0.03)
        keyboard.send_keys(_teclas(hist), pause=0.02, with_spaces=True)
        time.sleep(1)
        if mensagens() or ' '.join(valor(caixa_em(f, 286, 402, 'TcxCustomInnerMemo') or campos['historico']).split()) == ' '.join(hist.split()):
            break
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil avisou ao preencher: ' + t)
    # a conferência na tela
    v = {k: valor(e) for k, e in ((k, caixa_em(f, *xy)) for k, xy in (('data', (196, 98)), ('valor', (668, 98)), ('debito', (28, 254)), ('credito', (28, 334)))) if e}
    nome_deb = valor(caixa_em(f, 292, 254) or campos['debito'])
    nome_cred = valor(caixa_em(f, 292, 334) or campos['credito'])
    memo = valor(caixa_em(f, 286, 402, 'TcxCustomInnerMemo') or campos['historico'])
    diag('na tela: ' + json.dumps(v, ensure_ascii=False) + ', débito "' + nome_deb + '", crédito "' + nome_cred + '", histórico "' + memo[:120] + '"')
    if v.get('data') != data or sem_milhar(v.get('valor')) != sem_milhar(vl) or v.get('debito') != deb or v.get('credito') != cred:
        desistir('a tela não ficou com o que pedi')
    if not nome_deb or nome_deb.isdigit() or not nome_cred or nome_cred.isdigit():
        desistir('o Alterdata não mostrou o nome das contas')
    if NOME_TEM and norm(NOME_TEM) not in norm(nome_cred):
        desistir('a conta credora ' + cred + ' é "' + nome_cred + '", sem "' + NOME_TEM + '" no nome')
    if ' '.join(memo.split()) != ' '.join(hist.split()):
        desistir('o histórico não ficou como pedi ("' + memo[:120] + '")')
    g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
    if not g:
        desistir('não achei o Gravar do lançamento')
    passo('gravando: D ' + deb + ' ' + nome_deb + ' / C ' + cred + ' ' + nome_cred + ' ' + vl)
    clique('Gravar')
    mouse.click(coords=meio(g))   # o Gravar só aqui, no lançamento pedido (o clicar() barra o Gravar)
    esperar_gravar(f)
    atualizar_depois_de_gravar(h)
    passo('gravado no ' + titulo[:60])
    fim(ok=True, consultado=True, inserido=True, nomeConta=nome_cred, lote=titulo[:80])


def marcar_todas(h):
    """A caixinha do cabeçalho da grade: marca todas as linhas que a consulta mostra."""
    its = itens(h)
    _, y0, _, _ = win32gui.GetWindowRect(h)
    k = escala(h)
    caixas = sorted([e for e in its if tipo(e) == 'CheckBox' and not nome(e) and caixa(e)[1] - y0 > 250 * k], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if not caixas:
        falhar('não achei a caixinha de marcar todas as linhas (a consulta trouxe linhas?)')
    passo('marcando todas as linhas')
    clicar(caixas[0], 'marcar todas')
    time.sleep(.6)
    try:
        if caixas[0].get_toggle_state() != 1:
            clicar(caixas[0], 'marcar todas (de novo)')
            time.sleep(.6)
    except Exception:
        pass


def no_meio(h):
    """A janela que está no meio da consulta. Com o "Aguarde! Estamos processando seus lançamentos" por cima, é outra."""
    try:
        x0, y0, x1, y1 = win32gui.GetWindowRect(h)
        return win32gui.WindowFromPoint(((x0 + x1) // 2, (y0 + y1) // 2))
    except Exception:
        return 0


def contabil_caiu(m, t, h, tecla):
    """O Contábil perdeu o banco no meio do F7 (30/12/2026, a 389, a 390770: "Esta aplicação encontrou um problema", com "terminating
    connection due to administrator command"). Nada se grava, e a consulta que fica aberta também não grava mais: a conta seguinte
    (32123) fez F7 e F6 em tudo, disse pronto, e as 194 linhas continuaram iguais. Responde Não Enviar e fecha a consulta, para o
    próximo pedido abrir uma nova; outra mensagem, não mexe."""
    if 'encontrou um problema' not in norm(t):
        return
    achou = []

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c) and norm(win32gui.GetWindowText(c)).replace('&', '').startswith('nao enviar'):
                achou.append(c)
        except Exception:
            pass
        return True
    try:
        win32gui.EnumChildWindows(m, ver, None)
        if achou:
            clique('Não Enviar')
            win32gui.PostMessage(achou[0], win32con.BM_CLICK, 0, 0)
            time.sleep(1.5)
        if win32gui.IsWindow(h) and win32gui.GetClassName(h) == 'TfrmConsultaMovimento':
            win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)
            time.sleep(1.5)
    except Exception as e:
        diag('depois da queda do Contábil: ' + str(e))
    falhar('o Contábil perdeu a conexão com o banco no ' + tecla + ' ("' + t[:80] + '"); esta conta não gravou, mande de novo. Fechei a consulta para a próxima abrir limpa')


def esperar_f7_em_bloco(h, livre, oque, limite_s=45 * 60):
    """Depois do F7 em várias linhas: responde Sim (ou OK) às perguntas e espera o "Aguarde! Estamos processando seus lançamentos"
    sair do meio da tela (22/12/2026, a PREFEITURA da 429: 1.106 linhas ainda gravando aos 4 min 14 s, a janela respondendo ao
    Windows, e o robô já tentava desmarcar). livre = no_meio(h) antes do F7. Devolve quantas perguntas respondeu."""
    comeco, respondidas, quietas, avisou = time.time(), 0, 0, False
    while time.time() - comeco < limite_s:
        for m in mensagens():
            sim, ok = botao_win32(m, 'Sim'), botao_win32(m, 'OK')
            t = texto_da_mensagem(m)
            if not (sim or ok):
                if 'aguarde' in norm(t) or 'processando' in norm(t):
                    continue
                contabil_caiu(m, t, h, 'F7')
                falhar('depois do F7 apareceu "' + t + '" sem Sim nem OK; não respondi')
            diag('depois do F7, o Contábil: ' + t + (' → Sim' if sim else ' → OK'))
            win32gui.PostMessage(sim or ok, win32con.BM_CLICK, 0, 0)
            respondidas += 1
            quietas = 0
            time.sleep(.6)
        if no_meio(h) != livre or contabil_ocupado():
            quietas = 0
            vivo(oque)
            if time.time() - comeco > 120:
                prazo_maior()
            if not avisou and time.time() - comeco > 8:
                passo('esperando o Contábil terminar de ' + oque)
                avisou = True
        else:
            quietas += 1
            # livre 4 vezes seguidas (uns 3 s); sem nenhuma pergunta ainda, uns 6 s, porque a primeira pode demorar a aparecer
            if quietas >= (4 if respondidas else 9):
                return respondidas
        time.sleep(.7)
    falhar('o Contábil não terminou de ' + oque + ' em ' + str(limite_s // 60) + ' min')


def conciliar(h):
    """A conciliação manual (03/12/2026, o Vitor: "toda vez que você somar os lançamentos, eles forem zerados, você aperta F7 ...
    sempre quando você aperta F7, você clica sim"): marca todas as linhas da consulta (a pesquisa deixa só as do funcionário), F7,
    Sim em cada confirmação, e Atualizar. Quem pede confere antes que a soma zera."""
    time.sleep(1.5)
    marcar_todas(h)
    para_frente(h)
    passo('F7 (conciliação manual)')
    livre = no_meio(h)
    clique('F7')
    keyboard.send_keys('{F7}')
    time.sleep(.8)
    respondidas = esperar_f7_em_bloco(h, livre, 'gravar o F7')
    atualizar_consulta(h)
    passo('conciliado' + (' (' + str(respondidas) + ' confirmação(ões): Sim)' if respondidas else ''))
    fim(ok=True, consultado=True, conciliado=True)


def tecla_na_linha(h, n, rotulo, tecla='F7'):
    """f7_na_linha com outra tecla: F6 = Não conciliado (21/12/2026, o refazer F7 da 429)."""
    return f7_na_linha(h, n, rotulo, tecla)


def desmarcar_todas(h):
    """Tira a marca da caixinha do cabeçalho (depois do F7 em todas): o F6 de uma linha não pode pegar as marcadas."""
    its = itens(h)
    _, y0, _, _ = win32gui.GetWindowRect(h)
    k = escala(h)
    caixas = sorted([e for e in its if tipo(e) == 'CheckBox' and not nome(e) and caixa(e)[1] - y0 > 250 * k], key=lambda e: (caixa(e)[1], caixa(e)[0]))
    if not caixas:
        return
    for _ in range(3):
        try:
            if caixas[0].get_toggle_state() == 0:
                return
        except Exception:
            return
        clicar(caixas[0], 'desmarcar todas')
        time.sleep(.6)
    falhar('não consegui desmarcar a caixinha de todas as linhas; parei antes do F6')


def refazer_f7(h):
    """Refazer o F7 da conta (21/12/2026, a 429, o Vitor: "F7 estao pessimos, refaz todos"; "F7 tem que zerar em todos esses"): marca
    todas as linhas do período, F7 com Sim, Atualizar; desmarca; e F6 (Não conciliado) linha a linha só nas abertas que o nads mandou
    (as notas ainda não recebidas). O nads conferiu no razão que o que fica com F7 soma exatamente zero."""
    time.sleep(1.5)
    marcar_todas(h)
    para_frente(h)
    passo('F7 em todas as linhas')
    livre = no_meio(h)
    clique('F7')
    keyboard.send_keys('{F7}')
    time.sleep(.8)
    esperar_f7_em_bloco(h, livre, 'gravar o F7 em todas')
    esperar_contabil_livre('gravar o F7 em todas', 420)   # 22/12/2026: conta grande, até 1.500 linhas de uma vez
    atualizar_consulta(h)
    time.sleep(1.5)
    if not LANC.get('abertas'):   # a parte inteira com F7: nenhum F6, nada a desmarcar
        esperar_contabil_livre('recarregar a consulta', 120)
        passo('F7 em todas, nenhuma aberta')
        fim(ok=True, consultado=True, conciliado=True, abertas=0, falhas=[])
    esperar_contabil_livre('recarregar a consulta', 120)
    desmarcar_todas(h)
    feitos, falhas = 0, []
    # 22/12/2026, o Vitor: "ele tá indo e voltando demais": a pesquisa zera uma vez só; entre uma nota e outra o pesquisar troca o
    # texto direto (a troca grava o F6 da anterior, como no conciliar_linhas), sem recarregar a grade inteira a cada nota
    esperar_contabil_livre('recarregar a consulta', 60)
    limpar_pesquisa(h)
    for it in LANC.get('abertas') or []:
        vl, data, lado = sem_milhar(it.get('valor', '')), it.get('data', ''), it.get('lado', '')
        n = int(it.get('linha') or 1)
        busca = it.get('pesquisa') or com_milhar(vl)
        rotulo = data + ' ' + lado + ' ' + vl + (' ("' + busca + '")' if it.get('pesquisa') else '') + (' (linha ' + str(n) + ' da pesquisa)' if n > 1 else '')
        pesquisar(h, busca)
        time.sleep(.3)
        avisos = [texto_da_mensagem(m) for m in mensagens()]
        if avisos:
            for m in mensagens():
                responder_nao(m)
            falhas.append(rotulo + ': o Contábil avisou na pesquisa (' + ' / '.join(avisos)[:120] + ')')
            continue
        tecla_na_linha(h, n, rotulo, 'F6')
        feitos += 1
        time.sleep(.2)
    esperar_contabil_livre('gravar o último F6', 60)
    limpar_pesquisa(h)
    esperar_contabil_livre('zerar a pesquisa', 30)
    time.sleep(1)
    atualizar_consulta(h)
    time.sleep(1)
    passo('F7 em todas e F6 em ' + str(feitos) + ' de ' + str(len(LANC.get('abertas') or [])) + (' (não foram: ' + '; '.join(falhas) + ')' if falhas else ''))
    fim(ok=True, consultado=True, conciliado=True, abertas=feitos, falhas=falhas)


def f7_na_linha(h, n, rotulo, tecla='F7'):
    """Seleciona a linha n da consulta e aperta F7; Sim (ou OK) em cada pergunta. Devolve as perguntas respondidas. A linha n: um
    clique na 1ª e a seta para baixo n-1 vezes (09/12/2026, a 49, a 21309: o clique na 2ª linha caiu na 1ª, e o F7 foi duas vezes
    no mesmo 202,56)."""
    x, y = linha_da_grade(h, 1)
    clique('linha 1 da grade (selecionar)')
    mouse.click(coords=(x, y))
    time.sleep(.35)
    if n > 1:
        keyboard.send_keys('{DOWN ' + str(n - 1) + '}', pause=0.1)
        time.sleep(.35)
    para_frente(h)
    passo((tecla + ' em ' + rotulo) if tecla != 'F7' else ('F7 em ' + rotulo))
    clique(tecla)
    keyboard.send_keys('{' + tecla + '}')
    respondidas = 0
    # 18/12/2026, o Vitor: "tá muito devagar, corta caminho": em vez de 4 s parado depois de cada F7, sai 1,5 s depois da última
    # pergunta respondida (a 2ª pergunta, quando vem, aparece logo) ou com 2,5 s sem nenhuma
    limite = time.time() + 15
    quieto = time.time()
    while time.time() < limite and time.time() - quieto < (1.5 if respondidas else 2.5):
        time.sleep(.3)
        for m in mensagens():
            quieto = time.time()
            t = texto_da_mensagem(m)
            sim = botao_win32(m, 'Sim')
            ok = botao_win32(m, 'OK')
            diag('depois do ' + tecla + ' em ' + rotulo + ', o Contábil: ' + t + (' → Sim' if sim else ' → OK' if ok else ''))
            b = sim or ok
            if not b:
                contabil_caiu(m, t, h, tecla)
                falhar('depois do ' + tecla + ' apareceu "' + t + '" sem Sim nem OK; não respondi')
            win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
            respondidas += 1
            time.sleep(.4)
            quieto = time.time()
    return respondidas


def conciliar_linhas(h):
    """O F7 linha a linha (09/12/2026, o Vitor: "pesquisa valor por valor, seleciona o lançamento, aperta F7, depois seleciona o
    pagamento, dá F7"; "não é para entrar no lançamento, só clicar em cima", "um clique só"). Para cada item {data, valor, lado,
    linha}: pesquisa o valor, UM clique na linha (a posição dela entre as que a pesquisa mostra, que o nads contou no razão: a grade
    não se lê) e F7, Sim em cada pergunta. Nada de duplo clique nem de abrir o lançamento. O nads conferiu antes que os créditos e
    os débitos da lista fecham exatos."""
    feitos, falhas = 0, []
    # 18/12/2026 (o Vitor: "corta caminho"): a pesquisa zera uma vez no começo; entre uma linha e outra o pesquisar já troca o
    # texto da caixa (e a troca grava o F7 da linha anterior, como o zerar fazia), sem a ida e volta da grade sem filtro
    esperar_contabil_livre('recarregar a consulta', 60)
    limpar_pesquisa(h)
    for it in LANC.get('itens') or []:
        vl, data, lado = sem_milhar(it.get('valor', '')), it.get('data', ''), it.get('lado', '')
        n = int(it.get('linha') or 1)
        # a pesquisa da linha: o valor ou, com o valor repetido no período, o pedaço do histórico que só ela tem (o nome)
        busca = it.get('pesquisa') or com_milhar(vl)
        rotulo = data + ' ' + lado + ' ' + vl + (' ("' + busca + '")' if it.get('pesquisa') else '') + (' (linha ' + str(n) + ' da pesquisa)' if n > 1 else '')
        pesquisar(h, busca)
        time.sleep(.3)
        avisos = [texto_da_mensagem(m) for m in mensagens()]
        if avisos:
            for m in mensagens():
                responder_nao(m)
            falhas.append(rotulo + ': o Contábil avisou na pesquisa (' + ' / '.join(avisos)[:120] + ')')
            continue
        f7_na_linha(h, n, rotulo)
        feitos += 1
        time.sleep(.2)
    # 10/12/2026, a 49, a 21309: as 7 primeiras ficaram "Conciliação manual" e a última (o pagamento de 19/06) não. Nas outras, o F7
    # se gravou quando a pesquisa foi zerada para a próxima; na última, o Atualizar veio com a linha ainda na pesquisa e o F7 se
    # perdeu. Agora zera a pesquisa e espera o Contábil antes do Atualizar, como entre uma linha e outra
    esperar_contabil_livre('gravar o último F7', 60)
    limpar_pesquisa(h)
    esperar_contabil_livre('zerar a pesquisa', 30)
    time.sleep(1)
    atualizar_consulta(h)
    time.sleep(1)
    passo('F7 em ' + str(feitos) + ' de ' + str(len(LANC.get('itens') or [])) + (' (não foram: ' + '; '.join(falhas) + ')' if falhas else ''))
    if not feitos:
        falhar('não dei F7 em nenhuma linha (' + '; '.join(falhas)[:300] + ')')
    fim(ok=True, consultado=True, conciliado=True, conciliados=feitos, falhas=falhas)


ULTIMA_LINHA = {'n': 0}   # a linha da grade em que o abrir_linha_que_bate achou o lançamento (o excluir seleciona ela)


AVISO_AO_ABRIR = {'texto': ''}   # o que o Contábil disse no lugar de abrir o lançamento


def abrir_linha_que_bate(h, bate, oque, maximo=12):
    """Duplo clique linha a linha (a grade não se lê): a tela do lançamento que bate com o pedido fica aberta; as outras fecham sem
    gravar. Acabaram as linhas (o duplo clique não abre nada) ou passou do máximo: None."""
    time.sleep(1.2)
    # um lançamento que ficou aberto de antes e não é o pedido (03/12/2026: depois de exportar o Caixa da 237, 12 MB, a janela abriu
    # depois do prazo e ficou na frente; os duplos cliques seguintes caíam atrás dela): fecha sem gravar antes de começar
    for x0 in topo_do_fiscal():
        try:
            if win32gui.IsWindowVisible(x0) and win32gui.GetClassName(x0).startswith('TfrmEdicaoLanc'):
                if bate(x0):
                    passo(oque + ': já estava aberto')
                    return x0
                diag('um lançamento de antes estava aberto (' + json.dumps(_lido(x0), ensure_ascii=False) + '): fecho sem gravar')
                fechar_sem_gravar(x0)
                time.sleep(.6)
        except Exception:
            pass
    for n in range(1, maximo + 1):
        antes = set(topo_do_fiscal())
        x, y = linha_da_grade(h, n)
        clique('linha ' + str(n) + ' da grade')
        mouse.double_click(coords=(x, y))
        f = janela_nova(antes, 8)
        if not f and contabil_ocupado():
            # o Contábil lento (depois de uma exportação grande): espera ele voltar e a janela aparecer
            esperar_contabil_livre('abrir o lançamento', 60)
            f = janela_nova(antes, 6)
        if not f:
            avisos = [texto_da_mensagem(m) for m in mensagens()]
            for m in mensagens():
                responder_nao(m)
            diag('linha ' + str(n) + ': o duplo clique não abriu lançamento' + (' (o Contábil disse: ' + ' / '.join(avisos) + ')' if avisos else ''))
            break
        time.sleep(1.2)
        if win32gui.GetClassName(f).startswith('TfrmEdicaoLanc') and bate(f):
            passo(oque + ': linha ' + str(n))
            ULTIMA_LINHA['n'] = n
            return f
        if win32gui.GetClassName(f) == 'TMessageForm':
            aviso = texto_copiado(f) or texto_da_mensagem(f)
            diag('linha ' + str(n) + ': ao abrir, o Contábil disse: ' + aviso)
            AVISO_AO_ABRIR['texto'] = aviso
        try:
            diag('linha ' + str(n) + ': ' + win32gui.GetClassName(f) + ' ' + json.dumps(_lido(f), ensure_ascii=False) + ' (não é o pedido)')
        except Exception:
            pass
        fechar_sem_gravar(f)
        time.sleep(.4)
    return None


def sem_milhar(v):
    """O valor como o robô compara: sem o ponto do milhar (03/12/2026: a tela mostra "6.500,97"; o pedido vem "6500,97")."""
    return str(v or '').replace('.', '').strip()


def _lido(f):
    r = {k: valor(caixa_em(f, *lugar(f, k)) or f) for k in ('data', 'valor', 'debito', 'credito')}
    r['valor'] = sem_milhar(r['valor'])
    return r


# ---------- o foco na tela do lançamento (09/12/2026) ----------
# O que aconteceu (09/12/2026, a 49, o ICMS de 69,72 para a 21601): a janela do lançamento abriu, o robô clicou na conta devedora e
# digitou, mas o Contábil tinha posto o cursor na Data um instante depois do clique: o "21601" virou a data "21/60/2001", veio a
# "Informação" de data errada e a devedora ficou 10101 ("a conta devedora não ficou 21601 (fechei sem gravar)"). O pedido seguinte,
# igual, deu certo. Agora: espera o cursor parar de andar sozinho, clica na caixa e só digita com o cursor DENTRO dela (pelo
# Windows, não pelo clique); depois confere que a data e o valor não mudaram. O que foi parar em outro campo fecha sem gravar e o
# lançamento é aberto de novo uma vez.
class _GUITHREADINFO(ctypes.Structure):
    _fields_ = [('cbSize', ctypes.c_uint32), ('flags', ctypes.c_uint32), ('hwndActive', ctypes.c_void_p), ('hwndFocus', ctypes.c_void_p),
                ('hwndCapture', ctypes.c_void_p), ('hwndMenuOwner', ctypes.c_void_p), ('hwndMoveSize', ctypes.c_void_p),
                ('hwndCaret', ctypes.c_void_p), ('rcCaret', ctypes.c_long * 4)]


def foco_agora():
    """A caixa com o cursor (o foco do teclado) na janela da frente, ou 0."""
    gi = _GUITHREADINFO()
    gi.cbSize = ctypes.sizeof(gi)
    try:
        if ctypes.windll.user32.GetGUIThreadInfo(0, ctypes.byref(gi)):
            return int(gi.hwndFocus or 0)
    except Exception:
        pass
    return 0


def janela_da_caixa(e):
    h = 0
    try:
        h = int(e.element_info.handle or 0)
    except Exception:
        h = 0
    if not h:
        try:
            h = int(win32gui.WindowFromPoint(meio(e)) or 0)
        except Exception:
            h = 0
    return h


def foco_em(alvo):
    a = foco_agora()
    if not a or not alvo:
        return False
    try:
        return a == alvo or bool(win32gui.IsChild(alvo, a)) or bool(win32gui.IsChild(a, alvo))
    except Exception:
        return a == alvo


def esperar_foco_assentar(segundos=4):
    """A tela do lançamento põe o cursor num campo um instante depois de abrir (a Data, o Valor): espera ele ficar 1 s parado."""
    ultimo, desde, limite = None, time.time(), time.time() + segundos
    while time.time() < limite:
        a = foco_agora()
        if a != ultimo:
            ultimo, desde = a, time.time()
        elif time.time() - desde >= 1.0:
            return a
        time.sleep(.15)
    return ultimo


def focar_caixa(e, oque, vezes=3):
    """Clica na caixa e confere, pelo Windows, que o cursor está nela (e continua nela 0,3 s depois). Devolve se ficou."""
    alvo = janela_da_caixa(e)
    for v in range(vezes):
        clicar(e, oque + (' (de novo)' if v else ''))
        limite = time.time() + 2
        while time.time() < limite:
            if foco_em(alvo):
                time.sleep(.3)
                if foco_em(alvo):
                    return True
            time.sleep(.1)
        for m in mensagens():
            diag('com o cursor fora da ' + oque + ', o Contábil avisou: ' + texto_da_mensagem(m))
            responder_nao(m)
        diag('o cursor não ficou na ' + oque + ' (está em ' + (win32gui.GetClassName(foco_agora()) if foco_agora() else 'nenhuma caixa') + '): clico de novo')
        time.sleep(.5)
    return False


def digitar_na_caixa(f, e, texto, oque):
    """Põe o texto na caixa da tela do lançamento só com o cursor nela; depois confere que a data e o valor ficaram como estavam.
    Devolve '' ou o que deu errado (a tela ainda não foi gravada)."""
    antes = _lido(f)
    if not focar_caixa(e, oque):
        return 'o cursor não foi para a ' + oque
    keyboard.send_keys('{END}+{HOME}{DEL}{END}{BACKSPACE 30}', pause=0.01)
    if not foco_em(janela_da_caixa(e)):
        return 'o cursor saiu da ' + oque + ' antes de digitar'
    keyboard.send_keys(texto + '{TAB}', pause=0.04)
    time.sleep(.8)
    avisos = [texto_da_mensagem(m) for m in mensagens()]
    for m in mensagens():
        responder_nao(m)
    depois = _lido(f)
    mudou = [k for k in (['data'] + ([] if oque == 'valor' else ['valor'])) if antes.get(k) and depois.get(k) != antes.get(k)]
    if mudou:
        return 'o que se digitou foi parar em outro campo (' + ', '.join(k + ' "' + antes[k] + '" → "' + depois[k] + '"' for k in mudou) + ')'
    if avisos:
        return 'o Contábil avisou ao digitar na ' + oque + ': ' + ' / '.join(avisos)
    return ''


# ---------- o lançamento múltiplo (09/12/2026) ----------
# O caso (o Vitor, a 66): o PIX de 20/08/2026 de R$ 5.928,18 no Bradesco 10502 é UM lançamento com várias partidas, e a partida de
# R$ 154,20 estava no 10101. A ajuda do Alterdata (Lançamentos › Múltiplos: 2ª fórmula = 1 débito e vários créditos, 3ª = vários
# débitos e 1 crédito, 4ª = vários e vários) diz que o Gravar só habilita com débitos = créditos = Total Geral, e não descreve a tela
# de alterar um múltiplo. O robô: abre o lançamento pela linha do banco (a pesquisa pelo total, valorTotal), percorre as partidas uma
# a uma (seta para baixo na lista de partidas, lendo a conta e o valor de cada uma), troca SÓ a partida da conta antiga com o valor
# pedido (tem de ser uma só) e, antes do Gravar, lê todas de novo: o mesmo número de partidas, as outras iguais, o total igual. Fora
# disso, fecha sem gravar, com a descrição e a foto da tela no pedido (para o Vitor mostrar o caminho, se a tela for outra).
def total_pedido(vl):
    """O total do múltiplo que o pedido diz: o valorTotal ou, sem ele, a pesquisa quando ela é um valor diferente do da partida (a regra do
    banco aceita a pesquisa, e é por ela que a linha do banco é achada: o total, que a linha mostra)."""
    vt = sem_milhar(LANC.get('valorTotal', ''))
    if not vt and re.match(r'^[0-9.]+,[0-9]{2}$', PESQUISA or '') and sem_milhar(PESQUISA) != sem_milhar(vl):
        vt = sem_milhar(PESQUISA)
    return vt


# A tela nova do lançamento (TfrmEdicaoLancLoteNew, 12/12/2026, a 49: o Dividir dos DARFs de IRPJ/CSLL parava com "o botão Múltiplos
# não virou a tela em múltiplo"): virou, mas o "Total geral" não tem nome no UI Automation, e no múltiplo os campos mudam de lugar
# (o Valor desce para baixo da Data, entra a linha do Lançamento automático e a devedora, a credora e o histórico descem). O múltiplo
# se reconhece pelo botão "Gravar partida" (ou o Múltiplos apagado); os lugares dos campos, pela foto da tela (a escala da consulta).
LUGARES = {
    False: {'data': (196, 98), 'valor': (668, 98), 'debito': (28, 254), 'credito': (28, 334), 'total': None},
    True: {'data': (196, 98), 'valor': (28, 180), 'debito': (28, 338), 'credito': (28, 418), 'total': (386, 98)},
}
_MULTI = {}


def tela_multipla(f, de_novo=False):
    """A tela do lançamento está em múltiplo? (o Gravar partida na tela, ou o botão Múltiplos apagado); guardado por janela."""
    if not de_novo and f in _MULTI:
        return _MULTI[f]
    try:
        its = itens(f)
    except Exception:
        return False
    sim = False
    for e in its:
        n = norm(nome(e)).replace('&', '')
        if tipo(e) == 'Button' and (n == 'gravar partida' or (n in ('multiplos', 'multiplo') and not e.is_enabled())):
            sim = True
            break
    if not sim:
        sim = any(norm(nome(e)).startswith('total geral') for e in its)
    _MULTI[f] = sim
    return sim


def lugar(f, campo):
    # só a tela nova muda os campos de lugar no múltiplo; a antiga segue como era
    nova = (win32gui.GetClassName(f) or '').startswith('TfrmEdicaoLancLoteNew') if win32gui.IsWindow(f) else False
    return LUGARES[bool(_MULTI.get(f, False)) and nova][campo]


def eh_multiplo(f):
    t = norm(win32gui.GetWindowText(f) or '')
    if 'multipl' in t:
        _MULTI[f] = True
        return True
    return tela_multipla(f, de_novo=True)


def caixa_do_total_geral(f):
    its = itens(f)
    rot = rotulo_achado(its, 'Total Geral')
    cx = entradas_ao_lado(its, rot, 1) if rot else []
    if cx:
        return cx[0]
    if _MULTI.get(f) and lugar(f, 'total'):
        return caixa_em(f, *lugar(f, 'total'))
    return None


def total_geral(f):
    cx = caixa_do_total_geral(f)
    return sem_milhar(valor_da_caixa(cx, itens(f))) if cx is not None else ''


def lista_de_partidas(f):
    """A lista das partidas (a maior grade da tela do lançamento), ou None."""
    gs = [e for e in itens(f) if 'grid' in classe(e).lower() or tipo(e) in ('DataGrid', 'Table')]
    if not gs:
        return None
    return max(gs, key=lambda e: (caixa(e)[2] - caixa(e)[0]) * (caixa(e)[3] - caixa(e)[1]))


def partida_atual(f):
    """A partida que a lista mostra nos campos: {conta, lado (D/C), valor}. A devedora OU a credora vem preenchida."""
    v = _lido(f)
    deb, cred = v.get('debito', ''), v.get('credito', '')
    if deb and not cred:
        return {'conta': deb, 'lado': 'D', 'valor': v.get('valor', '')}
    if cred and not deb:
        return {'conta': cred, 'lado': 'C', 'valor': v.get('valor', '')}
    return {'conta': deb + '/' + cred, 'lado': '?', 'valor': v.get('valor', '')}


def ler_partidas(f, maximo=60):
    """Percorre a lista de partidas do começo ao fim (Ctrl+Home e seta para baixo) e devolve [{conta, lado, valor}] na ordem."""
    g = lista_de_partidas(f)
    if g is None:
        return None
    k = escala(FORM['h'] if FORM.get('h') and win32gui.IsWindow(FORM['h']) else f)
    l, t, r, b = caixa(g)
    clique('lista de partidas')
    mouse.click(coords=(l + int(60 * k), t + int(57 * k)))
    time.sleep(.4)
    keyboard.send_keys('^{HOME}')
    time.sleep(.5)
    r_ = []
    for _ in range(maximo):
        p = partida_atual(f)
        if r_ and p['conta'] == '/' and not sem_milhar(p['valor']).strip('0,'):
            # a seta no fim da lista abriu uma partida em branco: volta uma (a lista larga a linha vazia sem gravar)
            keyboard.send_keys('{UP}')
            time.sleep(.4)
            break
        if r_ and p == r_[-1]:
            break   # a seta não andou: acabou a lista (duas partidas iguais seguidas contam como uma, e aí a conferência desiste)
        r_.append(p)
        keyboard.send_keys('{DOWN}')
        time.sleep(.45)
    return r_


def ir_para_partida(f, n):
    """Põe a lista na partida n (0 = a primeira)."""
    g = lista_de_partidas(f)
    k = escala(FORM['h'] if FORM.get('h') and win32gui.IsWindow(FORM['h']) else f)
    l, t, r, b = caixa(g)
    mouse.click(coords=(l + int(60 * k), t + int(57 * k)))
    time.sleep(.3)
    keyboard.send_keys('^{HOME}')
    time.sleep(.4)
    for _ in range(n):
        keyboard.send_keys('{DOWN}')
        time.sleep(.35)


def trocar_partida(f, conta_antes, valor_partida, conta_nova='', valor_novo='', desistir=None):
    """No lançamento múltiplo aberto: troca a conta (ou o valor) de UMA partida, a da conta antiga com o valor pedido; as outras
    ficam. Confere tudo antes de voltar. Devolve a partida trocada."""
    if lista_de_partidas(f) is None:
        desistir('é um lançamento múltiplo, mas não achei a lista das partidas na tela')
    total_antes = total_geral(f)
    antes = ler_partidas(f)
    diag('o múltiplo (total ' + (total_antes or '?') + '): ' + json.dumps(antes, ensure_ascii=False)[:600])
    if not antes or any(p['lado'] == '?' for p in antes):
        desistir('é um lançamento múltiplo e não consegui ler as partidas uma a uma (' + json.dumps(antes, ensure_ascii=False)[:300] + ')')
    alvo = [i for i, p in enumerate(antes) if p['conta'] == conta_antes and sem_milhar(p['valor']) == sem_milhar(valor_partida)]
    if len(alvo) != 1:
        desistir('no lançamento múltiplo, ' + ('nenhuma partida' if not alvo else str(len(alvo)) + ' partidas') + ' com a conta ' + conta_antes
                 + ' e o valor ' + valor_partida + ' (as partidas: ' + '; '.join(p['lado'] + ' ' + p['conta'] + ' ' + p['valor'] for p in antes)[:300] + ')')
    n = alvo[0]
    lado = antes[n]['lado']
    ir_para_partida(f, n)
    if partida_atual(f) != antes[n]:
        desistir('não consegui parar na partida ' + str(n + 1) + ' do múltiplo')
    passo('partida ' + str(n + 1) + ' de ' + str(len(antes)) + ' do múltiplo: ' + lado + ' ' + conta_antes + ' ' + valor_partida
          + (' → conta ' + conta_nova if conta_nova else '') + (' → valor ' + valor_novo if valor_novo else ''))
    if conta_nova:
        cx = caixa_em(f, *lugar(f, 'debito')) if lado == 'D' else caixa_em(f, *lugar(f, 'credito'))
        erro = digitar_na_caixa(f, cx, conta_nova, 'conta devedora' if lado == 'D' else 'conta credora') if cx else 'não achei a caixa da conta'
    else:
        cx = caixa_em(f, *lugar(f, 'valor'))
        erro = digitar_na_caixa(f, cx, valor_novo, 'valor') if cx else 'não achei a caixa do valor'
    if erro:
        desistir('na partida do múltiplo: ' + erro)
    esperado = [dict(p) for p in antes]
    if conta_nova:
        esperado[n]['conta'] = conta_nova
    else:
        esperado[n]['valor'] = sem_milhar(valor_novo)
    depois = ler_partidas(f)
    diag('o múltiplo depois da troca: ' + json.dumps(depois, ensure_ascii=False)[:600])
    norm_p = lambda ps: [(p['lado'], p['conta'], sem_milhar(p['valor'])) for p in (ps or [])]
    if norm_p(depois) != norm_p(esperado):
        desistir('o múltiplo não ficou como pedi: as outras partidas têm de ficar iguais (ficou ' + json.dumps(depois, ensure_ascii=False)[:300] + ')')
    if conta_nova and total_antes and total_geral(f) != total_antes:
        desistir('o Total Geral do múltiplo mudou (' + total_antes + ' → ' + total_geral(f) + ')')
    ir_para_partida(f, n)
    return antes[n]


def historico_da_partida(f, conta, valor_partida, hist, desistir):
    """O histórico escrito de UMA partida do lançamento múltiplo (14/12/2026, o Vitor: o pagamento a fornecedor leva "Pagamento de
    título nº [NF]/[DUP] - [NOME]"; na 40, a parte da Eurosul dentro do múltiplo de 18/09/2026). Fecha sem gravar em qualquer dúvida:
    a partida (a conta e o valor) tem de ser uma só; o texto do histórico, uma caixa só na tela; o texto lido de novo igual ao pedido;
    as partidas e o Total Geral iguais depois; voltando à partida, o texto continua; e noutra partida o texto não é o pedido (se for,
    o histórico é do lançamento inteiro, não da partida, e o robô não mexe)."""
    norm_p = lambda ps: [(p['lado'], p['conta'], sem_milhar(p['valor'])) for p in (ps or [])]
    total = total_geral(f)
    antes = ler_partidas(f)
    alvo = [i for i, p in enumerate(antes or []) if p['conta'] == conta and sem_milhar(p['valor']) == sem_milhar(valor_partida)]
    if len(alvo) != 1:
        desistir('para o histórico, ' + ('nenhuma partida' if not alvo else str(len(alvo)) + ' partidas') + ' com a conta ' + conta + ' e o valor ' + valor_partida)
    n = alvo[0]

    def memos():
        r = []
        for e in itens(f):
            try:
                if classe(e) == 'TcxCustomInnerMemo' and e.is_visible():
                    r.append(e)
            except Exception:
                pass
        return r
    ir_para_partida(f, n)
    time.sleep(.5)
    if norm_p([partida_atual(f)]) != norm_p([antes[n]]):
        desistir('não consegui parar na partida ' + str(n + 1) + ' do múltiplo para o histórico')
    ms = memos()
    if len(ms) != 1:
        desistir('no múltiplo, achei ' + str(len(ms)) + ' caixas de texto do histórico (espero uma)')
    texto_antes = valor(ms[0])
    diag('o histórico da partida ' + str(n + 1) + ' antes: "' + texto_antes[:150] + '"')
    passo('histórico da partida ' + str(n + 1) + ' (' + conta + ' ' + valor_partida + '): "' + hist + '"')
    clicar(ms[0], 'texto do histórico da partida')
    keyboard.send_keys('^a{DEL}', pause=0.03)
    keyboard.send_keys(_teclas(hist), pause=0.015, with_spaces=True)
    time.sleep(.8)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil avisou ao escrever o histórico: ' + t)
    lido = valor(memos()[0]) if memos() else ''
    if ' '.join(lido.split()) != ' '.join(hist.split()):
        desistir('o histórico da partida não ficou como pedi ("' + lido[:120] + '")')
    depois = ler_partidas(f)
    if norm_p(depois) != norm_p(antes):
        desistir('ao escrever o histórico as partidas mudaram (ficou ' + json.dumps(depois, ensure_ascii=False)[:300] + ')')
    if total and total_geral(f) != total:
        desistir('ao escrever o histórico o Total Geral mudou (' + total + ' → ' + (total_geral(f) or 'vazio') + ')')
    outra = next((i for i in range(len(antes)) if i != n), None)
    if outra is not None:
        ir_para_partida(f, outra)
        time.sleep(.5)
        lido_outra = valor(memos()[0]) if memos() else ''
        if ' '.join(lido_outra.split()) == ' '.join(hist.split()) and ' '.join(texto_antes.split()) != ' '.join(hist.split()):
            desistir('o histórico apareceu também na partida ' + str(outra + 1) + ': é do lançamento inteiro, não da partida')
    ir_para_partida(f, n)
    time.sleep(.5)
    lido = valor(memos()[0]) if memos() else ''
    if ' '.join(lido.split()) != ' '.join(hist.split()):
        desistir('voltando à partida ' + str(n + 1) + ', o histórico não estava lá ("' + lido[:120] + '")')
    diag('o histórico da partida ' + str(n + 1) + ' na tela: "' + lido[:150] + '"')


def editar_valor(h):
    """Troca o valor do pagamento da rescisão (03/12/2026, o Vitor: "se for caixa, pode alterar sim ... altera pelo líquido da
    rescisão"; "se for banco, não altera, não mexe em nada"). Duplo clique na primeira linha; só mexe se a tela tiver o valor antigo,
    o débito e o crédito pedidos e o nome da credora tiver o pedaço da trava ("caixa"); troca o valor, confere e grava."""
    v_antes, v_novo, deb, cred = sem_milhar(LANC.get('valor', '')), sem_milhar(LANC.get('valorNovo', '')), LANC.get('debito', ''), LANC.get('credito', '')
    vt = total_pedido(v_antes)

    def bate(fx):
        # o múltiplo (09/12/2026): o total bate (com o total pedido); a partida é procurada dentro dele
        if eh_multiplo(fx):
            return not vt or total_geral(fx) in ('', vt)
        v = _lido(fx)
        return (v['valor'], v['debito'], v['credito']) == (v_antes, deb, cred)
    f = abrir_linha_que_bate(h, bate, 'o pagamento de ' + v_antes)
    if not f:
        falhar('não achei na consulta o lançamento de ' + v_antes + ' (D ' + deb + ' / C ' + cred + ')')

    def desistir(motivo):
        contar_tela(f, 'o lançamento quando desisti')
        fechar_sem_gravar(f)
        falhar(motivo + ' (fechei sem gravar)')
    if not win32gui.GetClassName(f).startswith('TfrmEdicaoLanc'):
        desistir('abriu a janela ' + descrever(f) + ', não a do lançamento')
    if eh_multiplo(f):
        # a partida da credora (o caixa) com o valor antigo; as outras ficam. Trocar o valor de uma partida desequilibra o múltiplo
        # (o Gravar só habilita com débitos = créditos = Total Geral): sem o Gravar habilitado, fecha sem gravar e diz
        esperar_foco_assentar()
        trocar_partida(f, cred, v_antes, valor_novo=v_novo, desistir=desistir)
        nome_cred = valor(caixa_em(f, 292, 334) or f)
        if not NOME_TEM or norm(NOME_TEM) not in norm(nome_cred):
            desistir('a conta ' + cred + ' é "' + nome_cred + '", sem "' + (NOME_TEM or '?') + '" no nome: só altero pagamento pelo caixa')
        g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
        if not g or not g.is_enabled():
            desistir('no lançamento múltiplo, o valor novo desequilibra as partidas (o Gravar não habilitou): diga qual partida compensa')
        gravar_agora(f, desistir)
        atualizar_consulta(h)
        passo('gravado: a partida ' + cred + ' do múltiplo de ' + v_antes + ' para ' + v_novo)
        fim(ok=True, consultado=True, alterado=True, nomeConta=nome_cred)
    lido = _lido(f)
    nome_cred = valor(caixa_em(f, 292, 334) or f)
    diag('o lançamento: ' + json.dumps(lido, ensure_ascii=False) + ', crédito "' + nome_cred + '"')
    if (lido['valor'], lido['debito'], lido['credito']) != (v_antes, deb, cred):
        desistir('o lançamento da primeira linha não é o pedido (' + json.dumps(lido, ensure_ascii=False) + ')')
    if not NOME_TEM or norm(NOME_TEM) not in norm(nome_cred):
        desistir('a conta credora ' + cred + ' é "' + nome_cred + '", sem "' + (NOME_TEM or '?') + '" no nome: só altero pagamento pelo caixa')
    passo('pagamento ' + v_antes + ' → ' + v_novo + ' (D ' + deb + ' / C ' + cred + ' ' + nome_cred + ')')
    # o cursor dentro do Valor antes de digitar, e a data conferida depois (09/12/2026, o mesmo do editar_debito)
    esperar_foco_assentar()
    erro = digitar_na_caixa(f, caixa_em(f, 668, 98), v_novo, 'valor')
    if erro:
        desistir(erro)
    time.sleep(1)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil avisou ao trocar o valor: ' + t)
    lido2 = _lido(f)
    if (lido2['valor'], lido2['debito'], lido2['credito']) != (v_novo, deb, cred):
        desistir('a tela não ficou como pedi (' + json.dumps(lido2, ensure_ascii=False) + ')')
    g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
    if not g:
        desistir('não achei o Gravar do lançamento')
    passo('gravando')
    clique('Gravar')
    mouse.click(coords=meio(g))   # o Gravar só aqui, no lançamento pedido (o clicar() barra o Gravar)
    esperar_gravar(f)
    atualizar_consulta(h)
    passo('gravado: pagamento de ' + v_novo)
    fim(ok=True, consultado=True, alterado=True, nomeConta=nome_cred)


def centavos(v):
    try:
        return int(sem_milhar(v).replace(',', ''))
    except Exception:
        return -1


def foto_da_tela(nome_foto):
    try:
        import alterdata_tela
        return alterdata_tela.foto(os.environ.get('ALTERDATA_TELA', ''), nome_foto)[0] if os.environ.get('ALTERDATA_TELA') else ''
    except Exception:
        return ''


def dividir_partida(h):
    """Divide a devedora de um pagamento do banco em várias (09/12/2026, o Vitor: "duplo clique no lançamento e altere"; a 49, o DARF
    de 374,25 pelo Bradesco 10502 com PIS e COFINS juntos: D 21602 374,25 / C 10502 vira C 10502 374,25, D 21602 307,60 e D 21603
    66,65). Na consulta do banco, acha o lançamento simples (data, total, D debitoAntes, C banco) e dá duplo clique; na tela de
    alteração, o botão Múltiplos, o Total Geral = o total, a partida da devedora antiga com o valor dela e as partidas novas no fim da
    lista. O banco nunca muda. Antes do Gravar lê tudo de novo: o banco com o total, as devedoras pedidas, nada a mais, o Total Geral
    igual e o Gravar habilitado (débitos = créditos = Total Geral). Fora disso, fecha sem gravar, com a descrição e a foto da tela.
    É alteração, não inclusão: o aviso de lote em uso não vem aqui."""
    total, deb0, banco, data = sem_milhar(LANC.get('valor', '')), LANC.get('debitoAntes', ''), LANC.get('credito', ''), LANC.get('data', '')
    itens_ = [{'debito': x['debito'], 'valor': sem_milhar(x['valor'])} for x in (LANC.get('itens') or [])]
    if len(itens_) < 2 or sum(centavos(x['valor']) for x in itens_) != centavos(total) or [x['debito'] for x in itens_].count(deb0) != 1:
        falhar('o pedido de dividir não fecha: a soma das partidas tem de ser ' + total + ' e uma delas a ' + deb0)
    v0 = next(x['valor'] for x in itens_ if x['debito'] == deb0)
    novas = [x for x in itens_ if x['debito'] != deb0]
    plano = 'C ' + banco + ' ' + total + '; ' + '; '.join('D ' + x['debito'] + ' ' + x['valor'] for x in itens_)

    def bate(fx):
        if eh_multiplo(fx):
            return False   # já é múltiplo (dividido antes, ou outro lançamento): não é o pedido
        v = _lido(fx)
        return (v['valor'], v['debito'], v['credito']) == (total, deb0, banco) and (not data or v['data'] == data)
    f = abrir_linha_que_bate(h, bate, 'o lançamento de ' + total + ' (D ' + deb0 + ' / C ' + banco + ')')
    if not f:
        falhar('não achei na consulta o lançamento simples de ' + total + ' em ' + (data or '?') + ' (D ' + deb0 + ' / C ' + banco
               + '); se ele já foi dividido, confira na consulta')

    def desistir(motivo):
        contar_tela(f, 'o lançamento quando desisti')
        ft = foto_da_tela('dividir')
        fechou = fechar_sem_gravar(f)
        falhar(motivo + (' (fechei sem gravar)' if fechou else ' (não consegui fechar: o lançamento ficou aberto)') + (' · foto ' + ft if ft else ''))
    if not win32gui.GetClassName(f).startswith('TfrmEdicaoLanc') or 'altera' not in norm(win32gui.GetWindowText(f) or ''):
        desistir('abriu a janela ' + descrever(f) + ', não a de alteração do lançamento')
    passo('dividir: ' + plano)
    esperar_foco_assentar()
    # 1. o botão Múltiplos (a ajuda: Novo › Múltiplos; na alteração, o mesmo botão no alto à esquerda)
    b = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') in ('multiplos', 'multiplo')), None)
    if not b:
        desistir('não achei o botão Múltiplos na tela do lançamento')
    clique('Múltiplos')
    mouse.click(coords=meio(b))
    time.sleep(1.5)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil avisou no Múltiplos: ' + t)
    limite = time.time() + 6
    _MULTI.pop(f, None)
    while time.time() < limite and not eh_multiplo(f):
        time.sleep(.5)
    if not eh_multiplo(f):
        desistir('o botão Múltiplos não virou a tela em múltiplo (sem o "Total Geral")')
    contar_tela(f, 'o lançamento depois do Múltiplos')
    # 2. o Total Geral = o total do lançamento (o Gravar só habilita com ele)
    fmt = (lambda v: sem_milhar(v)) if lugar(f, 'total') else com_milhar
    cx_t = [x for x in [caixa_do_total_geral(f)] if x is not None]
    if not cx_t:
        desistir('não achei a caixa do Total Geral')
    cx_v = caixa_em(f, *lugar(f, 'valor'))
    if not cx_v or caixa(cx_v) == caixa(cx_t[0]) or janela_da_caixa(cx_v) == janela_da_caixa(cx_t[0]):
        desistir('no múltiplo, não achei a caixa do valor da partida separada da do Total Geral')
    if total_geral(f) != total:
        # a tela nova lê o ponto do milhar como a vírgula (12/12/2026: "16.502,00" ficou 16,50): nela, o valor sem o milhar
        erro = digitar_na_caixa(f, cx_t[0], fmt(total), 'Total Geral')
        if erro or total_geral(f) != total:
            desistir('o Total Geral não ficou ' + total + ' (' + (erro or 'ficou ' + (total_geral(f) or 'vazio')) + ')')
    if lugar(f, 'total'):
        dividir_na_tela_nova(f, h, plano, banco, deb0, total, v0, novas, itens_, fmt, desistir)
        return
    # 3. as partidas que o Múltiplos fez do lançamento simples: a devedora antiga e o banco, as duas com o total
    if lista_de_partidas(f) is None:
        desistir('no múltiplo, não achei a lista das partidas')
    antes = ler_partidas(f)
    diag('as partidas depois do Múltiplos: ' + json.dumps(antes, ensure_ascii=False)[:600])
    chave = lambda ps: sorted((p['lado'], p['conta'], sem_milhar(p['valor'])) for p in (ps or []))
    if chave(antes) != sorted([('C', banco, total), ('D', deb0, total)]):
        desistir('depois do Múltiplos, as partidas não são D ' + deb0 + ' ' + total + ' e C ' + banco + ' ' + total + ' ('
                 + '; '.join(p['lado'] + ' ' + p['conta'] + ' ' + p['valor'] for p in (antes or []))[:300] + ')')
    # 4. a partida da devedora antiga fica com o valor dela (o banco não é tocado)
    trocar_partida(f, deb0, total, valor_novo=fmt(v0), desistir=desistir)
    # 5. as partidas novas, cada uma no fim da lista (a seta para baixo na última abre uma partida em branco): a devedora e o valor
    feitas = [dict(p) for p in antes]
    for p in feitas:
        if p['lado'] == 'D' and p['conta'] == deb0:
            p['valor'] = v0
    for x in novas:
        ir_para_partida(f, len(feitas) - 1)
        keyboard.send_keys('{DOWN}')
        time.sleep(.6)
        pb = partida_atual(f)
        if pb['conta'] != '/' or sem_milhar(pb['valor']).strip('0,'):
            desistir('a seta para baixo no fim da lista não abriu uma partida em branco (veio ' + json.dumps(pb, ensure_ascii=False) + ')')
        passo('partida nova: D ' + x['debito'] + ' ' + x['valor'])
        cx_d = caixa_em(f, *lugar(f, 'debito'))
        erro = digitar_na_caixa(f, cx_d, x['debito'], 'conta devedora') if cx_d else 'não achei a caixa da conta devedora'
        if not erro:
            time.sleep(.8)
            cx_v = caixa_em(f, *lugar(f, 'valor'))
            erro = digitar_na_caixa(f, cx_v, fmt(x['valor']), 'valor') if cx_v else 'não achei a caixa do valor'
        if erro:
            desistir('na partida nova D ' + x['debito'] + ': ' + erro)
        time.sleep(.8)
        pn = partida_atual(f)
        if (pn['lado'], pn['conta'], sem_milhar(pn['valor'])) != ('D', x['debito'], x['valor']):
            desistir('a partida nova não ficou D ' + x['debito'] + ' ' + x['valor'] + ' (ficou ' + json.dumps(pn, ensure_ascii=False) + ')')
        feitas.append({'lado': 'D', 'conta': x['debito'], 'valor': x['valor']})
    # 6. a conferência de tudo antes do Gravar
    depois = ler_partidas(f)
    diag('as partidas antes do Gravar: ' + json.dumps(depois, ensure_ascii=False)[:600])
    esperado = [('C', banco, total)] + [('D', x['debito'], x['valor']) for x in itens_]
    if chave(depois) != sorted(esperado):
        desistir('as partidas não ficaram como pedi (' + '; '.join(p['lado'] + ' ' + p['conta'] + ' ' + p['valor'] for p in (depois or []))[:300] + ')')
    soma = lambda lado: sum(centavos(p['valor']) for p in depois if p['lado'] == lado)
    if soma('D') != centavos(total) or soma('C') != centavos(total):
        desistir('a soma não fecha: débitos ' + str(soma('D')) + ', créditos ' + str(soma('C')) + ' centavos; o total é ' + total)
    if total_geral(f) != total:
        desistir('o Total Geral mudou para ' + (total_geral(f) or 'vazio') + ' (o total é ' + total + ')')
    if _lido(f).get('data') and data and _lido(f)['data'] != data:
        desistir('a data do lançamento mudou para ' + _lido(f)['data'])
    g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
    if not g or not g.is_enabled():
        desistir('o Gravar não habilitou (débitos, créditos e Total Geral não batem na tela)')
    nome_banco = ''
    gravar_agora(f, desistir)
    atualizar_consulta(h)
    passo('gravado: ' + plano)
    fim(ok=True, consultado=True, alterado=True, nomeConta=nome_banco)


def dividir_na_tela_nova(f, h, plano, banco, deb0, total, v0, novas, itens_, fmt, desistir):
    """O Dividir na tela nova do lançamento (12/12/2026, a 49): no múltiplo, a lista das partidas não põe a partida nos campos com um
    clique; a partida abre com o duplo clique na linha, muda nos campos e volta para a lista com o "Gravar partida" (o "Cancelar
    partida" larga sem mudar). A partida nova: os campos em branco, a devedora, o valor e o "Gravar partida". Antes do Gravar, abre
    cada linha de novo para conferir tudo; fora do pedido, fecha sem gravar."""
    def botao(nm):
        return next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == nm), None)

    def apertar(nm):
        b = botao(nm)
        if not b or not b.is_enabled():
            desistir('o botão "' + nm + '" não está na tela (ou está apagado)')
        clique(nm)
        mouse.click(coords=meio(b))
        time.sleep(.9)
        for _ in range(3):
            ms = mensagens()
            if not ms:
                break
            m = ms[0]
            # a "Confirmação" do Mês/Ano do lançamento diferente do de processamento (12/12/2026, no Gravar partida; o Vitor, 03/12/2026:
            # "é só você clicar sim"), como no esperar_gravar
            if norm(win32gui.GetWindowText(m) or '') == 'confirmacao' and botao_win32(m, 'Sim'):
                diag('no "' + nm + '", a Confirmação: Sim')
                clique('Sim (Confirmação)')
                win32gui.PostMessage(botao_win32(m, 'Sim'), win32con.BM_CLICK, 0, 0)
                time.sleep(1)
                continue
        for m in mensagens():
            t = texto_da_mensagem(m)
            # a pergunta do "Gravar partida" (12/12/2026) veio só com o título "Confirmação": a foto com a pergunta na tela e tudo o
            # que a janela tem, antes do Não
            try:
                diag('a pergunta no "' + nm + '": ' + ' | '.join(tipo(e) + '/' + classe(e) + '"' + nome(e)[:80] + '"' for e in itens(m))[:900])
            except Exception:
                pass
            ft = foto_da_tela('pergunta')
            responder_nao(m)
            desistir('o Contábil perguntou no "' + nm + '": ' + t + (' · foto ' + ft if ft else ''))

    def abrir(i):
        g = lista_de_partidas(f)
        if g is None:
            desistir('no múltiplo, não achei a lista das partidas')
        k = escala(FORM['h'] if FORM.get('h') and win32gui.IsWindow(FORM['h']) else f)
        l, t, r, b = caixa(g)
        clique('partida ' + str(i + 1) + ' da lista')
        xy = (l + int(60 * k), t + int(57 * k) + int(40 * k) * i)
        # o primeiro duplo clique depois de digitar no Total geral só põe o foco na lista (12/12/2026): vazio, clica de novo
        for _ in range(3):
            mouse.double_click(coords=xy)
            time.sleep(.9)
            p = partida_atual(f)
            if p['lado'] != '?':
                return p
        return p

    def ler_todas(n):
        r_ = []
        for i in range(n):
            p = abrir(i)
            if r_ and p == r_[-1]:
                diag('a linha ' + str(i + 1) + ' da lista repetiu a anterior (linha vazia?)')
            r_.append(p)
            if botao('cancelar partida') and botao('cancelar partida').is_enabled():
                apertar('cancelar partida')
        return r_

    chave = lambda ps: sorted((p['lado'], p['conta'], sem_milhar(p['valor'])) for p in (ps or []))
    antes = ler_todas(2)
    diag('as partidas depois do Múltiplos (tela nova): ' + json.dumps(antes, ensure_ascii=False)[:600])
    if chave(antes) != sorted([('C', banco, total), ('D', deb0, total)]):
        desistir('depois do Múltiplos, as partidas não são D ' + deb0 + ' ' + total + ' e C ' + banco + ' ' + total + ' ('
                 + '; '.join(p['lado'] + ' ' + p['conta'] + ' ' + p['valor'] for p in (antes or []))[:300] + ')')
    # a devedora antiga fica com o valor dela
    i0 = next(i for i, p in enumerate(antes) if p['lado'] == 'D')
    if abrir(i0) != antes[i0]:
        desistir('a partida da devedora ' + deb0 + ' não abriu nos campos')
    passo('partida D ' + deb0 + ': ' + total + ' → ' + v0)
    erro = digitar_na_caixa(f, caixa_em(f, *lugar(f, 'valor')), fmt(v0), 'valor')
    if erro:
        desistir('na partida D ' + deb0 + ': ' + erro)
    apertar('gravar partida')
    # as partidas novas
    for x in novas:
        pb = partida_atual(f)
        if pb['conta'] != '/' or sem_milhar(pb['valor']).strip('0,'):
            desistir('os campos não ficaram em branco para a partida nova (veio ' + json.dumps(pb, ensure_ascii=False) + ')')
        passo('partida nova: D ' + x['debito'] + ' ' + x['valor'])
        # na tela nova, o Valor vem antes da conta (12/12/2026: a devedora digitada com o Valor em 0,00 deu "Aviso")
        cx_v = caixa_em(f, *lugar(f, 'valor'))
        erro = digitar_na_caixa(f, cx_v, fmt(x['valor']), 'valor') if cx_v else 'não achei a caixa do valor'
        if not erro:
            time.sleep(.8)
            cx_d = caixa_em(f, *lugar(f, 'debito'))
            erro = digitar_na_caixa(f, cx_d, x['debito'], 'conta devedora') if cx_d else 'não achei a caixa da conta devedora'
        if erro:
            desistir('na partida nova D ' + x['debito'] + ': ' + erro)
        time.sleep(.6)
        pn = partida_atual(f)
        if (pn['lado'], pn['conta'], sem_milhar(pn['valor'])) != ('D', x['debito'], x['valor']):
            desistir('a partida nova não ficou D ' + x['debito'] + ' ' + x['valor'] + ' (ficou ' + json.dumps(pn, ensure_ascii=False) + ')')
        # o clique no "Gravar partida" com o cursor na conta só valida a conta (12/12/2026: a partida nova não entrou na lista):
        # Tab para sair da conta e, se os campos não limparem, o Gravar partida de novo
        keyboard.send_keys('{TAB}')
        time.sleep(.6)
        for _ in range(3):
            apertar('gravar partida')
            pz = partida_atual(f)
            diag('depois do Gravar partida (nova): ' + json.dumps(pz, ensure_ascii=False))
            if pz['conta'] == '/' or not sem_milhar(pz['valor']).strip('0,'):
                break
        else:
            desistir('a partida nova D ' + x['debito'] + ' não entrou na lista (o Gravar partida não limpou os campos)')
    # a conferência de tudo antes do Gravar
    esperado = [('C', banco, total)] + [('D', x['debito'], x['valor']) for x in itens_]
    depois = ler_todas(len(esperado))
    diag('as partidas antes do Gravar (tela nova): ' + json.dumps(depois, ensure_ascii=False)[:600])
    if chave(depois) != sorted(esperado):
        desistir('as partidas não ficaram como pedi (' + '; '.join(p['lado'] + ' ' + p['conta'] + ' ' + p['valor'] for p in (depois or []))[:300] + ')')
    if total_geral(f) != total:
        desistir('o Total Geral mudou para ' + (total_geral(f) or 'vazio') + ' (o total é ' + total + ')')
    g = botao('gravar')
    if not g or not g.is_enabled():
        desistir('o Gravar não habilitou (débitos, créditos e Total Geral não batem na tela)')
    gravar_agora(f, desistir)
    atualizar_consulta(h)
    passo('gravado: ' + plano)
    fim(ok=True, consultado=True, alterado=True, nomeConta='')


def gravar_agora(f, desistir, espera=6):
    """O Gravar achado na hora do clique (03/12/2026: a faixa de dicas F12/F9 aparece e empurra o botão para baixo; o clique caía
    fora). Não fechou e não veio aviso em 6 s: acha de novo e clica outra vez (uma vez só)."""
    for vez in range(2):
        time.sleep(.8)
        g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
        if not g:
            desistir('não achei o Gravar do lançamento')
        passo('gravando' + (' (de novo)' if vez else ''))
        clique('Gravar')
        mouse.click(coords=meio(g))   # o Gravar só aqui, no lançamento pedido (o clicar() barra o Gravar)
        limite = time.time() + espera
        while time.time() < limite:
            time.sleep(.5)
            if mensagens() or not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f):
                break
        if mensagens() or not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f):
            break
    esperar_gravar(f)


def editar_debito(h):
    """Troca a conta DEVEDORA de um lançamento do banco (03/12/2026, o Vitor, o DAS pago pelo BB que entrou como D Caixa: "entrar
    dentro do lançamento, clicando 2 vezes em cima do valor ... trocar lá para a conta débito, Simples Nacional a pagar ... o banco,
    em hipótese alguma, você pode modificar ... no histórico, coloca o histórico 10 ... no ponto de interrogação ... a referência ...
    gravar, atualizar"). A consulta é a do banco (CONTA); só mexe no lançamento de valor, débito antigo e crédito = o banco pedidos;
    a credora (o banco) é conferida antes e depois e nunca muda; a devedora nova tem de ter o pedaço da trava do nome."""
    vl, deb_antes, deb_novo = sem_milhar(LANC.get('valor', '')), LANC.get('debitoAntes', ''), LANC.get('debito', '')
    cod_hist, ref = LANC.get('historicoCodigo', ''), LANC.get('referencia', '')
    hist_texto = LANC.get('historico', '')
    data_pedida = LANC.get('data', '')

    vt = total_pedido(vl)

    def e_o_pedido(fx, debitos):
        v = _lido(fx)
        # o múltiplo (09/12/2026): a data e o total batem; a partida (a conta antiga com o valor) é procurada dentro dele
        if eh_multiplo(fx):
            if not (not data_pedida or v['data'] == data_pedida) or (vt and total_geral(fx) not in ('', vt)):
                return False
        elif not (v['valor'] == vl and v['credito'] == CONTA and v['debito'] in debitos and (not data_pedida or v['data'] == data_pedida)):
            return False
        # dois lançamentos iguais no valor, na data e nas contas (07/12/2026, os lucros da 287: a janela do Virgilio ficou aberta e o pedido
        # da Eulália ia continuar nela): com um nome na pesquisa, ele tem de estar no histórico do lançamento
        if re.search(r'[A-Za-z]', PESQUISA or ''):
            memo_p = caixa_em(fx, 286, 402, 'TcxCustomInnerMemo')
            return norm(PESQUISA) in norm(valor(memo_p) if memo_p else '')
        return True
    # a janela do lançamento que ficou aberta de uma vez anterior (03/12/2026: parou no Gravar): continua dali
    f = next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')
              and 'altera' in norm(win32gui.GetWindowText(x) or '') and e_o_pedido(x, (deb_antes, deb_novo))), None)
    if f:
        passo('o lançamento já estava aberto na tela: continuo dali')
    else:
        f = abrir_linha_que_bate(h, lambda fx: e_o_pedido(fx, (deb_antes,)), 'o lançamento de ' + vl + ' (D ' + deb_antes + ' / C ' + CONTA + ')')
    if not f:
        falhar('não achei na consulta o lançamento de ' + vl + ' (D ' + deb_antes + ' / C ' + CONTA + ')')

    def desistir(motivo):
        contar_tela(f, 'o lançamento quando desisti')
        fechar_sem_gravar(f)
        falhar(motivo + ' (fechei sem gravar)')
    if not win32gui.GetClassName(f).startswith('TfrmEdicaoLanc'):
        desistir('abriu a janela ' + descrever(f) + ', não a do lançamento')
    multiplo = eh_multiplo(f)
    # no múltiplo (14/12/2026): a conta da partida e, com o histórico escrito, o histórico SÓ dessa partida; o histórico padrão (o
    # código) e o documento ainda não
    if multiplo and (cod_hist or LANC.get('documento')):
        desistir('é um lançamento múltiplo: nele o robô troca a conta e o histórico escrito da partida (sem histórico padrão nem documento); peça sem eles')
    passo('lançamento ' + ('múltiplo ' if multiplo else '') + 'de ' + vl + ': débito ' + deb_antes + ' → ' + deb_novo + ' (o banco ' + CONTA + ' fica)')
    # a janela põe o cursor num campo um instante depois de abrir (03/12/2026: o 21606 foi parar no Valor; 09/12/2026: o 21601 foi
    # parar na Data, "21/60/2001"): espera o cursor parar, digita só com ele dentro da devedora e confere a data e o valor
    esperar_foco_assentar()
    if multiplo:
        trocar_partida(f, deb_antes, vl, conta_nova=deb_novo, desistir=desistir)
        nome_antes = ''
        if hist_texto:
            historico_da_partida(f, deb_novo, vl, hist_texto, desistir)
    else:
        nome_antes = valor(caixa_em(f, 292, 254) or f)
        for vez in range(2):
            erro = digitar_na_caixa(f, caixa_em(f, 28, 254), deb_novo, 'conta devedora')
            if not erro and valor(caixa_em(f, 28, 254) or f) == deb_novo:
                break
            erro = erro or 'a conta devedora ficou "' + valor(caixa_em(f, 28, 254) or f) + '"'
            if vez:
                desistir('a conta devedora não ficou ' + deb_novo + ': ' + erro)
            # o que foi para outro campo não se desfaz à mão: fecha sem gravar e abre o mesmo lançamento de novo, uma vez
            diag('a conta devedora não ficou ' + deb_novo + ' (' + erro + '): fecho sem gravar e abro o lançamento de novo')
            fechar_sem_gravar(f)
            time.sleep(1)
            f = abrir_linha_que_bate(h, lambda fx: e_o_pedido(fx, (deb_antes,)), 'o lançamento de ' + vl + ' (de novo)')
            if not f:
                falhar('fechei o lançamento sem gravar para digitar de novo e não o achei mais na consulta')
            esperar_foco_assentar()
    time.sleep(1)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil não aceitou a conta ' + deb_novo + ': ' + t)
    # o nome da conta nova demora a aparecer (03/12/2026: logo depois ainda mostrava "Caixa"): espera mudar, até 6 s
    nome_deb = nome_antes
    limite_nome = time.time() + 6
    while time.time() < limite_nome:
        nome_deb = valor(caixa_em(f, 292, lugar(f, 'debito')[1] if multiplo else 254) or f)
        if nome_deb and nome_deb != nome_antes:
            break
        time.sleep(.5)
    diag('a conta ' + deb_novo + ' na tela: "' + nome_deb + '"')
    if not nome_deb or nome_deb.isdigit():
        desistir('o Alterdata não mostrou o nome da conta ' + deb_novo)
    if NOME_TEM and norm(NOME_TEM) not in norm(nome_deb):
        desistir('a conta ' + deb_novo + ' é "' + nome_deb + '", sem "' + NOME_TEM + '" no nome')
    # o histórico padrão e a referência no lugar do "?"
    texto = hist_texto if multiplo else ''
    if hist_texto and not multiplo:
        # o histórico escrito, sem histórico padrão (03/12/2026, o Vitor: "deixa o histórico vazio e só cola ... fica melhor do que
        # você colocar o 10, porque é meio bugado do Alterdata")
        passo('histórico: "' + hist_texto + '"')
        limpar_e_digitar(caixa_em(f, 28, 410), '', 'histórico padrão (vazio)')
        time.sleep(.6)
        for m in mensagens():
            t = texto_da_mensagem(m)
            responder_nao(m)
            desistir('o Contábil avisou ao limpar o histórico padrão: ' + t)
        memo = caixa_em(f, 286, 402, 'TcxCustomInnerMemo')
        if not memo:
            desistir('não achei o texto do histórico')
        clicar(memo, 'texto do histórico')
        keyboard.send_keys('^a{DEL}', pause=0.03)
        keyboard.send_keys(_teclas(hist_texto), pause=0.015, with_spaces=True)
        time.sleep(.8)
        texto = valor(caixa_em(f, 286, 402, 'TcxCustomInnerMemo') or memo)
        if ' '.join(texto.split()) != ' '.join(hist_texto.split()):
            desistir('o histórico não ficou como pedi ("' + texto[:120] + '")')
        if sem_milhar(valor(caixa_em(f, 668, 98) or f)) != vl:
            desistir('o que se digitou mexeu no Valor (ficou ' + valor(caixa_em(f, 668, 98) or f) + ')')
    elif cod_hist:
        passo('histórico ' + cod_hist + (' com a referência ' + ref if ref else ''))
        # o texto de antes sai primeiro (03/12/2026: com ele, o Alterdata enchia o "?" com um pedaço do texto do extrato)
        memo0 = caixa_em(f, 286, 402, 'TcxCustomInnerMemo')
        if memo0:
            clicar(memo0, 'texto do histórico (limpar)')
            keyboard.send_keys('^a{DEL}', pause=0.03)
            time.sleep(.4)
        limpar_e_digitar(caixa_em(f, 28, 410), cod_hist, 'histórico')
        time.sleep(1.2)
        for m in mensagens():
            t = texto_da_mensagem(m)
            responder_nao(m)
            desistir('o Contábil não aceitou o histórico ' + cod_hist + ': ' + t)
        memo = caixa_em(f, 286, 402, 'TcxCustomInnerMemo')
        texto = valor(memo) if memo else ''
        diag('o histórico ' + cod_hist + ' na tela: "' + texto[:150] + '"')
        if not texto.strip():
            desistir('o histórico ' + cod_hist + ' não trouxe texto')
        if ref:
            novo = texto.replace('?', ref, 1) if '?' in texto else (texto.rstrip() + ' ' + ref)
            clicar(memo, 'texto do histórico')
            keyboard.send_keys('^a{DEL}', pause=0.02)
            keyboard.send_keys(_teclas(novo), pause=0.015, with_spaces=True)
            time.sleep(.8)
            texto = valor(caixa_em(f, 286, 402, 'TcxCustomInnerMemo') or memo)
            if ref not in texto:
                desistir('a referência ' + ref + ' não ficou no histórico ("' + texto[:120] + '")')
    # o Documento (03/12/2026, o Vitor, o ICMS antecipação: "no documento colocar o número do DAE"). Pela ajuda e pela tela, é a
    # caixa sozinha embaixo do histórico (30,484); a de cima (30,172, com lupa e nome) é o Lanc. Automático
    doc = LANC.get('documento', '')
    if doc:
        passo('documento: ' + doc)
        cx_doc = caixa_em(f, 30, 484)
        if not cx_doc:
            desistir('não achei a caixa do Documento')
        clicar(cx_doc, 'documento')
        time.sleep(.4)
        limpar_e_digitar(cx_doc, doc, 'documento')
        time.sleep(.6)
        lido_doc = valor(caixa_em(f, 30, 484) or cx_doc)
        if re.sub(r'\W', '', lido_doc) != re.sub(r'\W', '', doc):
            desistir('o Documento não ficou como pedi (ficou "' + lido_doc + '")')
        if sem_milhar(valor(caixa_em(f, 668, 98) or f)) != vl:
            desistir('o que se digitou mexeu no Valor (ficou ' + valor(caixa_em(f, 668, 98) or f) + ')')
        diag('o Documento na tela: "' + lido_doc + '"')
    lido = _lido(f)
    diag('na tela: ' + json.dumps(lido, ensure_ascii=False) + ', histórico "' + texto[:120] + '"')
    # o banco (a credora) e o valor não mudaram; a devedora é a nova (no múltiplo, a trocar_partida já conferiu todas as partidas)
    if not multiplo and (lido['valor'], lido['debito'], lido['credito']) != (vl, deb_novo, CONTA):
        desistir('a tela não ficou como pedi (' + json.dumps(lido, ensure_ascii=False) + ')')
    # o simular (14/12/2026, o primeiro histórico num múltiplo): tudo feito e conferido, a foto, e fecha sem gravar
    if LANC.get('simular') is True:
        ft = foto_da_tela('simular-historico')
        fechou = fechar_sem_gravar(f)
        passo('simulei: fechei sem gravar' + ('' if fechou else ' (não consegui fechar)'))
        fim(ok=True, consultado=True, simulado=True, nomeConta=nome_deb, foto=ft)
    gravar_agora(f, desistir)
    atualizar_consulta(h)
    passo('gravado: D ' + deb_novo + ' ' + nome_deb + ' / C ' + CONTA + ' ' + vl)
    fim(ok=True, consultado=True, alterado=True, nomeConta=nome_deb)


def trocar_varios(h):
    """Troca uma conta em vários lançamentos do banco, UM POR UM, na mesma consulta (23/12/2026, a 429, o empréstimo do Posto JM da 33507
    para a 33521, o Vitor: "faz essa alteração lançamento por lançamento"; e "ele tá indo e voltando demais"). A consulta é a do banco
    (CONTA), que nunca muda. Cada item traz a data, o valor, o lado (debito ou credito), a conta de hoje e a nova: abre só a linha em que
    tudo bate, troca só essa conta, confere data, valor, banco e o nome da conta nova, e grava. O que não achar fica para o relatório;
    qualquer coisa estranha fecha sem gravar e para."""
    lista = LANC.get('itens') or []
    feitos, falhas, refazer = 0, [], False
    prazo_maior()
    for i, it in enumerate(lista):
        lado = 'debito' if it.get('debito') else 'credito'
        nova, antes, vl, data = it[lado], it[lado + 'Antes'], sem_milhar(it['valor']), it['data']
        oque = data + ' ' + it['valor'] + ' (' + ('D ' if lado == 'debito' else 'C ') + antes + ')'
        passo('item ' + str(i + 1) + ' de ' + str(len(lista)) + ': ' + oque + ' → ' + nova)

        def serve(fx, conta):
            v = _lido(fx)
            quer = {'data': data, 'valor': vl, 'debito': CONTA, 'credito': CONTA}
            quer[lado] = conta
            return v == quer
        esperar_contabil_livre('o próximo lançamento', 60)
        # depois de gravar um, a pesquisa seguinte às vezes não acha nada (04/12/2026, na exclusão; 23/12/2026, o PIX de 5.530,00): aí a
        # consulta é refeita do zero, e dali em diante sempre antes de cada item
        def procurar():
            for procura in dict.fromkeys((it.get('pesquisa') or it['valor'], it['valor'])):
                pesquisar(h, procura)
                achada = abrir_linha_que_bate(h, lambda fx: serve(fx, antes), oque, 25)
                if achada:
                    return achada
                diag(oque + ': não abriu pela pesquisa "' + procura + '"')
            return None

        def do_zero():
            passo('refaço a consulta')
            limpar_pesquisa(h)
            preencher(h)
        if refazer:
            do_zero()
        f = procurar()
        if not f and feitos and not refazer:
            refazer = True
            do_zero()
            f = procurar()
        if not f:
            falhas.append(oque + ': não achei')
            diag(falhas[-1])
            continue

        def desistir(motivo):
            contar_tela(f, 'o lançamento quando desisti')
            fechar_sem_gravar(f)
            falhar(oque + ': ' + motivo + ' (fechei sem gravar; antes deste, ' + str(feitos) + ' de ' + str(len(lista)) + ' gravados)')
        if eh_multiplo(f):
            desistir('é um lançamento múltiplo')
        esperar_foco_assentar()
        dx, dy = lugar(f, lado)
        erro = digitar_na_caixa(f, caixa_em(f, dx, dy), nova, 'conta ' + ('devedora' if lado == 'debito' else 'credora'))
        if erro:
            desistir(erro)
        nome_conta, limite = '', time.time() + 6
        while time.time() < limite:
            nome_conta = valor(caixa_em(f, 292, dy) or f)
            if nome_conta and not nome_conta.isdigit() and (not NOME_TEM or norm(NOME_TEM) in norm(nome_conta)):
                break
            time.sleep(.4)
        if not nome_conta or nome_conta.isdigit():
            desistir('o Alterdata não mostrou o nome da conta ' + nova)
        if NOME_TEM and norm(NOME_TEM) not in norm(nome_conta):
            desistir('a conta ' + nova + ' é "' + nome_conta + '", sem "' + NOME_TEM + '" no nome')
        if not serve(f, nova):
            desistir('a tela não ficou como pedi (' + json.dumps(_lido(f), ensure_ascii=False) + ')')
        gravar_agora(f, desistir, 3)
        feitos += 1
        passo('gravado ' + str(feitos) + ': ' + oque + ' → ' + nova)
    limpar_pesquisa(h, obrigatorio=False)
    if not feitos:
        falhar('não troquei nenhum: ' + ' | '.join(falhas[:5]))
    atualizar_depois_de_gravar(h)
    fim(ok=True, consultado=True, alterado=True, trocados=feitos, falhas=falhas)


def editar_data(h):
    """Troca SÓ a data de lançamentos (08/12/2026, o Vitor, na 66: "corrige no alterdata alterando as datas dos lançamentos para a do
    banco"). Cada item tem a pesquisa (o nome no histórico), a data de hoje no razão, o valor, o débito, o crédito e a data nova. Só mexe
    no lançamento em que tudo isso bate; troca a data, confere que o resto não mudou e grava. O que não achar fica para o relatório e o
    próximo segue (nada foi mexido nele); qualquer outra coisa estranha fecha sem gravar e para. Com simular, fecha sem gravar."""
    lista, simular = LANC.get('itens') or [], LANC.get('simular') is True
    feitos, falhas = 0, []
    for i, it in enumerate(lista):
        vl, deb, cred, antes, nova, quem = sem_milhar(it['valor']), it['debito'], it['credito'], it['data'], it['dataNova'], it['pesquisa']
        oque = quem + ' ' + vl + ' de ' + antes
        passo('item ' + str(i + 1) + ' de ' + str(len(lista)) + ': ' + oque + ' → ' + nova)
        if i > 0:
            # a consulta do zero em cada item, como no excluir vários
            esperar_contabil_livre('recarregar a consulta', 60)
            limpar_pesquisa(h)
            preencher(h)
        pesquisar(h, quem)

        def historico(fx):
            m = caixa_em(fx, 286, 402, 'TcxCustomInnerMemo')
            return ' '.join(valor(m).split()) if m else ''

        def serve(fx, data):
            v = _lido(fx)
            return (v['data'], v['valor'], v['debito'], v['credito']) == (data, vl, deb, cred) and norm(quem) in norm(historico(fx))
        f = abrir_linha_que_bate(h, lambda fx: serve(fx, antes), oque)
        if not f:
            falhas.append(oque + ': não achei')
            diag(falhas[-1])
            continue

        def desistir(motivo):
            contar_tela(f, 'o lançamento quando desisti')
            fechar_sem_gravar(f)
            falhar(oque + ': ' + motivo + ' (fechei sem gravar; antes deste, ' + str(feitos) + ' gravados)')
        hist = historico(f)
        # a janela põe o cursor no Valor um instante depois de abrir: espera assentar, clica e confere
        time.sleep(1.5)
        cx = caixa_em(f, 196, 98)
        clicar(cx, 'data')
        time.sleep(.4)
        limpar_e_digitar(cx, nova, 'data')
        time.sleep(1)
        for m in mensagens():
            t = texto_da_mensagem(m)
            responder_nao(m)
            desistir('o Contábil avisou ao trocar a data: ' + t)
        diag('na tela: ' + json.dumps(_lido(f), ensure_ascii=False) + ', histórico "' + historico(f)[:120] + '"')
        if not serve(f, nova) or historico(f) != hist:
            desistir('a tela não ficou como pedi (' + json.dumps(_lido(f), ensure_ascii=False) + ')')
        if simular:
            if not fechar_sem_gravar(f):
                falhar(oque + ': simulei, mas o lançamento não fechou; feche sem gravar')
            feitos += 1
            continue
        gravar_agora(f, desistir)
        atualizar_consulta(h)
        feitos += 1
        passo('gravado: ' + quem + ' ' + vl + ' em ' + nova)
    limpar_pesquisa(h, obrigatorio=False)
    if not feitos:
        falhar('não troquei nenhuma data: ' + ' | '.join(falhas[:5]))
    fim(ok=True, consultado=True, alterado=not simular, datas=feitos, falhas=falhas)


class NaoExcluiu(Exception):
    """Um item do excluir vários que não foi (não achado, pergunta estranha): o próximo segue."""


def excluir_um(h, vl, deb, cred, data_pedida, simular=False, pesquisa=''):
    """Exclui UM lançamento da consulta: o que bate na data, no valor, no débito e no crédito. Abre (duplo clique) para conferir,
    fecha sem gravar, seleciona a mesma linha, Excluir na barra, a Confirmação ("Deseja marcar esse lançamento para exclusão?") e
    a liberação (o Atualizar). Confere que sumiu. Levanta NaoExcluiu com o motivo (o excluir vários segue com o próximo)."""
    vl = sem_milhar(vl)

    def bate(fx):
        v = _lido(fx)
        return (v['valor'], v['debito'], v['credito']) == (vl, deb, cred) and (not data_pedida or v['data'] == data_pedida)
    rotulo = 'o lançamento de ' + vl + ' (D ' + deb + ' / C ' + cred + (', ' + data_pedida if data_pedida else '') + ')'
    if pesquisa:
        # depois da exclusão de antes, o Atualizar recarrega a grade: espera o Contábil livre antes de pesquisar (04/12/2026: o 2º e o
        # 3º item da 237 vieram "não achei" em segundos, com a pesquisa digitada no meio da recarga)
        esperar_contabil_livre('recarregar a consulta', 60)
        limpar_pesquisa(h)
        pesquisar(h, pesquisa)
        esperar_contabil_livre('filtrar a pesquisa', 30)
    f = abrir_linha_que_bate(h, bate, rotulo)
    if not f and pesquisa:
        diag('não achei na 1ª pesquisa: atualizo a consulta e pesquiso de novo')
        atualizar_consulta(h)
        esperar_contabil_livre('recarregar a consulta', 60)
        limpar_pesquisa(h)
        pesquisar(h, pesquisa)
        esperar_contabil_livre('filtrar a pesquisa', 30)
        time.sleep(1)
        f = abrir_linha_que_bate(h, bate, rotulo)
    if not f:
        raise NaoExcluiu('não achei na consulta ' + rotulo)
    n = ULTIMA_LINHA['n']
    fechar_sem_gravar(f)
    time.sleep(.8)
    x, y = linha_da_grade(h, n)
    clique('linha ' + str(n) + ' da grade (selecionar)')
    mouse.click(coords=(x, y))
    time.sleep(.6)
    b = next((e for e in itens(h) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'excluir'), None)
    if not b:
        raise NaoExcluiu('não achei o Excluir na barra da consulta')
    passo(('simulando: ' if simular else '') + 'excluir ' + rotulo)
    antes = set(topo_do_fiscal())
    # o Excluir é proibido pelo clicar (PROIBIDOS); aqui, e só aqui, ele vai direto, depois de conferir o lançamento aberto e de
    # selecionar a mesma linha (o pedido "excluir" é do admin, 04/12/2026)
    clique('Excluir')
    garantir = getattr(proc, 'garantir_ponto', None)
    if garantir and JANELA['h']:
        try:
            garantir(JANELA['h'], *meio(b))
        except Exception:
            pass
    mouse.click(coords=meio(b))
    perguntas = 0
    limite = time.time() + 12
    while time.time() < limite:
        time.sleep(.5)
        ms = mensagens()
        if not ms:
            if perguntas:
                break
            continue
        m = ms[0]
        titulo_m = win32gui.GetWindowText(m) or ''
        texto = texto_da_mensagem(m)
        ft = ''
        try:
            import alterdata_tela
            pasta_tela = os.environ.get('ALTERDATA_TELA', '')
            if pasta_tela and (simular or perguntas):
                ft = alterdata_tela.foto(pasta_tela, 'excluir')[0]
        except Exception:
            pass
        diag('ao excluir, o Contábil perguntou ("' + titulo_m + '"): ' + texto)
        sim = botao_win32(m, 'Sim')
        if simular or not sim or perguntas >= 2:
            responder_nao(m)
            time.sleep(.6)
            for m2 in mensagens():
                responder_nao(m2)
            motivo = 'simulei e respondi Não' if simular else ('a pergunta não tem Sim' if not sim else 'mais de duas perguntas')
            if simular:
                falhar(motivo + ': "' + titulo_m + '" ' + texto[:150] + (' (foto ' + ft + ')' if ft else ''))
            raise NaoExcluiu(motivo + ': "' + titulo_m + '"' + (' (foto ' + ft + ')' if ft else ''))
        perguntas += 1
        win32gui.PostMessage(sim, win32con.BM_CLICK, 0, 0)
        limite = time.time() + 8
    if not perguntas:
        nova = janela_nova(antes, 2)
        raise NaoExcluiu('o Excluir não perguntou nada' + (' (abriu ' + descrever(nova) + ')' if nova else ''))
    # "Os lançamentos marcados serão excluídos após a liberação" (04/12/2026): a liberação é o Atualizar; a Confirmação leva Sim
    atualizar_consulta(h)
    limite = time.time() + 10
    sims = 0
    while time.time() < limite:
        time.sleep(.5)
        ms = mensagens()
        if not ms:
            if sims:
                break
            continue
        m = ms[0]
        titulo_m = win32gui.GetWindowText(m) or ''
        diag('ao liberar a exclusão, o Contábil perguntou ("' + titulo_m + '"): ' + texto_da_mensagem(m))
        sim = botao_win32(m, 'Sim')
        if sim and norm(titulo_m) == 'confirmacao' and sims < 2:
            win32gui.PostMessage(sim, win32con.BM_CLICK, 0, 0)
            sims += 1
            limite = time.time() + 8
            continue
        ok_b = botao_win32(m, 'OK')
        if ok_b and not sim:
            win32gui.PostMessage(ok_b, win32con.BM_CLICK, 0, 0)
            sims += 1
            continue
        responder_nao(m)
        raise NaoExcluiu('na liberação da exclusão veio uma pergunta que não sei responder: "' + titulo_m + '"')
    time.sleep(1.5)
    atualizar_consulta(h)
    time.sleep(1)
    # confere que sumiu: o mesmo lançamento não pode abrir de novo
    ainda = abrir_linha_que_bate(h, bate, rotulo + ' (conferindo)')
    if ainda:
        fechar_sem_gravar(ainda)
        raise NaoExcluiu('respondi Sim, mas ' + rotulo + ' continua na consulta')
    passo('excluído: ' + rotulo)


def excluir_lancamento(h):
    """Exclui um lançamento da consulta (04/12/2026, o Vitor: os pagamentos de energia da 237 lançados pelo Caixa em dobro com os da
    CEF, "pode excluir"). Com simular, responde Não e para com a foto da pergunta."""
    try:
        excluir_um(h, LANC.get('valor', ''), LANC.get('debito', ''), LANC.get('credito', ''), LANC.get('data', ''), LANC.get('simular') is True)
    except NaoExcluiu as e:
        falhar(str(e))
    fim(ok=True, consultado=True, alterado=True, excluido=True)


def excluir_varios(h):
    """Exclui vários lançamentos numa passada (04/12/2026, o Vitor: as 249 vendas da 237 lançadas no Caixa e na Cielo, "pode excluir"
    as do Caixa): cada item com a pesquisa dele (o número-documento da nota), a conferência e a liberação do excluir um. O que não
    for é contado e segue para o próximo."""
    lista = LANC.get('itens') or []
    feitos, falhas = 0, []
    for i, it in enumerate(lista):
        passo('item ' + str(i + 1) + ' de ' + str(len(lista)))
        if i > 0:
            # a consulta de novo, do zero, como no começo do pedido (04/12/2026: depois de uma exclusão, a pesquisa seguinte não
            # achava nada; o 1º item de cada pedido, com a consulta nova, sempre achava)
            try:
                esperar_contabil_livre('recarregar a consulta', 60)
                limpar_pesquisa(h)
                preencher(h)
            except SystemExit:
                raise
            except Exception as e:
                diag('não consegui consultar de novo: ' + type(e).__name__)
        try:
            excluir_um(h, it.get('valor', ''), it.get('debito', ''), it.get('credito', ''), it.get('data', ''), False, it.get('pesquisa', ''))
            feitos += 1
        except NaoExcluiu as e:
            falhas.append((it.get('data', '') + ' ' + it.get('valor', '') + ': ' + str(e))[:200])
            diag('não excluí ' + falhas[-1])
            for m in mensagens():
                responder_nao(m)
    try:
        limpar_pesquisa(h, obrigatorio=False)
    except Exception:
        pass
    passo('excluídos ' + str(feitos) + ' de ' + str(len(lista)))
    if falhas and not feitos:
        falhar('não excluí nenhum: ' + ' | '.join(falhas[:3]))
    fim(ok=True, consultado=True, alterado=True, excluido=True, excluidos=feitos, falhas=falhas)


def confirmacao_digitada():
    """A tela "Confirmação" que pede para digitar CONFIRMO (classe TConfirmacaoDigitada): a Exclusão em bloco abre uma (17/12/2026, a 429,
    os 120 lançamentos do cheque especial do Santander: o robô esperava um "Sim" e dizia "não perguntou nada" com a tela aberta)."""
    return next((w for w in topo_do_fiscal() if win32gui.GetClassName(w) == 'TConfirmacaoDigitada' and win32gui.IsWindowVisible(w)), None)


def cancelar_confirmacao_digitada(w):
    b = botao_win32(w, 'Cancelar')
    if b:
        win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
        time.sleep(1.5)


def digitar_confirmo(w, simular):
    """Só a Exclusão de lançamentos em bloco (o texto da tela diz), e só no pedido de excluir em bloco do Vitor ("apaga os 120", 17/12/2026):
    com simular, cancela sem digitar; sem simular, digita CONFIRMO e clica Confirmar. Qualquer outra tela de confirmação: cancela."""
    texto = texto_da_mensagem(w)
    diag('a tela de confirmação digitada: ' + texto[:200])
    if simular or 'exclusao de lancamentos em bloco' not in norm(texto):
        cancelar_confirmacao_digitada(w)
        return False
    caixa = []

    def ver(c, _):
        try:
            if win32gui.IsWindowVisible(c) and win32gui.GetClassName(c) == 'TcxCustomInnerTextEdit':
                caixa.append(c)
        except Exception:
            pass
        return True
    win32gui.EnumChildWindows(w, ver, None)
    if not caixa:
        cancelar_confirmacao_digitada(w)
        falhar('a confirmação pede digitar CONFIRMO e não achei a caixa; cancelei, nada foi excluído')
    x0, y0, x1, y1 = win32gui.GetWindowRect(caixa[0])
    mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
    time.sleep(.4)
    keyboard.send_keys('CONFIRMO', pause=0.06)
    time.sleep(.8)
    b = botao_win32(w, 'Confirmar')
    if not b:
        cancelar_confirmacao_digitada(w)
        falhar('digitei CONFIRMO e não achei o Confirmar; cancelei, nada foi excluído')
    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    return True


def excluir_todos(h):
    """Exclui de uma vez TODOS os lançamentos da consulta (08/12/2026, o Vitor, na 49: outubro do Bradesco importado em dobro no mesmo
    lote e no mesmo segundo: "filtra só de 01 de out até 31 de out, deleta tudo e importa apenas um"). A empresa, a conta e o mês são
    conferidos na tela; a quantidade ("Registros: 1/226") é desenhada e não se lê: quem pede simula antes e confere na foto. Marca
    todas, Ajustes em bloco › Exclusão, Sim, Atualizar. Com simular, tira a foto da pergunta e responde Não."""
    simular = LANC.get('simular') is True
    n = int(LANC.get('registros') or 0)
    velha = confirmacao_digitada()
    if velha:
        diag('cancelei a confirmação digitada que ficou aberta de antes')
        cancelar_confirmacao_digitada(velha)
    esperar_contabil_livre('carregar a consulta', 60)
    time.sleep(1.5)
    # o preencher já parou se a conta ou o período não fossem os pedidos; aqui a empresa tem de estar legível também
    if not any(tipo(e) == 'Edit' and re.fullmatch(r'0*' + str(int(CODIGO)), (valor(e) or '').strip()) for e in itens(h)):
        falhar('não consegui ler a empresa ' + CODIGO + ' na consulta; não excluí nada')
    marcar_todas(h)
    # Ajustes em bloco › Exclusão (08/12/2026: o Excluir da barra apaga só a linha em foco, mesmo com todas marcadas)
    aj = next((e for e in itens(h) if norm(nome(e)) == 'ajustes em bloco'), None)
    if not aj:
        falhar('não achei o Ajustes em bloco')
    passo(('simulando: ' if simular else '') + 'Ajustes em bloco › Exclusão (' + str(n) + ' lançamentos)')
    clicar(aj, 'Ajustes em bloco')

    def menu():
        for m in topo_do_fiscal():
            if win32gui.GetClassName(m) == 'TdxBarSubMenuControl' and win32gui.IsWindowVisible(m):
                nomes = [nome(e) for e in itens(m) if nome(e)]
                c = next((e for e in itens(m) if norm(nome(e)).replace('&', '') == 'exclusao'), None)
                if c:
                    return c
                diag('o menu do Ajustes em bloco: ' + ' | '.join(nomes))
        return None
    item = esperar(menu, 6)
    if not item:
        falhar('o menu do Ajustes em bloco não mostrou a Exclusão; nada foi excluído')
    clicar(item, 'Exclusão')

    def responder(quando, prazo, maximo):
        feitas, extra, limite = 0, 0, time.time() + prazo
        while time.time() < limite:
            time.sleep(.5)
            cd = confirmacao_digitada()
            if cd:
                if simular:
                    motivo = 'simulei, nada excluído: a Exclusão em bloco pede digitar CONFIRMO (' + texto_da_mensagem(cd)[:200] + ')'
                    # a foto antes de cancelar (22/12/2026): o "Total selecionado" do rodapé prova que só as linhas filtradas estão marcadas
                    try:
                        import alterdata_tela
                        motivo = alterdata_tela.resumo_do_erro(motivo, 'fiscal-' + RELATORIO)
                    except Exception:
                        pass
                    digitar_confirmo(cd, True)
                    fim(ok=False, erro=motivo)
                digitar_confirmo(cd, False)
                feitas += 1
                extra += 1
                prazo = 8
                limite = time.time() + prazo
                esperar(lambda: not confirmacao_digitada(), 30)
                continue
            ms = mensagens()
            if not ms:
                if feitas and time.time() > limite - prazo + 4:
                    break
                continue
            m = ms[0]
            texto = (win32gui.GetWindowText(m) or '') + ': ' + texto_da_mensagem(m)
            diag(quando + ', o Contábil perguntou: ' + texto)
            sim, ok = botao_win32(m, 'Sim'), botao_win32(m, 'OK')
            if simular:
                motivo = 'simulei, nada excluído: ' + texto[:200]
                try:
                    import alterdata_tela
                    motivo = alterdata_tela.resumo_do_erro(motivo, 'fiscal-' + RELATORIO)
                except Exception:
                    pass
                responder_nao(m)
                fim(ok=False, erro=motivo)
            if feitas >= maximo + extra or not (sim or ok):
                falhar(quando + ' veio uma pergunta que não sei responder: ' + texto[:200])
            win32gui.PostMessage(sim or ok, win32con.BM_CLICK, 0, 0)
            feitas += 1
            prazo = 8
            limite = time.time() + prazo
        return feitas
    if not responder('ao excluir', 20, 2):
        falhar('a Exclusão em bloco não perguntou nada; confira a tela antes de pedir de novo')
    esperar_contabil_livre('marcar os lançamentos para exclusão', 120)
    passo('liberando a exclusão (Atualizar)')
    atualizar_consulta(h)
    responder('ao liberar a exclusão', 20, 2)
    esperar_contabil_livre('excluir os lançamentos', 240)
    passo('mandei excluir os lançamentos da consulta (' + str(n) + ' no pedido): confira consultando de novo')
    fim(ok=True, consultado=True, alterado=True, excluido=True, excluidos=n)


def lancamento_do_editar(f):
    """O lançamento aberto é o que o "editar" vai trocar? Valor, débito (a conta consultada) e o crédito antigo (vazio = em branco)."""
    v = _lido(f)
    return (v['valor'], v['debito'], v['credito']) == (sem_milhar(LANC.get('valor', '')), CONTA, LANC.get('creditoAntes', ''))


def editar_lancamento(h, ja_aberto=None):
    """Troca a conta credora do lançamento (03/12/2026, o Vitor: "clica 2 vezes dentro do lançamento e altera a conta credora para
    rescisões a pagar"). Duplo clique na primeira linha da consulta; só mexe se a tela mostrar o valor, o débito (a conta consultada) e
    o crédito antigo pedidos; troca o crédito, confere o nome da conta nova (a trava do nome) e grava. Qualquer coisa fora disso:
    fecha sem gravar."""
    valor_pedido, cred_novo, cred_antes = sem_milhar(LANC.get('valor', '')), LANC.get('credito', ''), LANC.get('creditoAntes', '')
    f = ja_aberto or abrir_linha_que_bate(h, lancamento_do_editar, 'o lançamento de ' + valor_pedido)
    if not f:
        falhar('não achei na consulta o lançamento de ' + valor_pedido + ' (D ' + CONTA + ' / C ' + cred_antes + ')'
               + (' (ao abrir, o Contábil disse: ' + AVISO_AO_ABRIR['texto'] + ')' if AVISO_AO_ABRIR['texto'] else ''))

    def desistir(motivo):
        contar_tela(f, 'o lançamento quando desisti')
        fechar_sem_gravar(f)
        falhar(motivo + ' (fechei sem gravar)')
    if not win32gui.GetClassName(f).startswith('TfrmEdicaoLanc'):
        desistir('abriu a janela ' + descrever(f) + ', não a do lançamento')

    def caixas():
        return [e for e in itens(f) if classe(e) == 'TcxCustomInnerTextEdit']
    cx = caixas()
    if not any(sem_milhar(valor(e)) == valor_pedido for e in cx):
        desistir('a primeira linha não é o lançamento de ' + valor_pedido + ' (valores na tela: ' + ', '.join(valor(e) for e in cx if ',' in valor(e)) + ')')
    deb = next((e for e in cx if valor(e) == CONTA), None)
    if not deb:
        desistir('o débito do lançamento não é a conta ' + CONTA)
    cred = next((e for e in cx if valor(e) == cred_antes and caixa(e)[1] > caixa(deb)[1] + 10 and abs(caixa(e)[0] - caixa(deb)[0]) < 15), None)
    if not cred:
        desistir('o crédito do lançamento não é a conta ' + cred_antes)
    passo('lançamento de ' + valor_pedido + ': débito ' + CONTA + ', crédito ' + cred_antes + ' → ' + cred_novo)
    pos = caixa(cred)
    # só com o cursor dentro da caixa (16/12/2026, a 429: a devolução do 257 com o crédito em branco não recebeu o que se digitou)
    erro = digitar_na_caixa(f, cred, cred_novo, 'conta credora')
    if erro:
        desistir(erro)
    time.sleep(1)
    for m in mensagens():
        t = texto_da_mensagem(m)
        responder_nao(m)
        desistir('o Contábil não aceitou a conta ' + cred_novo + ': ' + t)
    cx = caixas()
    novo = next((e for e in cx if abs(caixa(e)[0] - pos[0]) < 8 and abs(caixa(e)[1] - pos[1]) < 8), None)
    if not novo or valor(novo) != cred_novo:
        desistir('a conta credora não ficou ' + cred_novo + ' (ficou "' + (valor(novo) if novo else '?') + '")')
    nome_conta = next((valor(e) for e in cx if abs(caixa(e)[1] - pos[1]) < 8 and caixa(e)[0] > pos[2] - 5 and valor(e)), '')
    diag('a conta ' + cred_novo + ' na tela: "' + nome_conta + '"')
    if not nome_conta or nome_conta.isdigit():
        desistir('o Alterdata não mostrou o nome da conta ' + cred_novo)
    if NOME_TEM and norm(NOME_TEM) not in norm(nome_conta):
        desistir('a conta ' + cred_novo + ' é "' + nome_conta + '", sem "' + NOME_TEM + '" no nome')
    if not any(sem_milhar(valor(e)) == valor_pedido for e in cx) or not any(valor(e) == CONTA for e in cx):
        desistir('o valor ou o débito mudou na tela')
    g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
    if not g:
        desistir('não achei o Gravar do lançamento')
    passo('gravando (crédito ' + cred_novo + ' ' + nome_conta + ')')
    clique('Gravar')
    mouse.click(coords=meio(g))   # o Gravar só aqui, no lançamento pedido (o clicar() barra o Gravar)
    limite, de_novo = time.time() + 30, time.time() + 6
    while time.time() < limite:
        time.sleep(.6)
        # o clique que não pegou (23/12/2026, a 429, o PIX de 894,00: a janela ficou aberta, sem aviso nenhum): acha o Gravar de novo e
        # clica outra vez, uma vez só, como o gravar_agora
        if de_novo and time.time() > de_novo and not mensagens() and win32gui.IsWindow(f) and win32gui.IsWindowVisible(f):
            de_novo = None
            g = next((e for e in itens(f) if tipo(e) == 'Button' and norm(nome(e)).replace('&', '') == 'gravar'), None)
            if g:
                passo('gravando (de novo)')
                clique('Gravar')
                mouse.click(coords=meio(g))
        for m in mensagens():
            t = texto_copiado(m) or texto_da_mensagem(m)
            diag('depois do Gravar, o Contábil disse: ' + t)
            # a do mês/ano diferente do de processamento (03/12/2026, o Vitor: "é só você clicar sim")
            if norm(win32gui.GetWindowText(m) or '') == 'confirmacao' and 'processamento' in norm(t) and botao_win32(m, 'Sim'):
                clique('Sim (mês de processamento)')
                win32gui.PostMessage(botao_win32(m, 'Sim'), win32con.BM_CLICK, 0, 0)
                time.sleep(1)
                continue
            if any(p in norm(t) for p in ('sucesso', 'alterad', 'gravad', 'conclu', 'realizad')):
                b = botao_win32(m, 'OK', 'Fechar')
                if b:
                    x_0, y_0, x_1, y_1 = win32gui.GetWindowRect(b)
                    mouse.click(coords=((x_0 + x_1) // 2, (y_0 + y_1) // 2))
                time.sleep(.5)
            else:
                # o aviso depois do Gravar (o lote em uso, 09/12/2026): nunca o OK; o Não/Cancelar, se tiver, e o lançamento cancelado
                b_nao = proc.botao_na_ordem(m, ('Não', 'Nao', 'No', 'Cancelar', 'Cancel'))
                if not b_nao:
                    falhar(motivo_sem_gravar() + ' (depois do Gravar, o Contábil avisou: ' + t + '; não cliquei em OK, o aviso e o lançamento ficaram na tela)')
                win32gui.PostMessage(b_nao, win32con.BM_CLICK, 0, 0)
                time.sleep(1)
                cancelar_e_falhar(f, motivo_sem_gravar() + ' (depois do Gravar, o Contábil avisou: ' + t + ')')
        if not win32gui.IsWindow(f) or not win32gui.IsWindowVisible(f):
            break
    if win32gui.IsWindow(f) and win32gui.IsWindowVisible(f):
        contar_tela(f, 'o lançamento depois do Gravar')
        falhar('o lançamento continua aberto depois do Gravar')
    atualizar_depois_de_gravar(h)
    passo('gravado: crédito ' + cred_novo + ' (' + nome_conta + ')')
    fim(ok=True, consultado=True, alterado=True, nomeConta=nome_conta)


def contabil_ocupado(segundos=2):
    """O Contábil está trabalhando (a grade carregando, o Excel sendo gravado): a janela não responde a uma mensagem vazia em
    alguns segundos, ou o Windows já a marca como travada."""
    h = JANELA['h'] or FORM['h']
    if not h or not win32gui.IsWindow(h):
        return False
    try:
        if ctypes.windll.user32.IsHungAppWindow(h):
            return True
    except Exception:
        pass
    try:
        win32gui.SendMessageTimeout(h, win32con.WM_NULL, 0, 0, win32con.SMTO_ABORTIFHUNG, segundos * 1000)
        return False
    except Exception:
        return True


# o razão grande (09/12/2026, o Caixa da 66 com 39 mil lançamentos; não há relatório mais leve): enquanto o Contábil trabalha, o
# roteiro diz à fila que está vivo (VIVO:, a cada 20 s, não vira passo) e, passados 2 min de espera, pede o teto maior (PRAZO: 60)
_VIVO = {'em': 0, 'pediu': False}


def vivo(oque=''):
    if time.time() - _VIVO['em'] >= 20:
        _VIVO['em'] = time.time()
        print('VIVO: ' + oque, flush=True)


def prazo_maior(minutos=60):
    if not _VIVO['pediu']:
        _VIVO['pediu'] = True
        print('PRAZO: ' + str(minutos), flush=True)


def esperar_contabil_livre(oque, limite_s=240):
    """Espera o Contábil voltar a responder (03/12/2026: as Vendas da 237, com uns 25 mil lançamentos, exportavam vazias porque o
    Exportar vinha antes de a grade terminar de carregar). Duas respostas seguidas = livre."""
    comeco = time.time()
    fim_t = comeco + limite_s
    livres, avisou = 0, False
    while time.time() < fim_t:
        if contabil_ocupado():
            livres = 0
            vivo(oque)
            if time.time() - comeco > 120:
                prazo_maior()
            if not avisou:
                passo('esperando o Contábil terminar de ' + oque)
                avisou = True
            if time.time() - comeco > 20:
                vez.soltar()   # só esperando: outro programa pode usar a tela
        else:
            livres += 1
            if livres >= 2:
                vez.pegar(JANELA['h'] or FORM['h'])
                return True
        time.sleep(.7)
    vez.pegar(JANELA['h'] or FORM['h'])
    diag('o Contábil ainda ocupado depois de ' + str(limite_s) + ' s (' + oque + ')')
    return False


class SemMovimentoNaConta(Exception):
    """A conta consultada não tem lançamento no período (o inserir tenta a outra conta do lançamento)."""


# o inserir precisa de uma linha na consulta para o Insert (14/12/2026, a 237: o ajuste da depreciação de 02/01/2026 na 27002, que não
# tinha lançamento em 01/2026, parou com "Movimento 01/2026 não importado"): sem movimento na credora, consulta a devedora
OUTRA_CONTA = {'tentou': False}


def checar_aviso(quando):
    """O aviso do Contábil na frente: sem movimento encerra ("Movimento mm/aaaa não importado"); outro leva OK/Não e segue."""
    for m in mensagens():
        texto = texto_da_mensagem(m)
        try:
            texto = texto + ' ' + ' '.join(nome(e) for e in itens(m) if tipo(e) in ('Text', 'Edit', 'Document') and nome(e))
        except Exception:
            pass
        diag(quando + ', o Contábil avisou: ' + texto)
        t = norm(texto)
        # o Contábil travou (15/12/2026, o Caixa da 429 com 57 mil lançamentos: "Esta aplicação encontrou um problema"): o Exportar
        # tinha vindo antes de a grade carregar e o programa caiu; daí o "Desconectado" e o razão vazio. Responde Não Enviar (o
        # programa fecha) e para com o motivo certo, para a fila abrir o Contábil de novo
        if 'encontrou um problema' in t or 'relatorio de erro' in t:
            b = botao_win32(m, 'Não Enviar.', 'Não Enviar', 'Nao Enviar')
            if b:
                try:
                    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
                except Exception:
                    pass
            fim(ok=False, erro='o Contábil travou ("Esta aplicação encontrou um problema") ' + quando + ': respondi Não Enviar; o programa fecha e abre de novo na próxima tentativa')
        sim_nao = botao_win32(m, 'Sim') and botao_win32(m, 'Não', 'Nao')
        responder_nao(m)
        if any(x in t for x in ('nenhum', 'nao ha', 'nao foram encontrad', 'nao existe', 'sem movimento', 'sem lancamento', 'proxima conta com movimento')) or (sim_nao and 'confirma' in t):
            if LANC.get('acao') == 'inserir' and not OUTRA_CONTA['tentou']:
                raise SemMovimentoNaConta()
            # o aviso para o nads (Vitor, 17/11/2026: "no nads vai aparecer o erro 'Movimento [meses] nao importado'")
            fim(ok=False, semMovimento=True, erro='Movimento ' + meses_do_periodo() + ' não importado'
                + (' (nem na ' + LANC.get('debito', '') + ' nem na ' + LANC.get('credito', '') + ': o Insert precisa de uma linha na consulta; mande por planilha)' if LANC.get('acao') == 'inserir' else ''))
        time.sleep(.5)

def exportar(h):
    passo('exportando para o Excel')
    pasta = os.path.dirname(DESTINO)
    antes = set(glob.glob(os.path.join(pasta, '*')))
    sv = None
    sem_menu = 0
    limite = time.time() + 240
    while (time.time() < limite or contabil_ocupado(1)) and not sv:   # o Contábil ainda carregando a grade grande: espera
        vivo('carregar os lançamentos')
        checar_aviso('antes do Exportar')
        imp = BOTOES.get('imprimir') or next((e for e in itens(h) if norm(nome(e)) == 'imprimir' and tipo(e) in ('Button', 'MenuItem', 'SplitButton')), None)
        BOTOES['imprimir'] = None
        if not imp:
            time.sleep(1)
            continue
        clicar(imp, 'Imprimir')
        item = None
        lim2 = time.time() + 6
        while time.time() < lim2 and not item:
            for x in topo_do_fiscal():
                if win32gui.GetClassName(x) in ('TdxBarSubMenuControl', 'TdxBarPopupMenuControl') or 'menu' in win32gui.GetClassName(x).lower():
                    item = next((e for e in itens(x) if 'excel' in norm(nome(e))), None)
                    if item:
                        break
            if not item:
                time.sleep(.3)
        if not item:
            # 07/12/2026 (o Caixa da 237 e o banco da 175, contas grandes): um aviso do Contábil estava na frente do menu. Espera ele
            # ficar livre, responde o aviso e clica de novo, até 3 vezes
            sem_menu += 1
            if sem_menu >= 3:
                falhar('o Imprimir não mostrou o "Exportar para excel"')
            diag('o Imprimir não mostrou o menu (' + str(sem_menu) + 'ª vez): tento de novo')
            # o texto do TMessageForm nem sempre se lê: aqui não se conclui "sem movimento" (a conta já estava na tela), só se responde
            for m in mensagens():
                diag('na frente do menu do Imprimir: ' + texto_da_mensagem(m))
                responder_nao(m)
                time.sleep(.5)
            esperar_contabil_livre('carregar os lançamentos', 60)
            continue
        clicar(item, nome(item))
        sv = esperar(salvar_como, 15, .2)
        if not sv:
            checar_aviso('ao exportar')
    if not sv:
        falhar('a janela Salvar não abriu depois do Exportar para excel')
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
    novo, tamanhos = None, []
    # até 7 min (03/12/2026: as Vendas da 237 passavam dos 120 s); depois dos 2 min, só segue esperando se o Contábil estiver ocupado
    # ou o arquivo crescendo. 09/12/2026 (o Caixa da 66, 39 mil lançamentos): até 45 min nesse caso, dizendo à fila que está vivo
    inicio_salvar = time.time()
    limite = inicio_salvar + 45 * 60
    avisou_demora = False
    while time.time() < limite:
        time.sleep(.5)
        if time.time() - inicio_salvar > 120:
            crescendo = len(tamanhos) >= 2 and tamanhos[-1] != tamanhos[-2]
            if not contabil_ocupado() and not crescendo and not novo:
                break
            if not crescendo and not contabil_ocupado(1) and time.time() - inicio_salvar > 420:
                break
            vivo('gravar a planilha' + (' (' + str(tamanhos[-1] // 1024) + ' KB)' if tamanhos else ''))
            prazo_maior()
            if not avisou_demora:
                passo('a planilha é grande: esperando o Contábil terminar de gravar')
                avisou_demora = True
        if time.time() - inicio_salvar > 30 and not mensagens():
            vez.soltar()   # gravando o Excel há um tempo: a tela fica para outro programa
        for m in mensagens():
            vez.pegar(JANELA['h'] or FORM['h'])
            diag('depois do Salvar, o Contábil perguntou: ' + texto_da_mensagem(m))
            responder_nao(m)
            time.sleep(.8)
        novos = [p for p in glob.glob(os.path.join(pasta, '*')) if p not in antes and not p.lower().endswith(('.tmp', '.~tmp')) and not os.path.basename(p).startswith('~$')]
        if novos:
            novo = max(novos, key=os.path.getmtime)
            t = os.path.getsize(novo)
            tamanhos.append(t)
            if t > 0 and tamanhos[-2:] == [t, t] and not contabil_ocupado(1):
                break
    vez.pegar(JANELA['h'] or FORM['h'])
    if not novo or os.path.getsize(novo) <= 0:
        falhar('a planilha não apareceu na pasta depois do Salvar')
    return novo


try:
    if not CODIGO.isdigit() or not CONTA.strip() or not (INICIO and FIM and DESTINO):
        fim(ok=False, erro='uso: alterdata_razao_conta.py <código> <conta> <início> <fim> <destino>')
    os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    try:
        import alterdata_tela
        t = alterdata_tela.preparar_tela()
        if t:
            print('TELA: ' + t, flush=True)
    except Exception as e:
        print('TELA: não preparei a tela: ' + type(e).__name__, flush=True)
    if any(win32gui.GetClassName(h).startswith('TfrmLogin') for h in topo_do_fiscal()):
        fim(ok=False, erro='o Alterdata Contábil está na tela de login')
    principal = principal_do_contabil()
    if not principal:
        fim(ok=False, erro='o Alterdata Contábil não está aberto')
    JANELA['h'] = principal
    tirar_outros_da_frente(principal)
    win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
    proc.trazer_para_frente(principal)
    time.sleep(.6)
    if LANC.get('acao') == 'inserir':
        retomar_insert()
    for m in mensagens():
        responder_nao(m)
    # um menu que ficou aberto (o Ajustes em bloco de uma vez que parou no meio): o Esc fecha
    for _ in range(3):
        menus = [x for x in topo_do_fiscal() if win32gui.GetClassName(x) == 'TdxBarSubMenuControl' and win32gui.IsWindowVisible(x)]
        if not menus or not proc.esc_no_menu(menus[0]):   # 09/12/2026: o ESC só com o menu à mostra e o Contábil na frente
            break
        time.sleep(.4)
    for m in mensagens():
        responder_nao(m)
    sel = selecao_de_lote_aberta()
    if sel:
        # 09/12/2026: a Seleção de lote de um inserir que parou (o lote em uso) fecha só ela, pelo botão dela ou WM_CLOSE nela, nunca ESC
        diag('a Seleção de lote ficou aberta de um pedido anterior: fecho só ela')
        if not fechar_sem_gravar(sel):
            falhar('lote em uso, mande por planilha (a Seleção de lote de um pedido anterior está aberta e não fechou)')
        time.sleep(1)
    # um lançamento ficou aberto (a janela de alteração, por cima da consulta): nada de mexer na consulta por trás (o que se
    # digitasse iria para dentro do lançamento); o trocar a devedora continua dele (03/12/2026)
    aberto = next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')), None)
    if aberto and LANC.get('acao') == 'editarDebito':
        FORM['h'] = consulta_aberta(principal)
        editar_debito(FORM['h'])
    # no excluir, o lançamento que ficou aberto é o da conferência do pedido anterior, cortado pelo prazo de 9 min (06/12/2026: o 1º
    # pedido da 237 parou no meio e os outros 13 falharam com "há um lançamento aberto"): o excluir só abre para conferir, nunca
    # altera nada, então fecha sem gravar e segue
    if aberto and LANC.get('acao') in ('excluir', 'excluirVarios', 'excluirTodos'):
        diag('fechei sem gravar o lançamento que ficou aberto (' + (win32gui.GetWindowText(aberto) or '')[:60] + ')')
        fechar_sem_gravar(aberto)
        time.sleep(1)
        aberto = next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')), None)
    # o lançamento que a pessoa deixou aberto é o próprio do pedido (16/12/2026, o Vitor: "joga Caixa, deixei aberto o lançamento"):
    # troca nele mesmo
    if aberto and LANC.get('acao') == 'editar' and LANC.get('itens') is None and lancamento_do_editar(aberto):
        passo('o lançamento pedido já está aberto: troco nele mesmo')
        editar_lancamento(None, aberto)
    if aberto and LANC.get('acao') == 'trocarVarios':
        v_ab = _lido(aberto)
        for it in LANC.get('itens') or []:
            ld = 'debito' if it.get('debito') else 'credito'
            outro = 'credito' if ld == 'debito' else 'debito'
            if (v_ab['data'], v_ab['valor'], v_ab[outro]) == (it['data'], sem_milhar(it['valor']), CONTA) and v_ab[ld] in (it[ld], it[ld + 'Antes']):
                diag('o lançamento de ' + it['data'] + ' ' + it['valor'] + ' ficou aberto de antes: fecho sem gravar e faço do zero')
                fechar_sem_gravar(aberto)
                time.sleep(1)
                aberto = next((x for x in topo_do_fiscal() if win32gui.IsWindowVisible(x) and win32gui.GetClassName(x).startswith('TfrmEdicaoLanc')), None)
                break
    if aberto:
        falhar('há um lançamento aberto no Contábil (' + (win32gui.GetWindowText(aberto) or '')[:60] + '): feche ou grave antes; não mexi')
    form = abrir_a_consulta(principal)
    limpar_pesquisa(form)   # sempre zerada antes de consultar: a pesquisa velha filtra a consulta nova
    try:
        preencher(form)
    except SemMovimentoNaConta:
        OUTRA_CONTA['tentou'] = True
        outra = LANC.get('debito', '') if CONTA == LANC.get('credito', '') else LANC.get('credito', '')
        passo('a ' + CONTA + ' não tem lançamento em ' + meses_do_periodo() + ': consulto a ' + outra + ' para o Insert')
        CONTA = outra
        preencher(form)
    if PESQUISA:
        pesquisar(form, PESQUISA)
    if LANC.get('acao') == 'explorar':
        explorar_lancamento(form)
    if LANC.get('acao') == 'explorarInserir':
        explorar_insert(form)
    if LANC.get('acao') == 'explorarLote':
        explorar_lote(form)
    if LANC.get('acao') == 'editar':
        editar_lancamento(form)
    if LANC.get('acao') == 'editarData':
        editar_data(form)
    if LANC.get('acao') == 'trocarVarios':
        trocar_varios(form)
    if LANC.get('acao') == 'inserir':
        inserir_lancamento(form)
    if LANC.get('acao') == 'editarValor':
        editar_valor(form)
    if LANC.get('acao') == 'dividirPartida':
        dividir_partida(form)
    if LANC.get('acao') == 'refazerF7':
        refazer_f7(form)
    if LANC.get('acao') == 'conciliar' and LANC.get('itens'):
        conciliar_linhas(form)
    if LANC.get('acao') == 'conciliar':
        conciliar(form)
    if LANC.get('acao') == 'editarDebito':
        editar_debito(form)
    if LANC.get('acao') == 'excluir':
        excluir_lancamento(form)
    if LANC.get('acao') == 'excluirVarios':
        excluir_varios(form)
    if LANC.get('acao') == 'excluirTodos':
        excluir_todos(form)
    if CONTRAPARTIDA:
        nome_conta = alterar_contrapartida(form)
        passo('contrapartida trocada para ' + CONTRAPARTIDA + ': a tela fica aberta')
        fim(ok=True, consultado=True, contrapartida=CONTRAPARTIDA, nomeConta=nome_conta)
    if SO_CONSULTAR:
        passo('consultado' + (' e filtrado por "' + PESQUISA + '"' if PESQUISA else '') + ': a tela fica aberta')
        fim(ok=True, consultado=True)
    arquivo = exportar(form)
    passo('razão salvo' + (': a tela fica aberta' if MANTER else ''))
    if not MANTER:
        limpar()
    fim(ok=True, arquivo=arquivo, bytes=os.path.getsize(arquivo))
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
