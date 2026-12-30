import * as d from './delegadas';
import { acoesDoStatus, conversaDaTarefa, filtrarPorSituacao, grupoDoPrazo, numerosDaLista, prazoComHora, ultimoMovimento, type Status } from './delegadas';
import { describe, expect, it } from 'vitest';
import {
  atrasada, buscar, celulaDoCsv, comAnexos, comMudancas, gravacaoDasMudancas, mudancasDoRascunho, comoEncolher, nomeDaImagemEncolhida, valeEncolher, comParecer, contarAbas, daAba, emAberto, extensaoDe, historicoDaCriacao, historicoDaMudanca, lerTarefa,
  linhasDaPlanilha, MAIOR_ANEXO, MAIOR_HISTORICO, MAIOR_TITULO, MAIS_ANEXOS, MAIS_PARECERES, mudar, mudouAlgo, noHistorico, nomeDoAnexo, nova, ordenar,
  pessoasDaTarefa, podeExcluir, podeMudar, prazoDaTela, prazoParaTela, prazoValido, problemaDaTarefa, problemaDoParecer, problemaDosAnexos,
  rascunhoDe, rascunhoVazio, semAnexo, statusDaAba, type Rascunho, type TarefaDelegada,
} from './delegadas';

const NILMA = { uid: 'u1', nome: 'Nilma' };
const VITOR = { uid: 'u2', nome: 'Vitor' };
const CLARA = { uid: 'u3', nome: 'Clara' };
const EM = '2026-10-28T12:00:00.000Z';

function tarefa(p: Partial<TarefaDelegada> = {}): TarefaDelegada {
  return {
    id: 't', numero: 1, titulo: 'Conferir o balancete', descricao: '', cliente: p.clientes?.[0] ?? null, clientes: [], prazoHora: '', prioridade: 'normal', prazo: '', status: 'pendente',
    criadaPor: VITOR, responsavel: NILMA, criadaEm: EM, concluidaEm: '', atualizadaEm: EM, pareceres: [], historico: [], anexos: [], ...p,
  };
}
const rascunho = (p: Partial<Rascunho> = {}): Rascunho => ({ ...rascunhoVazio(NILMA), titulo: 'Tarefa', ...p });

describe('o grupo do prazo na lista (09/11/2026)', () => {
  const com = (prazo: string, prazoHora = '') => ({ status: 'pendente' as Status, prazo, prazoHora });
  it('separa pelo prazo: atrasada, hoje, 7 dias, depois e sem prazo', () => {
    expect(grupoDoPrazo(com('2026-11-08'), '2026-11-09', '10:00')).toBe('atrasadas');
    expect(grupoDoPrazo(com('2026-11-09', '09:00'), '2026-11-09', '10:00')).toBe('atrasadas');
    expect(grupoDoPrazo(com('2026-11-09', '18:00'), '2026-11-09', '10:00')).toBe('hoje');
    expect(grupoDoPrazo(com('2026-11-16'), '2026-11-09', '10:00')).toBe('proximos');
    expect(grupoDoPrazo(com('2026-11-17'), '2026-11-09', '10:00')).toBe('depois');
    expect(grupoDoPrazo(com(''), '2026-11-09', '10:00')).toBe('sem-prazo');
  });
});

describe('os números do alto da lista (09/11/2026)', () => {
  const HOJE = '2026-11-09';
  const l = [tarefa({ status: 'pendente', prazo: '2026-11-01' }), tarefa({ status: 'andamento' }), tarefa({ status: 'pausada' }), tarefa({ status: 'andamento', prazo: '2026-11-30' })];
  it('em aberto: o total, um por status e as atrasadas', () => {
    expect(numerosDaLista(l, 'minhas', HOJE).map(n => [n.filtro, n.quantas])).toEqual([['', 4], ['pendente', 1], ['andamento', 2], ['pausada', 1], ['atrasadas', 1]]);
  });
  it('nas encerradas não tem atrasadas', () => {
    expect(numerosDaLista([tarefa({ status: 'concluida' }), tarefa({ status: 'cancelada' })], 'concluidas', HOJE).map(n => n.rotulo)).toEqual(['Encerradas', 'Concluídas', 'Canceladas']);
  });
  it('clicar num número filtra; vazio mostra todas', () => {
    expect(filtrarPorSituacao(l, 'andamento', HOJE)).toHaveLength(2);
    expect(filtrarPorSituacao(l, 'atrasadas', HOJE)).toHaveLength(1);
    expect(filtrarPorSituacao(l, '', HOJE)).toHaveLength(4);
  });
});

describe('a tarefa aprimorada (09/11/2026)', () => {
  it('os botões do responsável seguem o status', () => {
    const ids = (s: Status) => acoesDoStatus(s).map(a => a.id);
    expect(ids('pendente')).toEqual(['iniciar', 'concluir']);
    expect(ids('andamento')).toEqual(['pausar', 'concluir']);
    expect(ids('pausada')).toEqual(['retomar', 'concluir']);
    expect(ids('concluida')).toEqual([]);
    expect(ids('cancelada')).toEqual([]);
  });
  it('a pausada segue em aberto, na aba de quem faz', () => {
    expect(emAberto({ status: 'pausada' })).toBe(true);
  });
  it('vários clientes: o primeiro vai no campo de antes, e a tarefa de antes vira lista', () => {
    const t = nova(rascunho({ clientes: [{ codigo: 1, nome: 'A' }, { codigo: 2, nome: 'B' }] }), { id: 'x', numero: 1, por: VITOR, em: EM });
    expect(t.cliente).toEqual({ codigo: 1, nome: 'A' });
    expect(t.clientes).toHaveLength(2);
    expect(lerTarefa('y', { cliente: { codigo: 9, nome: 'Velho' } }).clientes).toEqual([{ codigo: 9, nome: 'Velho' }]);
    expect(lerTarefa('y', {}).clientes).toEqual([]);
    expect(buscar([t], 'B')).toHaveLength(1);
  });
  it('a hora do prazo: valida, pede a data e conta no atraso de hoje', () => {
    expect(problemaDaTarefa(rascunho({ prazo: '2026-11-10', prazoHora: '25:00' }))).toMatch(/hora/);
    expect(problemaDaTarefa(rascunho({ prazoHora: '10:00' }))).toMatch(/data do prazo/);
    expect(problemaDaTarefa(rascunho({ prazo: '2026-11-10', prazoHora: '10:00' }))).toBe('');
    expect(prazoComHora({ prazo: '2026-11-10', prazoHora: '10:00' })).toBe('10/11/2026 10:00');
    const t = tarefa({ prazo: '2026-11-10', prazoHora: '10:00' });
    expect(atrasada(t, '2026-11-10', '10:01')).toBe(true);
    expect(atrasada(t, '2026-11-10', '09:59')).toBe(false);
  });
  it('o último movimento é de quem iniciou, pausou ou concluiu', () => {
    const t = tarefa({ historico: [{ por: 'V', em: EM, texto: 'Criou a tarefa' }, { por: 'N', em: EM, texto: 'Iniciou a tarefa' }, { por: 'N', em: EM, texto: 'Pausou a tarefa' }, { por: 'N', em: EM, texto: 'Escreveu um parecer' }] });
    expect(ultimoMovimento(t)?.texto).toBe('Pausou a tarefa');
    expect(ultimoMovimento(tarefa())).toBeNull();
  });
});

describe('validação', () => {
  it('título obrigatório e com limite', () => {
    expect(problemaDaTarefa(rascunho({ titulo: '   ' }))).toBe('Escreva o título da tarefa.');
    expect(problemaDaTarefa(rascunho({ titulo: 'x'.repeat(MAIOR_TITULO + 1) }))).toMatch(/título passou/);
    expect(problemaDaTarefa(rascunho())).toBe('');
  });
  it('descrição, responsável, prazo e cliente', () => {
    expect(problemaDaTarefa(rascunho({ descricao: 'x'.repeat(5001) }))).toMatch(/descrição passou/);
    expect(problemaDaTarefa(rascunho({ responsavel: null }))).toBe('Escolha para quem delegar.');
    expect(problemaDaTarefa(rascunho({ prazo: '2026-02-30' }))).toMatch(/prazo/);
    expect(problemaDaTarefa(rascunho({ clientes: [{ codigo: 292, nome: ' ' }] }))).toMatch(/cliente/);
  });
  it('parecer', () => {
    expect(problemaDoParecer(' \n ')).toBe('Escreva o parecer.');
    expect(problemaDoParecer('x'.repeat(2001))).toMatch(/passou/);
    expect(problemaDoParecer('ok', { pareceres: Array.from({ length: MAIS_PARECERES }, () => ({ por: '', em: '', texto: '' })) })).toMatch(/limite/);
    expect(problemaDoParecer('Feito, conferi.')).toBe('');
  });
  it('anexos: vazio, 10 MB, 20 arquivos e 30 MB na tarefa', () => {
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: 0 }])).toMatch(/vazio/);
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: MAIOR_ANEXO + 1 }])).toMatch(/10 MB/);
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: 10 }], Array.from({ length: MAIS_ANEXOS }, () => ({ tamanho: 1 })))).toMatch(/até 20/);
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: MAIOR_ANEXO }], [{ tamanho: MAIOR_ANEXO }, { tamanho: MAIOR_ANEXO }])).toBe('');
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: 1 }], [{ tamanho: MAIOR_ANEXO }, { tamanho: MAIOR_ANEXO }, { tamanho: MAIOR_ANEXO }])).toMatch(/30 MB/);
    expect(problemaDosAnexos([{ nome: 'a.pdf', tamanho: 1000 }])).toBe('');
  });
  it('nome e extensão do arquivo', () => {
    expect(extensaoDe('Balancete 09.PDF')).toBe('pdf');
    expect(extensaoDe('sem-extensao')).toBe('');
    expect(nomeDoAnexo('C:\\pasta\\nota:1?.xml')).toBe('nota_1_.xml');
    expect(nomeDoAnexo('x'.repeat(300) + '.pdf')).toMatch(/^x+\.pdf$/);
    expect(nomeDoAnexo('x'.repeat(300) + '.pdf').length).toBe(160);
  });
});

describe('datas', () => {
  it('prazo válido e conversões', () => {
    expect(prazoValido('')).toBe(true);
    expect(prazoValido('2026-11-10')).toBe(true);
    expect(prazoValido('2026-13-01')).toBe(false);
    expect(prazoParaTela('2026-11-10')).toBe('10/11/2026');
    expect(prazoParaTela('')).toBe('');
    expect(prazoDaTela('10/11/2026')).toBe('2026-11-10');
    expect(prazoDaTela('')).toBe('');
    expect(prazoDaTela('10/11')).toBeNull();
    expect(prazoDaTela('31/02/2026')).toBeNull();
  });
});

describe('lista', () => {
  const hoje = '2026-10-28';
  it('em aberto e atrasada', () => {
    expect(emAberto(tarefa({ status: 'andamento' }))).toBe(true);
    expect(emAberto(tarefa({ status: 'cancelada' }))).toBe(false);
    expect(atrasada(tarefa({ prazo: '2026-10-27' }), hoje)).toBe(true);
    expect(atrasada(tarefa({ prazo: '2026-10-28' }), hoje)).toBe(false);
    expect(atrasada(tarefa({ prazo: '2026-10-27', status: 'concluida' }), hoje)).toBe(false);
    expect(atrasada(tarefa(), hoje)).toBe(false);
  });
  it('atrasadas, depois urgentes, depois o prazo; as encerradas no fim, a mais recente em cima', () => {
    const l = [
      tarefa({ id: 'sem-prazo' }),
      tarefa({ id: 'prazo-longe', prazo: '2026-12-01' }),
      tarefa({ id: 'concluida-antes', status: 'concluida', concluidaEm: '2026-10-01T10:00:00Z' }),
      tarefa({ id: 'urgente', prioridade: 'urgente', prazo: '2026-12-20' }),
      tarefa({ id: 'atrasada', prazo: '2026-10-20' }),
      tarefa({ id: 'prazo-perto', prazo: '2026-10-30' }),
      tarefa({ id: 'concluida-depois', status: 'concluida', concluidaEm: '2026-10-20T10:00:00Z' }),
    ];
    expect(ordenar(l, hoje).map(t => t.id)).toEqual(['atrasada', 'urgente', 'prazo-perto', 'prazo-longe', 'sem-prazo', 'concluida-depois', 'concluida-antes']);
  });
  it('no mesmo prazo, a prioridade maior primeiro', () => {
    const l = [tarefa({ id: 'baixa', prioridade: 'baixa', prazo: '2026-11-01' }), tarefa({ id: 'alta', prioridade: 'alta', prazo: '2026-11-01' })];
    expect(ordenar(l, hoje).map(t => t.id)).toEqual(['alta', 'baixa']);
  });
  it('abas: minhas, delegadas por mim e concluídas', () => {
    const l = [
      tarefa({ id: 'pra-mim', criadaPor: VITOR, responsavel: NILMA }),
      tarefa({ id: 'eu-pra-mim', criadaPor: NILMA, responsavel: NILMA }),
      tarefa({ id: 'eu-pra-clara', criadaPor: NILMA, responsavel: CLARA, status: 'andamento' }),
      tarefa({ id: 'fechada-minha', criadaPor: VITOR, responsavel: NILMA, status: 'concluida' }),
      tarefa({ id: 'cancelada-que-criei', criadaPor: NILMA, responsavel: CLARA, status: 'cancelada' }),
      tarefa({ id: 'dos-outros', criadaPor: VITOR, responsavel: CLARA }),
    ];
    expect(daAba(l, 'minhas', 'u1').map(t => t.id)).toEqual(['pra-mim', 'eu-pra-mim']);
    expect(daAba(l, 'delegadas', 'u1').map(t => t.id)).toEqual(['eu-pra-clara']);
    expect(daAba(l, 'concluidas', 'u1').map(t => t.id)).toEqual(['fechada-minha', 'cancelada-que-criei']);
    expect(contarAbas(l, 'u1')).toEqual({ minhas: 2, delegadas: 1, concluidas: 2 });
    expect(statusDaAba('minhas')).toEqual(['pendente', 'andamento', 'pausada']);
    expect(statusDaAba('concluidas')).toEqual(['concluida', 'cancelada']);
  });
  it('busca no número, título, descrição e cliente, sem acento', () => {
    const l = [
      tarefa({ id: 'a', numero: 12, titulo: 'Guia do DAS', clientes: [{ codigo: 292, nome: 'Exemplo Comércio' }] }),
      tarefa({ id: 'b', numero: 13, titulo: 'Férias', descricao: 'conferir o recibo' }),
    ];
    expect(buscar(l, 'comercio').map(t => t.id)).toEqual(['a']);
    expect(buscar(l, '292').map(t => t.id)).toEqual(['a']);
    expect(buscar(l, 'ferias recibo').map(t => t.id)).toEqual(['b']);
    expect(buscar(l, '13').map(t => t.id)).toEqual(['b']);
    expect(buscar(l, '  ').length).toBe(2);
  });
  it('quem pode mudar e excluir', () => {
    const t = tarefa({ criadaPor: VITOR, responsavel: NILMA });
    expect(podeMudar(t, 'u1')).toBe(true);
    expect(podeMudar(t, 'u2')).toBe(true);
    expect(podeMudar(t, 'u3')).toBe(false);
    expect(podeExcluir(t, 'u1')).toBe(false);
    expect(podeExcluir(t, 'u2')).toBe(true);
    expect(podeExcluir(t, 'u3', true)).toBe(true);
  });
  it('os Detalhes da concluída não se editam mais, nem de quem criou (16/11/2026)', () => {
    expect(d.detalhesTravados(tarefa({ status: 'concluida' }))).toBe(true);
    expect(d.detalhesTravados(tarefa({ status: 'concluida', tipo: 'documentos' }))).toBe(true);
    expect(d.detalhesTravados(tarefa({ status: 'concluida', tipo: 'envio' }))).toBe(true);
    for (const s of ['pendente', 'andamento', 'pausada', 'cancelada'] as const) expect(d.detalhesTravados(tarefa({ status: s }))).toBe(false);
  });
});

describe('histórico', () => {
  it('a criação: criou e delegou (para outra pessoa)', () => {
    expect(historicoDaCriacao({ criadaPor: VITOR, responsavel: NILMA }, EM).map(n => n.texto)).toEqual(['Criou a tarefa', 'Delegou para Nilma']);
    expect(historicoDaCriacao({ criadaPor: NILMA, responsavel: NILMA }, EM).map(n => n.texto)).toEqual(['Criou a tarefa']);
  });
  it('cada mudança vira uma linha', () => {
    const antes = tarefa({ prazo: '2026-11-10', clientes: [{ codigo: 292, nome: 'Exemplo' }] });
    const r = { ...rascunhoDe(antes), titulo: 'Novo título', descricao: 'agora tem', responsavel: CLARA, status: 'andamento' as const, prioridade: 'alta' as const, prazo: '2026-11-12', clientes: [], prazoHora: '' };
    expect(historicoDaMudanca(antes, r, 'Vitor', EM).map(n => n.texto)).toEqual([
      'Mudou o título para "Novo título"',
      'Mudou a descrição',
      'Tirou o cliente 292 · Exemplo',
      'Delegou de Nilma para Clara',
      'Iniciou a tarefa',
      'Mudou a prioridade de Normal para Alta',
      'Mudou o prazo de 10/11/2026 para 12/11/2026',
    ]);
    expect(historicoDaMudanca(tarefa(), { ...rascunhoDe(tarefa()), prazo: '2026-11-01', clientes: [{ codigo: 14, nome: 'Alfa' }] }, 'V', EM).map(n => n.texto))
      .toEqual(['Vinculou o cliente 14 · Alfa', 'Pôs o prazo 01/11/2026']);
    expect(historicoDaMudanca(antes, { ...rascunhoDe(antes), prazo: '', clientes: [{ codigo: 14, nome: 'Alfa' }] }, 'V', EM).map(n => n.texto))
      .toEqual(['Trocou o cliente de 292 · Exemplo para 14 · Alfa', 'Tirou o prazo 10/11/2026']);
  });
  it('sem mudança, nada (os espaços das pontas não contam)', () => {
    const t = tarefa({ titulo: 'Conferir' });
    expect(mudouAlgo(t, { ...rascunhoDe(t), titulo: '  Conferir ' })).toBe(false);
    expect(mudar(t, rascunhoDe(t), NILMA, EM)).toBe(t);
  });
  it('guarda só as últimas', () => {
    const muitas = Array.from({ length: MAIOR_HISTORICO }, (_, i) => ({ por: '', em: '', texto: String(i) }));
    const h = noHistorico(muitas, [{ por: '', em: '', texto: 'nova' }]);
    expect(h.length).toBe(MAIOR_HISTORICO);
    expect(h[0].texto).toBe('1');
    expect(h[h.length - 1].texto).toBe('nova');
  });
});

describe('gravar só o que a pessoa mudou (30/10/2026)', () => {
  it('as mudanças são só os campos diferentes do que ela abriu (os espaços das pontas não contam)', () => {
    const t = tarefa({ clientes: [{ codigo: 292, nome: 'Exemplo' }] });
    const inicial = rascunhoDe(t);
    expect(mudancasDoRascunho(inicial, { ...inicial, titulo: '  Conferir o balancete ' })).toEqual({});
    expect(mudancasDoRascunho(inicial, { ...inicial, clientes: [{ codigo: 292, nome: 'Exemplo' }] })).toEqual({});
    expect(mudancasDoRascunho(inicial, { ...inicial, prioridade: 'alta', prazo: '2026-11-12' })).toEqual({ prioridade: 'alta', prazo: '2026-11-12' });
    expect(mudancasDoRascunho(inicial, { ...inicial, responsavel: { ...NILMA } })).toEqual({});
    expect(mudancasDoRascunho(inicial, { ...inicial, responsavel: CLARA })).toEqual({ responsavel: CLARA });
  });
  it('não desfaz o que outra pessoa mudou enquanto o formulário estava aberto', () => {
    // a Nilma abriu a tarefa pendente com ela; enquanto isso o Vitor pôs em andamento e delegou para a Clara
    const aberta = tarefa();
    const noBanco = tarefa({ status: 'andamento', responsavel: CLARA, atualizadaEm: '2026-10-28T13:00:00.000Z' });
    const m = mudancasDoRascunho(rascunhoDe(aberta), { ...rascunhoDe(aberta), prioridade: 'urgente' });
    expect(comMudancas(noBanco, m)).toEqual({ ...rascunhoDe(noBanco), prioridade: 'urgente' });
    const g = gravacaoDasMudancas(noBanco, m, NILMA, EM);
    expect(g.campos).toEqual({ prioridade: 'urgente' });
    expect(g.linhas.map(n => n.texto)).toEqual(['Mudou a prioridade de Normal para Urgente']);
    expect(g.tarefa.status).toBe('andamento');
    expect(g.tarefa.responsavel).toEqual(CLARA);
  });
  it('concluir grava a data de conclusão junto; o que já está igual no banco não grava nada', () => {
    const t = tarefa();
    const g = gravacaoDasMudancas(t, { status: 'concluida' }, NILMA, EM);
    expect(g.campos).toEqual({ status: 'concluida', concluidaEm: EM });
    const igual = gravacaoDasMudancas(tarefa({ status: 'concluida', concluidaEm: EM }), { status: 'concluida' }, NILMA, '2026-10-29T00:00:00Z');
    expect(igual.campos).toEqual({});
    expect(igual.linhas).toEqual([]);
  });
});

describe('criar e mudar', () => {
  it('a nova: o texto limpo, o histórico da criação e a conclusão', () => {
    const t = nova(rascunho({ titulo: '  Guia  ', responsavel: CLARA, clientes: [{ codigo: 292, nome: ' Exemplo ' }] }), { id: 'x', numero: 7, por: NILMA, em: EM });
    expect(t.titulo).toBe('Guia');
    expect(t.cliente).toEqual({ codigo: 292, nome: 'Exemplo' });
    expect(t.criadaPor).toEqual(NILMA);
    expect(t.responsavel).toEqual(CLARA);
    expect(t.concluidaEm).toBe('');
    expect(t.historico.map(n => n.texto)).toEqual(['Criou a tarefa', 'Delegou para Clara']);
    expect(pessoasDaTarefa(t)).toEqual(['u1', 'u3']);
    expect(pessoasDaTarefa(nova(rascunho(), { id: 'y', numero: 8, por: NILMA, em: EM }))).toEqual(['u1']);
  });
  it('concluir põe a data; reabrir tira', () => {
    const t = tarefa();
    const feita = mudar(t, { ...rascunhoDe(t), status: 'concluida' }, NILMA, EM);
    expect(feita.concluidaEm).toBe(EM);
    expect(feita.historico.at(-1)?.texto).toBe('Concluiu a tarefa');
    const depois = mudar(feita, { ...rascunhoDe(feita), prioridade: 'alta' }, NILMA, '2026-10-29T00:00:00Z');
    expect(depois.concluidaEm).toBe(EM);
    const reaberta = mudar(feita, { ...rascunhoDe(feita), status: 'andamento' }, NILMA, '2026-10-29T00:00:00Z');
    expect(reaberta.concluidaEm).toBe('');
  });
  it('parecer e anexos entram no histórico', () => {
    const t = comParecer(tarefa(), '  Conferi tudo. ', 'Nilma', EM);
    expect(t.pareceres).toEqual([{ por: 'Nilma', em: EM, texto: 'Conferi tudo.' }]);
    expect(t.historico.at(-1)?.texto).toBe('Escreveu um parecer');
    const a = { id: 'a1', nome: 'nota.pdf', extensao: 'pdf', tamanho: 100, em: EM, por: 'Nilma', partes: 1 };
    const com = comAnexos(t, [a], 'Nilma', EM);
    expect(com.anexos).toEqual([a]);
    expect(com.historico.at(-1)?.texto).toBe('Anexou o arquivo nota.pdf');
    const sem = semAnexo(com, 'a1', 'Vitor', EM);
    expect(sem.anexos).toEqual([]);
    expect(sem.historico.at(-1)).toEqual({ por: 'Vitor', em: EM, texto: 'Tirou o arquivo nota.pdf' });
    expect(semAnexo(sem, 'nao-tem', 'Vitor', EM)).toBe(sem);
  });
});

describe('ler do banco e exportar', () => {
  it('o documento torto fica no padrão', () => {
    const t = lerTarefa('d1', { numero: '3', titulo: 'X', prioridade: 'qualquer', status: 'sumido', prazo: '2026-99-99', cliente: { codigo: '292', nome: 'Exemplo' },
      criadaPor: { uid: 'u2', nome: 'Vitor' }, responsavel: { uid: 'u1', nome: 'Nilma' }, criadaEm: EM, historico: [{ por: 'Vitor', em: EM, texto: 'Criou a tarefa' }, 'lixo'],
      anexos: [{ id: 'a1', nome: 'n.pdf', tamanho: 10, partes: 1 }, { id: 'a2', nome: 'sem-partes.pdf' }] });
    expect(t.numero).toBe(3);
    expect(t.prioridade).toBe('normal');
    expect(t.status).toBe('pendente');
    expect(t.prazo).toBe('');
    expect(t.cliente).toEqual({ codigo: 292, nome: 'Exemplo' });
    expect(t.atualizadaEm).toBe(EM);
    expect(t.historico.length).toBe(1);
    expect(t.anexos.map(a => a.id)).toEqual(['a1']);
    expect(lerTarefa('d2', { cliente: { codigo: null, nome: '' } }).cliente).toBeNull();
    expect(lerTarefa('d3', { cliente: { codigo: null, nome: 'Nova' } }).cliente).toEqual({ codigo: null, nome: 'Nova' });
  });
  it('as linhas da planilha e a célula do CSV', () => {
    const l = linhasDaPlanilha([tarefa({ numero: 4, prazo: '2026-11-10', clientes: [{ codigo: 292, nome: 'Exemplo' }], status: 'concluida', concluidaEm: EM })]);
    expect(l[0]).toEqual([4, 'Concluída', 'Conferir o balancete', 'Normal', '10/11/2026', '292 · Exemplo', 'Nilma', 'Vitor', '28/10/2026', '28/10/2026', '']);
    // criada e concluída às 22h de Brasília (01h do dia seguinte em UTC): a planilha mostra o dia daqui
    const noite = linhasDaPlanilha([tarefa({ criadaEm: '2026-10-29T01:30:00.000Z', status: 'concluida', concluidaEm: '2026-10-30T01:00:00.000Z' })]);
    expect(noite[0].slice(8, 10)).toEqual(['28/10/2026', '29/10/2026']);
    expect(celulaDoCsv('a;b')).toBe('"a;b"');
    expect(celulaDoCsv('diz "oi"')).toBe('"diz ""oi"""');
    expect(celulaDoCsv(12)).toBe('12');
  });
});

describe('encolher os anexos', () => {
  it('imagem redesenha, o já comprimido fica, o resto vai em gzip', () => {
    expect(comoEncolher('print.PNG')).toBe('imagem');
    expect(comoEncolher('foto.jpeg')).toBe('imagem');
    expect(comoEncolher('planilha.xlsx')).toBe('nada');
    expect(comoEncolher('notas.zip')).toBe('nada');
    expect(comoEncolher('animado.gif')).toBe('nada');
    expect(comoEncolher('nota.xml')).toBe('gzip');
    expect(comoEncolher('balancete.pdf')).toBe('gzip');
    expect(comoEncolher('sem-extensao')).toBe('gzip');
  });
  it('só vale se tirou 5%', () => {
    expect(valeEncolher(1000, 950)).toBe(true);
    expect(valeEncolher(1000, 960)).toBe(false);
    expect(valeEncolher(1000, 0)).toBe(false);
  });
  it('a imagem encolhida vira .webp', () => {
    expect(nomeDaImagemEncolhida('Print 1.PNG')).toBe('Print 1.webp');
    expect(nomeDaImagemEncolhida('foto')).toBe('foto.webp');
  });
  it('o print colado nos Detalhes ganha o número seguinte e é reconhecido depois de virar WebP', () => {
    expect(d.nomeDoPrintColado([], 'image/png')).toBe('Print colado 1.png');
    expect(d.nomeDoPrintColado(['contrato.pdf', 'Print colado 1.webp', 'Print colado 4.webp'], 'image/jpeg')).toBe('Print colado 5.jpg');
    expect(d.ehPrintColado(nomeDaImagemEncolhida(d.nomeDoPrintColado([], 'image/png')))).toBe(true);
    expect(d.ehPrintColado('Print 1.webp')).toBe(false);
    expect(d.ehPrintColado('contrato.pdf')).toBe(false);
  });
  it('lê o gzip do banco só quando é true', () => {
    const base = { id: 'a', nome: 'n.xml', extensao: 'xml', tamanho: 10, em: EM, por: 'Nilma', partes: 1 };
    expect(lerTarefa('t', { anexos: [{ ...base, gzip: true }] }).anexos[0].gzip).toBe(true);
    expect('gzip' in lerTarefa('t', { anexos: [{ ...base, gzip: 'sim' }] }).anexos[0]).toBe(false);
  });
});

describe('a etapa delegada (Clientes e Fornecedores, 10/11/2026)', () => {
  const por = { uid: 'a', nome: 'Ana' };
  const etapaDelegada = { etapa: 'clientes' as const, rota: '901', periodo: '2026-09', todas: false, contas: [{ codigo: '111', nome: 'Exemplo' }], feitas: [] };
  const base = d.nova({ ...d.rascunhoVazio({ uid: 'b', nome: 'Bia' }), titulo: 'Clientes', etapaDelegada }, { id: 'x', numero: 1, por, em: '2026-11-10T10:00:00.000Z' });
  it('a escolhida está na delegação; a outra não; com todas, qualquer uma', () => {
    expect(d.contaNaDelegacao(etapaDelegada, '111')).toBe(true);
    expect(d.contaNaDelegacao(etapaDelegada, '222')).toBe(false);
    expect(d.contaNaDelegacao({ ...etapaDelegada, todas: true, contas: [] }, '222')).toBe(true);
  });
  it('marcar e desmarcar como feita, com o histórico; volta igual do banco', () => {
    const feita = d.comContaFeita(base, etapaDelegada.contas[0], true, 'Bia', '2026-11-10T11:00:00.000Z');
    expect(feita.etapaDelegada?.feitas).toEqual(['111']);
    expect(feita.historico.at(-1)?.texto).toBe('Marcou como feita: 111 Exemplo');
    expect(d.comContaFeita(feita, etapaDelegada.contas[0], false, 'Bia', '2026-11-10T12:00:00.000Z').etapaDelegada?.feitas).toEqual([]);
    expect(d.lerTarefa('x', feita as unknown as Record<string, unknown>).etapaDelegada).toEqual(feita.etapaDelegada);
  });
});

describe('o expediente: pausa sozinha no almoço e à noite (12/11/2026)', () => {
  // horas de Brasília (UTC−3)
  const br = (dia: string, hora: string) => new Date(dia + 'T' + hora + ':00.000-03:00');
  const DIA = '2026-11-12';
  it('pausa às 11:05, volta às 13:00, pausa às 18:05 e volta às 07:00', () => {
    expect(d.noIntervalo(br(DIA, '11:04'))).toBe(false);
    expect(d.noIntervalo(br(DIA, '11:05'))).toBe(true);
    expect(d.noIntervalo(br(DIA, '12:59'))).toBe(true);
    expect(d.noIntervalo(br(DIA, '13:00'))).toBe(false);
    expect(d.noIntervalo(br(DIA, '18:04'))).toBe(false);
    expect(d.noIntervalo(br(DIA, '18:05'))).toBe(true);
    expect(d.noIntervalo(br(DIA, '23:30'))).toBe(true);
    expect(d.noIntervalo(br('2026-11-13', '06:59'))).toBe(true);
    expect(d.noIntervalo(br('2026-11-13', '07:00'))).toBe(false);
  });

  it('na sexta-feira a tarde pausa às 17:05 (13/11/2026); quinta segue 18:05', () => {
    const SEXTA = '2026-11-13';
    expect(new Date(SEXTA + 'T12:00:00.000-03:00').getUTCDay()).toBe(5);
    expect(d.noIntervalo(br(SEXTA, '17:04'))).toBe(false);
    expect(d.noIntervalo(br(SEXTA, '17:05'))).toBe(true);
    expect(d.noIntervalo(br(SEXTA, '18:00'))).toBe(true);
    expect(d.noIntervalo(br(DIA, '17:30'))).toBe(false);
    // a tela se redesenha às 17:05 e a tarefa volta só na segunda às 07:00 (o fim de semana não tem expediente)
    expect(d.proximaVirada(br(SEXTA, '16:00')).toISOString()).toBe(br(SEXTA, '17:05').toISOString());
    expect(d.voltaDoIntervalo(br(SEXTA, '17:30'))).toBe('segunda 07:00');
    // o tempo trabalhado da sexta à tarde para nas 17:05: 13:00–17:05 = 245 min
    expect(d.minutosDeExpediente(br(SEXTA, '13:00').getTime(), br(SEXTA, '19:00').getTime())).toBe(245);
    expect(d.minutosDeExpediente(br(DIA, '13:00').getTime(), br(DIA, '19:00').getTime())).toBe(305);
  });

  it('sábado e domingo não funcionam (13/11/2026: "sabado e domingo nao funciona")', () => {
    const SABADO = '2026-11-14', DOMINGO = '2026-11-15', SEGUNDA = '2026-11-16';
    expect(d.noIntervalo(br(SABADO, '09:00'))).toBe(true);
    expect(d.noIntervalo(br(DOMINGO, '14:00'))).toBe(true);
    expect(d.noIntervalo(br(SEGUNDA, '07:00'))).toBe(false);
    expect(d.proximaVirada(br(SABADO, '09:00')).toISOString()).toBe(br(SEGUNDA, '07:00').toISOString());
    expect(d.voltaDoIntervalo(br(SABADO, '09:00'))).toBe('segunda 07:00');
    // domingo à noite: a segunda é amanhã, sem o dia na frente
    expect(d.voltaDoIntervalo(br(DOMINGO, '20:00'))).toBe('07:00');
    expect(d.rotuloNoHorario({ status: 'andamento' }, br(SABADO, '09:00'))).toBe('Pausada até segunda 07:00');
    // sexta 17:00 até segunda 08:00: 5 min na sexta e 60 na segunda; o fim de semana não conta
    expect(d.minutosDeExpediente(br('2026-11-13', '17:00').getTime(), br(SEGUNDA, '08:00').getTime())).toBe(65);
    // a semana de 16 a 20/11: 4 dias de 550 min (07:00–11:05 e 13:00–18:05); a sexta 20/11 é feriado (Consciência Negra)
    expect(d.minutosDeExpediente(br(SEGUNDA, '00:00').getTime(), br('2026-11-23', '00:00').getTime())).toBe(4 * 550);
    // uma semana sem feriado (23 a 27/11): 4 dias de 550 e a sexta com 490
    expect(d.minutosDeExpediente(br('2026-11-23', '00:00').getTime(), br('2026-11-30', '00:00').getTime())).toBe(4 * 550 + 490);
  });
  it('o feriado não funciona; o ponto facultativo e o meio expediente, sim (15/11/2026: "Só nos feriados")', () => {
    // Tiradentes (terça, 21/04): parado o dia inteiro; volta na quarta às 07:00
    expect(d.noIntervalo(br('2026-04-21', '09:00'))).toBe(true);
    expect(d.voltaDoIntervalo(br('2026-04-20', '18:30'))).toBe('quarta 07:00');
    expect(d.minutosDeExpediente(br('2026-04-21', '00:00').getTime(), br('2026-04-22', '00:00').getTime())).toBe(0);
    // a Consciência Negra (sexta, 20/11): na quinta às 18:05 a tarefa só volta na segunda
    expect(d.rotuloNoHorario({ status: 'andamento' }, br('2026-11-19', '19:00'))).toBe('Pausada até segunda 07:00');
    // o ponto facultativo (segunda, 20/04) e a véspera de Natal (meio expediente) contam o dia inteiro
    expect(d.noIntervalo(br('2026-04-20', '09:00'))).toBe(false);
    expect(d.noIntervalo(br('2026-12-24', '15:00'))).toBe(false);
  });
  it('o feriado nacional para o cronômetro mesmo sem o decreto do ano (30/12/2026)', () => {
    const minutos = (dia: string, seguinte: string) => d.minutosDeExpediente(br(dia, '00:00').getTime(), br(seguinte, '00:00').getTime());
    expect(minutos('2027-03-26', '2027-03-27')).toBe(0);
    expect(minutos('2027-04-21', '2027-04-22')).toBe(0);
    expect(minutos('2027-09-07', '2027-09-08')).toBe(0);
    expect(minutos('2027-04-20', '2027-04-21')).toBe(550);
  });
  it('não depende do fuso do computador: 11:05 em Brasília é 14:05 UTC', () => {
    expect(d.noIntervalo('2026-11-12T14:04:00.000Z')).toBe(false);
    expect(d.noIntervalo('2026-11-12T14:05:00.000Z')).toBe(true);
  });
  it('a em andamento aparece Pausada no intervalo, com a hora da volta, e só tem o Concluir', () => {
    const t = tarefa({ status: 'andamento' });
    expect(d.situacaoNoHorario(t, br(DIA, '12:00'))).toEqual({ status: 'pausada', automatica: true, volta: '13:00' });
    expect(d.rotuloNoHorario(t, br(DIA, '20:00'))).toBe('Pausada até 07:00');
    expect(d.rotuloNoHorario(t, br(DIA, '02:00'))).toBe('Pausada até 07:00');
    expect(d.acoesNoHorario(t, br(DIA, '12:00')).map(a => a.id)).toEqual(['concluir']);
    expect(d.situacaoNoHorario(t, br(DIA, '13:00'))).toEqual({ status: 'andamento', automatica: false, volta: '' });
    expect(d.acoesNoHorario(t, br(DIA, '13:00')).map(a => a.id)).toEqual(['pausar', 'concluir']);
  });
  it('a pendente, a pausada à mão e a encerrada não mudam no intervalo', () => {
    for (const status of ['pendente', 'pausada', 'concluida'] as Status[]) expect(d.situacaoNoHorario(tarefa({ status }), br(DIA, '12:00')).automatica).toBe(false);
    expect(d.acoesNoHorario(tarefa({ status: 'pendente' }), br(DIA, '20:00')).map(a => a.id)).toEqual(['iniciar', 'concluir']);
  });
  it('a próxima virada: a tela se redesenha na pausa e na volta', () => {
    expect(d.proximaVirada(br(DIA, '10:00')).getTime()).toBe(br(DIA, '11:05').getTime());
    expect(d.proximaVirada(br(DIA, '11:05')).getTime()).toBe(br(DIA, '13:00').getTime());
    expect(d.proximaVirada(br(DIA, '18:10')).getTime()).toBe(br('2026-11-13', '07:00').getTime());
    expect(d.proximaVirada(br(DIA, '05:00')).getTime()).toBe(br(DIA, '07:00').getTime());
  });
  it('o tempo de expediente desconta o almoço e a noite', () => {
    const m = (a: Date, b: Date) => d.minutosDeExpediente(a.getTime(), b.getTime());
    expect(m(br(DIA, '10:00'), br(DIA, '14:00'))).toBe(65 + 60);
    expect(m(br(DIA, '17:00'), br('2026-11-13', '08:00'))).toBe(65 + 60);
    expect(m(br(DIA, '12:00'), br(DIA, '12:50'))).toBe(0);
    expect(m(br(DIA, '07:00'), br('2026-11-13', '07:00'))).toBe(245 + 305);
    expect(m(br(DIA, '14:00'), br(DIA, '10:00'))).toBe(0);
  });
  it('o tempo trabalhado vem do histórico: Iniciou, Pausou, Retomou e Concluiu', () => {
    const h = (hora: string, texto: string) => ({ por: 'Clara', em: br(DIA, hora).toISOString(), texto });
    const t = tarefa({ status: 'concluida', responsavel: CLARA, historico: [
      h('08:00', 'Criou a tarefa'), h('09:00', 'Iniciou a tarefa'), h('10:00', 'Pausou a tarefa'), h('10:30', 'Retomou a tarefa'), h('14:00', 'Concluiu a tarefa'),
    ] });
    // 09–10 (60) + 10:30–11:05 (35) + 13:00–14:00 (60)
    expect(d.minutosTrabalhados(t, br(DIA, '20:00'))).toBe(155);
    expect(d.duracaoParaTela(155)).toBe('2h 35min');
    expect(d.duracaoParaTela(40)).toBe('40min');
    expect(d.duracaoParaTela(120)).toBe('2h');
  });
  it('a em andamento conta até agora, pulando a noite', () => {
    const t = tarefa({ status: 'andamento', historico: [{ por: 'Clara', em: br(DIA, '17:00').toISOString(), texto: 'Iniciou a tarefa' }] });
    expect(d.minutosTrabalhados(t, br('2026-11-13', '07:30'))).toBe(65 + 30);
  });
  it('a nascida em andamento ("Já estava fazendo") leva o Iniciou e conta desde a criação', () => {
    const t = nova(rascunho({ status: 'andamento' }), { id: 'x', numero: 1, por: NILMA, em: br(DIA, '09:00').toISOString() });
    expect(t.historico.map(n => n.texto)).toEqual(['Criou a tarefa', 'Iniciou a tarefa']);
    expect(d.minutosTrabalhados(t, br(DIA, '09:45'))).toBe(45);
    // a de antes, sem a linha do Iniciou: conta desde criadaEm
    const antiga = tarefa({ status: 'andamento', criadaEm: br(DIA, '09:00').toISOString(), historico: [] });
    expect(d.minutosTrabalhados(antiga, br(DIA, '09:30'))).toBe(30);
  });
  it('concluída direto da pendente: sem tempo trabalhado', () => {
    const t = tarefa({ status: 'concluida', historico: [{ por: 'Clara', em: br(DIA, '09:00').toISOString(), texto: 'Concluiu a tarefa' }] });
    expect(d.minutosTrabalhados(t, br(DIA, '10:00'))).toBe(0);
  });
  it('quem recebeu conclui a pendente pelo botão: grava concluida e a data', () => {
    const t = tarefa({ status: 'pendente', responsavel: CLARA });
    const { campos, linhas } = gravacaoDasMudancas(t, { status: 'concluida' }, CLARA, EM);
    expect(campos).toEqual({ status: 'concluida', concluidaEm: EM });
    expect(linhas.map(l => l.texto)).toEqual(['Concluiu a tarefa']);
    expect(podeMudar(t, CLARA.uid)).toBe(true);
  });
});

describe('a tarefa em conjunto (12/11/2026)', () => {
  const em = (etapa: string, responsavel = NILMA, status: Status = 'pendente', p: Partial<d.EtapaDelegada> = {}) =>
    tarefa({ responsavel, status, etapaDelegada: { etapa, rota: '10-empresa', periodo: '2026-10', todas: true, contas: [], feitas: [], conjunto: true, ...p } });
  it('a pessoa vê só as etapas que recebeu nesta empresa e período', () => {
    const lista = [em('clientes'), em('caixa'), em('bancos', CLARA), em('caixa', NILMA, 'cancelada', { etapa: 'estoque' }), em('fornecedores', NILMA, 'pendente', { rota: '11-outra' })];
    expect(d.etapasDaPessoaEmConjunto(lista, '10-empresa', '2026-10', NILMA.uid)).toEqual(['clientes', 'caixa']);
    expect(d.etapasDaPessoaEmConjunto(lista, '10-empresa', '2026-10', CLARA.uid)).toEqual(['bancos']);
    expect(d.etapasDaPessoaEmConjunto(lista, '10-empresa', '2026-09', NILMA.uid)).toEqual([]);
    expect(d.etapasDaPessoaEmConjunto(lista, '10-empresa', '2026-10', '')).toEqual([]);
  });
  it('a delegação de antes (só a etapa, pela tarefa) não é em conjunto', () => {
    const antiga = tarefa({ etapaDelegada: { etapa: 'clientes', rota: '10-empresa', periodo: '2026-10', todas: true, contas: [], feitas: [] } });
    expect(d.tarefasEmConjunto([antiga], '10-empresa', '2026-10')).toEqual([]);
  });
  it('lê do banco a etapa de qualquer id só na tarefa em conjunto', () => {
    const doc = (etapaDelegada: object) => ({ ...tarefa(), etapaDelegada });
    expect(d.lerTarefa('t', doc({ etapa: 'caixa', rota: 'r', periodo: 'p', todas: true, contas: [], feitas: [], conjunto: true }))?.etapaDelegada).toEqual({ etapa: 'caixa', rota: 'r', periodo: 'p', todas: true, contas: [], feitas: [], conjunto: true });
    expect(d.lerTarefa('t', doc({ etapa: 'caixa', rota: 'r', periodo: 'p', todas: true, contas: [], feitas: [] }))?.etapaDelegada).toBeUndefined();
    expect(d.lerTarefa('t', doc({ etapa: 'clientes', rota: 'r', periodo: 'p', todas: true, contas: [], feitas: [] }))?.etapaDelegada?.conjunto).toBeUndefined();
  });
});

describe('o pedido de documentos e o Visualizado (12/11/2026)', () => {
  const anexo = { id: 'a', nome: 'nota.pdf', extensao: 'pdf', tamanho: 10, em: EM, por: 'Clara', partes: 1 };
  it('a nova de pedido leva o tipo; a comum não', () => {
    expect(nova(rascunho({ responsavel: CLARA, tipo: 'documentos' }), { id: 'x', numero: 1, por: VITOR, em: EM }).tipo).toBe('documentos');
    expect('tipo' in nova(rascunho(), { id: 'y', numero: 2, por: VITOR, em: EM })).toBe(false);
  });
  it('sem anexo, o Concluir de sempre; com anexo, "Anexei tudo, concluir"', () => {
    const agora = new Date('2026-11-12T10:00:00.000-03:00');
    const sem = tarefa({ tipo: 'documentos', responsavel: CLARA });
    expect(d.acoesDaTarefa(sem, agora).map(a => a.rotulo)).toEqual(['Iniciar', 'Concluir']);
    expect(d.podeConfirmarDocumentos(sem)).toBe(false);
    const com = { ...sem, anexos: [anexo] };
    expect(d.podeConfirmarDocumentos(com)).toBe(true);
    expect(d.acoesDaTarefa(com, agora).find(a => a.id === 'concluir')).toEqual({ id: 'concluir', rotulo: 'Anexei tudo, concluir', status: 'concluida' });
    expect(d.podeConfirmarDocumentos({ ...com, status: 'concluida' })).toBe(false);
    expect(d.acoesDaTarefa(tarefa({ anexos: [anexo] }), agora).find(a => a.id === 'concluir')?.rotulo).toBe('Concluir');
  });
  it('marca visualizada só quem recebeu, uma vez, e não na que é para si mesmo', () => {
    const t = tarefa({ criadaPor: VITOR, responsavel: CLARA });
    expect(d.marcaVisualizada(t, CLARA.uid)).toBe(true);
    expect(d.marcaVisualizada(t, VITOR.uid)).toBe(false);
    expect(d.marcaVisualizada({ ...t, visualizadaEm: EM }, CLARA.uid)).toBe(false);
    expect(d.marcaVisualizada(tarefa({ criadaPor: CLARA, responsavel: CLARA }), CLARA.uid)).toBe(false);
  });
  it('o rótulo do Visualizado na hora de Brasília', () => {
    const t = tarefa({ criadaPor: VITOR, responsavel: CLARA });
    expect(d.rotuloDaVisualizacao(t)).toBe('Ainda não visualizada');
    expect(d.rotuloDaVisualizacao({ ...t, visualizadaEm: '2026-11-12T17:03:00.000Z' })).toBe('Visualizada 12/11 14:03');
    expect(d.rotuloDaVisualizacao({ ...t, visualizadaEm: '2026-11-13T01:30:00.000Z' })).toBe('Visualizada 12/11 22:30');
    expect(d.rotuloDaVisualizacao(tarefa({ criadaPor: CLARA, responsavel: CLARA }))).toBe('');
  });
  it('lê o tipo e o visualizadaEm do banco; o que não é "documentos" some', () => {
    const base = { numero: 1, titulo: 'x', criadaPor: VITOR, responsavel: CLARA, criadaEm: EM };
    const t = lerTarefa('a', { ...base, tipo: 'documentos', visualizadaEm: EM });
    expect([t.tipo, t.visualizadaEm]).toEqual(['documentos', EM]);
    const u = lerTarefa('b', { ...base, tipo: 'outro' });
    expect('tipo' in u || 'visualizadaEm' in u).toBe(false);
  });
});

describe('os links fixados na tarefa (o Início novo)', () => {
  it('aceita só http(s), sem repetir', () => {
    expect(d.problemaDoLink('https://www.gov.br')).toBe('');
    expect(d.problemaDoLink('javascript:alert(1)')).toMatch(/https/);
    expect(d.problemaDoLink('')).toBe('Cole o link.');
    expect(d.problemaDoLink('https://a.com', [{ url: 'https://a.com' }])).toMatch(/já está/);
  });
  it('o colado sem o https:// ganha o https://; a lista mostra o site e o caminho', () => {
    expect(d.linkCompleto(' www.gov.br/receita ')).toBe('https://www.gov.br/receita');
    expect(d.linkCompleto('drive.google.com')).toBe('https://drive.google.com');
    expect(d.linkCompleto('http://a.com')).toBe('http://a.com');
    expect(d.linkCompleto('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(d.linkCompleto('não é link')).toBe('não é link');
    expect(d.linkCompleto('relatorio')).toBe('relatorio');
    expect(d.rotuloDoLink('https://www.gov.br/receita/?x=1')).toBe('gov.br/receita');
    expect(d.rotuloDoLink('https://drive.google.com/')).toBe('drive.google.com');
    expect(d.rotuloDoLink('xx')).toBe('xx');
  });
  it('fixa e tira, com o histórico', () => {
    const t = d.comLink(tarefa(), ' https://a.com ', 'Vitor', EM);
    expect(t.links).toEqual([{ url: 'https://a.com', por: 'Vitor', em: EM }]);
    expect(t.historico.at(-1)?.texto).toBe('Fixou o link https://a.com');
    const sem = d.semLink(t, 'https://a.com', 'Vitor', EM);
    expect(sem.links).toEqual([]);
    expect(d.lerTarefa('x', { links: [{ url: 'https://b.com', por: 'V', em: EM }, { url: '' }] }).links).toEqual([{ url: 'https://b.com', por: 'V', em: EM }]);
  });
});

describe('delegar documentos no Início novo (13/11/2026)', () => {
  const vazio = d.rascunhoVazio(null);
  const eu = { uid: 'eu', nome: 'Eu' }, ana = { uid: 'ana', nome: 'Ana' }, bia = { uid: 'bia', nome: 'Bia' };
  const tarefa = (x: Partial<d.TarefaDelegada>): d.TarefaDelegada => ({ ...d.nova({ ...vazio, titulo: 'T', clientes: [{ codigo: null, nome: 'C' }], responsavel: ana }, { id: 'x', numero: 1, por: eu, em: '2026-11-13T10:00:00Z' }), ...x });

  it('requerer: o tipo documentos, com o prazo e a prioridade, sem a hora', () => {
    const r = d.rascunhoDosDocumentos({ ...vazio, prazo: '2026-11-20', prazoHora: '10:00', prioridade: 'urgente' }, 'requerer');
    expect(r).toMatchObject({ titulo: 'Pedido de documentos', tipo: 'documentos', prazo: '2026-11-20', prazoHora: '', prioridade: 'urgente', status: 'pendente' });
  });
  it('enviar: o tipo envio, sem prazo nem prioridade', () => {
    const r = d.rascunhoDosDocumentos({ ...vazio, prazo: '2026-11-20', prioridade: 'alta' }, 'enviar');
    expect(r).toMatchObject({ titulo: 'Envio de documentos', tipo: 'envio', prazo: '', prioridade: 'normal' });
  });
  it('o que falta: o modo, o cliente, a pessoa; o requerer para uma só e com prazo; o enviar com arquivo ou link', () => {
    const ok = { modo: 'requerer' as const, clientes: 1, pessoas: 1, anexos: 0, links: 0, prazo: '2026-11-20' };
    expect(d.problemaDosDocumentos(ok)).toBe('');
    expect(d.problemaDosDocumentos({ ...ok, modo: null })).toMatch(/enviar ou requerer/);
    expect(d.problemaDosDocumentos({ ...ok, clientes: 0 })).toMatch(/cliente/);
    expect(d.problemaDosDocumentos({ ...ok, pessoas: 0 })).toMatch(/para quem/);
    expect(d.problemaDosDocumentos({ ...ok, pessoas: 2 })).toMatch(/uma pessoa só/);
    expect(d.problemaDosDocumentos({ ...ok, prazo: '' })).toMatch(/prazo/);
    expect(d.problemaDosDocumentos({ ...ok, modo: 'enviar', pessoas: 3, prazo: '' })).toMatch(/arquivos ou cole o link/);
    expect(d.problemaDosDocumentos({ ...ok, modo: 'enviar', pessoas: 3, links: 1 })).toBe('');
  });
  it('o envio e o requerer ficam na aba Documentos', () => {
    expect(d.pedeDocumentos({ tipo: 'envio' })).toBe(true);
    expect(d.pedeDocumentos({ tipo: 'documentos' })).toBe(true);
    expect(d.pedeDocumentos({})).toBe(false);
    expect(d.requerDocumentos({ tipo: 'envio' })).toBe(false);
  });
  it('envio: quem recebe confirma o recebimento; quem enviou vê se visualizou e se confirmou', () => {
    const t = tarefa({ tipo: 'envio' });
    expect(d.acoesDosDocumentos(t, 'ana').map(a => a.id)).toEqual(['confirmarRecebimento']);
    expect(d.acoesDosDocumentos(t, 'eu')).toEqual([]);
    expect(d.situacaoDosDocumentos(t)).toBe('Ana ainda não visualizou.');
    expect(d.situacaoDosDocumentos({ ...t, visualizadaEm: '2026-11-13T10:05:00Z' })).toMatch(/visualizou e ainda não confirmou/);
    // confirmar não encerra: a tarefa segue com ela até o Concluir (30/12/2026)
    const confirmada = d.gravacaoDasMudancas(t, { status: 'andamento' }, ana, '2026-11-13T11:00:00Z');
    expect(confirmada.linhas.map(l => l.texto)).toEqual(['Confirmou o recebimento']);
    expect(d.emAberto(confirmada.tarefa)).toBe(true);
    expect(d.situacaoDosDocumentos(confirmada.tarefa)).toBe('Ana confirmou o recebimento e ainda não concluiu.');
    expect(d.acoesDosDocumentos(confirmada.tarefa, 'ana').map(a => a.id)).toEqual(['concluirEnvio']);
    expect(d.lembraDeConfirmar({ ...confirmada.tarefa, visualizadaEm: '2026-11-13T10:05:00Z' }, 'ana')).toBe(false);
    const concluida = d.gravacaoDasMudancas(confirmada.tarefa, { status: 'concluida' }, ana, '2026-11-13T12:00:00Z');
    expect(concluida.linhas.map(l => l.texto)).toEqual(['Concluiu a tarefa']);
    expect(d.situacaoDosDocumentos(concluida.tarefa)).toBe('Ana confirmou o recebimento e concluiu.');
    // a reaberta que já tinha sido confirmada não pede de novo
    expect(d.acoesDosDocumentos({ ...concluida.tarefa, status: 'pendente' }, 'ana').map(a => a.id)).toEqual(['concluirEnvio']);
    // nas Tarefas: o documento em aberto só na aba dele; o concluído, também nas Concluídas
    expect([d.naListaDasTarefas(t), d.naListaDasTarefas(concluida.tarefa), d.naListaDasTarefas(tarefa({}))]).toEqual([false, true, true]);
  });
  it('o lembrete de 10 em 10 min: só o envio visualizado e sem confirmar, para quem recebeu', () => {
    const t = tarefa({ tipo: 'envio', visualizadaEm: '2026-11-13T10:05:00Z' });
    expect(d.LEMBRETE_DE_RECEBIMENTO_MS).toBe(600_000);
    expect(d.lembraDeConfirmar(t, 'ana')).toBe(true);
    expect(d.lembraDeConfirmar(t, 'eu')).toBe(false);
    expect(d.lembraDeConfirmar({ ...t, visualizadaEm: undefined }, 'ana')).toBe(false);
    expect(d.lembraDeConfirmar({ ...t, status: 'concluida' }, 'ana')).toBe(false);
    expect(d.lembraDeConfirmar({ ...t, tipo: 'documentos' }, 'ana')).toBe(false);
  });
  it('requerer: quem recebe repassa ou envia (com algo anexado); quem pediu contesta ou confirma', () => {
    const t = tarefa({ tipo: 'documentos' });
    expect(d.acoesDosDocumentos(t, 'ana').map(a => a.id)).toEqual(['repassar']);
    const comAnexo = { ...t, anexos: [{ id: 'a', nome: 'a.pdf', extensao: 'pdf', tamanho: 1, em: '', por: 'Ana', partes: 1 }] };
    expect(d.acoesDosDocumentos(comAnexo, 'ana').map(a => a.id)).toEqual(['repassar', 'enviarDocumentos']);
    expect(d.acoesDosDocumentos(comAnexo, 'eu')).toEqual([]);
    const enviada = d.gravacaoDasMudancas(comAnexo, { entrega: 'enviada' }, ana, '2026-11-13T11:00:00Z');
    expect(enviada.campos).toEqual({ entrega: 'enviada' });
    expect(enviada.linhas.map(l => l.texto)).toEqual(['Enviou os documentos para conferir']);
    expect(d.acoesDosDocumentos(enviada.tarefa, 'eu').map(a => a.id)).toEqual(['contestar', 'confirmarTudo']);
    expect(d.acoesDosDocumentos(enviada.tarefa, 'ana')).toEqual([]);
    const contestada = d.gravacaoDasMudancas(enviada.tarefa, { entrega: 'contestada' }, eu, '2026-11-13T12:00:00Z').tarefa;
    expect(d.situacaoDosDocumentos(contestada)).toBe('Contestado: Ana precisa mandar o que faltou.');
    expect(d.situacaoDosDocumentos({ ...contestada, pareceres: [{ por: 'Eu', em: '', texto: 'Falta outubro' }] })).toBe('Contestado ("Falta outubro"): Ana precisa mandar o que faltou.');
    expect(d.acoesDosDocumentos(contestada, 'ana').map(a => a.id)).toEqual(['repassar', 'enviarDocumentos']);
    const concluida = d.gravacaoDasMudancas(enviada.tarefa, { status: 'concluida' }, eu, '2026-11-13T12:00:00Z');
    expect(concluida.linhas.map(l => l.texto)).toEqual(['Conferiu: veio tudo', 'Concluiu a tarefa']);
  });
  it('repassar: o novo responsável segue o mesmo fluxo, do começo', () => {
    const t = tarefa({ tipo: 'documentos', entrega: 'contestada' });
    const g = d.gravacaoDasMudancas(t, { responsavel: bia, entrega: '' }, ana, '2026-11-13T13:00:00Z');
    expect(g.campos).toMatchObject({ responsavel: bia, entrega: '' });
    expect(g.linhas.map(l => l.texto)).toEqual(['Delegou de Ana para Bia']);
    expect(d.pessoasDaTarefa(g.tarefa)).toEqual(['eu', 'bia']);
    expect(d.acoesDosDocumentos(g.tarefa, 'bia').map(a => a.id)).toEqual(['repassar']);
  });
  it('lê o tipo envio e a entrega do banco', () => {
    const t = d.lerTarefa('x', { numero: 1, titulo: 'T', tipo: 'envio', entrega: 'enviada', criadaPor: eu, responsavel: ana });
    expect(t.tipo).toBe('envio');
    expect(t.entrega).toBe('enviada');
    expect(d.lerTarefa('x', { tipo: 'outro', entrega: 'x' })).not.toHaveProperty('tipo');
  });
});

describe('o Pausar e o Retomar de quem delegou (03/12/2026)', () => {
  const NO_INTERVALO = '2026-12-03T15:00:00.000Z'; // 12:00 em Brasília
  const NO_EXPEDIENTE = '2026-12-03T17:00:00.000Z'; // 14:00 em Brasília
  const ids = (t: TarefaDelegada, uid: string, agora = NO_EXPEDIENTE) => d.pausaDeQuemDelegou(t, uid, agora)?.id ?? null;
  it('quem delegou (pelo uid) pausa a em andamento e retoma a pausada', () => {
    expect(ids(tarefa({ status: 'andamento' }), VITOR.uid)).toBe('pausar');
    expect(ids(tarefa({ status: 'pausada' }), VITOR.uid)).toBe('retomar');
    expect(d.pausaDeQuemDelegou(tarefa({ status: 'andamento' }), VITOR.uid, NO_EXPEDIENTE)?.status).toBe('pausada');
    expect(d.pausaDeQuemDelegou(tarefa({ status: 'pausada' }), VITOR.uid, NO_EXPEDIENTE)?.status).toBe('andamento');
  });
  it('não aparece para quem faz, para outra pessoa, na pendente, na encerrada, nos documentos nem no intervalo', () => {
    expect(ids(tarefa({ status: 'andamento' }), NILMA.uid)).toBeNull();
    expect(ids(tarefa({ status: 'andamento' }), CLARA.uid)).toBeNull();
    expect(ids(tarefa({ status: 'andamento' }), '')).toBeNull();
    expect(ids(tarefa({ status: 'andamento', criadaPor: { uid: VITOR.uid, nome: 'Outro nome' } }), VITOR.uid)).toBe('pausar');
    expect(ids(tarefa({ status: 'andamento', responsavel: VITOR }), VITOR.uid)).toBeNull();
    expect(ids(tarefa({ status: 'pendente' }), VITOR.uid)).toBeNull();
    expect(ids(tarefa({ status: 'concluida' }), VITOR.uid)).toBeNull();
    expect(ids(tarefa({ status: 'andamento', tipo: 'documentos' }), VITOR.uid)).toBeNull();
    expect(ids(tarefa({ status: 'andamento' }), VITOR.uid, NO_INTERVALO)).toBeNull();
  });
  it('pausar para o cronômetro e retomar volta (o histórico de sempre)', () => {
    const h = (texto: string, em: string) => ({ por: 'Vitor', em, texto });
    const pausada = tarefa({ status: 'pausada', historico: [h('Iniciou a tarefa', '2026-12-03T10:00:00.000Z'), h('Pausou a tarefa', '2026-12-03T11:00:00.000Z')] });
    expect(d.minutosTrabalhados(pausada, '2026-12-03T13:00:00.000Z')).toBe(60);
    const retomada = { ...pausada, status: 'andamento' as Status, historico: [...pausada.historico, h('Retomou a tarefa', '2026-12-03T13:00:00.000Z')] };
    expect(d.minutosTrabalhados(retomada, '2026-12-03T13:30:00.000Z')).toBe(90);
  });
});

describe('a tarefa em conjunto: quem criou marca outras pessoas para ver (08/12/2026)', () => {
  const SAVIO = { uid: 'u4', nome: 'Sávio' };
  const o = { id: 'n', numero: 9, por: VITOR, em: EM };
  const emConjunto = (p: Partial<TarefaDelegada> = {}) => tarefa({ participantes: [CLARA], ...p });

  it('nova: guarda os marcados pelo uid, sem quem criou, sem o responsável e sem repetir, e conta no histórico', () => {
    const t = d.novaComParticipantes(rascunho({ participantes: [VITOR, NILMA, CLARA, { uid: CLARA.uid, nome: 'Outro nome' }, SAVIO] }), o);
    expect(t.participantes).toEqual([CLARA, SAVIO]);
    expect(t.historico.map(h => h.texto)).toEqual(['Criou a tarefa', 'Delegou para Nilma', 'Tarefa em conjunto com Clara, Sávio']);
    expect(d.quemVe(t)).toEqual([VITOR.uid, NILMA.uid, CLARA.uid, SAVIO.uid]);
  });
  it('sem ninguém marcado, é a tarefa de sempre (sem o campo)', () => {
    expect(d.novaComParticipantes(rascunho(), o)).toEqual(nova(rascunho(), o));
    expect('participantes' in d.novaComParticipantes(rascunho({ participantes: [] }), o)).toBe(false);
    expect(d.quemVe(tarefa())).toEqual(pessoasDaTarefa(tarefa()));
  });
  it('quem foi marcado só vê: não muda, não exclui, e a em aberto não entra nas minhas', () => {
    expect([CLARA, VITOR, NILMA, SAVIO].map(p => d.soVe(emConjunto(), p.uid))).toEqual([true, false, false, false]);
    expect(d.soVe(emConjunto(), '')).toBe(false);
    expect(podeMudar(emConjunto(), CLARA.uid)).toBe(false);
    expect(podeExcluir(emConjunto(), CLARA.uid)).toBe(false);
    expect(contarAbas([emConjunto()], CLARA.uid)).toEqual({ minhas: 0, delegadas: 0, concluidas: 0 });
    expect(contarAbas([emConjunto({ status: 'concluida' })], CLARA.uid)).toEqual({ minhas: 0, delegadas: 0, concluidas: 1 });
    expect(contarAbas([emConjunto({ status: 'concluida' })], SAVIO.uid).concluidas).toBe(0);
  });
  it('marcado que depois virou o responsável faz a tarefa, e não aparece duas vezes', () => {
    const t = emConjunto({ responsavel: CLARA });
    expect(d.soVe(t, CLARA.uid)).toBe(false);
    expect(d.quemVe(t)).toEqual([VITOR.uid, CLARA.uid]);
    expect(d.dicaDoConjunto(t)).toBe('Tarefa em conjunto: Vitor, Clara');
  });
  it('quem criou marca e tira, com uma linha no histórico para cada pessoa', () => {
    const g = gravacaoDasMudancas(emConjunto(), { participantes: [SAVIO] }, VITOR, EM);
    expect(g.campos).toEqual({ participantes: [SAVIO] });
    expect(g.linhas.map(l => l.texto)).toEqual(['Tirou Clara da tarefa em conjunto', 'Marcou Sávio na tarefa em conjunto']);
    expect(gravacaoDasMudancas(emConjunto(), { participantes: [] }, VITOR, EM).tarefa.participantes).toEqual([]);
  });
  it('outra pessoa não muda os marcados, nem o responsável; a mudança dela no resto vale', () => {
    const g = gravacaoDasMudancas(emConjunto(), { participantes: [], status: 'andamento' }, NILMA, EM);
    expect(g.campos).toEqual({ status: 'andamento' });
    expect(g.tarefa.participantes).toEqual([CLARA]);
  });
  it('o Salvar só leva os marcados quando mudaram, em qualquer ordem', () => {
    const r = rascunhoDe(emConjunto({ participantes: [CLARA, SAVIO] }));
    expect(mudancasDoRascunho(r, { ...r, participantes: [SAVIO, CLARA] })).toEqual({});
    expect(mudancasDoRascunho(rascunhoDe(tarefa()), { ...rascunhoDe(tarefa()), participantes: [] })).toEqual({});
    expect(mudancasDoRascunho(r, { ...r, participantes: [CLARA] })).toEqual({ participantes: [CLARA] });
    expect(gravacaoDasMudancas(emConjunto(), { status: 'andamento' }, VITOR, EM).campos).toEqual({ status: 'andamento' });
  });
  it('lê do banco, e o que veio torto fica de fora', () => {
    const { id, ...doc } = emConjunto();
    expect(d.lerTarefa(id, doc as unknown as Record<string, unknown>).participantes).toEqual([CLARA]);
    expect(d.lerTarefa(id, { ...doc, participantes: [null, {}, 'x', CLARA, CLARA] }).participantes).toEqual([CLARA]);
    expect('participantes' in d.lerTarefa(id, { ...doc, participantes: 'x' })).toBe(false);
  });
  it('a próxima da recorrente continua com os mesmos', () => {
    const recorrencia = { repete: 'mensal' as const, ancora: '2026-12-10', dia: 10 };
    expect(d.rascunhoDaProxima(emConjunto({ status: 'concluida', recorrencia }))?.participantes).toEqual([CLARA]);
    expect('participantes' in d.rascunhoDaProxima(tarefa({ status: 'concluida', recorrencia }))!).toBe(false);
  });
  it('tem limite de pessoas', () => {
    const muitas = Array.from({ length: d.MAIS_PARTICIPANTES + 1 }, (_, i) => ({ uid: 'p' + i, nome: 'P' + i }));
    expect(problemaDaTarefa(rascunho({ participantes: muitas }))).toContain('até 30 pessoas');
    expect(problemaDaTarefa(rascunho({ participantes: muitas.slice(1) }))).toBe('');
  });
});

describe('os botões na tarefa em conjunto (acoesDeQuem)', () => {
  const p = (uid: string) => ({ uid, nome: uid });
  const t = { status: 'pendente' as const, anexos: [], criadaPor: p('ana'), responsavel: p('bia'), participantes: [p('caio')] };
  const ids = (uid: string, ligado = true, x: typeof t = t) => d.acoesDeQuem(x, uid, '2026-12-16T13:00:00.000Z', ligado).map(a => a.id);

  it('quem criou, o responsável e o incluído iniciam e concluem', () => {
    for (const uid of ['ana', 'bia', 'caio']) expect(ids(uid)).toEqual(['iniciar', 'concluir']);
  });
  it('quem não está na tarefa não tem botão', () => expect(ids('duda')).toEqual([]));
  it('desligada, ou sem conjunto, só o responsável', () => {
    expect(ids('caio', false)).toEqual([]);
    expect(ids('ana', true, { ...t, participantes: [] })).toEqual([]);
    expect(ids('bia', false)).toEqual(['iniciar', 'concluir']);
  });
});

describe('a conversa da tarefa concluída (30/12/2026)', () => {
  const nota = (por: string, em: string, texto: string) => ({ por, em: '2026-12-30T16:' + em + 'Z', texto });
  const pareceres = [nota('Clara', '10:00.000', 'Já comecei'), nota('Clara', '56:04.240', 'Peça a nota 10'), nota('Savio', '58:00.000', 'Obrigado')];
  const historico = [nota('Savio', '00:00.000', 'Criou a tarefa'), nota('Clara', '56:04.485', 'Concluiu a tarefa')];

  it('marca só o que foi escrito ao concluir', () => {
    expect(conversaDaTarefa({ status: 'concluida', pareceres, historico }).map(m => m.retorno)).toEqual([false, true, false]);
  });
  it('sem conclusão, ou reaberta, nada é retorno', () => {
    expect(conversaDaTarefa({ status: 'andamento', pareceres, historico }).some(m => m.retorno)).toBe(false);
    expect(conversaDaTarefa({ status: 'concluida', pareceres: [pareceres[0]], historico }).some(m => m.retorno)).toBe(false);
  });
});
