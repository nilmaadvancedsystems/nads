// Os campos das Regras, dos Horários e das Escalas do ponto (a janela é a das Configurações).
import { ponto as p } from '@nads/core';
import { BotaoIcone, CampoDataComCalendario, CampoEscolha, ConfigLinha, Interruptor, Segmentado } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { Campo, Hora, Numero } from './partes';
import { isoDe } from './usePonto';

const Bloco = ({ titulo, children }: { titulo: string; children: ReactNode }) => <section className="ponto-bloco"><h4>{titulo}</h4>{children}</section>;
const Chave = ({ titulo, descricao, ligado, mudar }: { titulo: string; descricao?: string; ligado: boolean; mudar: (v: boolean) => void }) => (
  <ConfigLinha titulo={titulo} descricao={descricao}><Interruptor ligado={ligado} rotulo={titulo} onMudar={() => mudar(!ligado)} /></ConfigLinha>
);
const trocar = <T,>(l: readonly T[], i: number, v: T): T[] => l.map((x, k) => (k === i ? v : x));
const DIAS_DE_EXTRA = { util: 'Dia útil', sabado: 'Sábado', domingo: 'Domingo', feriado: 'Feriado', folga: 'Folga' } as const;
const DSR = { sabado: 'Sábado', domingo: 'Domingo', feriado: 'Feriado', folga: 'Folga' } as const;
const chaves = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][];

export function EditorDaDefinicao({ d, mudar }: { d: p.DefinicaoDoPonto; mudar: (parte: Partial<p.DefinicaoDoPonto>) => void }) {
  const faixa = (k: p.TipoDeDia, parte: Partial<p.FaixaDeExtra>) => mudar({ faixas: { ...d.faixas, [k]: { ...d.faixas[k], ...parte } } });
  const mensal = d.mensal;
  return (
    <>
      <Bloco titulo="Tolerância">
        <Chave titulo="Usar a tolerância da CLT" descricao="Até 5 minutos por batida e 10 no dia (art. 58)." ligado={d.tolClt} mudar={tolClt => mudar({ tolClt })} />
        {!d.tolClt && <>
          <table className="dp-tabela"><thead><tr><th>Minutos</th><th>1ª</th><th>2ª</th><th>3ª</th><th>4ª</th></tr></thead><tbody>
            <tr><td>Entrada</td>{d.tolEntrada.map((v, i) => <td key={i}><Numero valor={v} rotulo={'Tolerância da entrada ' + (i + 1)} onMudar={n => mudar({ tolEntrada: trocar(d.tolEntrada, i, n) })} /></td>)}</tr>
            <tr><td>Saída</td>{d.tolSaida.map((v, i) => <td key={i}><Numero valor={v} rotulo={'Tolerância da saída ' + (i + 1)} onMudar={n => mudar({ tolSaida: trocar(d.tolSaida, i, n) })} /></td>)}</tr>
          </tbody></table>
          <Campo rotulo="Hora extra, em minutos"><Numero valor={d.tolExtra} rotulo="Tolerância da hora extra" onMudar={tolExtra => mudar({ tolExtra })} /></Campo>
          <Chave titulo="Somar os atrasos do dia" descricao="A tolerância vale para a soma do dia, e não para cada batida." ligado={d.atrasoDiario} mudar={atrasoDiario => mudar({ atrasoDiario })} />
          <Chave titulo="Somar as extras do dia" ligado={d.extraDiario} mudar={extraDiario => mudar({ extraDiario })} />
        </>}
      </Bloco>
      <Bloco titulo="Pausas no meio do expediente">
        <Chave titulo="Reconhecer as pausas" descricao="Ligado, uma pausa curta desconta só o tempo dela. Desligado, conta como no Expert: a segunda batida é sempre o almoço." ligado={d.pausas === 'reconhecer'} mudar={v => mudar({ pausas: v ? 'reconhecer' : 'posicao' })} />
      </Bloco>
      <Bloco titulo="Percentual da hora extra">
        <table className="dp-tabela"><thead><tr><th>Dia</th><th>Percentual</th><th>Só até (horas)</th><th>Depois disso</th></tr></thead><tbody>
          {chaves(DIAS_DE_EXTRA).map(([k, nome]) => <tr key={k}><td>{nome}</td><td><Numero valor={d.faixas[k].per1} rotulo={nome + ', percentual'} onMudar={per1 => faixa(k, { per1 })} /></td>
            <td><Hora valor={d.faixas[k].ate} rotulo={nome + ', até'} onMudar={ate => faixa(k, { ate })} /></td><td>{d.faixas[k].ate !== null && <Numero valor={d.faixas[k].per2} rotulo={nome + ', depois'} onMudar={per2 => faixa(k, { per2 })} />}</td></tr>)}
        </tbody></table>
        <Chave titulo="Faixas pelo total do período" descricao="No lugar das faixas de cada dia." ligado={!!mensal} mudar={v => mudar({ mensal: v ? { faixas: [{ ate: null, per: 50 }], separarFeriado: true, separarFolga: true } : null })} />
        {mensal && <>
          {mensal.faixas.map((f, i) => <div key={i + '-' + mensal.faixas.length} className="ponto-datas"><Numero valor={f.per} rotulo={'Percentual da faixa ' + (i + 1)} onMudar={per => mudar({ mensal: { ...mensal, faixas: trocar(mensal.faixas, i, { ...f, per }) } })} /><span className="fraco">% até</span>
            <Hora valor={f.ate} rotulo={'Horas da faixa ' + (i + 1)} onMudar={ate => mudar({ mensal: { ...mensal, faixas: trocar(mensal.faixas, i, { ...f, ate }) } })} /><span className="fraco">horas (vazio: o resto)</span>
            {mensal.faixas.length > 1 && <BotaoIcone pequeno icone="lixeira" titulo="Tirar a faixa" onClick={() => mudar({ mensal: { ...mensal, faixas: mensal.faixas.filter((_, k) => k !== i) } })} />}
            {i === mensal.faixas.length - 1 && i < 4 && <BotaoIcone pequeno icone="plus" titulo="Mais uma faixa" onClick={() => mudar({ mensal: { ...mensal, faixas: [...mensal.faixas, { ate: null, per: 100 }] } })} />}</div>)}
          <Chave titulo="Feriado fica à parte" ligado={mensal.separarFeriado} mudar={separarFeriado => mudar({ mensal: { ...mensal, separarFeriado } })} />
          <Chave titulo="Sábado, domingo e folga ficam à parte" ligado={mensal.separarFolga} mudar={separarFolga => mudar({ mensal: { ...mensal, separarFolga } })} />
        </>}
      </Bloco>
      <Bloco titulo="Adicional noturno">
        <div className="ponto-grade">
          <Campo rotulo="Começa"><Hora relogio valor={d.noturno.inicio} rotulo="Começo do noturno" onMudar={v => mudar({ noturno: { ...d.noturno, inicio: v ?? 1320 } })} /></Campo>
          <Campo rotulo="Termina"><Hora relogio valor={d.noturno.fim} rotulo="Fim do noturno" onMudar={v => mudar({ noturno: { ...d.noturno, fim: v ?? 300 } })} /></Campo>
          <Campo rotulo="Minutos de cada hora"><Numero valor={d.noturno.hora} rotulo="Minutos da hora noturna" onMudar={hora => mudar({ noturno: { ...d.noturno, hora } })} /></Campo>
        </div>
      </Bloco>
      <Bloco titulo="Descanso semanal (DSR)">
        <div className="ponto-grade">{chaves(DSR).map(([k, nome]) => <Campo key={k} rotulo={nome}><Hora valor={d.dsr[k]} rotulo={'DSR de ' + nome} onMudar={v => mudar({ dsr: { ...d.dsr, [k]: v ?? 0 } })} /></Campo>)}</div>
        <Chave titulo="Descontar o DSR de quem faltou na semana" ligado={d.descontaDsr} mudar={descontaDsr => mudar({ descontaDsr })} />
        {d.descontaDsr && <Campo rotulo="Falta tolerada, em horas"><Hora valor={d.tolDsr} rotulo="Falta tolerada" onMudar={v => mudar({ tolDsr: v ?? 0 })} /></Campo>}
      </Bloco>
    </>
  );
}

export function EditorDoHorario({ h, mudar }: { h: p.HorarioDoPonto; mudar: (parte: Partial<p.HorarioDoPonto>) => void }) {
  // depois da meia-noite, a hora continua contando
  const gravar = (l: readonly number[]) => { let antes = -1; mudar({ pontos: l.map(x => { const v = x % p.DIA; antes = v < antes ? v + p.DIA : v; return antes; }) }); };
  return (
    <>
      <Campo rotulo="Batidas previstas"><Segmentado valor={String(h.pontos.length)} opcoes={['2', '4', '6', '8'].map(n => ({ valor: n, rotulo: n }))}
        onMudar={n => { const ultimo = h.pontos.at(-1) ?? 480; gravar(Array.from({ length: Number(n) }, (_, i) => h.pontos[i] ?? ultimo + (i - h.pontos.length + 1) * 60)); }} /></Campo>
      <div className="ponto-batidas">{h.pontos.map((x, i) => <label key={i + '-' + h.pontos.length}><span>{i % 2 ? 'Saída' : 'Entrada'}</span><Hora relogio valor={x} rotulo={(i % 2 ? 'Saída ' : 'Entrada ') + (Math.floor(i / 2) + 1)} onMudar={v => { if (v !== null) gravar(trocar(h.pontos, i, v)); }} /></label>)}</div>
      <p className="fraco">Carga do dia: <b className="num">{p.duracao(p.cargaDoHorario(h))}</b></p>
      {h.pontos.slice(2).filter((_, i) => i % 2 === 0).map((_, i) => <Chave key={i} titulo={(i + 1) + 'º intervalo conta como trabalhado'} ligado={!!h.intervaloPago[i]} mudar={v => mudar({ intervaloPago: trocar([false, false, false].map((x, k) => h.intervaloPago[k] ?? x), i, v) })} />)}
      <Campo rotulo="Virada do dia"><Hora relogio valor={h.virada} rotulo="Virada do dia" onMudar={v => mudar({ virada: v ?? 0 })} /></Campo>
      <p className="fraco">A batida antes dessa hora conta no dia anterior. Use em horário que passa da meia-noite.</p>
    </>
  );
}

const SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function Dia({ dia, mudar, horarios, rotulo }: { dia: p.DiaDaEscala; mudar: (d: p.DiaDaEscala) => void; horarios: readonly p.HorarioDoPonto[]; rotulo: string }) {
  return (
    <>
      <CampoEscolha rotulo={rotulo} valor={dia.tipo === 'horario' ? 'h-' + dia.horario : dia.tipo} opcoes={[{ valor: 'folga', rotulo: 'Folga' }, { valor: 'carga', rotulo: 'Só a carga de horas' }, ...horarios.map(h => ({ valor: 'h-' + h.id, rotulo: h.nome + ' (' + h.pontos.map(p.horaCerta).join(' ') + ')' }))]}
        onMudar={v => mudar(v === 'folga' ? { tipo: 'folga' } : v === 'carga' ? { tipo: 'carga', minutos: 480 } : { tipo: 'horario', horario: v.slice(2) })} />
      {dia.tipo === 'carga' ? <Hora valor={dia.minutos} rotulo={rotulo + ', horas'} onMudar={v => mudar({ tipo: 'carga', minutos: v ?? 0 })} /> : <span className="num fraco">{p.duracao(p.cargaDoDia(dia, horarios))}</span>}
    </>
  );
}

export function EditorDaEscala({ e, mudar, horarios }: { e: p.EscalaDoPonto; mudar: (parte: Partial<p.EscalaDoPonto>) => void; horarios: readonly p.HorarioDoPonto[] }) {
  const [inicio, setInicio] = useState(p.dataBr(e.inicio));
  return (
    <>
      <Segmentado valor={e.tipo} onMudar={tipo => mudar({ tipo })} opcoes={[{ valor: 'fixa', rotulo: 'Fixa' }, { valor: 'flexivel', rotulo: 'Flexível' }, { valor: 'ciclica', rotulo: 'Cíclica' }, { valor: 'livre', rotulo: 'Livre' }]} />
      {(e.tipo === 'fixa' || e.tipo === 'flexivel') && <>
        <div className="ponto-dias">{SEMANA.map((nome, i) => <div key={nome}><span>{nome}</span><Dia rotulo={nome} dia={e.semana[i] ?? { tipo: 'folga' }} horarios={horarios} mudar={d => mudar({ semana: SEMANA.map((_, k) => (k === i ? d : e.semana[k] ?? { tipo: 'folga' })) })} /></div>)}</div>
        <p className="fraco">Por semana: <b className="num">{p.duracao(e.semana.reduce((s, d) => s + p.cargaDoDia(d, horarios), 0))}</b></p>
      </>}
      {e.tipo === 'ciclica' && <>
        <Campo rotulo="Primeiro dia do ciclo"><CampoDataComCalendario valor={inicio} rotulo="Primeiro dia do ciclo" onMudar={v => { setInicio(v); mudar({ inicio: isoDe(v) }); }} /></Campo>
        <div className="ponto-dias">{e.ciclo.map((c, i) => <div key={i + '-' + e.ciclo.length}><span className="ponto-datas"><Numero valor={c.dias} rotulo={'Dias da parte ' + (i + 1)} onMudar={n => mudar({ ciclo: trocar(e.ciclo, i, { ...c, dias: Math.floor(n) }) })} /></span><Dia rotulo={'Parte ' + (i + 1)} dia={c.dia} horarios={horarios} mudar={dia => mudar({ ciclo: trocar(e.ciclo, i, { ...c, dia }) })} />
          <BotaoIcone pequeno icone="lixeira" titulo="Tirar a parte" onClick={() => mudar({ ciclo: e.ciclo.filter((_, k) => k !== i) })} /></div>)}</div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => mudar({ ciclo: [...e.ciclo, { dias: 1, dia: { tipo: 'folga' } }] })}>Mais uma parte do ciclo</button>
        <Chave titulo="A folga do ciclo paga DSR" ligado={e.pagaDsr} mudar={pagaDsr => mudar({ pagaDsr })} />
      </>}
      {e.tipo === 'livre' && <>
        <Chave titulo="Sábado é descanso" ligado={e.livre.sabado} mudar={sabado => mudar({ livre: { ...e.livre, sabado } })} />
        <Chave titulo="Domingo é descanso" ligado={e.livre.domingo} mudar={domingo => mudar({ livre: { ...e.livre, domingo } })} />
        <Chave titulo="Feriado é descanso" ligado={e.livre.feriado} mudar={feriado => mudar({ livre: { ...e.livre, feriado } })} />
        <Chave titulo="Contar o adicional noturno" ligado={e.livre.noturno} mudar={noturno => mudar({ livre: { ...e.livre, noturno } })} />
      </>}
      {(e.tipo === 'livre' || e.tipo === 'flexivel') && <Campo rotulo="Virada do dia"><Hora relogio valor={e.virada} rotulo="Virada do dia" onMudar={v => mudar({ virada: v ?? 0 })} /></Campo>}
    </>
  );
}
