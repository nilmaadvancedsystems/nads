// De onde a Área do Cliente por setor lê e onde grava (30/12/2026). Duas fontes com a mesma cara: a de verdade (o banco, pelos
// repositórios de sempre; no modo desenvolvedor as gravações já são fingidas) e a de teste (o ⚡ da tela: empresas inventadas,
// só na memória, sem banco, sem Drive e sem RH NET). A tela não sabe qual é qual.
//
// O caminho de cada coisa, de ponta a ponta (docs/area-do-cliente/contrato.md):
//   o cliente pede ou manda  → o robô grava em chamados e areaClienteRecebidos → a tela lê daqui
//   responder, situação, passo → chamados → o robô espelha na Área (Solicitações; "Vista pelo DP" e "Atendida" no RH)
//   aprovar, recusar          → areaClienteAprovacoes, areaClienteRecusas → o cliente vê "Aprovado" ou o motivo e o "Falta enviar"
//   o visto do mês            → relacaoConferidos, no cadastro da empresa → o cliente vê o documento conferido no Enviar documentos
//   enviar ao cliente         → enviosSecretario, "@area-do-cliente/<área>" → Drive › ÁREA DO CLIENTE › DO ESCRITÓRIO → a Área, em até 30 min
//   os documentos do DP       → a pasta DEPARTAMENTO PESSOAL do mês (dpArquivos) → o robô publica no RH da Área
import { areaCliente as ac, empresas as em, formatos, sci } from '@nads/core';
import { useMemo, useState } from 'react';
import type { ChamadoNaEquipe, RecebidoDoCliente } from '../../../dados/areaCliente';
import { useAreaCliente, useBancosDoEntregas, useDriveDoEntregas, useEnviosDp, useGravarCadastro, useRepo, useRhNet, useTodosOsCadastros } from '../../../dados/repo';
import { enviadosAoCliente, type EnviadoAoCliente } from '../../../dados/documentosDaArea';
import { useOperador } from '../../../casca/operador';
import { useEmpresasDaPessoa as useResponsaveis } from '../../empresas/andamento';
import { useEmpresasDaPessoa } from '../base/useEmpresasDaPessoa';
import { useEnviarAoCliente, type AndamentoDoEnvioAoCliente, type EnvioGravado } from '../base/useEnviarAoCliente';
import { dadosDeTeste, type CenarioDeTeste, type DadosDeTeste } from './dadosDeTeste';
import type { ArquivoDoDpNaPasta, RelacaoDaEmpresa } from './regras';

export interface EmpresaDoSetor { codigo: number; nome: string; /** o responsável do Fiscal no Cadastro ('' = sem) */ responsavel: string }

/** A admissão no sistema de folha (RH NET), como a janela do pedido mostra. */
export interface FolhaDoPedido { rotulo: string; texto: string; tom: 'ok' | 'warn' | 'neutral' | 'bad'; podeLiberar: boolean; liberando: boolean; podeApagar: boolean; apagando: boolean; pendencias: string }

export interface FonteDoSetor {
  /** os dados de teste do ⚡ (nada sai da tela) */
  teste: boolean;
  /** o nads sem banco (a cópia de exemplo) */
  exemplos: boolean;
  carregando: boolean;
  erro: string;
  chamados: readonly ChamadoNaEquipe[];
  recebidos: readonly RecebidoDoCliente[];
  /** as empresas da pessoa que têm a Área do Cliente */
  empresas: readonly EmpresaDoSetor[];
  /** todas as da pessoa: o imposto de quem não tem a Área vai só para o Drive */
  empresasDosImpostos: readonly { codigo: number; nome: string }[];
  relacaoDe(e: { codigo: number; nome: string }): RelacaoDaEmpresa;
  /** os documentos do DP na pasta de cada empresa, no mês (pedir já começa a ouvir) */
  dpDoMes(competencia: string): { carregado: boolean; de(codigo: number): readonly ArquivoDoDpNaPasta[] };
  /** o que eu mandei ao cliente por aqui, o mais novo primeiro */
  enviados: readonly EnviadoAoCliente[];
  folhaDe(c: ChamadoNaEquipe): FolhaDoPedido | null;

  responder(id: string, texto: string): Promise<void>;
  mudarSituacao(id: string, situacao: ac.SituacaoDoChamado): Promise<void>;
  marcarPasso(id: string, passo: string, marcar: boolean): Promise<void>;
  aprovar(id: string): Promise<void>;
  recusar(id: string, motivo: string): Promise<void>;
  conferir(e: { codigo: number; nome: string }, competencia: string, item: { id: string; rotulo: string }, conferido: boolean): void;
  /** sobe o arquivo para o cliente e espera o robô gravar; rejeita com o motivo em português */
  enviarArquivo(arquivo: File, empresa: { codigo: number; nome: string }, area: ac.DestinoAoCliente): Promise<EnvioGravado>;
  andamentoDoEnvio: AndamentoDoEnvioAoCliente;
  limparEnvio(): void;
  liberarNaFolha(c: ChamadoNaEquipe): Promise<void>;
  apagarNaFolha(c: ChamadoNaEquipe): Promise<void>;
}

/** O que o RH NET diz da admissão, pronto para a tela (as mesmas etapas de lá). */
function folhaDoRhNet(r: NonNullable<ChamadoNaEquipe['rhnet']>, liberando: boolean, apagando: boolean): FolhaDoPedido {
  const s = sci.integracao.situacaoDaAdmissaoNaEquipe(r.situacao);
  return {
    rotulo: s.rotulo, tom: s.tom,
    texto: r.situacao === 'nao-enviado' || r.situacao === 'erro' ? 'Não foi para o RH NET: ' + (r.erro || 'faltou algum dado') + '. Cadastre direto lá.' : s.texto,
    podeLiberar: !!r.id && s.podeLiberar, liberando,
    podeApagar: !!r.id && sci.integracao.podeApagarNoRhNet(r.situacao), apagando,
    // o RH NET só libera com o cadastro completo: o que faltou na última tentativa
    pendencias: s.podeLiberar && r.erroLiberacao ? r.erroLiberacao.replace(/^o RH NET não liberou: /, '') : '',
  };
}

/** A fonte de verdade: os repositórios do nads, só com as empresas da pessoa. */
function useFonteDeVerdade(tres: boolean): FonteDoSetor {
  const repo = useAreaCliente();
  // com os três setores, só o Fiscal fica com as empresas dele (30/12/2026: "o contabil pode deixar mostrando todas as empresas... Apenas o fiscal ocultar por empesa")
  const daPessoa = useEmpresasDaPessoa({ contabilVeTodas: tres });
  const responsaveis = useResponsaveis();
  const cadastros = useTodosOsCadastros();
  const doEntregas = useBancosDoEntregas();
  const gravar = useGravarCadastro();
  const todas = useRepo().listarEmpresas();
  const drive = useDriveDoEntregas();
  const repoDp = useEnviosDp();
  const rh = useRhNet();
  const envio = useEnviarAoCliente();
  const por = useOperador().operador?.nome || '';
  const [liberando, setLiberando] = useState('');
  // o que acabou de ser gravado vale na tela até o robô anotar no recebido (27/11/2026: "nao tem botao de aprovar")
  const [aprovados, setAprovados] = useState<Record<string, string>>({});
  const [recusados, setRecusados] = useState<Record<string, string>>({});

  const doBanco = { chamados: repo.chamados(), recebidos: repo.recebidos(), links: repo.links() };
  const chamados = useMemo(() => doBanco.chamados.lista.filter(c => daPessoa.podeAlguma(c.codigos)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doBanco.chamados.lista, daPessoa.filtra, daPessoa.empresas]);
  const recebidos = useMemo(() => doBanco.recebidos.lista.filter(r => daPessoa.pode(r.codigo)).map(r => ({
    ...r,
    ...(aprovados[r.id] && !r.aprovado ? { aprovado: { por: por || 'Você', em: aprovados[r.id] } } : {}),
    ...(recusados[r.id] && !r.recusa ? { recusa: { motivo: recusados[r.id], por: por || 'Você', em: new Date().toISOString() } } : {}),
  })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [doBanco.recebidos.lista, daPessoa.filtra, daPessoa.empresas, aprovados, recusados, por]);

  // o nome da planilha vem em maiúsculas ("HEVERTON"): fica "Heverton", como nas outras telas
  const nomeBonito = (n: string) => (n && n === n.toUpperCase() ? n.charAt(0) + n.slice(1).toLowerCase() : n);
  // só as empresas com link: o robô só publica para quem tem acesso
  const comLink = doBanco.links.lista;
  const empresas = useMemo(() => {
    const comAcesso = new Set(comLink.map(l => l.codigo));
    return daPessoa.empresas.filter(e => e.codigo != null && comAcesso.has(e.codigo))
      .map(e => ({ codigo: e.codigo as number, nome: e.nome, responsavel: nomeBonito(responsaveis.responsavel({ nome: e.nome, codigo: e.codigo }, 'fiscal') || '') }));
  },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [daPessoa.empresas, comLink, cadastros]);

  const cadastroDe = (nome: string) => cadastros.porId.get(formatos.slug(nome));
  const nomeDe = (codigo: number) => todas.find(e => e.codigo === codigo)?.nome ?? '';

  return {
    teste: false,
    exemplos: repo.exemplos,
    carregando: !doBanco.chamados.carregada || !doBanco.recebidos.carregada || !daPessoa.carregada,
    erro: doBanco.chamados.erro || doBanco.recebidos.erro,
    chamados, recebidos, empresas,
    empresasDosImpostos: daPessoa.empresas.filter(e => e.codigo != null).map(e => ({ codigo: e.codigo as number, nome: e.nome })),
    relacaoDe(e) {
      const c = cadastroDe(e.nome || nomeDe(e.codigo));
      const fiscal = em.parametrosFiscaisQueValem(e.codigo, c?.fiscal).valores;
      const bancos = c?.bancos ?? em.cadastro.juntarComEntregas(em.cadastro.pontoDePartida(e.codigo, []), doEntregas.porCodigo.get(e.codigo) ?? null);
      return {
        ligada: em.cadastro.relacaoLigada(c),
        empresa: { segmentos: fiscal.segmentos || [], prestaServico: c?.prestaServico === true, bancos, extras: c?.relacaoExtras, nomes: c?.relacaoNomes },
        desmarcados: c?.relacaoDesmarcados || [], conferidos: c?.relacaoConferidos || [],
      };
    },
    dpDoMes(competencia) {
      const a = repoDp.arquivos(competencia);
      return { carregado: a.carregados, de: codigo => a.porCodigo.get(String(codigo)) ?? [] };
    },
    enviados: enviadosAoCliente(drive.meusEnvios().lista),
    folhaDe(c) {
      const r = c.rhnet;
      if (!r || !r.situacao) return null;
      const naFila = (acao: string) => !!r.id && rh.pedidos().lista.some(p => p.acao === acao && (p.status === 'pendente' || p.status === 'processando') && p.codigo === c.codigos[0]);
      return folhaDoRhNet(r, liberando === c.id || naFila('liberarAdmissao'), naFila('excluirAdmissao'));
    },

    responder: (id, texto) => repo.responder(id, texto),
    mudarSituacao: (id, situacao) => repo.mudarSituacao(id, situacao),
    marcarPasso: (id, passo, marcar) => repo.marcarPasso(id, passo, marcar),
    async aprovar(id) { await repo.aprovar(id); setAprovados(x => ({ ...x, [id]: new Date().toISOString() })); },
    async recusar(id, motivo) { await repo.recusar(id, motivo); setRecusados(x => ({ ...x, [id]: motivo.trim() })); },
    conferir(e, competencia, item, conferido) {
      void gravar(e.nome, e.codigo, c => em.cadastro.conferirNaRelacao(c, competencia, item, conferido, por, new Date()));
    },
    enviarArquivo: (arquivo, empresa, area) => envio.enviar(arquivo, empresa, area),
    andamentoDoEnvio: envio.andamento,
    limparEnvio: envio.limpar,
    async liberarNaFolha(c) {
      if (!c.rhnet?.id || !c.codigos[0]) return;
      setLiberando(c.id);
      try { await rh.pedirLiberacao(c.codigos[0], [c.rhnet.id], 'liberado', c.id); }
      finally { setLiberando(''); }
    },
    async apagarNaFolha(c) {
      if (c.rhnet?.id && c.codigos[0]) await rh.pedirExclusao(c.codigos[0], c.rhnet.id, c.id);
    },
  };
}

/** A fonte de teste: o cenário escolhido no ⚡, mexido só na memória da tela. */
function useFonteDeTeste(agora: Date) {
  const [estado, setEstado] = useState<{ cenario: CenarioDeTeste; dados: DadosDeTeste } | null>(null);
  const [andamento, setAndamento] = useState<AndamentoDoEnvioAoCliente>({ fase: 'parado' });
  const por = useOperador().operador?.nome || 'Você';
  const mudar = (f: (d: DadosDeTeste) => DadosDeTeste) => setEstado(s => (s ? { ...s, dados: f(s.dados) } : s));
  const noChamado = (id: string, f: (c: ChamadoNaEquipe) => ChamadoNaEquipe) => mudar(d => ({ ...d, chamados: d.chamados.map(c => (c.id === id ? f(c) : c)) }));
  const noRecebido = (id: string, f: (r: RecebidoDoCliente) => RecebidoDoCliente) => mudar(d => ({ ...d, recebidos: d.recebidos.map(r => (r.id === id ? f(r) : r)) }));
  const d = estado?.dados;

  const fonte: FonteDoSetor | null = !d ? null : {
    teste: true, exemplos: false, carregando: false, erro: '',
    chamados: d.chamados, recebidos: d.recebidos,
    empresas: d.empresas.map(e => ({ codigo: e.codigo, nome: e.nome, responsavel: e.responsavel })),
    empresasDosImpostos: [...d.empresas.map(e => ({ codigo: e.codigo, nome: e.nome })), { codigo: 9199, nome: 'EMPRESA SEM AREA DO CLIENTE LTDA' }],
    relacaoDe: e => d.empresas.find(x => x.codigo === e.codigo)?.relacao ?? { ligada: false, empresa: { segmentos: [], bancos: [] }, desmarcados: [], conferidos: [] },
    dpDoMes: competencia => ({ carregado: true, de: codigo => d.dp[competencia]?.[codigo] ?? [] }),
    enviados: d.enviados,
    folhaDe: c => (c.rhnet?.situacao ? folhaDoRhNet(c.rhnet, false, false) : null),

    async responder(id, texto) {
      const em2 = new Date().toISOString();
      noChamado(id, c => ({ ...c, situacao: 'respondido', atualizadoEm: em2, mensagens: [...c.mensagens, { de: 'escritorio', autor: por, texto, em: em2 }] }));
    },
    async mudarSituacao(id, situacao) { noChamado(id, c => ({ ...c, situacao, atualizadoEm: new Date().toISOString() })); },
    async marcarPasso(id, passo, marcar) {
      const em2 = new Date().toISOString();
      noChamado(id, c => ({ ...c, passos: ac.marcarPasso(c.tipo, c.passos, passo, marcar, em2), atualizadoEm: em2 }));
    },
    async aprovar(id) { noRecebido(id, r => ({ ...r, aprovado: { por, em: new Date().toISOString() } })); },
    async recusar(id, motivo) { noRecebido(id, r => ({ ...r, recusa: { motivo: motivo.trim(), por, em: new Date().toISOString() } })); },
    conferir(e, competencia, item, conferido) {
      const chave = competencia + ':' + item.id;
      mudar(x => ({ ...x, empresas: x.empresas.map(emp => (emp.codigo !== e.codigo ? emp : { ...emp, relacao: { ...emp.relacao,
        conferidos: conferido ? [...new Set([...emp.relacao.conferidos, chave])] : emp.relacao.conferidos.filter(k => k !== chave) } })) }));
    },
    async enviarArquivo(arquivo, empresa, area) {
      const erro = ac.erroDoEnvioAoCliente({ nome: arquivo.name, tamanho: arquivo.size });
      if (erro) { setAndamento({ fase: 'erro', texto: erro }); throw new Error(erro); }
      const imposto = area === 'impostos';
      // no teste, a guia sai do nome do arquivo
      const lida = imposto ? /\b(DAS|DARF|DAE|DAM)\b/i.exec(arquivo.name)?.[1].toUpperCase() ?? '' : '';
      const soNoDrive = !imposto ? '' : !lida ? 'nao-lida' : empresa.codigo === 9199 ? 'sem-area' : '';
      const comoGuia = soNoDrive ? '' : lida;
      mudar(x => ({ ...x, enviados: [{ id: 'teste-e' + Date.now() + x.enviados.length, nome: arquivo.name, codigo: String(empresa.codigo), area: area === 'impostos' ? 'fiscal' : area, criadoEm: new Date().toISOString(), situacao: 'pronto', erro: '', comoGuia, ...(imposto ? { imposto, soNoDrive } : {}) }, ...x.enviados] }));
      setAndamento({ fase: 'pronto', nomeFinal: arquivo.name, pasta: '' });
      return { nomeFinal: arquivo.name, pasta: '', comoGuia, soNoDrive };
    },
    andamentoDoEnvio: andamento,
    limparEnvio: () => setAndamento({ fase: 'parado' }),
    async liberarNaFolha(c) { noChamado(c.id, x => (x.rhnet ? { ...x, rhnet: { ...x.rhnet, situacao: 'liberado' } } : x)); },
    async apagarNaFolha(c) { noChamado(c.id, x => (x.rhnet ? { ...x, rhnet: { ...x.rhnet, situacao: 'excluido' } } : x)); },
  };

  return {
    fonte,
    cenario: estado?.cenario ?? null,
    ligar: (cenario: CenarioDeTeste) => { setAndamento({ fase: 'parado' }); setEstado({ cenario, dados: dadosDeTeste(cenario, agora) }); },
    desligar: () => setEstado(null),
  };
}

/** A fonte que a tela usa agora, e os comandos do ⚡. */
export function useFonteDoSetor(agora: Date, tres = false) {
  const verdade = useFonteDeVerdade(tres);
  const teste = useFonteDeTeste(agora);
  return { fonte: teste.fonte ?? verdade, cenario: teste.cenario, ligarTeste: teste.ligar, desligarTeste: teste.desligar };
}
