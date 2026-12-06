// O papel do Simulador de jornada (04/12/2026: "Compartilhar e imprimir"): uma página por funcionário com a logo da
// Nilma, a regra escolhida, os horários da semana, o recado, o custo das horas extras e a mesma escala nas três fases.
// Sai pela janela de impressão do navegador, que também salva em PDF.
import { logoNilmaParaImprimir } from '@nads/ui';
import { conferirSemana, custoDasExtras, DIAS_DA_SEMANA, FASES, horas, oQueMudar, reais, TIPOS_DO_DIA, type Fase } from '../dados/jornadaDeTrabalho';
import { lerSalario } from '../dados/compartilhar';
import type { Funcionario } from './useSimuladorDeJornada';
import { maisGrave } from './useSimuladorDeJornada';

const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function paginaDoFuncionario(f: Funcionario, fase: Fase): string {
  const salario = lerSalario(f.salario);
  const s = conferirSemana(f.dias, fase, f.acordo, f.tipos);
  const c = custoDasExtras(s, salario, f.acordo);
  const recado = maisGrave(s.avisos);
  const linhas = DIAS_DA_SEMANA.map((nome, i) => {
    const d = s.dias[i];
    const tipo = f.tipos[i] !== 'normal' ? ' <span class="selo">' + esc(TIPOS_DO_DIA.find(t => t.valor === f.tipos[i])?.rotulo || '') + '</span>' : '';
    const sem = f.tipos[i] === 'ferias' || f.tipos[i] === 'atestado';
    const selo = maisGrave(d.avisos);
    return '<tr><td><b>' + nome + '</b>' + tipo + '</td>' + f.dias[i].map(h => '<td class="n">' + (sem ? '' : esc(h) || '—') + '</td>').join('') +
      '<td class="n"><b>' + (d.total ? horas(d.total) : '—') + '</b></td><td>' + (selo ? esc(selo.selo) : d.descanso ? 'Descanso' : sem ? '' : 'Ok') + '</td></tr>';
  }).join('');
  const fases = FASES.map(fx => {
    const sx = conferirSemana(f.dias, fx.horas, f.acordo, f.tipos);
    const cx = custoDasExtras(sx, salario, f.acordo);
    const r = maisGrave(sx.avisos);
    const mudar = oQueMudar(sx);
    return '<tr' + (fx.horas === fase ? ' class="atual"' : '') + '><td><b>' + fx.horas + 'h</b> · ' + esc(fx.periodo.toLowerCase()) + '</td><td class="n">' + horas(sx.total) + ' de ' + horas(sx.limite) +
      '</td><td class="n">' + horas(cx.extrasNaSemana) + '</td><td class="n">' + sx.descansos + ' de ' + sx.descansosExigidos + '</td>' +
      (salario ? '<td class="n">' + reais(cx.custoNoMes) + '</td>' : '') + '<td>' + (r ? esc(r.selo) : '—') + (mudar.length ? '<br><small>' + mudar.map(esc).join(' ') + '</small>' : '') + '</td></tr>';
  }).join('');
  return '<section class="pagina">' +
    '<h2>' + esc(f.nome) + '</h2>' +
    '<p class="sub">Regra de ' + fase + 'h' + (f.acordo ? ' · com acordo ou convenção coletiva' : '') + (salario ? ' · salário ' + reais(salario) : '') + '</p>' +
    '<table><thead><tr><th>Dia</th><th>Entrada</th><th>Saída almoço</th><th>Volta almoço</th><th>Saída</th><th>Total</th><th>Situação</th></tr></thead><tbody>' + linhas + '</tbody></table>' +
    '<div class="numeros"><div><small>Total da semana</small><b>' + horas(s.total) + '</b><small>limite de ' + horas(s.limite) + '</small></div>' +
    '<div><small>' + (s.saldo < 0 ? 'Passou do limite' : 'Ainda cabe') + '</small><b>' + horas(Math.abs(s.saldo)) + '</b></div>' +
    '<div><small>Dias de descanso</small><b>' + s.descansos + '</b><small>pede ' + s.descansosExigidos + '</small></div>' +
    (salario ? '<div><small>Horas extras no mês</small><b>' + reais(c.custoNoMes) + '</b><small>hora a ' + reais(c.valorDaHora) + '</small></div>' : '') + '</div>' +
    (recado ? '<p class="recado ' + recado.tom + '"><b>' + esc(recado.texto) + '</b>' + (recado.tom !== 'ok' ? ' ' + esc(recado.porque) : '') + '</p>' : '') +
    '<h3>A mesma escala nas três fases</h3>' +
    '<table><thead><tr><th>Regra</th><th>Semana</th><th>Extras</th><th>Descansos</th>' + (salario ? '<th>Extras no mês</th>' : '') + '<th>Situação e o que mudar</th></tr></thead><tbody>' + fases + '</tbody></table>' +
    '</section>';
}

export function relatorioParaImprimir(funcionarios: readonly Funcionario[], fase: Fase): string {
  const logo = logoNilmaParaImprimir('colorida');
  const hoje = new Date().toLocaleDateString('pt-BR');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Simulador de jornada — Nilma Contabilidade</title><style>' +
    '@page{size:A4;margin:14mm}body{font:12px/1.45 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#1d1d1f;margin:0}' +
    '.topo{display:flex;align-items:center;gap:12px;border-bottom:2px solid #C8323A;padding-bottom:8px;margin-bottom:12px}.topo svg{height:34px;width:auto}' +
    '.topo div{margin-left:auto;text-align:right;color:#555}h1{font-size:16px;margin:0}h2{font-size:15px;margin:0}h3{font-size:12px;margin:14px 0 6px}' +
    '.sub{color:#555;margin:2px 0 8px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}' +
    'th{font-size:10px;color:#555;text-transform:uppercase;letter-spacing:.03em}.n{font-variant-numeric:tabular-nums;white-space:nowrap}tr.atual td{background:#f4f4f5}' +
    '.selo{font-size:10px;border:1px solid #999;border-radius:8px;padding:0 5px;margin-left:4px}small{color:#555}' +
    '.numeros{display:flex;gap:8px;margin:10px 0}.numeros div{flex:1;border:1px solid #ddd;border-radius:8px;padding:6px 8px;display:flex;flex-direction:column}.numeros b{font-size:16px}' +
    '.recado{border-left:4px solid #B7791F;background:#FFF8E6;padding:6px 10px;margin:8px 0}.recado.ok{border-color:#2F855A;background:#EEF8F1}.recado.bad{border-color:#C8323A;background:#FDEEEE}' +
    '.pagina{page-break-after:always}.pagina:last-of-type{page-break-after:auto}.pe{color:#777;font-size:10px;margin-top:12px}' +
    '</style></head><body>' + logo.definicao +
    '<div class="topo">' + logo.uso + '<div><h1>Simulador de jornada</h1>Fim da escala 6x1 (EC 141) · ' + hoje + '</div></div>' +
    funcionarios.map(f => paginaDoFuncionario(f, fase)).join('') +
    '<p class="pe">É uma simulação: não substitui o cartão de ponto nem a convenção coletiva. As horas extras são com 50% a mais, sem os reflexos (DSR, férias, 13º e FGTS). Dúvidas: fale com a Nilma Contabilidade.</p>' +
    '</body></html>';
}
