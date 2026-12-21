import { describe, expect, it } from 'vitest';
import type { PessoaDaEquipe } from './whatsappParaAPessoa';
import { comQuemDoPedido, notaDoPedido, pedidoDePessoaOuSetor, setorDaPessoa, textoDoPedidoAvisado } from './whatsappPedidoDePessoa';

const EQUIPE: PessoaDaEquipe[] = [
  { uid: 'vit', nome: 'Vitor Hugo', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'fel', nome: 'Felipe.S', roles: ['staff', 'dp'] },
  { uid: 'nil', nome: 'Nilma', nivel: 'dono', roles: ['admin'] },
  { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', ativo: false },
];
const pedido = (t: string, equipe = EQUIPE) => pedidoDePessoaOuSetor(t, equipe);

describe('o pedido claro de uma pessoa ou de um setor (21/12/2026, o caso das 08:45)', () => {
  it('a pessoa, pelo primeiro nome, sem acento e sem diferença de maiúsculas', () => {
    expect(pedido('Quero falar com vitor')).toEqual({ uid: 'vit', nome: 'Vitor' });
    for (const t of ['quero falar com o Vitor', 'QUERO FALAR COM O VÍTOR', 'posso falar com o vitor?', 'me passa pro Vitor por favor', 'transfere para o vitor', 'chama o Vitor', 'pode chamar o vitor?',
      'cadê o Vitor?', 'queria o Vitor', 'preciso do vitor', 'tem como o Vitor me ligar?', 'o vitor pode falar comigo?', 'Vitor, você pode me retornar?', 'avisa o vitor que eu liguei', 'pede pro vitor me ligar']) {
      expect([t, pedido(t)]).toEqual([t, { uid: 'vit', nome: 'Vitor' }]);
    }
    expect(pedido('falar com a Ana')).toEqual({ uid: 'ana', nome: 'Ana' });
    expect(pedido('passa pro Felipe')).toEqual({ uid: 'fel', nome: 'Felipe' });
    expect(pedido('quero falar com a Nilma')).toEqual({ uid: 'nil', nome: 'Nilma' });
  });

  it('o setor', () => {
    for (const [t, setor] of [['chama o contábil', 'contabil'], ['quero o fiscal', 'fiscal'], ['falar com o DP', 'dp'], ['quero falar com o departamento pessoal', 'dp'], ['falar com alguém da contabilidade', 'contabil'],
      ['me passa pro pessoal da folha', 'dp'], ['quero falar com alguém do fiscal', 'fiscal'], ['queria o contabil', 'contabil'], ['o fiscal pode me ligar?', 'fiscal']] as const) {
      expect([t, pedido(t)]).toEqual([t, { setor }]);
    }
  });

  it('não dispara: só cita alguém, agradece, conta o que foi, nega, ou o nome não é de uma pessoa só', () => {
    for (const t of ['o vitor já me mandou', 'obrigado vitor', 'Vitor?', 'oi Vitor, bom dia', 'já falei com o Vitor', 'o Vitor me ligou ontem', 'não quero falar com o vitor', 'vou falar com o Vitor depois',
      'vou passar pro Vitor o comprovante', 'o vitor vai me ligar', 'falar com a Joana', 'falar com o Pedro', 'quero falar sobre a Ana', 'preciso da folha de dezembro', 'quero a contabilidade de novembro',
      'me manda a guia do fiscal', 'passa o boleto', 'queria falar com alguém', 'menu', '5', '']) {
      expect([t, pedido(t)]).toEqual([t, null]);
    }
    // dois com o mesmo primeiro nome: não dá para saber quem
    const dois = [...EQUIPE, { uid: 'vit2', nome: 'Vitor.P', departamento: 'fiscal' }];
    expect(pedido('quero falar com o vitor', dois)).toBeNull();
    expect(pedido('quero falar com o fiscal', dois)).toEqual({ setor: 'fiscal' });
  });

  it('os textos, o setor da pessoa e o formato do comQuemQuerFalar', () => {
    expect(textoDoPedidoAvisado({ uid: 'vit', nome: 'Vitor' })).toBe('Certo! Já avisei *Vitor*, que te responde por aqui.');
    expect(textoDoPedidoAvisado({ setor: 'fiscal' })).toBe('Certo! Já avisei o *Fiscal*, alguém de lá te responde por aqui.');
    expect([notaDoPedido({ uid: 'vit', nome: 'Vitor' }), notaDoPedido({ setor: 'dp' })]).toEqual(['O cliente pediu para falar com Vitor', 'O cliente pediu para falar com o DP']);
    expect([setorDaPessoa(EQUIPE[0]), setorDaPessoa(EQUIPE[2]), setorDaPessoa(EQUIPE[3]), setorDaPessoa(null)]).toEqual(['contabil', 'dp', null, null]);
    expect(comQuemDoPedido({ uid: 'ana', nome: 'Ana' }, EQUIPE)).toEqual({ uids: ['ana'], setor: 'fiscal', nome: 'Ana' });
    expect(comQuemDoPedido({ setor: 'dp' }, EQUIPE)).toEqual({ uids: [], setor: 'dp', nome: '' });
    expect(comQuemDoPedido(null, EQUIPE)).toBeNull();
  });
});
