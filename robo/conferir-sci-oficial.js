'use strict';
// Confere o balancete que o leitor do SCI (sci-banco.js) produz contra um balancete OFICIAL exportado do próprio SCI
// (Novo Visual › Relatórios › Balancete › XLSX sem quebra). É só conferência (offline, só leitura); não toca em banco nenhum.
//
// O arquivo oficial (03/12/2026, empresa 66): título "BALANCETE CONSOLIDADO DE dd/mm/aaaa A dd/mm/aaaa" (PERÍODO), depois
// um cabeçalho com SALDO ANTERIOR / DÉBITO / CRÉDITO / SALDO ATUAL, e as contas com a HIERARQUIA pela coluna do nome
// (col 0 = nível 1 … quanto mais à direita o nome, mais fundo). NÃO traz o código da conta: o cruzamento é por nome + nível.
// As sintéticas trazem os saldos somados dos filhos; as analíticas (folhas) são as contas com lançamento. A última linha é
// a assinatura (contador e sócio, com CPF) — PII, descartada. Pode haver diferença Ativo×Passivo (a empresa não fecha nem
// no próprio SCI): é esperada, não é erro da leitura.
//
// USO (no servidor, depois que o leitor rodar e salvar a saída em JSON):
//   node conferir-sci-oficial.js meu-balancete.json balancete_oficial.xlsx
//   - meu-balancete.json = { contas: [...] } ou [...] como o sci-banco grava em partes 'balancete' (parseBalancete).
// Testes: node teste-conferir-sci-oficial.js
const XLSX = require('xlsx');

/** "2.421.462,82" ou "1.234,56D" → número (+ devedor, − credor quando vem D/C); '' e '0,00' → 0. */
function numeroBr(t) {
  let s = String(t == null ? '' : t).trim();
  if (!s) return 0;
  const m = s.match(/([DC])\s*$/i);
  const sinalDc = m ? (m[1].toUpperCase() === 'C' ? -1 : 1) : 1;
  if (m) s = s.slice(0, m.index).trim();
  const neg = /^-/.test(s);
  const n = Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return 0;
  return (neg ? -n : n) * (m ? sinalDc : 1);
}

/** Nome para cruzar: sem acento, sem espaços repetidos, minúsculo. */
function normaliza(nome) {
  return String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/**
 * O balancete oficial (.xlsx) → [{ nivel, nome, nomeNorm, sintetica, anterior, debito, credito, atual }].
 * nivel = 1 + a coluna onde está o nome (0 = o nome mais à esquerda). sintetica = tem conta mais funda logo abaixo.
 */
function lerBalanceteOficial(buf) {
  const wb = XLSX.read(buf, { type: 'buffer', codepage: 1252 });
  const sh = wb.Sheets[wb.SheetNames[0]];
  const linhas = XLSX.utils.sheet_to_json(sh, { header: 1, raw: false, defval: '' });
  // o cabeçalho: a linha que tem SALDO ANTERIOR e DÉBITO; dela saem as colunas dos valores
  let hi = -1, cAnterior = -1, cDebito = -1, cCredito = -1, cAtual = -1;
  for (let i = 0; i < linhas.length; i++) {
    const cels = linhas[i].map(semAcento);
    const a = cels.findIndex(c => c.includes('SALDO ANTERIOR'));
    const d = cels.findIndex(c => c.includes('DEBITO'));
    if (a >= 0 && d >= 0) {
      hi = i; cAnterior = a; cDebito = d;
      cCredito = cels.findIndex(c => c.includes('CREDITO'));
      cAtual = cels.findIndex(c => c.includes('SALDO ATUAL'));
      break;
    }
  }
  if (hi < 0) throw new Error('o xlsx não parece um balancete do SCI (não achei o cabeçalho SALDO ANTERIOR/DÉBITO)');
  const nomeAte = cAnterior;   // as colunas do nome vão de 0 até antes do saldo anterior
  const contas = [];
  for (let i = hi + 1; i < linhas.length; i++) {
    const r = linhas[i];
    // a coluna do nome (a primeira não vazia entre 0..nomeAte-1)
    let col = -1, nome = '';
    for (let c = 0; c < nomeAte; c++) { if (String(r[c] || '').trim()) { col = c; nome = String(r[c]).trim(); break; } }
    if (col < 0) continue;                                   // linha sem nome (vazia/título sem conta)
    if (/\n|CPF:|CRC:|Contador|Domiciliad/i.test(nome)) continue;   // a assinatura (PII) e afins
    const anterior = numeroBr(r[cAnterior]), debito = numeroBr(r[cDebito]);
    const credito = numeroBr(r[cCredito]), atual = numeroBr(r[cAtual]);
    if (!r.slice(cAnterior).some(x => String(x || '').trim())) continue;   // linha de nome sem nenhum valor
    contas.push({ nivel: col + 1, nome, nomeNorm: normaliza(nome), sintetica: false, anterior, debito, credito, atual });
  }
  // sintética = existe uma conta mais funda logo abaixo (antes de voltar a um nível <= o seu)
  for (let i = 0; i < contas.length; i++) {
    const prox = contas[i + 1];
    contas[i].sintetica = !!(prox && prox.nivel > contas[i].nivel);
  }
  return contas;
}

/** As contas do leitor (parseBalancete): aceita {contas:[...]} ou [...] e normaliza os campos que o comparador usa. */
function contasDoLeitor(x) {
  const lista = Array.isArray(x) ? x : (x && Array.isArray(x.contas) ? x.contas : []);
  return lista.map(c => ({
    descricao: c.descricao || '', nomeNorm: normaliza(c.descricao), classificador: c.classificador || '',
    nivel: Number(c.nivel) || 0, tipo: Number(c.tipo) || 0,
    anterior: Number(c.saldoAnterior) || 0, debito: Number(c.debito) || 0,
    credito: Number(c.credito) || 0, atual: Number(c.saldoAtual) || 0,
  }));
}

const perto = (a, b, tol) => Math.abs((Number(a) || 0) - (Number(b) || 0)) <= tol;

/**
 * Compara as FOLHAS (analíticas) do oficial com as contas do leitor, pelo nome. Como as sintéticas são só a soma das folhas,
 * se as folhas batem ao centavo o balancete inteiro bate. Devolve { ok, tol, batem, divergentes:[{nome, campo, meu, oficial,
 * dif}], soNoOficial:[nome], soNoLeitor:[nome], totais:{meu, oficial}, nomesDuplicados:[nome] }.
 */
function compararBalancete(doLeitor, oficial, opcoes = {}) {
  const tol = opcoes.tol == null ? 0.01 : opcoes.tol;
  const meus = contasDoLeitor(doLeitor);
  const porNome = new Map();
  for (const c of meus) { const k = c.nomeNorm; if (!porNome.has(k)) porNome.set(k, []); porNome.get(k).push(c); }
  const nomesDuplicados = [...porNome.entries()].filter(([, v]) => v.length > 1).map(([k]) => k);
  const folhas = oficial.filter(c => !c.sintetica);
  const usados = new Set();
  const divergentes = [], soNoOficial = [], batem = [];
  for (const o of folhas) {
    const cand = porNome.get(o.nomeNorm);
    if (!cand || !cand.length) { soNoOficial.push(o.nome); continue; }
    const meu = cand.find(c => !usados.has(c)) || cand[0];
    usados.add(meu);
    // o oficial mostra MAGNITUDE (sem sinal): conta credora aparece positiva. O leitor devolve o saldo COM sinal
    // (Σdéb−Σcréd), então saldo anterior/atual se conferem por |valor|. Débito e crédito são brutos nos dois lados.
    const difs = [];
    const comparar = (campo, meuV, ofV) => { if (!perto(meuV, ofV, tol)) difs.push({ nome: o.nome, campo, meu: Math.round(meuV * 100) / 100, oficial: ofV, dif: Math.round((meuV - ofV) * 100) / 100 }); };
    comparar('anterior', Math.abs(meu.anterior), o.anterior);
    comparar('debito', meu.debito, o.debito);
    comparar('credito', meu.credito, o.credito);
    comparar('atual', Math.abs(meu.atual), o.atual);
    if (difs.length) divergentes.push(...difs); else batem.push(o.nome);
  }
  const soNoLeitor = meus.filter(c => !usados.has(c)).map(c => c.descricao);
  const soma = (lista, campo) => Math.round(lista.reduce((t, c) => t + (Number(c[campo]) || 0), 0) * 100) / 100;
  const totais = {
    meu: { debito: soma(meus, 'debito'), credito: soma(meus, 'credito') },
    oficial: { debito: soma(folhas, 'debito'), credito: soma(folhas, 'credito') },
  };
  return { ok: divergentes.length === 0 && soNoOficial.length === 0, tol, batem, divergentes, soNoOficial, soNoLeitor, totais, nomesDuplicados };
}

/**
 * Um relatório em texto da comparação. Com { resumo:true } NÃO imprime valor nenhum (só contagens e nomes de conta): é o que
 * pode ser colado numa mensagem/relato sem vazar número de cliente. Sem resumo, mostra os valores (para o terminal do servidor).
 */
function relatorio(r, opcoes = {}) {
  const resumo = !!opcoes.resumo;
  const l = [];
  l.push('Conferência do balancete do SCI (tolerância ' + r.tol.toFixed(2) + ')');
  l.push('Folhas que batem: ' + r.batem.length + ' · divergências (contas): ' + new Set(r.divergentes.map(d => d.nome)).size + ' · só no oficial: ' + r.soNoOficial.length + ' · só no leitor: ' + r.soNoLeitor.length);
  if (!resumo) {
    l.push('Totais (folhas) débito  — leitor ' + r.totais.meu.debito.toFixed(2) + ' / oficial ' + r.totais.oficial.debito.toFixed(2));
    l.push('Totais (folhas) crédito — leitor ' + r.totais.meu.credito.toFixed(2) + ' / oficial ' + r.totais.oficial.credito.toFixed(2));
  }
  if (r.nomesDuplicados.length) l.push('ATENÇÃO nomes repetidos no leitor (cruzamento por nome fica ambíguo): ' + r.nomesDuplicados.slice(0, 20).join(', '));
  if (r.divergentes.length) {
    l.push(''); l.push('Divergências (até 40):');
    for (const d of r.divergentes.slice(0, 40)) l.push(resumo ? ('  ' + d.nome + ' · ' + d.campo) : ('  ' + d.nome + ' · ' + d.campo + ': leitor ' + d.meu.toFixed(2) + ' vs oficial ' + d.oficial.toFixed(2) + ' (dif ' + d.dif.toFixed(2) + ')'));
  }
  if (r.soNoOficial.length) { l.push(''); l.push('Folhas só no oficial (o leitor não trouxe — ver saldo de abertura sem lançamento): ' + r.soNoOficial.slice(0, 40).join(', ')); }
  if (r.soNoLeitor.length) { l.push(''); l.push('Contas só no leitor (não casaram por nome): ' + r.soNoLeitor.slice(0, 40).join(', ')); }
  l.push('');
  l.push(r.ok ? 'OK: as folhas batem ao centavo.' : 'HÁ DIFERENÇAS (uma diferença Ativo×Passivo pode ser esperada; confira as contas acima).');
  return l.join('\n');
}

module.exports = { lerBalanceteOficial, compararBalancete, contasDoLeitor, relatorio, numeroBr, normaliza };

// CLI
if (require.main === module) {
  const fs = require('fs');
  const [meuArq, oficialArq] = process.argv.slice(2);
  if (!meuArq || !oficialArq) { console.error('uso: node conferir-sci-oficial.js meu-balancete.json balancete_oficial.xlsx'); process.exit(2); }
  const doLeitor = JSON.parse(fs.readFileSync(meuArq, 'utf8'));
  const oficial = lerBalanceteOficial(fs.readFileSync(oficialArq));
  const r = compararBalancete(doLeitor, oficial);
  console.log(relatorio(r, { resumo: process.argv.includes('--resumo') }));
  process.exit(r.ok ? 0 : 1);
}
