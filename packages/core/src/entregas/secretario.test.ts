import { describe, expect, it } from 'vitest';
import { clienteNoTexto, destinoDaAjuda, mesNoTexto, ondeVaiNaAjuda, andamentoDoEnvio, envioFeitoDoDocumento, pastaPeloCaminho, situacaoDoEnvioFeito, statusDoArquivo, competenciaDe, competenciaValida, MAX_ENVIO, MAX_ENVIO_SECRETARIO, aosPedacos, quantasPartes, porcentoDoEnvio, TAMANHO_DA_PARTE, nomeParaEnviar, ondeVai, partesDoArquivo, problemaDoArquivo, MAX_ENVIO_DIRETO, foraDosMeusEnvios, tamanhoDoLimite } from '.';

describe('Ajudar o Claude', () => {
  const a = { nome: 'ALFA COMERCIO LTDA', cliente: '1 - ALFA COMERCIO LTDA', codigo: '1' };
  const b = { nome: 'BETA SERVICOS ME', cliente: '2 - BETA SERVICOS ME', codigo: '2' };
  const c = { nome: 'BETA SERVICOS GERAIS LTDA', cliente: '3 - BETA SERVICOS GERAIS LTDA', codigo: '3' };

  it('acha o único cliente da lista no texto, sem acento, caixa ou sufixo', () => {
    expect(clienteNoTexto('Pagador: Alfa Comércio Ltda - CNPJ', [a, b])).toBe(a);
    expect(clienteNoTexto('Pagador: ALFA COMERCIO', [a, b])).toBe(a);
    expect(clienteNoTexto('ALFA COMERCIO e BETA SERVICOS', [a, b])).toBeNull();
    expect(clienteNoTexto('nada aqui', [a, b])).toBeNull();
    expect(clienteNoTexto('ALFABETA COMERCIO', [a])).toBeNull();
  });

  it('o nome contido no de outro achado não conta', () => {
    expect(clienteNoTexto('BETA SERVICOS GERAIS LTDA', [b, c])).toBe(c);
  });

  it('acha o único mês da lista no texto', () => {
    expect(mesNoTexto('pago em 15/10/2026', ['2026-09', '2026-10'])).toBe('2026-10');
    expect(mesNoTexto('competência 09/2026', ['2026-09', '2026-10'])).toBe('2026-09');
    expect(mesNoTexto('09/2026 e 10/2026', ['2026-09', '2026-10'])).toBeNull();
    expect(mesNoTexto('15/08/2026', ['2026-09', '2026-10'])).toBeNull();
  });

  it('um só vale para todos; vários, pelo texto; sem achar, como no automático', () => {
    expect(destinoDaAjuda('', [a], ['2026-09'], '2026-11')).toEqual({ competencia: '2026-09', cliente: a.cliente, codigo: '1' });
    expect(destinoDaAjuda('', [], [], '2026-11')).toEqual({ competencia: '2026-11', cliente: '', codigo: '' });
    expect(destinoDaAjuda('BETA SERVICOS 10/2026', [a, b], ['2026-09', '2026-10'], '2026-11')).toEqual({ competencia: '2026-10', cliente: b.cliente, codigo: '2' });
    expect(destinoDaAjuda('sem pista', [a, b], ['2026-09', '2026-10'], '2026-11')).toEqual({ competencia: '2026-11', cliente: '', codigo: '' });
  });

  it('mostra para onde vai', () => {
    expect(ondeVaiNaAjuda([], [], '2026-11')).toBe('Claudio Secretario › 2026-11 › Enviados pelo nads');
    expect(ondeVaiNaAjuda([a], ['2026-09'], '2026-11')).toBe('Claudio Secretario › 2026-09 › 1 - ALFA COMERCIO LTDA');
    expect(ondeVaiNaAjuda([a, b], ['2026-09', '2026-10'], '2026-11')).toBe('Claudio Secretario › o mês do arquivo › o cliente do arquivo');
  });
});

describe('envio para o Claudio Secretario', () => {
  it('parte o arquivo em pedaços na ordem, sem perder byte', () => {
    const bytes = Uint8Array.from({ length: 10 }, (_, i) => i);
    const partes = partesDoArquivo(bytes, 4);
    expect(partes.map(p => Array.from(p))).toEqual([[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]);
    expect(partesDoArquivo(new Uint8Array(0))).toEqual([]);
  });

  it('nome sem caminho e sem caractere que o Windows recusa; tamanho e mês', () => {
    expect(nomeParaEnviar('C:\\fakepath\\extrato: agosto?.pdf')).toBe('extrato_ agosto_.pdf');
    expect(nomeParaEnviar('')).toBe('arquivo');
    expect(problemaDoArquivo({ nome: 'a', tamanho: 0 })).toBe('está vazio');
    expect(problemaDoArquivo({ nome: 'a', tamanho: MAX_ENVIO + 1 })).toBe('passa de 25 MB');
    expect(problemaDoArquivo({ nome: 'a', tamanho: 10 })).toBe('');
    expect(competenciaDe(new Date(2026, 8, 30))).toBe('2026-09');
    expect(competenciaValida('2026-13')).toBe(false);
  });

  it('o arquivo grande do Drive: até 200 MB, lido aos pedaços', async () => {
    // só o Enviar para o Claudio Secretário pede o limite grande (o Mandei e o que usa o padrão continuam em 25 MB)
    expect(problemaDoArquivo({ nome: 'a', tamanho: MAX_ENVIO + 1 }, MAX_ENVIO_SECRETARIO)).toBe('');
    expect(problemaDoArquivo({ nome: 'a', tamanho: MAX_ENVIO_SECRETARIO }, MAX_ENVIO_SECRETARIO)).toBe('');
    expect(problemaDoArquivo({ nome: 'a', tamanho: MAX_ENVIO_SECRETARIO + 1 }, MAX_ENVIO_SECRETARIO)).toBe('passa de 200 MB');
    // 200 MB são 228 pedaços: a regra do banco e o robô aceitam até 240
    expect(quantasPartes(MAX_ENVIO_SECRETARIO)).toBe(228);
    expect([quantasPartes(0), quantasPartes(1), quantasPartes(TAMANHO_DA_PARTE), quantasPartes(TAMANHO_DA_PARTE + 1)]).toEqual([0, 1, 1, 2]);
    // o arquivo que já está na memória vira leitura aos pedaços; o que já é, passa como está
    const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const a = aosPedacos({ nome: 'x.pdf', bytes });
    expect([a.nome, a.tamanho, Array.from(await a.ler(4, 8)), Array.from(await a.ler(8, 12))]).toEqual(['x.pdf', 10, [4, 5, 6, 7], [8, 9]]);
    const grande = { nome: 'g.zip', tamanho: 5, ler: async () => new Uint8Array(0) };
    expect(aosPedacos(grande)).toBe(grande);
    expect([porcentoDoEnvio(0, 228), porcentoDoEnvio(57, 228), porcentoDoEnvio(227, 228), porcentoDoEnvio(228, 228), porcentoDoEnvio(1, 0)]).toEqual(['0%', '25%', '99%', '100%', '']);
  });

  it('andamento e destino', () => {
    expect(andamentoDoEnvio({ status: 'pronto', pasta: '2026-09/X', nomeFinal: 'a.pdf' })).toEqual({ status: 'pronto', pasta: '2026-09/X', nomeFinal: 'a.pdf' });
    // a guia que ficou ao lado de outra (30/12/2026)
    expect([andamentoDoEnvio({ status: 'pronto', avisoDaGuia: 'x' }).avisoDaGuia, envioFeitoDoDocumento('a', { avisoDaGuia: 'x' }).avisoDaGuia]).toEqual(['x', 'x']);
    expect(andamentoDoEnvio({ status: 'qualquer' }).status).toBe('enviando');
    expect(andamentoDoEnvio({ status: 'conferir' }).status).toBe('gravando');
    expect(tamanhoDoLimite(MAX_ENVIO_DIRETO)).toBe('10 GB');
    expect(['pedindo', 'subindo', 'pelobanco', 'pronto', 'erro'].filter(status => foraDosMeusEnvios({ status }))).toEqual(['pedindo', 'subindo', 'pelobanco']);
    expect(ondeVai({ competencia: '2026-09', cliente: '' })).toBe('Claudio Secretario › 2026-09 › Enviados pelo nads');
    expect(ondeVai({ competencia: '2026-09', cliente: '58 - TORNEARIA' })).toBe('Claudio Secretario › 2026-09 › 58 - TORNEARIA');
  });

  it('o histórico do Drive tem só três status: arquivando, arquivado e erro', () => {
    const agora = new Date('2026-12-30T12:00:00Z');
    const de = (d: Record<string, unknown>) => statusDoArquivo(envioFeitoDoDocumento('x', { nome: 'x.pdf', criadoEm: '2026-12-30T11:58:00Z', ...d }), agora);
    expect(de({ status: 'enviando' })).toEqual({ status: 'arquivando', detalhe: 'Subindo' });
    expect(de({ status: 'enviando', criadoEm: '2026-12-30T11:00:00Z' })).toEqual({ status: 'erro', detalhe: 'Não terminou de subir' });
    expect(de({ status: 'pendente' }).status).toBe('arquivando');
    expect(de({ status: 'pronto' })).toEqual({ status: 'arquivando', detalhe: 'Recebido, esperando a vez' });
    expect(de({ status: 'pronto', arquivamento: { situacao: 'arquivado', codigo: '58', cliente: 'TORNEARIA', subpasta: 'CONTÁBIL/EXTRATOS' } })).toEqual({ status: 'arquivado', detalhe: '58 - TORNEARIA › CONTÁBIL › EXTRATOS' });
    expect(de({ status: 'pronto', arquivamento: { situacao: 'duplicado' } }).status).toBe('arquivado');
    expect(de({ status: 'pronto', arquivamento: { situacao: 'nao_identificado', motivo: 'sem CNPJ' } })).toEqual({ status: 'erro', detalhe: 'Não deu para saber de qual cliente é (sem CNPJ)' });
    expect(de({ status: 'erro', erro: 'faltou parte' })).toEqual({ status: 'erro', detalhe: 'faltou parte' });
  });

  it('meus envios: onde foi parar e a pasta pelo caminho', () => {
    const esperando = envioFeitoDoDocumento('a', { status: 'pronto', nome: 'x.pdf', pasta: '2026-09/TORNEARIA', criadoEm: '2026-10-01T10:00:00Z' });
    expect(situacaoDoEnvioFeito(esperando)).toEqual({ tom: 'espera', texto: 'Em Claudio Secretario › 2026-09 › TORNEARIA — esperando a próxima rodada do arquivamento' });
    const arq = envioFeitoDoDocumento('b', { status: 'pronto', nomeFinal: 'x (2).pdf', nome: 'x.pdf',
      arquivamento: { situacao: 'arquivado', codigo: '58', cliente: 'TORNEARIA', subpasta: 'CONTÁBIL/EXTRATOS/2026/08', final: '08-2026.pdf' } });
    expect(arq.nome).toBe('x (2).pdf');
    expect(situacaoDoEnvioFeito(arq).texto).toBe('Arquivado em 58 - TORNEARIA › CONTÁBIL › EXTRATOS › 2026 › 08 › 08-2026.pdf');
    expect(situacaoDoEnvioFeito(envioFeitoDoDocumento('c', { status: 'pronto', arquivamento: { situacao: 'nao_identificado', motivo: 'sem CNPJ' } })))
      .toEqual({ tom: 'aviso', texto: 'O arquivamento não identificou o cliente (sem CNPJ)' });
    expect(situacaoDoEnvioFeito(envioFeitoDoDocumento('d', { status: 'erro', erro: 'faltou parte' })).tom).toBe('aviso');
    expect(envioFeitoDoDocumento('e', { status: 'pronto', arquivamento: { situacao: 'outra' } }).arquivamento).toBeNull();
    const itens = [
      { i: 'c1', n: 'CONTÁBIL', p: 'raiz', t: 'd' as const }, { i: 'e1', n: 'Extratos', p: 'c1', t: 'd' as const },
      { i: 'a1', n: '2026', p: 'e1', t: 'd' as const }, { i: 'f1', n: 'x.pdf', p: 'a1', t: 'f' as const },
    ];
    expect(pastaPeloCaminho(itens, 'raiz', 'contabil/EXTRATOS/2026/08')).toBe('a1');
    expect(pastaPeloCaminho(itens, 'raiz', 'FISCAL/NOTAS')).toBe('raiz');
  });
});
