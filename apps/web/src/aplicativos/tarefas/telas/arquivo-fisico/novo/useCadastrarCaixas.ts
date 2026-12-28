// O cadastro de uma ou muitas caixas (23/12/2026): em cima o que vale para todas, um campo que vira linhas, e um botão que
// grava. Nada vai ao banco antes dele; o que grava sai da janela, o que falha fica com o motivo. As contas são do core (lote.ts).
import { arquivoFisico as af, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { LIMITE_DO_LOTE } from '../../../dados/arquivoFisicoLote';
import type { ArquivoNovo, EmpresaDoCadastro } from './useArquivoNovo';

const dataBr = (iso: string) => iso.split('-').reverse().join('/');
const dataIso = (texto: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
const anoDeHoje = () => Number(formatos.diaEmBrasilia().slice(0, 4));
const semDuplicar = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/** "Com os envelopes até outubro, arquivadas em 18/11/2026.": o que vale sem precisar mexer. */
function fraseDoQueVai(c: af.CabecalhoDoLote): string {
  // sem o ano ainda não há como dizer qual é o mês passado
  const n = c.ano != null ? af.competenciasDoLote(c.envelopes, c.ano, new Date()).length : c.envelopes === 'ano-inteiro' ? 12 : c.envelopes === 'nenhum' ? 0 : -1;
  const envelopes = n === 0 ? 'Sem envelopes' : n === 12 ? 'Com os envelopes de janeiro a dezembro' : n < 0 ? 'Com os envelopes até o mês passado'
    : 'Com os envelopes ' + (n === 1 ? 'de janeiro' : 'até ' + formatos.MES[n]);
  return envelopes + (c.arquivadaEm ? ', arquivadas em ' + dataBr(c.arquivadaEm) : ', sem data de arquivamento válida') + '.';
}

/** O código da caixa nova que foi mandada gravar por esta linha; null na que só muda de lugar. */
function numeroMandado(lote: af.LoteMontado, chave: string): number | null {
  const item = lote.itens.find(i => i.chave === chave);
  return item?.tipo === 'criar' ? Number(item.rascunho.numero) : null;
}

const NADA_FEITO = { novas: [] as readonly string[], movidas: [] as readonly string[] };

function cabecalhoInicial(vm: ArquivoNovo, lugar: af.Lugar | null, empresa: EmpresaDoCadastro | null): af.CabecalhoDoLote {
  const agora = new Date();
  const c = af.cabecalhoDoLote(vm.caixas, lugar, agora);
  return empresa ? { ...c, ano: empresa.ano, departamento: empresa.departamento, envelopes: af.envelopesSugeridos(empresa.ano, agora) } : c;
}

/** A empresa que veio de "Outra caixa desta empresa" (já há caixa do ano: é outra) ou da busca que não achou caixa. */
function linhaInicial(vm: ArquivoNovo, empresa: EmpresaDoCadastro | null): af.LinhaDigitada[] {
  if (!empresa) return [];
  const e = vm.empresas.find(x => x.codigo === empresa.codigo) || { codigo: empresa.codigo, nome: '', regime: '' };
  const jaTem = vm.caixas.some(c => c.codigo === empresa.codigo && c.ano === empresa.ano && c.departamento === empresa.departamento && !af.saiuDoEscritorio(c));
  return [{ ...af.linhaDaEmpresa(e, '', 'l0'), outraCaixa: jaTem }];
}

export function useCadastrarCaixas(vm: ArquivoNovo, lugar: af.Lugar | null, empresa: EmpresaDoCadastro | null) {
  const { modal, toast } = useRetorno();
  const [cabecalho, setCabecalho] = useState(() => cabecalhoInicial(vm, lugar, empresa));
  const [anoTexto, setAnoTexto] = useState(() => String(cabecalho.ano ?? ''));
  const [dataTexto, setDataTexto] = useState(() => dataBr(cabecalho.arquivadaEm));
  // o que a pessoa escolheu à mão não muda mais sozinho
  const [anoManual, setAnoManual] = useState(!!empresa);
  const [envelopesManual, setEnvelopesManual] = useState(false);
  const [digitadas, setDigitadas] = useState(() => linhaInicial(vm, empresa));
  const [texto, setTexto] = useState('');
  const [avisos, setAvisos] = useState<readonly string[]>([]);
  const [escolhida, setEscolhida] = useState(-1);
  const [fechadas, setFechadas] = useState(false);
  const [maisCampos, setMaisCampos] = useState('');
  const [falhas, setFalhas] = useState<Readonly<Record<string, string>>>({});
  const [feitas, setFeitas] = useState(NADA_FEITO);
  /** o lote que está gravando: a lista de caixas muda no meio, e as linhas não podem mudar junto */
  const [gravando, setGravando] = useState<af.LoteMontado | null>(null);
  const [mexeu, setMexeu] = useState(false);
  /** os campos de Envelopes e Data abertos (senão, uma frase) */
  const [mudandoEnvelopes, setMudandoEnvelopes] = useState(false);
  /** a linha do "copiar do ano passado": null fechada; senão, o rótulo da fileira escolhida ('' = todas) */
  const [copiarDe, setCopiarDe] = useState<string | null>(null);
  const chaves = useRef(0);
  const proximaChave = () => 'l' + ++chaves.current;
  const perguntando = useRef(false);

  const montado = useMemo(() => af.montarLote(cabecalho, digitadas, vm.caixas, vm.empresas, new Date()), [cabecalho, digitadas, vm.caixas, vm.empresas]);
  const lote = gravando ?? montado;
  const textoCalmo = useDeferredValue(texto);
  const sugestoes = useMemo(() => (textoCalmo.trim() ? af.sugestoesDoLote(textoCalmo, vm.empresas) : []), [textoCalmo, vm.empresas]);
  const sugestoesAVista = !fechadas && texto.trim() && !gravando ? sugestoes : [];
  // a que falhou conta sempre, mesmo que agora case com uma caixa que está aqui: ela não foi gravada
  const pendentes = lote.linhas.filter(l => l.situacao !== 'ja-esta' || falhas[l.chave]).length;

  const mudarCabecalho = (campos: Partial<af.CabecalhoDoLote>) => { setMexeu(true); setCabecalho(c => ({ ...c, ...campos })); };
  /** o ano novo leva junto os envelopes sugeridos dele */
  const comAno = (c: af.CabecalhoDoLote, ano: number | null): af.CabecalhoDoLote => ({ ...c, ano, envelopes: envelopesManual || ano == null ? c.envelopes : af.envelopesSugeridos(ano, new Date()) });
  const incluir = (linhas: readonly af.LinhaDigitada[]) => { if (linhas.length) { setMexeu(true); setDigitadas(ds => [...ds, ...linhas]); } };

  function ler(escrito: string) {
    const r = af.lerEntradaDoLote(escrito, vm.empresas, anoDeHoje(), proximaChave);
    incluir(r.linhas);
    if (r.varias.length) {
      setAvisos(['Mais de uma empresa com esse nome: escolha na lista ou digite o código.']);
      setTexto(escrito.trim()); setFechadas(false);
      return;
    }
    // o que não entrou volta ao campo, para corrigir (com o ano que foi digitado); os códigos que não existem, num aviso só
    setTexto(r.paraCorrigir);
    setAvisos([r.avisoDosRecusados, ...r.outrosAvisos].filter(Boolean));
    setEscolhida(-1); setFechadas(true);
  }

  // copiar do ano passado: as empresas que tinham caixa no ano de antes do escolhido
  const anoNovo = cabecalho.ano != null && cabecalho.ano > 1950 && cabecalho.ano <= anoDeHoje() + 1 ? cabecalho.ano : null;
  const copia = (() => {
    if (copiarDe == null || anoNovo == null) return null;
    const ano = anoNovo - 1, departamento = cabecalho.departamento;
    const lugares = af.lugaresDoAno(vm.caixas, ano, departamento);
    // a fileira que deixou de ter caixa (trocou o ano ou o departamento) volta para todas
    const escolhido = lugares.find(l => l.lugar && l.rotulo === copiarDe) ?? lugares[0];
    const r = af.empresasDoAno(vm.caixas, { ano, departamento, lugar: escolhido.lugar, anoNovo });
    // as que já estão na lista não entram de novo: o botão só conta o que o clique vai mesmo trazer
    const ja = new Set(digitadas.filter(d => (d.ano ?? cabecalho.ano) === anoNovo).map(d => d.codigo));
    const codigos = r.codigos.filter(c => !ja.has(c));
    const n = codigos.length, naLista = r.codigos.length - n;
    return {
      ano, lugares, escolhido: escolhido.rotulo, codigos,
      rotuloDoBotao: af.rotuloDeCopiar(n),
      aviso: [r.aviso, naLista ? (naLista === 1 ? '1 já está na lista.' : naLista + ' já estão na lista.') : ''].filter(Boolean).join(' '),
    };
  })();
  const falharam = Object.keys(falhas).length;
  /** a linha mudou ou saiu: o motivo de não ter gravado não vale mais */
  const esquecerFalha = (chave: string) => setFalhas(f => Object.fromEntries(Object.entries(f).filter(([k]) => k !== chave)));

  return {
    cabecalho, anoTexto, dataTexto, lote, falhas, gravando: !!gravando,
    /** as linhas, a última digitada em cima (perto do campo) */
    linhas: useMemo(() => [...lote.linhas].reverse(), [lote]),
    fraseDoQueVai: fraseDoQueVai(cabecalho),
    mudandoEnvelopes,
    mudarOsEnvelopes() { setMudandoEnvelopes(true); },

    // copiar do ano passado
    /** o ano de onde se copia, o de antes do escolhido; null sem um ano que valha */
    anoDaCopia: anoNovo == null ? null : anoNovo - 1,
    copia,
    abrirCopia() { setCopiarDe(d => (d == null ? '' : null)); },
    copiarDeOnde(rotulo: string) { setCopiarDe(rotulo); },
    copiar() {
      if (!copia) return;
      incluir(af.lerEntradaDoLote(copia.codigos.join(', '), vm.empresas, anoDeHoje(), proximaChave).linhas);
      setCopiarDe(null);
    },
    mudarLugar(l: Partial<af.Lugar>) {
      const novo = { ...cabecalho, ...l };
      const { prateleira, fileira } = novo;
      setMexeu(true);
      if (anoManual || digitadas.length || prateleira == null || fileira == null) { setCabecalho(novo); return; }
      // ainda sem linhas: o ano acompanha a fileira escolhida
      const ano = af.anoSugerido(vm.caixas, { prateleira, fileira }, anoDeHoje());
      setCabecalho(comAno(novo, ano)); setAnoTexto(String(ano));
    },
    mudarAno(escrito: string) {
      const t = escrito.replace(/\D/g, '').slice(0, 4);
      setAnoTexto(t); setAnoManual(true); setMexeu(true);
      setCabecalho(c => comAno(c, t.length === 4 ? Number(t) : null));
    },
    mudarDepartamento(departamento: af.Departamento) { mudarCabecalho({ departamento }); },
    mudarData(t: string) { setDataTexto(t); mudarCabecalho({ arquivadaEm: dataIso(t) }); },
    mudarEnvelopes(envelopes: af.EnvelopesDoLote) { setEnvelopesManual(true); mudarCabecalho({ envelopes }); },

    // o campo
    texto, avisos,
    sugestoes: sugestoesAVista,
    escolhida: escolhida < sugestoesAVista.length ? escolhida : -1,
    mudarTexto(t: string) { setTexto(t); setAvisos([]); setEscolhida(-1); setFechadas(false); setMexeu(true); },
    andarNasSugestoes(passo: 1 | -1) {
      const n = sugestoesAVista.length;
      if (n) setEscolhida(i => (i + passo < -1 ? n - 1 : i + passo >= n ? -1 : i + passo));
    },
    fecharSugestoes() { setFechadas(true); setEscolhida(-1); },
    escolher(e: af.EmpresaDoArquivo) { incluir([af.linhaDaEmpresa(e, texto, proximaChave())]); setTexto(''); setAvisos([]); setEscolhida(-1); },
    enter() {
      const e = sugestoesAVista[escolhida];
      if (e) { incluir([af.linhaDaEmpresa(e, texto, proximaChave())]); setTexto(''); setAvisos([]); setEscolhida(-1); }
      else if (texto.trim()) ler(texto);
    },
    /** o colado com várias linhas ou separadores entra direto (o campo juntaria as linhas); true quando entrou */
    colar(colado: string): boolean {
      if (!/[\n\r,;]/.test(colado.trim())) return false;
      ler(texto.trim() ? texto + '\n' + colado : colado);
      return true;
    },

    // as linhas
    maisCampos,
    abrirMaisCampos(chave: string) { setMaisCampos(c => (c === chave ? '' : chave)); },
    mudarLinha(chave: string, campos: Partial<af.LinhaDigitada>) {
      setMexeu(true);
      setDigitadas(ds => ds.map(d => (d.chave === chave ? { ...d, ...campos } : d)));
      esquecerFalha(chave);
    },
    remover(chave: string) { setMexeu(true); setDigitadas(ds => ds.filter(d => d.chave !== chave)); esquecerFalha(chave); },

    // gravar
    aviso: lote.itens.length > LIMITE_DO_LOTE ? 'Dá para gravar até ' + LIMITE_DO_LOTE + ' de uma vez: remova ' + (lote.itens.length - LIMITE_DO_LOTE) + ' da lista.'
      : digitadas.length && lote.problemaDoCabecalho ? lote.problemaDoCabecalho
        : falharam ? (falharam === 1 ? '1 não gravou: o motivo está na linha dela.' : falharam + ' não gravaram: o motivo está na linha de cada uma.')
          : lote.itens.length && lote.problemas ? (lote.problemas === 1 ? 'A linha com problema fica na lista.' : 'As ' + lote.problemas + ' linhas com problema ficam na lista.') : '',
    podeGravar: lote.podeGravar && lote.itens.length <= LIMITE_DO_LOTE && !vm.ocupado && !gravando,
    async gravar() {
      if (gravando || vm.ocupado || !montado.podeGravar) return;
      setGravando(montado); setFalhas({}); setMaisCampos('');
      const r = await vm.lote.cadastrar(montado.itens);
      if (!r.problema) {
        const tipo = new Map(montado.itens.map(i => [i.chave, i.tipo]));
        const deu = r.itens.filter(i => i.feito);
        const daVez = (qual: af.ItemDoLote['tipo']) => deu.filter(i => tipo.get(i.chave) === qual).map(i => i.caixa);
        // as que já estavam aqui não têm o que gravar: saem junto
        const saem = new Set([...deu.map(i => i.chave), ...montado.linhas.filter(l => l.situacao === 'ja-esta').map(l => l.chave)]);
        // a nova que falhou fica com o código que ia ter: se a 002 gravou e a 001 não, repetir grava a 001. Com o código já
        // tomado por outra pessoa, continua automático
        const numeros = new Map(r.itens.filter(i => !i.feito && !/já existe/i.test(i.motivo)).map(i => [i.chave, numeroMandado(montado, i.chave)]));
        setDigitadas(ds => ds.filter(d => !saem.has(d.chave)).map(d => ({ ...d, numero: numeros.get(d.chave) ?? d.numero })));
        setFalhas(Object.fromEntries(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo])));
        setFeitas(f => ({ novas: semDuplicar(f.novas, daVez('criar')), movidas: semDuplicar(f.movidas, daVez('mover')) }));
      }
      setGravando(null);
    },

    // depois de gravar
    novas: feitas.novas.length, movidas: feitas.movidas.length,
    /** terminou esta fileira: nada pendente na lista e alguma coisa gravada */
    terminou: !gravando && !pendentes && feitas.novas.length + feitas.movidas.length > 0,
    /** as etiquetas do que foi gravado: as novas e as que mudaram de lugar (a colada nelas diz o lugar antigo) */
    paraImprimir: useMemo(() => {
      const porId = new Map(vm.caixas.map(c => [c.id, c]));
      return semDuplicar(feitas.novas, feitas.movidas).flatMap(id => porId.get(id) || []);
    }, [feitas, vm.caixas]),
    temLugar: cabecalho.prateleira != null && cabecalho.fileira != null,
    proximaFileira() {
      const c = af.proximaFileiraDoLote(cabecalho, vm.caixas, new Date());
      setCabecalho(c); setAnoTexto(String(c.ano ?? '')); setAnoManual(false);
      setDigitadas([]); setFeitas(NADA_FEITO); setFalhas({}); setAvisos([]); setCopiarDe(null);
      // o que está escrito no campo ainda não entrou na lista: fica, e fechar pergunta por ele
      setMexeu(!!texto.trim());
    },
    async fechar() {
      if (gravando) { toast('Espere terminar a gravação.'); return; }
      if (perguntando.current) return;
      if (mexeu && (pendentes || texto.trim())) {
        perguntando.current = true;
        const sim = await modal<boolean>({
          icone: 'alert', titulo: 'Descartar as mudanças?', texto: pendentes ? (pendentes === 1 ? 'A caixa da lista não foi gravada.' : 'As ' + pendentes + ' caixas da lista não foram gravadas.') : 'O que você escreveu não entrou na lista.',
          botoes: [{ rotulo: 'Continuar editando', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-danger' }],
        });
        perguntando.current = false;
        if (!sim) return;
      }
      vm.fecharJanela();
    },
  };
}
