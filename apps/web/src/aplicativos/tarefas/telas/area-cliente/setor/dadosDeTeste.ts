// Os dados de teste da Área do Cliente por setor (30/12/2026: "deixa disponivel dados de teste"). Tudo inventado: empresas,
// pessoas e valores que não existem, com as datas contadas a partir de agora. Dois cenários: o movimentado (pedidos novos,
// vistos, atrasados e concluídos nos dois setores, meses completos e incompletos, recálculo) e o sem nada a fazer.
// Fica só na memória da tela: nada vai para o banco, para o Drive nem para o RH NET.
import { areaCliente as ac } from '@nads/core';
import type { ChamadoNaEquipe, MensagemNaEquipe, RecebidoDoCliente } from '../../../dados/areaCliente';
import { TEXTO_DO_CANCELAMENTO } from '../../../../cliente/dados/pedidosFeitos';
import { mesAnterior, type ArquivoDoDpNaPasta, type RelacaoDaEmpresa } from './regras';

export type CenarioDeTeste = 'movimentado' | 'em-dia';
export const CENARIOS_DE_TESTE: readonly { valor: CenarioDeTeste; rotulo: string; dica: string }[] = [
  { valor: 'movimentado', rotulo: 'Dia movimentado', dica: 'Pedidos novos, vistos, atrasados e concluídos; meses completos e incompletos' },
  { valor: 'em-dia', rotulo: 'Nada a fazer', dica: 'Tudo respondido e conferido' },
];

export interface EmpresaDeTeste { codigo: number; nome: string; responsavel: string; relacao: RelacaoDaEmpresa }

export interface EnviadoDeTeste { id: string; nome: string; codigo: string; area: ac.AreaDoEscritorio; criadoEm: string; situacao: 'pronto' | 'erro' | 'fila'; erro: string; comoGuia: string; imposto?: boolean; soNoDrive?: string }

export interface DadosDeTeste {
  empresas: EmpresaDeTeste[];
  chamados: ChamadoNaEquipe[];
  recebidos: RecebidoDoCliente[];
  /** os documentos do DP na pasta de cada empresa, por mês ('aaaa-mm') e código */
  dp: Record<string, Record<string, ArquivoDoDpNaPasta[]>>;
  enviados: EnviadoDeTeste[];
}

const SICOOB = { id: 'sicoob', nome: 'Sicoob', marca: 'sicoob' };
const ITAU = { id: 'itau', nome: 'Itaú', marca: 'itau' };
const BRADESCO = { id: 'bradesco', nome: 'Bradesco', marca: 'bradesco' };

const relacao = (segmento: 'comercio' | 'servico', bancos: typeof SICOOB[], ligada = true): RelacaoDaEmpresa =>
  ({ ligada, empresa: { segmentos: [segmento], prestaServico: segmento === 'servico', bancos }, desmarcados: [], conferidos: [] });

/** As empresas inventadas (os códigos 91xx não existem no cadastro). */
const EMPRESAS: readonly EmpresaDeTeste[] = [
  { codigo: 9101, nome: 'PADARIA TRIGO DOURADO LTDA', responsavel: 'Rafael', relacao: relacao('comercio', [SICOOB, ITAU]) },
  { codigo: 9102, nome: 'OFICINA DOIS IRMAOS LTDA', responsavel: 'Rafael', relacao: relacao('servico', [BRADESCO]) },
  { codigo: 9103, nome: 'MERCADO BOA PRACA LTDA', responsavel: 'Camila', relacao: relacao('comercio', [SICOOB]) },
  { codigo: 9104, nome: 'CLINICA SORRISO VIVO LTDA', responsavel: 'Camila', relacao: relacao('servico', [ITAU]) },
  { codigo: 9105, nome: 'TRANSPORTES SERRA AZUL LTDA', responsavel: 'Rafael', relacao: relacao('servico', [BRADESCO], false) },
];
const nomeDa = (codigo: number) => EMPRESAS.find(e => e.codigo === codigo)!.nome;

/** O texto como a Área do Cliente monta: o título e uma linha "Rótulo: valor" para cada campo. */
const pedido = (titulo: string, campos: [string, string][]) => [titulo, '', ...campos.map(([r, v]) => r + ': ' + v)].join('\n');

export function dadosDeTeste(cenario: CenarioDeTeste, agora: Date): DadosDeTeste {
  const ha = (dias: number, horas = 0) => new Date(agora.getTime() - dias * 864e5 - horas * 36e5).toISOString();
  const dia = (daquiA: number) => new Date(agora.getTime() + daquiA * 864e5).toLocaleDateString('pt-BR');
  const mes = mesAnterior(agora);
  const mmAaaa = mes.slice(5, 7) + '/' + mes.slice(0, 4);
  const emDia = cenario === 'em-dia';

  let n = 0;
  const chamado = (codigo: number, tipo: ac.TipoDeChamado, texto: string, criado: string, mais: Partial<ChamadoNaEquipe> & { respostas?: MensagemNaEquipe[] } = {}): ChamadoNaEquipe => {
    const { respostas = [], ...resto } = mais;
    const mensagens: MensagemNaEquipe[] = [{ de: 'cliente', autor: '', texto, em: criado }, ...respostas];
    return { id: 'teste-' + (++n), token: 'teste', codigos: [codigo], empresa: nomeDa(codigo), tipo, titulo: ac.tituloDoChamado(tipo, texto), situacao: 'aberto', mensagens,
      criadoEm: criado, atualizadoEm: mensagens[mensagens.length - 1].em, avaliacao: null, passos: {}, ...resto };
  };
  const nossa = (texto: string, em: string, autor = 'Júlia'): MensagemNaEquipe => ({ de: 'escritorio', autor, texto, em });
  const dele = (texto: string, em: string): MensagemNaEquipe => ({ de: 'cliente', autor: '', texto, em });

  const admissao = (nome: string, cargo: string, inicio: string) => pedido('Admissão: ' + nome + ' (' + cargo + ')', [
    ['Nome completo', nome], ['CPF', '000.000.000-00'], ['Nascimento', '14/03/1998'], ['Cargo', cargo], ['Salário', '1.980,00'], ['Recebe por', 'Mês'],
    ['Início', inicio], ['Contrato', 'Experiência de 45 dias'], ['Horas por semana', '44'],
  ]);
  const ferias = (nome: string, inicio: string, dias: string) => pedido('Férias: ' + nome + ' a partir de ' + inicio, [['Funcionário', nome], ['Início', inicio], ['Dias', dias], ['Adiantar metade do 13º', 'Não']]);
  const demissao = (nome: string, ultimo: string, motivo: string) => pedido('Demissão: ' + nome + ' (último dia ' + ultimo + ')', [['Funcionário', nome], ['Último dia', ultimo], ['Motivo', motivo], ['Aviso prévio', 'Trabalhado']]);
  const recalculo = (guias: [string, string, string][], pagarEm: string) =>
    'Recalcular ' + (guias.length === 1 ? 'guia' : 'guias') + '\n\n' + guias.map(([imposto, ref, valor]) => imposto + ', competência ' + ref + ', ' + valor + ', para pagar em ' + pagarEm).join('\n');

  const [pRecebido, pConferidos] = ac.passosDoTipo('admissao');
  const [fRecebido, fCalculadas, fRecibo] = ac.passosDoTipo('ferias');

  const chamados: ChamadoNaEquipe[] = emDia ? [
    chamado(9101, 'ferias', ferias('Marcos Antunes', dia(20), '30'), ha(6), { situacao: 'concluido', passos: { [fRecebido]: ha(6), [fCalculadas]: ha(5), [fRecibo]: ha(4) },
      respostas: [nossa('Férias programadas. O recibo está em Documentos, Do escritório.', ha(4))], avaliacao: { nota: 5, comentario: 'Rápido e sem complicação', em: ha(3) } }),
    chamado(9103, 'documento', recalculo([['DAS', mmAaaa, 'R$ 1.842,10']], dia(2)), ha(3), { situacao: 'concluido', respostas: [nossa('Guia recalculada, já está em Minhas guias.', ha(2), 'Camila')] }),
  ] : [
    // ---------- DP ----------
    // nova, de hoje: ninguém do DP abriu (o cliente lê "Enviada"); já foi para o RH NET, falta liberar
    chamado(9101, 'admissao', admissao('Larissa Prado', 'Atendente', dia(6)), ha(0, 2), { rhnet: { situacao: 'cadastrado', id: 5512, erro: '' } }),
    // vista: o DP abriu e está no meio dos passos
    chamado(9103, 'ferias', ferias('Renato Campos', dia(34), '20'), ha(2), { situacao: 'em andamento', passos: { [fRecebido]: ha(2) } }),
    // atrasada: aberta há cinco dias sem ninguém abrir
    chamado(9102, 'demissao', demissao('Paulo Sérgio Lima', dia(3), 'Pedido de demissão'), ha(5)),
    // o cliente escreveu de novo depois da resposta: a vez é da equipe
    chamado(9104, 'admissao', admissao('Bianca Rezende', 'Recepcionista', dia(12)), ha(3), { situacao: 'respondido', passos: { [pRecebido]: ha(3) },
      respostas: [nossa('Faltou a foto do RG da Bianca. Pode mandar por aqui?', ha(2)), dele('Mandei agora pelo WhatsApp, pode conferir?', ha(1))] }),
    // respondida há seis dias e o cliente sumiu: esperando o cliente
    chamado(9105, 'admissao', admissao('Diego Faria', 'Motorista', dia(9)), ha(8), { situacao: 'respondido', passos: { [pRecebido]: ha(8), [pConferidos]: ha(6) },
      respostas: [nossa('O exame admissional precisa estar feito antes do primeiro dia. Já marcou?', ha(6))] }),
    // cancelada pelo cliente: só falta concluir
    chamado(9101, 'ferias', ferias('Sônia Batista', dia(15), '10'), ha(2), { respostas: [dele(TEXTO_DO_CANCELAMENTO, ha(1))] }),
    // pedido com guia dos dois setores: o FGTS é do DP, o DAS é do Fiscal
    chamado(9103, 'documento', recalculo([['FGTS', mmAaaa, 'R$ 964,32'], ['DAS', mmAaaa, 'R$ 2.317,80']], dia(3)), ha(1)),
    // concluída, com a nota do cliente
    chamado(9102, 'ferias', ferias('Marta Oliveira', dia(-3), '30'), ha(20), { situacao: 'concluido', passos: { [fRecebido]: ha(20), [fCalculadas]: ha(19), [fRecibo]: ha(18) },
      respostas: [nossa('Recibo de férias pronto, está em Documentos, Do escritório.', ha(18))], avaliacao: { nota: 5, comentario: 'Resolveram no mesmo dia', em: ha(17) } }),
    // ---------- Fiscal e Contábil ----------
    // recálculo atrasado: quatro dias sem resposta
    chamado(9101, 'documento', recalculo([['DAS', mmAaaa, 'R$ 3.105,44'], ['ICMS', mmAaaa, 'R$ 812,09']], dia(2)), ha(4)),
    // o cliente avisou que mandou os documentos do mês
    chamado(9101, 'documento', ['Documentos de ' + mmAaaa + ' enviados', '', 'Notas de entrada: 312 arquivos', 'Notas de saída: 1 arquivo', 'Extrato Sicoob: 1 arquivo', 'Comprovantes Sicoob: 4 arquivos'].join('\n'), ha(0, 5)),
    // dúvida em que o cliente respondeu de volta
    chamado(9104, 'duvida', 'Preciso do balancete de ' + mmAaaa + ' para o banco. Conseguem me mandar até sexta?', ha(2), { situacao: 'respondido',
      respostas: [nossa('Conseguimos. O banco pediu assinado pelo contador?', ha(1, 6), 'Camila'), dele('Sim, assinado e com o carimbo.', ha(1))] }),
    // respondida há oito dias: o cliente está atrasado
    chamado(9105, 'outro', 'Vamos trocar o endereço da empresa em janeiro. O que vocês precisam?', ha(10), { situacao: 'respondido',
      respostas: [nossa('Precisamos do contrato de locação novo e do IPTU do imóvel. Pode mandar por aqui.', ha(8), 'Rafael')] }),
    // concluído
    chamado(9102, 'documento', recalculo([['ISS', mmAaaa, 'R$ 428,00']], dia(-2)), ha(9), { situacao: 'concluido', respostas: [nossa('Guia recalculada, já está em Minhas guias.', ha(8), 'Rafael')] }),
  ];

  let r = 0;
  const recebido = (codigo: number, nome: string, tipo: ac.TipoDeEnvio, em: string, mais: Partial<RecebidoDoCliente> = {}): RecebidoDoCliente => ({
    id: 'teste-r' + (++r), token: 'teste', codigo, empresa: nomeDa(codigo), nome, tipo, tamanho: 180_000 + r * 37_000, pastaDrive: codigo + ' › ' + mes.slice(0, 4) + ' › ÁREA DO CLIENTE',
    arquivoDrive: nome, recebidoEm: em, guia: '', ...mais,
  });
  const daRelacao = (item: string, nome: string) => ac.prefixoDaRelacao(item, mes) + nome;
  const aprovado = (em: string) => ({ aprovado: { por: 'Rafael', em } });

  const distribuicaoDeTeste = ac.arquivoDaDistribuicao([{ data: mes + '-10', valor: 4000, banco: 'Sicoob' }, { data: mes + '-24', valor: 1500.5, banco: 'Sicoob' }], false, mes);
  const recebidos: RecebidoDoCliente[] = emDia ? [
    recebido(9102, daRelacao('entradas', 'entradas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('saidas', 'saidas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('nfse', 'nfse emitidas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('extrato-bradesco', 'extrato.pdf'), 'extrato', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('comprovantes-bradesco', 'comprovantes.pdf'), 'comprovante', ha(6), aprovado(ha(5))),
    recebido(9102, ac.arquivoDaDistribuicao([], true, mes).nome, 'outro', ha(6), aprovado(ha(5))),
  ] : [
    // 9101: chegou quase tudo hoje e nada foi conferido; falta o Itaú
    recebido(9101, daRelacao('entradas', '312 arquivos.zip'), 'nota', ha(0, 5), { tamanho: 4_800_000 }),
    { ...recebido(9101, ac.nomeDoDestinoDasNotas(mes), 'nota', ha(0, 5), { tamanho: 0, pastaDrive: '', arquivoDrive: '', notasDoMes: 3, notasDestinadas: 2, destinos: [
      { fornecedor: 'Distribuidora Central Ltda', numero: '700', data: mes + '-28', destino: 'Revenda', valor: 1240, itens: 'Camiseta básica' },
      { fornecedor: 'Distribuidora Central Ltda', numero: '700', data: mes + '-28', destino: 'Consumo', valor: 2021.9, itens: 'Calça jeans, Detergente neutro 5L' },
      { fornecedor: 'Papelaria do Centro', numero: '701', data: mes + '-26', destino: 'Consumo', valor: 199.9, itens: 'Papel A4 (5 de 7 cx)' },
      { fornecedor: 'Papelaria do Centro', numero: '701', data: mes + '-26', destino: ac.ROTULO_NAO_RECEBIDA, valor: 80, itens: 'Papel A4 (2 de 7 cx)' },
    ] }), id: 'teste-destinos' },
    recebido(9101, daRelacao('saidas', 'notas de saida.zip'), 'nota', ha(0, 5)),
    recebido(9101, daRelacao('extrato-sicoob', 'extrato sicoob.pdf'), 'extrato', ha(0, 5)),
    recebido(9101, daRelacao('comprovantes-sicoob', 'comprovantes sicoob.pdf'), 'comprovante', ha(0, 5)),
    recebido(9101, ac.arquivoDaDistribuicao([{ data: mes + '-24', valor: 1000, banco: 'Sicoob' }], false, mes).nome, 'outro', ha(0, 5)),
    // 9102: mês completo, tudo aprovado
    recebido(9102, daRelacao('entradas', 'entradas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('saidas', 'saidas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('nfse', 'nfse emitidas.zip'), 'nota', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('extrato-bradesco', 'extrato.pdf'), 'extrato', ha(6), aprovado(ha(5))),
    recebido(9102, daRelacao('comprovantes-bradesco', 'comprovantes.pdf'), 'comprovante', ha(6), aprovado(ha(5))),
    recebido(9102, ac.arquivoDaDistribuicao([], true, mes).nome, 'outro', ha(6), aprovado(ha(5))),
    // 9103: um aprovado, um esperando há quatro dias, um recusado e uma situação especial
    recebido(9103, daRelacao('entradas', 'entradas.zip'), 'nota', ha(4), { aprovado: { por: 'Camila', em: ha(3) } }),
    recebido(9103, daRelacao('saidas', 'saidas.xml'), 'nota', ha(4)),
    recebido(9103, daRelacao('extrato-sicoob', 'extrato.pdf'), 'extrato', ha(4), { recusa: { motivo: 'É de outro mês', por: 'Camila', em: ha(3) } }),
    recebido(9103, distribuicaoDeTeste.nome, 'outro', ha(4), { distribuicao: ac.lancamentosDoPdf(String.fromCharCode(...ac.pdfDaDistribuicao(distribuicaoDeTeste.linhas))) }),
    recebido(9103, daRelacao('veiculos', 'nota da caminhonete.pdf'), 'outro', ha(4)),
    // os soltos: o comprovante do FGTS é do DP; o do DAS e o contrato, do Fiscal e Contábil
    recebido(9103, 'comprovante fgts.pdf', 'comprovante', ha(1), { guia: 'Comprovante do FGTS ' + mmAaaa }),
    recebido(9101, 'comprovante das.pdf', 'comprovante', ha(2), { guia: 'Comprovante do DAS ' + mmAaaa }),
    recebido(9105, 'contrato de locacao novo.pdf', 'outro', ha(3)),
  ];

  let a = 0;
  const doDp = (pasta: string, nome: string): ArquivoDoDpNaPasta => ({ id: 'teste-dp' + (++a), nome, pasta: 'DEPARTAMENTO PESSOAL/' + mes.slice(5, 7) + '/' + pasta, tamanho: 90_000 + a * 11_000 });
  const ref = mes.slice(5, 7) + '-' + mes.slice(0, 4);
  const dp: DadosDeTeste['dp'] = { [mes]: {
    9101: [doDp('FOLHA', 'Folha de pagamento ' + ref + '.pdf'), doDp('FOLHA', 'Recibos de pagamento ' + ref + '.pdf'), doDp('FGTS', 'Guia FGTS ' + ref + '.pdf'), doDp('INSS', 'DARF INSS ' + ref + '.pdf')],
    9102: [doDp('FOLHA', 'Folha de pagamento ' + ref + '.pdf'), doDp('FGTS', 'Guia FGTS ' + ref + '.pdf')],
    9104: [doDp('PRO LABORE', 'Recibo de pro labore ' + ref + '.pdf')],
    ...(emDia ? { 9103: [doDp('FOLHA', 'Folha de pagamento ' + ref + '.pdf'), doDp('FGTS', 'Guia FGTS ' + ref + '.pdf')], 9105: [doDp('FOLHA', 'Folha de pagamento ' + ref + '.pdf')] } : {}),
  } };

  const empresas = EMPRESAS.map(e => ({ ...e, relacao: { ...e.relacao } }));
  if (emDia) {
    // em dia: nas outras empresas a equipe já deu o visto em tudo o que a relação pede
    for (const e of empresas) {
      if (e.codigo === 9102 || !e.relacao.ligada) continue;
      e.relacao.conferidos = ac.relacaoDaEmpresa(e.relacao.empresa, [], mes).map(i => mes + ':' + i.id);
    }
  }

  const enviados: EnviadoDeTeste[] = [
    { id: 'teste-e1', nome: 'DAS ' + ref + '.pdf', codigo: '9102', area: 'fiscal', criadoEm: ha(8), situacao: 'pronto', erro: '', comoGuia: 'DAS' },
    { id: 'teste-e2', nome: 'Balancete ' + ref + '.pdf', codigo: '9104', area: 'contabil', criadoEm: ha(12), situacao: 'pronto', erro: '', comoGuia: '' },
    { id: 'teste-e3', nome: 'Recibo de ferias Marta Oliveira.pdf', codigo: '9102', area: 'dp', criadoEm: ha(18), situacao: 'pronto', erro: '', comoGuia: '' },
  ];

  return { empresas, chamados, recebidos, dp, enviados };
}
