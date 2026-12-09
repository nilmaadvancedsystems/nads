# A moldura azul do robô no PC (09/12/2026, Vitor: "podia colocar nesse robo ao redor da tela piscando, em azul, para saber que
# ele ta mexendo"). Uma borda fina em volta da tela principal, piscando, só enquanto o robô trabalha.
#
# Não atrapalha o robô: são quatro faixas finas nas beiradas, sempre por cima, que nunca pegam o foco (o robô digita na janela da
# frente) e deixam o clique passar (WS_EX_TRANSPARENT). Não aparecem na barra de tarefas nem no Alt+Tab.
#
# Quem manda é o painel-do-robo.js (ligarMoldura): cada linha que chega é "1" (mostrar) ou "0" (esconder). Fechou a entrada, fecha.
import ctypes
import os
import queue
import sys
import threading

WIN = os.name == 'nt'
if WIN:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass

import tkinter as tk  # noqa: E402

AZUL = '#0078D4'        # o azul do Windows
# mais grossa e piscando forte, de apagada a acesa (Vitor, no mesmo dia: "se puder piscar mais forte")
GROSSURA = 12           # pixels
PISCA_MS = 450
FORTE, FRACO = 255, 0   # a transparência ao piscar (0 a 255): acesa e apagada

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


SW_HIDE, SW_SHOWNOACTIVATE = 0, 4
HWND_TOPMOST = -1
SWP_NOSIZE, SWP_NOMOVE, SWP_NOACTIVATE = 0x1, 0x2, 0x10


def main():
    raiz = tk.Tk()
    raiz.withdraw()
    largura, altura = raiz.winfo_screenwidth(), raiz.winfo_screenheight()
    lados = [(0, 0, largura, GROSSURA), (0, altura - GROSSURA, largura, GROSSURA),
             (0, 0, GROSSURA, altura), (largura - GROSSURA, 0, GROSSURA, altura)]
    faixas = []
    # criadas uma vez só, invisíveis (alfa 0), na partida do robô; depois só o Windows mostra e esconde, sem ativar a janela
    for x, y, w, h in lados:
        f = tk.Toplevel(raiz, bg=AZUL)
        f.overrideredirect(True)
        f.attributes('-alpha', 0.0)
        f.attributes('-topmost', True)
        f.geometry('%dx%d+%d+%d' % (w, h, x, y))
        tk.Frame(f, bg=AZUL).pack(fill='both', expand=True)
        faixas.append(deixar_passar(f))
    u = ctypes.windll.user32 if WIN else None
    if u:
        for h in faixas:
            u.ShowWindow(h, SW_HIDE)

    pedidos = queue.Queue()

    def ler():
        for linha in sys.stdin:
            pedidos.put(linha.strip() == '1')
        pedidos.put(None)
    threading.Thread(target=ler, daemon=True).start()

    estado = {'ligada': False, 'forte': True}

    def alfa(valor):
        if u:
            for h in faixas:
                u.SetLayeredWindowAttributes(h, 0, valor, LWA_ALPHA)

    def mostrar(sim):
        if sim == estado['ligada'] or not u:
            return
        estado['ligada'] = sim
        if sim:
            estado['forte'] = True
            alfa(FORTE)
        for h in faixas:
            if sim:
                u.ShowWindow(h, SW_SHOWNOACTIVATE)
                u.SetWindowPos(h, ctypes.c_void_p(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE)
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
            estado['forte'] = not estado['forte']
            alfa(FORTE if estado['forte'] else FRACO)
            # outra janela "sempre por cima" pode ter passado na frente
            for h in faixas:
                u.SetWindowPos(h, ctypes.c_void_p(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE)
        raiz.after(PISCA_MS, tique)

    raiz.after(100, tique)
    raiz.mainloop()


if __name__ == '__main__':
    main()
