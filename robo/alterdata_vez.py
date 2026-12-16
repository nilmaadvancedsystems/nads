# A vez da tela (16/12/2026, Vitor: "revezar os apps do Contábil, Fiscal e DP, dependendo da demanda, para usufruir mais do PC"). O
# roteiro que só está esperando o sistema (a grade carregando, o Excel sendo gravado, as notas exportando) SOLTA a tela: a fila do
# robô começa um pedido de outro programa. Antes de voltar a mexer, ele pede a tela e espera a fila devolver (a fila cria o arquivo
# ALTERDATA_VEZ quando o outro termina ou solta). Sem a variável (rodando à mão, ou no servidor), nada disso acontece.
#
#   vez.soltar()          daqui em diante: nada de mouse, teclado nem foto da tela
#   vez.pegar(janela)     espera a vez e traz a janela para a frente, como um clique nela na barra de tarefas
import os
import time

ARQUIVO = os.environ.get('ALTERDATA_VEZ') or ''
SOLTA = {'sim': False}
# quanto já esperou a vez: esse tempo não conta nos prazos do roteiro (como o com_pausa faz com o tempo pausado)
_ESPEROU = {'s': 0.0}
_relogio = time.time
if ARQUIVO:
    time.time = lambda: _relogio() - _ESPEROU['s']


def solta():
    return SOLTA['sim']


def soltar():
    if not ARQUIVO or SOLTA['sim']:
        return
    try:
        os.remove(ARQUIVO)
    except OSError:
        pass
    SOLTA['sim'] = True
    print('VEZ: soltei', flush=True)


def pegar(janela=None):
    if not SOLTA['sim']:
        return
    print('VEZ: quero', flush=True)
    comeco, vivo = _relogio(), 0
    while not os.path.exists(ARQUIVO):
        if time.time() - vivo >= 20:
            vivo = time.time()
            print('VIVO: esperando a vez da tela', flush=True)
        time.sleep(.5)
    try:
        os.remove(ARQUIVO)
    except OSError:
        pass
    SOLTA['sim'] = False
    _ESPEROU['s'] += _relogio() - comeco
    if janela:
        try:
            import alterdata_processo as proc
            proc.trazer_para_frente(janela)
            time.sleep(.8)
        except Exception as e:
            print('DIAG: não trouxe a janela de volta: %s' % e, flush=True)


def travada(h, segundos=2):
    """O programa está trabalhando: a janela não responde a uma mensagem vazia, ou o Windows já a marca como travada."""
    import ctypes
    import win32con
    import win32gui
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


def enquanto_travado(h, limite=600, depois=15):
    """Espera o programa responder; passando de `depois` segundos, solta a tela enquanto espera e pede de volta no fim."""
    comeco, livres, vivo = time.time(), 0, 0
    while time.time() - comeco < limite:
        if travada(h):
            livres = 0
            if time.time() - vivo >= 20:
                vivo = time.time()
                print('VIVO: esperando o programa', flush=True)
            if time.time() - comeco > depois:
                soltar()
        else:
            livres += 1
            if livres >= 2:
                break
        time.sleep(.7)
    pegar(h)
