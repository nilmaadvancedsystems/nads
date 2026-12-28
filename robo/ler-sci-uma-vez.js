'use strict';
// Leitura ÚNICA do balancete do SCI (para conferir contra o oficial, no NILMA-SERVER). Não é o robô: é um comando de mão.
// Prepara a cópia do robô (copia o TESTERESTORE, gfix read_only) e lê o balancete de um período, salvando um JSON FORA do
// repositório. Imprime só CONTAGENS — nenhum valor de cliente vai para a tela/log. Depois rode conferir-sci-oficial.js.
//
//   node ler-sci-uma-vez.js --empresa 11222333000181 --de 2026-02-01 --ate 2026-10-31 --saida D:\nads-dados\sci\bal66.json
//   (--empresa aceita CNPJ ou CPF (14/11 posições) ou o BDCODEMP; --sem-copia pula a cópia se você já copiou à mão)
const fs = require('fs');
const s = require('./sci-banco');

function arg(nome, padrao) {
  const i = process.argv.indexOf('--' + nome);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : padrao;
}
const temFlag = nome => process.argv.includes('--' + nome);

(async () => {
  const empresa = arg('empresa');
  const de = arg('de'), ate = arg('ate');
  const saida = arg('saida');
  if (!empresa || !de || !ate || !saida) {
    console.error('uso: node ler-sci-uma-vez.js --empresa <cnpj|bdcodemp> --de AAAA-MM-DD --ate AAAA-MM-DD --saida <arquivo.json> [--sem-copia]');
    process.exit(2);
  }
  if (saida.includes('\\nads\\') || saida.includes('/nads/') || /\.claude[\\/]/.test(saida)) {
    console.error('ERRO: a saída tem número de cliente e NÃO pode ir para o repositório. Salve fora (ex.: D:\\nads-dados\\sci\\).');
    process.exit(2);
  }

  if (!temFlag('sem-copia')) {
    process.stderr.write('preparando a cópia do robô (pode demorar, ~2,5 GB)...\n');
    const p = await s.prepararCopia(m => process.stderr.write(m + '\n'));
    if (!p.ok) { console.error('não deu para preparar a cópia: ' + p.erro); process.exit(1); }
  }

  // a empresa: por CNPJ ou CPF (14/11 posições) ou pelo próprio BDCODEMP
  const digitos = require('./gerado/documento').limparDocumento(empresa);
  const ehCnpj = digitos.length === 11 || digitos.length === 14;
  const re = await s.rodarSql(ehCnpj ? s.sqlEmpresaPorCnpj(digitos) : s.sqlEmpresaPorCodigo(Number(empresa) || 0));
  if (!re.ok) { console.error('não li a empresa: ' + re.erro); process.exit(1); }
  const emp = s.parseEmpresa(re.linhas);
  if (!emp) { console.error('empresa não encontrada no SCI'); process.exit(1); }

  const rb = await s.rodarSql(s.sqlBalancetePeriodo(emp.bdcodemp, de, ate));
  if (!rb.ok) { console.error('não li o balancete: ' + rb.erro); process.exit(1); }
  const contas = s.parseBalancete(rb.linhas);

  fs.writeFileSync(saida, JSON.stringify({ bdcodemp: emp.bdcodemp, de, ate, contas }));
  // só contagens na tela (sem valores de cliente)
  console.log('OK: bdcodemp ' + emp.bdcodemp + ', período ' + de + ' a ' + ate + ', ' + contas.length + ' contas analíticas. Salvo em ' + saida);
  console.log('Agora: node conferir-sci-oficial.js "' + saida + '" <balancete_oficial.xlsx>');
})();
