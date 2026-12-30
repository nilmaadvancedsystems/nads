// @nads/core/areaCliente — Model da Área do Cliente (Vitor, 16/10/2026): o que o cliente vê (guias, agenda, recibos de envio,
// chamados) e as projeções com LISTA BRANCA de campos que o robô grava no espelho areasCliente/{token}. TypeScript puro.
export * from './guias';
// a regra do Pix copia e cola da guia e os atendimentos do WhatsApp (28/12/2026)
export * from './pixDaGuia';
export * from './atendimentosDoWhatsapp';
export * from './leitorDeGuia';
export * from './agenda';
export * from './chamados';
export * from './envios';
export * from './relacaoDeDocumentos';
export * from './relacaoNoEspelho';
// como o que o cliente manda chega à equipe: o arquivo da relação, o pedido em campos, o recálculo (29/12/2026)
export * from './chegada';
export * from './envioDeDocumentos';
export * from './destinosDasNotas';
export * from './vencimentos';
// "Já paguei: mandar o comprovante" na guia (plano do Acessórias, 17/11/2026, ficha comprovante-da-guia)
export * from './comprovanteDaGuia';
// o certificado A1 do cofre na Área do Cliente (plano do Acessórias, 17/11/2026, ficha certificado-digital)
export * from './certificado';
// o que falta o cliente mandar no mês (plano do Acessórias, 17/11/2026, ficha o-que-falta-mandar)
export * from './pendencias';
// o registro de abertura da guia (plano do Acessórias, 17/11/2026, ficha comprovante-de-leitura)
export * from './leitura';
// o lembrete de vencimento ao cliente (plano do Acessórias, 17/11/2026, ficha lembrete-de-vencimento)
export * from './lembretes';
// o e-mail quando o escritório responde (plano do Acessórias, 17/11/2026, ficha aviso-de-resposta, parte B)
export * from './avisoDeResposta';
// o acervo de documentos do escritório (plano do Acessórias, 17/11/2026, ficha documentos-do-escritorio)
export * from './documentosDoEscritorio';
// a ficha cadastral da empresa (plano do Acessórias, 17/11/2026, ficha dados-cadastrais)
export * from './ficha';
// as certidões da empresa (plano do Acessórias, 18/11/2026, ficha certidoes)
export * from './certidoes';
// o cliente confirma a entrega pela Área (plano do Acessórias, 18/11/2026, ficha confirmar-entrega)
export * from './entregaRecebida';
export * from './semMovimento';
export * from './recusa';
export * from './comunicados';
export * from './privacidade';
export * from './impostosDoAno';
export * from './avaliacao';
export * from './guiaPaga';
export * from './parcelamentos';
export * from './sciReport';
export * from './sciReportCliente';
// o app Android da Área do Cliente (02/12/2026): o token no link colado e o caminho do link que abre o app
export * from './appDoCliente';

/** Quem o link mostra: as empresas, o contato do escritório e quando o robô atualizou. */
export interface ResumoDoCliente {
  empresas: { codigo: number; nome: string; cnpj: string }[];
  escritorio: { telefone?: string; email?: string; whatsapp?: string };
  /** ISO */
  atualizadoEm: string;
}

/** A raiz do espelho: as empresas do link (pode ser um grupo). */
export interface AreaDoCliente {
  codigos: number[];
  criadoEm: string;
  atualizadoEm: string;
}
export * from './pessoal';
export * from './dp';
export * from './folhaLida';
export * from './faturamento';
export * from './notasDoMes';
export * from './logo';
export * from './pedidoDeDanfe';
// os documentos antigos do RH sob pedido (ficha 37, 24/11/2026)
export * from './documentoAntigo';
export * from './acessoPorPessoa';
export * from './emailDeSenha';
// os feriados (nacionais e de Taiobeiras) para o "aberto agora" do Fale com o escritório
export { ehFeriado } from '../tarefas/regras/diasUteis';
export { feriadoDoDia } from '../tarefas/regras/feriados';
