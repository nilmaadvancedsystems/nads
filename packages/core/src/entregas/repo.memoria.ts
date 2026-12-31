// O Drive e o Gmail EM MEMÓRIA (modo exemplos): um mapa e uma caixa de exemplo, para as telas terem o que
// mostrar. Nada vai para o banco, e nenhum arquivo de verdade abre.
import { mapaDaRaiz, PASTA_SEM_CADASTRO, type AndamentoDoMapa, type AndamentoDoPedido, type ItemDoDrive } from './drive';
import { aosPedacos, quantasPartes, TAMANHO_DA_PARTE, PASTA_SEM_CLIENTE, type AndamentoDoEnvio, type EnvioFeito } from './secretario';
import { estadoDoRobo, type CaixaDoGmail, type ClienteDoEntregas, type EmailLido, type RespostaPedida } from './gmail';
import type { RepoDriveDoEntregas, RepoGmailDoEntregas } from './repo';

const agora = () => new Date().toISOString();

const PASTAS = [
  { id: 'p292', nome: 'FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA', nomePasta: '292 - FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA', codigo: '292', arquivos: 6, pastas: 7, bytes: 5_400_000, mod: '2026-09-28T13:00:00.000Z' },
  { id: 'p58', nome: 'TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA', nomePasta: '58 - TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA', codigo: '58', arquivos: 2, pastas: 3, bytes: 800_000, mod: '2026-09-20T10:00:00.000Z' },
];

/** a data de uns dias atrás: os grupos da lista (Ontem, Semana passada) aparecem nos exemplos */
const haDias = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const ITENS: Record<string, ItemDoDrive[]> = {
  p292: [
    { i: 'c1', n: 'CONTÁBIL', p: 'p292', t: 'd', m: haDias(16) },
    { i: 'c2', n: 'EXTRATOS', p: 'c1', t: 'd' },
    { i: 'c3', n: '2026', p: 'c2', t: 'd' },
    { i: 'c4', n: '08', p: 'c3', t: 'd' },
    { i: 'c5', n: 'BANCÁRIOS', p: 'c4', t: 'd' },
    { i: 'c6', n: 'SICOOB', p: 'c5', t: 'd' },
    { i: 'f1', n: 'extrato-sicoob-08-2026.pdf', p: 'c6', t: 'f', s: 182_000, m: '2026-09-02T12:00:00.000Z', x: 'application/pdf' },
    { i: 'f2', n: 'extrato-bb-08-2026.pdf', p: 'c5', t: 'f', s: 96_000, m: '2026-09-03T12:00:00.000Z', x: 'application/pdf' },
    { i: 'c7', n: 'RECEBIMENTO DE CLIENTES', p: 'c1', t: 'd' },
    { i: 'f3', n: 'relatorio-liquidacao-08-2026.pdf', p: 'c7', t: 'f', s: 240_000, m: '2026-09-05T12:00:00.000Z', x: 'application/pdf' },
    { i: 'f4', n: 'Balancete 08-2026.xlsx', p: 'p292', t: 'f', s: 420_000, m: haDias(1) },
    { i: 'g1', n: 'Anotações do cliente', p: 'p292', t: 'g', m: haDias(16) },
    { i: 'f5', n: 'contrato-social.pdf', p: 'p292', t: 'f', s: 700_000, m: '2026-01-10T12:00:00.000Z', x: 'application/pdf' },
  ],
  p58: [
    { i: 'd1', n: 'CONTÁBIL', p: 'p58', t: 'd' },
    { i: 'd2', n: 'EXTRATOS', p: 'd1', t: 'd' },
    { i: 'd3', n: '2026', p: 'd2', t: 'd' },
    { i: 'e1', n: 'extrato-nubank-08.pdf', p: 'd3', t: 'f', s: 120_000, m: '2026-09-04T12:00:00.000Z', x: 'application/pdf' },
    { i: 'e2', n: 'extrato-sicoob-08.pdf', p: 'd3', t: 'f', s: 680_000, m: '2026-09-04T12:00:00.000Z', x: 'application/pdf' },
  ],
};

// os anos anteriores (o seletor de ano): 2025 já mapeado, com as mesmas pastas de exemplo; 2024 ainda sem mapa (o
// "Mapear 2024" finge o robô e passa a mostrar as pastas)
const ANOS_ANTERIORES = [{ nome: '2025', id: 'ano2025' }, { nome: '2024', id: 'ano2024' }, { nome: PASTA_SEM_CADASTRO, id: 'semCadastro' }];
const PRODUTORES = ['ANTONIO PEREIRA', 'JOSE RIBEIRO', 'MARIA DAS DORES'].map((nome, k) => ({ id: 'produtor' + k, nome, nomePasta: nome, codigo: '', arquivos: 1, pastas: 1, bytes: 90_000, mod: '2026-12-28T12:00:00.000Z' }));
const itensDoProdutor = (id: string): ItemDoDrive[] => [{ i: id + 'd', n: 'NOTAS', p: id, t: 'd' }, { i: id + 'f', n: 'nota-de-gado.pdf', p: id + 'd', t: 'f', s: 90_000, m: '2026-12-28T12:00:00.000Z', x: 'application/pdf' }];
/** clientes inventados, só no ano corrente: a tela inicial cheia, como a de verdade */
const INVENTADOS = ['PADARIA', 'AUTO PEÇAS', 'MERCADO', 'CLÍNICA', 'TRANSPORTES', 'CONFECÇÕES', 'PAPELARIA', 'RESTAURANTE', 'FARMÁCIA', 'OFICINA'].flatMap((ramo, i) => ['EXEMPLO LTDA', 'MODELO ME', 'FICTÍCIO E FILHOS LTDA', 'DE TESTE COMÉRCIO E SERVIÇOS LTDA'].map((fim, k) => {
  const codigo = String(701 + i * 4 + k), nome = ramo + ' ' + fim;
  return { id: 'inv' + codigo, nome, nomePasta: codigo + ' - ' + nome, codigo, arquivos: 0, pastas: 0, bytes: 0, mod: '2026-12-10T12:00:00.000Z' };
}));
const SEM_MAPA = mapaDaRaiz(null);

/** As pastas de exemplo como estariam num ano anterior (ids próprios, datas e nomes do ano). */
function pastasDoAno(ano: string) {
  return PASTAS.map(c => ({ ...c, id: c.id + '-' + ano, mod: ano + '-12-20T12:00:00.000Z' }));
}
function itensDoAno(ano: string): Record<string, ItemDoDrive[]> {
  const saida: Record<string, ItemDoDrive[]> = {};
  for (const [cliente, itens] of Object.entries(ITENS)) {
    const id = (x: string) => (x === cliente ? cliente + '-' + ano : x + '-' + ano);
    saida[cliente + '-' + ano] = itens.map(x => ({ ...x, i: id(x.i), p: id(x.p), n: x.n.replace(/2026/g, ano), ...(x.m ? { m: x.m.replace(/^2026/, ano) } : {}) }));
  }
  return saida;
}

function ouvintes() {
  let ver = 0;
  const fs = new Set<() => void>();
  return { mudou: () => { ver++; for (const f of fs) f(); }, assinar: (f: () => void) => { fs.add(f); return () => { fs.delete(f); }; }, versao: () => ver };
}

export function criarDriveDoEntregasMemoria(): RepoDriveDoEntregas {
  const o = ouvintes();
  const mapa = mapaDaRaiz({ pastaId: 'ano', pastaNome: '2026', atualizadoEm: agora(), clientes: [...PASTAS, ...INVENTADOS], anos: ANOS_ANTERIORES });
  const anteriores = new Map(['2025'].map(a => [a, mapaDaRaiz({ pastaId: 'ano' + a, pastaNome: a, atualizadoEm: agora(), clientes: pastasDoAno(a) })]));
  anteriores.set(PASTA_SEM_CADASTRO, mapaDaRaiz({ pastaId: 'semCadastro', pastaNome: PASTA_SEM_CADASTRO, atualizadoEm: agora(), clientes: PRODUTORES }));
  const itensAnteriores: Record<string, ItemDoDrive[]> = { ...itensDoAno('2025'), ...itensDoAno('2024'), ...Object.fromEntries(PRODUTORES.map(p => [p.id, itensDoProdutor(p.id)])) };
  const ha = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  let envios: EnvioFeito[] = [
    { id: 'e2', nome: 'nota 553.xml', criadoEm: ha(20), status: 'pronto', pasta: '2026-10/Enviados pelo nads', erro: '', arquivamento: null },
    { id: 'e1', nome: 'extrato-sicoob-08.pdf', criadoEm: ha(60 * 26), status: 'pronto', pasta: '2026-09/TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA', erro: '',
      arquivamento: { situacao: 'arquivado', em: ha(60 * 20), codigo: '58', cliente: 'TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA', subpasta: 'CONTÁBIL/EXTRATOS/2026', final: 'extrato-sicoob-08.pdf', motivo: '' } },
    { id: 'e0', nome: 'documento escaneado.pdf', criadoEm: ha(60 * 30), status: 'pronto', pasta: '2026-09/Enviados pelo nads', erro: '',
      arquivamento: { situacao: 'nao_identificado', em: ha(60 * 26), codigo: '', cliente: '', subpasta: '', final: '', motivo: 'sem CNPJ nem nome' } },
  ];
  return {
    exemplos: true,
    mapa: ano => (!ano || ano === '2026' ? mapa : anteriores.get(ano) || SEM_MAPA),
    itens: id => ({ carregados: true, itens: ITENS[id] || itensAnteriores[id] || [] }),
    pedir(p, aoMudar) {
      let vivo = true;
      const passos: AndamentoDoPedido[] = [
        p.modo === 'zip' ? { status: 'buscando', progresso: '1 de ' + (p.fileIds?.length || 3) + ' arquivos' } : { status: 'buscando' },
        { status: 'erro', erro: 'nos dados de exemplo o Drive não abre arquivos de verdade' },
      ];
      passos.forEach((a, i) => setTimeout(() => { if (vivo) aoMudar(a); }, 400 * (i + 1)));
      return () => { vivo = false; };
    },
    async lerArquivo(item) {
      // exemplos: um PDF de duas páginas e uma nota inventada, para a prévia ter o que mostrar
      const bytes = (s: string) => new TextEncoder().encode(s);
      if (/\.pdf$|^Anotações/i.test(item.n)) {
        const folha = (n: number, t: string) => n + ' 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 9 0 R>>>>/Contents ' + (n + 4) + ' 0 R>>endobj\n'
          + (n + 4) + ' 0 obj<</Length ' + (t.length + 34) + '>>stream\nBT /F 22 Tf 72 740 Td (' + t + ') Tj ET  \nendstream endobj\n';
        return bytes('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n' + folha(3, 'Documento de exemplo') + folha(4, 'Segunda pagina')
          + '9 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
      }
      if (/\.(xml|txt|ofx)$/i.test(item.n)) return bytes('<nota>\n  <numero>553</numero>\n  <emitente>EMPRESA DE EXEMPLO</emitente>\n  <valor>1234.50</valor>\n</nota>');
      // exemplos: uma planilha feita aqui, para o visualizador ter o que mostrar
      const m = await import('exceljs');
      const livro = new (m.default ?? m).Workbook();
      const ws = livro.addWorksheet('Balancete');
      ws.columns = [{ width: 14 }, { width: 34 }, { width: 16 }, { width: 16 }];
      ws.mergeCells('A1:D1');
      ws.getCell('A1').value = 'Balancete de exemplo';
      ws.getCell('A1').font = { bold: true, size: 14 };
      ws.getCell('A1').alignment = { horizontal: 'center' };
      ws.addRow(['Conta', 'Descrição', 'Débito', 'Crédito']).eachCell(c => {
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
      });
      [['1.1.01', 'Caixa', 1234.5, 0], ['1.1.02', 'Bancos', 98765.43, 1500], ['2.1.01', 'Fornecedores', 0, 45210.9]].forEach(l => {
        const r = ws.addRow(l);
        for (const c of [3, 4]) r.getCell(c).numFmt = '#,##0.00';
        r.eachCell(c => { c.border = { bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } } }; });
      });
      livro.addWorksheet('Resumo').addRow(['Um texto bem comprido que passa por cima das células vazias ao lado']);
      return new Uint8Array(await livro.xlsx.writeBuffer());
    },
    enviar(arquivo, destino, aoMudar) {
      // exemplos: lê o arquivo aos pedaços, como o envio de verdade, e finge o robô gravar (nada vai para o Drive)
      let vivo = true;
      const a = aosPedacos(arquivo);
      const partes = Math.max(1, quantasPartes(a.tamanho));
      const pasta = destino.competencia + '/' + (destino.cliente.trim() || PASTA_SEM_CLIENTE);
      const avisar = (x: AndamentoDoEnvio) => { if (vivo) aoMudar(x); };
      const esperar = (ms: number) => new Promise<void>(ok => setTimeout(ok, ms));
      (async () => {
        // o arquivo pequeno anda devagar para dar tempo de ver; o grande, no ritmo da leitura
        const pausa = partes <= 10 ? 300 : 20;
        for (let i = 0; i < partes; i++) {
          await a.ler(i * TAMANHO_DA_PARTE, Math.min((i + 1) * TAMANHO_DA_PARTE, a.tamanho));
          await esperar(pausa);
          avisar({ status: 'enviando', enviadas: i + 1, partes });
        }
        await esperar(300); avisar({ status: 'pendente', partes });
        await esperar(300); avisar({ status: 'gravando', partes });
        await esperar(300); avisar({ status: 'pronto', partes, pasta, nomeFinal: arquivo.nome });
        const id = 'e' + Date.now();
        envios = [{ id, nome: arquivo.nome, criadoEm: agora(), status: 'pronto', pasta, erro: '', arquivamento: null }, ...envios];
        o.mudou();
        // e finge a rodada do arquivamento, para ver o status mudar sozinho
        await esperar(5000);
        envios = envios.map(x => (x.id !== id ? x : { ...x, arquivamento: destino.cliente.trim()
          ? { situacao: 'arquivado', em: agora(), codigo: destino.codigo, cliente: destino.cliente.trim(), subpasta: 'CONTÁBIL/EXTRATOS/2026', final: arquivo.nome, motivo: '' }
          : { situacao: 'nao_identificado', em: agora(), codigo: '', cliente: '', subpasta: '', final: '', motivo: '' } }));
        o.mudou();
      })().catch((err: Error) => avisar({ status: 'erro', erro: err.message }));
      return () => { vivo = false; };
    },
    enviarArquivo(arquivo, destino, aoMudar) {
      // exemplos: finge subir direto ao Drive
      let vivo = true;
      const pasta = destino.competencia + '/' + (destino.cliente.trim() || PASTA_SEM_CLIENTE);
      const passos: AndamentoDoEnvio[] = [...[0, 35, 70, 100].map(porcento => ({ status: 'enviando' as const, porcento })), { status: 'gravando' }, { status: 'pronto', pasta, nomeFinal: arquivo.name }];
      passos.forEach((a, i) => setTimeout(() => { if (vivo) aoMudar(a); }, 300 * (i + 1)));
      setTimeout(() => {
        envios = [{ id: 'e' + Date.now(), nome: arquivo.name, criadoEm: agora(), status: 'pronto', pasta, erro: '', arquivamento: null }, ...envios];
        o.mudou();
      }, 300 * (passos.length + 1));
      return () => { vivo = false; };
    },
    meusEnvios: () => ({ carregados: true, lista: envios }),
    atualizarMapa(pastaId, aoMudar) {
      // exemplos: finge o robô relendo (nada muda no mapa de exemplo; um ano anterior sem mapa passa a ter)
      let vivo = true;
      const ano = ANOS_ANTERIORES.find(a => a.id === pastaId);
      const inteira = !pastaId || !!ano;
      const passos: AndamentoDoMapa[] = [{ status: 'atualizando' }, { status: 'pronto', pastas: inteira ? PASTAS.length : 1, arquivos: inteira ? 12 : (ITENS[pastaId] || itensAnteriores[pastaId] || []).length }];
      passos.forEach((a, i) => setTimeout(() => {
        if (ano && i === passos.length - 1 && !anteriores.has(ano.nome)) {
          anteriores.set(ano.nome, mapaDaRaiz({ pastaId: ano.id, pastaNome: ano.nome, atualizadoEm: agora(), clientes: pastasDoAno(ano.nome) }));
          o.mudou();
        }
        if (vivo) aoMudar(a);
      }, 700 * (i + 1)));
      return () => { vivo = false; };
    },
    assinar: o.assinar,
    versao: o.versao,
  };
}

const CLIENTES: ClienteDoEntregas[] = [
  { id: 'k292', nome: 'FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA', codigo: '292', email: 'financeiro@fito.com.br', emails: [] },
  { id: 'k58', nome: 'TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA', codigo: '58', email: 'volponi@gmail.com', emails: [] },
  { id: 'k14', nome: 'PADARIA PAO DOURADO LTDA', codigo: '14', email: '', emails: [] },
];

export function criarGmailDoEntregasMemoria(): RepoGmailDoEntregas {
  const o = ouvintes();
  const h = (dias: number, min = 9) => new Date(Date.now() - dias * 86400000 - min * 60000).toISOString();
  let doc: Record<string, unknown> = {
    vigia: { em: agora() }, status: 'ok', ultimaExecucao: h(0),
    caixa: [
      { mensagemId: '18f0a1b2c3d4e5f6', em: h(0), remetente: 'financeiro@fito.com.br', nome: 'Financeiro Fito', assunto: 'Extratos de agosto', trecho: 'Bom dia, seguem os extratos do Sicoob e do BB.', arquivos: ['extrato-sicoob-08.pdf', 'extrato-bb-08.pdf'], clienteId: 'k292', clienteNome: 'FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA' },
      { mensagemId: '18f0a1b2c3d4e5f7', em: h(1), remetente: 'volponi@gmail.com', nome: 'Volponi', assunto: 'Comprovantes', trecho: 'Segue comprovante do DAS.', arquivos: ['das-08.pdf'], clienteId: 'k58', clienteNome: 'TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA' },
      { mensagemId: '18f0a1b2c3d4e5f8', em: h(2), remetente: 'contato@grupoalfa.com.br', nome: 'Grupo Alfa', assunto: 'Notas de agosto', trecho: 'Notas das duas empresas.', arquivos: ['notas.zip'], clienteId: null, candidatos: ['ALFA COMERCIO LTDA', 'ALFA SERVICOS LTDA'] },
    ],
    naoReconhecidos: [
      { mensagemId: '18f0a1b2c3d4e5f9', em: h(0), remetente: 'padaria.paodourado@gmail.com', nome: 'Pão Dourado', assunto: 'extrato', trecho: 'Oi, mandando o extrato do mês.', arquivos: ['extrato.pdf'] },
      { mensagemId: '18f0a1b2c3d4e5fa', em: h(3), remetente: 'naoresponda@banco.com.br', nome: 'Banco', assunto: 'Seu extrato está disponível', trecho: 'Acesse o app.', arquivos: [] },
    ],
    // os enviados pela caixa aos clientes (Heverton, 20/10/2026): o remetente é o cliente que recebeu
    enviados: [
      { mensagemId: '18f0a1b2c3d4e600', em: h(0, 40), remetente: 'financeiro@fito.com.br', nome: 'Financeiro Fito', para: ['financeiro@fito.com.br'], enviado: true, assunto: 'Guias de setembro', trecho: 'Bom dia, seguem o DAS e o DAE de setembro.', arquivos: ['das-09.pdf', 'dae-09.pdf'], clienteId: 'k292', clienteNome: 'FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA' },
      { mensagemId: '18f0a1b2c3d4e601', em: h(2), remetente: 'volponi@gmail.com', nome: 'Volponi', para: ['volponi@gmail.com'], enviado: true, assunto: 'Re: Comprovantes', trecho: 'Recebido, obrigado. Falta o extrato do Sicoob.', arquivos: [], clienteId: 'k58', clienteNome: 'TORNEARIA VOLPONI INDUSTRIA E COMERCIO LTDA' },
    ],
    spam: [
      { mensagemId: '18f0a1b2c3d4e5fb', em: h(1), remetente: 'promo@loja.com', nome: 'Loja', assunto: 'Ofertas da semana', trecho: 'Só hoje!', arquivos: [] },
    ],
    execucoes: [
      { em: h(0), dias: 3, emails: 42, marcados: 5, baixados: 7, naoReconhecidos: 2, conversas: 12, erros: 0, duracaoMs: 48000 },
      { em: h(1), dias: 3, emails: 38, marcados: 3, baixados: 4, naoReconhecidos: 1, conversas: 9, erros: 1, duracaoMs: 52000 },
    ],
    salvos: {},
  };
  let ignorados: string[] = [];
  const clientes = CLIENTES.map(c => ({ ...c, emails: [...c.emails] }));
  const respostas = new Map<string, RespostaPedida[]>();
  const ouvRespostas = new Map<string, Set<(r: RespostaPedida[]) => void>>();
  const mudar = (novo: Record<string, unknown>) => { doc = { ...doc, ...novo, vigia: { em: agora() } }; o.mudou(); };
  const espera = (ms: number) => new Promise(r => setTimeout(r, ms));
  let caixaEscolhida: CaixaDoGmail = 'robo';
  return {
    exemplos: true,
    caixa: () => caixaEscolhida,
    usarCaixa(c) { caixaEscolhida = c; o.mudou(); },
    estado: () => estadoDoRobo(doc),
    clientes: () => ({ carregados: true, lista: clientes }),
    documentos: () => new Map<number, string>(),
    ignorados: () => ignorados,
    async verificar(dias) {
      mudar({ andamento: { ativo: true, tipo: 'leitura', motivo: 'pedido', fase: 'lendo', feito: 3, total: 10, recentes: [{ em: agora(), texto: 'Lendo os e-mails dos últimos ' + dias + ' dias…' }] } });
      await espera(1500);
      mudar({ andamento: null, ultimaExecucao: agora() });
    },
    async cancelar() { mudar({ andamento: null }); },
    async salvarNoDrive(id, clienteId) {
      await espera(500);
      const salvos = { ...(doc.salvos as Record<string, unknown>), [id]: { em: agora(), pasta: 'Claudio Secretario/2026-09/' + (clientes.find(c => c.id === clienteId)?.nome || 'cliente'), arquivos: 1 } };
      mudar({ salvos });
    },
    async ligarRemetente(clienteId, email) {
      const c = clientes.find(x => x.id === clienteId);
      if (!c) throw new Error('cliente não encontrado');
      if (!c.email) c.email = email.toLowerCase(); else c.emails.push(email.toLowerCase());
      o.mudou();
    },
    async desligarRemetente(id, clienteId, email) {
      const c = clientes.find(x => x.id === clienteId);
      const end = email.toLowerCase();
      if (c) { if (c.email === end) c.email = ''; c.emails = c.emails.filter(x => x !== end); }
      mudar({ caixa: (doc.caixa as Record<string, unknown>[]).map(x => (x.mensagemId === id ? { ...x, clienteId: null, clienteNome: '', candidatos: [] } : x)) });
    },
    async ignorar(email) { ignorados = [...ignorados, email.toLowerCase()]; o.mudou(); },
    async ler(id): Promise<EmailLido> {
      await espera(500);
      const todos = [...(doc.caixa as Record<string, unknown>[]), ...(doc.naoReconhecidos as Record<string, unknown>[]), ...(doc.spam as Record<string, unknown>[])];
      const e = todos.find(x => x.mensagemId === id) || {};
      return {
        texto: String(e.trecho || '') + '\n\nAtenciosamente,\n' + String(e.nome || ''), truncado: false,
        de: String(e.nome || '') + ' <' + String(e.remetente || '') + '>', para: 'nilmacontabilidade@gmail.com', cc: '',
        assunto: String(e.assunto || ''), em: String(e.em || ''),
        anexos: ((e.arquivos as string[]) || []).map(nome => ({ nome, tamanho: 120_000 })),
      };
    },
    async responder(p) {
      const lista = [...(respostas.get(p.mensagemId) || []), { id: String(Date.now()), status: 'enviado', corpo: p.corpo, por: 'você', em: agora() }];
      respostas.set(p.mensagemId, lista);
      for (const f of ouvRespostas.get(p.mensagemId) || []) f(lista);
    },
    respostas(id, aoMudar) {
      if (!ouvRespostas.has(id)) ouvRespostas.set(id, new Set());
      ouvRespostas.get(id)?.add(aoMudar);
      aoMudar(respostas.get(id) || []);
      return () => { ouvRespostas.get(id)?.delete(aoMudar); };
    },
    assinar: o.assinar,
    versao: o.versao,
  };
}
