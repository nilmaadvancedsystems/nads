// Gravar sem parar o programa (gravar-no-fundo.js). Uso: node teste-gravar-no-fundo.js
const fs = require('fs'), os = require('os'), path = require('path');
let falhas = 0, n = 0; const igual = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + m, JSON.stringify(a), JSON.stringify(b)); } };
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fundo-')), a = path.join(d, 'e.json'), log = [], ler = () => fs.readFileSync(a, 'utf8');
  const G = require('./gravar-no-fundo').criar({ arquivo: a, log: m => log.push(m) });
  let gravou = 0; const w = fs.promises.writeFile; fs.promises.writeFile = (...z) => { gravou++; return w(...z); };
  for (let i = 0; i < 20; i++) G.gravar(String(i));
  igual('não espera o disco', fs.existsSync(a), false);
  await G.fim(); igual('fica o último, sem gravar os do meio', [ler(), gravou], ['19', 2]);
  G.gravar('velho'); G.agora('na hora'); igual('na hora', ler(), 'na hora');
  await G.fim(); igual('a que estava no ar não passa por cima da mais nova', ler(), 'na hora');
  G.gravar('depois'); await G.fim(); igual('e segue gravando', ler(), 'depois');
  G.gravar('não vale'); G.cancelar(); fs.unlinkSync(a); await G.fim(); igual('cancelada: não traz de volta o arquivo apagado', fs.existsSync(a), false);
  const R = require('./gravar-no-fundo').criar({ arquivo: path.join(d, 'nao', 'ha', 'x'), log: m => log.push(m) }); await R.gravar('1');
  igual('a falha vai para o log e não derruba', log.length, 1);
  fs.rmSync(d, { recursive: true, force: true });
  console.log(falhas ? falhas + ' FALHA(S) em ' + n : 'todos os ' + n + ' passaram (gravar no fundo)'); process.exit(falhas ? 1 : 0);
})();
