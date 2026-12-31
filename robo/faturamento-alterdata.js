// O faturamento pelo backup do Alterdata na Área do Cliente (30/12/2026: "os relatórios de faturamento que era pra puxar via
// backup não tá vindo"; "quero isso para todas as empresas"). O backup da madrugada já vira os totais da DEFIS
// (defisFiscal/{código}_{ano}); aqui sai a receita de cada mês, por empresa. Sem ouvinte: uma leitura ao ligar e uma por dia,
// depois das 7h (de noite os totais ainda estão sendo gravados). O que falhou se tenta de novo em 10 minutos.
const DIA_VIRA_AS = 7 * 3_600_000;
const diaDosTotais = agora => new Date(agora - DIA_VIRA_AS).toDateString();

/** Os documentos → Map(código → { 'aaaa-mm': receita }). O documento torto fica de fora, sem derrubar os outros. */
function receitasDosDocumentos(docs, core, log) {
  const anos = new Map();
  for (const d of docs) {
    try {
      if (!d || d.formato !== core.FORMATO_DOS_TOTAIS) continue;
      const codigo = Number(d.codigo), ano = Number(d.ano);
      if (!Number.isInteger(codigo) || !Number.isInteger(ano)) continue;
      const item = { ano, totais: core.lerTotaisDoFiscal(String(d.json || '')) };
      if (anos.has(codigo)) anos.get(codigo).push(item); else anos.set(codigo, [item]);
    } catch (e) { log('Faturamento: os totais do Alterdata da empresa ' + (d && d.codigo) + ' não abriram -', e.message); }
  }
  return new Map([...anos].map(([codigo, lista]) => [codigo, core.juntarAnosDoAlterdata(lista)]));
}

/** aoMudar(códigos): as empresas em que algum mês mudou desde a última leitura. */
function criarFaturamentoAlterdata({ db, core, log, aoMudar, agora = () => Date.now() }) {
  let receitas = new Map(), dia = '', lendo = false;
  async function ler() {
    const hoje = diaDosTotais(agora());
    if (lendo || dia === hoje) return;
    lendo = true;
    try {
      const ano = new Date(agora()).getFullYear();
      const s = await db.collection('defisFiscal').where('ano', 'in', [ano - 1, ano]).get();
      const novas = receitasDosDocumentos(s.docs.map(d => d.data()), core(), log);
      const mudou = [...new Set([...receitas.keys(), ...novas.keys()])].filter(c => JSON.stringify(receitas.get(c)) !== JSON.stringify(novas.get(c)));
      receitas = novas; dia = hoje;
      log('Faturamento: ' + novas.size + ' empresas com as notas escrituradas do Alterdata; ' + mudou.length + ' mudaram');
      aoMudar(mudou);
    } catch (e) { log('Faturamento: os totais do Alterdata não vieram (tento de novo em 10 min) -', e.message); }
    finally { lendo = false; }
  }
  return {
    ler,
    /** false = ainda não leu nenhuma vez: o faturamento que já está na Área não é regravado só com o SIEG */
    pronto: () => !!dia,
    receita: codigo => receitas.get(Number(codigo)) || null,
    iniciar() { void ler(); const t = setInterval(ler, 10 * 60_000); if (t.unref) t.unref(); },
  };
}

module.exports = { criarFaturamentoAlterdata, receitasDosDocumentos };
