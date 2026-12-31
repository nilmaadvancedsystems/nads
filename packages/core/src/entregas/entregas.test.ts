import { describe, expect, it } from 'vitest';
import {
  remetenteDoPedido, setorDoUsuario, anoEscolhido, anosDoSeletor, documentoDoAno, MAPA_VAZIO, PASTA_SEM_CADASTRO, rotuloDaPastaDoAno,
  buscarClientes, buscarNaPasta, caminhoAte, clienteEArquivo, clienteParecido, clientesDoEntregas, documentosDoEntregas, entradaDoCliente, entradaDoItem, estadoDoRobo,
  agruparPorData, filhosDe, itensDasPartes, linhasDaArvore, mapaDaRaiz, ordenarEntradas, tipoDoItem, mensagemIdValido, pedidoDaPasta, pedidoDeZip, quantosDentro, semCliente, tamanhoLegivel, type ItemDoDrive,
} from '.';
import { clienteCombina, documentoFormatado } from './documentos';
import { chavePixNormalizada, clienteDoPdf, pdfCitaAlgum } from './guiasDoPdf';

const ITENS: ItemDoDrive[] = [
  { i: 'a', n: 'CONTÁBIL', p: 'raiz', t: 'd' },
  { i: 'b', n: 'EXTRATOS', p: 'a', t: 'd' },
  { i: 'f10', n: 'extrato 10.pdf', p: 'b', t: 'f', s: 2048 },
  { i: 'f2', n: 'extrato 2.pdf', p: 'b', t: 'f', s: 1024 },
  { i: 'z', n: 'Anotações', p: 'raiz', t: 'g' },
];

describe('mapa do Drive', () => {
  it('lê a raiz e as partes (item estranho fica de fora)', () => {
    const m = mapaDaRaiz({ pastaId: 'ano', pastaNome: '2026', clientes: [{ id: 'p1', nome: 'X', codigo: '58' }, { nome: 'sem id' }] });
    expect(m.pastaAno).toEqual({ id: 'ano', nome: '2026' });
    expect(m.clientes.map(c => c.codigo)).toEqual(['58']);
    expect(itensDasPartes([{ itens: [{ i: 'x', n: 'a', p: 'r', t: 'f', s: 3 }, { i: 'y', t: 'q' }] }, { itens: 'nada' }])).toEqual([{ i: 'x', n: 'a', p: 'r', t: 'f', s: 3 }]);
  });

  it('seletor de ano: o corrente e os do Drive, do mais novo ao mais velho; o documento de cada ano; o ano da URL', () => {
    const raiz = mapaDaRaiz({ pastaId: 'p26', pastaNome: '2026', anos: [{ nome: '2024', id: 'p24' }, { nome: '2025', id: 'p25' }, { nome: '2026', id: 'outra' }, { nome: 'Fotos', id: 'x' }, { nome: '2023' }] });
    expect(raiz.mapeado).toBe(true);
    expect(raiz.anos.map(a => a.nome)).toEqual(['2024', '2025', '2026']);
    expect(anosDoSeletor(raiz)).toEqual([{ nome: '2026', id: 'p26' }, { nome: '2025', id: 'p25' }, { nome: '2024', id: 'p24' }]);
    // a raiz antiga (sem anos): só o corrente, como era
    expect(anosDoSeletor(mapaDaRaiz({ pastaId: 'p26', pastaNome: '2026' }))).toEqual([{ nome: '2026', id: 'p26' }]);
    expect(anosDoSeletor(MAPA_VAZIO)).toEqual([]);
    expect(documentoDoAno('', '2026')).toBe('raiz');
    expect(documentoDoAno('2026', '2026')).toBe('raiz');
    expect(documentoDoAno('2025', '2026')).toBe('raiz-2025');
    expect(anoEscolhido('2025', raiz)).toBe('2025');
    expect(anoEscolhido('2026', raiz)).toBe('');
    expect(anoEscolhido('2019', raiz)).toBe('');
    expect(anoEscolhido('abc', raiz)).toBe('');
    expect(anoEscolhido(null, raiz)).toBe('');
    // os produtores sem cadastro (29/12/2026): depois do ano mais velho
    const com = mapaDaRaiz({ pastaId: 'p26', pastaNome: '2026', anos: [{ nome: PASTA_SEM_CADASTRO, id: 'psc' }, { nome: '2015', id: 'p15' }] });
    expect(anosDoSeletor(com).map(a => rotuloDaPastaDoAno(a.nome))).toEqual(['2026', '2015', 'Produtores sem cadastro']);
    expect([anoEscolhido(PASTA_SEM_CADASTRO, com), anoEscolhido(PASTA_SEM_CADASTRO, raiz)]).toEqual([PASTA_SEM_CADASTRO, '']);
    // o ano que ainda não tem mapa: carregado, mas não mapeado
    expect(mapaDaRaiz(null)).toMatchObject({ carregado: true, mapeado: false, clientes: [] });
  });

  it('filhos: pastas primeiro e ordem natural; caminho e contagem', () => {
    expect(filhosDe(ITENS, 'raiz').map(x => x.i)).toEqual(['a', 'z']);
    expect(filhosDe(ITENS, 'b').map(x => x.n)).toEqual(['extrato 2.pdf', 'extrato 10.pdf']);
    expect(caminhoAte(ITENS, 'b', 'raiz').map(x => x.n)).toEqual(['CONTÁBIL', 'EXTRATOS']);
    expect(quantosDentro(ITENS, 'raiz')).toEqual({ arquivos: 3, pastas: 2 });
  });

  it('busca em qualquer nível, sem acento, com onde está', () => {
    const r = buscarNaPasta(ITENS, 'raiz', 'contabil');
    expect(r.map(x => x.item.i)).toEqual(['a']);
    expect(buscarNaPasta(ITENS, 'raiz', 'extrato 10').map(x => [x.item.i, x.onde])).toEqual([['f10', 'CONTÁBIL › EXTRATOS']]);
    expect(buscarNaPasta(ITENS, 'raiz', ' ')).toEqual([]);
  });

  it('busca pelo tipo do arquivo, sozinho ou com o nome; a pasta não tem tipo', () => {
    const l = [['balancete.xlsx', 'f'], ['foto.JPG', 'f'], ['guia.pdf', 'f'], ['PLANO', 'd']].map(([n, t]) => ({ i: n, n, p: 'raiz', t: t as 'f' | 'd' }));
    const achou = (q: string) => buscarNaPasta(l, 'raiz', q).map(x => x.item.n);
    expect([achou('planilha'), achou('imagens'), achou('pdf'), achou('guia pdf'), achou('guia excel'), achou('pla')]).toEqual([['balancete.xlsx'], ['foto.JPG'], ['guia.pdf'], ['guia.pdf'], [], ['PLANO', 'balancete.xlsx']]);
  });

  it('cliente e arquivo na mesma busca: o cliente no começo ou no fim, e o código exato', () => {
    const c = (codigo: string, nome: string) => ({ id: 'p' + codigo, codigo, nome, nomePasta: codigo + ' - ' + nome, arquivos: 1, pastas: 1, bytes: 1, mod: null });
    const l = [c('29', 'PADARIA BOA'), c('292', 'ALFA COMERCIO'), c('30', 'BETA COMERCIO')];
    const achou = (q: string) => { const r = clienteEArquivo(l, q); return r && [r.clientes.map(x => x.codigo), r.arquivo]; };
    expect(achou('29 pdf')).toEqual([['29'], 'pdf']);
    expect(achou('padaria boa extrato 10')).toEqual([['29'], 'extrato 10']);
    expect(achou('planilha alfa')).toEqual([['292'], 'planilha']);
    expect(achou('comercio pdf')).toEqual([['30', '292'], 'pdf']);
    // só o cliente, só o arquivo, ou a pessoa ainda digitando
    expect([achou('padaria boa'), achou('pdf'), achou('29 p'), achou('xx pdf')]).toEqual([null, null, null, null]);
  });

  it('clientes por código ou nome; tamanho legível; pedidos de zip', () => {
    const cs = mapaDaRaiz({ clientes: [{ id: '1', nome: 'B', nomePasta: '10 - B', codigo: '10' }, { id: '2', nome: 'Árvore', nomePasta: '2 - Árvore', codigo: '2' }] }).clientes;
    expect(buscarClientes(cs, '').map(c => c.codigo)).toEqual(['2', '10']);
    expect(buscarClientes(cs, 'arvore').map(c => c.codigo)).toEqual(['2']);
    expect(tamanhoLegivel(1536)).toBe('1,5 KB');
    expect(pedidoDeZip(ITENS, 'x.zip')).toMatchObject({ modo: 'zip', fileId: 'f10', fileIds: ['f10', 'f2', 'z'] });
    expect(pedidoDeZip([ITENS[0]], 'x')).toBeNull();
    expect(pedidoDaPasta({ i: 'b', n: 'EXTRATOS' })).toMatchObject({ modo: 'zip', fileId: 'b', pastaId: 'b' });
  });

  it('agrupa por data como o Explorador do Windows, sem mudar a ordem de dentro', () => {
    // quinta, 31/12/2026; a semana começou no domingo, 27
    const agora = new Date(2026, 11, 31, 10);
    const em = (a: number, m: number, d: number) => new Date(a, m - 1, d, 15).toISOString();
    const l = [em(2026, 12, 29), em(2026, 12, 30), em(2026, 12, 27), em(2026, 12, 22), em(2026, 12, 2), em(2026, 11, 14), em(2026, 3, 1), em(2025, 12, 31), null, new Date(2026, 11, 31, 8).toISOString()].map((data, k) => ({ id: k, data }));
    const g = agruparPorData(l, agora);
    expect(g.map(x => [x.rotulo, x.itens.map(i => i.id)])).toEqual([
      ['Hoje', [9]], ['Ontem', [1]], ['Anteriormente nesta semana', [0, 2]], ['Semana passada', [3]], ['Anteriormente neste mês', [4]],
      ['Mês passado', [5]], ['Anteriormente neste ano', [6]], ['Há muito tempo', [7]], ['Sem data', [8]],
    ]);
    expect(agruparPorData(l, agora, true)[0].rotulo).toBe('Sem data');
    // em janeiro, dezembro é o mês passado, não outro ano qualquer
    expect(agruparPorData([{ data: em(2026, 12, 5) }], new Date(2027, 0, 20)).map(x => x.rotulo)).toEqual(['Mês passado']);
  });

  it('explorador: tipo como no Windows, pastas em cima ao ordenar, árvore só com pastas e sob demanda', () => {
    expect(ITENS.map(tipoDoItem)).toEqual(['Pasta de arquivos', 'Pasta de arquivos', 'Documento PDF', 'Documento PDF', 'Documento Google']);
    expect(tipoDoItem({ n: 'razao.XLSX', t: 'f' })).toBe('Planilha do Excel');
    expect(tipoDoItem({ n: 'nota.abc', t: 'f' })).toBe('Arquivo ABC');
    const es = ITENS.map(x => entradaDoItem(x));
    expect(ordenarEntradas(es, 'nome', false).map(e => e.id)).toEqual(['a', 'b', 'z', 'f2', 'f10']);
    expect(ordenarEntradas(es, 'tamanho', true).map(e => e.id)).toEqual(['b', 'a', 'f10', 'f2', 'z']);
    const cs = mapaDaRaiz({ clientes: [{ id: 'raiz', nomePasta: '1 - A', pastas: 2 }, { id: 'c2', nomePasta: '2 - B', pastas: 0 }] }).clientes;
    expect(entradaDoCliente(cs[0])).toMatchObject({ nome: '1 - A', pasta: true, tipo: 'Pasta de cliente' });
    const pedidos: string[] = [];
    const itensDe = (c: string) => { pedidos.push(c); return { carregados: true, itens: ITENS }; };
    expect(linhasDaArvore(cs, () => false, itensDe).map(n => [n.nome, n.temFilhos])).toEqual([['1 - A', true], ['2 - B', false]]);
    expect(pedidos).toEqual([]);
    const aberta = linhasDaArvore(cs, id => id === 'raiz' || id === 'a', itensDe);
    expect(aberta.map(n => [n.nome, n.nivel])).toEqual([['1 - A', 0], ['CONTÁBIL', 1], ['EXTRATOS', 2], ['2 - B', 0]]);
    expect(linhasDaArvore(cs, id => id === 'raiz', () => ({ carregados: false, itens: [] }))[0].carregando).toBe(true);
    // com os arquivos (a árvore do GitHub): depois das pastas de cada nível, em ordem natural
    const comArquivos = linhasDaArvore(cs, id => id === 'raiz' || id === 'a' || id === 'b', itensDe, true);
    expect(comArquivos.map(n => [n.nome, n.nivel, !!n.arquivo])).toEqual([
      ['1 - A', 0, false], ['CONTÁBIL', 1, false], ['EXTRATOS', 2, false], ['extrato 2.pdf', 3, true], ['extrato 10.pdf', 3, true], ['Anotações', 1, true], ['2 - B', 0, false],
    ]);
  });
});

describe('caixa do robô do Gmail', () => {
  const agora = Date.parse('2026-09-30T15:00:00Z');
  const doc = {
    vigia: { em: '2026-09-30T14:59:00Z' },
    caixa: [{ mensagemId: '1', em: '2026-09-29T10:00:00Z', remetente: 'A@X.COM', arquivos: ['a.pdf'], clienteId: 'c1' }, { mensagemId: '2', em: '2026-09-30T10:00:00Z', remetente: 'b@x.com' }],
    naoReconhecidos: [{ mensagemId: '3', em: 'x', remetente: 'novo@padaria.com.br', nome: 'Padaria Pão Dourado' }, { mensagemId: '4', em: 'x', remetente: 'ja@cadastrado.com' }, { mensagemId: '5', em: 'x', remetente: 'spam@x.com' }],
    andamento: { ativo: true, tipo: 'leitura', feito: 2, total: 4, recentes: [{ texto: 'lendo' }] },
  };

  it('online pelo sinal dos últimos 3 min; caixa do mais novo para o mais antigo', () => {
    const e = estadoDoRobo(doc, agora);
    expect(e.online).toBe(true);
    expect(estadoDoRobo(doc, agora + 10 * 60000).online).toBe(false);
    expect(e.caixa.map(x => x.mensagemId)).toEqual(['2', '1']);
    expect(e.caixa[1]).toMatchObject({ remetente: 'a@x.com', arquivos: ['a.pdf'], clienteId: 'c1' });
    expect(e.andamento?.feito).toBe(2);
  });

  it('sem cliente: tira os já cadastrados e os ignorados; parece ser pelo nome', () => {
    const clientes = clientesDoEntregas([
      { id: 'k1', dados: { nome: 'PADARIA PAO DOURADO LTDA', codigoOrigem: '14', email: 'JA@cadastrado.com' } },
      { id: 'k2', dados: { nome: 'OUTRA', codigoOrigem: '2', ativo: false } },
    ]);
    expect(clientes.map(c => c.id)).toEqual(['k1']);
    const e = estadoDoRobo(doc, agora);
    expect(semCliente(e, clientes, ['SPAM@x.com']).map(x => x.mensagemId)).toEqual(['3']);
    expect(clienteParecido(e.naoReconhecidos.find(x => x.mensagemId === '3') as never, clientes)?.id).toBe('k1');
    expect(mensagemIdValido('18f0a1b2c3d4e5f6')).toBe(true);
    expect(mensagemIdValido('x')).toBe(false);
  });
});

describe('o CNPJ/CPF dos clientes do Entregas (Sávio, 20/10/2026)', () => {
  it('vem também dos inativos; com dois do mesmo código vale o ativo; só números de CPF ou CNPJ', () => {
    const d = documentosDoEntregas([
      { id: 'a', dados: { codigoOrigem: '394', documento: '01.939.488/0001-80', ativo: false } },
      { id: 'b', dados: { codigoOrigem: '7', documento: '111.444.777-35', ativo: false } },
      { id: 'c', dados: { codigoOrigem: '7', documento: '11.222.333/0001-81' } },
      { id: 'd', dados: { codigoOrigem: '8', documento: '123' } },
      { id: 'e', dados: { codigoOrigem: '', documento: '11.222.333/0001-81' } },
    ]);
    expect([...d.entries()]).toEqual([[7, '11222333000181'], [394, '01939488000180']]);
  });
});

describe('de qual Gmail sai o pedido', () => {
  const caixas = { robo: { autorizada: true, email: 'nilmacontabilidade@gmail.com' }, contabil: { autorizada: true, email: 'setorcontabilnilma@gmail.com' }, fiscal: { autorizada: true, email: 'setorfiscalnilma@gmail.com' } };
  it('o setor do cadastro, senão o papel', () => {
    expect(setorDoUsuario({ departamento: 'fiscal', roles: ['contabil'] })).toBe('fiscal');
    expect(setorDoUsuario({ roles: ['staff', 'fiscal'] })).toBe('fiscal');
    expect(setorDoUsuario({ roles: ['admin', 'fiscal', 'contabil'] })).toBe('contabil');
    expect(setorDoUsuario(null)).toBe('contabil');
  });
  it('a caixa do setor (o contábil cai na do robô sem a dele; o fiscal não envia sem a dele)', () => {
    expect(remetenteDoPedido({ departamento: 'contabil' }, caixas)).toEqual({ setor: 'contabil', caixa: 'contabil', email: 'setorcontabilnilma@gmail.com', respostas: '' });
    expect(remetenteDoPedido({ departamento: 'fiscal' }, caixas, true)).toEqual({ setor: 'fiscal', caixa: 'robo', email: 'nilmacontabilidade@gmail.com', respostas: 'setorfiscalnilma@gmail.com' });
    expect(remetenteDoPedido({ departamento: 'fiscal' }, caixas).email).toBe('setorfiscalnilma@gmail.com');
    expect(remetenteDoPedido({ departamento: 'contabil' }, { ...caixas, contabil: { autorizada: false } })).toEqual({ setor: 'contabil', caixa: 'robo', email: 'nilmacontabilidade@gmail.com', respostas: '' });
    expect(remetenteDoPedido({ departamento: 'fiscal' }, { robo: caixas.robo }).email).toBe('');
  });
});

describe('CNPJ com letras (28/12/2026)', () => {
  it('formata, busca, acha no PDF e monta a chave PIX', () => {
    const c = { nome: 'Inventada', codigoOrigem: '9', documento: '12ABC34501DE35' };
    expect(documentoFormatado(c.documento)).toBe('12.ABC.345/01DE-35');
    expect([clienteCombina(c, '12.abc'), clienteCombina(c, '01de-35'), clienteCombina(c, '123450135')]).toEqual([true, true, false]);
    expect(clienteDoPdf('CNPJ 12.ABC.345/01DE-35', [c])).toBe(c);
    expect(pdfCitaAlgum('CNPJ 12.ABC.345/01DE-35', [c])).toBe(true);
    expect(chavePixNormalizada('12.ABC.345/01DE-35')).toBe('12ABC34501DE35');
  });
});
