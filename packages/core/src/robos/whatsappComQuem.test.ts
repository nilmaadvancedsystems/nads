import { describe, expect, it } from 'vitest';
import { comQuemQuerFalar } from './whatsappComQuem';
import { respostaDoEscritor } from './whatsappAtendimento';
import { textoDoProtocoloAberto } from './whatsappProtocolo';

const EQUIPE = [
  { uid: 'gus', nome: 'Gustavo.S', departamento: 'contabil', roles: ['staff', 'admin'] },
  { uid: 'fel', nome: 'Felipe Souza', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] },
  { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
  { uid: 'dir', nome: 'Nilma', nivel: 'dono', roles: ['admin'] },
  { uid: 'boy', nome: 'Jonas', roles: ['office_boy'] },
  { uid: 'ex', nome: 'Pedro', departamento: 'fiscal', roles: ['staff'], ativo: false },
];
const quem = (t: string, equipe = EQUIPE, resp: string[] = []) => comQuemQuerFalar(t, equipe, resp);

describe('"queria falar com o Gustavo" (10/12/2026)', () => {
  it('o nome de alguém da equipe, com jeito de pedido', () => {
    expect(quem('Queria falar com Gustavo')).toEqual({ uids: ['gus'], setor: 'contabil', nome: 'Gustavo' });
    for (const t of ['quero falar com o Gustavo por favor', 'Bom dia, pode chamar o GUSTAVO?', 'me passa pro gustavo', 'transfere para o Gustavo', 'cadê o Gustavo', 'falar c/ gustavo', 'preciso tratar direto com o sr. Gustavo', 'Gustavo?', 'Oi Gustavo, bom dia', 'o Gustavo está aí?', 'quero falar com o Gustavo Santos sobre o balanço']) expect([t, quem(t)?.uids]).toEqual([t, ['gus']]);
    expect(quem('falar com o savio')).toEqual({ uids: ['sav'], setor: 'dp', nome: 'Sávio' });
    // sem setor: quem chama resolve
    expect(quem('quero falar com a Nilma')).toEqual({ uids: ['dir'], setor: null, nome: 'Nilma' });
  });

  it('o setor', () => {
    expect(quem('quero falar com alguém do fiscal')).toEqual({ uids: [], setor: 'fiscal', nome: '' });
    expect([quem('falar com o departamento pessoal')?.setor, quem('me passa para o RH')?.setor, quem('preciso falar com o contador')?.setor, quem('falar com o pessoal do DP')?.setor]).toEqual(['dp', 'dp', 'contabil', 'dp']);
  });

  it('não é pedido para falar: o nome no meio de outra coisa, quem não é da equipe, quem saiu e o office boy', () => {
    for (const t of ['me manda o recibo de férias do Felipe', 'já falei com o Gustavo e ele resolveu', 'a Ana, minha funcionária, entrou de férias', 'passa o boleto', 'vou falar com minha esposa Ana', 'quero falar sobre a Ana', 'falar com a Joana', 'falar com o Pedro', 'falar com o Jonas', 'queria falar com alguém', 'me manda o DAS de outubro', 'fiscal', 'bom dia', '5', '']) expect([t, quem(t)]).toEqual([t, null]);
  });

  it('dois com o mesmo nome: o sobrenome, ou quem cuida da empresa; sem isso, os dois recebem', () => {
    const dois = [...EQUIPE, { uid: 'gus2', nome: 'Gustavo.P', departamento: 'fiscal', roles: ['staff'] }];
    expect(quem('falar com o Gustavo', dois)?.uids).toEqual(['gus', 'gus2']);
    expect(quem('falar com o Gustavo Pereira', dois)).toMatchObject({ uids: ['gus2'], setor: 'fiscal' });
    expect(quem('falar com o Gustavo', dois, ['Ana', 'Gustavo.P'])?.uids).toEqual(['gus2']);
    // e o cliente lê o nome uma vez só
    expect(textoDoProtocoloAberto({ protocolo: '2026-000001', setor: 'contabil', nomes: ['Gustavo.S', 'Gustavo.P'], fora: '' })).toContain('Gustavo vai te responder');
  });

  it('o Claude diz o setor do assunto ("ta chamando sempre a mesma pessoa")', () => {
    const setor = (mais: object) => respostaDoEscritor(JSON.stringify({ resposta: 'ok', documentos: [], equipe: ['x'], chamado: null, ...mais }), [])?.setor;
    expect([setor({ setor: 'dp' }), setor({ setor: ' Fiscal ' }), setor({ setor: '' }), setor({ setor: 'rh' }), setor({})]).toEqual(['dp', 'fiscal', undefined, undefined, undefined]);
    // férias, admissão e demissão são do DP mesmo sem ele dizer
    expect(setor({ chamado: { tipo: 'ferias', titulo: '', texto: 'férias do João' } })).toBe('dp');
  });
});
