# python -I robo/teste-alterdata-importar.py: o sinal "concluiu" do roteiro da importação, sem abrir o Alterdata (só a função falhar e
# a ordem no código). Depois do clique no Concluir e sem resposta, a planilha pode ter entrado; com a resposta do Alterdata, não.
import ast, os

fonte = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alterdata_importar.py'), encoding='utf-8').read()
arvore = ast.parse(fonte)
visto = []
falhar = next(n for n in arvore.body if isinstance(n, ast.FunctionDef) and n.name == 'falhar')
g = {'fim': lambda **r: visto.append(r), 'concluiu': False}
exec(compile(ast.Module(body=[falhar], type_ignores=[]), 'falhar', 'exec'), g)
g['falhar']('antes')
g['concluiu'] = True
g['falhar']('a importação não terminou em 5 min')
g['falhar']('o Alterdata mostrou: "x"', respondeu=True)
assert [r['concluiu'] for r in visto] == [False, True, False], visto
# o sinal liga antes do primeiro clique no Concluir, e não antes do resto
assert fonte.index("falhar('não achei o Concluir')") < fonte.index('    concluiu = True') < fonte.index('conc[0].click_input()')
print('ok: o sinal de que o Concluir já saiu')
