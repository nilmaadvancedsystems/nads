// Testes do compactado grande (arquivador-compactado-grande.js). Rode:  node teste-arquivador-compactado-grande.js
// Com o tar do Windows de verdade, em pasta temporária; o "grande" aqui é de poucos bytes.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const G = require('./arquivador-compactado-grande');
const C = require('./arquivador-continuo');
const R = require('./arquivador-regras');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const TAR = 'C:\\Windows\\System32\\tar.exe', TB = 1024 ** 4;

(async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-grande-'));
  let n = 0;
  const montar = (extra = {}) => {
    const origem = path.join(sb, 'o' + ++n), controle = path.join(sb, 'c' + n), fonte = path.join(sb, 'f' + n);
    fs.mkdirSync(origem); fs.mkdirSync(controle); fs.mkdirSync(path.join(fonte, 'EMPRESA UM', 'NOTAS'), { recursive: true });
    fs.writeFileSync(path.join(fonte, 'EMPRESA UM', 'NOTAS', 'a.txt'), 'conteúdo a'); fs.writeFileSync(path.join(fonte, 'b.txt'), 'b');
    execFileSync(TAR, ['-acf', path.join(origem, 'PESSOA.zip'), '-C', fonte, '.']);
    const avisos = [], prontos = [];
    const opc = { origem, controle, grande: 10, esperaMs: 1, livre: async () => TB, log: () => {}, atividade: (t, d, e) => avisos.push((e ? 'ERRO ' : '') + t + ' | ' + d), fazendo: () => {}, aposExtrair: r => prontos.push(r), ...extra };
    return { origem, controle, avisos, prontos, opc, m: G.criar(opc) };
  };
  const ls = d => fs.readdirSync(d).sort();
  try {
    {
      const x = montar();
      igual('grande é só compactado e a partir do tamanho', [x.m.ehGrande('a.rar', 10), x.m.ehGrande('a.rar', 9), x.m.ehGrande('a.pdf', 99)], [true, false, false]);
      igual('o corte de verdade é 500 MB', G.GRANDE, 500 * 1024 * 1024);
      x.m.pedir('PESSOA.zip'); await x.m.pedir('PESSOA.zip');
      igual('extrai para a pasta com o nome e guarda o original', [ls(x.origem), ls(path.join(x.origem, G.JA_EXTRAIDOS))], [['PESSOA', G.JA_EXTRAIDOS].sort(), ['PESSOA.zip']]);
      igual('os arquivos inteiros, com as subpastas', fs.readFileSync(path.join(x.origem, 'PESSOA', 'EMPRESA UM', 'NOTAS', 'a.txt'), 'utf8'), 'conteúdo a');
      const loc = montar(), extraidos = path.join(sb, 'local');
      fs.mkdirSync(path.join(loc.origem, '_extraindo PESSOA')); fs.writeFileSync(path.join(loc.origem, '_extraindo PESSOA', 'b.txt'), 'da versão antiga');
      await G.criar({ ...loc.opc, extraidos }).pedir('PESSOA.zip');
      igual('no disco do robô: nada extraído no G:, e a sobra da versão antiga sai', [ls(loc.origem), ls(extraidos), fs.readFileSync(path.join(extraidos, 'PESSOA', 'b.txt'), 'utf8')], [[G.JA_EXTRAIDOS], ['PESSOA'], 'b']);
      igual('avisa a pasta nova uma vez', x.prontos, ['PESSOA']);
      igual('a contagem no aviso', /^Extraindo PESSOA\.zip \| 2 arquivos/.test(x.avisos[0]), true);
      igual('nada fica no estado', x.m._estado(), {});
    }
    {
      const x = montar();
      fs.mkdirSync(path.join(x.origem, 'PESSOA')); fs.writeFileSync(path.join(x.origem, 'PESSOA', 'meu.txt'), 'à mão');
      await x.m.pedir('PESSOA.zip'); await x.m.pedir('PESSOA.zip');
      igual('extraído à mão: não mexe e avisa uma vez', [ls(path.join(x.origem, 'PESSOA')), ls(x.origem), x.avisos.length], [['meu.txt'], ['PESSOA', 'PESSOA.zip'], 1]);
    }
    {
      const x = montar({ livre: async () => 1024 });
      await x.m.pedir('PESSOA.zip');
      await x.m.pedir('PESSOA.zip');
      igual('sem espaço: não começa e avisa uma vez', [ls(x.origem), x.avisos.length, /falta espaço/.test(x.avisos[0])], [['PESSOA.zip'], 1, true]);
      const m = G.criar({ ...x.opc, livre: async () => TB }); await m.pedir('PESSOA.zip');
      igual('liberou o espaço: extrai', ls(x.origem).includes('PESSOA'), true);
    }
    {
      const x = montar();
      fs.writeFileSync(path.join(x.origem, 'PESSOA.zip'), 'isto não é um zip de verdade');
      for (let i = 0; i < 8; i++) await x.m.pedir('PESSOA.zip');
      igual('corrompido: tenta 5 vezes, desiste, e o arquivo fica', [ls(x.origem), x.avisos.length, /falhou 5 vezes/.test(x.avisos[5])], [['PESSOA.zip'], 6, true]);
    }
    {
      // religou no meio: a pasta pela metade é completada; religou entre extrair e guardar: só guarda
      const x = montar();
      const meio = path.join(x.origem, '_extraindo PESSOA'), velho = new Date(Date.now() - 864e5);
      fs.mkdirSync(path.join(meio, 'EMPRESA UM', 'NOTAS'), { recursive: true });
      fs.writeFileSync(path.join(meio, 'EMPRESA UM', 'NOTAS', 'a.txt'), 'já tinha saído'); fs.utimesSync(path.join(meio, 'EMPRESA UM', 'NOTAS', 'a.txt'), velho, velho);
      fs.writeFileSync(path.join(meio, 'b.txt'), 'pela meta');
      await x.m.pedir('PESSOA.zip');
      igual('continua a extração interrompida: refaz só o que ficou pela metade', [fs.readFileSync(path.join(x.origem, 'PESSOA', 'b.txt'), 'utf8'), fs.readFileSync(path.join(x.origem, 'PESSOA', 'EMPRESA UM', 'NOTAS', 'a.txt'), 'utf8'), ls(x.origem).includes('_extraindo PESSOA')], ['b', 'já tinha saído', false]);
      const z = montar();
      for (let i = 0; i < 7; i++) { const m = G.criar(z.opc); const p = m.pedir('PESSOA.zip'); m.parar(); await p; }
      await G.criar(z.opc).pedir('PESSOA.zip');
      igual('religar muitas vezes não faz desistir', ls(z.origem).includes('PESSOA'), true);
      const y = montar(), st = fs.statSync(path.join(y.origem, 'PESSOA.zip'));
      fs.mkdirSync(path.join(y.origem, 'PESSOA'));
      fs.writeFileSync(path.join(y.controle, 'compactados-grandes.json'), JSON.stringify({ ['PESSOA.zip|' + st.size + '|' + Math.round(st.mtimeMs)]: { tentativas: 1, feito: true } }));
      await G.criar(y.opc).pedir('PESSOA.zip');
      igual('já extraído antes de religar: só guarda o original', [ls(y.origem), y.prontos], [['PESSOA', G.JA_EXTRAIDOS].sort(), []]);
    }
    for (const [de, para] of [['EMPRESA LTDA..zip', 'EMPRESA LTDA'], ['PESSOA .zip', 'PESSOA'], ['JOA\u0303O.zip', 'JOÃO'], ['\u65e5 x.zip', '_ x']]) {
      const x = montar();
      fs.renameSync(path.join(x.origem, 'PESSOA.zip'), path.join(x.origem, de));
      await x.m.pedir(de);
      igual('nome que o tar não abre: ' + JSON.stringify(de), ls(x.origem).filter(n => n !== G.JA_EXTRAIDOS), [para]);
    }
    {
      // a pasta criada à mão no meio: a do robô ganha número. O nome de outro alfabeto dentro não derruba os outros arquivos
      const x = montar({ atividade: t => { if (/^Extraindo/.test(t)) fs.mkdirSync(path.join(x.origem, 'PESSOA')); } });
      await x.m.pedir('PESSOA.zip');
      igual('pasta criada à mão no meio', [ls(x.origem), x.prontos], [['PESSOA', 'PESSOA (2)', G.JA_EXTRAIDOS].sort(), ['PESSOA (2)']]);
      const y = montar();
      const dentro = path.join(sb, 'estranho'); fs.mkdirSync(dentro); fs.writeFileSync(path.join(dentro, 'ok.txt'), 'ok'); fs.writeFileSync(path.join(dentro, 'xx.txt'), 'j');
      execFileSync(TAR, ['-acf', path.join(y.origem, 'PESSOA.zip'), '-C', dentro, '.']);
      const b = fs.readFileSync(path.join(y.origem, 'PESSOA.zip')); for (let i = b.indexOf('xx.txt'); i >= 0; i = b.indexOf('xx.txt', i + 1)) { b[i] = 0xff; b[i + 1] = 0xfe; } fs.writeFileSync(path.join(y.origem, 'PESSOA.zip'), b);
      await y.m.pedir('PESSOA.zip');
      igual('um nome estranho dentro: os outros saem', fs.existsSync(path.join(y.origem, 'PESSOA', 'ok.txt')), true);
      const p = montar(); fs.renameSync(path.join(p.origem, 'PESSOA.zip'), path.join(p.origem, 'P.part1.rar'));
      await p.m.pedir('P.part1.rar'); await p.m.pedir('P.part1.rar');
      igual('dividido em partes: avisa uma vez e não mexe', [ls(p.origem), p.avisos.length], [['P.part1.rar'], 1]);
    }
    {
      const x = montar();
      await x.m.olharRaiz(); await x.m.pedir('nada.zip');
      igual('chegou agora (ainda subindo): espera', ls(x.origem), ['PESSOA.zip']);
      await x.m.olharRaiz(0); await x.m.pedir('nada.zip');
      igual('parado: a raiz é olhada sem a passada', ls(x.origem).includes('PESSOA'), true);
    }
    for (const modo of ['producao', 'simulacao']) {
      const x = montar();
      fs.writeFileSync(path.join(x.controle, 'config.json'), JSON.stringify({ modo, tiposProducao: ['todos'], estavelMs: 0 }));
      const velho = new Date(Date.now() - 3600e3); fs.utimesSync(path.join(x.origem, 'PESSOA.zip'), velho, velho);
      const v = C.iniciar({ origem: x.origem, controle: x.controle, controleAntigo: path.join(sb, 'sem'), clientes: path.join(sb, 'clientes'), cadastro: R.montarCadastro([], []), umaVez: true, compactadoGrande: 10, log: () => {}, painel: { atividade() {}, erro() {}, estado() {}, fazendo() {}, modulo() {} } });
      await v.ciclo(); await v.ciclo(); await v._compactados.pedir('nada.zip');
      const local = path.join(x.controle, 'continuo', 'extraidos', 'PESSOA');
      igual('no arquivador (' + modo + ')', [fs.existsSync(path.join(local, 'b.txt')), fs.existsSync(path.join(x.origem, 'PESSOA')), fs.existsSync(path.join(x.origem, 'PESSOA.zip'))], modo === 'producao' ? [true, false, false] : [false, false, true]);
      if (modo === 'producao') {
        const antes = v._tentativas && fs.readdirSync(local).length;
        await v.ciclo(); await v.ciclo();
        igual('a passada seguinte lê a pasta do disco do robô', [antes, /PESSOA/.test(JSON.stringify(Object.keys(JSON.parse(fs.readFileSync(path.join(x.controle, 'continuo', 'estado.json'), 'utf8')).decididos || {}))) || !fs.existsSync(path.join(local, 'b.txt'))], [2, true]);
      }
      v.parar();
    }
    { // 30/12/2026: o pedido para sair na conferência dos já extraídos (nenhum programa rodando): o UnRAR/tar não nasce depois
      const z = montar(); const tmp = path.join(z.origem, '_extraindo PESSOA'); fs.mkdirSync(tmp); fs.writeFileSync(path.join(tmp, 'b.txt'), 'b');
      const lerPasta = fs.promises.readdir; let m;
      m = G.criar({ ...z.opc, powershell: 'nao-existe.exe' });
      fs.promises.readdir = async function (d, ...r) { if (String(d) === tmp) m.parar(); return lerPasta.call(fs.promises, d, ...r); };
      try { await m.pedir('PESSOA.zip'); } finally { fs.promises.readdir = lerPasta; }
      igual('parado na conferência: não extrai nem conta falha', [fs.readdirSync(tmp), Object.values(m._estado()).map(e => e.tentativas), fs.existsSync(path.join(z.origem, 'PESSOA'))], [['b.txt'], [0], false]);
      const t = Object.values(m._estado())[0].tamanho;
      igual('a medida fica guardada para a volta', t && t.arquivos, 2);
      await G.criar(z.opc).pedir('PESSOA.zip');
      igual('na volta termina', [fs.existsSync(path.join(z.origem, 'PESSOA', 'EMPRESA UM', 'NOTAS', 'a.txt')), fs.existsSync(tmp)], [true, false]);
    }
    { // 30/12/2026: a lista rápida dos que ficaram pela metade, com acento, subpasta e colchete no nome; e a volta ao um por um
      const velho = new Date(Date.now() - 864e5);
      for (const powershell of [undefined, 'nao-existe.exe', TAR]) {
        const x = montar(), logs = [], fonte = path.join(sb, 'g' + n), nome = path.join('AÇÃO [1]', "JOSÉ D'ÁVILA & CIA $x.txt");
        fs.mkdirSync(path.join(fonte, 'AÇÃO [1]'), { recursive: true });
        fs.writeFileSync(path.join(fonte, nome), 'inteiro'); fs.writeFileSync(path.join(fonte, 'velho.txt'), 'do compactado'); fs.writeFileSync(path.join(fonte, 'falta.txt'), 'faltava');
        for (const a of [nome, 'velho.txt', 'falta.txt']) fs.utimesSync(path.join(fonte, a), velho, velho);
        fs.unlinkSync(path.join(x.origem, 'PESSOA.zip')); execFileSync(TAR, ['-acf', path.join(x.origem, 'PESSOA.zip'), '-C', fonte, '.']);
        const meio = path.join(x.origem, '_extraindo PESSOA');
        fs.mkdirSync(path.join(meio, 'AÇÃO [1]'), { recursive: true });
        fs.writeFileSync(path.join(meio, nome), 'int'); fs.writeFileSync(path.join(meio, 'velho.txt'), 'já tinha saído'); fs.utimesSync(path.join(meio, 'velho.txt'), velho, velho);
        await G.criar({ ...x.opc, powershell, log: t => logs.push(t) }).pedir('PESSOA.zip');
        const ler = a => fs.readFileSync(path.join(x.origem, 'PESSOA', a), 'utf8');
        igual('retomada (' + (powershell || 'lista rápida') + '): refaz o cortado, mantém o pronto, traz o que falta', [ler(nome), ler('velho.txt'), ler('falta.txt')], ['inteiro', 'já tinha saído', 'faltava']);
        igual('a lista rápida ' + (powershell ? 'não deu: diz e confere um por um' : 'deu'), logs.some(t => /lista rápida não deu/.test(t)), !!powershell);
      }
      // o pedido para sair no meio da lista: a lista é cortada e nada é apagado nem extraído
      const z = montar(), tmp = path.join(z.origem, '_extraindo PESSOA'); fs.mkdirSync(tmp); fs.writeFileSync(path.join(tmp, 'b.txt'), 'b');
      let m; m = G.criar({ ...z.opc, livre: async () => { setTimeout(() => m.parar(), 40); return TB; } });
      await m.pedir('PESSOA.zip');
      igual('parado no meio da lista', [fs.readdirSync(tmp), Object.values(m._estado()).map(e => e.tentativas), fs.existsSync(path.join(z.origem, 'PESSOA'))], [['b.txt'], [0], false]);
    }
    { // o que o tar não mede: na retomada não lê de novo
      const x = montar(); fs.writeFileSync(path.join(x.origem, 'PESSOA.zip'), 'isto não é um zip de verdade');
      const tmp = path.join(x.origem, '_extraindo PESSOA'); fs.mkdirSync(tmp);
      const m = G.criar(x.opc); await m.pedir('PESSOA.zip');
      igual('guarda que o tar não mediu', Object.values(m._estado()).map(e => e.semMedida), [true]);
    }
  } finally { fs.rmSync(sb, { recursive: true, force: true }); }
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU com erro:', e.stack); process.exit(1); });
