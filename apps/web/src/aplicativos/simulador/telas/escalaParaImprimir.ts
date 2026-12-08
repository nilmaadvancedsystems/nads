// A folha da Escala da equipe (08/12/2026), no desenho da planilha: A4 deitado, uma linha por pessoa com o código do dia, a
// entrada, a saída e as horas, e no fim as horas e as folgas do mês.
import { logoNilmaParaImprimir } from '@nads/ui';
import { CODIGOS, entradaESaida, type Equipe, type EscalaDoMes } from '../dados/equipe';
import { horas } from '../dados/jornadaDeTrabalho';
import { nomeDoMes } from '../dados/mes';

const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export function escalaParaImprimir(e: Equipe, m: EscalaDoMes): string {
  const logo = logoNilmaParaImprimir('colorida');
  const mes = nomeDoMes(m.mes).replace(/^./, c => c.toUpperCase());
  const classe = (d: EscalaDoMes['dias'][number]) => (d.feriado ? 'fer' : d.dow === 6 ? 'dom' : '');
  const feriados = m.dias.filter(d => d.feriado).map(d => d.data.slice(8) + '/' + d.data.slice(5, 7) + ' ' + d.feriado);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc('Escala ' + mes + (e.empresa ? ' — ' + e.empresa : '')) + '</title><style>' +
    '@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:9px/1.25 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#1d1d1f;margin:0}' +
    '.topo{display:flex;align-items:center;gap:12px;border-bottom:2px solid #C8323A;padding-bottom:6px;margin-bottom:6px}.topo svg{height:26px;width:auto}.topo div{margin-left:auto;text-align:right;color:#555}h1{font-size:14px;margin:0;color:#1d1d1f}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:1px 0;text-align:center;font-size:6.5px;font-variant-numeric:tabular-nums}thead{display:table-header-group}tr{break-inside:avoid}' +
    'th{background:#f4f4f5}th b{display:block;font-size:8px}.nome{width:31mm;text-align:left;padding:2px 4px;font-size:8px;overflow-wrap:anywhere}.nome small{display:block;color:#555;font-size:7px}.fim{width:10mm;font-size:8px;font-weight:700}' +
    'td b{display:block;font-size:8px}.F{background:#DDEFE3}.FER,th.fer{background:#FBE3D2}.FE,.L,.A{background:#E3E9F5}th.dom{background:#e2e2e5}.legenda{margin:0 0 5px;color:#444}.pe{color:#777;font-size:8px;margin-top:6px}' +
    '</style></head><body>' + logo.definicao +
    '<div class="topo">' + logo.uso + '<div><h1>' + esc(e.empresa || 'Escala de trabalho') + '</h1>' + esc([e.atividade, mes, 'Escala de trabalho e folgas'].filter(Boolean).join(' · ')) + '</div></div>' +
    '<p class="legenda">' + CODIGOS.map(c => '<b>' + c.valor + '</b> ' + c.rotulo).join(' &nbsp; ') + (feriados.length ? ' &nbsp;|&nbsp; Feriados: ' + esc(feriados.join(', ')) : '') + '</p>' +
    '<table><thead><tr><th class="nome">Empregado</th>' + m.dias.map(d => '<th class="' + classe(d) + '"><b>' + Number(d.data.slice(8)) + '</b>' + CURTOS[d.dow] + '</th>').join('') + '<th class="fim">Horas</th><th class="fim">Folgas</th></tr></thead><tbody>' +
    m.linhas.map(l => '<tr><td class="nome"><strong>' + esc(l.pessoa.nome || 'Sem nome') + '</strong><small>' + esc(l.pessoa.funcao) + '</small></td>' +
      l.dias.map(d => '<td class="' + (d.c || '') + '"><b>' + (d.c || '') + '</b>' + (d.c === 'T' ? entradaESaida(d.h).join('<br>') + '<br>' + horas(d.total) : '') + '</td>').join('') +
      '<td class="fim">' + horas(l.total) + '</td><td class="fim">' + l.folgas + '</td></tr>').join('') +
    '</tbody></table><p class="pe">EC 141/2026. Confira a convenção coletiva da categoria. Nilma Contabilidade.</p></body></html>';
}
