// ViewModel do "Bipar notas" do LCDPR (07/12/2026: "o cliente nao envia extrato bancario, mais ele manda escrito nas notas
// fiscais qual a data e banco"). Com a nota de papel na mão: a câmera do celular (Chrome no Android) lê o código de barras,
// ou a pessoa digita o número (no computador, o leitor USB também serve: ele digita os 44 números). O nads acha a nota já
// puxada do SIEG e a pessoa marca o banco e o dia; os da nota anterior já vêm. Gravou, volta para a câmera.
// Em pilha ("isso nao vai dar um trabalho cavalar? ja que sao mais de 1000 notas num ano"): o banco e o dia uma vez só, e
// cada nota lida grava sozinha. Para e pergunta só quando há o que conferir: a nota já marcada, o pagamento antes da data
// da nota, ou a primeira de um mês que já foi para a planilha.
import { formatos, lcdpr } from '@nads/core';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { leCodigoPelaCamera, useLeitorDeCodigo } from '../../../../../comum/leitorDeCodigo';
import { useLcdpr } from '../../../dados/repo';
import { hojeIso } from './useFolhaDoLcdpr';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { lembrarContasDe, useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** o código de barras da DANFE e o QR da NFC-e */
const FORMATOS = ['code_128', 'qr_code'];
/** quantos meses para trás o número digitado procura (além dos abertos) */
const MESES_DA_BUSCA = 6;

const mesDe = (l: lcdpr.Lancamento) => lcdpr.mesDoId(l.id);

/** parada: a janela está na folha, e a câmera não lê; semCamera: quem usa não tem câmera (o "Conferir papéis", com o PDF) */
export function useBiparNotas(video: RefObject<HTMLVideoElement | null>, parada = false, semCamera = false) {
  const s = useSessaoDoLcdpr();
  const repo = useLcdpr();
  const r = useRegrasDoLcdpr();
  const [digitado, setDigitado] = useState('');
  const [busca, setBusca] = useState<{ chave: string } | { numero: string } | { id: number } | null>(null);
  const [status, setStatus] = useState('');
  const [anterior, setAnterior] = useState<lcdpr.PagamentoDaNota | null>(null);
  const [feitas, setFeitas] = useState<lcdpr.Lancamento[]>([]);
  /** os meses que já tinham ido para a planilha quando esta janela mexeu neles (o aviso continua nas próximas notas) */
  const [baixados, setBaixados] = useState<readonly string[]>([]);
  const ultima = useRef('');
  /** as chaves gravadas nesta janela: passar de novo na frente da câmera não abre */
  const gravadas = useRef(new Set<string>());
  /** a pilha: o pagamento de todas as notas lidas daqui em diante, e quantas já foram */
  const [pilha, setPilha] = useState<(lcdpr.PagamentoDaNota & { quantas: number }) | null>(null);
  const [montando, setMontando] = useState(false);
  /** a nota que a pilha não conseguiu gravar, e por quê */
  const [falhou, setFalhou] = useState<{ id: number; erro: string } | null>(null);
  const gravandoSozinha = useRef(0);
  const [emGravacao, setEmGravacao] = useState<lcdpr.Lancamento | null>(null);
  const temCamera = !semCamera && leCodigoPelaCamera();
  const empresa = s.empresa;
  const mes = (c: string) => (empresa != null && c ? repo.mes(empresa, c) : null);
  const deBusca = [...new Set([...s.meses, ...lcdpr.mesesAte(hojeIso().slice(0, 7), MESES_DA_BUSCA)])];

  // ---------- a nota procurada ----------
  let carregando = false, erro = '', achados: lcdpr.Lancamento[] = [];
  const em = (cs: readonly string[]) => cs.flatMap(c => {
    const m = mes(c);
    if (m && !m.carregado && !m.erro) carregando = true;
    if (m?.erro) erro = m.erro;
    return m?.mes.lancamentos || [];
  });
  if (busca && 'id' in busca) achados = em([lcdpr.mesDoId(busca.id)]).filter(l => l.id === busca.id);
  else if (busca && 'numero' in busca) achados = lcdpr.lancamentosDoNumero(busca.numero, em(deBusca));
  else if (busca) {
    const emissao = lcdpr.partesDaChave(busca.chave).mes;
    const doMes = em([emissao]);
    const noMes = mes(emissao);
    const foi = noMes ? lcdpr.mesParaOndeFoi(busca.chave, noMes.mes) : '';
    const l = lcdpr.lancamentoDaChave(busca.chave, [...doMes, ...(foi ? em([foi]) : [])]) || lcdpr.lancamentoDaChave(busca.chave, em(s.meses));
    achados = l ? [l] : [];
  }
  // enquanto grava, fica a nota como estava: o banco avisa a mudança antes de a gravação terminar, e ela piscaria "já marcada"
  const nota = emGravacao || (achados.length === 1 && !carregando ? achados[0] : null);
  const naoAchou = (() => {
    if (!busca || emGravacao || carregando || achados.length) return '';
    if (erro) return erro;
    if ('id' in busca) return 'Essa nota mudou de lugar. Procure de novo.';
    if ('numero' in busca) return 'Não achei a nota ' + busca.numero + ' nos últimos ' + MESES_DA_BUSCA + ' meses nem nos meses abertos.';
    const p = lcdpr.partesDaChave(busca.chave);
    return 'A nota ' + p.numero + ' é de ' + formatos.rot(p.mes) + ' e não está no LCDPR. Feche, abra ' + formatos.rot(p.mes) + ' no botão dos meses e toque em Puxar do SIEG.';
  })();

  const procurar = (texto: string) => {
    const chave = lcdpr.chaveDaNota(texto);
    setStatus('');
    if (chave) { ultima.current = chave; setBusca({ chave }); return; }
    if (lcdpr.soDigitos(texto).length > 9) { setBusca(null); setStatus('Esse código não é a chave de uma nota. Digite o número da nota ou as 44 posições da chave.'); return; }
    if (lcdpr.soDigitos(texto)) setBusca({ numero: texto.trim() });
  };

  const camera = useLeitorDeCodigo(video, {
    ligado: temCamera, ativo: !busca && !montando && !parada, formatos: FORMATOS,
    achou(codigos) {
      const chave = codigos.map(lcdpr.chaveDaNota).find(Boolean);
      if (!chave) { setStatus('Li um código, mas não é o da nota. Aponte para o código de barras comprido da DANFE.'); return; }
      // a nota que acabou de ser gravada (ou pulada) ainda está na frente da câmera
      if (chave === ultima.current || gravadas.current.has(chave)) { setStatus('Essa já foi. Pode pôr a próxima.'); return; }
      try { navigator.vibrate?.(80); } catch { /* sem vibrar */ }
      procurar(chave);
    },
  });

  const contas = lcdpr.contasDePagamento(r.config);
  const nomeDaConta = (c: string) => contas.find(x => x.codigo === c)?.nome || c;
  const linha = (l: lcdpr.Lancamento) => ({
    id: l.id, fornecedor: l.fornecedor || 'Sem fornecedor', documento: l.documento, valor: formatos.reais(Number(l.valor) || 0), daNota: lcdpr.dataBr(lcdpr.dataDaNota(l)),
    pago: l.emissao ? lcdpr.dataBr(l.data) + ' · ' + nomeDaConta(l.contaCred) : '',
  });

  const baixado = (c: string) => !!mes(c)?.mes.baixadaEm;

  /** grava o pagamento; devolve o problema ('' = gravou) */
  async function gravar(l: lcdpr.Lancamento, p: lcdpr.PagamentoDaNota): Promise<string> {
    if (empresa == null) return 'Escolha a empresa.';
    const estavam = [mesDe(l), p.data.slice(0, 7)].filter(baixado);
    setEmGravacao(l);
    try {
      // o valor corrigido na janela vai junto (30/12/2026: ficava o da nota); a pilha não manda valor
      const novo = await repo.pagar(empresa, l.id, { data: p.data, conta: p.conta, ...(p.valor != null ? { valor: p.valor } : {}) });
      if (busca && 'chave' in busca) gravadas.current.add(busca.chave);
      if (novo.chave) gravadas.current.add(novo.chave);
      setBaixados(x => [...new Set([...x, ...estavam])]);
      // a conta lembrada do fornecedor é só uma ajuda para a próxima nota: se não gravar, o pagamento continua valendo
      lembrarContasDe([novo], r.atual().config.contaCredoraPadrao).catch(() => undefined);
      setFeitas(x => [novo, ...x.filter(y => y.id !== l.id && y.id !== novo.id)]);
      // o banco do combustível não passa para a próxima nota
      setAnterior(x => ({ data: p.data, conta: lcdpr.ehCombustivel(l) ? x?.conta || '' : p.conta }));
      if (!l.emissao) setPilha(x => x && { ...x, quantas: x.quantas + 1 });
      setStatus('Salvo. Pode pôr a próxima nota.');
      setBusca(null);
      return '';
    } catch (e) { return e instanceof Error ? e.message : String(e); } finally { setEmGravacao(null); }
  }

  // na pilha, a nota sem nada para conferir grava sozinha
  const sozinha = !!pilha && !!nota && !nota.emissao && falhou?.id !== nota.id && pilha.data >= nota.data
    && ![mesDe(nota), pilha.data.slice(0, 7)].some(c => baixado(c) && !baixados.includes(c));
  const paraConferir = !!pilha && !!nota && !sozinha;
  useEffect(() => {
    if (!sozinha || !nota || !pilha || gravandoSozinha.current === nota.id) return;
    const id = nota.id;
    gravandoSozinha.current = id;
    void gravar(nota, pilha).then(erro => { if (erro) setFalhou({ id, erro }); gravandoSozinha.current = 0; });
  });
  // a pessoa está olhando para as notas: a que precisa dela vibra diferente
  useEffect(() => { if (paraConferir) try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibrar */ } }, [paraConferir]);

  return {
    temCamera, camera,
    /** o que dizer embaixo da câmera */
    status: camera.erro || status || (temCamera ? (camera.aberta ? 'Aponte para o código de barras da nota.' : 'Abrindo a câmera…') : ''),
    digitado, setDigitado,
    procurarDigitado() { procurar(digitado); setDigitado(''); },
    procurando: !!busca && carregando,
    naoAchou,
    /** mais de uma nota com o número */
    escolher: !carregando && achados.length > 1 ? achados.map(linha) : [],
    abrir: (id: number) => setBusca({ id }),
    pular() { setStatus(''); setBusca(null); },
    /** a nota não estava no nads: pode ler a mesma outra vez */
    lerOutra() { ultima.current = ''; setStatus(''); setBusca(null); },
    feitas: feitas.map(linha),
    /** a nota para marcar (a que a pilha grava sozinha não abre) */
    nota: nota && !sozinha ? { lancamento: nota, ...linha(nota) } : null,
    gravandoSozinha: sozinha,
    erroDaPilha: nota && falhou?.id === nota.id ? falhou.erro : '',
    /** a pilha andando */
    pilha: pilha && { banco: nomeDaConta(pilha.conta), dia: lcdpr.dataBr(pilha.data), quantas: pilha.quantas },
    montando,
    montarPilha: () => setMontando(true),
    desistirDaPilha: () => setMontando(false),
    comecarPilha(p: lcdpr.PagamentoDaNota) { setPilha({ ...p, quantas: 0 }); setMontando(false); setStatus(''); },
    acabarPilha() { setPilha(null); setStatus(''); },
    anterior: pilha || anterior,
    /** o banco que já vem marcado: o da pilha; o de costume (o combustível, no Banco do Brasil); o da nota anterior */
    bancoPara: (l: lcdpr.Lancamento) => pilha?.conta || lcdpr.contaDeCostume(l, r.config) || anterior?.conta || '',
    baixado: (c: string) => baixados.includes(c) || baixado(c),
    contas: contas.map(c => ({ codigo: c.codigo, nome: c.nome, marca: lcdpr.marcaDaConta(c.nome) })),
    padrao: r.config.config.contaCredoraPadrao,
    gravar,
  };
}
export type VmDeBipar = ReturnType<typeof useBiparNotas>;

/** O banco e o dia da pilha. */
export function usePilha(vm: VmDeBipar) {
  const [conta, setConta] = useState('');
  const [texto, setTexto] = useState('');
  const data = lcdpr.dataDoPagamento(texto, '', hojeIso());
  const completo = lcdpr.soDigitos(texto).length >= 4;
  return {
    conta, setConta, texto, setTexto,
    pronto: !!data && !!conta,
    dica: data ? lcdpr.dataBr(data) : completo ? 'Essa data não existe ou ainda não chegou.' : 'Só o dia e o mês: 0512 é 05/12.',
    atencao: !data && completo,
    comecar() { if (data && conta) vm.comecarPilha({ data, conta }); },
  };
}

/** O banco e o dia escritos à mão no papel (o Claude do PC, no "Conferir papéis"): a conta e a data ISO ('' = não tem). */
export interface EscritoAMao { conta: string; data: string }

/** 'R$ 11.697,00' ou '11697,5' -> 11697.5; NaN quando não é um valor */
export function valorDoTexto(t: string): number {
  const s = t.replace(/R\$|\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return NaN;
  return Number(s.replace(/\./g, '').replace(',', '.'));
}

/**
 * A nota achada: o banco e o dia (os da nota anterior já vêm; na já marcada, os dela). diaSugerido: o vencimento do boleto
 * que veio junto no papel (o "Conferir papéis"), quando o papel não diz o dia. aMao: o banco e o dia escritos à mão, que
 * valem mais que tudo; como chegam alguns segundos depois, preenchem o que a pessoa ainda não mexeu.
 */
export function useNotaParaPagar(vm: VmDeBipar, l: lcdpr.Lancamento, diaSugerido = '', aMao?: EscritoAMao) {
  const [conta, setContaBruto] = useState(() => (l.emissao ? l.contaCred : aMao?.conta || vm.bancoPara(l) || (l.contaCred !== vm.padrao ? l.contaCred : '')));
  const [texto, setTextoBruto] = useState(() => lcdpr.dataBr(l.emissao ? l.data : aMao?.data || diaSugerido || vm.anterior?.data || ''));
  const mexeu = useRef({ conta: false, texto: false });
  const setConta = (c: string) => { mexeu.current.conta = true; setContaBruto(c); };
  const setTexto = (t: string) => { mexeu.current.texto = true; setTextoBruto(t); };
  useEffect(() => {
    if (l.emissao) return;
    if (aMao?.conta && !mexeu.current.conta) setContaBruto(aMao.conta);
    if (aMao?.data && !mexeu.current.texto) setTextoBruto(lcdpr.dataBr(aMao.data));
  }, [aMao?.conta, aMao?.data, l.emissao]);
  // o valor da nota, corrigível (16/12/2026): vem da nota e, se estiver errado, a pessoa muda aqui
  const [valorTexto, setValorTexto] = useState(() => (Number(l.valor) || 0).toFixed(2).replace('.', ','));
  const valor = valorDoTexto(valorTexto);
  const valorOk = Number.isFinite(valor) && valor > 0;
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState(vm.erroDaPilha);
  const emissao = lcdpr.dataDaNota(l);
  const data = lcdpr.dataDoPagamento(texto, emissao, hojeIso());
  const completo = lcdpr.soDigitos(texto).length >= 4;
  const antesDaNota = !!data && !!emissao && data < emissao;
  const para = data.slice(0, 7), de = mesDe(l);
  const jaBaixados = data ? [...new Set([de, para])].filter(vm.baixado) : [];
  return {
    conta, setConta, texto, setTexto, gravando, erro,
    valorTexto, setValorTexto, valorOk,
    /** o valor mudou em relação ao da nota (o lançamento passa a ter o corrigido) */
    valorMudou: valorOk && Math.round(valor * 100) !== Math.round((Number(l.valor) || 0) * 100),
    pronto: !!data && !!conta && valorOk,
    /** a data entendida, ou o que há com ela */
    dica: data ? lcdpr.dataBr(data) + (antesDaNota ? ' · antes da data da nota, confira' : para !== de ? ' · vai para ' + formatos.rot(para) : '')
      : completo ? 'Essa data não existe ou ainda não chegou.' : 'Só o dia e o mês: 0512 é 05/12.',
    atencao: antesDaNota || (!data && completo),
    aviso: jaBaixados.length ? jaBaixados.map(formatos.rot).join(' e ') + ' já foi para a planilha. Se ela já entrou no Alterdata, acerte esta nota lá também, para não ficar em dobro.' : '',
    async gravar() {
      if (!data || !conta || !valorOk || gravando) return;
      setGravando(true);
      setErro('');
      const problema = await vm.gravar(l, { data, conta, valor: Math.round(valor * 100) / 100 });
      if (problema) setErro(problema);
      setGravando(false);
    },
  };
}
