#!/usr/bin/env node
// O WhatsApp do robô pronto para o chip (27/11/2026, robo/whatsapp.js e os envios que o chamam). O robô (robo/, CommonJS,
// roda na VM) usa a mesma regra da tela, sem copiar: as chaves de config/whatsapp, as mensagens, a trava, as respostas e o
// menu do autoatendimento (packages/core/src/robos/whatsappAtendimento.ts) e o mesmoNumero (robos/whatsapp.ts). Sai em
// robo/gerado/whatsapp.js, que vai para o repositório (a VM só faz git pull). O mesmo jeito do scripts/robo-financeiro.mjs.
//
//   node scripts/robo-whatsapp.mjs              gera de novo
//   node scripts/robo-whatsapp.mjs --conferir   só confere (o npm run verificar chama): falha se o gerado ficou velho
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = path.join(raiz, 'robo', 'gerado', 'whatsapp.js');
const ENTRADA = '\0whatsapp-do-robo';
const caminho = rel => JSON.stringify(path.join(raiz, rel).split(path.sep).join('/'));

const codigo = [
  'export * from ' + caminho('packages/core/src/robos/whatsappAtendimento.ts') + ';',
  // quem responde o cliente pelo nads (08/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappParaAPessoa.ts') + ';',
  // a enquete, o evento e o contato da conversa (08/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEspecial.ts') + ';',
  // o atendimento com protocolo e o encaminhamento entre setores (10/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappProtocolo.ts') + ';',
  // o prazo de aceite da transferência (21/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappPrazoDoAceite.ts') + ';',
  // "queria falar com o Gustavo" (10/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappComQuem.ts') + ';',
  // o pedido claro de outra pessoa dentro das 4 h de quem respondeu (21/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappPedidoDePessoa.ts') + ';',
  // o número sem cadastro: "com quem você trata esse assunto?" (22/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappSemCadastro.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappAjustes.ts') + ';',
  // o papo leve com a Sona (28/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappPapo.ts') + ';',
  // as perguntas do balancete, balanço e extratos (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappDocumento.ts') + ';',
  // as perguntas de guias e impostos (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappImposto.ts') + ';',
  // as perguntas de "Falar sobre minha empresa" (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEmpresa.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappConsultoria.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappDuvida.ts') + ';',
  // a Sona com a Área do Cliente (28/12/2026): os pedidos, o link, a empresa escrita, os atendimentos e o Pix da guia
  'export * from ' + caminho('packages/core/src/robos/whatsappArea.ts') + ';',
  'export { atendimentoNaArea, comAtendimento } from ' + caminho('packages/core/src/areaCliente/atendimentosDoWhatsapp.ts') + ';',
  'export { pixDoTexto, pixQueVale, podeMandarPix } from ' + caminho('packages/core/src/areaCliente/pixDaGuia.ts') + ';',
  // o jeito de falar da Sona: não repetir palavra, vírgula e ponto (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappJeitoDaSona.ts') + ';',
  // a emoção do cliente: com raiva ou reclamando, vai logo a uma pessoa (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEmocao.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappRepasse.ts') + ';',
  // o cliente esperando quem foi chamado: 2 min, 5 min e a fila (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEsperaDoAceite.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappTrocaDeEscolha.ts') + ';',
  // o resumo para quem assume e a ameaça que vai sempre a uma pessoa (22/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappTransbordo.ts') + ';',
  // o cliente encerra o próprio atendimento (29/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEncerrar.ts') + ';',
  // o menu e a nota como enquete (21/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappEnquete.ts') + ';',
  // a base de conhecimento da IA e a Legislação do DP (21/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappSaber.ts') + ';',
  'export * from ' + caminho('packages/core/src/robos/whatsappEsperaDaIa.ts') + ';',
  // o status da equipe: férias, folga, em reunião (23/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappStatus.ts') + ';',
  'export { ausenciaDe, lerStatus } from ' + caminho('packages/core/src/usuarios/regras/status.ts') + ';',
  // o que cada pessoa vê na conversa (10/12/2026)
  'export * from ' + caminho('packages/core/src/robos/whatsappVisao.ts') + ';',
  // as mensagens variadas e as pausas (30/11/2026, o anti-ban)
  'export * from ' + caminho('packages/core/src/robos/whatsappVariar.ts') + ';',
  'export { mesmoNumero } from ' + caminho('packages/core/src/robos/whatsapp.ts') + ';',
  // a tarefa para a equipe (27/11/2026): quem vê a tarefa e o nome para achar o responsável
  'export { pessoasDaTarefa } from ' + caminho('packages/core/src/tarefas/regras/delegadas.ts') + ';',
  'export { chaveDoNome } from ' + caminho('packages/core/src/tarefas/regras/insights.ts') + ';',
].join('\n');

const AVISO = [
  '// GERADO — NÃO EDITE. Feito por scripts/robo-whatsapp.mjs a partir de packages/core/src/robos/whatsappAtendimento.ts e do',
  '// mesmoNumero de packages/core/src/robos/whatsapp.ts. Mudou alguma dessas fontes? Rode `node scripts/robo-whatsapp.mjs` e',
  '// commite este arquivo junto.',
  '',
].join('\n');

async function gerar() {
  const pacote = await rolldown({
    input: ENTRADA,
    platform: 'node',
    logLevel: 'warn',
    plugins: [{ name: 'entrada-do-robo', resolveId: id => (id === ENTRADA ? id : null), load: id => (id === ENTRADA ? codigo : null) }],
  });
  const { output } = await pacote.generate({ format: 'cjs', codeSplitting: false, minify: false, comments: false });
  await pacote.close();
  if (output.length !== 1) throw new Error('o pacote saiu em ' + output.length + ' arquivos (esperava 1)');
  return AVISO + output[0].code.replace(/\r\n/g, '\n');
}

const conteudo = await gerar();
if (process.argv.includes('--conferir')) {
  let atual = '';
  try { atual = readFileSync(SAIDA, 'utf8').replace(/\r\n/g, '\n'); } catch { /* não existe: velho */ }
  if (atual !== conteudo) {
    console.error('robo/gerado/whatsapp.js está velho em relação ao core: rode `node scripts/robo-whatsapp.mjs` e commite.');
    process.exit(1);
  }
  console.log('robo/gerado/whatsapp.js em dia.');
} else {
  mkdirSync(path.dirname(SAIDA), { recursive: true });
  writeFileSync(SAIDA, conteudo);
  console.log('robo/gerado/whatsapp.js gerado (' + Math.round(conteudo.length / 1024) + ' KB).');
}
