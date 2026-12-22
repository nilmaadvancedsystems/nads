// O que reinicia o robô do PC: só o que é dele. node robo/teste-mudou-para-mim.js
const { usados, mudouParaMim } = require('./mudou-para-mim');
const meus = usados('robo/alterdata-no-pc.js');
let falhas = 0;
const confere = (nome, arquivos, quer) => {
  const tem = mudouParaMim(arquivos, meus);
  const ok = JSON.stringify(tem) === JSON.stringify(quer);
  if (!ok) falhas++;
  console.log(ok ? 'ok    ' : 'FALHOU', nome, ok ? '' : JSON.stringify(tem));
};
const so = (nome, ...arquivos) => confere(nome, arquivos, arquivos);
confere('a Sona não reinicia', ['robo/whatsapp.js', 'robo/gerado/whatsapp.js', 'robo/teste-whatsapp.js', 'robo/lideranca.js', 'packages/core/src/robos/whatsappSemCadastro.ts', 'robo/provas-sona/gera.js'], []);
confere('os outros robôs não reiniciam', ['robo/arquivador.js', 'robo/vigia-robo.js', 'robo/nfse.js', 'robo/LEIAME.md', 'robo/nuvem/iniciar-maquina.sh'], []);
so('a fila e o Alterdata reiniciam', 'robo/alterdata-fila.js', 'robo/alterdata.js', 'robo/alterdata-no-pc.js');
so('o que ele só carrega quando precisa também', 'robo/conferir-rescisao.js', 'robo/pausa-remota-pc.js', 'robo/painel-do-robo.js', 'robo/ocupado.js');
so('as telas em Python e as dependências também', 'robo/alterdata_integracao_contabil.py', 'robo/com_pausa.py', 'robo/package.json', 'packages/core/src/robos/robosDePc.json');
confere('misturado: só o que é dele', ['robo/whatsapp.js', 'robo/alterdata-fila.js'], ['robo/alterdata-fila.js']);
process.exit(falhas ? 1 : 0);
