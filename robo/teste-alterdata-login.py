# python3 -I robo/teste-alterdata-login.py: o login do robô com uma tela de mentira. O que importa (23/12/2026, o Vitor: "não tenta,
# só deixa digitado aberto"): com --so-digitar os campos ficam preenchidos e nenhum clique nem tecla sai; sem ele, o Entrar é clicado.
import contextlib, io, json, os, runpy, sys, types

LOGIN, USUARIO, SENHA, ENTRAR = 1, 2, 3, 4
AQUI = os.path.dirname(os.path.abspath(__file__))
falhas = 0


def rodar(args, corta=99):
    posts, campos = [], {USUARIO: '', SENHA: ''}
    classes = {LOGIN: 'TfrmLogin', USUARIO: 'TEdit', SENHA: 'TEdit', ENTRAR: 'TcxButton'}
    vivo = [True]
    con = types.ModuleType('win32con')
    for i, n in enumerate('GWL_STYLE WM_SETTEXT WM_GETTEXTLENGTH WM_MOUSEMOVE WM_LBUTTONDOWN WM_LBUTTONUP MK_LBUTTON WM_KEYDOWN WM_KEYUP VK_RETURN BM_CLICK'.split(), 1):
        setattr(con, n, i)
    cred = types.ModuleType('win32cred')
    cred.CRED_TYPE_GENERIC = 1
    cred.CredRead = lambda *a: {'UserName': 'robo', 'CredentialBlob': 'segredo-de-teste'.encode('utf-16-le')}
    gui = types.ModuleType('win32gui')
    gui.EnumWindows = lambda f, x: [f(h, x) for h in ([LOGIN] if vivo[0] else [])]
    gui.EnumChildWindows = lambda h, f, x: [f(c, x) for c in ((USUARIO, SENHA, ENTRAR) if h == LOGIN else ())]
    gui.GetClassName = lambda h: classes[h]
    gui.IsWindowVisible = lambda h: True
    gui.GetWindowLong = lambda h, k: 0x20 if h == SENHA else 0
    gui.GetWindowRect = lambda h: (0, h * 10, 9, 9)
    gui.GetClientRect = lambda h: (0, 0, 40, 20)
    gui.GetWindowText = lambda h: 'Entrar' if h == ENTRAR else campos.get(h, '') if h != SENHA else ''
    gui.SetForegroundWindow = lambda h: None

    def enviar(h, msg, w, l):
        if msg == con.WM_SETTEXT:
            campos[h] = l[:corta]
        return len(campos[h]) if msg == con.WM_GETTEXTLENGTH else 0

    def postar(h, msg, w, l):
        posts.append((h, msg))
        if msg == con.WM_LBUTTONUP:
            vivo[0] = False
    gui.SendMessage, gui.PostMessage = enviar, postar
    sys.modules.update(win32con=con, win32cred=cred, win32gui=gui)
    sys.argv = ['alterdata_login.py'] + args
    saida = io.StringIO()
    saida.reconfigure = lambda **k: None
    with contextlib.redirect_stdout(saida):
        try:
            runpy.run_path(os.path.join(AQUI, 'alterdata_login.py'))
        except SystemExit:
            pass
    return json.loads(saida.getvalue().split('RESULTADO: ')[1]), posts, campos, saida.getvalue()


def verdade(nome, ok):
    global falhas
    if not ok:
        falhas += 1
        print('FALHOU ', nome)


r, posts, campos, saida = rodar(['--so-digitar', '--esperar', '5'])
verdade('só digitar: os dois campos preenchidos', r == {'ok': True, 'digitado': True, 'usuarioCompleto': True, 'senhaCompleta': True} and campos[USUARIO] == 'robo' and len(campos[SENHA]) == 16)
verdade('só digitar: nenhum clique e nenhuma tecla', posts == [])
verdade('a senha não aparece na saída', 'segredo' not in saida)
r, posts, _, _ = rodar(['--so-digitar'], corta=6)
verdade('a caixa que corta a senha é apontada, e também sem clicar', r['senhaCompleta'] is False and posts == [])
r, posts, _, _ = rodar([])
verdade('o login de sempre continua clicando em Entrar', r == {'ok': True} and any(h == ENTRAR for h, _ in posts))
print('todos os testes do login passaram' if not falhas else str(falhas) + ' FALHARAM')
sys.exit(1 if falhas else 0)
