// O repositório do banco da Área do Cliente com um Firestore de mentira (vi.mock): o que ele ouve, quando a tela vira
// "link inválido" e o que ele grava nas caixas (as chaves exatas das regras). Nada vai ao banco de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoDaArea } from './areaCliente';

type Dados = Record<string, unknown>;
interface Ouvinte { caminho: string; proximo: (s: unknown) => void; erro: (e: { code: string; message: string }) => void; ativo: boolean }

const falso = vi.hoisted(() => ({
  ouvintes: [] as Ouvinte[],
  gravados: [] as { caminho: string; dados: Dados }[],
  recusar: '',
  pdf: [] as Dados[],
  lidos: [] as string[],
  // o login de mentira (a entrada sem o link, 23/12/2026)
  claims: {} as Dados, erroDoLogin: '', saiu: 0, guarda: '', links: {} as Record<string, Dados>,
  auth: {} as Record<string, unknown>,
  // os links que o banco recusa ou não consegue ler (caminho → código do erro) e quem ouve o login
  erroDoLink: {} as Record<string, string>, emails: [] as { para: string; volta?: string }[], errosDoEmail: [] as string[], aoLogin: [] as ((u: unknown) => void)[],
}));

vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({ name: 'cliente' }) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => falso.auth, browserLocalPersistence: 'local', browserSessionPersistence: 'sessao', indexedDBLocalPersistence: 'aparelho',
  onAuthStateChanged: (_a: unknown, f: (u: unknown) => void) => { falso.aoLogin.push(f); return () => { falso.aoLogin = falso.aoLogin.filter(x => x !== f); }; },
  setPersistence: async (_a: unknown, p: string) => { falso.guarda = p; },
  signOut: async () => { falso.saiu++; },
  sendPasswordResetEmail: async (_a: unknown, para: string, x?: { url: string }) => {
    const c = falso.errosDoEmail.shift();
    if (c) throw Object.assign(new Error('x'), { code: c });
    falso.emails.push({ para, volta: x?.url });
  },
  signInWithEmailAndPassword: async () => {
    if (falso.erroDoLogin) throw Object.assign(new Error('x'), { code: falso.erroDoLogin });
    return { user: { getIdTokenResult: async () => ({ claims: falso.claims }) } };
  },
}));
vi.mock('firebase/firestore', () => {
  const ref = (base: { path: string }, ...seg: string[]) => ({ path: [base.path, ...seg].filter(Boolean).join('/') });
  return {
    initializeFirestore: () => ({ path: '' }),
    getFirestore: () => ({ path: '' }),
    doc: ref,
    collection: ref,
    // a consulta fica com o caminho da coleção (o filtro do Registro: documentos com tipo 'dp', ou os pedaços de um)
    query: (r: { path: string }) => r,
    where: () => null,
    serverTimestamp: () => 'HORA-DO-SERVIDOR',
    onSnapshot: (r: { path: string }, proximo: Ouvinte['proximo'], erro: Ouvinte['erro']) => {
      const o = { caminho: r.path, proximo, erro, ativo: true };
      falso.ouvintes.push(o);
      return () => { o.ativo = false; };
    },
    addDoc: async (r: { path: string }, dados: Dados) => {
      if (falso.recusar) throw Object.assign(new Error('recusado'), { code: falso.recusar });
      falso.gravados.push({ caminho: r.path, dados });
      return { id: 'pedido' + falso.gravados.length };
    },
    getDoc: async (r: { path: string }) => { falso.lidos.push(r.path); if (falso.erroDoLink[r.path]) throw Object.assign(new Error('x'), { code: falso.erroDoLink[r.path] }); const x = falso.links[r.path]; return { exists: () => !!x, get: (k: string) => x?.[k], data: () => x }; },
    getDocs: async (r: { path: string }) => { falso.lidos.push(r.path); return { docs: falso.pdf.map((x, i) => ({ id: String(i), data: () => x })) }; },
  };
});

const { criarRepoAreaClienteFirestore } = await import('./areaCliente.firestore');

const TOKEN = '0123456789abcdef'.repeat(3).slice(0, 40);
const RAIZ = 'areasCliente/' + TOKEN;
const docSnap = (dados: Dados | null) => ({ exists: () => dados != null, get: (k: string) => dados?.[k], data: () => dados });
const colSnap = (docs: Record<string, Dados>) => ({ docs: Object.entries(docs).map(([id, x]) => ({ id, data: () => x })) });
const ouvinte = (caminho: string) => falso.ouvintes.find(o => o.caminho === caminho && o.ativo)!;

const CHAMADO = { id: 'c1', tipo: 'ferias', titulo: 'Férias', situacao: 'respondido', mensagens: [
  { de: 'cliente', autor: 'Você', texto: 'Posso?', em: '2026-10-10T09:00:00.000Z' },
  { de: 'escritorio', autor: 'Escritório', texto: 'Pode.', em: '2026-10-10T10:00:00.000Z' },
] };

/** abre o link e entrega o espelho inteiro; devolve as telas que a tela recebeu */
function abrirComEspelho(repo: ReturnType<typeof criarRepoAreaClienteFirestore>) {
  const telas: EstadoDaArea[] = [];
  const parar = repo.assinar(TOKEN, e => telas.push(e));
  ouvinte(RAIZ).proximo(docSnap({ codigos: [58], nome: 'Padaria Boa', criadoPor: 'Fulano' }));
  ouvinte(RAIZ + '/resumo/atual').proximo(docSnap({ empresas: [{ codigo: 58, nome: 'Padaria Boa Ltda', cnpj: '12345678000190' }], escritorio: { whatsapp: '(38) 9138-3638' }, atualizadoEm: '2026-10-17T10:00:00.000Z' }));
  ouvinte(RAIZ + '/guias').proximo(colSnap({ 'das-2026-09-58': { id: 'das-2026-09-58', tipo: 'DAS', competencia: '2026-09', vencimento: '20/10/2026', valor: 432.1, situacao: 'a vencer', temPdf: true } }));
  ouvinte(RAIZ + '/agenda').proximo(colSnap({ '2026-10': { mes: '2026-10', itens: [{ id: 'das', nome: 'DAS do Simples Nacional', vence: '2026-10-20', situacao: 'a fazer' }], atualizadoEm: 'x' } }));
  ouvinte(RAIZ + '/envios').proximo(colSnap({ e1: { id: 'e1', nome: 'extrato.pdf', tipo: 'extrato', tamanho: 10, recebidoEm: '2026-10-17T09:00:00.000Z' } }));
  ouvinte(RAIZ + '/chamados').proximo(colSnap({ c1: CHAMADO }));
  ouvinte(RAIZ + '/resumo/pessoal').proximo(docSnap(null));
  ouvinte(RAIZ + '/documentos').proximo(colSnap({}));
  ouvinte(RAIZ + '/resumo/faturamento').proximo(docSnap(null));
  ouvinte(RAIZ + '/resumo/marca').proximo(docSnap(null));
  return { telas, parar };
}

beforeEach(() => {
  falso.ouvintes.length = 0; falso.gravados.length = 0; falso.recusar = ''; falso.pdf.length = 0; falso.lidos.length = 0;
});

describe('abrir o link', () => {
  it('token que não é de 40 hex: link inválido sem ir ao banco', () => {
    const telas: EstadoDaArea[] = [];
    criarRepoAreaClienteFirestore().assinar('nao-e-token', e => telas.push(e));
    expect(falso.ouvintes).toHaveLength(0);
    expect(telas).toEqual([expect.objectContaining({ carregado: true, valido: false, erro: '' })]);
  });

  it('link que não existe (o banco recusa): link inválido, e só o documento do link foi pedido', () => {
    const telas: EstadoDaArea[] = [];
    criarRepoAreaClienteFirestore().assinar(TOKEN, e => telas.push(e));
    expect(falso.ouvintes.map(o => o.caminho)).toEqual([RAIZ]);
    ouvinte(RAIZ).erro({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
    expect(telas).toEqual([expect.objectContaining({ carregado: true, valido: false, erro: '' })]);
    expect(falso.ouvintes.filter(o => o.ativo)).toHaveLength(0);
  });

  it('outro erro do banco não vira "link inválido": a tela diz para tentar depois', () => {
    const telas: EstadoDaArea[] = [];
    criarRepoAreaClienteFirestore().assinar(TOKEN, e => telas.push(e));
    ouvinte(RAIZ).erro({ code: 'resource-exhausted', message: 'cota' });
    expect(telas[0]).toMatchObject({ carregado: true, valido: false });
    expect(telas[0].erro).toMatch(/Tente de novo/);
  });

  it('link bom: ouve o espelho e só mostra quando tudo chegou; nada do documento do link além do nome', () => {
    const { telas } = abrirComEspelho(criarRepoAreaClienteFirestore());
    expect(falso.ouvintes.map(o => o.caminho).sort()).toEqual([RAIZ, RAIZ + '/agenda', RAIZ + '/chamados', RAIZ + '/envios', RAIZ + '/guias', RAIZ + '/resumo/atual', RAIZ + '/resumo/pessoal', RAIZ + '/documentos', RAIZ + '/documentos', RAIZ + '/documentos', RAIZ + '/documentos', RAIZ + '/resumo/faturamento', RAIZ + '/resumo/marca', RAIZ + '/resumo/certificado', RAIZ + '/resumo/relacao', RAIZ + '/resumo/pendencias', RAIZ + '/resumo/comunicados', RAIZ + '/resumo/tickets', RAIZ + '/resumo/atendimentos', RAIZ + '/resumo/ficha', RAIZ + '/resumo/entregas', RAIZ + '/resumo/parcelamentos'].sort()); // o certificado (17/11/2026, ficha certificado-digital)
    // antes dos dados, só o aviso de que está abrindo (o esqueleto), sem nada da empresa
    expect(telas).toHaveLength(2);
    expect(telas[0]).toMatchObject({ carregado: false, abrindo: true, valido: false, resumo: null, guias: [] });
    const e = telas[1];
    expect(e).toMatchObject({ carregado: true, valido: true, exemplos: false, secoes: { documentos: false, dp: true, pagas: false } });
    expect(e.resumo?.empresas).toEqual([{ codigo: 58, nome: 'Padaria Boa Ltda', cnpj: '12.345.678/0001-90' }]);
    expect(e.guias.map(g => g.id)).toEqual(['das-2026-09-58']);
    expect(e.agenda[0].itens).toHaveLength(1);
    expect(e.envios.map(x => x.id)).toEqual(['e1']);
    expect(e.chamados.map(c => c.id)).toEqual(['c1']);
    expect(JSON.stringify(e)).not.toContain('Fulano');
  });

  // (17/11/2026) as partes que não seguram a tela chegam à tela: o certificado, o que falta mandar e os pedidos do Mandei
  // (antes eram lidas e ficavam de fora do estado)
  it('o certificado, o que falta mandar e os pedidos do Mandei chegam à tela', () => {
    const { telas } = abrirComEspelho(criarRepoAreaClienteFirestore());
    ouvinte(RAIZ + '/resumo/certificado').proximo(docSnap({ tipo: 'A1', titular: 'Padaria Boa Ltda', validoAte: '2026-12-10', atualizadoEm: 'x' }));
    ouvinte(RAIZ + '/resumo/pendencias').proximo(docSnap({ itens: [{ id: 'extrato-2026-10', titulo: 'Extrato bancário de outubro', tipo: 'extrato', competencia: '2026-10' }], competencia: '2026-10', atualizadoEm: 'x' }));
    ouvinte(RAIZ + '/resumo/tickets').proximo(docSnap({ tickets: [{ codigo: 'AAAAAAAAAAAAAAAAAAAAAAAA', numero: '#0003', assunto: 'Saldos', validoAte: '2026-11-25', total: 2, faltam: 1, refazer: 0 }], atualizadoEm: 'x' }));
    const e = telas.at(-1)!;
    expect(e.certificado?.validoAte).toBe('2026-12-10');
    expect(e.avisos.map(a => a.id)).toEqual(['extrato-2026-10']);
    expect(e.tickets.map(t => t.codigo)).toEqual(['AAAAAAAAAAAAAAAAAAAAAAAA']);
  });

  it('revogado com a página aberta: a tela vira "link inválido" e para de ouvir', () => {
    const { telas } = abrirComEspelho(criarRepoAreaClienteFirestore());
    ouvinte(RAIZ).erro({ code: 'permission-denied', message: 'x' });
    expect(telas.at(-1)).toMatchObject({ valido: false });
    expect(falso.ouvintes.filter(o => o.ativo)).toHaveLength(0);
  });
});

describe('o que o cliente manda', () => {
  it('abrir chamado: a caixa areaClienteChamados com as chaves da regra; aparece na hora como aberto', async () => {
    const repo = criarRepoAreaClienteFirestore();
    const { telas } = abrirComEspelho(repo);
    const id = await repo.abrirChamado(TOKEN, { tipo: 'documento', texto: 'Preciso da CND estadual', foto: 'AAAA' });
    expect(id).toBe('pedido1');
    expect(falso.gravados).toEqual([{ caminho: 'areaClienteChamados', dados: { token: TOKEN, tipo: 'documento', titulo: 'Preciso da CND estadual', texto: 'Preciso da CND estadual', criadoEm: 'HORA-DO-SERVIDOR' } }]);
    expect(telas.at(-1)!.chamados[0]).toMatchObject({ id: 'pedido1', situacao: 'aberto' });
    // o robô processou: o espelho traz o chamado com o mesmo id e ele não aparece duas vezes
    ouvinte(RAIZ + '/chamados').proximo(colSnap({ c1: CHAMADO, pedido1: { ...CHAMADO, id: 'pedido1', tipo: 'documento', situacao: 'aberto', mensagens: [CHAMADO.mensagens[0]] } }));
    expect(telas.at(-1)!.chamados.filter(c => c.id === 'pedido1')).toHaveLength(1);
  });

  it('responder: o id e o tipo do chamado, sem título', async () => {
    const repo = criarRepoAreaClienteFirestore();
    const { telas } = abrirComEspelho(repo);
    await repo.responderChamado(TOKEN, 'c1', ' Obrigado ');
    expect(falso.gravados[0]).toEqual({ caminho: 'areaClienteChamados', dados: { token: TOKEN, chamadoId: 'c1', tipo: 'ferias', texto: 'Obrigado', criadoEm: 'HORA-DO-SERVIDOR' } });
    expect(telas.at(-1)!.chamados[0].mensagens.at(-1)).toMatchObject({ de: 'cliente', texto: 'Obrigado' });
    await expect(repo.responderChamado(TOKEN, 'nao-existe', 'oi')).rejects.toThrow(/ainda não chegou/);
  });

  // (29/12/2026, a integração com o nads) a relação de documentos do mês chega pelo espelho, como o robô grava a partir do
  // cadastro; sem o documento (o checklist desligado na empresa), não há relação e o Enviar documento é a janela de sempre
  it('a relação de documentos chega por resumo/relacao, com o visto da equipe; sem ela, a janela de sempre', async () => {
    const { areaCliente: ac, empresas: em } = await import('@nads/core');
    const { telas } = abrirComEspelho(criarRepoAreaClienteFirestore());
    expect(telas.at(-1)!.relacao).toBeNull();
    const banco = { id: 'sicoob-0001-123456', marca: 'sicoob', nome: 'Sicoob', agencia: '0001', conta: '123456', contaContabil: '10201' };
    let cadastro = em.cadastro.ligarRelacaoNaArea({ ...em.cadastro.cadastroVazio('Padaria Boa Ltda', 999999), fiscal: { segmentos: ['comercio'] } }, true, [banco], 'Fulano', new Date('2026-12-29T15:00:00Z'));
    const doRobo = () => ({ ...ac.relacaoDoDocumentoDoCadastro(999999, em.cadastro.documentoDoCadastro(cadastro), new Date(2026, 11, 29)), atualizadoEm: 'x' });
    ouvinte(RAIZ + '/resumo/relacao').proximo(docSnap(doRobo()));
    const itens = () => { const r = telas.at(-1)!.relacao!; return ac.relacaoDaEmpresa(r, r.desmarcados, '2026-11'); };
    expect(itens().map(i => i.id)).toEqual(['entradas', 'saidas', 'extrato-sicoob-0001-123456', 'comprovantes-sicoob-0001-123456', 'distribuicao']);
    expect(JSON.stringify(telas.at(-1)!.relacao)).not.toContain('10201');
    // a equipe confere as notas de entrada na Relação do mês: o robô regrava e o cliente vê o visto
    cadastro = em.cadastro.conferirNaRelacao(cadastro, '2026-11', { id: 'entradas', rotulo: 'Notas de entrada' }, true, 'Fulano', new Date('2026-12-29T16:00:00Z'));
    ouvinte(RAIZ + '/resumo/relacao').proximo(docSnap(doRobo()));
    const r = telas.at(-1)!.relacao!;
    expect(ac.situacaoDoItem(telas.at(-1)!.envios, 'entradas', '2026-11', r.conferidos.includes('2026-11:entradas'))).toBe('conferido');
    expect(ac.andamentoDaRelacao(itens(), telas.at(-1)!.envios, '2026-11', r.conferidos).feitos).toBe(1);
    // o escritório desligou o checklist: o robô apaga o documento e o cliente volta para a janela de sempre
    ouvinte(RAIZ + '/resumo/relacao').proximo(docSnap(null));
    expect(telas.at(-1)!.relacao).toBeNull();
  });

  it('o arquivo do checklist vai para a mesma caixa, com o item e o mês no nome (cabe na regra do banco)', async () => {
    const { areaCliente: ac } = await import('@nads/core');
    const repo = criarRepoAreaClienteFirestore();
    const nome = ac.prefixoDaRelacao('comprovantes-sicoob-0001-123456', '2026-11') + ac.nomeDoPacote(1200, 3, 12);
    await repo.enviar(TOKEN, 'comprovante', [new File([new Uint8Array([0x50, 0x4b, 3, 4])], nome, { type: 'application/zip' })]);
    await repo.enviar(TOKEN, 'outro', [new File([new TextEncoder().encode('%PDF-1.4')], ac.prefixoDaRelacao('conta-nova', '2026-11') + 'contrato.pdf')]);
    expect(falso.gravados.map(g => [g.caminho, g.dados.nome, g.dados.tipo, g.dados.mime])).toEqual([
      ['areaClienteEnvios', 'Relação 11-2026 comprovantes-sicoob-0001-123456 - 1200 arquivos (03 de 12).zip', 'comprovante', 'application/zip'],
      ['areaClienteEnvios', 'Relação 11-2026 conta-nova - contrato.pdf', 'outro', 'application/pdf'],
    ]);
    expect(falso.gravados.every(g => String(g.dados.nome).length <= 200)).toBe(true);
  });

  it('enviar: areaClienteEnvios com o mime pela extensão e o arquivo em base64', async () => {
    const repo = criarRepoAreaClienteFirestore();
    const bytes = new TextEncoder().encode('%PDF-1.4 teste');
    await repo.enviar(TOKEN, 'extrato', [new File([bytes], 'Extrato Outubro.PDF', { type: '' })]);
    expect(falso.gravados).toHaveLength(1);
    const { caminho, dados } = falso.gravados[0];
    expect(caminho).toBe('areaClienteEnvios');
    expect(Object.keys(dados).sort()).toEqual(['base64', 'criadoEm', 'mime', 'nome', 'tamanho', 'tipo', 'token']);
    expect(dados).toMatchObject({ token: TOKEN, nome: 'Extrato Outubro.PDF', tipo: 'extrato', mime: 'application/pdf', tamanho: bytes.length, criadoEm: 'HORA-DO-SERVIDOR' });
    expect(atob(dados.base64 as string)).toBe('%PDF-1.4 teste');
  });

  it('arquivo grande ou de outro tipo: nada vai ao banco (nem os bons do mesmo lote)', async () => {
    const repo = criarRepoAreaClienteFirestore();
    const bom = new File([new Uint8Array(10)], 'a.pdf');
    await expect(repo.enviar(TOKEN, 'extrato', [bom, new File([new Uint8Array(716801)], 'b.pdf')])).rejects.toThrow(/700 KB/);
    await expect(repo.enviar(TOKEN, 'extrato', [new File([new Uint8Array(10)], 'c.exe')])).rejects.toThrow(/só aceitamos/);
    expect(falso.gravados).toHaveLength(0);
  });

  it('o banco recusa (link revogado): a mensagem em português', async () => {
    const repo = criarRepoAreaClienteFirestore();
    falso.recusar = 'permission-denied';
    await expect(repo.abrirChamado(TOKEN, { tipo: 'duvida', texto: 'oi' })).rejects.toThrow('Este link não vale mais. Peça um novo ao escritório.');
    falso.recusar = 'unavailable';
    await expect(repo.enviar(TOKEN, 'nota', [new File([new Uint8Array(4)], 'n.xml')])).rejects.toThrow(/Confira a internet/);
  });
});

describe('o PDF da guia', () => {
  it('junta os pedaços (n de 0) e dá o nome pela guia', async () => {
    const repo = criarRepoAreaClienteFirestore();
    abrirComEspelho(repo);
    falso.pdf.push({ base64: btoa('meio'), n: 1, total: 2 }, { base64: btoa('%PDF-'), n: 0, total: 2 });
    const r = await repo.baixarGuia(TOKEN, 'das-2026-09-58');
    expect(falso.lidos).toEqual([RAIZ + '/guias/das-2026-09-58/pdf']);
    expect(r?.nome).toBe('guia-das-2026-09.pdf');
    expect(await r!.arquivo.text()).toBe('%PDF-meio');
  });
  it('faltando pedaço ou com id estranho: null (a tela avisa)', async () => {
    const repo = criarRepoAreaClienteFirestore();
    falso.pdf.push({ base64: btoa('x'), n: 1, total: 2 });
    expect(await repo.baixarGuia(TOKEN, 'g1')).toBeNull();
    expect(await repo.baixarGuia(TOKEN, '../segredo')).toBeNull();
  });
});

describe('o Registro (12/11/2026)', () => {
  it('os funcionários e os documentos do DP do espelho; o CPF sem máscara fica de fora; a aba aparece', () => {
    const telas: EstadoDaArea[] = [];
    const repo = criarRepoAreaClienteFirestore();
    repo.assinar(TOKEN, e => telas.push(e));
    ouvinte(RAIZ).proximo(docSnap({ codigos: [58], nome: 'Padaria Boa' }));
    ouvinte(RAIZ + '/resumo/atual').proximo(docSnap(null));
    for (const c of ['guias', 'agenda', 'envios', 'chamados']) ouvinte(RAIZ + '/' + c).proximo(colSnap({}));
    ouvinte(RAIZ + '/resumo/pessoal').proximo(docSnap({ competencia: '2026-10', total: 2000, atualizadoEm: 'x', funcionarios: [
      { id: 'f1', nome: 'MARIA SOUZA', cpf: '***.456.789-**', matricula: '1', remuneracao: 2000, desde: '2026-08', ultimo: '2026-10', ativo: true },
      { id: 'f2', nome: 'VAZOU', cpf: '123.456.789-09', matricula: '2', remuneracao: 1, desde: '2026-08', ultimo: '2026-10', ativo: true },
    ] }));
    ouvinte(RAIZ + '/resumo/marca').proximo(docSnap({ logo: 'data:image/svg+xml;base64,PHN2Zz4=' }));
    ouvinte(RAIZ + '/resumo/faturamento').proximo(docSnap({ fonte: 'SIEG', atualizadoEm: 'x', empresas: [{ codigo: 58, nome: 'Padaria', meses: [{ competencia: '2026-10', nfe: 800, nfce: null, notas: 3, total: 800, variacao: null }, { competencia: 'ruim' }] }] }));
    expect(telas.filter(x => x.carregado)).toHaveLength(0);
    ouvinte(RAIZ + '/documentos').proximo(colSnap({
      'dp-a': { tipo: 'dp', id: 'dp-a', nome: 'Folha de pagamento 10-2026.pdf', categoria: 'folha', competencia: '2026-10', tamanho: 1000, funcionario: '', partes: 1 },
      'dp-a~0': { base64: 'AAAA', n: 0, total: 1, de: 'dp-a' },
    }));
    const e = telas[telas.length - 1];
    expect(e.secoes.dp).toBe(true);
    expect(e.pessoal?.funcionarios.map(f => [f.nome, f.cpf])).toEqual([['MARIA SOUZA', '***.456.789-**'], ['VAZOU', '']]);
    expect(e.documentosDp.map(d => [d.id, d.categoria])).toEqual([['dp-a', 'folha']]);
    expect(e.faturamento?.empresas[0].meses.map(m => [m.competencia, m.total])).toEqual([['2026-10', 800]]);
    // a logo em SVG não passa (pode carregar código): o topo fica com o ícone
    expect(e.logo).toBeNull();
  });

  it('baixar o documento do DP: os pedaços dele, com o nome e o tipo pelo arquivo', async () => {
    const repo = criarRepoAreaClienteFirestore();
    repo.assinar(TOKEN, () => undefined);
    ouvinte(RAIZ).proximo(docSnap({ codigos: [58], nome: 'Padaria Boa' }));
    ouvinte(RAIZ + '/resumo/atual').proximo(docSnap(null));
    for (const c of ['guias', 'agenda', 'envios', 'chamados']) ouvinte(RAIZ + '/' + c).proximo(colSnap({}));
    ouvinte(RAIZ + '/resumo/pessoal').proximo(docSnap(null));
    ouvinte(RAIZ + '/resumo/faturamento').proximo(docSnap(null));
  ouvinte(RAIZ + '/resumo/marca').proximo(docSnap(null));
    ouvinte(RAIZ + '/documentos').proximo(colSnap({ 'dp-x': { tipo: 'dp', id: 'dp-x', nome: 'Cartão de ponto - Elisene.xlsx', categoria: 'ponto', competencia: '2026-10', tamanho: 3, funcionario: '', partes: 1 } }));
    falso.pdf.push({ base64: btoa('abc'), n: 0, total: 1, de: 'dp-x' });
    const r = await repo.baixarDocumentoDp(TOKEN, 'dp-x');
    expect(r?.nome).toBe('Cartão de ponto - Elisene.xlsx');
    expect(r?.arquivo.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(falso.lidos).toEqual([RAIZ + '/documentos']);
    expect(await repo.baixarDocumentoDp(TOKEN, '../outro')).toBeNull();
  });
});

describe('o que o cliente mandou (28/12/2026)', () => {
  const PEDACO = { base64: btoa('abc'), n: 0, total: 1, de: 'e1' };
  const espera = () => new Promise(r => setTimeout(r, 0));
  it('já no espelho: abre direto, com o nome do recibo, sem pedir ao robô', async () => {
    const repo = criarRepoAreaClienteFirestore();
    abrirComEspelho(repo);
    falso.pdf.push(PEDACO);
    const r = await repo.baixarEnviado(TOKEN, 'e1');
    expect(r).toMatchObject({ nome: 'extrato.pdf' });
    expect('arquivo' in r && await r.arquivo.text()).toBe('abc');
    expect(falso.gravados).toEqual([]);
  });
  it('mandado antes: pede ao robô, com a marca que não vira solicitação, e abre quando chega', async () => {
    const repo = criarRepoAreaClienteFirestore();
    abrirComEspelho(repo);
    const indo = repo.baixarEnviado(TOKEN, 'e1');
    await espera();
    expect(falso.gravados).toEqual([{ caminho: 'areaClienteChamados', dados: { token: TOKEN, tipo: 'documento', titulo: 'DOCUMENTO DO DP', texto: 'docdp:e1', criadoEm: 'HORA-DO-SERVIDOR' } }]);
    falso.pdf.push(PEDACO);
    ouvinte(RAIZ + '/documentos/e1').proximo(docSnap(null));
    ouvinte(RAIZ + '/documentos/e1').proximo(docSnap({ tipo: 'mandado', partes: 1 }));
    expect(await indo).toMatchObject({ nome: 'extrato.pdf' });
  });
  it('o erro do robô chega à tela; o erro velho não conta', async () => {
    const repo = criarRepoAreaClienteFirestore();
    abrirComEspelho(repo);
    const indo = repo.baixarEnviado(TOKEN, 'e1');
    await espera();
    ouvinte(RAIZ + '/documentos/e1').proximo(docSnap({ partes: 0, erro: 'velho', atualizadoEm: '2026-01-01T00:00:00.000Z' }));
    ouvinte(RAIZ + '/documentos/e1').proximo(docSnap({ partes: 0, erro: 'Em outra pasta.', atualizadoEm: new Date().toISOString() }));
    expect(await indo).toEqual({ erro: 'Em outra pasta.' });
  });
});

// o modo desenvolvedor do nads (13/11/2026): a Área do Cliente aberta dentro da Tarefas lê o banco, mas nada sai dela
describe('no modo desenvolvedor', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'nads-modo-desenvolvedor' ? '1' : null) });
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('lê o espelho do link como sempre', () => {
    const { telas } = abrirComEspelho(criarRepoAreaClienteFirestore());
    expect(telas.at(-1)).toMatchObject({ carregado: true, valido: true });
  });

  it('solicitação, resposta, envio e pedido de DANFE: nada chega às caixas do banco', async () => {
    const repo = criarRepoAreaClienteFirestore();
    const { telas } = abrirComEspelho(repo);
    await expect(repo.abrirChamado(TOKEN, { tipo: 'documento', texto: 'Preciso da CND estadual' })).rejects.toThrow('Modo desenvolvedor: nada foi enviado.');
    await expect(repo.responderChamado(TOKEN, 'c1', 'Obrigado')).rejects.toThrow('Modo desenvolvedor: nada foi enviado.');
    await expect(repo.enviar(TOKEN, 'extrato', [new File([new Uint8Array(10)], 'a.pdf')])).rejects.toThrow('Modo desenvolvedor: nada foi enviado.');
    // a DANFE que ainda não está no espelho seria pedida ao robô: o pedido não sai
    const chave = '31' + '2610' + '11222333000181' + '55' + '001' + '000001842' + '1' + '12345678' + '9';
    await expect(repo.pedirDanfe(TOKEN, chave)).resolves.toEqual({ erro: 'Modo desenvolvedor: nada foi enviado.' });
    expect(falso.gravados).toEqual([]);
    // e a tela não mostra como enviado o que não foi
    expect(telas.at(-1)!.chamados.map(c => c.id)).toEqual(['c1']);
  });
});

// a empresa de teste (13/11/2026: "quero que a personaly company sempre fique com dados de teste")
describe('o link da PERSONALY COMPANY (código 9999)', () => {
  it('mostra os dados de exemplo, para de ouvir o banco e nada do que se faz ali vai para as caixas', async () => {
    const { criarRepoAreaClienteMemoria, TOKEN_DE_EXEMPLO } = await import('./areaCliente.memoria');
    const repo = criarRepoAreaClienteFirestore(undefined, { repo: criarRepoAreaClienteMemoria(), token: TOKEN_DE_EXEMPLO });
    const telas: EstadoDaArea[] = [];
    const parar = repo.assinar(TOKEN, e => telas.push(e));
    ouvinte(RAIZ).proximo(docSnap({ codigos: [9999], nome: 'PERSONALY COMPANY' }));
    const e = telas.at(-1)!;
    expect(e).toMatchObject({ carregado: true, valido: true, exemplos: true });
    expect(e.resumo?.empresas[0].nome).toBe('Personaly Company');
    expect(e.guias.length).toBeGreaterThan(0);
    // nada mais do banco: o link e o resto do espelho deixam de ser ouvidos
    expect(falso.ouvintes.filter(o => o.ativo)).toHaveLength(0);
    const id = await repo.abrirChamado(TOKEN, { tipo: 'documento', texto: 'Teste da Personaly' });
    await repo.enviar(TOKEN, 'extrato', [new File([new Uint8Array(10)], 'a.pdf')]);
    expect(falso.gravados).toEqual([]);
    expect(telas.at(-1)!.chamados.some(c => c.id === id)).toBe(true);
    parar();
  });

  it('outra empresa continua no banco', async () => {
    const { criarRepoAreaClienteMemoria, TOKEN_DE_EXEMPLO } = await import('./areaCliente.memoria');
    const repo = criarRepoAreaClienteFirestore(undefined, { repo: criarRepoAreaClienteMemoria(), token: TOKEN_DE_EXEMPLO });
    abrirComEspelho(repo);
    await repo.abrirChamado(TOKEN, { tipo: 'documento', texto: 'Preciso da CND estadual' });
    expect(falso.gravados.map(g => g.caminho)).toEqual(['areaClienteChamados']);
  });
});

describe('a entrada sem o link (23/12/2026)', () => {
  const OUTRO = 'f'.repeat(40);
  beforeEach(() => {
    falso.claims = { cliente: true, a: [TOKEN, OUTRO] }; falso.erroDoLogin = ''; falso.saiu = 0; falso.guarda = ''; falso.erroDoLink = {};
    falso.links = { [RAIZ]: { nome: 'Padaria Boa' }, ['areasCliente/' + OUTRO]: { nome: 'Mercado Bom' } };
  });
  it('devolve as empresas do login e guarda o login só nesta aba quando a pessoa não marcou', async () => {
    const repo = criarRepoAreaClienteFirestore();
    expect(await repo.entrarSemLink(' Maria@x.com ', 's', false)).toEqual([{ token: TOKEN, nome: 'Padaria Boa' }, { token: OUTRO, nome: 'Mercado Bom' }]);
    expect(falso.guarda).toBe('sessao');
    // sem o indexedDB (o Node do teste, um navegador antigo): a guarda do localStorage
    await repo.entrarSemLink('maria@x.com', 's', true);
    expect(falso.guarda).toBe('local');
    // no navegador: a guarda padrão do login, a que as outras abas acompanham
    vi.stubGlobal('indexedDB', {});
    try { await repo.entrarSemLink('maria@x.com', 's', true); } finally { vi.unstubAllGlobals(); }
    expect(falso.guarda).toBe('aparelho');
  });
  it('o link apagado não entra na lista: o banco recusa a leitura dele, não devolve um documento vazio', async () => {
    delete falso.links['areasCliente/' + OUTRO];
    falso.erroDoLink = { ['areasCliente/' + OUTRO]: 'permission-denied' };
    expect(await criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).toEqual([{ token: TOKEN, nome: 'Padaria Boa' }]);
    // todos apagados: é como não abrir nenhuma empresa
    falso.erroDoLink[RAIZ] = 'permission-denied';
    await expect(criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).rejects.toThrow(/ainda não abre nenhuma empresa/);
  });
  it('a falha de rede ao ler o nome não tira a empresa da lista', async () => {
    falso.erroDoLink = { ['areasCliente/' + OUTRO]: 'unavailable' };
    expect(await criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).toEqual([{ token: TOKEN, nome: 'Padaria Boa' }, { token: OUTRO, nome: 'Sua empresa' }]);
  });
  it('entrou e a conferência falhou em seguida: sai, para não ficar um login pela metade', async () => {
    const original = falso.claims;
    Object.defineProperty(falso, 'claims', { configurable: true, get() { throw Object.assign(new Error('rede'), { code: 'auth/network-request-failed' }); } });
    try { await expect(criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', false)).rejects.toThrow(/Sem internet/); }
    finally { Object.defineProperty(falso, 'claims', { configurable: true, writable: true, value: original }); }
    expect(falso.saiu).toBe(1);
  });
  it('conta da equipe ou sem empresa: a mesma frase, e sai na hora', async () => {
    for (const claims of [{}, { admin: true, a: [TOKEN] }, { cliente: true, a: [] }]) {
      falso.claims = claims; falso.saiu = 0;
      await expect(criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).rejects.toThrow(/ainda não abre nenhuma empresa/);
      expect(falso.saiu).toBe(1);
    }
  });
  it('não conta se o e-mail existe', async () => {
    for (const c of ['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-email', 'auth/user-disabled', 'auth/invalid-credential']) {
      falso.erroDoLogin = c;
      await expect(criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).rejects.toThrow('E-mail ou senha não conferem.');
    }
    falso.erroDoLogin = 'auth/too-many-requests';
    await expect(criarRepoAreaClienteFirestore().entrarSemLink('a@b.com', 's', true)).rejects.toThrow(/Muitas tentativas/);
  });
});

describe('criar a senha sem o link (24/12/2026)', () => {
  const pedir = (email: string) => criarRepoAreaClienteFirestore().criarSenhaSemLink(email);
  // o de baixo é a reserva: a caixa do robô recusa e vai o e-mail do Firebase
  beforeEach(() => { falso.emails = []; falso.errosDoEmail = []; falso.recusar = 'permission-denied'; });
  afterEach(() => { falso.recusar = ''; });
  it('pede ao robô só com o e-mail (as chaves exatas da regra), sem o e-mail do Firebase', async () => {
    falso.recusar = '';
    await pedir(' Maria@X.com ');
    expect(falso.gravados.map(g => [g.caminho, Object.keys(g.dados).sort(), g.dados.email])).toEqual([['areaClienteSenhas', ['criadoEm', 'email'], 'maria@x.com']]);
    expect(falso.emails).toEqual([]);
  });
  it('a caixa recusou: manda o e-mail do Firebase, com a volta para a tela de entrar', async () => {
    await pedir(' Maria@X.com ');
    expect(falso.emails).toEqual([{ para: 'maria@x.com', volta: 'https://cliente.nilmacontabilidade.com/cliente' }]);
    expect(falso.gravados).toEqual([]);
  });
  it('não conta se o e-mail existe', async () => {
    for (const c of ['auth/user-not-found', 'auth/user-disabled']) { falso.errosDoEmail = [c]; await expect(pedir('a@b.com')).resolves.toBeUndefined(); }
    // a segunda tentativa, sem a volta, também não
    falso.errosDoEmail = ['auth/unauthorized-continue-uri', 'auth/user-not-found'];
    await expect(pedir('a@b.com')).resolves.toBeUndefined();
    expect(falso.emails).toEqual([]);
  });
  it('domínio da volta recusado: manda sem ela; muitas tentativas e e-mail torto: diz', async () => {
    falso.errosDoEmail = ['auth/unauthorized-continue-uri'];
    await pedir('a@b.com');
    expect(falso.emails).toEqual([{ para: 'a@b.com', volta: undefined }]);
    falso.errosDoEmail = ['auth/too-many-requests'];
    await expect(pedir('a@b.com')).rejects.toThrow(/Muitas tentativas/);
    await expect(pedir('torto')).rejects.toThrow(/não parece certo/);
  });
});

describe('o link que pede senha (24/12/2026: a tela de senha não pisca para quem já entrou)', () => {
  const abrir = () => {
    const telas: EstadoDaArea[] = [];
    const parar = criarRepoAreaClienteFirestore().assinar(TOKEN, e => telas.push(e));
    ouvinte(RAIZ).proximo(docSnap({ codigos: [58], nome: 'Padaria Boa', exigeSenha: true }));
    return { telas, parar };
  };
  /** o login responde (null = ninguém conectado) e as promessas andam */
  const responder = async (u: unknown) => { falso.aoLogin.forEach(f => f(u)); await new Promise(r => setTimeout(r, 0)); };
  const conectado = (claims: Dados) => ({ getIdTokenResult: async () => ({ claims }) });
  beforeEach(() => { falso.aoLogin = []; });

  it('espera o login responder; sem ninguém conectado, pede a senha', async () => {
    const { telas, parar } = abrir();
    expect(telas).toEqual([]);
    await responder(null);
    expect(telas).toEqual([expect.objectContaining({ carregado: true, valido: true, pedeLogin: { nome: 'Padaria Boa' } })]);
    parar();
  });

  it('quem já entrou e abre este link vai direto ao espelho, sem a tela de senha', async () => {
    const { telas, parar } = abrir();
    await responder(conectado({ cliente: true, a: [TOKEN] }));
    expect(telas).toEqual([expect.objectContaining({ carregado: false, abrindo: true, pedeLogin: null })]);
    expect(falso.ouvintes.some(o => o.ativo && o.caminho === RAIZ + '/resumo/atual')).toBe(true);
    parar();
  });

  it('o login que não abre este link, ou a conferência que falha, cai na tela de senha', async () => {
    const um = abrir();
    await responder(conectado({ cliente: true, a: ['f'.repeat(40)] }));
    expect(um.telas).toEqual([expect.objectContaining({ pedeLogin: { nome: 'Padaria Boa' } })]);
    um.parar();
    falso.ouvintes.length = 0;
    const dois = abrir();
    await responder({ getIdTokenResult: async () => { throw new Error('rede'); } });
    expect(dois.telas).toEqual([expect.objectContaining({ pedeLogin: { nome: 'Padaria Boa' } })]);
    dois.parar();
  });

  it('o login que demora a responder não segura a tela: a senha aparece depois da espera', () => {
    vi.useFakeTimers();
    try {
      const { telas, parar } = abrir();
      vi.advanceTimersByTime(5900);
      expect(telas).toEqual([]);
      vi.advanceTimersByTime(200);
      expect(telas).toEqual([expect.objectContaining({ pedeLogin: { nome: 'Padaria Boa' } })]);
      parar();
    } finally { vi.useRealTimers(); }
  });
});

describe('o login desta aba e o do aparelho (revisão de 24/12/2026)', () => {
  /** um sessionStorage de mentira (o teste roda no Node) */
  function aba(inicio: Record<string, string>) {
    const m = new Map(Object.entries(inicio));
    vi.stubGlobal('sessionStorage', { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });
  }
  afterEach(() => { vi.unstubAllGlobals(); for (const k of Object.keys(falso.auth)) delete falso.auth[k]; });

  it('o login é desta aba só quando o Firebase o guardou nela', async () => {
    const { loginGuardadoNaAba } = await import('./areaCliente.firestore');
    expect(loginGuardadoNaAba()).toBe(false);   // sem armazenamento
    aba({ 'nads-area-cliente|so-nesta-visita': '1', 'nads-area-cliente|mexeu-em': '1' });
    expect(loginGuardadoNaAba()).toBe(false);   // a marca e a hora ficaram, mas o login em uso é o do aparelho
    aba({ 'firebase:authUser:CHAVE:[DEFAULT]': '{}' });
    expect(loginGuardadoNaAba()).toBe(false);   // o login de outro aplicativo não conta
    aba({ 'firebase:authUser:CHAVE:cliente': '{}' });
    expect(loginGuardadoNaAba()).toBe(true);
    expect(criarRepoAreaClienteFirestore().loginSoDestaAba()).toBe(true);
  });

  it('a tela de senha do link guarda o login só na aba de quem entrou sem "Continuar conectado"', async () => {
    falso.claims = { cliente: true, a: [TOKEN] }; falso.erroDoLogin = ''; falso.guarda = '';
    const repo = criarRepoAreaClienteFirestore();
    await repo.entrar(TOKEN, 'maria@x.com', 's');
    expect(falso.guarda).toBe('');   // sem a marca: a guarda fica como estava
    falso.auth.authStateReady = async () => undefined;
    // com a marca e o login do aparelho em uso (outra aba entrou com a caixa e esta recarregou): a guarda NÃO muda, porque
    // trocar moveria esse login para cá e derrubaria a outra aba
    aba({ 'nads-area-cliente|so-nesta-visita': '1' });
    falso.auth.currentUser = { uid: 'u' };
    await repo.entrar(TOKEN, 'maria@x.com', 's');
    expect(falso.guarda).toBe('');
    // com a marca e o login já guardado nesta aba: continua nela
    aba({ 'nads-area-cliente|so-nesta-visita': '1', 'firebase:authUser:CHAVE:cliente': '{}' });
    await repo.entrar(TOKEN, 'maria@x.com', 's');
    expect(falso.guarda).toBe('sessao');
    // com a marca e ninguém conectado (saiu, ou fechou por parada): o login novo fica na aba
    falso.guarda = ''; falso.auth.currentUser = null;
    aba({ 'nads-area-cliente|so-nesta-visita': '1' });
    await repo.entrar(TOKEN, 'maria@x.com', 's');
    expect(falso.guarda).toBe('sessao');
  });

  it('o idToken das guias do SCI espera o login guardado terminar de carregar', async () => {
    const { idTokenDoCliente } = await import('./areaCliente.firestore');
    const passos: string[] = [];
    falso.auth.authStateReady = async () => { passos.push('pronto'); falso.auth.currentUser = { getIdToken: async () => { passos.push('token'); return 'abc'; } }; };
    expect(await idTokenDoCliente()).toBe('abc');
    expect(passos).toEqual(['pronto', 'token']);
    // ninguém entrou: vazio
    falso.auth.authStateReady = async () => { falso.auth.currentUser = null; };
    expect(await idTokenDoCliente()).toBe('');
  });
});
