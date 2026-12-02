# O balancete do Alterdata Contábil pelo robô do PC (Vitor, 14/10/2026: "vamos começar com o balancete"; "eu não quero o
# Claude como robô"). Usa o Contábil JÁ ABERTO E LOGADO neste PC (nunca digita login nem senha; não toca no banco de dados)
# e faz o caminho que o Vitor mostrou: Livros e Relatórios → Balancete ▾ → Balancete → Analítico, a empresa, o período,
# Visualizar → Concluir → na visualização, o ícone da impressora → "Imprimir para arquivo", Xlsx Dados Arquivo, o caminho no
# "Onde:" → OK. O arquivo é o "XLS Dados" que a Conferência já importa (código da conta entre colchetes).
#
# Travas (nada além de gerar e salvar o relatório):
# - nunca marca opção do balancete; responde "Não" para as filiais;
# - só clica em Concluir se o período na tela for o pedido;
# - só dá OK na janela Imprimir com "Imprimir para arquivo" MARCADO (senão sairia na impressora de papel);
# - se abrir o "Salvar como" do Windows, cancela; qualquer janela inesperada: para e fecha o que abriu.
#
# Uso: python alterdata_balancete.py <código> <dd/mm/aaaa início> <dd/mm/aaaa fim> <caminho do .xlsx>
# Escreve uma linha por passo: PASSO: …  e, no fim, RESULTADO: {"ok":true,"arquivo":…,"bytes":…} ou {"erro":"…"}.
import json, os, sys, time

from pywinauto import Desktop, mouse

sys.stdout.reconfigure(encoding='utf-8')   # o robô do nads lê em UTF-8 (o console do Windows não escreve '→')
CODIGO, INICIO, FIM, DESTINO = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
d = Desktop(backend='win32')


def passo(t):
    print('PASSO: ' + t, flush=True)


def clique(t):
    # o que o robô está fazendo agora, para a barra de andamento do nads (05/11/2026, Vitor: "quero que no nads tenha um
    # feedback do que o robo ta fazendo, onde ele ta clicando")
    print('CLIQUE: ' + t, flush=True)


def fim(**r):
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


def janelas(cls=None, titulo=None):
    r = []
    for w in todas_as_janelas():
        try:
            if w.is_visible() and (cls is None or w.class_name() == cls) and (titulo is None or w.window_text() == titulo):
                r.append(w)
        except Exception:
            pass
    return r


def esperar(teste, segundos, intervalo=0.5):
    limite = time.time() + segundos
    while time.time() < limite:
        x = teste()
        if x:
            return x
        time.sleep(intervalo)
    return None


def filhos(w, cls=None, texto=None):
    r = []
    for c in w.descendants():
        try:
            if c.is_visible() and (cls is None or c.class_name() == cls) and (texto is None or (c.window_text() or '').strip() == texto):
                r.append(c)
        except Exception:
            pass
    return r


def apertar(b):
    """Aperta um botão ao limpar: o clique de verdade e, sem área de trabalho (o acesso remoto caiu no meio, 19/11/2026),
    a mensagem de clique (BM_CLICK), que não precisa do mouse. Um botão que falha não impede os outros de fechar."""
    try:
        b.click_input()
    except Exception:
        try:
            b.click()
        except Exception:
            pass


def limpar():
    """Fecha o que este roteiro abre (visualização, Salvar como, Imprimir, Balancete), sem gerar nada."""
    fechou = False   # só espera quando fechou alguma coisa (antes eram 2 × 0,5 s sempre, também no começo)
    for w in janelas('TMessageForm'):   # pergunta aberta: Não (ou Cancelar), nunca Sim
        for b in filhos(w):
            if (b.window_text() or '').replace('&', '') in ('Não', 'Nao', 'Cancelar'):
                apertar(b)
                fechou = True
                break
    for w in janelas('#32770', 'Salvar como'):
        for b in filhos(w, 'Button'):
            if b.control_id() == 2:
                apertar(b)
                fechou = True
    for w in janelas('TAlterdataPpPrintDialogPatch'):
        for b in filhos(w, 'TButton', 'Cancelar'):
            apertar(b)
            fechou = True
    for w in janelas('TAlterdataTppPrintPreview'):
        w.close()
        fechou = True
    if fechou:
        time.sleep(.5)
    for w in janelas('TfrmBalanceteRelatorioConfiguracoes'):
        for b in filhos(w, 'TcxButton', '&Cancelar'):
            apertar(b)
            time.sleep(.5)


def falhar(motivo):
    try:
        limpar()
    except Exception:
        pass
    fim(erro=motivo)



def com_tela(motivo, nome):
    """O erro de janela que não abriu leva a tela junto (tamanho, janelas à mostra, foto): alterdata_tela.py (09/11/2026)."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
        import alterdata_tela
        return alterdata_tela.resumo_do_erro(motivo, nome)
    except Exception:
        return motivo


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
    # ── o Contábil aberto e logado
    if so_contabil(janelas('TfrmLogin')):
        fim(erro='o Alterdata Contábil está na tela de login: entre no Contábil deste PC e peça de novo')
    principais = so_contabil(janelas('TfrmPrincipal'))
    if not principais:
        fim(erro='o Alterdata Contábil não está aberto neste PC: abra e entre, e peça de novo')
    if len(principais) > 1:
        # mais de um Contábil aberto (Vitor, 19/11/2026: "se tiver mais de um contabil aberto, ele escolher qualquer um e usar,
        # fechar as janelas abertas e executar a acao"): usa o que não está travado por uma janela; as janelas abertas fecham
        # no limpar/liberar de sempre
        import win32gui
        principais.sort(key=lambda w: 0 if win32gui.IsWindowEnabled(w.handle) else 1)
        print('TELA: ' + str(len(principais)) + ' Contábil abertos: usei um deles', flush=True)
    principal = principais[0]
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
            fim(erro='não carreguei o alterdata_faixa.py: ' + str(e)[:200])
    principal.set_focus()
    if not principal.is_maximized():
        principal.maximize()
    time.sleep(.5)

    # ── Livros e Relatórios → Balancete ▾ → Balancete, pelo nome (09/11/2026: pela posição medida no PC, no console de
    # 1024x768 do servidor o clique caía noutro botão)
    passo('abrindo Livros e Relatórios → Balancete')
    try:
        clique('menu Livros e Relatórios')
        alterdata_faixa.aba(principal, 'Livros e Relatórios')
        clique('Balancete ▾')
        alterdata_faixa.botao(principal, 'Balancete', embaixo=True)
        # o botão de lista abre o menu; se já abriu a configuração (o clique pegou a parte de cima), segue
        if not esperar(lambda: janelas('TfrmBalanceteRelatorioConfiguracoes'), 1.5, .25):
            clique('Balancete')
            alterdata_faixa.item_do_menu(principal, 'Balancete', primeiro_se_mudo=True)
    except alterdata_faixa.Falha as e:
        falhar(com_tela(str(e), 'balancete-faixa'))
    cfg = esperar(lambda: janelas('TfrmBalanceteRelatorioConfiguracoes'), 25, .25)
    if not cfg:
        falhar(com_tela('a janela do Balancete não abriu', 'balancete-nao-abriu'))
    cfg = cfg[0]
    cfg.set_focus()
    time.sleep(.5)

    # ── a empresa (só ela; as filiais não)
    passo('empresa ' + CODIGO)
    edits = filhos(cfg, 'TcxTextEdit')
    if not edits:
        falhar('não achei o campo Código')
    cod = min(edits, key=lambda c: (c.rectangle().top, c.rectangle().left))
    clique('campo Código: ' + str(int(CODIGO)))
    cod.click_input()
    cod.type_keys(str(int(CODIGO)), pause=0.02)
    cod.type_keys('{ENTER}', pause=0.05)
    # a pergunta "Deseja selecionar as filiais desta empresa?" (janela Confirmação com Sim/Não): sempre Não
    def pergunta_das_filiais():
        r = []
        for w in janelas('TMessageForm'):
            botoes = [(b.window_text() or '').replace('&', '') for b in filhos(w)]
            if w.window_text() == 'Confirmação' and 'Sim' in botoes and ('Não' in botoes or 'Nao' in botoes):
                r.append(w)
        return r
    conf = esperar(pergunta_das_filiais, 8)
    if conf:
        nao = [b for b in filhos(conf[0]) if (b.window_text() or '').replace('&', '') in ('Não', 'Nao')]
        if not nao:
            falhar('não achei o "Não" da pergunta das filiais')
        clique('"Não" para as filiais')
        nao[0].click_input()
        time.sleep(.5)
    outros = [w for w in janelas('TMessageForm')]
    if outros:
        falhar('o Alterdata mostrou uma mensagem ao escolher a empresa ' + CODIGO + ' (empresa inexistente?)')

    # ── tipo e saída
    for cls, t in (('TcxRadioButton', 'Analítico'), ('TcxCustomRadioGroupButton', 'Visualizar')):
        b = filhos(cfg, cls, t)
        if not b:
            falhar('não achei ' + t)
        clique(t)
        b[0].click_input()
        time.sleep(.2)

    # ── o período (campos com máscara: começo do campo e os 8 números por cima)
    passo('período ' + INICIO + ' a ' + FIM)
    datas = sorted(filhos(cfg, 'TcxMaskEdit'), key=lambda c: c.rectangle().left)
    if len(datas) < 2:
        falhar('não achei as datas do período')
    for campo, valor in zip(datas[:2], (INICIO, FIM)):
        clique('data ' + valor)
        campo.click_input()
        campo.type_keys('{HOME}', pause=0.02)
        campo.type_keys(valor.replace('/', ''), pause=0.02)
        campo.type_keys('{TAB}', pause=0.02)
        time.sleep(.2)
    datas = sorted(filhos(cfg, 'TcxMaskEdit'), key=lambda c: c.rectangle().left)
    if [c.window_text() for c in datas[:2]] != [INICIO, FIM]:
        falhar('o período não ficou certo na tela (' + ' a '.join(c.window_text() for c in datas[:2]) + ')')

    # ── Concluir e a visualização
    passo('gerando o balancete')
    concluir = filhos(cfg, 'TcxButton', 'C&oncluir')
    if not concluir:
        falhar('não achei o Concluir')
    cfg.set_focus()
    time.sleep(.3)
    rc = concluir[0].rectangle()
    clique('Concluir (o Alterdata monta o balancete)')
    mouse.click(coords=((rc.left + rc.right) // 2, (rc.top + rc.bottom) // 2))
    pv = esperar(lambda: janelas('TAlterdataTppPrintPreview'), 240, .5)
    if not pv:
        falhar('o balancete não abriu em 4 min')
    pv = pv[0]
    time.sleep(2)

    # ── a impressora da visualização → "Imprimir para arquivo", Xlsx Dados, o caminho no Onde:
    passo('salvando em Xlsx')
    dlg = None
    for tentativa in range(3):   # a visualização pode ainda estar terminando de carregar as páginas
        pv.set_focus()
        time.sleep(.5)
        rp = pv.rectangle()
        clique('impressora da visualização')
        mouse.click(coords=(rp.left + 8 + 18, rp.top + 8 + 35))
        dlg = esperar(lambda: janelas('TAlterdataPpPrintDialogPatch') or janelas('#32770', 'Salvar como'), 10)
        if dlg:
            break
    if not dlg:
        falhar('a janela Imprimir não abriu')
    dlg = dlg[0]
    if dlg.class_name() == '#32770':
        falhar('abriu o "Salvar como" em vez da janela Imprimir')
    dlg.set_focus()
    caixas = [c for c in filhos(dlg, 'TCheckBox') if c.window_text() == 'cbxPrintToFile']
    if not caixas:
        falhar('não achei o "Imprimir para arquivo"')
    caixa = max(caixas, key=lambda c: c.rectangle().top)
    if caixa.get_check_state() != 1:
        clique('"Imprimir para arquivo"')
        caixa.click_input()
        time.sleep(.5)
    if caixa.get_check_state() != 1:
        falhar('não consegui marcar "Imprimir para arquivo" (não vou mandar para a impressora)')
    tipos = [c for c in filhos(dlg, 'TComboBox') if 'Xlsx Dados Arquivo' in c.texts()]
    if not tipos:
        falhar('não achei o tipo Xlsx Dados Arquivo')
    tipo = tipos[0]
    clique('tipo Xlsx Dados Arquivo')
    tipo.select('Xlsx Dados Arquivo')
    time.sleep(.3)
    onde = [c for c in filhos(dlg, 'TEdit') if c.rectangle().top > tipo.rectangle().bottom]
    if not onde:
        falhar('não achei o campo Onde')
    onde = onde[0]
    os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
    if os.path.exists(DESTINO):
        os.remove(DESTINO)
    clique('caminho do arquivo no "Onde"')
    onde.set_edit_text(DESTINO)
    time.sleep(.2)
    if tipo.window_text() != 'Xlsx Dados Arquivo' or onde.window_text() != DESTINO or caixa.get_check_state() != 1:
        falhar('a janela Imprimir não ficou como devia; não cliquei OK')
    ok = [c for c in filhos(dlg, 'TButton', 'OK')]
    clique('OK (salvando o arquivo)')
    ok[0].click_input()

    # ── o arquivo pronto (o tamanho parou de mudar)
    tamanhos = []
    for _ in range(180):
        time.sleep(.5)
        t = os.path.getsize(DESTINO) if os.path.exists(DESTINO) else 0
        tamanhos.append(t)
        if t > 0 and tamanhos[-3:] == [t, t, t]:
            break
    t = os.path.getsize(DESTINO) if os.path.exists(DESTINO) else 0
    if t <= 0:
        falhar('o arquivo não apareceu em ' + DESTINO)
    limpar()
    fim(ok=True, arquivo=DESTINO, bytes=t)
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + str(e)[:200])
