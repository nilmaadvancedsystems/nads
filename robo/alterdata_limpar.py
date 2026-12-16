# Volta o Alterdata ao ponto de antes do robô (17/11/2026, Vitor: "coloca a opção de cancelar, o robô para tudo e volta pro ponto
# inicial, onde estava"). Depois que o pedido é cancelado e o roteiro é parado no meio: fecha o que ficou aberto por cima da
# janela principal do Contábil e do Fiscal — o "Salvar" do Windows (Cancelar), a pergunta (Não/Cancelar), o menu aberto (Esc) e a
# tela da consulta (fechar, é só consulta: nada a gravar). Nunca fecha uma janela principal nem a de login; nunca clica em Sim.
#
# 09/12/2026 (o WPHD na frente e o Contábil fechado): antes, toda janela do Alterdata que não fosse exatamente a TfrmPrincipal levava
# WM_CLOSE, quatro vezes seguidas — o WPHD (TfrmPrincipalPhd) inclusive, que perguntava se era para sair e ficava na frente de tudo.
# Agora (alterdata_processo.pode_fechar): só as janelas do Contábil e do Fiscal (pelo .exe), nunca uma TfrmPrincipal* (o WPHD é
# uma), a de login ou a TApplication; cada janela leva UM fechar só; a pergunta leva Não/Cancelar/Fechar e o OK só no aviso sem Sim.
# Uso: python alterdata_limpar.py   → RESULTADO: {"ok": true, "fechadas": [...]}
import json
import os
import sys
import time

import win32con
import win32gui

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # o -I tira a pasta do roteiro do caminho
import alterdata_processo as proc  # noqa: E402


# o programa do outro pedido que está rodando (16/12/2026, o revezamento): --poupar=fiscal / --poupar=contabil
POUPAR = [a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--poupar=')]


def do_outro_pedido(h):
    return ('fiscal' in POUPAR and proc.do_fiscal(h)) or ('contabil' in POUPAR and proc.do_contabil_certo(h))


def janelas():
    r = []

    def junta(h, _):
        try:
            if win32gui.IsWindowVisible(h) and proc.pode_fechar(h) and not do_outro_pedido(h):
                r.append(h)
        except Exception:
            pass
        return True
    win32gui.EnumWindows(junta, None)
    return r


fechadas = []
ja_fechei = set()   # cada janela leva um fechar só (antes: o mesmo WM_CLOSE a cada volta)
deixadas = []
for _ in range(4):
    mexeu = False
    for h in janelas():
        cls = win32gui.GetClassName(h)
        if cls in ('#32770', 'TMessageForm'):
            b = proc.botao_para_nao(h)
            if not b:
                if h not in ja_fechei:
                    deixadas.append(cls + ' "' + (win32gui.GetWindowText(h) or '')[:30] + '" (só tem Sim: não respondi)')
                    ja_fechei.add(h)
                continue
            win32gui.PostMessage(b, win32con.BM_CLICK, 0, 0)
            fechadas.append(cls + ' "' + (win32gui.GetWindowText(h) or '')[:30] + '" (' + (win32gui.GetWindowText(b) or '').replace('&', '') + ')')
            mexeu = True
            continue
        if h in ja_fechei:
            continue
        ja_fechei.add(h)
        if 'menu' in cls.lower() or 'popup' in cls.lower():
            proc.esc_no_menu(h)
        else:
            win32gui.PostMessage(h, win32con.WM_CLOSE, 0, 0)
        fechadas.append(cls + ' "' + (win32gui.GetWindowText(h) or '')[:30] + '"')
        mexeu = True
    if not mexeu:
        break
    time.sleep(1)
print('RESULTADO: ' + json.dumps({'ok': True, 'fechadas': fechadas, 'deixadas': deixadas}, ensure_ascii=False), flush=True)
