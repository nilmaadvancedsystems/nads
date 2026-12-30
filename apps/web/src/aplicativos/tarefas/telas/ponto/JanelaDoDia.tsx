// A janela de um dia da folha: acertar as batidas, abonar, mandar para o banco de horas e as opções do dia.
import { ponto as p } from '@nads/core';
import { BotaoIcone, CampoEscolha, Icone, MenuSuspenso } from '@nads/ui';
import { useState } from 'react';
import { Campo, Hora, JanelaDoPonto, Numero } from './partes';
import type { VmDaFolha } from './useFolha';

const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const NOMES: Record<p.ItemDoDia['tipo'], string> = { atraso: 'Atraso', saida: 'Saída antecipada', falta: 'Falta', pausa: 'Pausa', extra: 'Hora extra' };

/** a hora menor que a anterior é da madrugada seguinte */
function emOrdem(marcas: readonly (number | null)[]): (number | null)[] {
  let antes = 0;
  return marcas.map(m => {
    if (m === null) return null;
    antes = m % p.DIA < antes ? m % p.DIA + p.DIA : m % p.DIA;
    return antes;
  });
}

export function JanelaDoDia({ vm, dia: d, folha }: { vm: VmDaFolha; dia: p.DiaDaFolha; folha: p.FolhaDePonto }) {
  const lugares = Math.max(d.previsto?.pontos.length ?? 4, d.marcas.length + (d.marcas.length % 2));
  const [marcas, setMarcas] = useState<(number | null)[]>(() => Array.from({ length: lugares }, (_, i) => d.marcas[i] ?? null));
  const [sigla, setSigla] = useState('');
  const [per, setPer] = useState(d.ajuste?.perExtra ?? d.perExtra[0]?.per ?? 50);
  const just = vm.cadastro.justificativas, abonaveis = vm.livres(d, false), semExtra = d.ajuste?.semExtra ?? [];
  const mudou = marcas.some((m, i) => m !== (d.marcas[i] ?? null));
  const prontas = emOrdem(marcas), viraODia = prontas.some((m, i) => m !== null && m >= p.DIA && (marcas[i] ?? 0) < p.DIA);
  const noBanco = vm.banco.some(l => l.funcionario === folha.funcionario.id && l.data === d.data && !l.liquidado && (l.origem === 'extra' || l.origem === 'desconto'));
  const menuDoAbono = (itens: readonly p.ItemDoDia[], rotulo: string) => (
    <MenuSuspenso rotulo={rotulo} titulo="Justificativa" className="btn btn-outline btn-sm" flutuante direita
      itens={just.length ? just.map(j => ({ rotulo: j.nome, dica: j.sigla, onClick: () => void vm.abonar(d, itens, j) })) : [{ rotulo: 'Cadastre uma justificativa nas Configurações', desabilitado: true, onClick: () => undefined }]} />
  );
  const botao = (rotulo: string, onClick: () => unknown) => <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} onClick={() => void onClick()}>{rotulo}</button>;
  return (
    <JanelaDoPonto icone="clock" area={folha.funcionario.nome} titulo={DIAS[p.diaDaSemana(d.data)] + ', ' + p.dataBr(d.data)} fechar={vm.fecharDia} larga
      pe={<>
        <BotaoIcone icone="chevronLeft" titulo="Dia anterior" disabled={d.data === folha.inicio} onClick={() => vm.andar(-1)} />
        <BotaoIcone icone="chevronRight" titulo="Dia seguinte" disabled={d.data === folha.fim} onClick={() => vm.andar(1)} />
        {(d.ajuste || noBanco) && <button type="button" className="btn btn-ghost" disabled={vm.ocupado} onClick={() => void vm.desfazer(d)}>Desfazer alterações</button>}
      </>}>
      <div className="ponto-do-relogio">
        <span>No relógio<b className="num">{d.originais.map(p.horaCerta).join('   ') || 'Nenhuma batida'}</b></span>
        {d.previsto && <span>Previsto<b className="num">{d.previsto.pontos.map(p.horaCerta).join('   ')}</b></span>}
      </div>
      {d.sobrando && !d.ajuste && <p className="registro-dica"><Icone nome="alert" />Há mais batidas do que o horário prevê, e a conta do dia pode sair errada. Deixe só as que valem.</p>}

      <section className="ponto-bloco">
        <h4>Batidas</h4>
        <div className="ponto-batidas">
          {marcas.map((m, i) => (
            <label key={i}><span>{i % 2 ? 'Saída' : 'Entrada'}</span><Hora relogio valor={m} onMudar={v => setMarcas(l => l.map((x, k) => (k === i ? v : x)))} rotulo={(i % 2 ? 'Saída ' : 'Entrada ') + (Math.floor(i / 2) + 1)} /></label>
          ))}
          {marcas.length < 12 && <BotaoIcone icone="plus" titulo="Mais uma entrada e saída" onClick={() => setMarcas(l => [...l, null, null])} />}
        </div>
        {mudou && (
          <div className="ponto-datas">
            <CampoEscolha rotulo="Justificativa" vazio="Justificativa (opcional)" valor={sigla} onMudar={setSigla} opcoes={just.map(j => ({ valor: j.sigla, rotulo: j.nome }))} />
            <button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void vm.editar(d, prontas, sigla)}>Salvar batidas</button>
          </div>
        )}
        {mudou && viraODia && <p className="registro-dica"><Icone nome="alert" />Uma hora está menor que a anterior: ela vai contar como madrugada do dia seguinte.</p>}
      </section>

      {(d.itens.length > 0 || semExtra.length > 0) && (
        <section className="ponto-bloco">
          <div className="ponto-bloco-topo"><h4>Diferenças do dia</h4>{abonaveis.length > 1 && menuDoAbono(abonaveis, 'Abonar tudo')}</div>
          <ul className="ponto-itens">
            {d.itens.map(i => {
              const l = vm.doItem(d, i), extra = i.tipo === 'extra';
              // o dia foi corrigido depois do envio: mostra quanto está no banco
              const outroValor = l && Math.abs(l.minutos) !== i.minutos ? ': ' + p.duracao(Math.abs(l.minutos)) : '';
              return (
                <li key={i.tipo + i.posicao}>
                  <span className={'badge ' + (extra ? 'badge-ok' : 'badge-bad')}>{NOMES[i.tipo]}</span><b className="num">{p.duracao(i.minutos)}</b>
                  <span className="tarefas-barra-espaco" />
                  {l ? <><span className="fraco">{(l.liquidado ? 'Banco de horas, já pago' : 'No banco de horas') + outroValor}</span>{!l.liquidado && botao('Tirar do banco', () => vm.tirarDoBanco(l))}</>
                    : <>{extra ? botao('Desconsiderar', () => vm.alternarExtra(d, i.posicao)) : menuDoAbono([i], 'Abonar')}{botao('Enviar ao banco', () => vm.paraOBanco(d, [i]))}</>}
                </li>
              );
            })}
            {semExtra.map(x => <li key={'sem' + x}><span className="badge badge-neutral">Hora extra desconsiderada</span><span className="tarefas-barra-espaco" />{botao('Voltar a contar', () => vm.alternarExtra(d, x))}</li>)}
          </ul>
        </section>
      )}

      <section className="ponto-bloco">
        <h4>Opções do dia</h4>
        <div className="ponto-grade">
          <Campo rotulo="Horário">
            <CampoEscolha rotulo="Horário do dia" valor={d.ajuste?.horario ?? 'escala'} opcoes={[{ valor: 'escala', rotulo: 'O da escala' }, ...vm.cadastro.horarios.map(h => ({ valor: h.id, rotulo: h.nome }))]}
              onMudar={v => void vm.opcoes(d, { horario: v === 'escala' ? undefined : v }, v === 'escala' ? 'voltou ao horário da escala' : 'trocou o horário para ' + (vm.cadastro.horarios.find(h => h.id === v)?.nome ?? v))} />
          </Campo>
          <Campo rotulo="Este dia é">
            <CampoEscolha rotulo="Este dia é" valor={d.ajuste?.incluir ?? 'normal'} opcoes={[{ valor: 'normal', rotulo: 'Normal' }, { valor: 'folga', rotulo: 'Folga' }, { valor: 'feriado', rotulo: 'Feriado' }]}
              onMudar={v => void vm.opcoes(d, { incluir: v === 'normal' ? undefined : v }, 'marcou o dia como ' + v)} />
          </Campo>
          {(d.dsr || d.ajuste?.dsr) && <Campo rotulo="DSR">
            <CampoEscolha rotulo="DSR" valor={d.ajuste?.dsr ?? 'auto'} opcoes={[{ valor: 'auto', rotulo: 'Pela regra' }, { valor: 'pagar', rotulo: 'Pagar' }, { valor: 'descontar', rotulo: 'Descontar' }]}
              onMudar={v => void vm.opcoes(d, { dsr: v === 'auto' ? undefined : v }, 'DSR: ' + (v === 'auto' ? 'pela regra' : v))} />
          </Campo>}
          {(d.extras > 0 || d.ajuste?.perExtra !== undefined) && <Campo rotulo="Percentual da extra">
            <div className="ponto-datas"><Numero valor={per} onMudar={setPer} rotulo="Percentual" />{botao('Usar', () => vm.opcoes(d, { perExtra: per }, 'extra a ' + per + '%'))}
              {d.ajuste?.perExtra !== undefined && <BotaoIcone icone="x" titulo="Voltar ao percentual da regra" onClick={() => void vm.opcoes(d, { perExtra: undefined }, 'extra pela regra')} />}</div>
          </Campo>}
        </div>
      </section>
    </JanelaDoPonto>
  );
}
