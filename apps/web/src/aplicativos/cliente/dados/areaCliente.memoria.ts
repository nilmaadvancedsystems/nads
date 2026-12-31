// A versão de exemplo da Área do Cliente (Vitor, 16/10/2026): uma empresa, "Personaly Company", com dados plausíveis que
// acompanham a data de hoje (a vencida, a que vence hoje e as a vencer andam junto com o relógio). Nada sai do navegador.
// Os tokens que abrem:
//   "exemplo"            → o exemplo completo, com todas as seções (o protótipo do Vitor);
//   "exemplo-real"       → o site COMO O CLIENTE REAL VÊ (17/10/2026): o mesmo formato que o banco entrega, montado pelo
//                          estadoDoEspelho (sem Departamento pessoal, Documentos, guias pagas, ficha, linha digitável nem
//                          avisos; o escritório sem telefone e sem horário, como o robô grava), com uma guia vencida;
//   "exemplo-real-vazio" → o mesmo, no começo: nenhuma guia, a agenda vazia, nenhum chamado e nenhum envio.
// Qualquer outro é um link inválido e não mostra dado nenhum. No modo banco, só o "exemplo" vem daqui (repo.ts).
import { textoDoRecalculo } from './recalculo';
import { textoDasFerias } from './regras';
import { areaCliente as ac, demo, formatos, mandei, tarefas } from '@nads/core';
import { exemplo as mandeiExemplo } from '../../../comum/mandeiExemplo';
import { ponteDaAreaDeExemplo } from '../../../comum/ponteDaAreaDeExemplo';
import { type ContaDoCliente, AREA_VAZIA, TODAS_AS_SECOES, type DocumentoDoCliente, type EstadoDaArea, type RepoAreaCliente } from './areaCliente';
import { documentoFormatado, estadoDoEspelho } from './espelho';
import { crcDoPix } from './pixDaGuia';

/** um .zip de verdade, para a prévia do que tem dentro */
async function zipDeExemplo(nomeDoZip: string): Promise<{ nome: string; arquivo: Blob }> {
  const pdf = async (nome: string) => new Uint8Array(await pdfDeExemplo(['DOCUMENTO DE EXEMPLO', nome, 'Nilma Contabilidade']).arrayBuffer());
  const bytes = tarefas.zipSemCompressao([
    { nome: 'Extratos/Extrato do banco 10-2026.pdf', bytes: await pdf('Extrato do banco') }, { nome: 'Extratos/Extrato do banco 11-2026.pdf', bytes: await pdf('Extrato do banco') },
    { nome: 'Recibo de aluguel.pdf', bytes: await pdf('Recibo de aluguel') }, { nome: 'Contas a pagar.xlsx', bytes: new Uint8Array(2048) },
    { nome: 'Nota 1842.xml', bytes: new TextEncoder().encode('<nota><numero>1842</numero><cliente>Exemplo Comércio Ltda</cliente><valor>350.00</valor></nota>') },
  ]);
  return { nome: formatos.slug(nomeDoZip.replace(/\.zip$/i, '')) + '.zip', arquivo: new Blob([bytes as BlobPart], { type: 'application/zip' }) };
}

export const TOKEN_DE_EXEMPLO = 'exemplo';
export const TOKEN_COMO_NO_BANCO = 'exemplo-real';
/** o link de exemplo que pede senha (18/11/2026: "a area de cliente vai ter senha de acesso"): só a tela de entrar */
export const TOKEN_COM_SENHA = 'exemplo-senha';
export const TOKEN_COMO_NO_BANCO_VAZIO = 'exemplo-real-vazio';
/** o exemplo cheio com tudo já passado: nada a pagar, só as últimas guias enviadas (29/12/2026, como a tela saiu na empresa de verdade) */
export const TOKEN_SEM_GUIA_A_PAGAR = 'exemplo-em-dia';

const dois = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
const br = (d: Date) => dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear();
/** a data de hoje deslocada em dias (meio-dia, para não virar de dia no fuso) */
const emDias = (hoje: Date, dias: number) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias, 12, 0, 0);
/** a competência de uma guia que vence na data: o mês anterior */
const competenciaDe = (venc: Date) => ac.competenciaDoMesDeVencimento(iso(venc).slice(0, 7));
const comHora = (d: Date, h: number, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0).toISOString();

/** Uma guia de exemplo que vence daqui a `dias` dias (negativo: já venceu). DAS e DAE com o id do robô:
 *  das-AAAA-MM-codigo (o código da empresa no nads). */
function guiaDeExemplo(hoje: Date, id: string, tipo: ac.TipoDeGuia, dias: number, valor: number, numero?: string): ac.GuiaDoCliente {
  const venc = emDias(hoje, dias);
  const competencia = competenciaDe(venc);
  const doRobo = tipo === 'DAS' || tipo === 'DAE' ? tipo.toLowerCase() + '-' + competencia + '-9999' : id;
  return { id: doRobo, tipo, competencia, vencimento: br(venc), valor, ...(numero ? { numero } : {}), situacao: ac.situacaoDaGuia(br(venc), hoje), temPdf: true };
}

/** A DARF de exemplo com o tributo, com o id do robô: darf-inss-AAAA-MM-codigo (17/11/2026, ficha todas-as-guias). */
function darfDeExemplo(hoje: Date, tributo: string, dias: number, valor: number): ac.GuiaDoCliente {
  const g = guiaDeExemplo(hoje, '', 'DARF', dias, valor);
  return { ...g, id: ac.idDaGuiaNoEspelho({ tipo: 'DARF', tributo, competencia: g.competencia, codigo: 9999 }), tributo };
}

/** A agenda de dois meses atrás até o mês que vem: o que já passou está feito, o que vem está por fazer. */
function agendaDeExemplo(hoje: Date): ac.AgendaDoMes[] {
  const meses: ac.AgendaDoMes[] = [];
  for (let i = -2; i <= 1; i++) {
    const mes = iso(new Date(hoje.getFullYear(), hoje.getMonth() + i, 1)).slice(0, 7);
    const competencia = ac.competenciaDoMesDeVencimento(mes);
    const itens: ac.ItemDaAgenda[] = [];
    for (const id of ['das', 'icms', 'iss', 'dctfweb', 'esocial', 'darf-inss', 'fgts']) {
      const linha = ac.VENCIMENTOS.find(v => v.id === id)!;
      const vence = ac.vencimentoNaCompetencia(linha, competencia)!;
      // ICMS e ISS: esta empresa é do Simples, não tem
      const naoSeAplica = id === 'icms' || id === 'iss';
      const passou = vence < iso(hoje);
      const situacao: ac.SituacaoDoItem = naoSeAplica ? 'nao se aplica' : passou ? 'feito' : 'a fazer';
      const feitoEm = new Date(Number(vence.slice(0, 4)), Number(vence.slice(5, 7)) - 1, Number(vence.slice(8, 10)) - 3, 15, 30).toISOString();
      itens.push({ id, nome: linha.nome, vence, situacao, ...(situacao === 'feito' ? { feitoEm } : {}) });
    }
    meses.push(ac.agendaDoMes(mes, itens));
  }
  return meses;
}

/** O que o robô teria espelhado para a Personaly Company, relativo a hoje. */
export function areaDeExemplo(hoje: Date): EstadoDaArea {
  const guias = [
    guiaDeExemplo(hoje, 'g1', 'DAS', -5, 1284.37, '07.18.26277.1234567-8'),
    guiaDeExemplo(hoje, 'g2', 'FGTS', 1, 917.42, '202609001234'),
    guiaDeExemplo(hoje, 'g3', 'DAE', 8, 432.1),
    // a DARF do INSS, que agora vem do lote do Fiscal e do DP (17/11/2026, ficha todas-as-guias)
    darfDeExemplo(hoje, 'INSS', 0, 655.3),
  ];
  const meses = agendaDeExemplo(hoje);

  const envios: ac.ReciboDeEnvio[] = [
    { id: 'e1', nome: 'extrato-banco-do-brasil-setembro.pdf', tipo: 'extrato', tamanho: 482 * 1024, recebidoEm: comHora(emDias(hoje, -6), 9, 12) },
    { id: 'e2', nome: 'notas-fiscais-setembro.zip', tipo: 'nota', tamanho: 612_000, recebidoEm: comHora(emDias(hoje, -2), 16, 40) },
  ];

  const chamados: ac.ChamadoDoCliente[] = [
    {
      id: 'c1', tipo: 'admissao', titulo: 'Admissão da Maria Souza (auxiliar administrativo)', situacao: 'em andamento',
      mensagens: [
        { de: 'cliente', autor: 'Você', texto: 'Vamos contratar a Maria Souza para auxiliar administrativo, começando dia 1º. O que vocês precisam de nós?', em: comHora(emDias(hoje, -4), 10, 5) },
        { de: 'escritorio', autor: 'Carla', texto: 'Oi! Precisamos de cópia do RG, CPF, título de eleitor, comprovante de residência e da carteira de trabalho digital. Pode mandar por aqui, na aba Enviar.', em: comHora(emDias(hoje, -4), 11, 20) },
        { de: 'cliente', autor: 'Você', texto: 'Mandei os documentos agora.', em: comHora(emDias(hoje, -2), 14, 2) },
      ],
    },
    {
      id: 'c2', tipo: 'ferias', titulo: 'Dúvida sobre as férias do João', situacao: 'respondido',
      mensagens: [
        { de: 'cliente', autor: 'Você', texto: 'O João pode tirar 10 dias de férias e vender os outros 20?', em: comHora(emDias(hoje, -9), 9, 40) },
        { de: 'escritorio', autor: 'Carla', texto: 'Pode tirar 20 dias e vender até 10. Quando ele quiser sair, nos avise com 30 dias de antecedência para a gente preparar o aviso e o recibo.', em: comHora(emDias(hoje, -8), 8, 55) },
      ],
    },
    // os pedidos do RH pelo formulário (29/12/2026): um que o DP ainda não viu, um em andamento e um atendido
    { id: 'c4', tipo: 'ferias', titulo: 'Férias: Carlos Eduardo Santos', situacao: 'aberto', mensagens: [{ de: 'cliente', autor: 'Você', em: comHora(hoje, 8, 12), texto: textoDasFerias({ empregado: 'Carlos Eduardo Santos', inicio: br(emDias(hoje, 45)), dias: '30 dias', adiantar13: false, observacoes: '' }) }] },
    { id: 'c5', tipo: 'ferias', titulo: 'Férias: Ana Luiza Ferreira', situacao: 'em andamento', passo: { nome: 'Férias calculadas', n: 2, total: 3 }, mensagens: [{ de: 'cliente', autor: 'Você', em: comHora(emDias(hoje, -3), 15, 40), texto: textoDasFerias({ empregado: 'Ana Luiza Ferreira', inicio: br(emDias(hoje, 34)), dias: '20 dias e vender 10', adiantar13: true, observacoes: '' }) }] },
    { id: 'c6', tipo: 'ferias', titulo: 'Férias: Joao Pereira', situacao: 'concluido', mensagens: [{ de: 'cliente', autor: 'Você', em: comHora(emDias(hoje, -40), 9, 0), texto: textoDasFerias({ empregado: 'Joao Pereira', inicio: br(emDias(hoje, -8)), dias: '30 dias', adiantar13: false, observacoes: '' }) }, { de: 'escritorio', autor: 'Carla', texto: 'Férias prontas. O aviso e o recibo estão em Documentos.', em: comHora(emDias(hoje, -38), 10, 15) }] },
    // o recálculo de guia vencida (30/12/2026)
    { id: 'c7', tipo: 'documento', titulo: 'Recalcular guias', situacao: 'aberto', mensagens: [{ de: 'cliente', autor: 'Você', em: comHora(emDias(hoje, -1), 14, 20), texto: textoDoRecalculo([{ nome: 'Simples Nacional', ref: '10/2026', valor: 'R$ 1.284,90', data: br(emDias(hoje, 5)) }, { nome: 'FGTS', ref: '11/2026', valor: 'R$ 612,40', data: br(emDias(hoje, 5)) }]) }] },
    // a concluída, para ver a avaliação (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir")
    {
      id: 'c3', tipo: 'documento', titulo: 'Segunda via do contrato social', situacao: 'concluido',
      mensagens: [
        { de: 'cliente', autor: 'Você', texto: 'Preciso da segunda via do contrato social para o banco.', em: comHora(emDias(hoje, -15), 9, 10) },
        { de: 'escritorio', autor: 'Vitor', texto: 'Está em Documentos, na pasta Societário.', em: comHora(emDias(hoje, -14), 16, 30) },
      ],
    },
  ];

  return {
    carregado: true, valido: true, pedeLogin: null, erro: '', exemplos: true, secoes: TODAS_AS_SECOES, tickets: [],
    // os atendimentos do WhatsApp (28/12/2026): um em andamento e um concluído
    atendimentosDoWhatsapp: [
      { protocolo: hoje.getFullYear() + '-000482', codigo: 0, empresa: '', setor: 'fiscal', quem: 'Ana', situacao: 'em andamento', abertoEm: comHora(emDias(hoje, -1), 14, 20), atualizadoEm: comHora(emDias(hoje, -1), 14, 32) },
      { protocolo: hoje.getFullYear() + '-000431', codigo: 0, empresa: '', setor: 'dp', quem: 'Carla', situacao: 'concluido', abertoEm: comHora(emDias(hoje, -12), 9, 5), atualizadoEm: comHora(emDias(hoje, -12), 10, 41), encerradoEm: comHora(emDias(hoje, -12), 10, 41) },
    ],
    // uma entrega pelo link esperando a confirmação (18/11/2026, ficha confirmar-entrega)
    // um parcelamento de exemplo (plano do Acessórias, 18/11/2026, ficha parcelamentos; frase do dono: "Serve, seguir")
    parcelamentos: [{ id: 'pgfn-1', orgao: 'PGFN · Dívida ativa', modalidade: 'Transação tributária', parcela: 12, parcelas: 60, valorParcela: 350.5, vencimento: br(new Date(hoje.getFullYear(), hoje.getMonth() + (hoje.getDate() > 20 ? 1 : 0), 20)) }],
    entregas: [{ id: 'exemplo-entrega-1', titulo: 'Guias e documentos de ' + formatos.rot(mesDe(hoje)).toLowerCase().split('/')[0], competencia: '' }],
    resumo: {
      empresas: [{ codigo: 9999, nome: 'Personaly Company', cnpj: '00.000.000/0001-91' }],
      escritorio: { telefone: '(31) 3333-0000', email: 'atendimento@nilma.example', whatsapp: '(31) 99999-0000' },
      atualizadoEm: comHora(hoje, 7, 30),
    },
    guias, agenda: meses, envios, chamados,
    // o emitido (a tabela de Impostos): as guias do exemplo (24/11/2026)
    emitidas: guias,
    // a linha digitável das guias que têm (de mentira)
    codigos: { [guias[0].id]: '07190.00009 26277.123456 78901.234567 8 00000128437', [guias[1].id]: '85800000009-1 17420385001-2 26090012345-6 00000091742-0' },
    // o boleto dos honorários já enviado (24/11/2026, ficha 50): quadro próprio, sem "pago" (por isso saiu das Pagas)
    honorarios: [{ id: 'hon-' + mesDe(hoje) + '-9999', tipo: 'HON', competencia: mesDe(hoje), vencimento: br(emDias(hoje, 8)), valor: 1250, linha: '75691.31324 01000.000102 00000.012345 6 00000000125000', pix: '00020101021226830014BR.GOV.BCB.PIX2561qrpix.exemplo.com.br/v2/cobv/exemplo0000000000000000005204000053039865406' + '1250.005802BR5920NILMA CONTABILIDADE6014BELO HORIZONTE62070503***6304ABCD', situacao: 'a vencer', temPdf: true }],
    pagas: [
      { id: 'p2', tipo: 'DCTFWeb', nome: 'INSS da folha (DCTFWeb)', competencia: ac.competenciaDoMesDeVencimento(mesDe(emDias(hoje, -28))), valor: 1980.3, pagoEm: br(emDias(hoje, -28)), temComprovante: true },
    ],
    documentos: documentosDeExemplo(hoje),
    relacao: { segmentos: ['comercio', 'servico'], bancos: [{ id: 'bb', marca: 'banco-do-brasil', nome: 'Banco do Brasil' }, { id: demo.BANCO_DEMO.id, marca: 'sicoob', nome: 'Sicoob' }], desmarcados: [], obrigatorios: ['saidas', 'extrato-bb', 'extrato-' + demo.BANCO_DEMO.id], conferidos: [] },
    certificado: { tipo: 'A1', titular: 'PERSONALY COMPANY LTDA', validoAte: iso(emDias(hoje, 25)) },
    pessoal: pessoalDeExemplo(hoje), documentosDp: documentosDpDeExemplo(hoje), faturamento: faturamentoDeExemplo(hoje), logo: LOGO_DE_EXEMPLO,
    danfes: [
      { id: 'danfe-' + chaveDeExemplo('55', 1842), nome: 'DANFE 1842.pdf', chave: chaveDeExemplo('55', 1842), atualizadoEm: comHora(hoje, 9, 12) },
      { id: 'danfe-' + chaveDeExemplo('65', 23367), nome: 'DANFE 23367.pdf', chave: chaveDeExemplo('65', 23367), atualizadoEm: comHora(hoje, 9, 15) },
    ],
    ficha: {
      razaoSocial: 'Personaly Company Ltda', nomeFantasia: 'Personaly', cnpj: '00.000.000/0001-91', inscricaoEstadual: '000.000.000.0000',
      inscricaoMunicipal: '000000-0', regime: 'Simples Nacional', cnae: '47.12-1-00 (comércio varejista de mercadorias em geral)', abertura: '2019-04-02',
      endereco: 'Rua de Exemplo, 100, Centro, Belo Horizonte/MG, 30000-000',
      socios: [{ nome: 'Marcos da Silva', participacao: '60%' }, { nome: 'Paula Santos', participacao: '40%' }],
    },
    atendimento: {
      equipe: 'Equipe Nilma Contabilidade', horario: 'Segunda a sexta, das 8h às 18h',
      setores: [{ nome: 'Fiscal', email: 'fiscal@nilma.example', whatsapp: '(31) 98888-0001' }, { nome: 'Pessoal', email: 'dp@nilma.example', whatsapp: '(31) 98888-0002' }, { nome: 'Contábil', email: 'contabil@nilma.example', whatsapp: '(31) 98888-0003' }],
    },
    comunicados: [{ id: 'c1', titulo: 'Recesso de fim de ano', texto: 'O escritório fecha de 24/12 a 02/01. As guias de dezembro saem até o dia 20; mande os documentos do mês até o dia 18.', ate: '2027-01-02' }],
    avisos: [
      // no formato do banco (o id 'extrato-aaaa-mm'): o aviso abre a janela com o envio e o "Não tive movimento" (22/11/2026)
      { id: 'extrato-' + mesDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), titulo: 'Extrato bancário de ' + formatos.rot(mesDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1))).toLowerCase().split(' ')[0], texto: '', ir: 'documentos', tipo: 'extrato' },
      { id: 'aplicacao-' + mesDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), titulo: 'Extrato da aplicação de ' + formatos.rot(mesDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1))).toLowerCase().split(' ')[0], texto: '', ir: 'documentos', tipo: 'extrato' },
    ],
  };
}

/**
 * O que um link de verdade mostra hoje (17/10/2026), no formato exato do banco: o espelho que o robô grava
 * (robo/area-cliente.js: o escritório só com o WhatsApp e o e-mail, sem telefone) passado pelo mesmo estadoDoEspelho do
 * repositório do Firestore. `vazio`: o link recém-criado, sem guia, sem agenda, sem chamado e sem envio.
 */
export function areaComoNoBanco(hoje: Date, vazio = false): EstadoDaArea {
  const resumo: ac.ResumoDoCliente = {
    // o nome comprido de propósito: a razão social do cadastro, como o robô grava (o topo quebra a linha, nunca corta)
    empresas: [{ codigo: 9999, nome: 'Personaly Company Comércio de Roupas e Acessórios Ltda', cnpj: documentoFormatado('00000000000191') }],
    escritorio: { whatsapp: '(31) 99999-0000', email: 'atendimento@nilma.example' },
    atualizadoEm: comHora(hoje, 7, 30),
  };
  const nomeDoLink = 'Personaly Company';
  const estado = estadoDoEspelho(vazio ? { resumo, nomeDoLink, guias: [], agenda: [], envios: [], chamados: [] } : {
    resumo, nomeDoLink,
    guias: [guiaDeExemplo(hoje, 'g1', 'DAS', -5, 1284.37, '07.18.26277.1234567-8')],
    agenda: agendaDeExemplo(hoje),
    envios: [{ id: 'e1', nome: 'extrato-banco-do-brasil-setembro.pdf', tipo: 'extrato', tamanho: 482 * 1024, recebidoEm: comHora(emDias(hoje, -6), 9, 12) }],
    chamados: [{
      id: 'c1', tipo: 'documento', titulo: 'Certidão negativa estadual', situacao: 'respondido',
      mensagens: [
        { de: 'cliente', autor: 'Você', texto: 'Preciso da certidão negativa estadual para uma licitação.', em: comHora(emDias(hoje, -3), 10, 5) },
        { de: 'escritorio', autor: 'Rafael', texto: 'Já emitimos. Está no seu e-mail e vale por 30 dias.', em: comHora(emDias(hoje, -2), 9, 40) },
      ],
    }],
  });
  // os dados são de mentira: o aviso "Versão de exemplo" continua e nada vai para o escritório
  return { ...estado, exemplos: true };
}

const mesDe = (d: Date) => iso(d).slice(0, 7);

/** Os documentos que o escritório deixou: do mês passado (alguns ainda não baixados) e de antes. */
function documentosDeExemplo(hoje: Date): DocumentoDoCliente[] {
  const passado = ac.competenciaDoMesDeVencimento(mesDe(hoje));
  const retrasado = ac.competenciaDoMesDeVencimento(passado);
  const doc = (id: string, nome: string, descricao: string, area: DocumentoDoCliente['area'], competencia: string, dias: number, novo: boolean, formato: DocumentoDoCliente['formato']): DocumentoDoCliente =>
    ({ id, nome, descricao, area, competencia, enviadoEm: comHora(emDias(hoje, dias), 10, 0), novo, formato });
  return [
    { ...doc('d1', 'DAS do Simples Nacional', '', 'fiscal', passado, -6, true, 'PDF'), valor: 1284.37 },
    doc('d10', 'PGDASD-EXTRATO-07202635183067078.pdf', '', 'fiscal', passado, -6, false, 'PDF'),
    doc('d11', 'NFS-e 207 - honorários do mês.pdf', '', 'contabil', passado, -4, false, 'PDF'),
    doc('d8', 'Notas fiscais de saída', 'Os XML das notas que a empresa emitiu no mês', 'fiscal', passado, -5, true, 'XML'),
    doc('d2', 'Folha de pagamento e recibos', 'O resumo da folha e um recibo para cada funcionário assinar', 'dp', passado, -13, true, 'PDF'),
    doc('d3', 'Recibo de férias do João Pereira', 'Para o João assinar antes de sair de férias', 'dp', passado, -9, false, 'PDF'),
    doc('d4', 'Balancete do mês', 'As contas da empresa no fim do mês', 'contabil', retrasado, -18, false, 'XLSX'),
    doc('d5', 'DRE do mês', 'O resultado: quanto entrou, quanto saiu e o lucro', 'contabil', retrasado, -18, true, 'PDF'),
    doc('d9', 'Livros contábeis do ano', 'O diário e o razão, compactados', 'contabil', '', -40, false, 'ZIP'),
    // o que o cliente mandou por e-mail: seis faturas (a Central junta) e um .zip com documentos dentro
    ...[1, 2, 3, 4, 5, 6].map((m, k): DocumentoDoCliente => ({ ...doc('fat' + m, 'Fatura_20260' + m + '01.pdf', '', 'contabil', retrasado, -30 - k, false, 'PDF'), pasta: 'enviados' })),
    { ...doc('zip1', 'Financeiro.zip', '', 'contabil', passado, -12, false, 'ZIP'), pasta: 'enviados' },
    doc('d6', 'Certidão negativa de débitos federais', 'Mostra que a empresa não deve impostos federais', 'societario', '', -31, false, 'PDF'),
    doc('d7', 'Contrato social (última alteração)', 'A cópia registrada na Junta Comercial', 'societario', '', -120, false, 'DOCX'),
  ];
}

/** O mês 'aaaa-mm' de k meses atrás. */
const mesAtras = (hoje: Date, k: number) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1); return d.getFullYear() + '-' + dois(d.getMonth() + 1); };

/** O Registro de exemplo (12/11/2026), no formato do robô: os funcionários pelas guias do FGTS (o CPF mascarado). */
function pessoalDeExemplo(hoje: Date): ac.ResumoDoPessoal {
  const ultimo = mesAtras(hoje, 1);
  const ano = String(hoje.getFullYear());
  const funcionarios: ac.FuncionarioDoRegistro[] = [
    { id: 'f1', nome: 'ANA LUIZA FERREIRA', cpf: '***.491.826-**', matricula: '001', remuneracao: 5400, desde: '2021-03', ultimo, ativo: true,
      cargo: 'Gerente administrativa', admissao: '2021-03-08', salarioBase: 5400, liquido: 4321.87, fonte: 'folha' },
    { id: 'f2', nome: 'CARLOS EDUARDO SANTOS', cpf: '***.102.396-**', matricula: '004', remuneracao: 2450, desde: '2023-08', ultimo, ativo: true,
      cargo: 'Auxiliar de logística', admissao: '2023-08-14', salarioBase: 2450, liquido: 2143.12, fonte: 'folha',
      periodosDeFerias: [{ inicio: '2024-08-14', fim: '2025-08-13', direito: 30, gozados: 30, aGozar: 0, concederAte: '2026-08-13' }, { inicio: '2025-08-14', fim: '2026-08-13', direito: 30, gozados: 0, aGozar: 30, concederAte: '2027-08-13' }] },
    { id: 'f3', nome: 'JOAO PEREIRA', cpf: '***.774.105-**', matricula: '003', remuneracao: 2300, desde: '2022-06', ultimo, ativo: true,
      cargo: 'Vendedor', admissao: '2022-06-01', salarioBase: 2300, liquido: 2032.4, fonte: 'folha', afastadoDe: mesAtras(hoje, 1) + '-20', afastadoAte: mesAtras(hoje, 1) + '-24' },
    { id: 'f4', nome: 'MARIANA OLIVEIRA SILVA', cpf: '***.883.216-**', matricula: '007', remuneracao: 3800, desde: ano + '-01', ultimo, ativo: true },
    { id: 'f5', nome: 'RODRIGO DE ALMEIDA', cpf: '***.554.906-**', matricula: '008', remuneracao: 1850, desde: ultimo, ultimo, ativo: true,
      cargo: 'Auxiliar de produção', admissao: ultimo + '-03', salarioBase: 1850, fonte: 'folha' },
    { id: 'f6', nome: 'PAULO HENRIQUE COSTA', cpf: '***.330.487-**', matricula: '005', remuneracao: 2100, desde: '2022-02', ultimo: mesAtras(hoje, 3), ativo: false },
  ];
  // a folha mês a mês (13/11/2026): 12 meses, crescendo com as admissões do ano
  const historico = Array.from({ length: 12 }, (_, k) => {
    const competencia = mesAtras(hoje, 12 - k);
    const ativosNoMes = funcionarios.filter(f => f.desde <= competencia && (f.ativo || f.ultimo >= competencia));
    const base = Math.round(ativosNoMes.reduce((t, f) => t + f.remuneracao, 0) * (0.97 + (k % 3) * 0.015) * 100) / 100;
    // os três últimos meses com os holerites (13/11/2026: a folha de verdade)
    const holerite = k >= 9 ? { proventos: base, inss: Math.round(base * 0.085 * 100) / 100, irrf: Math.round(base * 0.021 * 100) / 100, descontos: Math.round(base * 0.142 * 100) / 100, liquido: Math.round(base * 0.858 * 100) / 100, holerites: ativosNoMes.length } : {};
    return { competencia, base, fgts: Math.round(base * 0.08 * 100) / 100, funcionarios: ativosNoMes.length, ...holerite };
  });
  // o cadastro no RH NET da SCI (25/11/2026): o sócio do pró-labore e uma admissão que o escritório ainda vai liberar
  const rhnet: ac.CadastroNoRhNetNaArea[] = [
    { id: 'rh1', nome: 'ROBERTO EXEMPLO', cpf: '***.982.247-**', tipo: 'Sócio – pró-labore', entrada: '2021-01-04', situacao: 'Na folha' },
    { id: 'rh2', nome: 'LUCIA MODELO', cpf: '***.117.448-**', tipo: 'Auxiliar administrativo', entrada: mesAtras(hoje, -1) + '-01', situacao: 'Aguardando o escritório' },
  ];
  const rhnetCargos = ['Auxiliar administrativo', 'Gerente', 'Motorista', 'Vendedor externo', 'Vendedor interno'];
  return { funcionarios, competencia: ultimo, total: 15800, historico, rhnet, rhnetCargos, atualizadoEm: comHora(hoje, 7, 30) };
}

/** O faturamento de exemplo (12/11/2026): 12 meses de notas emitidas, como o robô monta pelo SIEG (o mês de hoje ainda sem dado). */
/** A logo de exemplo (um monograma; só para ver o topo: o robô aceita só PNG, JPG e WebP). */
const LOGO_DE_EXEMPLO = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f6feb"/><text x="32" y="42" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#fff" text-anchor="middle">PC</text></svg>');

/** Uma chave de exemplo: MG, out/2026, o CNPJ de exemplo, o modelo e o número no lugar certo (o resto zerado). */
const chaveDeExemplo = (modelo: string, numero: number) => '31' + '2610' + '00000000000191' + modelo + '001' + String(numero).padStart(9, '0') + '1' + '00000000' + '0';

/** As notas de entrada de exemplo, com os produtos (30/12/2026): fornecedores e valores inventados. */
function entradasDeExemplo(mes: string): ac.NotaDeEntrada[] {
  const fornecedores: [string, [string, number][]][] = [
    ['DISTRIBUIDORA CENTRAL LTDA', [['CAMISETA BASICA ALGODAO', 1240], ['CALCA JEANS SLIM', 1890.5], ['DETERGENTE NEUTRO 5L', 86.4]]],
    ['PAPELARIA DO CENTRO', [['PAPEL A4 CX 10 RESMAS', 279.9]]],
    ['TECIDOS BOM FIO SA', [['TECIDO VISCOSE ESTAMPADA', 2310], ['LINHA DE COSTURA 120', 148.7], ['ZIPER 20CM PRETO', 96]]],
    ['ATACADO NORTE DE CONFECCOES', [['VESTIDO MIDI', 960], ['SAIA PLISSADA', 720], ['BLUSA CROPPED', 540], ['CINTO COURO', 310], ['MEIA CANO CURTO', 120]]],
    ['LIMPA BEM PRODUTOS DE LIMPEZA', [['SABAO EM PO 5KG', 64.5], ['AGUA SANITARIA 5L', 38]]],
    ['EMBALAGENS RAPIDAS ME', [['SACOLA KRAFT M', 415]]],
  ];
  return Array.from({ length: 13 }, (_, i) => {
    const [fornecedor, produtos] = fornecedores[i % fornecedores.length];
    // a décima é comprida (cada peça em três tamanhos)
    const itens = i === 9 ? produtos.flatMap(([nome, v]) => ['P', 'M', 'G'].map((t): [string, number] => [nome + ' ' + t, v])) : produtos;
    const valor = Math.round((itens.reduce((s, x) => s + x[1], 0) + (i % 3 ? 0 : 45)) * 100) / 100;
    return { chave: chaveDeExemplo('55', 700 + i), data: String(28 - i * 2).padStart(2, '0') + '/' + mes.slice(5, 7) + '/' + mes.slice(0, 4), numero: String(700 + i), fornecedor, valor, // a quinta ainda sem os itens e a sexta sem a quantidade, como as que o robô não leu
      itens: i === 4 ? [] : itens.map(([nome, v], k) => ({ nome, valor: v, ...(i === 5 ? {} : nome.startsWith('TECIDO') ? { quantidade: 38.5, unidade: 'KG' } : { quantidade: [24, 12, 6, 1, 40][k % 5], unidade: 'UN' }) })) };
  });
}

/** As notas de exemplo do relatório do dia: a venda de cada dia em notas (o atacado em NF-e, o balcão em NFC-e). */
function notasDoDiaDeExemplo(n: ac.NotasDoMes): ac.NotaDoRelatorio[] {
  const notas: ac.NotaDoRelatorio[] = [];
  let nfe = 1840, nfce = 23360;
  const atacado = [...n.clientes.filter(c => c.nome !== ac.CONSUMIDOR_FINAL).map(c => c.nome), ...(n.outrosClientes ? ['Papelaria Central', 'Empório São João'] : [])];
  n.porDia.forEach((valor, i) => {
    if (!valor) return;
    const partes = 3 + (i % 5);
    const doAtacado = Math.round(valor * 0.6 * 100) / 100;
    notas.push({ dia: i + 1, tipo: 'NF-e', numero: String(nfe), serie: '1', cliente: atacado[i % Math.max(1, atacado.length)] ?? 'Loja Estrela', cfop: i % 4 ? '5102' : '5405', valor: doAtacado, chave: chaveDeExemplo('55', nfe++) });
    for (let k = 0; k < partes; k++) {
      notas.push({ dia: i + 1, tipo: 'NFC-e', numero: String(nfce), serie: '1', cliente: ac.CONSUMIDOR_FINAL, cfop: '5102', valor: Math.round(((valor - doAtacado) / partes) * 100) / 100, chave: chaveDeExemplo('65', nfce++) });
    }
    if (i % 9 === 4) notas.push({ dia: i + 1, tipo: 'NFC-e', numero: String(nfce), serie: '1', cliente: ac.CONSUMIDOR_FINAL, cfop: '5102', valor: 48.9, cancelada: true, chave: chaveDeExemplo('65', nfce++) });
  });
  return notas;
}

/** O painel do mês de exemplo: a venda espalhada pelos dias (mais no sábado), 5 clientes do atacado e o balcão. */
function notasDoMesDeExemplo(competencia: string, total: number, nfe: number, ateODia: number): ac.NotasDoMes {
  const ano = Number(competencia.slice(0, 4)), mes = Number(competencia.slice(5, 7));
  const dias = ateODia || new Date(ano, mes, 0).getDate();
  const pesos = Array.from({ length: new Date(ano, mes, 0).getDate() }, (_, i) => {
    if (i >= dias) return 0;
    const semana = new Date(ano, mes - 1, i + 1).getDay();
    return semana === 0 ? 0.25 : (semana === 6 ? 1.6 : 1) * (1 + 0.35 * Math.sin((i + mes) * 1.7)) * (i < 6 ? 1.2 : 1);
  });
  const soma = pesos.reduce((t, p) => t + p, 0) || 1;
  const porDia = pesos.map(p => Math.round((total * p) / soma * 100) / 100);
  const atacado = [['Mercado Bom Preço Ltda', 0.31], ['Distribuidora Central', 0.22], ['Casa & Cia Utilidades', 0.15], ['Loja Estrela', 0.09], ['Bazar da Praça', 0.06]] as const;
  const clientes = atacado.map(([nome, p], k) => ({ nome, valor: Math.round(nfe * p * 100) / 100, notas: 14 - k * 2 }));
  const balcao = Math.round((total - clientes.reduce((t, c) => t + c.valor, 0)) * 100) / 100;
  const maiorDia = porDia.indexOf(Math.max(...porDia));
  return {
    porDia,
    clientes: [{ nome: 'Consumidor final', valor: balcao, notas: 260 }, ...clientes].sort((a, b) => b.valor - a.valor).slice(0, 5),
    totalClientes: 23,
    outrosClientes: { clientes: 18, valor: Math.round(nfe * 0.17 * 100) / 100 },
    cfops: [
      { cfop: '5102', descricao: 'Venda de mercadoria', valor: Math.round(total * 0.58 * 100) / 100 },
      { cfop: '5405', descricao: 'Venda com ICMS já retido (ST)', valor: Math.round(total * 0.27 * 100) / 100 },
      { cfop: '6102', descricao: 'Venda de mercadoria (outro estado)', valor: Math.round(total * 0.11 * 100) / 100 },
      { cfop: '5910', descricao: 'Bonificação, doação ou brinde', valor: Math.round(total * 0.04 * 100) / 100 },
    ],
    servicos: { notas: 3, valor: 4200 },
    maiorVenda: { valor: Math.round(nfe * 0.08 * 100) / 100, dia: maiorDia + 1, cliente: 'Mercado Bom Preço Ltda' },
    em: competencia + '-28T06:00:00Z',
  };
}

function faturamentoDeExemplo(hoje: Date): ac.ResumoDoFaturamento {
  // de janeiro do ano passado ao mês de hoje (como o robô junta); o ano passado ~12% abaixo; o mês de hoje, pela metade
  const valores = [84200, 79350, 91840, 88010, 95760, 102300, 97480, 99120, 108650, 112400, 118930, 121300];
  const competencias = ac.competenciasDoFaturamento(hoje);
  let anterior: number | null = null;
  const meses: ac.MesDoFaturamento[] = competencias.map((competencia, i) => {
    const k = Number(competencia.slice(5, 7)) - 1;
    const atual = i === competencias.length - 1;
    const total = Math.round((valores[k] ?? 0) * (competencia.startsWith(String(hoje.getFullYear())) ? 1 : 0.88) * (atual ? 0.45 : 1) * 100) / 100;
    const variacao = total != null && anterior ? Math.round(((total - anterior) / anterior) * 1000) / 10 : null;
    if (total != null) anterior = total;
    return total == null ? { competencia, nfe: null, nfce: null, notas: 0, total: null, variacao: null }
      : (() => {
        const nfe = Math.round(total * 0.62 * 100) / 100, nfce = Math.round((total - nfe) * 100) / 100, notas = 180 + i * 7;
        const nNfe = Math.round(notas * 0.18), inicioNfe = 1000 + i * 40, inicioNfce = 20000 + i * 160;
        return {
          competencia, nfe, nfce, notas, total, variacao, canceladas: i % 3, notasDoMes: notasDoMesDeExemplo(competencia, total, nfe, atual ? hoje.getDate() : 0),
          // o que entrou nas contas pelos extratos (13/11/2026); o mês de hoje ainda sem extrato
          ...(atual ? {} : (() => {
            const entradas = Math.round(total * [0.96, 1.04, 0.92, 0.98, 1.12, 0.95, 0.83, 1.01, 0.97, 0.94, 1.06, 0.99][k] * 100) / 100;
            const itau = Math.round(entradas * (0.58 + (k % 4) * 0.04) * 100) / 100;
            const sicoob = Math.round((entradas - itau) * 100) / 100;
            const saiItau = Math.round(itau * (0.86 + (k % 3) * 0.05) * 100) / 100, saiSicoob = Math.round(sicoob * (0.78 + (k % 2) * 0.1) * 100) / 100;
            // o saldo no último dia do mês (o extrato imprime): cresce devagar mês a mês
            const fim = competencia + '-' + String(new Date(Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7)), 0).getDate()).padStart(2, '0');
            const sItau = Math.round((18400 + i * 1210.5) * 100) / 100, sSicoob = Math.round((7300 + i * 640.25) * 100) / 100;
            return { banco: { entradas, saidas: Math.round((saiItau + saiSicoob) * 100) / 100, contas: 2, saldo: { valor: Math.round((sItau + sSicoob) * 100) / 100, data: fim }, porBanco: [
              { id: 'itau-3001-12345', nome: 'Itaú', marca: 'itau', entradas: itau, saidas: saiItau, saldo: { valor: sItau, data: fim } },
              { id: 'sicoob-4027-998', nome: 'Sicoob', marca: 'sicoob', entradas: sicoob, saidas: saiSicoob, saldo: { valor: sSicoob, data: fim } },
            ] } };
          })()),
          series: [
            { modelo: '55', serie: '1', primeira: inicioNfe, ultima: inicioNfe + nNfe - 1 + (i % 3), notas: nNfe, canceladas: i % 3, valor: nfe },
            { modelo: '65', serie: '1', primeira: inicioNfce, ultima: inicioNfce + notas - nNfe - 1, notas: notas - nNfe, canceladas: 0, valor: nfce },
          ],
        };
      })();
  });
  return { empresas: [{ codigo: 9999, nome: 'Personaly Company', regime: 'Simples', meses }], fonte: 'SIEG · NF-e/NFC-e/NFS-e emitidas', atualizadoEm: comHora(hoje, 7, 30) };
}

/** Os documentos do DP de exemplo: os três últimos meses, como os da pasta DEPARTAMENTO PESSOAL do Drive. */
function documentosDpDeExemplo(hoje: Date): ac.DocumentoDoDp[] {
  const docs: ac.DocumentoDoDp[] = [];
  const doc = (mes: string, nome: string, categoria: ac.CategoriaDoDp, tamanho: number, funcionario = '') =>
    docs.push({ tipo: 'dp', id: 'dp-' + mes + '-' + docs.length, nome, categoria, competencia: mes, tamanho, funcionario, partes: 1 });
  for (const k of [1, 2, 3]) {
    const mes = mesAtras(hoje, k);
    const mm = mes.slice(5, 7) + '-' + mes.slice(0, 4);
    doc(mes, 'Folha de pagamento ' + mm + '.pdf', 'folha', 182000);
    doc(mes, 'Recibo de Salário ' + mm + '.pdf', 'recibo', 241000);
    doc(mes, 'Pró-labore ' + mm + '.pdf', 'pro-labore', 64000);
    doc(mes, 'FGTS ' + mm + '.pdf', 'fgts', 96000);
    doc(mes, 'DARF INSS ' + mm + '.pdf', 'inss', 58000);
    doc(mes, 'Cartão de ponto - Carlos Eduardo.xlsx', 'ponto', 21000, 'f2');
  }
  doc(mesAtras(hoje, 1), 'Recibo de Férias - Carlos Eduardo Santos.pdf', 'ferias', 88000, 'f2');
  doc(mesAtras(hoje, 1), 'Previsão - Vencimento de Férias.pdf', 'ferias', 45000);
  doc(mesAtras(hoje, 3), 'TRCT - Paulo Henrique Costa.pdf', 'rescisao', 120000, 'f6');
  return docs;
}

/** Os lançamentos de exemplo de um mês (13/11/2026): as entradas e as saídas de cada conta, espalhadas pelos dias, somando o
 *  que o resumo do mês diz. */
function lancamentosDeExemplo(mes: string, contas: readonly ac.EntradaDoBanco[]): { lancamentos: ac.LancamentoDoCliente[]; cortados: number } {
  const ENTRA = ['PIX RECEBIDO', 'TED RECEBIDA', 'CARTAO CREDITO - REPASSE', 'CARTAO DEBITO - REPASSE', 'DEPOSITO', 'BOLETO RECEBIDO'];
  const SAI = ['PAG BOLETO FORNECEDOR', 'PIX ENVIADO', 'TARIFA BANCARIA', 'DEBITO AUTOMATICO ENERGIA', 'PAG SALARIOS', 'DAS SIMPLES NACIONAL', 'TED ENVIADA'];
  const dias = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const lancamentos: ac.LancamentoDoCliente[] = [];
  for (const c of contas) {
    const reparte = (total: number, n: number, sinal: 1 | -1, nomes: string[]) => {
      let resto = Math.round(total * 100);
      for (let k = 0; k < n; k++) {
        const v = k === n - 1 ? resto : Math.round((resto / (n - k)) * (0.6 + ((k * 37) % 9) / 10));
        resto -= v;
        lancamentos.push({ dia: 1 + ((k * 7 + (sinal > 0 ? 2 : 5)) % dias), historico: nomes[k % nomes.length] + (nomes === ENTRA && k % 3 === 0 ? ' - CLIENTE ' + (100 + k) : ''), valor: (sinal * v) / 100, conta: c.id });
      }
    };
    reparte(c.entradas, 14, 1, ENTRA);
    if (c.saidas) reparte(c.saidas, 11, -1, SAI);
  }
  lancamentos.sort((a, b) => a.dia - b.dia);
  return { lancamentos, cortados: 0 };
}

/** O QR do Pix da guia de exemplo (um endereço que não existe), desenhado em quadradinhos no PDF. */
async function qrDoPixDeExemplo(valor: number): Promise<string> {
  const campo = (n: string, v: string) => n + String(v.length).padStart(2, '0') + v;
  const semCrc = campo('00', '01') + campo('01', '12') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('25', 'pix.exemplo.invalid/guia')) + campo('52', '0000') + campo('53', '986')
    + campo('54', valor.toFixed(2)) + campo('58', 'BR') + campo('59', 'GUIA DE EXEMPLO') + campo('60', 'TAIOBEIRAS') + campo('62', campo('05', '***')) + '6304';
  const { modules } = (await import('qrcode')).create(semCrc + crcDoPix(semCrc), { errorCorrectionLevel: 'M' });
  const lado = 3, casas = Array.from(modules.data).flatMap((cheia, i) => (cheia ? [`${60 + (i % modules.size) * lado} ${600 - Math.floor(i / modules.size) * lado} ${lado} ${lado} re`] : []));
  return casas.join('\n') + '\nf\n';
}

/** Um PDF mínimo (uma página com um texto) para o "Baixar guia" do exemplo. */
function pdfDeExemplo(linhas: string[], desenho = ''): Blob {
  const texto = desenho + linhas.map((l, i) => `BT /F1 14 Tf 60 ${760 - i * 22} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((o, i) => { posicoes.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` + posicoes.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

/** A empresa sem nada a pagar: as guias antigas, que só estão em Documentos, sem o vencimento. */
function areaEmDia(hoje: Date): EstadoDaArea {
  const passado = ac.competenciaDoMesDeVencimento(mesDe(hoje)), retrasado = ac.competenciaDoMesDeVencimento(passado);
  const guia = (tipo: 'DAS' | 'FGTS' | 'DAE', competencia: string, valor: number): ac.GuiaDoQuadro => ({ tipo, competencia, valor, documento: 'd1' });
  return { ...areaDeExemplo(hoje), guias: [], honorarios: [], parcelamentos: [], codigos: {}, avisos: [],
    emitidas: [guia('DAS', passado, 8412.60), guia('FGTS', passado, 2150.40), guia('DAS', retrasado, 7905.25), guia('FGTS', retrasado, 2098.10), guia('DAE', retrasado, 148.90)] };
}

/**
 * O exemplo ligado ao exemplo da equipe (comum/ponteDaAreaDeExemplo.ts, 29/12/2026): o que o cliente mandou e pediu aqui fica
 * na ponte, e o que a equipe fez no nads de exemplo volta: a resposta, o passo do pedido, a aprovação e a recusa do arquivo, e
 * a relação de documentos do cadastro (o que a empresa manda e o que já foi conferido).
 */
function comAPonte(e: EstadoDaArea): EstadoDaArea {
  const p = ponteDaAreaDeExemplo.ler();
  if (!p.pedidos.length && !p.arquivos.length && !p.relacao && !p.relacaoDoNads) return e;
  const arquivos = new Map(p.arquivos.map(a => [a.id, a]));
  const pedidos = p.pedidos.map((c): ac.ChamadoDoCliente => {
    const passo = ac.passoAtual(c.tipo, c.passos);
    return {
      id: c.id, tipo: c.tipo, titulo: ac.tituloDoChamado(c.tipo, c.mensagens[0]?.texto ?? ''), situacao: c.situacao,
      // o cliente só lê "Escritório" (o nome de quem respondeu é da equipe)
      mensagens: c.mensagens.map(m => ({ de: m.de, autor: m.de === 'cliente' ? 'Você' : 'Escritório', texto: m.texto, em: m.em })),
      ...(passo ? { passo } : {}),
    };
  });
  const dosPedidos = new Set(pedidos.map(c => c.id));
  return {
    ...e,
    envios: [...p.arquivos.filter(a => !e.envios.some(x => x.id === a.id)), ...e.envios.map(x => arquivos.get(x.id) ?? x)],
    chamados: [...pedidos, ...e.chamados.filter(c => !dosPedidos.has(c.id))],
    // a relação chega como no banco: o que o cadastro do nads mandou, lido pela mesma função do espelho; com o checklist
    // desligado na empresa de teste não há relação, e o Enviar documento volta a ser a janela de sempre
    relacao: p.relacaoDoNads ? ac.lerRelacaoDoEspelho(p.relacao) : e.relacao,
  };
}

/** O repositório de exemplo: guarda tudo na memória da página (recarregou, volta ao começo), um estado por token. */
export function criarRepoAreaClienteMemoria(agora: () => Date = () => new Date()): RepoAreaCliente {
  // quem "entrou" no exemplo (a entrada sem o link, 23/12/2026) e quem quer saber
  let conta: ContaDoCliente | null = null;
  const daConta = new Set<(c: ContaDoCliente | null) => void>();
  const mudarConta = (c: ContaDoCliente | null) => { conta = c; daConta.forEach(f => f(c)); };
  const fabricas: Record<string, (hoje: Date) => EstadoDaArea> = {
    [TOKEN_DE_EXEMPLO]: areaDeExemplo,
    [TOKEN_SEM_GUIA_A_PAGAR]: areaEmDia,
    [TOKEN_COMO_NO_BANCO]: h => areaComoNoBanco(h),
    [TOKEN_COMO_NO_BANCO_VAZIO]: h => areaComoNoBanco(h, true),
  };
  const estados = new Map<string, EstadoDaArea>();
  const ouvintes = new Map<string, Set<() => void>>();
  /** o estado do token, criado na primeira vez; null = link inválido */
  const de = (token: string): EstadoDaArea | null => {
    if (!Object.hasOwn(fabricas, token)) return null;
    if (!estados.has(token)) estados.set(token, fabricas[token](agora()));
    return estados.get(token)!;
  };
  const mudar = (token: string, f: (e: EstadoDaArea) => EstadoDaArea) => {
    const atual = de(token);
    if (!atual) return;
    estados.set(token, f(atual));
    ouvintes.get(token)?.forEach(o => o());
  };
  const destinosDeExemplo = new Map<string, ac.DestinosDoMes>();
  let proximo = 100;
  // o id não repete nem depois de recarregar (o que foi para a ponte do exemplo continua lá)
  const novoId = (letra: string) => letra + Date.now().toString(36) + proximo++;
  const ligado = (token: string) => token === TOKEN_DE_EXEMPLO && ponteDaAreaDeExemplo.ligada();

  return {
    assinar(token, aoMudar) {
      if (token === TOKEN_COM_SENHA) { aoMudar({ ...AREA_VAZIA, carregado: true, valido: true, pedeLogin: { nome: 'PERSONALY COMPANY LTDA' } }); return () => undefined; }
      if (!de(token)) { aoMudar({ ...AREA_VAZIA, carregado: true }); return () => undefined; }
      // os tickets do Mandei das empresas do link (11/11/2026), os do exemplo do Mandei neste navegador
      const avisar = () => {
        const e = de(token)!;
        const comTickets = { ...e, tickets: mandei.ticketsDaArea(mandeiExemplo.tickets(), (e.resumo?.empresas ?? []).map(x => x.codigo), agora()) };
        aoMudar(ligado(token) ? comAPonte(comTickets) : comTickets);
      };
      if (!ouvintes.has(token)) ouvintes.set(token, new Set());
      ouvintes.get(token)!.add(avisar);
      const pararMandei = mandeiExemplo.assinar(avisar);
      const pararPonte = ligado(token) ? ponteDaAreaDeExemplo.assinar(avisar) : () => undefined;
      avisar();
      return () => { ouvintes.get(token)?.delete(avisar); pararMandei(); pararPonte(); };
    },
    async enviar(token, tipo, arquivos) {
      const recebidoEm = agora().toISOString();
      await new Promise(r => setTimeout(r, 500));
      const novos = await Promise.all(arquivos.map(async a => {
        const distribuicao = ac.distribuicaoDoArquivo(a.name) ? ac.lancamentosDoPdf(new TextDecoder('latin1').decode(await a.arrayBuffer())) : [];
        return { id: novoId('e'), nome: a.name, tipo, tamanho: a.size, recebidoEm, ...(distribuicao.length ? { distribuicao } : {}) };
      }));
      mudar(token, e => ({ ...e, envios: [...novos, ...e.envios] }));
      if (ligado(token)) ponteDaAreaDeExemplo.mudar(p => ({ ...p, arquivos: [...novos, ...p.arquivos] }));
    },
    async removerEnvios(token, ids) {
      const fora = new Set(ids);
      mudar(token, e => ({ ...e, envios: e.envios.filter(x => !fora.has(x.id)) }));
      if (ligado(token)) ponteDaAreaDeExemplo.mudar(p => ({ ...p, arquivos: p.arquivos.filter(x => !fora.has(x.id)) }));
    },
    async abrirChamado(token, { tipo, texto }) {
      // a foto da admissão (quando vem) fica só no pedido do banco; aqui o texto do pedido já diz que ela foi junto
      if (!de(token) || ac.erroDoNovoChamado(tipo, texto)) return '';
      const id = novoId('c');
      const chamado: ac.ChamadoDoCliente = {
        id, tipo, titulo: ac.tituloDoChamado(tipo, texto), situacao: 'aberto',
        mensagens: [{ de: 'cliente', autor: 'Você', texto: texto.trim(), em: agora().toISOString() }],
      };
      mudar(token, e => ({ ...e, chamados: [chamado, ...e.chamados] }));
      const em = chamado.mensagens[0].em;
      if (ligado(token)) ponteDaAreaDeExemplo.mudar(p => ({ ...p, pedidos: [{ id, tipo, situacao: 'aberto', passos: {}, mensagens: [{ de: 'cliente', autor: 'Você', texto: texto.trim(), em }], criadoEm: em, atualizadoEm: em }, ...p.pedidos] }));
      return id;
    },
    async responderChamado(token, id, texto) {
      if (!texto.trim()) return;
      const quando = agora().toISOString();
      if (ligado(token)) ponteDaAreaDeExemplo.mudar(p => ({ ...p, pedidos: p.pedidos.map(c => c.id !== id || c.situacao === 'concluido' ? c
        : { ...c, situacao: 'aberto' as const, atualizadoEm: quando, mensagens: [...c.mensagens, { de: 'cliente' as const, autor: 'Você', texto: texto.trim(), em: quando }] }) }));
      mudar(token, e => ({
        ...e,
        chamados: e.chamados.map(c => c.id !== id || !ac.chamadoAceitaResposta(c) ? c
          : { ...c, situacao: 'aberto', mensagens: [...c.mensagens, { de: 'cliente', autor: 'Você', texto: texto.trim(), em: agora().toISOString() }] }),
      }));
    },
    // a senha (no exemplo, nunca pede) (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma por pessoa")
    async entrar() { await new Promise(r => setTimeout(r, 300)); throw new Error('Na versão de exemplo ninguém entra: é só para ver a tela.'); },
    // a entrada sem o link no exemplo: qualquer e-mail com a senha "exemplo" abre as duas empresas de mentira (23/12/2026)
    async entrarSemLink(email, senha) {
      await new Promise(r => setTimeout(r, 300));
      if (senha !== 'exemplo') throw new Error('E-mail ou senha não conferem.');
      const empresas = [{ token: TOKEN_DE_EXEMPLO, nome: 'PERSONALY COMPANY LTDA' }, { token: TOKEN_COMO_NO_BANCO, nome: 'PERSONALY FILIAL LTDA' }];
      mudarConta({ email: email.trim().toLowerCase(), empresas });
      return empresas;
    },
    async criarSenha() { await new Promise(r => setTimeout(r, 300)); },
    async criarSenhaSemLink() { await new Promise(r => setTimeout(r, 300)); },
    async sair() { mudarConta(null); },
    // nos exemplos não há login guardado no aparelho: quem entrou sem a caixa entrou nesta aba
    loginSoDestaAba: () => true,
    acompanharConta(aoMudar) { daConta.add(aoMudar); aoMudar(conta); return () => { daConta.delete(aoMudar); }; },
    // a página de criar a senha no exemplo (o código 'exemplo' vale) (19/11/2026; o dono, sobre a página "Senha alterada" do Firebase: "tem como melhorar isso?")
    async conferirCodigoDaSenha(codigo) { await new Promise(r => setTimeout(r, 300)); if (codigo !== 'exemplo') throw new Error('Este link já foi usado ou venceu. Peça outro na tela de entrar.'); return 'maria@exemplo.com.br'; },
    async gravarSenha() { await new Promise(r => setTimeout(r, 300)); return [{ token: TOKEN_DE_EXEMPLO, nome: 'PERSONALY COMPANY LTDA' }]; },
    // a avaliação: no exemplo não vai a lugar nenhum (o robô gravaria no chamado interno) (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir")
    async avaliarChamado() {
      await new Promise(r => setTimeout(r, 300));
    },
    // a entrega confirmada sai da lista (o robô faria isso) (plano do Acessórias, 18/11/2026, ficha confirmar-entrega)
    async confirmarRecebido(token, entregaId) {
      await new Promise(r => setTimeout(r, 300));
      mudar(token, e => ({ ...e, entregas: e.entregas.filter(x => x.id !== entregaId) }));
    },
    // o aceite no exemplo não vai a lugar nenhum (22/11/2026, ficha aceite-lgpd)
    async aceitarPolitica() { /* nada a gravar */ },
    // o mês marcado sem movimento sai dos avisos (o robô faria isso) (22/11/2026, Documentos do cliente)
    async marcarSemMovimento(token, competencia) {
      await new Promise(r => setTimeout(r, 300));
      mudar(token, e => ({ ...e, avisos: e.avisos.filter(a => !a.id.endsWith('-' + competencia)) }));
    },
    async pedirDanfe(_token, chave) {
      const c = ac.chaveDeNota(chave);
      if (!c) return { erro: 'Esta nota não tem DANFE.' };
      await new Promise(r => setTimeout(r, 700));
      const p = ac.partesDaChave(c);
      return { nome: 'DANFE ' + p.numero + '.pdf', arquivo: pdfDeExemplo(['DANFE DE EXEMPLO (nao vale como documento)', (p.modelo === '65' ? 'NFC-e' : 'NF-e') + ' numero ' + p.numero, 'Chave ' + c.replace(/(\d{4})(?=\d)/g, '$1 '), 'Na versao de verdade, a DANFE e desenhada pelo XML da nota.']) };
    },
    async extratoDoMes(token, codigo, mes) {
      const m = de(token)?.faturamento?.empresas.find(e => e.codigo === codigo)?.meses.find(x => x.competencia === mes);
      return m?.banco?.porBanco ? lancamentosDeExemplo(mes, m.banco.porBanco) : null;
    },
    async notasDoMes(token, codigo, mes) {
      const m = de(token)?.faturamento?.empresas.find(e => e.codigo === codigo)?.meses.find(x => x.competencia === mes);
      return m?.notasDoMes ? notasDoDiaDeExemplo(m.notasDoMes) : null;
    },
    async entradasDoMes(token, codigo, mes) {
      if (!de(token)) return null;
      const notas = entradasDeExemplo(mes);
      return { notas, destinos: ac.juntarDestinos(notas, {}, destinosDeExemplo.get(token + codigo + mes) ?? {}) };
    },
    async destinarNotas(token, codigo, mes, mudou) {
      await new Promise(r => setTimeout(r, 500));
      const k = token + codigo + mes;
      destinosDeExemplo.set(k, ac.juntarDestinos(entradasDeExemplo(mes), destinosDeExemplo.get(k) ?? {}, mudou));
    },
    async baixarDocumentoDp(token, id) {
      const d = de(token)?.documentosDp.find(x => x.id === id);
      if (!d) return null;
      return { nome: d.nome.replace(/\.[a-z0-9]{2,5}$/i, '') + '.pdf', arquivo: pdfDeExemplo(['DOCUMENTO DE EXEMPLO', d.nome, 'Referente a ' + formatos.rot(d.competencia), 'Nilma Contabilidade']) };
    },
    async baixarDocumento(token, id) {
      const d = de(token)?.documentos.find(x => x.id === id);
      if (!d) return null;
      if (d.novo) mudar(token, e => ({ ...e, documentos: e.documentos.map(x => x.id === id ? { ...x, novo: false } : x) }));
      if (d.formato === 'ZIP') return zipDeExemplo(d.nome);
      return {
        nome: formatos.slug(d.nome) + (d.competencia ? '-' + d.competencia : '') + '.pdf',
        arquivo: pdfDeExemplo(['DOCUMENTO DE EXEMPLO', d.nome, d.competencia ? 'Referente a ' + formatos.rot(d.competencia) : '', 'Nilma Contabilidade']),
      };
    },
    async baixarEnviado(token, id) {
      const e = de(token)?.envios.find(x => x.id === id);
      if (!e) return { erro: 'Não achamos este arquivo.' };
      if (/\.zip$/i.test(e.nome)) return zipDeExemplo(e.nome);
      return { nome: e.nome.replace(/\.[a-z0-9]{2,5}$/i, '') + '.pdf', arquivo: pdfDeExemplo(['DOCUMENTO DE EXEMPLO', e.nome, 'Enviado por você', 'Nilma Contabilidade']) };
    },
    async baixarComprovante(token, id) {
      const p = de(token)?.pagas.find(x => x.id === id);
      if (!p || !p.temComprovante) return null;
      return {
        nome: 'comprovante-' + formatos.slug(p.nome) + '.pdf',
        arquivo: pdfDeExemplo(['COMPROVANTE DE EXEMPLO (nao vale como recibo)', p.nome, 'Pago em ' + p.pagoEm, `Valor: R$ ${p.valor.toFixed(2).replace('.', ',')}`]),
      };
    },
    async baixarGuia(token, id) {
      // os honorários também (24/11/2026: "ela tem que poder ver o boleto por aqui")
      const g = de(token)?.guias.find(x => x.id === id) ?? de(token)?.honorarios.find(x => x.id === id);
      if (!g || !g.temPdf) return null;
      return {
        nome: `guia-${g.tipo.toLowerCase()}-${g.competencia}.pdf`,
        arquivo: pdfDeExemplo(['GUIA DE EXEMPLO (nao vale como pagamento)', `Guia: ${g.tipo}`, `Competencia: ${g.competencia}`, `Vencimento: ${g.vencimento}`, `Valor: R$ ${g.valor.toFixed(2).replace('.', ',')}`], await qrDoPixDeExemplo(g.valor)),
      };
    },
  };
}
