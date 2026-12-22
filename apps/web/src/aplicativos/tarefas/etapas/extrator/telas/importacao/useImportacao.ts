// ViewModel da Importação do Extrator: duas caixas (extratos bancários e lançamentos contábeis),
// cada uma com vários arquivos de uma vez. Lê cada arquivo no navegador (o arquivo não é guardado),
// pergunta "apenas novas / sobrepor" quando já existe lançamento nas mesmas datas e mostra o
// resultado na mensagem flutuante. Embaixo, os arquivos importados, com Excluir.
import { demo, empresas, extrator as x, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSessao } from '../../casca/sessao';
import { useCadastroDaEmpresa } from '../../dados/repo';
import { useGuardado } from '../../../../../../comum/guardado';
import { useParametrosDaEtapa } from '../../../../telas/executor/etapas/ponte';
import { criarTravaDeRepeticao } from '../../../../../../comum/travaDeRepeticao';
import { ouvirOcr } from '../../../../../../comum/ocr';

/** 'aaaa-mm' do mês passado (a competência que o escritório trabalha). */
function mesPassado(): string {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0');
}

export interface ConfigCaixa {
  lado: x.Lado;
  titulo: string;
  icone: 'landmark' | 'list';
  dica?: string;
  formato: string;
  aceitar: string;
  idArquivo: string;
}

export const CAIXAS: ConfigCaixa[] = [
  {
    lado: 'banco', titulo: 'Extratos bancários', icone: 'landmark', idArquivo: 'fExtrato',
    formato: 'PDF do banco (também aceita OFX e o escaneado: PDF ou foto, pelo OCR)', aceitar: x.EXTENSOES_EXTRATO.join(','),
  },
  {
    lado: 'sistema', titulo: 'Lançamentos contábeis', icone: 'list', idArquivo: 'fSistema',
    formato: 'Razão da conta do banco em Excel, CSV ou PDF', aceitar: x.EXTENSOES_SISTEMA.join(','),
    dica: 'Precisa das colunas de data, histórico e valor (ou débito e crédito). Débito na conta do banco conta como entrada.',
  },
];

/** Cada arquivo no cartão do andamento e no do resultado: esperando, lendo, e o que deu (16/11/2026). */
export interface ArquivoNoAndamento { nome: string; situacao: 'esperando' | 'lendo' | 'ok' | 'aviso' | 'erro'; detalhe: string }

/**
 * O andamento da importação de arquivos (Vitor, 16/11/2026: "refaça o código dos extratos em relação a quando o usuário upa
 * o arquivo, para um feedback visual melhor, está falhando"): o cartão por cima da tela mostra cada arquivo (esperando,
 * lendo, quantos lançamentos ou o motivo de ficar de fora), a página do OCR no escaneado e o "guardando" no fim. Some na
 * pergunta "apenas novas / sobrepor" (a janela fica na frente) e vira o resultado no fim.
 */
export interface Andamento {
  titulo: string;
  etapa: 'lendo' | 'perguntando' | 'gravando';
  arquivos: ArquivoNoAndamento[];
  /** o escaneado: as páginas lidas pelo OCR do arquivo que está lendo */
  ocr: { feitas: number; total: number } | null;
}

/** O que a mensagem flutuante mostra (a View desenha). */
export interface Mensagem {
  tom: 'erro' | 'ok' | 'info';
  titulo: string;
  textos: { texto: string; tom?: 'aviso' }[];
  /** os arquivos da importação, um por linha, com o que deu em cada um */
  arquivos?: ArquivoNoAndamento[];
}

/** O que deu na leitura de um arquivo, para a linha dele no cartão. */
function resultadoDoArquivo(l: x.ArquivoLido): ArquivoNoAndamento {
  if (l.semMovimento) return { nome: l.nome, situacao: 'aviso', detalhe: 'Sem movimento' };
  if (l.erro || !l.lancamentos.length) return { nome: l.nome, situacao: 'erro', detalhe: l.erro || 'Nenhum lançamento' };
  const n = l.lancamentos.length;
  return { nome: l.nome, situacao: l.ocr ? 'aviso' : 'ok', detalhe: n + (n === 1 ? ' lançamento' : ' lançamentos') + (l.ocr ? ' · pelo OCR, confira' : '') };
}

/** O erro inesperado em palavras (o que vai no cartão). */
const textoDoErro = (e: unknown) => (e instanceof Error && e.message ? e.message : String(e || 'erro desconhecido'));

const NOME: Record<x.Lado, string> = { banco: 'o extrato', sistema: 'o sistema' };

function novoId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** O arquivo lido só com os lançamentos (e saldos do dia) destes meses; o saldo anterior só vale se o primeiro mês ficou. */
function soDosMeses(lido: x.ArquivoLido, meses: string[]): x.ArquivoLido {
  const doMes = (data: string) => meses.includes(data.slice(0, 7));
  const lancamentos = lido.lancamentos.filter(l => doMes(l.data));
  const primeiro = lido.lancamentos.map(l => l.data).sort()[0];
  return { ...lido, lancamentos, saldosDoDia: lido.saldosDoDia?.filter(s => doMes(s.data)),
    saldoAnterior: primeiro && doMes(primeiro) ? lido.saldoAnterior : undefined, conferenciaPeloSaldo: undefined };
}

export function useImportacao() {
  const s = useSessao();
  const { toast, modal } = useRetorno();
  const params = useParametrosDaEtapa();
  // o mês aberto na grade do Em lote (antes, o ?competencia= do endereço do iframe); sem escolha, o da Tarefa
  const [mesAberto, setMesAberto] = useState<string | null>(null);
  const daTarefa = mesAberto || params.get('competencia') || '';
  const competenciaDeTeste = /^\d{4}-\d{2}$/.test(daTarefa) ? daTarefa : mesPassado();
  const [escolhidos, setEscolhidos] = useState<Record<x.Lado, File[]>>({ banco: [], sistema: [] });
  const [lendo, setLendo] = useState<x.Lado | null>(null);
  /** a linha de banco que está importando: 'banco|lado' */
  const [lendoLinha, setLendoLinha] = useState<string | null>(null);
  // o extrato sem movimento: quem marca o mês como sem movimento no banco (a Tarefa, pela ponte)
  const aoSemMovimento = useRef<((banco: string, meses: string[]) => void) | null>(null);
  // o arquivo do Drive de cada mês marcado sem movimento pelo extrato ('banco|mes' → o arquivo), para o olhinho do "s/ mov."
  // (Vitor, 19/10/2026: "o sem movimento, aparecer também o olhinho, para ver se é isso mesmo"); o extrato não fica guardado
  const [semMovDoDrive, setSemMovDoDrive] = useGuardado<Record<string, { id: string; nome: string }>>('semmov-drive|' + (s.codigo ?? s.nome), {});
  // os bancos da empresa na competência (uma linha cada), do Cadastro da empresa quando ela tem (Tarefas ›
  // Cadastro); arquivo sem banco = do primeiro banco
  const cad = useCadastroDaEmpresa(s.nome, s.codigo);
  const cadAtual = useRef(cad);
  cadAtual.current = cad;
  const perguntouServicos = useRef(false);
  /**
   * "Esta empresa presta serviços?" na Importação da Tarefa (Vitor, 21/10/2026: saiu da Conferência fiscal, "fica melhor no
   * fluxo"): uma vez, quando o Cadastro da empresa ainda não diz; a resposta vai para o Cadastro (a aba Prestados e a
   * Conferência seguem ela).
   */
  async function perguntarServicos() {
    if (perguntouServicos.current || !cad.cadastro || cad.cadastro.prestaServico != null) return;
    perguntouServicos.current = true;
    const sim = await modal<boolean>({
      obrigatoria: true, icone: 'briefcase', titulo: 'Esta empresa presta serviços?',
      html: 'A empresa <b>' + escapar((s.codigo != null ? s.codigo + ' — ' : '') + s.nome) + '</b> presta serviços? A resposta fica no Cadastro da empresa e decide a aba Prestados.',
      botoes: [{ rotulo: 'Não', valor: false, variante: 'btn-outline' }, { rotulo: 'Sim', valor: true, variante: 'btn-primary' }],
    });
    const atual = cadAtual.current;
    if (!atual.cadastro || atual.cadastro.prestaServico != null) return;
    atual.salvar(empresas.cadastro.definirPrestaServico(atual.cadastro, sim, 'Importação', new Date()));
  }
  const { bancos, primeiro } = x.bancosDaEmpresaNa(s.empresa, cad.cadastro, s.codigo, competenciaDeTeste);
  // (19/10/2026: "o nads está lerdo em outras máquinas") os arquivos de cada banco, lado e mês num índice, montado de novo só
  // quando a empresa muda; o movimento de cada banco e as listas do Drive, também uma vez por versão da empresa
  const indice = useMemo(() => x.indiceDosArquivos(s.empresa, primeiro), [s.empresa, primeiro]);
  const arquivosDe = (banco: string, lado: x.Lado, competencia: string) => indice(banco, lado, competencia);
  // um cache novo quando a empresa, o banco padrão ou o mês mudam (as dependências são a chave do cache)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const movimentos = useMemo(() => new Map<string, x.MovimentoDoExtrato>(), [s.empresa, primeiro, competenciaDeTeste]);
  const extratosSemSaldo = useMemo(() => x.extratosSemSaldoAnterior(s.empresa, primeiro), [s.empresa, primeiro]);
  const extratosParaReler = useMemo(() => x.extratosParaReler(s.empresa), [s.empresa]);
  const extratosParaRelerPeloDrive = useMemo(() => x.extratosParaRelerPeloDrive(s.empresa), [s.empresa]);
  // o mesmo lançamento em dois extratos do mesmo banco (a página da virada do mês nos dois PDFs): a cópia a mais sai, sozinha
  // (Vitor, 26/10/2026: o Stone da 183 com os de 31/01 "duas vezes no extrato")
  // (07/11/2026) a mesma limpeza (os mesmos extratos) espera 1 min antes de ir de novo, e o dobro a cada vez: com a
  // gravação negada pelo banco, a empresa voltava com a sobreposição e este efeito gravava de novo a cada volta
  const { aplicar } = s;
  const [podeLimpar] = useState(() => criarTravaDeRepeticao());
  useEffect(() => {
    const bancoDe = (a: x.ArquivoImportado) => x.bancoDoArquivo(a, primeiro);
    // e o extrato de outro banco que ficou na linha genérica "Banco" (antes de o Cadastro ter os bancos) e caía no primeiro:
    // a cópia sai, que o outro banco já tem o mesmo (Vitor, 21/12/2026, na 55: o BB de 10/2026 aparecia no Sicoob)
    const limpar = (e: x.EmpresaExtrator) => {
      const c = x.tirarCopiasDaLinhaGenerica(e, primeiro, new Date());
      const r = x.tirarSobreposicaoDosExtratos(c.empresa, bancoDe, new Date());
      return { empresa: r.empresa, tirados: c.tirados + r.tirados };
    };
    const r = limpar(s.empresa);
    if (!r.tirados) return;
    const chave = s.empresa.nome + '|' + r.tirados + '|' + s.empresa.arquivos.filter(a => a.lado === 'banco').map(a => a.id + ':' + a.lancamentos.length).join(',');
    if (podeLimpar(chave)) aplicar(e => limpar(e).empresa);
  }, [s.empresa, primeiro, aplicar, podeLimpar]);
  const [andamento, setAndamento] = useState<Andamento | null>(null);
  // a página do OCR do arquivo que está lendo (o escaneado demora: a pessoa vê que está andando)
  useEffect(() => ouvirOcr((feitas, total) => setAndamento(a => (a && a.etapa === 'lendo' ? { ...a, ocr: { feitas, total } } : a))), []);
  const [mensagem, setMensagemBruta] = useState<Mensagem | null>(null);
  const [seqMensagem, setSeq] = useState(0);
  const setMensagem = (m: Mensagem | null) => { setMensagemBruta(m); setSeq(v => v + 1); };
  const fecharMensagem = useCallback(() => setMensagemBruta(null), []);

  function escolher(lado: x.Lado, fs: File[]) {
    setMensagemBruta(null);
    setEscolhidos(e => {
      const nomes = new Set(e[lado].map(f => f.name + f.size));
      return { ...e, [lado]: e[lado].concat(fs.filter(f => !nomes.has(f.name + f.size))) };
    });
  }
  function tirar(lado: x.Lado, i: number) {
    setEscolhidos(e => ({ ...e, [lado]: e[lado].filter((_, k) => k !== i) }));
  }

  async function importar(lado: x.Lado) {
    const fs = escolhidos[lado];
    setMensagemBruta(null);
    if (!fs.length) { setMensagem({ tom: 'erro', titulo: 'Escolha o arquivo', textos: [{ texto: lado === 'banco' ? 'Selecione os PDFs do extrato antes de importar.' : 'Selecione o razão da conta do banco antes de importar.' }] }); return; }
    setLendo(lado);
    try {
      const { lidos, arquivos } = await lerComAndamento((lado === 'banco' ? 'Extrato' : 'Razão'), lado, fs);
      await gravarLidos(lado, lidos, undefined, undefined, undefined, undefined, arquivos);
    } catch (e) {
      setMensagem({ tom: 'erro', titulo: 'A importação parou no meio', textos: [{ texto: textoDoErro(e) + '. Nada foi alterado: tente de novo.' }] });
    } finally { setLendo(null); setAndamento(null); }
  }

  /**
   * Lê os arquivos um a um, mostrando cada um no cartão do andamento. O que não serve (outro tipo, vazio, enorme) fica de fora
   * antes de ler; o que não abre (o arquivo da nuvem que não baixou, o corrompido) fica de fora com o motivo, sem parar os outros.
   */
  async function lerComAndamento(titulo: string, lado: x.Lado, fs: File[]): Promise<{ lidos: x.ArquivoLido[]; arquivos: ArquivoNoAndamento[] }> {
    const arquivos: ArquivoNoAndamento[] = fs.map(f => ({ nome: f.name, situacao: 'esperando', detalhe: '' }));
    const mostrar = () => setAndamento({ titulo, etapa: 'lendo', arquivos: [...arquivos], ocr: null });
    mostrar();
    const lidos: x.ArquivoLido[] = [];
    for (const [i, f] of fs.entries()) {
      const problema = x.problemaDoArquivoParaImportar(f.name, f.size, lado);
      let lido: x.ArquivoLido;
      if (problema) lido = { nome: f.name, lancamentos: [], erro: problema };
      else {
        arquivos[i] = { nome: f.name, situacao: 'lendo', detalhe: 'Lendo…' };
        mostrar();
        try {
          lido = await x.lerArquivo(f.name, new Uint8Array(await f.arrayBuffer()), lado);
        } catch (e) {
          lido = { nome: f.name, lancamentos: [], erro: 'Não consegui abrir o arquivo (' + textoDoErro(e) + '). Se ele está numa pasta da nuvem, baixe para o computador e tente de novo.' };
        }
      }
      arquivos[i] = resultadoDoArquivo(lido);
      mostrar();
      lidos.push(lido);
    }
    return { lidos, arquivos };
  }

  /** Importar direto (na linha do banco): escolheu os arquivos, já importa para aquele banco. */
  /** Devolve se importou (o extrato que entrou pode ir para o Drive: useDriveDaLinha.subirAoDrive). */
  /** `mesesDaBusca`: o mês da coluna ou da busca no e-mail, para o extrato sem movimento que não diz o mês. */
  /** `soOsMeses`: do extrato de vários meses, entram só os lançamentos destes (o Enviar vários meses, quando a pessoa escolhe o mês). */
  async function importarArquivos(banco: string, lado: x.Lado, fs: File[], mesesDaBusca?: string[], soOsMeses?: string[]): Promise<boolean> {
    if (!fs.length) return false;
    setMensagemBruta(null);
    setLendoLinha(banco + '|' + lado);
    const titulo = (lado === 'banco' ? 'Extrato' : 'Razão') + ' · ' + (bancos.find(b => b.id === banco)?.nome || 'banco');
    try {
      const { lidos, arquivos } = await lerComAndamento(titulo, lado, fs);
      return await gravarLidos(lado, soOsMeses ? lidos.map(l => soDosMeses(l, soOsMeses)) : lidos, banco, undefined, undefined, mesesDaBusca, arquivos);
    } catch (e) {
      setMensagem({ tom: 'erro', titulo: 'A importação parou no meio', textos: [{ texto: textoDoErro(e) + '. Nada foi alterado: tente de novo.' }] });
      return false;
    } finally { setLendoLinha(null); setAndamento(null); }
  }

  /**
   * O extrato que veio do Drive (já baixado): lê e importa para aquele banco, lembrando do arquivo de lá. `tentativa`: o
   * arquivo sem nada (sem lançamento e sem o "sem movimento") não grava nem avisa e volta 'vazio', para quem chama tentar o
   * próximo arquivo do mês (Vitor, 19/10/2026, na 450: o "MM-2026 (1).pdf" eram comprovantes e o nads dizia que trouxe).
   */
  async function importarDoDrive(banco: string, arquivo: { id: string; nome: string }, conteudo: ArrayBuffer | x.ArquivoLido, mes?: string, tentativa = false, marca?: string): Promise<boolean | 'vazio'> {
    setMensagemBruta(null);
    setLendoLinha(banco + '|banco');
    try {
    let lido = conteudo instanceof ArrayBuffer ? await x.lerArquivo(arquivo.nome, new Uint8Array(conteudo), 'banco') : conteudo;
    // o arquivo de outro banco na pasta desta conta não entra (Vitor, 12/11/2026, na 429: a InfinitePay no Santander)
    if (x.deOutroBanco(lido.bancoNoTexto, marca)) {
      const nomeDe = (id?: string) => empresas.BANCOS_CONHECIDOS.find(b => b.id === id)?.nome || id || '';
      lido = { ...lido, lancamentos: [], semMovimento: undefined, naoEExtrato: true, erro: 'É o extrato do ' + nomeDe(lido.bancoNoTexto) + ', não do ' + nomeDe(marca) + '.' };
    }
    if (tentativa && !lido.semMovimento && (lido.erro || !lido.lancamentos.length)) return 'vazio';
    return await gravarLidos('banco', [lido], banco, arquivo, undefined, mes ? [mes] : undefined);
    } catch (e) {
      setMensagem({ tom: 'erro', titulo: 'Não importei ' + arquivo.nome, textos: [{ texto: textoDoErro(e) }] });
      return false;
    } finally { setLendoLinha(null); }
  }

  /** O extrato que chegou por e-mail (08/10/2026): lê e importa para aquele banco (o arquivo não fica guardado). */
  async function importarRecebido(banco: string, nome: string, conteudo: ArrayBuffer, sozinho = false) {
    setMensagemBruta(null);
    setLendoLinha(banco + '|banco');
    try {
      const lido = await x.lerArquivo(nome, new Uint8Array(conteudo), 'banco');
      // sozinho (ao abrir a tarefa): sem pergunta — se já houver movimento nas datas, só o que é novo (nunca apaga)
      return await gravarLidos('banco', [lido], banco, undefined, sozinho ? 'novas' : undefined);
    } catch (e) {
      setMensagem({ tom: 'erro', titulo: 'Não importei ' + nome, textos: [{ texto: textoDoErro(e) }] });
      return false;
    } finally { setLendoLinha(null); }
  }

  /** O que vem depois de ler: pergunta o modo (se já houver movimento nas datas), importa e avisa. */
  /** `arquivos`: os do cartão do andamento (o resultado mostra cada um, no lugar do "ficou de fora" junto no texto). */
  async function gravarLidos(lado: x.Lado, lidos: x.ArquivoLido[], banco?: string, doDrive?: { id: string; nome: string }, modoFixo?: x.ModoImportacao, mesesDaBusca?: string[], arquivos?: ArquivoNoAndamento[]): Promise<boolean> {
    const comArquivos = arquivos && (arquivos.length > 1 || arquivos.some(a => a.situacao !== 'ok')) ? { arquivos } : {};
    // o extrato de outra conta (Vitor, 08/12/2026: os da 66 entraram na 49, no mesmo banco e na mesma agência): pergunta antes.
    // O que entra sozinho (modoFixo, do e-mail) não pergunta: fica de fora, e a pessoa importa se quiser
    const daConta = lado === 'banco' && banco ? bancos.find(b => b.id === banco) : undefined;
    const deOutra = daConta ? lidos.filter(l => l.semMovimento || (!l.erro && l.lancamentos.length)).flatMap(l => { const c = x.deOutraConta(l.contasNoTexto, daConta.conta); return c ? [{ nome: l.nome, conta: c }] : []; }) : [];
    if (daConta && deOutra.length) {
      const quais = deOutra.map(o => o.nome + ': conta ' + o.conta);
      let seguir = false;
      if (!modoFixo) {
        setAndamento(a => a && { ...a, etapa: 'perguntando' });
        seguir = !!(await modal<boolean>({
          icone: 'alert', titulo: deOutra.length === 1 ? 'Este extrato é de outra conta' : 'Estes extratos são de outra conta',
          html: quais.map(escapar).join('<br>') + '<br><br>A conta do ' + escapar(daConta.nome) + ' desta empresa é <b>' + escapar(daConta.conta || '') + '</b>. Confira se o arquivo não é de outro cliente.',
          // o Cancelar não aparece: é a resposta do ×, do Esc e do clique fora (sem ele, fechar importava)
          botoes: [{ rotulo: 'Importar mesmo assim', valor: true, variante: 'btn-outline' }, { rotulo: 'Não importar', valor: false, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false }],
        }));
      }
      if (!seguir) {
        setLendo(null);
        setMensagem({ tom: modoFixo ? 'erro' : 'info', titulo: 'Nada foi importado', textos: quais.map(q => ({ texto: q + ', e a desta empresa é ' + daConta.conta + '.' })) });
        return false;
      }
      setAndamento(a => a && { ...a, etapa: 'gravando' });
    }
    // o extrato que diz que não teve movimento ("Nenhuma movimentação encontrada"): marca o mês como sem movimento e avisa
    // (Vitor, 13/10/2026), em vez de "Nada para importar"
    const semMov = lado === 'banco' && banco ? lidos.filter(l => l.semMovimento) : [];
    // o extrato não diz o mês: vale o mês de onde ele veio (a coluna, a busca no e-mail, a pasta do Drive; Vitor, 19/10/2026)
    const doTexto = [...new Set(semMov.flatMap(l => l.semMovimento || []))].sort();
    const meses = doTexto.length ? doTexto : semMov.length ? [...new Set(mesesDaBusca || [])].sort() : [];
    if (semMov.length) {
      if (meses.length && aoSemMovimento.current) aoSemMovimento.current(banco as string, meses);
      // veio do Drive: o arquivo de lá fica para o olhinho do mês
      if (doDrive && meses.length) setSemMovDoDrive(x => ({ ...x, ...Object.fromEntries(meses.map(m => [banco + '|' + m, doDrive])) }));
      lidos = lidos.filter(l => !l.semMovimento);
      const rotulo = meses.map(m => m.slice(5) + '/' + m.slice(0, 4)).join(', ');
      if (!lidos.length) {
        setLendo(null);
        setMensagem({ tom: 'info', titulo: 'Extrato sem movimento' + (rotulo ? ': ' + rotulo : ''), textos: [{ texto: meses.length ? (meses.length === 1 ? 'O mês ficou marcado' : 'Os meses ficaram marcados') + ' como sem movimento neste banco.' : 'O extrato não diz o mês: marque o mês como sem movimento na grade.' }], ...comArquivos });
        return meses.length > 0;
      }
    }
    const falhas = lidos.filter(l => l.erro || !l.lancamentos.length);
    const bons = lidos.filter(l => !l.erro && l.lancamentos.length);
    if (!bons.length) {
      setLendo(null);
      setMensagem(arquivos ? { tom: 'erro', titulo: arquivos.length === 1 ? 'Este arquivo não entrou' : 'Nenhum arquivo entrou', textos: [], arquivos }
        : { tom: 'erro', titulo: 'Nada para importar', textos: falhas.map(f => ({ texto: f.nome + ': ' + (f.erro || 'nenhum lançamento') })) });
      return false;
    }
    // o extrato que não tem nenhum mês dentro do período da Tarefa (Vitor, 16/11/2026, na 429: os "pdf gerado - 012026" do
    // Santander eram de janeiro a junho de 2025, e entraram calados num período de 2026): pergunta antes, no envio do computador
    if (arquivos) {
      const periodo = (params.get('meses') || '').split(',').filter(m => /^\d{4}-\d{2}$/.test(m));
      const daTarefa = periodo.length ? periodo : [competenciaDeTeste];
      const mesesLidos = [...new Set(bons.flatMap(l => l.lancamentos.map(y => y.data.slice(0, 7))))].sort();
      if (mesesLidos.length && !mesesLidos.some(m => daTarefa.includes(m))) {
        const mm = (m: string) => m.slice(5) + '/' + m.slice(0, 4);
        const faixa = (ms: string[]) => (ms.length === 1 ? mm(ms[0]) : mm(ms[0]) + ' a ' + mm(ms[ms.length - 1]));
        setAndamento(a => a && { ...a, etapa: 'perguntando' });
        const seguir = await modal<boolean>({
          icone: 'alert', titulo: 'Este extrato é de outro período',
          html: (bons.length === 1 ? 'O arquivo é' : 'Os arquivos são') + ' de <b>' + faixa(mesesLidos) + '</b>, e a Tarefa está em <b>' + faixa([...daTarefa].sort()) + '</b>.<br><br>'
            + 'Confira se pegou o ano certo: o nome do arquivo pode não bater com o que está dentro dele.',
          // o Cancelar não aparece: é a resposta do ×, do Esc e do clique fora (sem ele, fechar importava)
          botoes: [{ rotulo: 'Importar mesmo assim', valor: true, variante: 'btn-outline' }, { rotulo: 'Não importar', valor: false, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false }],
        });
        if (!seguir) { setLendo(null); setMensagem({ tom: 'info', titulo: 'Nada foi importado', textos: [{ texto: 'O extrato era de ' + faixa(mesesLidos) + ', fora do período da Tarefa.' }] }); return false; }
        setAndamento(a => a && { ...a, etapa: 'gravando' });
      }
    }
    const qtdLida = bons.reduce((t, l) => t + l.lancamentos.length, 0);
    let modo: x.ModoImportacao | 'primeira' = 'primeira';
    // de um banco só: "apenas novas" e "sobrepor" olham só os arquivos daquele banco
    const doBanco = (a: x.ArquivoImportado) => !banco || x.bancoDoArquivo(a, primeiro) === banco;
    const base = banco ? { ...s.empresa, arquivos: s.empresa.arquivos.filter(doBanco) } : s.empresa;
    const existentes = x.jaTemNoPeriodo(base, lado, bons);
    if (existentes && modoFixo) modo = modoFixo;
    else if (existentes) {
      // a pergunta fica na frente: o cartão do andamento sai e volta no "guardando"
      setAndamento(a => a && { ...a, etapa: 'perguntando' });
      const escolha = await modal<x.ModoImportacao | null>({
        icone: 'upload', titulo: 'Como importar ' + NOME[lado] + '?',
        html: 'Já existem <b>' + existentes + ' lançamento(s)</b> nas datas destes arquivos; os arquivos têm <b>' + qtdLida + '</b>.<br><br>' +
          '<b>Importar apenas novas</b> — mantém o que já está guardado e só acrescenta o que ainda não existe (mesma data, valor e histórico).<br><br>' +
          '<b>Sobrepor o movimento</b> — apaga o que está guardado nessas datas e fica com o que veio nos arquivos.',
        botoes: [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }, { rotulo: 'Sobrepor o movimento', valor: 'sobrepor', variante: 'btn-danger' }, { rotulo: 'Importar apenas novas', valor: 'novas', variante: 'btn-primary' }],
      });
      if (!escolha) { setLendo(null); toast('Importação cancelada — nada foi alterado.'); return false; }
      modo = escolha;
    }
    setAndamento(a => a && { ...a, etapa: 'gravando', ocr: null });
    // importa sobre a empresa guardada agora (não a desta tela): "Todos pelo Drive" grava um mês atrás do outro
    const feito: { res?: ReturnType<typeof x.importar> } = {};
    s.aplicar(e => {
      const agora = banco ? { ...e, arquivos: e.arquivos.filter(doBanco) } : e;
      const res = x.importar(agora, lado, bons, modo, new Date(), novoId);
      feito.res = res;
      if (!banco) return res.empresa;
      const antes = new Set(agora.arquivos.map(a => a.id));
      const outros = e.arquivos.filter(a => !doBanco(a));
      return { ...res.empresa, arquivos: [...outros, ...res.empresa.arquivos.map(a => (antes.has(a.id) ? a : { ...a, banco, ...(doDrive ? { drive: doDrive } : {}) }))] };
    });
    setLendo(null);
    const res = feito.res;
    if (!res) { setMensagem({ tom: 'erro', titulo: 'A empresa ainda está carregando', textos: [{ texto: 'Espere um instante e tente de novo.' }] }); return false; }
    setEscolhidos(e => ({ ...e, [lado]: [] }));
    const textos: Mensagem['textos'] = [];
    if (res.jaExistiam) textos.push({ texto: res.jaExistiam + ' já estavam guardados e ficaram como estavam.' });
    if (res.substituidos) textos.push({ texto: res.substituidos + ' lançamento(s) que estavam guardados nessas datas foram substituídos.' });
    if (!arquivos) for (const f of falhas) textos.push({ texto: f.nome + ' ficou de fora: ' + (f.erro || 'nenhum lançamento') + '.', tom: 'aviso' });
    // o escaneado lido pelo OCR (Vitor, 13/10/2026): o reconhecimento pode errar um dígito, então pede para conferir
    const porOcr = bons.filter(l => l.ocr).map(l => l.nome);
    if (porOcr.length && !arquivos) textos.push({ texto: porOcr.join(', ') + ' era imagem e foi lido pelo OCR: confira os valores com o arquivo.', tom: 'aviso' });
    // a conferência pelo saldo (10/11/2026), em todo banco: o extrato cujo saldo impresso não fecha com os lançamentos lidos
    for (const l of bons) {
      const c = l.conferenciaPeloSaldo;
      if (!c?.naoFecham) continue;
      const p = c.exemplos[0];
      textos.push({ tom: 'aviso', texto: l.nome + ': a leitura não fecha com o saldo do banco em ' + c.naoFecham + ' de ' + c.conferidos + ' ponto(s)'
        + (p ? ' (em ' + x.dataBR(p.data) + ' o banco mostra ' + x.reaisBR(p.impresso) + ' e a soma dá ' + x.reaisBR(p.calculado) + ')' : '') + '. Confira esse arquivo.' });
    }
    const n = res.gravados;
    setMensagem({ tom: 'ok', titulo: (n === 1 ? '1 lançamento importado' : n + ' lançamentos importados') + (modo === 'sobrepor' ? ' · movimento sobreposto' : ''), textos, ...comArquivos });
    return true;
  }

  /**
   * PROTÓTIPO: importa um extrato ou razão inventado da competência (a da tarefa, quando vem na URL;
   * senão, o mês passado), pelo mesmo caminho de um arquivo de verdade. O nome do arquivo diz TESTE.
   */
  /** A empresa de teste (Personaly Company): implanta os extratos ou o razão fictícios do período, como se fossem importados. */
  async function implantarDadosDeTeste(banco: string, o: 'extratos' | demo.RazaoDeTeste) {
    const ms = (params.get('meses') || '').split(',').filter(m => /^\d{4}-\d{2}$/.test(m));
    const meses = ms.length ? ms : [competenciaDeTeste];
    const lado: x.Lado = o === 'extratos' ? 'banco' : 'sistema';
    setMensagemBruta(null);
    setLendoLinha(banco + '|' + lado);
    await gravarLidos(lado, o === 'extratos' ? demo.extratosDeTeste(meses) : demo.razaoDeTeste(meses, o), banco);
    setLendoLinha(null);
  }

  async function importarTeste(lado: x.Lado, banco?: string) {
    setMensagemBruta(null);
    setLendo(lado);
    if (banco) setLendoLinha(banco + '|' + lado);
    await gravarLidos(lado, [x.arquivoDeTeste(lado, competenciaDeTeste)], banco);
    setLendoLinha(null);
  }

  /** Os outros meses que os arquivos têm (o extrato ou o razão que o cliente mandou quebrado, de vários meses). */
  const outrosMeses = (arqs: x.ArquivoImportado[], meses: readonly string[]) =>
    [...new Set(arqs.flatMap(a => a.lancamentos.map(l => l.data.slice(0, 7))))].filter(m => !meses.includes(m)).sort();
  const rotuloMes = (m: string) => m.slice(5) + '/' + m.slice(0, 4);

  /**
   * O check verde da linha: exclui o que foi importado daquele banco e lado na competência (pergunta antes). Só o mês: o
   * arquivo de vários meses fica nos outros (Vitor, 21/10/2026: "deixa eu conseguir excluir apenas o mês que selecionei,
   * ao invés de excluir tudo"; no extrato e no razão).
   */
  async function excluirDoBanco(banco: string, lado: x.Lado, competencia = competenciaDeTeste): Promise<boolean> {
    const arqs = arquivosDe(banco, lado, competencia);
    if (!arqs.length) return true;
    const nomeBanco = bancos.find(b => b.id === banco)?.nome || 'banco';
    const ficam = outrosMeses(arqs, [competencia]);
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Excluir a importação?',
      ...(ficam.length ? { html: 'Só <b>' + rotuloMes(competencia) + '</b> sai. ' + (arqs.length === 1 ? 'O arquivo' : 'Os arquivos') + ' também ' + (arqs.length === 1 ? 'tem' : 'têm') + ' ' + ficam.map(rotuloMes).join(', ') + ', que ' + (ficam.length === 1 ? 'fica' : 'ficam') + '.' } : {}),
      botoes: [{ rotulo: 'Excluir', valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return false;
    s.aplicar(e => arqs.reduce((acc, a) => x.excluirMesesDoArquivo(acc, a.id, [competencia], new Date()), e));
    setMensagem({ tom: 'ok', titulo: 'Importação excluída', textos: [{ texto: nomeBanco + ' · ' + (lado === 'banco' ? 'extrato' : 'razão') + ' · ' + rotuloMes(competencia) }] });
    return true;
  }

  /**
   * Em Lote, "Remover todos": exclui o extrato (ou o razão) do banco em todos os meses do período, com uma pergunta só. Só
   * os meses do período: o arquivo que passa dele fica com os meses de fora (21/10/2026).
   */
  async function excluirDoPeriodo(banco: string, lado: x.Lado, meses: string[]): Promise<boolean> {
    const porId = new Map<string, x.ArquivoImportado>();
    for (const m of meses) for (const a of arquivosDe(banco, lado, m)) porId.set(a.id, a);
    const arqs = [...porId.values()];
    if (!arqs.length) return true;
    const nomeBanco = bancos.find(b => b.id === banco)?.nome || 'banco';
    const oQue = lado === 'banco' ? 'extrato' : 'razão';
    const qtd = arqs.reduce((t, a) => t + a.lancamentos.filter(l => meses.includes(l.data.slice(0, 7))).length, 0);
    const ficam = outrosMeses(arqs, meses);
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Remover todos?',
      html: 'O ' + oQue + ' do <b>' + escapar(nomeBanco) + '</b> nos ' + meses.length + ' meses: ' + arqs.length + (arqs.length === 1 ? ' arquivo' : ' arquivos') +
        ' (' + qtd + ' lançamentos). Dá para importar de novo depois.' + (ficam.length ? ' Fora do período, ' + ficam.map(rotuloMes).join(', ') + (ficam.length === 1 ? ' fica.' : ' ficam.') : ''),
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Remover todos', valor: true, variante: 'btn-danger' }],
    });
    if (!ok) return false;
    s.aplicar(e => arqs.reduce((acc, a) => x.excluirMesesDoArquivo(acc, a.id, meses, new Date()), e));
    setMensagem({ tom: 'ok', titulo: 'Importações removidas', textos: [{ texto: nomeBanco + ' · ' + oQue + ' · ' + meses.length + ' meses' }] });
    return true;
  }

  /**
   * Adicionar banco (uma conta: banco, agência e conta): vai para o Cadastro da empresa, valendo desta competência
   * em diante. Empresa sem bancos cadastrados: o cadastro começa com os que o Extrator já usava.
   */
  function adicionarBanco(marca: empresas.BancoDaEmpresa, agencia: string, conta: string) {
    const rotulo = empresas.rotuloDaConta({ agencia: agencia.trim(), conta: conta.trim() });
    if (!cad.cadastro) { setMensagem({ tom: 'erro', titulo: 'O cadastro da empresa ainda está chegando', textos: [{ texto: 'Tente de novo em instantes.' }] }); return; }
    const partida = empresas.cadastro.pontoDePartida(s.codigo, s.empresa.bancos || []);
    const r = empresas.cadastro.salvarConta(cad.cadastro, null, { marca: marca.id, agencia, conta, tipo: 'corrente', desde: competenciaDeTeste }, partida, 'Extrator', new Date());
    if (r.erro) { setMensagem({ tom: 'erro', titulo: r.erro === 'Essa conta já está cadastrada.' ? 'Essa conta já está na lista' : r.erro, textos: [{ texto: marca.nome + ' · ' + rotulo }] }); return; }
    cad.salvar(r.cadastro);
    setMensagem({ tom: 'ok', titulo: marca.nome + ' adicionado', textos: [{ texto: rotulo + ' · no Cadastro da empresa' }] });
  }

  async function excluir(id: string) {
    const a = s.empresa.arquivos.find(v => v.id === id);
    if (!a) return;
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Excluir este arquivo?',
      html: 'Os <b>' + a.lancamentos.length + ' lançamento(s)</b> de <b>' + escapar(a.nome) + '</b> saem da conferência. Dá para importar de novo depois.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
    });
    if (!ok) return;
    excluirJa(id);
  }

  /** Exclui sem perguntar (quem pediu já perguntou: a etapa da Tarefas). */
  const excluirJa = useCallback((id: string) => {
    const a = s.empresa.arquivos.find(v => v.id === id);
    if (!a) return;
    s.aplicar(e => x.excluirArquivo(e, id, new Date()));
    setMensagemBruta({ tom: 'ok', titulo: 'Arquivo excluído', textos: [{ texto: a.nome }] });
    setSeq(v => v + 1);
  }, [s]);

  const arquivos = useMemo(() => s.empresa.arquivos.slice().sort((a, b) => b.importadoEm.localeCompare(a.importadoEm)).map(a => ({
    id: a.id, lado: a.lado, nome: a.nome, qtd: a.lancamentos.length,
    periodo: x.rotuloPeriodo(x.periodo(a.lancamentos)), quando: a.importadoEm,
  })), [s.empresa]);

  return {
    caixas: CAIXAS.map(c => ({ ...c, escolhidos: escolhidos[c.lado], lendo: lendo === c.lado })),
    escolher, tirar, importar, importarTeste, excluir, excluirJa,
    // linhas de banco (a etapa da Tarefas)
    competencia: competenciaDeTeste,
    rotuloCompetencia: tarefas.rotuloCurtoCompetencia(competenciaDeTeste),
    // a partir de 01/2026 (o primeiro mês do nads)
    competencias: tarefas.competenciasRecentes(new Date(), 24).filter(c => c >= tarefas.PRIMEIRA_COMPETENCIA).map(c => ({ valor: c, rotulo: tarefas.rotuloCompetencia(c) })),
    /** O mês aberto (a grade do Em lote); trocar o período é com a Tarefa, pela ponte. */
    setCompetencia: (c: string) => setMesAberto(c),
    /**
     * A Etapa com vários meses: os meses do período (?meses=aaaa-mm,…; vazio = um mês só) e, de cada um, se
     * já está pronto (todo banco com extrato e razão do mês, ou sem movimento naquele mês).
     */
    periodo: (params.get('meses') || '').split(',').filter(m => /^\d{4}-\d{2}$/.test(m)),
    /** aberta pela etapa Cheque especial da Tarefas (a mesma página, só os bancos, com o aviso do cheque) */
    etapaCheque: params.get('etapa') === 'cheque',
    /** aberta pela Importação no Alterdata do Fiscal: só as abas das notas (Entradas, Saídas, Tomados, Prestados) */
    etapaFiscal: params.get('etapa') === 'fiscal',
    /** De cada mês do período, o que o banco já tem: extrato, razão, sem movimento. */
    mesesDoBanco: (banco: string, semMovimentoPorMes: Record<string, string[]>) =>
      (params.get('meses') || '').split(',').filter(m => /^\d{4}-\d{2}$/.test(m)).map(mes => {
        const lado = (l: x.Lado) => {
          const arqs = arquivosDe(banco, l, mes);
          return {
            qtdArquivos: arqs.length, qtdLancamentos: arqs.reduce((t, a) => t + a.lancamentos.filter(z => z.data.startsWith(mes)).length, 0),
            // o do mês (o com mais lançamentos no mês) por último, que é o que o Drive e o olhinho da célula abrem, como na linha
            // de um mês só (Vitor, 06/11/2026, na 571: o janeiro abria o PDF de fevereiro, que o OCR deixava com lançamentos de 30/01)
            lendo: lendoLinha === banco + '|' + l,
            doDrive: arqs.map(a => ({ a, n: a.lancamentos.filter(z => z.data.startsWith(mes)).length }))
              .sort((p, q) => p.n - q.n).flatMap(({ a }) => (a.drive ? [a.drive] : [])),
          };
        };
        const extrato = lado('banco');
        const razao = lado('sistema');
        return {
          mes, rotulo: tarefas.rotuloNumericoCompetencia(mes),
          // só a ponta de um PDF de antes não é o extrato do mês: a célula pede o arquivo dele — a não ser que o saldo feche com o
          // extrato do mês seguinte (30/11/2026, Vitor: "leva em consideração o saldo")
          extrato: extrato.qtdArquivos > 0 && (!x.soAPontaDoMes(arquivosDe(banco, 'banco', mes), arquivosDe(banco, 'sistema', mes), mes)
            || !!x.pontaFechadaPeloSaldo(s.empresa, banco, primeiro, mes)), razao: razao.qtdArquivos > 0, ladoExtrato: extrato, ladoRazao: razao,
          semMovimento: (semMovimentoPorMes[mes] || []).includes(banco),
          semConsolidado: x.semOConsolidadoNoMes(arquivosDe(banco, 'banco', mes), mes),
        };
      }),
    /** O mês do Bradesco só com o extrato simples, sem as aplicações (Vitor, 09/12/2026): a célula fica laranja. */
    semConsolidado: (banco: string, mes: string) => x.semOConsolidadoNoMes(arquivosDe(banco, 'banco', mes), mes),
    prontoNoMes: (competencia: string, semMovimento: string[]) => {
      const bs = x.bancosDaEmpresaNa(s.empresa, cad.cadastro, s.codigo, competencia).bancos;
      return bs.length > 0 && bs.every(b => semMovimento.includes(b.id) ||
        (arquivosDe(b.id, 'banco', competencia).length > 0 && arquivosDe(b.id, 'sistema', competencia).length > 0));
    },
    primeiro,
    /** a empresa não tem conta bancária no Cadastro (só a linha genérica "Banco"): um administrador precisa cadastrar */
    semBancosCadastrados: !!cad.cadastro && bancos.every(b => b.id === 'banco'),
    /** o Cadastro ainda não tem os bancos (vale a lista provisória, ou nenhuma): o Confirme os bancos aparece (21/10/2026) */
    bancosNaoCadastrados: !!cad.cadastro && !cad.cadastro.bancos,
    bancos: bancos.map(b => {
      const lado = (l: x.Lado) => {
        const arqs = arquivosDe(b.id, l, competenciaDeTeste);
        return {
          // só os do mês, como na grade (17/12/2026: o "10-2026.pdf" em novembro mostrava os 65 do arquivo inteiro)
          qtdArquivos: arqs.length, qtdLancamentos: arqs.reduce((t, a) => t + a.lancamentos.filter(z => z.data.startsWith(competenciaDeTeste)).length, 0), lendo: lendoLinha === b.id + '|' + l,
          /** os arquivos que vieram do Drive (para o Visualizar pedir o link temporário); o do mês (o com mais lançamentos
              na competência) por último, que é o que o "ver PDF" abre (Vitor, 09/10/2026: janeiro abria o PDF de fevereiro) */
          doDrive: arqs.map(a => ({ a, n: a.lancamentos.filter(z => z.data.startsWith(competenciaDeTeste)).length }))
            .sort((p, q) => p.n - q.n).flatMap(({ a }) => (a.drive ? [a.drive] : [])),
        };
      };
      return { ...b, marca: b.marca || b.id, numeroConta: b.conta, conta: empresas.rotuloDaConta(b), extrato: lado('banco'), razao: lado('sistema'),
        /** o extrato do mês é só a ponta de um PDF de outro mês (até este dia): o mês não fecha, a linha deixa buscar o do mês (17/12/2026) */
        ponta: x.pontaSemOExtratoDoMes(s.empresa, b.id, primeiro, competenciaDeTeste) };
    }),
    // o mesmo banco pode entrar de novo (outra conta, com outra agência/conta)
    bancosParaAdicionar: empresas.BANCOS_CONHECIDOS,
    importarArquivos, importarDoDrive, importarRecebido, excluirDoBanco, excluirDoPeriodo, adicionarBanco,
    /** a empresa de teste (Personaly Company): os botões de dados fictícios (nada vai para o banco) */
    ehEmpresaDeTeste: demo.ehEmpresaDemo(s.nome),
    implantarDadosDeTeste,
    apagarDadosDeTeste: () => demo.apagarDadosDeTeste(),
    /** os extratos que abrem a conta, vindos do Drive sem o saldo anterior (a linha do Drive completa sozinha) */
    extratosSemSaldo,
    /** os extratos do Drive lidos por um leitor mais velho: o useDriveDaLinha relê sozinho (Vitor, 14/10/2026) */
    extratosParaReler,
    /** os importados do computador lidos por um leitor mais velho: o useDriveDaLinha relê pelo PDF do mês no Drive (26/10/2026) */
    extratosParaRelerPeloDrive,
    relerExtrato: (arquivoId: string, lido: x.ArquivoLido) => s.aplicar(e => x.relerExtrato(e, arquivoId, lido, new Date())),
    /** o extrato estava ligado ao arquivo de outro mês no Drive (07/12/2026): liga ao certo */
    religarAoDrive: (arquivoId: string, drive: { id: string; nome: string }) => s.aplicar(e => x.definirDriveDoArquivo(e, arquivoId, drive, new Date())),
    /** quem marca o mês como sem movimento quando o extrato importado não teve movimento */
    aoSemMovimento: (fn: (banco: string, meses: string[]) => void) => { aoSemMovimento.current = fn; },
    gravarSaldoAnterior: (arquivoId: string, saldo: number) => s.aplicar(e => x.definirSaldoAnterior(e, arquivoId, saldo, new Date())),
    /**
     * O extrato do mês que subiu para o Drive (do computador ou do e-mail) passa a apontar para o arquivo de lá (19/10/2026):
     * os do banco no mês sem Drive e só daquele mês (o de vários meses fica como está).
     */
    ligarMesAoDrive: (banco: string, mes: string, drive: { id: string; nome: string }) => {
      // o mês sem movimento não tem extrato importado: o arquivo do Drive fica para o olhinho do "s/ mov."
      if (!arquivosDe(banco, 'banco', mes).length) { setSemMovDoDrive(m => ({ ...m, [banco + '|' + mes]: drive })); return; }
      s.aplicar(e => x.arquivosDoBanco(e, banco, primeiro, 'banco', mes)
        .filter(a => !a.drive && a.lancamentos.every(l => l.data.startsWith(mes)))
        .reduce((acc, a) => x.definirDriveDoArquivo(acc, a.id, drive, new Date()), e));
    },
    /** o arquivo do Drive do mês marcado sem movimento pelo extrato (null = não tem: marcado à mão, ou do computador) */
    /** os lançamentos importados do lado no mês (o olhinho do mês na grade, quando o arquivo não está à mão), por data */
    lancamentosImportados: (banco: string, lado: x.Lado, mes: string): x.Lancamento[] =>
      arquivosDe(banco, lado, mes).flatMap(a => a.lancamentos.filter(l => l.data.startsWith(mes))).sort((a, b) => a.data.localeCompare(b.data)),
    arquivoSemMovimento: (banco: string, mes: string): { id: string; nome: string } | null => semMovDoDrive[banco + '|' + mes] || null,
    /** a regra do Cadastro da empresa: presta serviços? (null = não informado, ou o cadastro ainda não chegou) */
    prestaServico: cad.cadastro?.prestaServico ?? null,
    perguntarServicos,
    /** o Cadastro da empresa já chegou (antes dele, prestaServico é null sem querer dizer "não informado") */
    cadastroCarregado: !!cad.cadastro,
    /** o código contábil da conta do banco no Cadastro (Contas bancárias); '' = não informado */
    // sem a conta no banco do Cadastro e a empresa com um banco só: a conta do banco das contas padrão (17/11/2026, na 292: o
    // Sicoob sem a conta, e a 10503 "Banco Sicoob - 01" nas contas padrão)
    contaContabilDe: (banco: string) => cad.cadastro?.bancos?.find(c => c.id === banco)?.contaContabil
      || ((cad.cadastro?.bancos || []).length === 1 ? cad.cadastro?.contasPadrao?.contas?.banco || '' : ''),
    /** os pedidos de documentos feitos ao cliente (o histórico do Pedir extratos) */
    pedidos: s.empresa.pedidos || [],
    /** o extrato do banco naquela competência já foi importado? (qualquer competência, não só a da tela) */
    extratoImportado: (banco: string, competencia: string) => arquivosDe(banco, 'banco', competencia).length > 0,
    registrarPedido: (reg: x.PedidoRegistrado) => { s.aplicar(e => x.registrarPedido(e, reg)); },
    /** o extrato da conta na competência, com o saldo acumulado (a setinha da linha) */
    movimentoDe: (banco: string) => {
      let m = movimentos.get(banco);
      if (!m) { m = x.movimentoDoExtrato(s.empresa, banco, primeiro, competenciaDeTeste); movimentos.set(banco, m); }
      return m;
    },
    marcarLendo: (banco: string | null) => setLendoLinha(banco ? banco + '|banco' : null),
    // o aviso de depois (o "Mandado para o Drive") entra no cartão do resultado que está na tela, em vez de tomar o lugar dele
    // (16/11/2026: o "ficou de fora" sumia na hora, coberto pelo aviso do Drive)
    avisar: (titulo: string) => { setMensagemBruta(m => (m && m.tom !== 'info' ? { ...m, textos: [...m.textos, { texto: titulo }] } : { tom: 'info', titulo, textos: [] })); setSeq(v => v + 1); },
    avisarErro: (titulo: string, texto: string) => { setMensagemBruta(m => (m && m.tom !== 'info' ? { ...m, textos: [...m.textos, { texto: titulo + ': ' + texto, tom: 'aviso' }] } : { tom: 'erro', titulo, textos: [{ texto }] })); setSeq(v => v + 1); },
    ocupado: lendo !== null,
    mensagem, seqMensagem, fecharMensagem,
    /** o cartão do andamento da importação (null = nada importando) */
    andamento,
    arquivos,
  };
}

function escapar(t: string): string {
  return t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
}
