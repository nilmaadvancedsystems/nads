# O backup de um lote do Alterdata Contábil pelo robô (17/12/2026, o Vitor ensinou no Gravador: "COMO FAZER BACKUP DE LOTES NO
# ALTERDATA"): aba Lançamentos → Exportar lançamentos → a empresa → "Exportação WCont" → Avançar → o lote (a pesquisa) → o período
# → Avançar → a pasta (Local) e o nome do arquivo → Concluir. Usa o Contábil JÁ ABERTO E LOGADO (nunca digita login nem senha).
#
# O período é SEMPRE o ano todo, 01/01 a 31/12 (Vitor: "coloca o ano todo, mesmo que seja apenas o 11/2026, coloca jan a dez").
# A pasta de backup nunca é excluída nem limpa e o arquivo nunca é sobrescrito (Vitor, 17/12/2026): o nome vem sempre novo (o roteiro
# para se o arquivo já existe) e este roteiro nunca apaga nada.
#
# Uso: python alterdata_backup_lote.py <código> <lote> <ano> <pasta> <nome do arquivo sem .txt> [--ensaio]
# --ensaio: preenche tudo e confere, mas não clica em Concluir (cancela).
# Escreve PASSO: … / CLIQUE: … e, no fim, RESULTADO: {"ok":true,"arquivo":"…","tamanho":n} ou {"ok":false,"erro":"…"}.
import json, os, re, sys, time

from pywinauto import Desktop, mouse

sys.stdout.reconfigure(encoding='utf-8')
CODIGO, LOTE, ANO, PASTA, NOME = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
ENSAIO = '--ensaio' in sys.argv
CLASSE = 'TfrmExportacaoMovimento'
BOTOES = ('TButton', 'TBitBtn', 'TcxButton', 'Button')
ARQUIVO = os.path.join(PASTA, NOME + '.txt')
d = Desktop(backend='win32')
mensagens = []


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    print('CLIQUE: ' + t, flush=True)


def fim(**r):
    r.setdefault('mensagens', mensagens)
    print('RESULTADO: ' + json.dumps(r, ensure_ascii=False), flush=True)
    sys.exit(0 if r.get('ok') else 1)


def so_contabil(ws):
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_processo
        return [w for w in ws if alterdata_processo.do_contabil(w.handle)]
    except Exception:
        return ws


def todas_as_janelas():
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
    except Exception:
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


def botoes(w):
    return [(b, (b.window_text() or '').replace('&', '').strip()) for b in filhos(w) if b.class_name() in BOTOES]


def apertar(w, nomes):
    for b, t in botoes(w):
        if t in nomes:
            b.click_input()
            return t
    return None


def escala_do_monitor(h):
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


def mensagens_abertas():
    ms = janelas('TMessageForm') + [w for w in janelas('#32770') if w.window_text() not in ('Salvar como', 'Selecionar pasta')]
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import alterdata_processo
        return [w for w in ms if alterdata_processo.do_contabil_certo(w.handle)]
    except Exception:
        return ms


def limpar():
    """Fecha o que sobrou aberto (Cancelar / Não), sem exportar nada."""
    for w in mensagens_abertas():
        apertar(w, ('Não', 'Nao', 'No', 'Cancelar'))
    for w in janelas('TPesquisaGeralView'):
        if not apertar(w, ('Fechar', 'Cancelar', 'Sair')):
            try:
                w.type_keys('{ESC}')
            except Exception:
                pass
        time.sleep(.4)
    for w in janelas(CLASSE):
        try:
            import alterdata_processo
            alterdata_processo.trazer_para_frente(w.handle)
            time.sleep(.3)
        except Exception:
            pass
        for nome_b in (('Cancelar',), ('Fechar',), ('Cancelar', 'Fechar')):
            t = apertar(w, nome_b)
            time.sleep(1)
            print('DIAG: limpar: cliquei em ' + str(t) + '; a janela ' + ('continua aberta' if janelas(CLASSE) else 'fechou'), flush=True)
            if not janelas(CLASSE):
                break
            try:
                alterdata_processo.trazer_para_frente(w.handle)
            except Exception:
                pass
        if janelas(CLASSE):
            try:
                w.close()   # o X da janela (a mensagem de fechar)
                time.sleep(1)
            except Exception:
                pass
        for m in mensagens_abertas():   # a pergunta de cancelar: lida e anotada, a resposta é Não (o roteiro nunca responde Sim sozinho)
            nomes_m = [x for _, x in botoes(m)]
            print('DIAG: limpar: mensagem "' + texto_da_mensagem(m) + '" ' + str(nomes_m), flush=True)
            apertar(m, ('Não', 'Nao', 'No'))


def com_tela(motivo, nome):
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import alterdata_tela
        return alterdata_tela.resumo_do_erro(motivo, nome)
    except Exception:
        return motivo


def falhar(motivo):
    # a tela fica onde parou (Vitor, 18/11/2026: "deixe onde ele parou, porque ai eu ajudo voces")
    fim(ok=False, erro=motivo + ' (a tela ficou onde o robô parou)')


def norm(t):
    import unicodedata
    t = unicodedata.normalize('NFKD', t or '')
    return ' '.join(''.join(ch for ch in t if not unicodedata.combining(ch)).lower().split())


def so_numeros(s):
    return ''.join(ch for ch in (s or '') if ch.isdigit())


def seguro(valor):
    # o pywinauto lê + ^ % ~ ( ) { } [ ] como teclas especiais
    return ''.join('{' + ch + '}' if ch in '+^%~(){}[]' else ch for ch in valor)


def digitar(campo, valor):
    campo.click_input()
    campo.type_keys('^a{DEL}', pause=0.02)
    campo.type_keys(seguro(valor), pause=0.01, with_spaces=True)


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


def escrever(campo, valor):
    """Campo de texto comum (TEdit): o Ctrl+A dele não seleciona tudo; escreve direto (WM_SETTEXT) e, se não pegar, seleciona com Home/Shift+End."""
    try:
        campo.set_edit_text(valor)
        time.sleep(.3)
        if norm(campo.window_text()) == norm(valor):
            return True
    except Exception:
        pass
    campo.click_input()
    campo.type_keys('{HOME}+{END}{DEL}', pause=0.03)
    campo.type_keys(seguro(valor), pause=0.01, with_spaces=True)
    time.sleep(.3)
    return norm(campo.window_text()) == norm(valor)


def avancar(jan):
    b = [b for b, t in botoes(jan) if t.startswith('Avançar')]
    if not b:
        falhar(com_tela('não achei o Avançar', 'backup-avancar'))
    clique('Avançar >')
    b[0].click_input()
    time.sleep(.8)
    for w in mensagens_abertas():
        falhar('o Alterdata mostrou uma mensagem no Avançar: ' + texto_da_mensagem(w))


try:
    if not re.match(r'^\d{4}$', ANO):
        fim(ok=False, erro='ano inválido: ' + ANO)
    if os.path.exists(ARQUIVO):
        fim(ok=False, erro='o arquivo ' + ARQUIVO + ' já existe; o backup nunca sobrescreve (peça de novo: o nome muda)')
    if not os.path.isdir(PASTA):
        fim(ok=False, erro='a pasta de backup não existe: ' + PASTA)
    if so_contabil([w for w in janelas() if w.class_name().startswith('TfrmLogin')]):
        fim(ok=False, erro='o Alterdata Contábil está na tela de login')
    principais = so_contabil(janelas('TfrmPrincipal'))
    if not principais:
        fim(ok=False, erro='o Alterdata Contábil não está aberto')
    if len(principais) > 1:
        import win32gui
        principais.sort(key=lambda w: 0 if win32gui.IsWindowEnabled(w.handle) else 1)
    principal = principais[0]
    limpar()
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import alterdata_tela
        t = alterdata_tela.preparar_tela()
        if t:
            print('TELA: ' + t, flush=True)
    except Exception as e:
        print('TELA: não preparei a tela: ' + str(e)[:120], flush=True)
    import alterdata_faixa
    import alterdata_processo as _proc
    import win32gui
    try:
        fechadas = alterdata_faixa.liberar(principal)
        if fechadas:
            print('TELA: o Contábil estava travado por ' + ', '.join(fechadas) + ': fechei', flush=True)
    except Exception as e:
        print('TELA: não liberei o Contábil: ' + str(e)[:200], flush=True)

    def para_frente(w):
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

    # ── aba Lançamentos → Exportar lançamentos
    passo('abrindo Lançamentos → Exportar lançamentos')
    antes_de_abrir = {w.handle for w in janelas()}

    def a_janela_nova():
        return [w for w in janelas(CLASSE) if w.handle not in antes_de_abrir]
    try:
        clique('aba Lançamentos')
        alterdata_faixa.aba(principal, 'Lançamentos')
        clique('Exportar lançamentos')
        alterdata_faixa.botao(principal, 'Exportar lançamentos', pedacos=('exportar', 'lan'))
    except alterdata_faixa.Falha as e:
        falhar(com_tela(str(e), 'backup-faixa'))
    exp = esperar(a_janela_nova, 10) or esperar(a_janela_nova, 15)
    if not exp and janelas(CLASSE):
        falhar(com_tela('a janela Exportação de Movimento da vez anterior continua aberta (o Cancelar não fechou) e não abriu outra', 'backup-sobrou'))
    if not exp:
        falhar(com_tela('a janela Exportação de Movimento não abriu', 'backup-nao-abriu'))
    exp = exp[0]
    para_frente(exp)
    time.sleep(.5)
    k = escala_do_monitor(exp.handle)

    # ── a empresa (o campo pequeno de cima: código, Enter, Enter)
    passo('empresa ' + CODIGO)
    edits = sorted([c for c in filhos(exp, 'TEdit')], key=lambda c: (c.rectangle().top, c.rectangle().left))
    if not edits:
        falhar(com_tela('não achei o campo Empresa', 'backup-empresa'))
    emp = edits[0]
    clique('campo Empresa: ' + str(int(CODIGO)))
    escrever(emp, str(int(CODIGO)))
    emp.type_keys('{ENTER}{ENTER}', pause=0.2)
    time.sleep(1)
    for w in mensagens_abertas():
        falhar('o Alterdata mostrou uma mensagem ao escolher a empresa ' + CODIGO + ': ' + texto_da_mensagem(w))
    if int(so_numeros(emp.window_text()) or 0) != int(CODIGO):   # a tela mostra 00429
        falhar('o código na tela (' + (emp.window_text() or '') + ') não é o ' + CODIGO)

    # ── o modelo: Exportação WCont
    passo('modelo Exportação WCont')
    wc = [c for c in filhos(exp, 'TGroupButton') if 'WCont' in (c.window_text() or '')]
    if not wc:
        falhar(com_tela('não achei a opção "Exportação WCont"', 'backup-wcont'))
    clique('Exportação WCont')
    wc[0].click_input()
    time.sleep(.4)
    avancar(exp)

    # ── o lote: a pesquisa (o clique que o Vitor gravou caiu na caixa "Lote": o botão da pesquisa não tem nome)
    passo('lote "' + LOTE + '"')
    esperar(lambda: [g for g in filhos(exp, 'TGroupBox', 'Lote')], 6)
    grupo = [g for g in filhos(exp, 'TGroupBox', 'Lote')]
    antes_pesq = {w.handle for w in janelas('TPesquisaGeralView')}
    pesq = None
    ri = exp.rectangle()
    for tentativa in (1, 2, 3):
        # a lupa fica entre as duas caixas do grupo Lote (o código e o nome); sem achar, o ponto que o Vitor clicou (470,374 na
        # janela, em pixels da tela: gravado neste PC, sem escala)
        alvo = (ri.left + 470, ri.top + 374)
        if grupo:
            caixas = sorted([c for c in filhos(grupo[0], 'TEdit')], key=lambda c: c.rectangle().left)
            if len(caixas) >= 2:
                r1, r2 = caixas[0].rectangle(), caixas[1].rectangle()
                if r1.right < r2.left:
                    alvo = ((r1.right + r2.left) // 2, (r1.top + r1.bottom) // 2)
        clique('lupa do lote (' + str(alvo[0] - ri.left) + ',' + str(alvo[1] - ri.top) + ' na janela), tentativa ' + str(tentativa))
        para_frente(exp)
        time.sleep(.4)
        mouse.click(coords=alvo)
        pesq = esperar(lambda: [w for w in janelas('TPesquisaGeralView') if w.handle not in antes_pesq], 5)
        if pesq:
            break
    if not pesq:
        falhar(com_tela('a pesquisa de lote não abriu', 'backup-pesquisa'))
    pesq = pesq[0]
    busca = filhos(pesq, 'TcxCustomInnerTextEdit')
    if not busca:
        falhar(com_tela('não achei a caixa de pesquisa do lote', 'backup-busca'))
    clique('pesquisa do lote: ' + LOTE)
    colar(busca[0], LOTE)
    try:
        busca[0].type_keys('{ENTER}')
        time.sleep(1.5)
    except Exception:
        pass

    def aberta():
        try:
            return pesq.is_visible()
        except Exception:
            return False
    grade = sorted(filhos(pesq, 'TcxGridSite'), key=lambda c: c.rectangle().top)
    if grade and aberta():
        rg = grade[0].rectangle()
        for y in (30, 42, 54):   # o duplo clique na 1ª linha escolhe o lote
            clique('duplo clique na 1ª linha da pesquisa (' + str(y) + ')')
            mouse.double_click(coords=(rg.left + int(120 * k), rg.top + int(y * k)))
            time.sleep(1)
            if not aberta() or mensagens_abertas():
                break
    for w in mensagens_abertas():
        print('DIAG: mensagem na pesquisa do lote "' + texto_da_mensagem(w) + '"', flush=True)
        apertar(w, ('OK', 'Ok', 'Fechar'))
        time.sleep(.4)
    if aberta():
        falhar(com_tela('não achei o lote "' + LOTE + '" na pesquisa (a pesquisa ficou aberta)', 'backup-lote'))
    time.sleep(.5)
    para_frente(exp)
    campos = [(c.window_text() or '').strip() for c in filhos(exp) if c.class_name() in ('TcxCustomInnerTextEdit', 'TcxTextEdit', 'TcxButtonEdit', 'TEdit', 'TcxMaskEdit', 'TcxLabel')]
    print('DIAG: campos depois do lote ' + str([t for t in campos if t][:20]), flush=True)
    lote_ok = any(norm(t) == norm(LOTE) for t in campos)
    if not lote_ok:
        falhar(com_tela('o lote na tela não ficou "' + LOTE + '"', 'backup-lote-conferir'))

    # ── o período: o ano todo (01/01 a 31/12)
    passo('período 01/01/' + ANO + ' a 31/12/' + ANO)
    gp = [g for g in filhos(exp, 'TGroupBox', 'Período')]
    if not gp:
        falhar(com_tela('não achei o grupo Período', 'backup-periodo'))
    rgp = gp[0].rectangle()
    datas = sorted([c for c in filhos(exp, 'TcxCustomInnerTextEdit') if rgp.left <= c.rectangle().left <= rgp.right and rgp.top <= c.rectangle().top <= rgp.bottom],
                   key=lambda c: c.rectangle().left)
    if len(datas) < 2:
        falhar(com_tela('não achei as duas datas do período', 'backup-datas'))
    clique('período: 01/01/' + ANO + ' a 31/12/' + ANO)
    def preencher(campo, digitos):
        """O campo com máscara: seleciona tudo e digita por cima; sem dar certo, limpa, vai ao começo e digita."""
        for modo in (1, 2, 3):
            campo.click_input()
            if modo == 1:
                campo.type_keys('^a', pause=0.05)
            elif modo == 2:
                campo.type_keys('^a{DEL}{HOME}', pause=0.05)
            else:
                campo.type_keys('{HOME}+{END}{DEL}{HOME}', pause=0.05)
            campo.type_keys(digitos, pause=0.06)
            time.sleep(.3)
            if so_numeros(campo.window_text()) == digitos:
                return True
        return False
    ok1 = preencher(datas[0], '0101' + ANO)
    ok2 = preencher(datas[1], '3112' + ANO)
    time.sleep(.3)
    ini, fi = so_numeros(datas[0].window_text()), so_numeros(datas[1].window_text())
    if ini != '0101' + ANO or fi != '3112' + ANO:
        falhar('o período na tela ficou "' + (datas[0].window_text() or '') + ' a ' + (datas[1].window_text() or '') + '", não 01/01/' + ANO + ' a 31/12/' + ANO)
    for w in mensagens_abertas():
        falhar('o Alterdata mostrou uma mensagem no período: ' + texto_da_mensagem(w))
    avancar(exp)

    # ── a pasta (Local) e o arquivo
    passo('pasta e arquivo')
    esperar(lambda: len(filhos(exp, 'TEdit')) >= 2, 6)
    edits = sorted(filhos(exp, 'TEdit'), key=lambda c: c.rectangle().top)
    if len(edits) < 2:
        falhar(com_tela('não achei os campos Local e Arquivo', 'backup-arquivo'))
    local, arq = edits[0], edits[1]
    def habilitados():
        try:
            return local.is_enabled() and arq.is_enabled()
        except Exception:
            return False
    esperar(habilitados, 10)
    if not habilitados():
        falhar(com_tela('os campos Local e Arquivo ficaram desabilitados', 'backup-desabilitado'))
    clique('Local: ' + PASTA)
    escrever(local, PASTA)
    local.type_keys('{TAB}', pause=0.05)
    time.sleep(.5)
    for w in mensagens_abertas():
        falhar('o Alterdata mostrou uma mensagem ao informar a pasta: ' + texto_da_mensagem(w))
    clique('Arquivo: ' + NOME + '.txt')
    esperado = NOME + '.txt'
    for tentativa in (NOME + '.txt', NOME):
        escrever(arq, tentativa)
        if norm(arq.window_text()) == norm(esperado):
            break
    if norm(arq.window_text()) != norm(esperado):
        falhar('o nome do arquivo na tela ficou "' + (arq.window_text() or '') + '", não "' + esperado + '"')
    if norm(os.path.normpath((local.window_text() or '').strip())) != norm(os.path.normpath(PASTA)):
        falhar('a pasta na tela ficou "' + (local.window_text() or '') + '", não "' + PASTA + '"')
    envia = [c for c in filhos(exp) if 'e-mail' in (c.window_text() or '').lower()]
    for c in envia:   # "Envia arquivo por e-mail para a empresa" fica desmarcado
        try:
            if c.get_check_state() == 1:
                falhar('"Envia arquivo por e-mail para a empresa" está marcado; não cliquei em Concluir')
        except SystemExit:
            raise
        except Exception:
            pass
    if ENSAIO:
        limpar()
        fim(ok=True, ensaio=True, lote=LOTE, periodo='01/01/' + ANO + ' a 31/12/' + ANO, arquivo=ARQUIVO)

    passo('exportando o lote')
    conc = [b for b, t in botoes(exp) if t.startswith('Concluir')]
    if not conc:
        falhar(com_tela('não achei o Concluir', 'backup-concluir'))
    try:
        _proc.trazer_para_frente(exp.handle)
        time.sleep(.4)
    except Exception:
        pass
    clique('Concluir (o Alterdata grava o arquivo)')
    conc[0].click_input()
    limite = time.time() + 600
    while time.time() < limite:
        time.sleep(.7)
        for w in mensagens_abertas():
            try:
                txt = texto_da_mensagem(w)
                nomes_b = [t for _, t in botoes(w)]
            except Exception:
                continue
            mensagens.append(txt)
            print('DIAG: mensagem "' + txt + '" ' + str(nomes_b), flush=True)
            if len(nomes_b) == 1 and nomes_b[0] in ('OK', 'Ok') and not os.path.exists(ARQUIVO):
                # só aviso (o fim da exportação): lê, fecha e olha o arquivo
                apertar(w, ('OK', 'Ok'))
                time.sleep(.5)
                continue
            if len(nomes_b) == 1 and nomes_b[0] in ('OK', 'Ok'):
                apertar(w, ('OK', 'Ok'))
                time.sleep(.5)
                continue
            # pergunta (Sim/Não): nunca Sim (inclusive "o arquivo já existe, sobrescrever?")
            apertar(w, ('Não', 'Nao', 'No', 'Cancelar'))
            falhar('o Alterdata perguntou: "' + txt + '" (' + '/'.join(nomes_b) + '); respondi Não')
        # o arquivo gravado e parado (o tamanho igual em duas olhadas): a exportação acabou; a janela do assistente pode ficar na
        # última página (com o Fechar), o limpar abaixo fecha
        if os.path.exists(ARQUIVO) and os.path.getsize(ARQUIVO) > 0:
            tam = os.path.getsize(ARQUIVO)
            time.sleep(2)
            if os.path.exists(ARQUIVO) and os.path.getsize(ARQUIVO) == tam:
                break
    if not (os.path.exists(ARQUIVO) and os.path.getsize(ARQUIVO) > 0):
        falhar(com_tela('o arquivo ' + ARQUIVO + ' não apareceu', 'backup-sem-arquivo'))
    limpar()
    fim(ok=True, arquivo=ARQUIVO, tamanho=os.path.getsize(ARQUIVO))
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + (type(e).__name__ + (': ' + str(e) if str(e) else ''))[:200])
