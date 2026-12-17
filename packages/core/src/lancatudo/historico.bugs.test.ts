// O CPF/CNPJ tirado do histórico do banco (17/12/2026): número de transação não é documento, e o CNPJ da própria empresa
// (que o leitor juntou da linha de cima) não é o favorecido. Dados inventados.
import { describe, expect, it } from 'vitest';
import { chaveDoFavorecido, chaveLembrada, documentoNoHistorico, regraSugerida } from './regras/motor';
import { escolherConta } from './regras/mudancas';
import { configVazia } from './index';

const EMPRESA = '11.222.333/0001-81';
const FORNECEDOR = '44555666000181'; // CNPJ válido inventado

describe('documentoNoHistorico', () => {
  it('número de transação sem dígito verificador válido não vira CPF/CNPJ', () => {
    expect(documentoNoHistorico('Pix - Recebido 10.609.431.211.242')).toBeNull();
    expect(documentoNoHistorico('Cielo Vendas 47.206.312.001')).toBeNull();
    // sem nome, não vira chave (17/12/2026: "nome:pix recebido" dava a mesma conta a todo Pix sem nome)
    expect(chaveDoFavorecido('Pix - Recebido 10.609.431.211.242')).toBeNull();
    expect(regraSugerida({ historico: 'Cielo Vendas 47.206.312.001', valor: 1 })).toEqual({ tipo: 'historico', expressao: 'CIELO VENDAS', sentido: 'entrada' });
  });

  it('o CNPJ da própria empresa não é o favorecido; vale o outro documento da linha', () => {
    const h = 'EMPRESA EXEMPLO ' + EMPRESA + ' Pix - Enviado 16/11 LOJA DE PECAS LTDA';
    expect(documentoNoHistorico(h, EMPRESA)).toBeNull();
    expect(chaveLembrada(h, -10, EMPRESA)).toBe('s:nome:empresa exemplo loja pecas ltda');
    expect(regraSugerida({ historico: h, valor: -10 }, EMPRESA).tipo).toBe('historico');
    expect(documentoNoHistorico(EMPRESA + ' PIX ' + FORNECEDOR, EMPRESA)).toBe(FORNECEDOR);
  });

  it('documento válido continua com a mesma chave', () => {
    expect(documentoNoHistorico('PIX EMIT 44.555.666/0001-81 X')).toBe(FORNECEDOR);
    expect(chaveDoFavorecido('PIX EMIT 529.982.247-25 MARIA')).toBe('doc:52998224725');
    expect(chaveDoFavorecido('PIX EMIT ' + FORNECEDOR, EMPRESA)).toBe('doc:' + FORNECEDOR);
  });

  it('o CPF com zeros à esquerda (14 dígitos, como o BB imprime) continua documento, com a mesma chave', () => {
    expect(documentoNoHistorico('PIX 00052998224725 MARIA')).toBe('00052998224725');
    expect(chaveLembrada('PIX 00052998224725 MARIA', 10)).toBe('e:doc:00052998224725');
    expect(regraSugerida({ historico: 'PIX 00052998224725 MARIA', valor: -1 })).toEqual({ tipo: 'favorecido', expressao: '00052998224725', sentido: 'saida' });
    // o mesmo CPF da própria empresa (produtor pessoa física), nos dois formatos, não é o favorecido
    expect(documentoNoHistorico('PIX 00052998224725 MARIA', '529.982.247-25')).toBeNull();
    expect(documentoNoHistorico('PIX 529.982.247-25 MARIA', '00052998224725')).toBeNull();
    // 000 + 11 dígitos sem DV de CPF continua fora
    expect(documentoNoHistorico('PIX 00052998224700 MARIA')).toBeNull();
  });

  it('escolher a conta não aprende o CNPJ da própria empresa', () => {
    const m = { decisoes: {} } as never;
    const h = 'EMPRESA ' + EMPRESA + ' PIX ENVIADO LOJA LTDA';
    const { config } = escolherConta(m, configVazia(), 'bb', [{ chave: 'k', historicoDoBanco: h, valor: -10 }], '21101', new Date(), 'Ana', EMPRESA);
    expect(Object.keys(config.lembradas)).toEqual(['s:nome:empresa loja ltda']);
  });
});
