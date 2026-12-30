// A relação de documentos do mês (29/12/2026). Dados inventados.
import { describe, expect, it } from 'vitest';
import type { ReciboDeEnvio } from './envios';
import { ESPECIAIS_DA_RELACAO, EXTRAS_DA_RELACAO, opcoesDaRelacao, andamentoDaRelacao, arquivoDaDistribuicao, arquivosDoItem, distribuicaoDoArquivo, lancamentosDoPdf, foraDaRelacao, erroDaDistribuicao, nomeNaListaDaRelacao, nomeSemPrefixoDaRelacao, pdfDaDistribuicao, prefixoDaRelacao, relacaoDaEmpresa, relacaoPadrao, situacaoDoItem } from './relacaoDeDocumentos';

const banco = (id: string, nome: string, extra = {}) => ({ id, nome, ...extra });
const ids = (l: { id: string }[]) => l.map(i => i.id);
const envio = (nome: string, extra: Partial<ReciboDeEnvio> = {}): ReciboDeEnvio => ({ id: nome, nome, tipo: 'nota', tamanho: 1, recebidoEm: '2026-12-02T10:00:00Z', ...extra });

describe('a relação por segmento', () => {
  it('comércio e indústria: entradas, saídas, o banco e a distribuição', () => {
    for (const s of ['comercio', 'industria'] as const) {
      expect(ids(relacaoPadrao({ segmentos: [s], bancos: [banco('sicoob1', 'Sicoob')] }, '2026-11'))).toEqual(['entradas', 'saidas', 'extrato-sicoob1', 'comprovantes-sicoob1', 'distribuicao']);
    }
  });
  it('serviço leva as NFS-e; um extrato e um comprovante por banco', () => {
    const r = relacaoPadrao({ segmentos: ['servico'], bancos: [banco('a', 'Sicoob'), banco('b', 'Itaú')] }, '2026-11');
    expect(r.map(i => i.rotulo)).toEqual(['Notas de entrada', 'Notas de saída', 'NFS-e emitidas', 'Extrato Sicoob', 'Comprovantes Sicoob', 'Extrato Itaú', 'Comprovantes Itaú', 'Distribuição de lucro']);
    // os blocos: as notas juntas e cada banco no seu
    expect(r.map(i => i.grupo?.id ?? '')).toEqual(['notas', 'notas', 'notas', 'banco-a', 'banco-a', 'banco-b', 'banco-b', '']);
  });
  it('a aplicação, a conta encerrada e a que ainda não abriu ficam de fora', () => {
    const r = relacaoPadrao({ segmentos: [], bancos: [banco('a', 'Sicoob'), banco('b', 'Sicoob', { tipo: 'aplicacao' }), banco('c', 'Itaú', { ate: '2026-10' }), banco('d', 'BB', { desde: '2026-12' })] }, '2026-11');
    expect(ids(r)).toEqual(['entradas', 'saidas', 'extrato-a', 'comprovantes-a', 'distribuicao']);
  });
  it('sem banco cadastrado pede o extrato do banco; o desmarcado sai', () => {
    expect(ids(relacaoDaEmpresa({ segmentos: ['comercio'], bancos: [] }, ['saidas'], '2026-11'))).toEqual(['entradas', 'extrato', 'comprovantes', 'distribuicao']);
  });
});

describe('os documentos a mais (30/12/2026)', () => {
  const e = { segmentos: ['comercio'] as const, bancos: [] };
  it('só entram quando marcados na empresa, juntos do bloco deles', () => {
    expect(ids(relacaoDaEmpresa(e, [], '2026-11'))).toEqual(['entradas', 'saidas', 'extrato', 'comprovantes', 'distribuicao']);
    const r = relacaoDaEmpresa({ ...e, extras: ['energia', 'cte', 'nao-existe'] }, [], '2026-11');
    expect(ids(r)).toEqual(['entradas', 'saidas', 'cte', 'extrato', 'comprovantes', 'distribuicao', 'energia']);
    expect(r.every(i => !('marcado' in i))).toBe(true);
  });
  it('a tela de configurar vê todos, com o que está marcado; nenhum id tem hífen (separa o banco no nome do arquivo)', () => {
    const o = opcoesDaRelacao({ ...e, extras: ['agua'] }, ['saidas'], '2026-11');
    expect(o.length).toBe(5 + EXTRAS_DA_RELACAO.length);
    expect(ids(o.filter(i => i.marcado))).toEqual(['entradas', 'extrato', 'comprovantes', 'distribuicao', 'agua']);
    expect(EXTRAS_DA_RELACAO.filter(i => i.id.includes('-'))).toEqual([]);
  });
});

describe('a situação de cada item', () => {
  const nome = prefixoDaRelacao('entradas', '2026-11') + 'notas.zip';
  it('sai de "falta" pelo nome do envio, só no mês dele', () => {
    expect(situacaoDoItem([envio(nome)], 'entradas', '2026-11')).toBe('enviado');
    expect(situacaoDoItem([envio(nome)], 'entradas', '2026-12')).toBe('falta');
    expect(situacaoDoItem([envio(nome)], 'saidas', '2026-11')).toBe('falta');
  });
  it('recusado, aprovado e conferido na mão', () => {
    expect(situacaoDoItem([envio(nome, { recusa: { motivo: 'ilegível', em: '' } })], 'entradas', '2026-11')).toBe('recusado');
    expect(situacaoDoItem([envio(nome, { aprovado: { em: '2026-12-03' } })], 'entradas', '2026-11')).toBe('conferido');
    expect(situacaoDoItem([], 'entradas', '2026-11', true)).toBe('conferido');
  });
});

describe('o andamento do mês', () => {
  it('conta o que foi e lista o que falta; o recusado volta a faltar', () => {
    const itens = relacaoPadrao({ segmentos: ['comercio'], bancos: [] }, '2026-11');
    const envios = [envio(prefixoDaRelacao('entradas', '2026-11') + 'a.zip'), envio(prefixoDaRelacao('saidas', '2026-11') + 'b.zip', { recusa: { motivo: 'x', em: '' } })];
    const a = andamentoDaRelacao(itens, envios, '2026-11', ['2026-11:extrato']);
    expect([a.total, a.feitos]).toEqual([5, 2]);
    expect(ids(a.faltam)).toEqual(['saidas', 'comprovantes', 'distribuicao']);
  });
});

describe('as situações especiais', () => {
  it('são opcionais: ficam fora da relação e do andamento, e o arquivo diz de qual é', () => {
    const itens = relacaoPadrao({ segmentos: ['servico'], bancos: [] }, '2026-11');
    expect(ids(itens).filter(i => ESPECIAIS_DA_RELACAO.some(e => e.id === i))).toEqual([]);
    const nome = prefixoDaRelacao('conta-nova', '2026-11') + 'contrato.pdf';
    expect(andamentoDaRelacao(itens, [envio(nome)], '2026-11').feitos).toBe(0);
    expect(situacaoDoItem([envio(nome)], 'conta-nova', '2026-11')).toBe('enviado');
    expect(nomeNaListaDaRelacao(nome)).toBe('Abertura de conta bancária, contrato.pdf');
    expect(nomeNaListaDaRelacao(prefixoDaRelacao('entradas', '2026-11') + 'nota.xml')).toBe('nota.xml');
  });
});

describe('os formatos do envio da relação', () => {
  it('só PDF, XML e ZIP', () => {
    expect(['a.PDF', 'b.xml', 'c.zip'].map(foraDaRelacao)).toEqual(['', '', '']);
    expect(foraDaRelacao('foto.jpg')).toBe('foto.jpg: só aceitamos PDF, XML e ZIP.');
  });
});

describe('a distribuição de lucro', () => {
  const linha = { data: '2026-11-10', valor: 5000, banco: 'Sicoob' };
  it('pede data do mês, valor e banco, ou "não teve"', () => {
    expect(erroDaDistribuicao([], true, '2026-11')).toBe('');
    expect(erroDaDistribuicao([linha], false, '2026-11')).toBe('');
    expect(erroDaDistribuicao([], false, '2026-11')).toContain('não teve');
    expect(erroDaDistribuicao([{ ...linha, data: '2026-10-10' }], false, '2026-11')).toContain('11/2026');
    expect(erroDaDistribuicao([{ ...linha, valor: 0 }], false, '2026-11')).toBe('Informe o valor.');
  });
  it('o nome do arquivo já diz a resposta', () => {
    expect(arquivoDaDistribuicao([linha], false, '2026-11').nome).toBe('Relação 11-2026 distribuicao - 10-11-2026 - R$ 5.000,00 - Sicoob.pdf');
    expect(arquivoDaDistribuicao([linha, linha], false, '2026-11').nome).toBe('Relação 11-2026 distribuicao - 2 lançamentos - R$ 10.000,00 - Sicoob.pdf');
    expect(arquivoDaDistribuicao([linha, { ...linha, banco: 'Itaú' }], false, '2026-11').nome).toBe('Relação 11-2026 distribuicao - 2 lançamentos - R$ 10.000,00.pdf');
    expect(arquivoDaDistribuicao([], true, '2026-11').nome).toBe('Relação 11-2026 distribuicao - não teve.pdf');
  });
});

describe('o que o cliente vê e o arquivo gerado', () => {
  it('o nome volta sem o prefixo; o nome comum fica igual', () => {
    expect(nomeSemPrefixoDaRelacao(prefixoDaRelacao('extrato-a', '2026-11') + 'nov - itau.pdf')).toBe('nov - itau.pdf');
    expect(nomeSemPrefixoDaRelacao('extrato.pdf')).toBe('extrato.pdf');
  });
  it('a distribuição aparece na lista com o nome dela', () => {
    expect(nomeNaListaDaRelacao(arquivoDaDistribuicao([{ data: '2026-11-10', valor: 5000, banco: 'Sicoob' }], false, '2026-11').nome)).toBe('Distribuição de lucro, 10/11/2026 - R$ 5.000,00 - Sicoob.pdf');
    expect(nomeNaListaDaRelacao('extrato.pdf')).toBe('extrato.pdf');
  });
  it('na lista do envio, a data completa, o valor e o banco à parte (29/12/2026)', () => {
    const recibo = (nome: string) => ({ id: nome, nome, tipo: 'outro' as const, tamanho: 1, recebidoEm: '2026-11-30T12:00:00Z' });
    const ver = (linhas: Parameters<typeof arquivoDaDistribuicao>[0], naoTeve = false) => {
      const [l] = arquivosDoItem([recibo(arquivoDaDistribuicao(linhas, naoTeve, '2026-11').nome)], 'distribuicao', '2026-11').linhas;
      return [l.nome, l.banco];
    };
    const linha = { data: '2026-11-24', valor: 15000, banco: 'Sicoob' };
    expect(ver([linha])).toEqual(['24/11/2026 - R$ 15.000,00', 'Sicoob']);
    expect(ver([linha, { ...linha, banco: 'Itaú' }])).toEqual(['2 lançamentos - R$ 30.000,00', undefined]);
    expect(ver([], true)).toEqual(['não teve', undefined]);
  });
  it('a equipe lê a resposta em dados, sem abrir o arquivo (30/12/2026)', () => {
    const linha = { data: '2026-11-24', valor: 1000, banco: 'Sicoob' }, outra = { data: '2026-11-27', valor: 2500.5, banco: 'Itaú (conta)' };
    const um = arquivoDaDistribuicao([linha], false, '2026-11'), dois = arquivoDaDistribuicao([linha, outra], false, '2026-11');
    expect(distribuicaoDoArquivo(um.nome)).toEqual({ naoTeve: false, resumo: '24/11/2026 - R$ 1.000,00', banco: 'Sicoob', total: '1.000,00', lancamentos: [{ data: '24/11/2026', valor: '1.000,00', banco: 'Sicoob' }] });
    const lidos = lancamentosDoPdf(String.fromCharCode(...pdfDaDistribuicao(dois.linhas)));
    expect(lidos).toEqual([{ data: '24/11/2026', valor: '1.000,00', banco: 'Sicoob' }, { data: '27/11/2026', valor: '2.500,50', banco: 'Itaú (conta)' }]);
    expect(distribuicaoDoArquivo(dois.nome, lidos)).toMatchObject({ resumo: '2 lançamentos - R$ 3.500,50', total: '3.500,50', lancamentos: lidos });
    // o que chegou antes de o robô guardar os lançamentos: só o total
    expect(distribuicaoDoArquivo(dois.nome)?.lancamentos).toEqual([]);
    expect(distribuicaoDoArquivo(arquivoDaDistribuicao([], true, '2026-11').nome)?.naoTeve).toBe(true);
    expect(distribuicaoDoArquivo('Relação 11-2026 entradas - x.pdf')).toBeNull();
  });
  it('o PDF leva o texto em Latin-1 e escapa os parênteses', () => {
    const texto = String.fromCharCode(...pdfDaDistribuicao(['Itaú (conta)']));
    expect(texto.startsWith('%PDF-1.4')).toBe(true);
    expect(texto).toContain('(Itaú \\(conta\\))');
  });
});

describe('muitos arquivos de uma vez', () => {
  it('o nome do pacote diz quantos arquivos e qual parte', async () => {
    const { nomeDoPacote } = await import('./relacaoDeDocumentos');
    expect(nomeDoPacote(10000, 3, 12)).toBe('10000 arquivos (03 de 12).zip');
    expect(nomeDoPacote(40, 1, 1)).toBe('40 arquivos.zip');
  });
  it('os pacotes do mesmo envio viram uma linha só; o arquivo solto fica com o nome dele', async () => {
    const { arquivosDoItem, prefixoDaRelacao } = await import('./relacaoDeDocumentos');
    const p = prefixoDaRelacao('saidas', '2026-11');
    const envio = (id: string, nome: string, extra = {}) => ({ id, nome: p + nome, tipo: 'nota' as const, tamanho: 1, recebidoEm: '2026-12-0' + id + 'T10:00:00Z', ...extra });
    const r = arquivosDoItem([envio('1', '10000 arquivos (1 de 3).zip'), envio('2', '10000 arquivos (2 de 3).zip'), envio('3', '10000 arquivos (3 de 3).zip', { aprovado: { em: 'x' } }), envio('4', 'nota-solta.xml'),
      { id: '9', nome: 'Relação 11-2026 entradas - outra.xml', tipo: 'nota' as const, tamanho: 1, recebidoEm: '2026-12-09T10:00:00Z' }], 'saidas', '2026-11');
    expect(r.linhas.map(l => [l.nome, l.ids.length, l.quantos, l.fixo])).toEqual([['nota-solta.xml', 1, 1, false], ['10.000 arquivos', 3, 10000, true]]);
    expect(r.total).toBe(10001);
  });
});
