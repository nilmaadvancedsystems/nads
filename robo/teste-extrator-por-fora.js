// Testes do extrator que segue quando o robô religa (extrator-por-fora.js). Rode:  node teste-extrator-por-fora.js
// Com processos de verdade: o "robô" é outro node, morto no meio da extração. Tudo em pasta temporária.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const G = require('./arquivador-compactado-grande');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const TAR = 'C:\\Windows\\System32\\tar.exe', TB = 1024 ** 4, QUANTOS = 6000;
const dormir = ms => new Promise(s => setTimeout(s, ms));
const ler = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const vivo = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const contar = d => { try { return fs.readdirSync(d).length; } catch (e) { return 0; } };
async function ate(f, ms = 30000) { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await dormir(15); } return false; }

// o robô de mentira: node teste-extrator-por-fora.js robo <origem> <controle> <extraidos>
if (process.argv[2] === 'robo') {
  const [origem, controle, extraidos] = process.argv.slice(3);
  G.criar({ origem, controle, extraidos, grande: 10, esperaMs: 1, pontoMs: 100, livre: async () => TB, log: () => {}, atividade: () => {}, fazendo: () => {}, aposExtrair: () => {} }).pedir('PESSOA.zip').then(() => process.exit(0));
} else (async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-fora-'));
  const fonte = path.join(sb, 'fonte'), zip = path.join(sb, 'PESSOA.zip'), velho = new Date(Date.now() - 864e5);
  fs.mkdirSync(fonte);
  for (let i = 0; i < QUANTOS; i++) { const f = path.join(fonte, 'nota ' + i + '.xml'); fs.writeFileSync(f, 'conteúdo ' + i); fs.utimesSync(f, velho, velho); }
  execFileSync(TAR, ['-acf', zip, '-C', fonte, '.']);
  let n = 0;
  const montar = (extra = {}) => {
    const d = path.join(sb, 'c' + ++n), origem = path.join(d, 'origem'), controle = path.join(d, 'controle'), extraidos = path.join(d, 'extraidos'), logs = [], avisos = [];
    for (const x of [origem, controle, extraidos]) fs.mkdirSync(x, { recursive: true });
    fs.copyFileSync(zip, path.join(origem, 'PESSOA.zip'));
    const opc = { origem, controle, extraidos, grande: 10, esperaMs: 1, pontoMs: 100, livre: async () => TB, log: t => logs.push(t), atividade: (t, x) => avisos.push(t + ' | ' + x), fazendo: () => {}, aposExtrair: () => {}, ...extra };
    const pedido = path.join(controle, 'extraindo-por-fora.json');
    return { origem, controle, extraidos, logs, avisos, opc, pedido, tmp: path.join(extraidos, '_extraindo PESSOA'), pronto: path.join(extraidos, 'PESSOA'), fora: () => ler(pedido + '.vivo') };
  };
  const inteiros = x => { let c = 0; for (const f of fs.readdirSync(x.pronto)) if (fs.readFileSync(path.join(x.pronto, f), 'utf8') === 'conteúdo ' + /\d+/.exec(f)[0]) c++; return c; };
  const sobras = x => fs.readdirSync(x.controle).filter(f => /por-fora/.test(f));
  const robo = x => spawn(process.execPath, [__filename, 'robo', x.origem, x.controle, x.extraidos], { stdio: 'ignore', windowsHide: true });
  const noMeio = x => ate(() => { const c = contar(x.tmp); return c > 50 && x.fora(); });
  try {
    { // o robô morre no meio (à força, sem aviso): a extração segue, e o robô novo só acompanha
      const x = montar(), r = robo(x);
      igual('começou', await noMeio(x), true);
      r.kill(); await ate(() => !vivo(r.pid));
      const antes = contar(x.tmp), quem = x.fora(), id = ler(x.pedido).id;
      igual('morreu no meio, e o extrator não', [antes < QUANTOS, vivo(quem.pid)], [true, true]);
      igual('segue sem o robô', await ate(() => contar(x.tmp) > antes), true);
      const p = G.criar(x.opc).pedir('PESSOA.zip'); await dormir(30);
      igual('o robô novo não abre outro', (ler(x.pedido) || { id }).id, id);
      await p;
      igual('termina inteiro, e o original é guardado', [inteiros(x), fs.readdirSync(x.origem), sobras(x)], [QUANTOS, [G.JA_EXTRAIDOS], []]);
      igual('diz que voltou a acompanhar, sem conferir nem contar falha', [x.logs.some(t => /volto a acompanhar/.test(t)), x.logs.some(t => /continuo de onde|falha/.test(t))], [true, false]);
    }
    { // terminou com o robô fora do ar: o robô novo pega o resultado
      const x = montar(), r = robo(x); await noMeio(x); r.kill();
      igual('termina sozinho', await ate(() => ler(x.pedido + '.fim')), true);
      const quem = x.fora(); igual('e o extrator sai', await ate(() => !vivo(quem.pid)), true);
      await G.criar(x.opc).pedir('PESSOA.zip');
      igual('o resultado vale', [inteiros(x), sobras(x)], [QUANTOS, []]);
    }
    { // a saída com calma (parar): o mesmo
      const x = montar(), m = G.criar(x.opc), p = m.pedir('PESSOA.zip'); await noMeio(x); m.parar(); await p;
      igual('parar não derruba o extrator', vivo(x.fora().pid), true);
      await G.criar(x.opc).pedir('PESSOA.zip');
      igual('e a volta termina', inteiros(x), QUANTOS);
    }
    { // o extrator cai com o robô de pé: não apaga o que saiu, não conta falha, e a olhada seguinte continua
      const x = montar(), m = G.criar(x.opc), p = m.pedir('PESSOA.zip'); await noMeio(x);
      process.kill(x.fora().pid); await p;
      const e = Object.values(m._estado())[0], c = contar(x.tmp);
      igual('uma queda não é falha', [e.quedas, e.tentativas, c > 50, sobras(x)], [1, 0, true, []]);
      await dormir(400); igual('o programa caiu junto com ele', contar(x.tmp), c);
      await m.pedir('PESSOA.zip');
      igual('continua e termina inteiro', inteiros(x), QUANTOS);
    }
    { // os dois caem (o servidor desligou): o robô novo continua na hora
      const x = montar(), r = robo(x); await noMeio(x); process.kill(x.fora().pid); r.kill(); await dormir(200);
      await G.criar(x.opc).pedir('PESSOA.zip');
      igual('servidor desligado no meio: continua e termina inteiro', [inteiros(x), x.logs.some(t => /continuo de onde parou/.test(t))], [QUANTOS, true]);
    }
    { // pouco espaço: para, avisa, e o pedido apagado faz o extrator largar tudo
      const x = montar({ folgaPorFora: 2 ** 60 }), m = G.criar(x.opc); await m.pedir('PESSOA.zip');
      igual('pouco espaço no meio', [/pouco espaço/.test(x.avisos.join()), fs.existsSync(x.tmp)], [true, false]);
      const y = montar(), r = robo(y); await noMeio(y); r.kill(); const quem = y.fora(); fs.unlinkSync(y.pedido);
      igual('sem o pedido, o extrator para', [await ate(() => !vivo(quem.pid), 5000), contar(y.tmp) < QUANTOS], [true, true]);
    }
    { // o UnRAR parou no meio com o robô fora (faltou espaço) e deixou um arquivo cortado: o tar de reserva não pode ficar com ele
      const x = montar(), r = robo(x); await noMeio(x); process.kill(x.fora().pid); r.kill(); await dormir(200);
      const p = ler(x.pedido); fs.writeFileSync(x.pedido, JSON.stringify({ ...p, etapa: 'unrar' })); fs.writeFileSync(x.pedido + '.fim', JSON.stringify({ id: p.id, ok: false, cortado: true, erro: 'pouco espaço' }));
      fs.writeFileSync(path.join(x.tmp, 'nota 5.xml'), 'cont');
      await G.criar(x.opc).pedir('PESSOA.zip');
      igual('o arquivo cortado é refeito antes do tar', inteiros(x), QUANTOS);
    }
    { // a 10ª queda com quase tudo fora: não vale como extraído
      const x = montar(), st = fs.statSync(path.join(x.origem, 'PESSOA.zip')), chave = 'PESSOA.zip|' + st.size + '|' + Math.round(st.mtimeMs);
      fs.writeFileSync(path.join(x.controle, 'compactados-grandes.json'), JSON.stringify({ [chave]: { tentativas: 0, quedas: 9, tamanho: { bytes: 1, arquivos: 60 } } }));
      const m = G.criar(x.opc), p = m.pedir('PESSOA.zip'); await noMeio(x); process.kill(x.fora().pid); await p;
      igual('a 10ª queda conta falha, e o original fica', [Object.values(m._estado())[0].tentativas, fs.existsSync(x.pronto), fs.readdirSync(x.origem)], [1, false, ['PESSOA.zip']]);
    }
    { // o compactado mudou de data com o extrator vivo: o antigo sai antes de o novo mexer na pasta
      const x = montar(), r = robo(x); await noMeio(x); r.kill(); const quem = x.fora();
      fs.utimesSync(path.join(x.origem, 'PESSOA.zip'), new Date(), new Date(Date.now() - 5000));
      let vivoAoApagar = null; const apagar = fs.promises.unlink;
      fs.promises.unlink = async f => { if (vivoAoApagar === null) vivoAoApagar = vivo(quem.pid); return apagar.call(fs.promises, f); };
      const m = G.criar(x.opc), p = m.pedir('PESSOA.zip');
      igual('o antigo sai', await ate(() => !vivo(quem.pid), 8000), true);
      try { await p; } finally { fs.promises.unlink = apagar; }
      igual('nunca dois juntos, e termina inteiro', [!!vivoAoApagar, inteiros(x)], [false, QUANTOS]);
    }
    { // 30/12/2026, 17h: o robô com o ponto aberto para ler o tempo todo; o extrator precisa conseguir bater o ponto mesmo assim
      const x = montar(), r = robo(x); await noMeio(x); r.kill();
      let preso = null; await ate(() => { try { preso = fs.openSync(x.pedido + '.vivo', 'r'); return true; } catch (e) { return false; } });
      const antes = (x.fora() || {}).em || 0;
      igual('bate o ponto com o arquivo preso', await ate(() => ((x.fora() || {}).em || 0) > antes, 3000), true);
      fs.closeSync(preso);
      const quem = x.fora(); fs.unlinkSync(x.pedido); await ate(() => !vivo(quem.pid), 5000);
      // o extrator de antes: o ponto novo ficou no .vivo.tmp
      const p = ler(x.pedido + '.vivo'); fs.writeFileSync(x.pedido, JSON.stringify({ id: p.id, chave: 'nada', etapa: 'tar' }));
      fs.writeFileSync(x.pedido + '.vivo.tmp', JSON.stringify({ ...p, em: p.em + 9 }));
      await G.criar(x.opc).pedir('PESSOA.zip');
      igual('a sobra do ponto antigo não atrapalha', [inteiros(x), sobras(x)], [QUANTOS, []]);
    }
  } finally { await dormir(300); fs.rmSync(sb, { recursive: true, force: true, maxRetries: 5 }); }
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU com erro:', e.stack); process.exit(1); });
