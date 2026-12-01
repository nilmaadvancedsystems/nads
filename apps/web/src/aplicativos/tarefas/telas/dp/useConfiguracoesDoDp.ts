// ViewModel das Configurações do DP (Vitor, 06/10/2026: "quero que o dp tenha a própria aba de configurações"; "faça no
// estilo do cadastro"): a lista dos clientes do DP com os parâmetros de cada um (o movimento, as obrigações do mês, a
// entrega e o agrupamento; a REINF é do Fiscal); clicar abre a janela do cliente, onde se muda. Começa com o da planilha; o que mudar
// grava no cadastro da empresa e vale nas abas do DP na hora. "Voltar à planilha" tira o que foi mudado.
import { empresas, formatos, tarefas as t } from '@nads/core';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela, competenciasDoDp, guardarCompetenciaDoDp } from '../../casca/navegacao';
import { useRetorno } from '@nads/ui';
import { useOperador } from '../../casca/operador';
import { useCategoriasDp, useEnviosDp } from '../../dados/repo';
import { useClientesDoDp } from './useClientesDoDp';
import { useDocumentosDoDp } from './useDocumentosDoDp';
import { documentoFormatado } from '../financeiro/formatosDaNota';

export type TopicoDoClienteDp = 'identificacao' | 'obrigacoes' | 'entrega';

/** as competências para escolher: o mês atual, as 3 próximas e as recentes (a mais nova primeiro) */
function competenciasDasConfiguracoes(): string[] {
  const d = new Date();
  const futuras = [3, 2, 1, 0].map(n => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); });
  return [...new Set([...futuras, ...competenciasDaTela(12)])].sort().reverse();
}

export function useConfiguracoesDoDp() {
  // a competência (Vitor, 07/10/2026: "configurações por competência"): o que mudar vale dela em diante; a mesma do Painel (na URL)
  const [params, setParams] = useSearchParams();
  const competencias = competenciasDasConfiguracoes();
  // a mesma competência das outras páginas do DP (21/10/2026: "na competência do DP tinha que setar o mês")
  const atual = competenciasDoDp(12).padrao;
  const competencia = competencias.includes(params.get('competencia') || '') ? (params.get('competencia') as string) : atual;
  const dp = useClientesDoDp(competencia);
  // as categorias novas de obrigações (Vitor, 07/10/2026: "uma opção onde posso criar novas categorias"): só o admin cria
  const repoCategorias = useCategoriasDp();
  const categorias = repoCategorias.lista().lista;
  const admin = !!useOperador().operador?.admin;
  const { modal, toast } = useRetorno();
  // os documentos do DP também pelo WhatsApp (30/11/2026; "dp tem configuracao": saiu do topo de Envios): a chave
  // documentosDp de config/whatsapp, que só o admin muda
  const envios = useEnviosDp();
  const whatsapp = envios.whatsappDoDp();
  const [categoriasAbertas, setCategoriasAbertas] = useState(false);
  const [nova, setNova] = useState<{ nome: string; rotulo: string; parte: empresas.ParteDaCategoriaDp; erro: string }>({ nome: '', rotulo: '', parte: 'guias', erro: '' });
  // o CNPJ/CPF de cada cliente, só os dígitos: o do Cadastro do nads ou, sem ele, o do Entregas (useDocumentosDoDp)
  const { porCodigo: documentoDoCodigo, doEntregas } = useDocumentosDoDp(dp.clientes);
  // o número que se digita na Identificação (e o erro, quando não confere)
  const [documentoNovo, setDocumentoNovo] = useState({ texto: '', erro: '' });
  // sem CNPJ/CPF em lugar nenhum, digita-se na própria linha (Sávio, 20/10/2026: "não tem como cadastrar"), com a máscara
  const [naLinha, setNaLinha] = useState<ReadonlyMap<number, { texto: string; erro: string }>>(new Map());
  const [busca, setBusca] = useState('');
  const [movimento, setMovimento] = useState('');
  const [soMudados, setSoMudados] = useState(false);
  const [aberto, setAberto] = useState<number | null>(null);
  const [topico, setTopico] = useState<TopicoDoClienteDp>('obrigacoes');
  const buscaDigitos = busca.replace(/\D/g, '');
  const achadas = busca.trim()
    ? new Set([
      ...empresas.buscarEmpresas(dp.clientes.map(c => ({ codigo: c.codigo, nome: c.nomeNaTela, regime: c.enquadramento })), busca).map(e => e.codigo),
      // a busca pelo CNPJ/CPF (com ou sem pontos)
      ...(buscaDigitos.length >= 5 ? dp.clientes.filter(c => (documentoDoCodigo.get(c.codigo) || '').includes(buscaDigitos)).map(c => c.codigo) : []),
    ])
    : null;
  const rotuloDe = (id: string) => empresas.OBRIGACOES_DP.find(o => o.id === id)?.rotulo || categorias.find(c => c.id === id)?.rotulo || id;
  const linhas = dp.clientes
    .filter(c => (!achadas || achadas.has(c.codigo)) && (!movimento || c.movimento === movimento) && (!soMudados || c.mudado))
    .sort((a, b) => a.nomeNaTela.localeCompare(b.nomeNaTela, 'pt-BR'))
    .map(c => ({ ...c, documento: documentoDoCodigo.get(c.codigo) || '',
      // na tela com a máscara (00.000.000/0000-00), como no FGTS; o clique continua copiando só os dígitos (revisão da UI, 16/10/2026)
      documentoNaTela: documentoFormatado(documentoDoCodigo.get(c.codigo) || ''), obrigacoesTexto: c.obrigacoes.length ? (c.obrigacoes as string[]).map(rotuloDe).join(' · ') : 'Nenhuma' }));
  const cliente = aberto != null ? dp.clientes.find(c => c.codigo === aberto) || null : null;
  const obrigacoes = [...empresas.OBRIGACOES_DP.map(o => ({ id: o.id as string, nome: o.nome, rotulo: o.rotulo })), ...categorias];
  return {
    whatsapp: {
      carregado: whatsapp.carregado, ligado: whatsapp.ligado, podeMudar: admin,
      alternar: () => {
        const v = !whatsapp.ligado;
        envios.ligarWhatsappDoDp(v).then(
          () => toast(v ? 'Ligado: quem tem Entrega = WhatsApp recebe os PDFs pelo WhatsApp.' : 'Desligado: o DP só manda por e-mail.'),
          e => toast('Não consegui mudar: ' + (e instanceof Error ? e.message : String(e))));
      },
    },
    carregando: !dp.carregado,
    linhas,
    total: dp.clientes.length,
    mudados: dp.clientes.filter(c => c.mudado).length,
    obrigacoes,
    /**
     * a lista em Excel (10/11/2026: "nas config quero que tenha como exportar tudo para excel"): os clientes da tela (sem
     * filtro, todos), com todos os parâmetros e uma coluna por obrigação; vale a competência escolhida
     */
    exportar() {
      const p = t.planilhaDasConfiguracoesDoDp(linhas.map(l => ({ ...l, nome: l.nomeNaTela, documento: l.documentoNaTela })), obrigacoes);
      return { bytes: t.planilhaXlsx('Clientes do DP ' + competencia.slice(5, 7) + '-' + competencia.slice(0, 4), p.cabecalho, p.linhas), nome: 'DP configurações ' + competencia + '.xlsx' };
    },
    movimentos: empresas.MOVIMENTOS_DP,
    entregas: empresas.ENTREGAS_DP,
    agrupamentos: [...new Set(dp.clientes.map(c => c.agrupamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    busca, setBusca, movimento, setMovimento, soMudados, setSoMudados,
    competencia,
    rotuloCompetencia: t.rotuloCompetencia(competencia),
    competencias: competencias.map(c => ({ valor: c, rotulo: t.rotuloCompetencia(c) })),
    setCompetencia(c: string) { guardarCompetenciaDoDp(c); const n = new URLSearchParams(params); n.set('competencia', c); setParams(n); },
    mudadosNoMes: dp.clientes.filter(c => c.mudadoNoMes).length,
    /** a janela do cliente (como a da empresa no Cadastro) */
    cliente,
    topico, setTopico,
    /** sem CNPJ/CPF, a janela abre na Identificação (onde se cadastra) */
    abrir: (codigo: number, t?: TopicoDoClienteDp) => {
      setAberto(codigo);
      setTopico(t || 'obrigacoes');
      const doCadastro = dp.clientes.find(c => c.codigo === codigo)?.cadastro?.cnpj || '';
      setDocumentoNovo({ texto: doCadastro ? documentoFormatado(doCadastro) : '', erro: '' });
    },
    /** a Identificação do cliente aberto: o CNPJ/CPF e de onde vem (o Entregas não se muda daqui) */
    identificacao: cliente ? {
      documento: documentoFormatado(documentoDoCodigo.get(cliente.codigo) || ''),
      origem: cliente.cadastro?.cnpj ? 'cadastro' as const : doEntregas.has(cliente.codigo) ? 'entregas' as const : documentoDoCodigo.has(cliente.codigo) ? 'exemplo' as const : 'nenhum' as const,
    } : null,
    documentoNovo,
    mudarDocumentoNovo: (texto: string) => setDocumentoNovo({ texto: formatos.mascaraDocumento(texto), erro: '' }),
    /** o CNPJ/CPF digitado na linha de quem não tem em lugar nenhum */
    naLinha: (codigo: number) => naLinha.get(codigo) || { texto: '', erro: '' },
    mudarNaLinha: (codigo: number, texto: string) => setNaLinha(m => new Map(m).set(codigo, { texto: formatos.mascaraDocumento(texto), erro: '' })),
    gravarNaLinha(codigo: number) {
      const texto = naLinha.get(codigo)?.texto || '';
      if (!texto.trim()) return;
      const erro = dp.definirDocumento(codigo, texto);
      if (erro) { setNaLinha(m => new Map(m).set(codigo, { texto, erro })); return; }
      setNaLinha(m => { const n = new Map(m); n.delete(codigo); return n; });
      toast('CNPJ/CPF gravado no Cadastro da empresa.');
    },
    gravarDocumento() {
      if (!cliente) return;
      const erro = dp.definirDocumento(cliente.codigo, documentoNovo.texto);
      setDocumentoNovo(d => ({ texto: erro ? d.texto : documentoFormatado(d.texto), erro }));
      if (!erro) toast(documentoNovo.texto.trim() ? 'CNPJ/CPF gravado no Cadastro.' : 'CNPJ/CPF tirado do Cadastro.');
    },
    fechar: () => setAberto(null),
    mudarMovimento: (codigo: number, v: string) => dp.mudarDp(codigo, { movimento: v }),
    alternarObrigacao(codigo: number, id: string) {
      const c = dp.clientes.find(x => x.codigo === codigo);
      if (!c) return;
      const atuais: string[] = c.obrigacoes;
      dp.mudarDp(codigo, { obrigacoes: atuais.includes(id) ? atuais.filter(o => o !== id) : [...atuais, id] });
    },
    mudarEntrega: (codigo: number, v: string) => dp.mudarDp(codigo, { entrega: v }),
    mudarAgrupamento: (codigo: number, v: string) => dp.mudarDp(codigo, { agrupamento: v.trim() }),
    voltarAPlanilha: (codigo: number) => dp.voltar(codigo, false),
    /** tira só o que foi mudado nesta competência */
    desfazerMes: (codigo: number) => dp.voltar(codigo, true),
    /** as categorias novas (a janela Categorias, só o admin) */
    admin,
    categorias: categorias.map(c => ({ ...c, parteRotulo: empresas.PARTES_DAS_CATEGORIAS_DP.find(p => p.id === c.parte)?.rotulo || '' })),
    partesDasCategorias: empresas.PARTES_DAS_CATEGORIAS_DP,
    categoriasAbertas,
    abrirCategorias: () => setCategoriasAbertas(true),
    fecharCategorias: () => { setCategoriasAbertas(false); setNova(n => ({ ...n, erro: '' })); },
    nova,
    mudarNova: (m: Partial<Omit<typeof nova, 'erro'>>) => setNova(n => ({ ...n, ...m, erro: '' })),
    async criarCategoria() {
      const r = empresas.novaCategoriaDoDp(nova.nome, nova.rotulo, nova.parte, categorias);
      if ('erro' in r) { setNova(n => ({ ...n, erro: r.erro })); return; }
      try {
        await repoCategorias.salvar([...categorias, r]);
        setNova({ nome: '', rotulo: '', parte: nova.parte, erro: '' });
        toast('Categoria ' + r.nome + ' criada.');
      } catch (e) { setNova(n => ({ ...n, erro: 'Não gravou: ' + (e instanceof Error ? e.message : String(e)) })); }
    },
    async tirarCategoria(id: string) {
      const c = categorias.find(x => x.id === id);
      if (!c) return;
      const ok = await modal({ icone: 'alert', titulo: 'Tirar a categoria ' + c.nome + '?', texto: 'A coluna sai da tabela das Obrigações. O que já foi marcado nos meses fica guardado.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      await repoCategorias.salvar(categorias.filter(x => x.id !== id)).catch(e => toast('Não gravou: ' + (e instanceof Error ? e.message : String(e))));
    },
  };
}
