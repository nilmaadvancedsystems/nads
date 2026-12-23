# Olhar a tela do Alterdata de longe (02/12/2026, Vitor: "ja ta na tela aberta, pode olhar"; ele ensina a rotina contábil e
# quem escreve o roteiro está em outro computador). SÓ OLHA: não clica, não digita, não fecha nada. Tira:
#   - a foto da tela inteira (alterdata_tela.foto, .png);
#   - a árvore das janelas do Alterdata à mostra (Contábil e Fiscal) pelo Windows: classe, texto, posição na tela e o id de
#     cada controle, janela por janela (os botões e campos do Delphi são janelas: TcxButton, TcxTextEdit…);
#   - o UI Automation da janela da frente do Alterdata (as grades e a faixa de opções do DevExpress, que não são janelas),
#     com prazo de 40 s.
# Uso: python alterdata_olhar.py <pasta>   → escreve RESULTADO: {"ok": true, "foto": "...png", "arvore": "...txt"}
import ctypes
import json
import os
import sys
import time

# a tela inteira, nos pixels de verdade (02/12/2026: o PC do Vitor está com 200% de zoom e a foto saía só com o canto de cima à
# esquerda); com isso as posições da árvore também ficam em pixels de verdade, como as do UI Automation
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)
except Exception:
    try:
        ctypes.windll.user32.SetProcessDPIAware()
    except Exception:
        pass

import win32gui  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_processo as proc  # noqa: E402
import alterdata_tela  # noqa: E402


def do_alterdata(h):
    try:     # o DP e o WPHD também (23/12/2026)
        return proc.do_contabil(h) or proc.do_fiscal(h) or '\\alterdata\\' in proc.exe_da_janela(h)
    except Exception:
        return False


def linha(h, nivel):
    try:
        r = win32gui.GetWindowRect(h)
        vis = 'à mostra' if win32gui.IsWindowVisible(h) else 'oculta'
        try:
            cid = win32gui.GetDlgCtrlID(h)
        except Exception:
            cid = 0
        return '%s%s | "%s" | %d,%d,%d,%d | id %d | %s' % ('  ' * nivel, win32gui.GetClassName(h), (win32gui.GetWindowText(h) or '')[:80],
                                                           r[0], r[1], r[2], r[3], cid, vis)
    except Exception as e:
        return '  ' * nivel + '(sumiu: ' + str(e)[:60] + ')'


def filhos_diretos(h):
    r = []
    try:
        c = win32gui.GetWindow(h, 5)   # GW_CHILD
        while c:
            r.append(c)
            c = win32gui.GetWindow(c, 2)   # GW_HWNDNEXT
    except Exception:
        pass
    return r


def arvore(h, nivel, saida, limite):
    if len(saida) > 6000 or time.time() > limite:
        return
    saida.append(linha(h, nivel))
    for c in filhos_diretos(h):
        if win32gui.IsWindowVisible(c):
            arvore(c, nivel + 1, saida, limite)


def main():
    if sys.argv[2:] == ['teste']:     # só para ver a barra do robô: 10 segundos sem tocar na tela, nem foto
        print('PASSO: Só contando 10 segundos', flush=True)
        pausa = getattr(sys.modules.get('com_pausa'), 'PAUSA', None)     # o Pausar vale aqui também (com_pausa.py)
        for _ in range(100):
            if pausa:
                pausa.portao()
            time.sleep(0.1)
        print('RESULTADO: {"ok": true}', flush=True)
        return
    pasta = sys.argv[1]
    os.makedirs(pasta, exist_ok=True)
    if sys.argv[2:] == ['ultimoErro']:     # a última foto de erro guardada no PC, sem olhar a tela de agora (07/12/2026)
        guardadas = os.environ.get('ALTERDATA_TELA', '')
        fotos = sorted(f for f in (os.listdir(guardadas) if os.path.isdir(guardadas) else []) if f.endswith('.png'))
        arq = os.path.join(pasta, 'fotos.txt')
        with open(arq, 'w', encoding='utf-8') as f:
            f.write('\n'.join(fotos[-30:]) or 'nenhuma foto')
        print('RESULTADO: ' + json.dumps({'ok': True, 'foto': os.path.join(guardadas, fotos[-1]) if fotos else '', 'arvore': arq}, ensure_ascii=False), flush=True)
        return
    caminho, porque = alterdata_tela.foto(pasta, 'olhar')
    topo = []
    win32gui.EnumWindows(lambda h, _: topo.append(h) if win32gui.IsWindowVisible(h) and do_alterdata(h) else None, None)
    frente = win32gui.GetForegroundWindow()
    linhas = ['TELA: ' + json.dumps(alterdata_tela.medidas(), ensure_ascii=False),
              'A JANELA DA FRENTE: ' + linha(frente, 0) + (' (do Alterdata)' if do_alterdata(frente) else ' (não é do Alterdata)'),
              'JANELAS DO ALTERDATA À MOSTRA, na ordem da frente para trás: ' + str(len(topo)), '']
    # os programas do Alterdata rodando nesta sessão, com ou sem janela (23/12/2026: a prova do abrir e do fechar)
    try:
        import alterdata_abrir
        ps = alterdata_abrir.rodando()
        linhas[3:3] = ['PROGRAMAS DO ALTERDATA RODANDO: ' + (', '.join(os.path.basename(e) + ' (pid ' + str(p) + ')' for p, e in ps) or 'nenhum')]
    except Exception as e:
        linhas[3:3] = ['PROGRAMAS DO ALTERDATA RODANDO: não li (' + type(e).__name__ + ': ' + str(e)[:80] + ')']
    limite = time.time() + 30
    for h in topo:
        linhas.append('== ' + ('Contábil' if proc.do_contabil(h) else 'Fiscal' if proc.do_fiscal(h) else os.path.basename(proc.exe_da_janela(h))))
        arvore(h, 0, linhas, limite)
        linhas.append('')
    # o UI Automation da janela do Alterdata mais à frente (as grades e a faixa de opções)
    alvo = frente if do_alterdata(frente) else (topo[0] if topo else 0)
    if alvo:
        linhas.append('== UI Automation de "' + (win32gui.GetWindowText(alvo) or '') + '" (' + win32gui.GetClassName(alvo) + ')')
        try:
            from pywinauto import Desktop
            w = Desktop(backend='uia').window(handle=alvo)
            fim = time.time() + 40
            n = 0
            for c in w.descendants():
                if time.time() > fim or n > 4000:
                    linhas.append('… parei (tempo ou tamanho)')
                    break
                try:
                    e = c.element_info
                    r = e.rectangle
                    linhas.append('%s | %s | %s | %d,%d,%d,%d' % (e.control_type, e.class_name, (e.name or '')[:80], r.left, r.top, r.right, r.bottom))
                    n += 1
                except Exception:
                    pass
        except Exception as e:
            linhas.append('UIA: erro ' + type(e).__name__ + ': ' + str(e)[:200])
    arq = os.path.join(pasta, time.strftime('%Y%m%d-%H%M%S') + '-olhar.txt')
    with open(arq, 'w', encoding='utf-8') as f:
        f.write('\n'.join(linhas))
    print('RESULTADO: ' + json.dumps({'ok': True, 'foto': caminho, 'semFoto': '' if caminho else porque, 'arvore': arq}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('RESULTADO: ' + json.dumps({'ok': False, 'erro': 'não consegui olhar a tela: ' + str(e)[:200]}, ensure_ascii=False), flush=True)
