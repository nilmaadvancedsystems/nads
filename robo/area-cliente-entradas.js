// As notas de entrada do mês na Área do Cliente, com a destinação (30/12/2026: "ja ter as notas do sieg aqui, e daqui eles ja montam os
// destinos"; "coloca um botao de adicionar destinacao, ai ele coloca o valor e os itens daquela nota").
//
//   1. as NF-e recebidas de cada mês (siegNotas) vão para o espelho: areasCliente/{token}/resumo/entradas-{código}-{mês};
//   2. o nome dos produtos não está no resumo do SIEG: sai do XML do Drive, um mês por vez, por trás, e fica no espelho;
//   3. o cliente destina pela caixa dos chamados (pedido marcado); o robô confere, junta e grava em
//      areaClienteRecebidos/destinos-{código}-{mês} (a equipe lê em dados, sem arquivo) e de volta no espelho.
// A regra (o que é nota de entrada, a soma, os itens obrigatórios com mais de um destino) é do core: areaCliente/destinosDasNotas.ts.
const LIMITE_POR_DIA = 600;       // pedidos de destino por link
const MESES = 12;                 // os meses que a janela do cliente oferece
const MAIOR_ESPELHO = 850 * 1024; // o documento do banco aguenta 1 MB
const PAUSA_ENTRE_MESES = 5000;

const idDoRecebido = (codigo, comp) => 'destinos-' + codigo + '-' + comp;
const idDoEspelho = (codigo, comp) => 'entradas-' + codigo + '-' + comp;

function mesesAceitos(hoje) {
  return Array.from({ length: MESES }, (_, i) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); });
}

/** Cabe num documento: se passar, saem os produtos das notas mais velhas (a nota fica). */
function queCabe(notas, teto = MAIOR_ESPELHO) {
  let sobra = teto - notas.reduce((s, n) => s + Buffer.byteLength(JSON.stringify(Object.assign({}, n, { itens: [] }))), 0);
  return notas.map(n => {
    const peso = Buffer.byteLength(JSON.stringify(n.itens));
    if (peso > sobra) return n.itens.length ? Object.assign({}, n, { itens: [] }) : n;
    sobra -= peso;
    return n;
  });
}

function criarEntradas({ db, core, gravar, espelhoDe, tokenValido, lerXmls, log, avisar, agora = () => new Date(), pausa = PAUSA_ENTRE_MESES }) {
  const notas = new Map();      // '<código>_<AAAA-MM>' → as notas do mês, sem os produtos
  const guardado = new Map();   // a mesma chave → { itens: Map(chave → produtos), destinos }
  const tentados = new Map();   // a mesma chave → quantas notas o mês tinha quando os XMLs foram lidos
  const contagem = { dia: '', porToken: {} };

  const recebidoDe = (codigo, comp) => db.collection('areaClienteRecebidos').doc(idDoRecebido(codigo, comp));

  /** o que já se sabe do mês: os destinos (areaClienteRecebidos manda) e os produtos já lidos (o espelho) */
  async function lembrar(token, codigo, comp) {
    const k = codigo + '_' + comp;
    if (guardado.has(k)) return guardado.get(k);
    const [rec, esp] = await Promise.all([recebidoDe(codigo, comp).get(), espelhoDe(token).collection('resumo').doc(idDoEspelho(codigo, comp)).get()]);
    const itens = new Map(((esp.exists && esp.data().notas) || []).filter(n => (n.itens || []).length).map(n => [n.chave, n.itens]));
    const g = { itens, destinos: (rec.exists && rec.data().destinosPorNota) || {} };
    guardado.set(k, g);
    return g;
  }

  /** o produto lido antes de a quantidade existir (30/12/2026) continua no espelho, mas é lido de novo */
  const semProdutos = (g, chave) => !g.itens.has(chave) || g.itens.get(chave).some(i => i.quantidade === undefined);

  async function doMes(token, codigo, comp) {
    const g = await lembrar(token, codigo, comp);
    return { g, lista: queCabe(core().comOsItens(notas.get(codigo + '_' + comp) || [], g.itens)) };
  }

  const gravarEspelho = (token, codigo, comp, lista, destinos) =>
    gravar(token, 'resumo/' + idDoEspelho(codigo, comp), { codigo, competencia: comp, notas: lista, destinos, atualizadoEm: agora().toISOString() }, 'entradasLista');

  /** os meses da empresa no espelho do link; devolve quantos mudaram */
  async function espelhar(token, codigo) {
    let mudou = 0;
    for (const comp of mesesAceitos(agora())) {
      if (!(notas.get(codigo + '_' + comp) || []).length) continue;
      const { g, lista } = await doMes(token, codigo, comp);
      if (await gravarEspelho(token, codigo, comp, lista, g.destinos)) mudou++;
      if (lista.some(n => semProdutos(g, n.chave)) && tentados.get(codigo + '_' + comp) !== lista.length) porProdutos(token, codigo, comp, lista.length);
    }
    return mudou;
  }

  // os produtos, pelos XMLs do Drive: um mês por vez, o mais novo primeiro, com folga entre um e outro
  let fila = Promise.resolve();
  function porProdutos(token, codigo, comp, quantas) {
    const k = codigo + '_' + comp;
    tentados.set(k, quantas);
    fila = fila.then(async () => {
      const g = await lembrar(token, codigo, comp);
      const faltam = new Set((notas.get(k) || []).map(n => n.chave).filter(c => semProdutos(g, c)));
      if (!faltam.size) return;
      let lidas = 0;
      for (const xml of await lerXmls(codigo, comp)) {
        const chave = (/Id="NFe([A-Z\d]{44})"/.exec(xml) || [])[1];
        if (!faltam.has(chave)) continue;
        const r = core().itensDaEntrada(xml);
        if (r && r.itens.length) { g.itens.set(r.chave, r.itens); lidas++; faltam.delete(chave); }
      }
      if (lidas) { const { lista } = await doMes(token, codigo, comp); await gravarEspelho(token, codigo, comp, lista, g.destinos); }
      await new Promise(ok => setTimeout(ok, pausa));
    }).catch(e => { tentados.delete(k); log('Área do Cliente: os produtos das notas de', codigo, comp, 'ficaram para depois -', e.message); });
    return fila;
  }

  /** o pedido de destino da caixa dos chamados: confere o link, a empresa e o mês; junta e grava */
  async function tratar(doc, p, pedido) {
    const token = tokenValido(p.token) ? p.token : '';
    const link = token ? await espelhoDe(token).get() : null;
    const codigos = ((link && link.exists && link.data().codigos) || []).map(Number);
    const { codigo, competencia: comp, mudou } = pedido;
    const dia = agora().toISOString().slice(0, 10);
    if (contagem.dia !== dia) { contagem.dia = dia; contagem.porToken = {}; }
    if (!codigos.includes(codigo) || !mesesAceitos(agora()).includes(comp) || (contagem.porToken[token] || 0) >= LIMITE_POR_DIA || !(notas.get(codigo + '_' + comp) || []).length) {
      log('Área do Cliente: destino das notas descartado -', codigo, comp);
      await doc.ref.delete();
      return;
    }
    contagem.porToken[token] = (contagem.porToken[token] || 0) + 1;
    const { g, lista } = await doMes(token, codigo, comp);
    const destinos = core().juntarDestinos(lista, g.destinos, mudou);
    const destinadas = lista.filter(n => core().notaDestinada(n, destinos[n.chave])).length;
    if (Object.keys(destinos).length) {
      await recebidoDe(codigo, comp).set({
        token, codigo, empresa: String(link.data().nome || ''), nome: core().nomeDoDestinoDasNotas(comp), tipo: 'nota', tamanho: 0, pastaDrive: '', arquivoDrive: '',
        recebidoEm: agora().toISOString(), destinosPorNota: destinos, destinos: core().linhasDeDestino({ notas: lista, destinos }).slice(0, 1500), notasDoMes: lista.length, notasDestinadas: destinadas,
      });
    } else await recebidoDe(codigo, comp).delete();   // o cliente tirou todos: só o registro que este robô criou
    // o visto ou a recusa do escritório valia para o que estava antes
    await espelhoDe(token).collection('envios').doc(idDoRecebido(codigo, comp)).delete();
    g.destinos = destinos;
    await gravarEspelho(token, codigo, comp, lista, destinos);
    await doc.ref.delete();
    if (avisar && destinadas === lista.length) avisar(codigo, comp, destinadas);
  }

  return {
    /** o mês do SIEG que chegou ou mudou (null = saiu) */
    guardar(codigo, comp, siegNotas) { const l = siegNotas ? core().entradasDoMes(siegNotas) : []; if (l.length) notas.set(codigo + '_' + comp, l); else notas.delete(codigo + '_' + comp); },
    limpar() { notas.clear(); },
    /** de qual empresa do link é a nota recebida, e o mês em que o SIEG a trouxe (a pasta do XML); null = de nenhuma */
    empresaDaNota(codigos, chave) {
      for (const [k, l] of notas) { const [codigo, competencia] = k.split('_'); if (codigos.map(Number).includes(Number(codigo)) && l.some(n => n.chave === chave)) return { codigo: Number(codigo), competencia }; }
      return null;
    },
    esquecer(codigo) { for (const k of [...guardado.keys()]) if (k.startsWith(codigo + '_')) guardado.delete(k); },
    espelhar, tratar,
    /** para o teste: espera a fila dos produtos */
    emDia: () => fila,
  };
}

module.exports = { criarEntradas, queCabe, mesesAceitos };
