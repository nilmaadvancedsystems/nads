# Abrir uma janela do DP pelo botão da faixa, de novo se ela não abrir (10/12/2026, o Vitor: "às vezes, quando clica no primeiro
# botão, a janela não abre; tem que clicar no ícone do DP"). Vale para a folha, as férias, o INSS por funcionário e o TRCT:
#   1. clica no botão e espera a janela (30 s; com o DP "Não está respondendo", espera ele voltar, até 4 min no total);
#   2. não abriu: traz o DP como o ícone da barra de tarefas (restaura, põe dentro da tela, traz para a frente), olha de novo e, se
#      ainda não abriu, clica no botão de novo; até 2 vezes;
#   3. mesmo assim não abriu: quem chamou para com a foto (devolve None).
import ctypes
import time

import win32con
import win32gui


def _travado(h):
    try:
        return bool(ctypes.windll.user32.IsHungAppWindow(h))
    except Exception:
        return False


def trazer_o_dp(dp):
    """O que o clique no ícone do DP na barra faz: restaura, põe dentro da tela, maximiza e traz para a frente."""
    import alterdata_abrir as abrir
    import alterdata_processo as proc
    try:
        abrir.trazer_para_tela('dp', log=lambda t: None)
    except Exception:
        pass
    try:
        if win32gui.IsIconic(dp):
            win32gui.ShowWindow(dp, win32con.SW_RESTORE)
        win32gui.ShowWindow(dp, win32con.SW_MAXIMIZE)
        proc.trazer_para_frente(dp)
    except Exception:
        pass
    time.sleep(1)


def abrir_pela_faixa(dp, clicar, achar, passo, segundos=30, total=240, vezes=3):
    """clicar(): o clique no botão da faixa (a aba e o botão); achar(): a janela esperada ou None. Devolve a janela ou None."""
    comeco = time.time()
    for vez in range(vezes):
        if vez:
            passo('a janela não abriu: trago o DP, como o ícone da barra, e clico de novo (' + str(vez + 1) + 'ª vez)')
            trazer_o_dp(dp)
            h = achar()
            if h:
                return h
        clicar()
        limite = time.time() + segundos
        while time.time() < limite or (_travado(dp) and time.time() < comeco + total):
            h = achar()
            if h:
                return h
            time.sleep(1)
    return None
