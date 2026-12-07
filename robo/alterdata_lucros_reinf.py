# A distribuição de lucros do Fiscal (07/12/2026, a rotina "CONSULTAR DISTRIBUICAO DE LUCROS" que o Vitor gravou): é dali que sai a
# provisão dos lucros, e não do extrato do banco.
#   Fiscal › DCTFWeb REINF/MIT (a guia do meio da tela, que liga a aba REINF) › REINF › Movimento de pagamentos/créditos ›
#   a empresa, Enter, o mês (MMAAAA), Enter › Relatório › Imprimir › Imprimir para arquivo (XLS; o Vitor, 07/12/2026: "o arquivo exportado é melhor em xls") › OK
# Só consulta: nunca toca em Novo, Editar, Excluir nem Importar Dados. Vários meses numa abertura só, uma planilha por mês.
#
# Uso: python alterdata_lucros_reinf.py <código> <AAAA-MM inicial> <AAAA-MM final> <pasta>
# Escreve PASSO:/CLIQUE:/DIAG:/RESULTADO: (meses: [{mes, arquivo, foto, aviso}]).
import ctypes
import json
import os
import re
import sys
import time
import unicodedata

import win32con
import win32gui
from pywinauto import Desktop, keyboard, mouse
from pywinauto.controls.win32_controls import ComboBoxWrapper, EditWrapper

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_abrir as abrir  # noqa: E402
import alterdata_faixa as fx  # noqa: E402
import alterdata_processo as proc  # noqa: E402
import alterdata_tela as tela  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
CODIGO, DE, ATE, PASTA = (sys.argv[1:] + [''] * 4)[:4]
FORM = 'TfrmSpedReinfMovimentoPagamentoCreditoCadastro'
PREVIA = 'TAlterdataTppPrintPreview'
IMPRIMIR = 'TAlterdataPpPrintDialogPatch'
PRINCIPAL = {'h': None}
ABRI = {'sim': False}
MESES = []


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
    t = unicodedata.normalize('NFD', str(t or '').replace('&', ''))
    return ' '.join(''.join(c for c in t if unicodedata.category(c) != 'Mn').lower().split())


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


def caixa(h):
    try:
        return win32gui.GetWindowRect(h)
    except Exception:
        return (0, 0, 0, 0)


def filhos(h):
    r = []
    try:
        win32gui.EnumChildWindows(h, lambda c, _: r.append(c) or True, None)
    except Exception:
        pass
    return sorted([c for c in r if win32gui.IsWindowVisible(c)], key=lambda c: (caixa(c)[1] // 12, caixa(c)[0]))


def do_fiscal():
    """As janelas de cima do mesmo Fiscal, menos a principal."""
    pid, r = proc.pid_da_janela(PRINCIPAL['h']), []

    def ver(h, _):
        if win32gui.IsWindowVisible(h) and h != PRINCIPAL['h'] and classe(h) != 'TApplication' and proc.pid_da_janela(h) == pid:
            r.append(h)
        return True
    win32gui.EnumWindows(ver, None)
    return r


def janela(cls):
    return next((h for h in do_fiscal() if classe(h) == cls), None)


def mensagens():
    return [h for h in do_fiscal() if classe(h) in ('TMessageForm', '#32770')]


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
    return next((c for c in filhos(h) if classe(c) in ('TBitBtn', 'TButton', 'TcxButton', 'Button') and norm(texto(c)) in alvo), None)


def apertar(b, oque):
    clique(oque)
    win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
    time.sleep(.8)


def foto(nome):
    try:
        r = tela.foto(PASTA, nome)
        return (r[0] if isinstance(r, tuple) else r) or ''
    except Exception as e:
        diag('a foto não saiu: ' + str(e)[:120])
        return ''


def clicar_em(x, y, oque):
    ver_depois()   # as novidades podem aparecer no meio
    clique(oque)
    if not proc.garantir_ponto(PRINCIPAL['h'], x, y):
        falhar('outra janela está na frente de "' + oque + '" e não saiu; não cliquei')
    mouse.click(coords=(int(x), int(y)))
    time.sleep(.4)


def fechar_previa(pv):
    """A visualização do ReportBuilder não fecha com WM_CLOSE (02/12/2026): o fechar do sistema e, depois, o Esc."""
    for jeito in ('sistema', 'esc'):
        if jeito == 'sistema':
            win32gui.PostMessage(pv, win32con.WM_SYSCOMMAND, win32con.SC_CLOSE, 0)
        else:
            proc.trazer_para_frente(pv)
            time.sleep(.3)
            keyboard.send_keys('{ESC}')
        if esperar(lambda: not win32gui.IsWindow(pv) or not win32gui.IsWindowVisible(pv), 5):
            return True
    return False


def limpar():
    """Fecha só o que esta rotina abriu: o Imprimir, a visualização e, se foi o robô que abriu, a tela do movimento."""
    for m in mensagens():
        b = botao(m, 'OK', 'Não', 'Cancelar')
        if b:
            apertar(b, texto(b).replace('&', '') + ' no aviso')
    d = janela(IMPRIMIR)
    if d:
        b = botao(d, 'Cancelar')
        apertar(b, 'Cancelar (Imprimir)') if b else win32gui.PostMessage(d, win32con.WM_CLOSE, 0, 0)
        time.sleep(.6)
    pv = janela(PREVIA)
    if pv:
        fechar_previa(pv)
    ver_depois()
    w = esperar(lambda: janela(FORM), 3) if ABRI['sim'] else None
    if w:
        b = botao(w, 'Fechar')
        apertar(b, 'Fechar') if b else win32gui.PostMessage(w, win32con.WM_CLOSE, 0, 0)
        esperar(lambda: not janela(FORM), 6)


def falhar(motivo):
    f = foto('lucros-parou')
    if ABRI['sim']:
        try:
            limpar()
        except Exception:
            pass
    fim(ok=False, erro=motivo, foto=f, meses=MESES)


def ver_depois():
    """As novidades do Alterdata ("Ver depois"). Vêm ANTES de a tela do movimento abrir (07/12/2026, o Vitor: "tem que clicar em ver
    depois"): enquanto não sair, a tela não abre. Primeiro o próprio botão; se não sair, o clique do mouse nele."""
    fechou = False
    for tentativa in range(4):
        t = next((h for h in do_fiscal() if classe(h).startswith('TfrmBaseTour')), None)
        b = botao(t, 'Ver depois') if t else None
        if not b:
            return fechou
        if tentativa % 2 == 0:
            apertar(b, 'Ver depois')
        else:
            x0, y0, x1, y1 = caixa(b)
            clique('Ver depois (mouse)')
            mouse.click(coords=((x0 + x1) // 2, (y0 + y1) // 2))
        fechou = bool(esperar(lambda: not win32gui.IsWindow(t) or not win32gui.IsWindowVisible(t), 4)) or fechou
    return fechou


def tem_aba_reinf(w):
    try:
        return any(fx._nome(t) == 'REINF' for t in fx._faixa(w).descendants(control_type='TabItem') if t.is_visible())
    except Exception:
        return False


def ligar_reinf(w):
    """A aba REINF só existe com a guia "DCTFWeb REINF/MIT" do meio da tela à mostra."""
    if tem_aba_reinf(w):
        return
    passo('a guia DCTFWeb REINF/MIT')
    alvo, nomes = None, []
    try:
        for e in Desktop(backend='uia').window(handle=w.handle).descendants(control_type='TabItem'):
            n = norm(e.element_info.name)
            nomes.append(n)
            if 'reinf' in n and n != 'reinf' and e.is_visible():
                r = e.rectangle()
                alvo = ((r.left + r.right) // 2, (r.top + r.bottom) // 2)
                break
    except Exception as e:
        diag('as guias: ' + str(e)[:120])
    if not alvo:
        # a guia é uma figura, sem nome: o lugar do clique gravado, só na mesma largura de tela
        x0, y0, x1, _ = caixa(w.handle)
        diag('as guias com nome: ' + ', '.join(nomes)[:500] + '; a principal com ' + str(x1 - x0))
        if abs((x1 - x0) - 2972) > 4:
            falhar('não achei a guia DCTFWeb REINF/MIT (a tela está em outro tamanho)')
        alvo = (x0 + 1317, y0 + 366)
    clicar_em(alvo[0], alvo[1], 'DCTFWeb REINF/MIT')
    if not esperar(lambda: tem_aba_reinf(w), 25, 1):
        falhar('a aba REINF não apareceu depois da guia DCTFWeb REINF/MIT')


def caixas_de_texto(w):
    """A caixa da empresa (a de cima, à esquerda) e a do mês (a que aceita MM/AAAA)."""
    # a Referência tem o calendário ao lado: é TcxCustomDropDownInnerEdit, não TcxCustomInner… (07/12/2026, 287: não achava o mês)
    es = [c for c in filhos(w) if classe(c).startswith('Tcx') and 'Inner' in classe(c) and 'Edit' in classe(c)]
    ligadas = [c for c in es if win32gui.IsWindowEnabled(c) and win32gui.IsWindowEnabled(win32gui.GetParent(c))]
    mes = next((c for c in ligadas if re.fullmatch(r'[\d_ ]{0,2}/[\d_ ]{0,4}', texto(c))), None)
    if not mes and ligadas:
        # pelo lugar: na mesma altura da empresa, a ligada mais à direita
        y = min(caixa(c)[1] for c in ligadas)
        linha = [c for c in ligadas if abs(caixa(c)[1] - y) < 12]
        mes = max(linha, key=lambda c: caixa(c)[0]) if len(linha) > 1 else None
    emp = next((c for c in sorted(ligadas, key=lambda c: caixa(c)[0]) if c != mes), None)
    return emp, mes, es


def digitar(w, c, teclas, oque):
    proc.trazer_para_frente(w)
    x0, y0, x1, y1 = caixa(c)
    clicar_em((x0 + x1) // 2, (y0 + y1) // 2, oque)
    keyboard.send_keys(teclas, pause=.05)
    time.sleep(.8)


def avisos(quando):
    for m in mensagens():
        falhar(quando + ', o Fiscal avisou (veja a foto): ' + (win32gui.GetWindowText(m) or ''))


def relatorio(w):
    """O botão Relatório da barra da tela (só ele): (elemento, ligado)."""
    for e in Desktop(backend='uia').window(handle=w).descendants(control_type='Button'):
        if norm(e.element_info.name) == 'relatorio' and e.is_visible():
            return e, bool(e.is_enabled())
    return None, False


def salvar_arquivo(pv, sem_extensao):
    """O relatório em XLS (sem ele, em PDF). O "XLS Dados" saiu vazio no TRCT (02/12/2026): vale o XLS do relatório. Devolve o arquivo."""
    win32gui.ShowWindow(pv, win32con.SW_MAXIMIZE)
    time.sleep(1)
    topo = caixa(pv)[1]
    bts = []
    for e in Desktop(backend='uia').window(handle=pv).descendants(control_type='Button'):
        try:
            if e.is_visible() and 'TppToolbar' in (e.parent().element_info.class_name or '') and e.rectangle().top - topo < 160:
                bts.append(e.rectangle())
        except Exception:
            pass
    if not bts:
        falhar('não achei o Imprimir na visualização')
    r = min(bts, key=lambda b: b.left)
    d = None
    for _ in range(3):   # o relatório pode ainda estar montando
        proc.trazer_para_frente(pv)
        clicar_em((r.left + r.right) // 2, (r.top + r.bottom) // 2, 'Imprimir')
        d = esperar(lambda: janela(IMPRIMIR), 12)
        if d:
            break
    if not d:
        falhar('a janela Imprimir não abriu')
    time.sleep(.8)
    # a caixinha de baixo: em cima há outra com o mesmo nome interno (02/12/2026, o TRCT)
    cbs = sorted([c for c in filhos(d) if classe(c) == 'TCheckBox' and norm(texto(c)) in ('imprimir para arquivo', 'cbxprinttofile')], key=lambda c: caixa(c)[1])
    if not cbs:
        falhar('não achei o "Imprimir para arquivo"')

    def combo():
        # o Tipo do quadro de baixo ("PDF Arquivo", "XLS Arquivo"…); nunca a lista das impressoras (07/12/2026: tem "Microsoft Print to PDF")
        for c in filhos(d):
            if classe(c) == 'TComboBox' and caixa(c)[1] > caixa(cbs[-1])[1]:
                try:
                    if any(('arquivo' in norm(x) or 'file' in norm(x)) and ('pdf' in norm(x) or 'xls' in norm(x)) for x in ComboBoxWrapper(c).item_texts()):
                        return c
                except Exception:
                    pass
        return None
    cx = combo()
    for _ in range(4):
        if cx and win32gui.IsWindowEnabled(cx):
            break
        if not win32gui.SendMessage(cbs[-1], win32con.BM_GETCHECK, 0, 0):
            apertar(cbs[-1], 'Imprimir para arquivo')
        time.sleep(.6)
        cx = combo()
    # sem isto o OK mandaria para a impressora
    if not cx or not win32gui.IsWindowEnabled(cx):
        falhar('o "Imprimir para arquivo" não ligou')
    itens = ComboBoxWrapper(cx).item_texts()
    diag('os tipos do arquivo: ' + ' | '.join(itens))
    pref = [x for x in itens if 'xls' in norm(x) and 'dados' not in norm(x) and 'data' not in norm(x)] + [x for x in itens if 'pdf' in norm(x)]
    if not pref:
        falhar('nenhum tipo de arquivo que eu leia: ' + ' | '.join(itens))
    ComboBoxWrapper(cx).select(pref[0])
    time.sleep(.6)
    destino = sem_extensao + ('.pdf' if 'pdf' in norm(pref[0]) else '.xlsx' if 'xlsx' in norm(pref[0]) else '.xls')
    ty = caixa(cx)[1]
    onde = next((c for c in sorted([c for c in filhos(d) if classe(c) == 'TEdit' and caixa(c)[1] > ty], key=lambda c: caixa(c)[1])), None)
    if not onde:
        falhar('não achei o "Onde" do arquivo')
    EditWrapper(onde).set_edit_text(destino)
    time.sleep(.4)
    if texto(onde).lower() != destino.lower():
        falhar('o "Onde" não ficou com o arquivo pedido (' + texto(onde) + ')')
    ok = botao(d, 'OK')
    if not ok:
        falhar('não achei o OK do Imprimir')
    apertar(ok, 'OK (salvar o arquivo)')
    if not esperar(lambda: os.path.exists(destino) and os.path.getsize(destino) > 0, 90, .7):
        falhar('o arquivo não saiu')
    t0 = -1
    while os.path.getsize(destino) != t0:
        t0 = os.path.getsize(destino)
        time.sleep(.8)
    return destino


try:
    ok_mes = re.compile(r'^\d{4}-(0[1-9]|1[0-2])$')
    if not CODIGO.isdigit() or not ok_mes.match(DE) or not ok_mes.match(ATE) or ATE < DE or not PASTA:
        fim(ok=False, erro='uso: alterdata_lucros_reinf.py <código> <AAAA-MM> <AAAA-MM> <pasta>')
    a, m = int(DE[:4]), int(DE[5:])
    lista = []
    while '%04d-%02d' % (a, m) <= ATE:
        lista.append((a, m))
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    if len(lista) > 12:
        fim(ok=False, erro='no máximo 12 meses por pedido')
    os.makedirs(PASTA, exist_ok=True)
    principal = abrir.principal_do('fiscal')
    if not principal and proc.restaurar(proc.do_fiscal):
        principal = abrir.principal_do('fiscal')
    if not principal:
        fim(ok=False, erro='o Alterdata Fiscal não está aberto e logado: abra, entre e peça de novo')
    PRINCIPAL['h'] = principal
    if janela(IMPRIMIR) or janela(PREVIA) or mensagens():
        fim(ok=False, erro='o Fiscal está com uma impressão ou um aviso aberto: feche e peça de novo')
    # as novidades que ficaram na tela de um pedido que parou: "Ver depois", e a tela do movimento abre em seguida
    if ver_depois():
        ABRI['sim'] = bool(esperar(lambda: janela(FORM), 10))
    w = janela(FORM)
    if not w and not win32gui.IsWindowEnabled(principal):
        fim(ok=False, erro='o Fiscal está com outra janela aberta na frente (' + ', '.join(classe(h) for h in do_fiscal()) + '): feche e peça de novo')
    proc.tirar_outros_da_frente(principal)
    if not w:
        win32gui.ShowWindow(principal, win32con.SW_MAXIMIZE)
        proc.trazer_para_frente(principal)
        time.sleep(.6)

        class _W:
            handle = principal

        ligar_reinf(_W)
        passo('REINF › Movimento de pagamentos/créditos')
        try:
            fx.aba(_W, 'REINF')
            fx.botao(_W, 'Movimento de pagamentos/créditos')
        except Exception as e:
            falhar('não achei REINF › Movimento de pagamentos/créditos: ' + str(e)[:250])
        ABRI['sim'] = True
        w = esperar(lambda: None if ver_depois() else janela(FORM), 45)
        if not w:
            falhar('a tela Movimento de pagamentos/créditos não abriu')
    time.sleep(1.5)
    ver_depois()
    if not win32gui.IsWindowEnabled(w):
        falhar('a tela Movimento de pagamentos/créditos está com outra janela na frente (' + ', '.join(classe(h) for h in do_fiscal()) + ')')

    emp, mes, es = caixas_de_texto(w)
    if not emp:
        falhar('não achei a caixa da empresa')
    passo('empresa ' + CODIGO)
    digitar(w, emp, '{END}+{HOME}{DEL}' + str(int(CODIGO)) + '{ENTER}', 'empresa')
    avisos('ao digitar a empresa')
    if not texto(emp).strip().isdigit() or int(texto(emp)) != int(CODIGO):
        falhar('a empresa não ficou ' + CODIGO + ' (ficou "' + texto(emp) + '")')
    _, mes, es = caixas_de_texto(w)
    if not mes:
        diag('as classes da tela: ' + ' | '.join(classe(c) + '="' + texto(c)[:20] + '"@' + ','.join(str(v) for v in caixa(c)) for c in filhos(w) if caixa(c)[1] < caixa(emp)[3] + 20))
    diag('as caixas da tela: ' + ' | '.join(classe(c) + '="' + texto(c)[:40] + '"@' + ','.join(str(v) for v in caixa(c)) for c in es))
    if not mes:
        falhar('não achei a caixa do mês')

    for a, m in lista:
        rot = '%02d/%04d' % (m, a)
        passo('mês ' + rot)
        for teclas in ('{HOME}', '^a{DEL}{HOME}'):
            digitar(w, mes, teclas + '%02d%04d' % (m, a) + '{ENTER}', 'mês ' + rot)
            avisos('ao digitar o mês ' + rot)
            if texto(mes) == rot:
                break
        if texto(mes) != rot or int(texto(emp) or 0) != int(CODIGO):
            falhar('a tela não ficou na empresa ' + CODIGO + ' e no mês ' + rot + ' (ficou "' + texto(emp) + '" e "' + texto(mes) + '")')
        time.sleep(1.5)
        um = {'mes': '%04d-%02d' % (a, m), 'arquivo': '', 'foto': foto('lucros-%04d-%02d' % (a, m)), 'aviso': ''}
        MESES.append(um)
        b, ligado = relatorio(w)
        if not b:
            falhar('não achei o Relatório')
        if not ligado:
            um['aviso'] = 'o Relatório está desligado (sem movimento?)'
            continue
        r = b.rectangle()
        clicar_em((r.left + r.right) // 2, (r.top + r.bottom) // 2, 'Relatório')
        pv = esperar(lambda: janela(PREVIA) or mensagens(), 40)
        if mensagens():
            # sem movimento no mês, o Fiscal avisa em vez de abrir o relatório; a foto mostra o texto
            ms = mensagens()
            ok = botao(ms[0], 'OK')
            um['foto'] = foto('lucros-aviso-%04d-%02d' % (a, m)) or um['foto']
            if not ok or botao(ms[0], 'Sim', 'Não'):
                falhar('o Fiscal perguntou alguma coisa no Relatório de ' + rot + ' (veja a foto)')
            um['aviso'] = 'o Fiscal avisou em vez de abrir o relatório (veja a foto)'
            apertar(ok, 'OK')
            continue
        if not pv:
            falhar('o relatório de ' + rot + ' não abriu')
        um['arquivo'] = salvar_arquivo(pv, os.path.join(PASTA, 'Lucros REINF %s %04d-%02d' % (CODIGO, a, m)))
        pv = janela(PREVIA)
        if pv and not fechar_previa(pv):
            falhar('a visualização de ' + rot + ' não fechou')
        time.sleep(.6)
    limpar()
    passo('pronto')
    fim(ok=True, meses=MESES)
except SystemExit:
    raise
except Exception as e:
    falhar('o roteiro parou: ' + type(e).__name__ + ': ' + str(e)[:200])
