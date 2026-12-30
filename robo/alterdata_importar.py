# A importação dos lançamentos no Alterdata Contábil pelo robô (06/11/2026, Vitor: "importar os lancamentos direto no
# alterdata"; o caminho, corrigido no mesmo dia: "não é em importar lançamentos, é em importação financeira e o layout é
# importação personalizada - excel"; o resto é igual: a empresa, o nome do lote, o local da planilha, o layout, Concluir). A planilha é o .xls de 10 colunas que o nads gera (o mesmo do
# Baixar). Usa o Contábil JÁ ABERTO E LOGADO (nunca digita login nem senha).
#
# O caminho: aba Lançamentos → Importação financeira (texto ou planilha) → (se pedir o sistema: "Importação texto ou
# planilha" → Avançar) → a empresa, "Importar em Lote já existente" (o MOVIMENTO do ano; 04/12/2026), o caminho da planilha, o layout
# "Importação Personalizada - Excel" → Concluir.
#
# O lote (Vitor, 04/12/2026: "não vai ser mais importação nads, vai ser em um lote existente MOVIMENTO [ANO]"): sempre o
# "MOVIMENTO <ano>" já existente: "Importar em Lote já existente" → a lupa → a Pesquisa de Seleção de lote → pesquisa o nome →
# a 1ª linha → Selecionar. Não achou: para e avisa, nunca cria outro (o "IMPORTAÇÃO NADS" e o "Criar novo Lote" saíram).
# No erro, a tela fica onde parou (Vitor: "deixe onde ele parou, porque ai eu ajudo voces"); mensagem do
# Alterdata no meio da importação vira o erro do pedido, com o texto, e fica aberta (Vitor: "se apareceu outra mensagem, o robo
# deve mandar o erro e aparecer no nads").
#
# Travas (só importa o que foi pedido):
# - só clica em Concluir com a empresa, a descrição, o arquivo e o layout conferidos na tela;
# - lote só o "MOVIMENTO <ano>" já existente (conferido na tela); nunca mexe no layout (Configurar Layout fica intocado);
# - depois do Concluir: mensagem só com OK é lida e fechada; pergunta (Sim/Não) nunca leva Sim: o roteiro conta o que ela
#   perguntava, responde Não e para;
# - cada janela nova que aparecer vai para o log (DIAG:), para conferir o que o Alterdata mostrou.
#
# Uso: python alterdata_importar.py <código> <descrição do lote> <caminho da planilha .xls>
# Escreve PASSO: … / CLIQUE: … e, no fim, RESULTADO: {"ok":true,"mensagens":[…]} ou {"ok":false,"erro":"…","mensagens":[…]}.
import json, os, re, sys, time

from pywinauto import Desktop, mouse

sys.stdout.reconfigure(encoding='utf-8')
CODIGO, LOTE, PLANILHA = sys.argv[1], sys.argv[2], sys.argv[3]
LAYOUT = 'Importação Personalizada - Excel'
# o nome do lote vai COLADO (o type_keys não digitava o Ç e o Ã nas caixas do Alterdata)
# o lote (04/12/2026, Vitor: "ao invés de jogar no IMPORTAÇÃO NADS, colocar no lote MOVIMENTO [ANO]"; "marca importar em lote já
# existente"; "não cria outro"): o MOVIMENTO do ano dos lançamentos, que a fila manda (o ano das datas da planilha). Só o já
# existente: sem ele, o robô para e avisa
# os lotes da Vendas no cartão (04/12/2026, Vitor: "em lotes diferentes": "Cielo em CIELO 10/2026 e vendas sem cartão, SAIDAS/2026"):
# o da bandeira por mês e o das saídas por ano. Esses o robô pesquisa primeiro e, sem eles, cria uma vez com o nome pedido (da
# próxima vez a pesquisa acha). O MOVIMENTO nunca é criado
LOTES_QUE_CRIA = re.compile(r'^(CIELO|REDE|GETNET|STONE|PAGBANK) \d{2}/\d{4}$|^SAIDAS/\d{4}$|^SAIDAS SEM CARTAO \d{2}/\d{4}$|^BNB [A-Z]{3} A [A-Z]{3}$|^SICOOB \d{2}/\d{4}$')   # o SICOOB MM/AAAA da FITO (17/12/2026, o dono; só o Sicoob: o Santander, o Itaú e o BB foram revertidos em 15/12). O BNB da 581 (07/12/2026, Vitor: "em um novo lote chamado BNB JAN a OUT")
_PEDIDO = LOTE.strip().upper()
# o CRED LIQUIDAÇÃO do ano (17/12/2026, o dono: o Creditor da FITO; 309 "CRED LIQUIDAÇÃO 2026", 292 "CRED LIQUIDACAO 2026"): só o já
# existente, como o MOVIMENTO (fora do LOTES_QUE_CRIA: o robô pesquisa e usa, nunca cria)
# o lote do banco do mês (21/12/2026, Vitor: "ITAU MM/2026", "BANCO SANTANDER MM/2026"): relançar o recebimento no lote em que o banco está; só o já existente
LOTES_EXISTENTES = re.compile(r'^MOVIMENTO \d{4}$|^CRED LIQUIDA[ÇC][ÃA]O \d{4}$|^(ITAU|SANTANDER|BANCO SANTANDER) \d{2}/\d{4}$')
# o lote da integração Online do Fiscal (18/12/2026, o Vitor: as notas da FITO fora da integração "nos lotes Online"):
# "Int. Online Fiscal - Emp: 00292 - Entradas - 10/2026", só o já existente; vai com o nome como veio (a pesquisa e a conferência
# do nome ignoram maiúsculas e acentos)
LOTE_ONLINE = re.compile(r'^INT\. ONLINE FISCAL - EMP: \d{5} - (ENTRADAS|SA[ÍI]DAS) - \d{2}/\d{4}$')
LOTE_NADS = LOTE.strip() if LOTE_ONLINE.match(_PEDIDO) else _PEDIDO if LOTES_EXISTENTES.match(_PEDIDO) or LOTES_QUE_CRIA.match(_PEDIDO) else 'MOVIMENTO ' + time.strftime('%Y')
PODE_CRIAR = bool(LOTES_QUE_CRIA.match(LOTE_NADS))
d = Desktop(backend='win32')
mensagens = []
CLASSE = 'TfrmImportacaoLotes'   # a janela da importação (trocada pela que abrir de verdade)
BOTOES = ('TButton', 'TBitBtn', 'TcxButton', 'Button')


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    print('CLIQUE: ' + t, flush=True)


def fim(**r):
    r.setdefault('mensagens', mensagens)
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)



def so_contabil(ws):
    """Só as janelas do Contábil (o Fiscal aberto no mesmo servidor tem janelas com as mesmas classes; 16/11/2026)."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_processo
        return [w for w in ws if alterdata_processo.do_contabil(w.handle)]
    except Exception:
        return ws

def todas_as_janelas():
    """As janelas da área de trabalho. Uma janela que fecha no meio da lista (o "Aguarde" que o Contábil abre e fecha ao montar
    o relatório) não derruba o roteiro: lista de novo (02/12/2026, o Balancete da 363: "Handle … is not a vaild window handle")."""
    for _ in range(10):
        try:
            return d.windows()
        except Exception:
            time.sleep(.2)
    return []


def janelas(cls=None):
    r = []
    for w in todas_as_janelas():
        try:
            if w.is_visible() and (cls is None or w.class_name() == cls):
                r.append(w)
        except Exception:
            pass
    return r


def esperar(teste, segundos, intervalo=0.3):
    limite = time.time() + segundos
    while time.time() < limite:
        x = teste()
        if x:
            return x
        time.sleep(intervalo)
    return None


def filhos(w, cls=None, texto=None):
    r = []
    try:
        todos = w.descendants()
    except Exception:   # a janela sumiu no meio
        return r
    for c in todos:
        try:
            if c.is_visible() and (cls is None or c.class_name() == cls) and (texto is None or (c.window_text() or '').strip() == texto):
                r.append(c)
        except Exception:
            pass
    return r


def texto_da_mensagem(w):
    partes = []
    for c in filhos(w):
        try:
            t = (c.window_text() or '').strip()
            if t and c.class_name() not in BOTOES:
                partes.append(t)
        except Exception:
            pass
    return ' '.join(partes)[:400]


def escala_do_monitor(h):
    """A escala do monitor da janela (1 = 100%, 2 = 200%): o Alterdata não informa o DPI certo ao Windows; vale o do monitor."""
    try:
        import ctypes
        from ctypes import wintypes
        mon = ctypes.windll.user32.MonitorFromWindow(h, 2)
        x, y = wintypes.UINT(), wintypes.UINT()
        if ctypes.windll.shcore.GetDpiForMonitor(mon, 0, ctypes.byref(x), ctypes.byref(y)) == 0 and x.value:
            return x.value / 96
    except Exception:
        pass
    return 1


def botoes(w):
    return [(b, (b.window_text() or '').replace('&', '').strip()) for b in filhos(w) if b.class_name() in BOTOES]


def apertar(w, nomes):
    for b, t in botoes(w):
        if t in nomes:
            b.click_input()
            return t
    return None


PID_DO_CONTABIL = 0   # com mais de um Contábil aberto, o do Contábil escolhido (19/11/2026)


def mensagens_abertas():
    """As perguntas e os avisos do Contábil (só os dele: a janela de outro programa no PC não conta; 18/11/2026). Com mais de um
    Contábil aberto, só os do que o robô está usando (19/11/2026)."""
    ms = janelas('TMessageForm') + [w for w in janelas('#32770') if w.window_text() != 'Salvar como']
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import alterdata_processo
        ms = [w for w in ms if alterdata_processo.do_contabil_certo(w.handle)]
        if PID_DO_CONTABIL:
            ms = [w for w in ms if alterdata_processo.pid_da_janela(w.handle) == PID_DO_CONTABIL]
        return ms
    except Exception:
        return ms


ENSAIO = '--ensaio' in sys.argv


def limpar():
    """Fecha a Importação de Lançamentos aberta (Fechar/Cancelar), sem importar nada. No ensaio, nem o OK."""
    for w in mensagens_abertas():
        apertar(w, ('Não', 'Nao', 'No', 'Cancelar') + (() if ENSAIO else ('OK',)))
    for w in [x for x in janelas() if x.class_name() in ('TfrmImportacaoLotes', CLASSE)]:
        if apertar(w, ('Fechar', 'Cancelar')):
            time.sleep(.5)
        try:
            if w.is_visible():   # o clique não pegou (outra janela na frente): fecha pela mensagem de fechar
                w.close()
                time.sleep(.5)
        except Exception:
            pass


# o clique no Concluir já saiu: sem a resposta do Alterdata, a planilha pode ter entrado (a fila pede para conferir o lote)
concluiu = False


def falhar(motivo, respondeu=False):
    # a tela fica onde parou (18/11/2026, Vitor: "nao faca ele fechar tudo e comecar do ponto zero, mas sim deixe onde ele parou,
    # porque ai eu ajudo voces"); o próximo pedido começa limpando o que sobrou
    fim(ok=False, concluiu=concluiu and not respondeu, erro=motivo + ' (a tela ficou onde o robô parou)')


def norm(t):
    import unicodedata
    t = unicodedata.normalize('NFKD', t or '')
    return ' '.join(''.join(ch for ch in t if not unicodedata.combining(ch)).lower().split())


def textos_dos_campos(w):
    r = []
    for c in filhos(w):
        try:
            if c.class_name() in ('TcxTextEdit', 'TcxButtonEdit', 'TcxMaskEdit', 'TcxCustomInnerTextEdit', 'TcxLabel', 'TcxDBTextEdit') and (c.window_text() or '').strip():
                r.append((c, (c.window_text() or '').strip()))
        except Exception:
            pass
    return r


def digitar(campo, valor):
    campo.click_input()
    campo.type_keys('^a{DEL}', pause=0.02)
    # o pywinauto lê + ^ % ~ ( ) { } [ ] como teclas especiais (o ~ do caminho curto do Windows virava Enter)
    seguro = ''.join('{' + ch + '}' if ch in '+^%~(){}[]' else ch for ch in valor)
    campo.type_keys(seguro, pause=0.01, with_spaces=True)


def colar(campo, valor):
    """Escreve pelo Ctrl+V (o acento e o Ç entram certos); a área de transferência volta como estava."""
    import win32clipboard
    import win32con
    antes = None
    try:
        win32clipboard.OpenClipboard()
        try:
            antes = win32clipboard.GetClipboardData(win32con.CF_UNICODETEXT)
        except Exception:
            antes = None
        win32clipboard.EmptyClipboard()
        win32clipboard.SetClipboardText(valor, win32con.CF_UNICODETEXT)
    finally:
        win32clipboard.CloseClipboard()
    campo.click_input()
    campo.type_keys('^a{DEL}', pause=0.02)
    campo.type_keys('^v', pause=0.05)
    time.sleep(.3)
    try:
        win32clipboard.OpenClipboard()
        win32clipboard.EmptyClipboard()
        if antes is not None:
            win32clipboard.SetClipboardText(antes, win32con.CF_UNICODETEXT)
    except Exception:
        pass
    finally:
        try:
            win32clipboard.CloseClipboard()
        except Exception:
            pass


def so_numeros(s):
    n = ''.join(ch for ch in (s or '') if ch.isdigit())
    return int(n) if n else 0


def escrever_conferido(campo, valor, certo, oque):
    """Digita e confere; se o texto não entrou (18/12/2026, a 429: a empresa não apareceu, o digitar perdeu as teclas), cola e, por
    fim, escreve direto na caixa (WM_SETTEXT)."""
    for jeito in ('digitar', 'colar', 'direto'):
        try:
            if jeito == 'digitar':
                digitar(campo, valor)
            elif jeito == 'colar':
                colar(campo, valor)
            else:
                import win32gui
                import win32con
                dentro = []
                win32gui.EnumChildWindows(campo.handle, lambda c, _: dentro.append(c), None)
                for hw in [campo.handle] + dentro:
                    win32gui.SendMessage(hw, win32con.WM_SETTEXT, 0, valor)
                campo.type_keys('{END}', pause=0.02)
        except Exception as e:
            print('DIAG: ' + oque + ' pelo jeito ' + jeito + ' deu erro: ' + str(e)[:120], flush=True)
        time.sleep(.4)
        try:
            if certo(campo.window_text() or ''):
                if jeito != 'digitar':
                    print('DIAG: ' + oque + ' entrou pelo jeito ' + jeito, flush=True)
                return True
        except Exception:
            pass
        print('DIAG: ' + oque + ' não entrou pelo jeito ' + jeito, flush=True)
    return False


def arquivo_certo(arq):
    try:
        return os.path.normcase((arq.window_text() or '').strip()) == os.path.normcase(PLANILHA)
    except Exception:
        return False


def por_o_arquivo(imp, arq):
    """O caminho da planilha no campo Arquivo (18/12/2026, a 429: três importações seguidas pararam com o campo em "C:\\" ou vazio,
    o digitar perdeu as teclas). Três jeitos, conferindo depois de cada um: digitar, colar (Ctrl+V) e o texto direto na caixa
    (WM_SETTEXT). O campo é procurado de novo a cada vez (o Contábil pode ter refeito os campos depois do lote)."""
    for jeito in ('digitar', 'colar', 'direto'):
        try:
            edits = sorted(filhos(imp, 'TcxButtonEdit'), key=lambda c: c.rectangle().top)
            if len(edits) >= 2:
                arq = edits[1]
        except Exception:
            pass
        clique('caminho da planilha (' + jeito + ')')
        try:
            if jeito == 'digitar':
                digitar(arq, PLANILHA)
            elif jeito == 'colar':
                colar(arq, PLANILHA)
            else:
                import win32gui
                import win32con
                alvo = arq.handle
                dentro = []
                win32gui.EnumChildWindows(alvo, lambda c, _: dentro.append(c), None)
                for hw in [alvo] + dentro:
                    win32gui.SendMessage(hw, win32con.WM_SETTEXT, 0, PLANILHA)
                arq.type_keys('{END}', pause=0.02)
        except Exception as e:
            print('DIAG: o arquivo pelo jeito ' + jeito + ' deu erro: ' + str(e)[:120], flush=True)
        time.sleep(.5)
        if arquivo_certo(arq):
            if jeito != 'digitar':
                print('DIAG: o arquivo entrou pelo jeito ' + jeito, flush=True)
            return arq
        print('DIAG: o arquivo não entrou pelo jeito ' + jeito + ' (ficou "' + (arq.window_text() or '') + '")', flush=True)
    return arq



def com_tela(motivo, nome):
    """O erro de janela que não abriu leva a tela junto (tamanho, janelas à mostra, foto): alterdata_tela.py (09/11/2026)."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_tela
        return alterdata_tela.resumo_do_erro(motivo, nome)
    except Exception:
        return motivo


def escolher_layout(imp, lay, tentativa):
    """O layout pela lupa do campo (Vitor, 02/12/2026: "na lupa que dá pra selecionar"; o botão ao lado do campo é o lápis, que
    abre o cadastro dos Leiautes): a lupa é o botão dentro do próprio campo e abre a lista com a pesquisa. A pesquisa filtra no
    Enter; o duplo clique na linha escolhe ("seleciona dando double click")."""
    from pywinauto import keyboard
    rl = lay.rectangle()
    pop = janelas('TcxPopupEditPopupWindow')
    if not pop:
        # a janela da importação na frente antes da lupa (07/12/2026: a lista fechou sozinha no meio e a 2ª lupa não abriu)
        try:
            import alterdata_processo
            alterdata_processo.trazer_para_frente(imp.handle)
        except Exception:
            pass
        time.sleep(.3 if tentativa == 1 else 1)
        clique('lupa do layout' + (' (de novo)' if tentativa > 1 else ''))
        mouse.click(coords=(rl.right - 12, (rl.top + rl.bottom) // 2))
        pop = esperar(lambda: janelas('TcxPopupEditPopupWindow'), 5)
    if not pop:
        print('DIAG: a lista da lupa do layout não abriu (tentativa ' + str(tentativa) + ')', flush=True)
        return
    pop = pop[0]
    time.sleep(.3)
    busca = filhos(pop, 'TcxCustomInnerTextEdit')
    grade = filhos(pop, 'TcxGridSite')
    if not grade:
        print('DIAG: a lista da lupa sem a grade', flush=True)
        return
    if busca:
        rb = busca[0].rectangle()
        clique('pesquisa da lupa: Personalizada - Excel')
        mouse.click(coords=((rb.left + rb.right) // 2, (rb.top + rb.bottom) // 2))
        time.sleep(.2)
        if not janelas('TcxPopupEditPopupWindow'):   # fechou com o clique: não digita em outra janela
            print('DIAG: a lista da lupa fechou no clique da pesquisa (tentativa ' + str(tentativa) + ', pesquisa em ' + str((rb.left, rb.top, rb.right, rb.bottom)) + ')', flush=True)
            return
        # limpa pelo Backspace (o Ctrl+A não seleciona nessa caixa: a 2ª pesquisa virava "ExcelPersonalizada") e pesquisa o nome
        # sem o acento ("Excel" só trazia o "excel teste" na frente)
        keyboard.send_keys('{END}' + '{BACKSPACE 40}', pause=0.01)
        keyboard.send_keys('Personalizada - Excel', pause=0.02, with_spaces=True)
        keyboard.send_keys('{ENTER}', pause=0.05)   # filtra no Enter
        time.sleep(.6)
        try:
            print('DIAG: a pesquisa da lupa ficou "' + (busca[0].window_text() or '') + '"', flush=True)
        except Exception:
            pass
        if not janelas('TcxPopupEditPopupWindow'):
            print('DIAG: layout na tela depois do Enter "' + (lay.window_text() or '') + '"', flush=True)
            return
    rg = grade[0].rectangle()
    print('DIAG: a grade da lupa ' + str(rg.width()) + 'x' + str(rg.height()) + ' em ' + str(rg.left) + ',' + str(rg.top), flush=True)
    # o duplo clique na 1ª linha (a altura dela depende do cabeçalho): começa onde ela costuma estar e tenta as outras alturas
    for y in (28, 44, 12, 60):
        clique('duplo clique na linha (' + str(y) + ' pontos abaixo do topo da grade)')
        mouse.double_click(coords=(rg.left + 150, rg.top + y))
        time.sleep(.6)
        if not janelas('TcxPopupEditPopupWindow') or (lay.window_text() or '').strip() == LAYOUT:
            print('DIAG: o duplo clique pegou a ' + str(y) + ' pontos do topo da grade', flush=True)
            break
    print('DIAG: layout na tela depois da tentativa ' + str(tentativa) + ' "' + (lay.window_text() or '') + '"', flush=True)


def preparar_tela():
    """A tela acesa enquanto o roteiro roda (sem trocar a resolução): alterdata_tela.py (09/11/2026)."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_tela
        t = alterdata_tela.preparar_tela()
    except Exception as e:
        t = 'não preparei a tela: ' + type(e).__name__ + ': ' + str(e)[:120]
    if t:
        print('TELA: ' + t, flush=True)

try:
    if not os.path.isfile(PLANILHA):
        fim(ok=False, erro='a planilha não está em ' + PLANILHA)
    if so_contabil([w for w in janelas() if w.class_name().startswith('TfrmLogin')]):
        fim(ok=False, erro='o Alterdata Contábil está na tela de login')
    principais = so_contabil(janelas('TfrmPrincipal'))
    if not principais:
        fim(ok=False, erro='o Alterdata Contábil não está aberto')
    if len(principais) > 1:
        # mais de um Contábil aberto (Vitor, 19/11/2026: "se tiver mais de um contabil aberto, ele escolher qualquer um e usar,
        # fechar as janelas abertas e executar a acao"): usa o que não está travado por uma janela; as janelas abertas fecham
        # no limpar/liberar de sempre
        import win32gui
        principais.sort(key=lambda w: 0 if win32gui.IsWindowEnabled(w.handle) else 1)
        print('TELA: ' + str(len(principais)) + ' Contábil abertos: usei um deles', flush=True)
    principal = principais[0]
    if len(principais) > 1:
        try:
            import alterdata_processo
            PID_DO_CONTABIL = alterdata_processo.pid_da_janela(principal.handle)
        except Exception:
            pass
    limpar()
    preparar_tela()
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_faixa
        fechadas = alterdata_faixa.liberar(principal)
        if fechadas:
            print('TELA: o Contábil estava travado por ' + ', '.join(fechadas) + ' (janela na frente da principal): fechei', flush=True)
    except Exception as e:
        print('TELA: não liberei o Contábil: ' + str(e)[:200], flush=True)
        if 'alterdata_faixa' not in sys.modules:
            fim(ok=False, erro='não carreguei o alterdata_faixa.py: ' + str(e)[:200])
    import win32gui
    import alterdata_processo as _proc

    def para_frente(w):
        # o set_focus do pywinauto levanta erro quando o Windows recusa (09/12/2026, com o WPHD perguntando na frente: "(2,
        # 'SetForegroundWindow', 'O sistema não pode encontrar o arquivo especificado.')" e o roteiro parava sem dizer o porquê)
        try:
            w.set_focus()
        except Exception:
            _proc.trazer_para_frente(w.handle)
    para_frente(principal)
    if not principal.is_maximized():
        principal.maximize()
    time.sleep(.3)
    if win32gui.GetForegroundWindow() != principal.handle:
        para_frente(principal)
        time.sleep(.3)
    if win32gui.GetForegroundWindow() != principal.handle:
        frente = win32gui.GetForegroundWindow()
        fim(ok=False, erro='o Contábil não veio para a frente (na frente: ' + (win32gui.GetClassName(frente) if frente else '?') + ' "' + (win32gui.GetWindowText(frente) or '')[:40] + '"); não cliquei em nada')

    # ── aba Lançamentos → Importação financeira, pelo nome (09/11/2026: pela posição medida no PC, no console de 1024x768
    # do servidor o clique caía noutro botão)
    passo('abrindo Lançamentos → Importação financeira')
    antes_de_abrir = {w.handle for w in janelas()}
    def a_janela_nova():
        return [w for w in janelas('TfrmImportacaoLotes') if w.handle not in antes_de_abrir]
    try:
        clique('aba Lançamentos')
        alterdata_faixa.aba(principal, 'Lançamentos')
        clique('Importação financeira (texto ou planilha)')
        alterdata_faixa.botao(principal, 'Importação financeira (texto ou planilha)', pedacos=('importa', 'financ'))
    except alterdata_faixa.Falha as e:
        falhar(com_tela(str(e), 'importar-faixa'))
    imp = esperar(a_janela_nova, 8)
    if not imp:
        imp = esperar(a_janela_nova, 15)
    if not imp:
        falhar(com_tela('a janela da Importação financeira não abriu', 'importar-nao-abriu'))
    print('DIAG: janela ' + imp[0].class_name() + ' "' + (imp[0].window_text() or '') + '"', flush=True)
    CLASSE = imp[0].class_name()
    imp = imp[0]
    para_frente(imp)
    time.sleep(.4)

    # ── se a janela pedir o sistema: Importação texto ou planilha (Personalizado) → Avançar
    op = [c for c in filhos(imp, 'TcxCustomRadioGroupButton') if (c.window_text() or '').replace('&', '').startswith('Importação texto ou planilha')]
    if op:
        clique('Importação texto ou planilha')
        op[0].click_input()
        time.sleep(.3)
        av = [b for b, t in botoes(imp) if t == 'Avançar >']
        if not av:
            falhar('não achei o Avançar')
        clique('Avançar')
        av[0].click_input()
        time.sleep(.6)
    if not esperar(lambda: filhos(imp, 'TcxLabel', 'Descrição do lote'), 10):
        falhar('a tela com a empresa, o lote e a planilha não apareceu')
    time.sleep(.3)

    # ── a empresa (o campo pequeno de cima; o nome aparece ao lado)
    passo('empresa ' + CODIGO)
    edits = sorted(filhos(imp, 'TcxButtonEdit'), key=lambda c: c.rectangle().top)
    if len(edits) < 2:
        falhar('não achei os campos Empresa e Arquivo')
    emp, arq = edits[0], edits[1]
    clique('campo Empresa: ' + str(int(CODIGO)))
    escrever_conferido(emp, str(int(CODIGO)), lambda t: so_numeros(t) == int(CODIGO), 'empresa')
    emp.type_keys('{TAB}', pause=0.05)
    time.sleep(.8)
    for w in mensagens_abertas():
        falhar('o Alterdata mostrou uma mensagem ao escolher a empresa ' + CODIGO + ': ' + texto_da_mensagem(w))
    ret = emp.rectangle()
    nomes = [c for c in filhos(imp, 'TcxTextEdit') if abs(c.rectangle().top - ret.top) < 6 and c.rectangle().left > ret.right]
    nome_emp = (nomes[0].window_text() or '').strip() if nomes else ''
    if not nome_emp:
        falhar('a empresa ' + CODIGO + ' não apareceu na tela (código inexistente?)')
    if so_numeros(emp.window_text()) != int(CODIGO):
        falhar('o código na tela (' + emp.window_text() + ') não é o ' + CODIGO)

    # ── o lote: MOVIMENTO [ano] só o já existente (04/12/2026; sem ele, para); o da bandeira e o das saídas, pesquisa e, sem ele, cria
    passo('lote "' + LOTE_NADS + '"')
    if LOTE.strip() and norm(LOTE) != norm(LOTE_NADS):
        print('DIAG: o pedido trouxe o lote "' + LOTE + '"; uso "' + LOTE_NADS + '"', flush=True)
    if not filhos(imp, 'TcxRadioButton', 'Importar em Lote já existente'):
        falhar('não achei "Importar em Lote já existente"')
    lote_ok = False
    existente = filhos(imp, 'TcxRadioButton', 'Importar em Lote já existente')
    if existente:
        clique('Importar em Lote já existente')
        existente[0].click_input()
        time.sleep(.4)
        # a lupa do lote: o TcxButton sem texto mais perto de onde o Vitor clicou (239,147 na janela)
        ri = imp.rectangle()
        # o lugar foi medido com a tela a 100%; o PC do Vitor está a 200% (04/12/2026: a lupa em 472,276 ficava "longe" de 239,147,
        # o robô não clicava e caía no Criar novo Lote, um lote novo a cada importação): a escala do monitor
        k = escala_do_monitor(imp.handle)
        alvo = (ri.left + int(239 * k), ri.top + int(147 * k))
        lupas = [b for b in filhos(imp, 'TcxButton') if not (b.window_text() or '').strip()]
        def distancia(b):
            r = b.rectangle()
            return abs((r.left + r.right) // 2 - alvo[0]) + abs((r.top + r.bottom) // 2 - alvo[1])
        lupas.sort(key=distancia)
        print('DIAG: lupas do lote ' + str([(b.rectangle().left - ri.left, b.rectangle().top - ri.top) for b in lupas[:4]]), flush=True)
        if lupas and distancia(lupas[0]) < 80 * k:
            antes_pesq = {w.handle for w in janelas('TPesquisaGeralView')}
            clique('lupa do lote')
            lupas[0].click_input()
            pesq = esperar(lambda: [w for w in janelas('TPesquisaGeralView') if w.handle not in antes_pesq], 8)
            if pesq:
                pesq = pesq[0]
                busca = filhos(pesq, 'TcxCustomInnerTextEdit')
                if busca:
                    clique('pesquisa do lote: ' + LOTE_NADS)
                    colar(busca[0], LOTE_NADS)
                    try:
                        busca[0].type_keys('{ENTER}')   # pesquisa no Enter, como a pesquisa do lançamento novo
                        time.sleep(1.5)
                        print('DIAG: a pesquisa do lote ficou "' + (busca[0].window_text() or '') + '"', flush=True)
                    except Exception:   # a pesquisa fechou no Enter (escolheu a linha): o nome do lote é conferido depois
                        pass
                grade = sorted(filhos(pesq, 'TcxGridSite'), key=lambda c: c.rectangle().top)
                sel = [b for b, t in botoes(pesq) if t == 'Selecionar']
                # o duplo clique na linha escolhe o lote (07/12/2026, Vitor: "tem que dar duplo clique depois de pesquisar": o clique e
                # o Selecionar deixavam a pesquisa aberta); a altura da 1ª linha depende do cabeçalho. O nome é conferido depois
                def aberta():
                    try:
                        return pesq.is_visible()
                    except Exception:
                        return False
                if grade and aberta():
                    rg = grade[0].rectangle()
                    print('DIAG: a grade da pesquisa do lote ' + str(rg.width()) + 'x' + str(rg.height()) + ' em ' + str(rg.left) + ',' + str(rg.top), flush=True)
                    for y in (30, 42, 54):
                        clique('duplo clique na 1ª linha da pesquisa (' + str(y) + ')')
                        mouse.double_click(coords=(rg.left + int(120 * k), rg.top + int(y * k)))
                        time.sleep(1)
                        if not aberta():
                            print('DIAG: o duplo clique escolheu o lote (' + str(y) + ' pontos do topo da grade)', flush=True)
                            break
                        if mensagens_abertas():
                            break
                    if sel and aberta() and not mensagens_abertas():
                        clique('Selecionar')
                        sel[0].click_input()
                        time.sleep(1)
                for w in mensagens_abertas():   # "nenhum registro selecionado" e afins: lê e fecha
                    print('DIAG: mensagem na pesquisa do lote "' + texto_da_mensagem(w) + '"', flush=True)
                    apertar(w, ('OK', 'Ok', 'Fechar'))
                    time.sleep(.4)
                if aberta():   # não selecionou (o lote não existe): fecha a pesquisa
                    if not PODE_CRIAR:
                        print('DIAG: ' + com_tela('a pesquisa do lote na tela', 'lote'), flush=True)
                    print('DIAG: a pesquisa do lote ficou aberta: o lote não existe', flush=True)
                    if not apertar(pesq, ('Fechar', 'Cancelar', 'Sair')):
                        pesq.type_keys('{ESC}')
                    time.sleep(.6)
            else:
                print('DIAG: a pesquisa do lote não abriu', flush=True)
        campos = textos_dos_campos(imp)
        print('DIAG: campos depois da pesquisa ' + str([t for _, t in campos][:20]), flush=True)
        lote_ok = any(norm(t) == norm(LOTE_NADS) for _, t in campos)
    if not lote_ok and not PODE_CRIAR:
        # nunca cria outro (04/12/2026, Vitor: "não cria outro"): sem o lote do ano no Alterdata, para e avisa
        falhar('não achei o lote "' + LOTE_NADS + '" no Alterdata (Importar em Lote já existente); não criei outro')
    if lote_ok:
        print('DIAG: o lote "' + LOTE_NADS + '" já existia: selecionado', flush=True)
    else:
        # o lote da bandeira ou das saídas que ainda não existe: Criar novo Lote com o nome pedido (a pesquisa achou nada)
        novo = filhos(imp, 'TcxRadioButton', 'Criar novo Lote')
        if not novo:
            falhar('não achei "Criar novo Lote"')
        clique('Criar novo Lote')
        novo[0].click_input()
        time.sleep(.4)
        rot = filhos(imp, 'TcxLabel', 'Descrição do lote')
        if not rot:
            falhar('não achei o campo Descrição do lote')
        rr = rot[0].rectangle()
        desc = [c for c in filhos(imp, 'TcxTextEdit') if 0 <= c.rectangle().top - rr.bottom < 30 * escala_do_monitor(imp.handle)]
        if not desc:
            falhar('não achei o campo Descrição do lote')
        desc = desc[0]
        clique('descrição do lote')
        colar(desc, LOTE_NADS)
        time.sleep(.3)
        lote_ok = norm(desc.window_text()) == norm(LOTE_NADS)
        if not lote_ok:
            falhar('a descrição do lote na tela ficou "' + (desc.window_text() or '') + '", não "' + LOTE_NADS + '"')
        print('DIAG: o lote "' + LOTE_NADS + '" não existia: criado com esse nome', flush=True)

    # ── o arquivo
    passo('planilha')
    arq = por_o_arquivo(imp, arq)

    # ── o layout (a lista com pesquisa; a 1ª linha depois de pesquisar é o nome exato). Vitor, 02/12/2026: com o "LAYOUT
    # MISTER" escolhido na tela (o Alterdata lembra o último), o robô tinha de abrir a lista e travava ali, com um erro sem
    # texto. Agora pela lupa do campo e o duplo clique na pesquisa (o caminho do Vitor), duas tentativas e o que a tela
    # mostrou no DIAG.
    passo('layout ' + LAYOUT)
    lay = filhos(imp, 'TcxPopupEdit')
    if not lay:
        falhar('não achei o campo Layout de importação')
    lay = lay[0]
    print('DIAG: layout na tela antes "' + (lay.window_text() or '') + '"', flush=True)
    for tentativa in (1, 2, 3, 4):
        if (lay.window_text() or '').strip() == LAYOUT:
            break
        escolher_layout(imp, lay, tentativa)
    if (lay.window_text() or '').strip() != LAYOUT:
        motivo = com_tela('não consegui escolher o layout "' + LAYOUT + '": na tela ficou "' + (lay.window_text() or '') + '"', 'layout')   # a foto antes de fechar a lista
        for w in janelas('TcxPopupEditPopupWindow'):   # a lista que ficou aberta: fecha (o campo continua como estava)
            try:
                w.type_keys('{ESC}')
            except Exception:
                pass
        falhar(motivo)

    # ── tudo conferido antes do Concluir; o arquivo que se perdeu depois do layout volta uma vez
    if not arquivo_certo(arq):
        print('DIAG: depois do layout o arquivo ficou "' + (arq.window_text() or '') + '": ponho de novo', flush=True)
        arq = por_o_arquivo(imp, arq)
    confere = {
        'empresa': so_numeros(emp.window_text()) == int(CODIGO),
        'lote': lote_ok,
        'arquivo': os.path.normcase((arq.window_text() or '').strip()) == os.path.normcase(PLANILHA),
        'layout': (lay.window_text() or '').strip() == LAYOUT,
    }
    errados = [k for k, v in confere.items() if not v]
    if errados:
        falhar('a tela não ficou como devia (' + ', '.join(errados) + '); não cliquei em Concluir · na tela: empresa "'
               + (emp.window_text() or '') + '", lote "' + LOTE_NADS + ('' if lote_ok else ' (não conferido)') + '", arquivo "' + (arq.window_text() or '')
               + '", layout "' + (lay.window_text() or '') + '"')
    for w in mensagens_abertas():
        falhar('apareceu uma mensagem antes do Concluir: ' + texto_da_mensagem(w))
    if ENSAIO:   # tudo preenchido e conferido, sem Concluir (para testar o caminho): a foto e fecha pelo Fechar/Cancelar
        foto = ''
        try:
            import alterdata_tela
            pasta_fotos = os.environ.get('ALTERDATA_TELA', '')
            foto = alterdata_tela.foto(pasta_fotos, 'importar-ensaio')[0] if pasta_fotos else ''
        except Exception:
            pass
        limpar()
        aberta = bool(janelas(CLASSE))
        fim(ok=not aberta, ensaio=True, empresa=nome_emp, foto=foto, fechou=not aberta,
            **({} if not aberta else {'erro': 'a janela da importação não fechou depois do ensaio'}))

    passo('importando no Alterdata')
    conc = [b for b, t in botoes(imp) if t == 'Concluir']
    if not conc:
        falhar('não achei o Concluir')
    antes = {w.handle for w in todas_as_janelas()}
    # a janela da importação na frente antes do clique (04/12/2026, Vitor: "pra importar precisa clicar em concluir lá no
    # Alterdata, ensina o robô": o clique não pegou e o robô ficou 5 min esperando o resultado)
    try:
        import alterdata_processo
        alterdata_processo.trazer_para_frente(imp.handle)
        time.sleep(.4)
    except Exception:
        pass
    clique('Concluir (o Alterdata importa a planilha)')
    concluiu = True
    conc[0].click_input()
    concluido_em = time.time()
    recliques = 0

    def alterdata_ocupado():
        # importando (a janela não responde em 2 s): não é para clicar de novo, senão importa duas vezes
        try:
            import ctypes
            from ctypes import wintypes
            if ctypes.windll.user32.IsHungAppWindow(imp.handle):
                return True
            r = wintypes.DWORD()
            ok = ctypes.windll.user32.SendMessageTimeoutW(imp.handle, 0, 0, 0, 0x0002, 2000, ctypes.byref(r))
            return not ok
        except Exception:
            return True

    def concluir_ainda_na_tela():
        if alterdata_ocupado():
            return []
        try:
            return [b for b, t in botoes(imp) if t == 'Concluir' and b.is_visible() and b.is_enabled()]
        except Exception:
            return []

    # ── o que o Alterdata responde (06/11/2026, visto na 292): a própria janela vira "Resultado da operação", um texto com
    # o que aconteceu (ex.: "Linhas do arquivo que apresentaram lançamentos com data menor ou igual a data de trava
    # contábil: 5. Não teve importação de lançamentos." e o Início/Fim). Mensagem com OK no meio é lida e fechada; pergunta
    # (Sim/Não) é Não e para.
    def resultado():
        for c in filhos(imp):
            try:   # a peça que some no meio (a janela do Alterdata se refazendo, 18/11/2026) não para o roteiro
                t = (c.window_text() or '').strip()
            except Exception:
                continue
            if 'Início:' in t and 'Fim:' in t:
                return t
        return ''
    limite = time.time() + 300
    texto = ''
    while time.time() < limite:
        time.sleep(.5)
        for w in mensagens_abertas():
            try:   # a mensagem que fechou sozinha enquanto era lida (18/11/2026: "Handle … is not a valid window handle")
                txt = texto_da_mensagem(w)
                nomes_b = [t for _, t in botoes(w)]
                if not w.is_visible():
                    continue
            except Exception:
                continue
            # qualquer mensagem no meio (18/11/2026): vira o erro do pedido, com o texto, e fica aberta na tela para o Vitor ver
            mensagens.append(txt)
            print('DIAG: mensagem "' + txt + '" ' + str(nomes_b), flush=True)
            falhar('o Alterdata mostrou: "' + txt + '"' + (' (pergunta ' + '/'.join(nomes_b) + ')' if nomes_b else ''), respondeu=True)
        try:
            texto = resultado()
        except Exception:
            texto = ''
        if texto:
            break
        if not janelas(CLASSE):
            falhar('a janela da importação fechou sem mostrar o resultado')
        # o Concluir que não pegou: 8 s sem resultado e o botão ainda lá, de novo (a janela na frente; a 2ª vez pelo próprio botão)
        if recliques < 2 and time.time() - concluido_em > 8:
            ainda = concluir_ainda_na_tela()
            if ainda:
                recliques += 1
                print('DIAG: o Concluir não pegou em 8 s; clico de novo (' + str(recliques) + ')', flush=True)
                try:
                    import alterdata_processo
                    alterdata_processo.trazer_para_frente(imp.handle)
                    time.sleep(.4)
                except Exception:
                    pass
                clique('Concluir de novo (' + str(recliques) + ')')
                try:
                    if recliques == 1:
                        ainda[0].click_input()
                    else:
                        ainda[0].click()
                except Exception as e:
                    print('DIAG: o Concluir de novo deu ' + type(e).__name__, flush=True)
                concluido_em = time.time()
    if not texto:
        falhar('a importação não terminou em 5 min')
    linhas = [l.strip() for l in texto.splitlines() if l.strip()]
    print('DIAG: resultado ' + ' | '.join(linhas), flush=True)
    mensagens.extend(l for l in linhas if not l.startswith(('Início:', 'Fim:')))
    limpar()
    if any('não teve importação' in l.lower() or 'nao teve importacao' in l.lower() for l in linhas):
        fim(ok=False, concluiu=False, erro='o Alterdata não importou: ' + ' '.join(l for l in linhas if not l.startswith(('Início:', 'Fim:')))[:300])
    fim(ok=True, empresa=nome_emp)
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + (type(e).__name__ + (': ' + str(e) if str(e) else ''))[:200])
