# Há quanto tempo ninguém mexe no PC (09/12/2026, o Vitor: "quando eu tiver mexendo, nao inicie o robo, ta baguncando tudo";
# "faz algo na programacao dele de seguranca"): imprime OCIOSO: <ms> desde o último toque no mouse ou no teclado. Quem chama
# (alterdata.js) descarta os toques do próprio robô pelo horário em que ele terminou o último pedido.
import ctypes


class LII(ctypes.Structure):
    _fields_ = [('cbSize', ctypes.c_uint), ('dwTime', ctypes.c_uint)]


x = LII()
x.cbSize = ctypes.sizeof(LII)
ctypes.windll.user32.GetLastInputInfo(ctypes.byref(x))
print('OCIOSO: ' + str((ctypes.windll.kernel32.GetTickCount() - x.dwTime) & 0xFFFFFFFF), flush=True)
