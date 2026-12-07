// Os papéis do ponto: a folha para assinar, as batidas do relógio e o extrato do banco de horas. HTML pronto para imprimir.
import type { DiaDaFolha, FolhaDePonto } from './folha';
import { dataBr, diaDaSemana, diasDoPeriodo, duracao, horaCerta, noPeriodo } from './horas';
import type { CadastroDoPonto, LancamentoDoBanco, MesDoPonto, PeriodoDoPonto } from './tipos';

const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;
const hora = (n: number): string => (n ? duracao(n) : '');

const ESTILO = `@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font:9.5px/1.3 "Segoe UI",Arial,sans-serif;color:#1d1c1f;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.f{break-after:page}.f:last-child{break-after:auto}.t{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1d1c1f;padding-bottom:6px;margin-bottom:6px}h1{font-size:15px;margin:0}.t p{margin:1px 0}.d{text-align:right}
.q{display:grid;grid-template-columns:repeat(4,1fr);gap:2px 12px;margin:0 0 8px}.q b{display:block;font-size:8px;color:#5e5d64;font-weight:600;text-transform:uppercase}
table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #dadadf;padding:2.4px 4px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}th{font-size:8px;text-transform:uppercase;color:#5e5d64}th:first-child,td:first-child,.e{text-align:left}.e{white-space:normal}
.x td{background:#f4f4f5}.s{font-size:7.5px;color:#5e5d64}.r{margin-top:8px;display:grid;grid-template-columns:repeat(4,1fr);gap:4px 12px}.r div{border:1px solid #dadadf;border-radius:4px;padding:3px 6px}.r b{display:block;font-size:12px}
.a{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:34px;text-align:center}.a div{border-top:1px solid #1d1c1f;padding-top:3px}.o{margin:6px 0 0}.cor .atr{color:#cf222e}.cor .ext{color:#116329}.cor .abo{color:#0969da}`;

const documento = (titulo: string, corpo: string, cor = false): string =>
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${ESTILO}</style></head><body class="${cor ? 'cor' : ''}">${corpo}</body></html>`;

const topo = (c: CadastroDoPonto, titulo: string, p: PeriodoDoPonto): string =>
  `<div class="t"><div><h1>${titulo}</h1><p>De ${dataBr(p.inicio)} a ${dataBr(p.fim)}</p></div><div class="d"><b>${esc(c.empresa.nome)}</b><p>${c.empresa.cnpj ? `CNPJ ${esc(c.empresa.cnpj)}` : ''}</p><p>${esc(c.empresa.endereco)}</p></div></div>`;

const quem = (c: CadastroDoPonto, id: string): string => {
  const f = c.funcionarios.find((x) => x.id === id);
  if (!f) return '';
  const dado = (r: string, v: string) => `<div><b>${r}</b>${esc(v) || '—'}</div>`;
  const nome = (l: { id: string; nome: string }[], i: string) => l.find((x) => x.id === i)?.nome ?? '';
  return `<div class="q">${dado('Funcionário', `${f.id} · ${f.nome}`)}${dado('Setor', nome(c.setores, f.setor))}${dado('Cargo', nome(c.cargos, f.cargo))}${dado('Admissão', dataBr(f.admissao))}${dado('CPF', f.cpf)}${dado('CTPS', f.ctps)}${dado('Escala', nome(c.escalas, f.escala))}</div>`;
};

const SEM_HORA: Partial<Record<DiaDaFolha['situacao'], string>> = { sabado: 'Sábado', domingo: 'Domingo', aberto: '', fora: '' };

function linha(d: DiaDaFolha, colunas: number): string {
  const tem = d.marcas.some((m) => m !== null) || d.situacao === 'trabalho' || d.situacao === 'livre';
  const celula = (i: number): string => {
    const item = d.itens.find((x) => x.posicao === i), sigla = d.ajuste?.siglas?.[i], m = d.marcas[i];
    const classe = sigla ? 'abo' : item ? (item.tipo === 'extra' ? 'ext' : 'atr') : '';
    const texto = m == null ? (item?.tipo === 'falta' ? 'Falta' : '') : horaCerta(m);
    return `<td class="${classe}">${texto}${sigla ? ` <span class="s">${esc(sigla)}</span>` : ''}</td>`;
  };
  const resto = colunas > 8 ? d.marcas.slice(8).filter((m) => m !== null).map((m) => horaCerta(m ?? 0)).join(' ') : '';
  const marcas = tem ? Array.from({ length: Math.min(colunas, 8) }, (_, i) => celula(i)).join('') + (colunas > 8 ? `<td>${resto}</td>` : '') : `<td class="e" colspan="${Math.min(colunas, 9)}">${esc(SEM_HORA[d.situacao] ?? d.nome)}</td>`;
  return `<tr class="${d.situacao === 'trabalho' || d.situacao === 'livre' ? '' : 'x'}"><td>${d.data.slice(8)}/${d.data.slice(5, 7)} ${DIAS_CURTOS[diaDaSemana(d.data)] ?? ''}</td>${marcas}<td>${hora(d.trabalhadas)}</td><td class="atr">${hora(d.descontos)}</td><td class="abo">${hora(d.abonadas)}</td><td class="ext">${hora(d.extras)}</td><td>${hora(d.banco)}</td></tr>`;
}

function umaFolha(c: CadastroDoPonto, f: FolhaDePonto): string {
  const colunas = Math.max(4, ...f.dias.map((d) => d.marcas.length)), t = f.totais;
  const titulos = Array.from({ length: Math.min(colunas, 8) }, (_, i) => `<th>${i % 2 ? 'Saída' : 'Entrada'}</th>`).join('') + (colunas > 8 ? '<th>Outras</th>' : '');
  const quadro = (r: string, v: string) => `<div>${r}<b>${v || '00:00'}</b></div>`;
  return `<section class="f">${topo(c, 'Folha de ponto', f)}${quem(c, f.funcionario.id)}<table><thead><tr><th>Dia</th>${titulos}<th>Trab.</th><th>Desc.</th><th>Abono</th><th>Extra</th><th>Banco</th></tr></thead><tbody>${f.dias.map((d) => linha(d, colunas)).join('')}</tbody></table>
<div class="r">${quadro('Trabalhadas', hora(t.trabalhadas))}${quadro('Total descontado', hora(t.descontos))}${quadro('Abonadas', hora(t.abonadas))}${t.perExtra.map((x) => quadro(`Extra ${x.per}%`, hora(x.minutos))).join('')}${quadro('Atrasos', hora(t.porTipo.atraso))}${quadro('Saída antecipada', hora(t.porTipo.saida))}${quadro(`Faltas (${t.diasFalta} ${t.diasFalta === 1 ? 'dia' : 'dias'})`, hora(t.porTipo.falta))}${t.porTipo.pausa ? quadro('Pausas', hora(t.porTipo.pausa)) : ''}${t.noturno ? quadro('Noturnas', hora(t.noturno)) : ''}${quadro(`DSR pago (${t.diasDsrPago})`, hora(t.dsrPago))}${quadro(`DSR descontado (${t.diasDsrDescontado})`, hora(t.dsrDescontado))}${quadro('Banco no período', hora(t.bancoPeriodo))}${quadro('Saldo do banco', hora(t.bancoGeral))}</div>
${f.funcionario.observacao ? `<p class="o">${esc(f.funcionario.observacao)}</p>` : ''}<div class="a"><div>${esc(f.funcionario.nome)}</div><div>${esc(c.empresa.nome) || 'Empresa'}</div></div></section>`;
}

export const htmlDasFolhas = (c: CadastroDoPonto, folhas: readonly FolhaDePonto[], colorido: boolean): string => documento('Folha de ponto', folhas.map((f) => umaFolha(c, f)).join(''), colorido);

/** Só o que o relógio gravou, sem nenhum ajuste. */
export function htmlDasOriginais(c: CadastroDoPonto, funcionarios: readonly string[], p: PeriodoDoPonto, mes: (m: string) => MesDoPonto | undefined): string {
  const dias = diasDoPeriodo(p.inicio, p.fim);
  return documento('Marcações originais', funcionarios.map((id) => `<section class="f">${topo(c, 'Marcações originais do relógio', p)}${quem(c, id)}<table><thead><tr><th>Dia</th><th class="e">Batidas</th></tr></thead><tbody>${dias.map((d) =>
    `<tr><td>${dataBr(d)} ${DIAS_CURTOS[diaDaSemana(d)] ?? ''}</td><td class="e">${(mes(d.slice(0, 7))?.batidas[id]?.[d] ?? []).map(horaCerta).join(' &nbsp; ')}</td></tr>`).join('')}</tbody></table></section>`).join(''));
}

export const ORIGENS_DO_BANCO: Record<LancamentoDoBanco['origem'], string> = { extra: 'Hora extra', desconto: 'Atraso ou falta', manual: 'Lançamento manual', pagamento: 'Pagamento' };

export function htmlDoBanco(c: CadastroDoPonto, funcionarios: readonly string[], banco: readonly LancamentoDoBanco[], p: PeriodoDoPonto): string {
  return documento('Banco de horas', funcionarios.map((id) => {
    const meus = banco.filter((l) => l.funcionario === id && !l.liquidado && l.data <= p.fim).sort((a, b) => a.data.localeCompare(b.data));
    let saldo = meus.reduce((s, l) => s + (l.data < p.inicio ? l.minutos : 0), 0);
    const linhas = [`<tr class="x"><td>Saldo anterior</td><td></td><td></td><td></td><td>${duracao(saldo)}</td></tr>`];
    for (const l of meus.filter((x) => noPeriodo(x.data, p))) {
      saldo += l.minutos;
      linhas.push(`<tr><td>${dataBr(l.data)}</td><td class="e">${ORIGENS_DO_BANCO[l.origem]}</td><td class="e">${esc(l.anotacao)}</td><td>${duracao(l.minutos)}</td><td>${duracao(saldo)}</td></tr>`);
    }
    return `<section class="f">${topo(c, 'Banco de horas', p)}${quem(c, id)}<table><thead><tr><th>Dia</th><th class="e">Origem</th><th class="e">Anotação</th><th>Horas</th><th>Saldo</th></tr></thead><tbody>${linhas.join('')}</tbody></table><div class="a"><div>${esc(c.funcionarios.find((f) => f.id === id)?.nome ?? '')}</div><div>${esc(c.empresa.nome) || 'Empresa'}</div></div></section>`;
  }).join(''));
}
