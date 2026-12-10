# A moldura azul do robô no PC (09/12/2026, Vitor: "podia colocar nesse robo ao redor da tela piscando, em azul, para saber que
# ele ta mexendo"; "se puder piscar mais forte, tipo a do claude cowork"). Um brilho azul em volta da tela principal, forte na
# beirada e sumindo para dentro, pulsando suave, só enquanto o robô trabalha. O degradê são camadas finas, cada uma mais apagada.
#
# E o cursor do mouse fica azul enquanto ele trabalha ("coloca um cursor azul bonitinho"); volta ao do Windows quando ele para,
# quando esta janela fecha e, por garantia, toda vez que ela abre.
#
# Não atrapalha o robô: as faixas ficam nas beiradas, sempre por cima, nunca pegam o foco (o robô digita na janela da frente) e
# deixam o clique passar (WS_EX_TRANSPARENT). Não aparecem na barra de tarefas nem no Alt+Tab, nem na leitura de pontos da tela
# (alterdata_integracao_contabil.pedaco_da_tela): o BitBlt sem CAPTUREBLT não pega janela em camadas.
#
# Quem manda é o painel-do-robo.js (ligarMoldura): cada linha que chega é "1" (mostrar) ou "0" (esconder). Fechou a entrada, fecha.
import ctypes
import os
import queue
import struct
import sys
import threading
import time

WIN = os.name == 'nt'
if WIN:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass

import tkinter as tk  # noqa: E402

AZUL = '#1E90FF'        # azul vivo
# leve (09/12/2026): o pulso suave (40 faixas, 25 vezes por segundo) deixou o Alterdata mais lento, a exclusão de um lançamento
# passou de 31 s para 35 a 54 s. Agora são 4 camadas e ele só troca de aceso para meio apagado uma vez por segundo
CAMADAS, FINA = 4, 6    # o brilho: 4 camadas de 6 pixels, da beirada para dentro (24 pixels)
QUADRO_MS = 1000        # acende e meio apaga a cada 1 s
MINIMO = 0.35           # o meio apagado (1 = aceso)

GWL_EXSTYLE = -20
WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_TOPMOST = 0x80000, 0x20, 0x8
WS_EX_TOOLWINDOW, WS_EX_NOACTIVATE = 0x80, 0x8000000
LWA_ALPHA = 0x2


def deixar_passar(janela):
    """Por cima de tudo, sem foco, e o clique atravessa (o mesmo jeito da barra, painel_do_robo.py)."""
    janela.update_idletasks()
    if not WIN:
        return None
    u = ctypes.windll.user32
    u.GetAncestor.restype = ctypes.c_void_p
    h = u.GetAncestor(ctypes.c_void_p(janela.winfo_id()), 2)
    ex = u.GetWindowLongW(ctypes.c_void_p(h), GWL_EXSTYLE)
    u.SetWindowLongW(ctypes.c_void_p(h), GWL_EXSTYLE, ex | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)
    return ctypes.c_void_p(h)


# ---------- o cursor azul ----------
OCR_NORMAL, SPI_SETCURSORS, SM_CXCURSOR = 32512, 0x57, 13
SETA = [(0, 0), (0, 17), (4.6, 12.6), (12, 12)]     # a ponta arredondada, sem o cabo, numa grade de 32
CURSOR = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~'), 'nads-alterdata', 'cursor-azul-2.cur')


def _dentro(px, py, pol):
    d = False
    for i in range(len(pol)):
        (x1, y1), (x2, y2) = pol[i], pol[i - 1]
        if (y1 > py) != (y2 > py) and px < (x2 - x1) * (py - y1) / (y2 - y1) + x1:
            d = not d
    return d


def _perto(px, py, pol, raio):
    for i in range(len(pol)):
        (x1, y1), (x2, y2) = pol[i], pol[i - 1]
        dx, dy = x2 - x1, y2 - y1
        t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / ((dx * dx + dy * dy) or 1)))
        if (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2 <= raio * raio:
            return True
    return False


def cursor_azul(lado):
    """O arquivo .cur da ponta azul arredondada, com contorno branco e sombra suave, do tamanho do cursor do PC (4x4 por ponto)."""
    esc = lado / 32.0
    canto, borda = 1.6 * esc, 1.5 * esc            # o arredondado da ponta e a grossura do contorno branco
    ox = oy = 5.5 * esc
    pol = [(ox + x * esc, oy + y * esc) for x, y in SETA]
    sombra = [(x + .8 * esc, y + 1.4 * esc) for x, y in pol]
    azul = (0x1E, 0x90, 0xFF)
    linhas = []
    for y in range(lado - 1, -1, -1):                 # o bitmap do .cur vai de baixo para cima
        linha = bytearray()
        for x in range(lado):
            a = r = g = b = 0.0
            for sy in range(4):
                for sx in range(4):
                    px, py = x + (sx + .5) / 4, y + (sy + .5) / 4
                    if _dentro(px, py, pol) or _perto(px, py, pol, canto):
                        cor, peso = azul, 1.0
                    elif _perto(px, py, pol, canto + borda):
                        cor, peso = (255, 255, 255), 1.0
                    elif _dentro(px, py, sombra) or _perto(px, py, sombra, canto + borda + .8 * esc):
                        cor, peso = (0, 0, 0), .28
                    else:
                        continue
                    a += peso
                    r, g, b = r + cor[0] * peso, g + cor[1] * peso, b + cor[2] * peso
            linha += bytes((int(b / a), int(g / a), int(r / a), int(a * 255 / 16)) if a else (0, 0, 0, 0))
        linhas.append(bytes(linha))
    imagem = b''.join(linhas)
    mascara = bytes(((lado + 31) // 32) * 4 * lado)
    cabeca = struct.pack('<IiiHHIIiiII', 40, lado, lado * 2, 1, 32, 0, len(imagem) + len(mascara), 0, 0, 0, 0)
    dados = cabeca + imagem + mascara
    quente = int(round(ox - canto * .5))
    return struct.pack('<HHH', 0, 2, 1) + struct.pack('<BBBBHHII', lado % 256, lado % 256, 0, 0, quente, quente, len(dados), 22) + dados


def trocar_cursor(azul):
    """azul: a seta do Windows vira a azul; senão, volta o cursor do Windows (o que estiver escolhido no PC)."""
    if not WIN:
        return
    u = ctypes.windll.user32
    try:
        if not azul:
            u.SystemParametersInfoW(SPI_SETCURSORS, 0, None, 0)
            return
        if not os.path.exists(CURSOR):
            os.makedirs(os.path.dirname(CURSOR), exist_ok=True)
            with open(CURSOR, 'wb') as f:
                f.write(cursor_azul(max(32, min(128, u.GetSystemMetrics(SM_CXCURSOR) or 32))))
        u.LoadCursorFromFileW.restype = ctypes.c_void_p
        h = u.LoadCursorFromFileW(CURSOR)
        if h:
            u.SetSystemCursor(ctypes.c_void_p(h), OCR_NORMAL)     # o Windows fica com o h (não precisa apagar)
    except Exception:
        pass


SW_HIDE, SW_SHOWNOACTIVATE = 0, 4
HWND_TOPMOST = -1
SWP_NOSIZE, SWP_NOMOVE, SWP_NOACTIVATE = 0x1, 0x2, 0x10


def main():
    trocar_cursor(False)     # se a anterior caiu com o cursor azul, volta ao do Windows
    raiz = tk.Tk()
    raiz.withdraw()
    faixas = []     # (janela, força da camada de 0 a 1, camada, lado)

    def lados(k, largura, altura):
        d = k * FINA
        return [(d, d, largura - 2 * d, FINA), (d, altura - d - FINA, largura - 2 * d, FINA),
                (d, d + FINA, FINA, altura - 2 * d - 2 * FINA), (largura - d - FINA, d + FINA, FINA, altura - 2 * d - 2 * FINA)]

    def tela():
        """O tamanho da tela agora, em pixels reais (10/12/2026: a moldura media a tela só na partida; o PC do Vitor passou a outra
        resolução, pelo acesso remoto, e a moldura ficou cobrindo só uns 90% da tela, "pegando só um pedaço da tela")."""
        if WIN:
            u0 = ctypes.windll.user32
            w, h = u0.GetSystemMetrics(0), u0.GetSystemMetrics(1)    # SM_CXSCREEN, SM_CYSCREEN (o processo é DPI-aware)
            if w > 0 and h > 0:
                return w, h
        raiz.update_idletasks()
        return raiz.winfo_screenwidth(), raiz.winfo_screenheight()
    largura, altura = tela()
    # criadas uma vez só, invisíveis (alfa 0), na partida do robô; depois só o Windows mostra e esconde, sem ativar a janela; o
    # lugar e o tamanho se medem de novo a cada vez que ela acende
    for k in range(CAMADAS):
        forca = (1 - k / CAMADAS) ** 2       # forte na beirada, sumindo para dentro
        for i, (x, y, w, h) in enumerate(lados(k, largura, altura)):
            f = tk.Toplevel(raiz, bg=AZUL)
            f.overrideredirect(True)
            f.attributes('-alpha', 0.0)
            f.attributes('-topmost', True)
            f.geometry('%dx%d+%d+%d' % (max(1, w), max(1, h), x, y))
            tk.Frame(f, bg=AZUL).pack(fill='both', expand=True)
            faixas.append((deixar_passar(f), forca, k, i))
    u = ctypes.windll.user32 if WIN else None
    if u:
        for h, *_ in faixas:
            u.ShowWindow(h, SW_HIDE)

    pedidos = queue.Queue()

    def ler():
        for linha in sys.stdin:
            pedidos.put(linha.strip() == '1')
        pedidos.put(None)
    threading.Thread(target=ler, daemon=True).start()

    estado = {'ligada': False, 'desde': 0.0, 'topo': 0.0}

    def brilho(nivel):
        if u:
            for h, forca, *_ in faixas:
                u.SetLayeredWindowAttributes(h, 0, int(255 * forca * nivel), LWA_ALPHA)

    def mostrar(sim):
        if sim == estado['ligada'] or not u:
            return
        estado['ligada'] = sim
        trocar_cursor(sim)
        if sim:
            estado['desde'] = time.monotonic()
            brilho(1)
        largura, altura = tela() if sim else (0, 0)
        for h, _, k, i in faixas:
            if sim:
                x, y, w, hh = lados(k, largura, altura)[i]
                u.ShowWindow(h, SW_SHOWNOACTIVATE)
                u.SetWindowPos(h, ctypes.c_void_p(HWND_TOPMOST), x, y, max(1, w), max(1, hh), SWP_NOACTIVATE)
            else:
                u.ShowWindow(h, SW_HIDE)

    def tique():
        try:
            while True:
                p = pedidos.get_nowait()
                if p is None:
                    raiz.destroy()
                    return
                mostrar(p)
        except queue.Empty:
            pass
        if estado['ligada']:
            estado['aceso'] = not estado.get('aceso', True)
            brilho(1 if estado['aceso'] else MINIMO)
        raiz.after(QUADRO_MS, tique)

    raiz.after(100, tique)
    try:
        raiz.mainloop()
    finally:
        trocar_cursor(False)


if __name__ == '__main__':
    main()
