// O Simulador de jornada, a página aberta para mandar aos clientes (02/12/2026: o dono trouxe o simulador da EC 141, o fim
// da escala 6x1; "quero que seja um pagina separada do nads, e para mandar aos clientes"; "achei feio, muita informacao").
// Sem login e sem nada do sistema do escritório, no molde do formulário do Mandei: a regra em três botões, os três números
// da semana, um recado só, o cartão da semana com um selo por dia, o que ajustar (só quando há) e a explicação da nova
// regra num botão que abre a janela; o tutorial guiado da Área do Cliente (abre sozinho na primeira visita e volta no
// "Como usar"; 02/12/2026: "joga ela em um botao, ou algo assim, monta um tutorial tipo da area do cliente"). A tela só desenha: o estado está em useSimuladorDeJornada e as contas em dados/jornadaDeTrabalho.
import { Alerta, Icone, Interruptor, MarcaN, MenuSuspenso, Segmentado, useJanela, type NomeIcone } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
// o tutorial da Área do Cliente (o desenho dele está no cliente.css)
import { Tutorial } from '../../cliente/partes/Tutorial';
import '../../cliente/cliente.css';
import { PASSOS_DO_SIMULADOR } from '../dados/tutorial';
import { arrumarHora, DIAS_DA_SEMANA, FASES, horas, type Fase, type Tom } from '../dados/jornadaDeTrabalho';
import { maisGrave, useSimuladorDeJornada } from './useSimuladorDeJornada';

type Vm = ReturnType<typeof useSimuladorDeJornada>;

const CLASSE_DO_SELO: Record<Tom, string> = { bad: 'badge badge-bad', warn: 'badge badge-warn', info: 'badge badge-neutral', ok: 'badge badge-ok' };
const CAMPOS = ['Entrada', 'Saída para o almoço', 'Volta do almoço', 'Saída'] as const;
const OPCOES_DA_FASE: { valor: string; rotulo: string }[] = [
  { valor: '44', rotulo: '44h · hoje' },
  { valor: '42', rotulo: '42h · 16/12/26' },
  { valor: '40', rotulo: '40h · 16/12/27' },
];

/** a tela do celular (02/12/2026: "mobile ta ruim"): os dias viram blocos no lugar da tabela larga */
function useTelaEstreita(): boolean {
  const consulta = '(max-width: 720px)';
  const [estreita, setEstreita] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(consulta).matches);
  useEffect(() => {
    const m = matchMedia(consulta);
    const mudar = () => setEstreita(m.matches);
    m.addEventListener('change', mudar);
    return () => m.removeEventListener('change', mudar);
  }, []);
  return estreita;
}

export function SimuladorDeJornada() {
  const vm = useSimuladorDeJornada();
  const estreita = useTelaEstreita();
  // sem o tema de Natal nesta página (02/12/2026: "tira o modo de natal"): a classe volta ao sair, para o resto do nads
  useEffect(() => {
    const html = document.documentElement;
    const tinha = html.classList.contains('natal');
    html.classList.remove('natal');
    return () => { if (tinha) html.classList.add('natal'); };
  }, []);
  // a tela toda (02/12/2026: "aproveita o tamanho da tela")
  return (
    <div style={{ padding: estreita ? '12px 12px 48px' : '16px 32px 64px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 16px', borderBottom: '1px solid var(--border)' }}>
        <span className="brand-mark" aria-hidden="true"><MarcaN /></span><b>Nilma Contabilidade</b>
      </header>
      <header className="topbar"><div>
        <h2 className="page-title">Simulador de jornada</h2>
        <p className="page-desc">Lance os horários de uma semana e veja se a escala cabe na nova regra do fim da 6x1.</p>
      </div></header>

      <div className="tarefas-barra-topo">
        <span className="sim-regra"><Segmentado valor={String(vm.fase)} opcoes={OPCOES_DA_FASE.map(o => ({ ...o, rotulo: estreita ? o.rotulo.split(' · ')[0] : o.rotulo }))} onMudar={v => vm.setFase(Number(v) as Fase)} /></span>
        <button type="button" className="btn btn-outline sim-botao-regra" onClick={() => vm.setRegraAberta(true)}><Icone nome="scale" width={16} height={16} />A nova regra</button>
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-ghost" onClick={vm.abrirTutorial}><Icone nome="ajuda" width={16} height={16} />Como usar</button>
        {/* sem a explicação ao lado do nome (02/12/2026: "ta pequeno dms ta flicando as letras"): ela aparece embaixo dos horários */}
        <span className="sim-exemplos"><MenuSuspenso rotulo="Exemplos" icone="lampada" direita largura={280} dica="Carregar uma escala pronta"
          itens={vm.exemplos.map(e => ({ rotulo: e.nome, marcado: vm.exemplo?.id === e.id, onClick: () => vm.carregarExemplo(e.id) }))} /></span>
        <button type="button" className="btn btn-outline" onClick={vm.limpar}><Icone nome="lixeira" width={16} height={16} />Limpar</button>
      </div>

      <div className="sim-numeros"><Numeros vm={vm} /></div>
      {vm.recado && <Alerta naLinha tom={vm.recado.tom === 'ok' ? 'ok' : undefined} titulo={vm.recado.texto} texto={vm.recado.tom === 'ok' ? undefined : vm.recado.porque} />}
      <div className="sim-horarios" style={{ marginTop: 16 }}><CartaoDaSemana vm={vm} estreita={estreita} /></div>
      {vm.regraAberta && <JanelaDaRegra fase={vm.fase} fechar={() => vm.setRegraAberta(false)} />}
      {vm.tutorialAberto && <Tutorial passos={PASSOS_DO_SIMULADOR} abaAtual="simulador" irPara={() => undefined} onFechar={vm.fecharTutorial} />}
    </div>
  );
}

function Painel({ tom, icone, rotulo, valor, dica }: { tom: string; icone: NomeIcone; rotulo: string; valor: string; dica: string }) {
  return (
    <div className={'stat painel-numero painel-' + tom}>
      <span className="painel-numero-icone" aria-hidden="true"><Icone nome={icone} width={16} height={16} /></span>
      <p className="stat-label">{rotulo}</p>
      <p className="stat-value num">{valor}</p>
      <p className="hint dp-numero-dica">{dica}</p>
    </div>
  );
}

/** Os três números: o total, o que sobra (ou passa) do limite e os dias de descanso. */
function Numeros({ vm }: { vm: Vm }) {
  const s = vm.semana;
  const passou = s.saldo < 0;
  return (
    <div className="stat-grid dp-numeros" style={{ marginBottom: 0 }}>
      <Painel tom="info" icone="clock" rotulo="Total da semana" valor={horas(s.total)} dica={'limite de ' + vm.fase + 'h'} />
      <Painel tom={passou ? 'laranja' : 'ok'} icone={passou ? 'alert' : 'checkCircle'} rotulo={passou ? 'Passou do limite' : 'Ainda cabe'}
        valor={horas(Math.abs(s.saldo))} dica={passou ? 'são horas extras' : 'até o limite da semana'} />
      <Painel tom={s.descansos >= s.descansosExigidos ? 'ok' : 'aviso'} icone="calendar" rotulo="Dias de descanso" valor={String(s.descansos)}
        dica={'a regra de ' + vm.fase + 'h pede ' + s.descansosExigidos} />
    </div>
  );
}

/** O cartão da semana: os horários de cada dia, o total e um selo só (o mais grave); embaixo, o que ajustar. */
function CartaoDaSemana({ vm, estreita }: { vm: Vm; estreita: boolean }) {
  return (
    <section className="card dp-lista" style={{ margin: 0 }}>
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">Horários da semana</h3>
        {vm.exemplo && <span className="badge badge-neutral" title={vm.exemplo.explicacao}>Exemplo: {vm.exemplo.nome}</span>}
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-outline" onClick={vm.repetirSegunda} disabled={!vm.dias[0].some(Boolean)}
          title="Copia os horários de segunda para terça, quarta, quinta e sexta">
          <Icone nome="copiar" width={16} height={16} />Repetir segunda nos dias úteis
        </button>
        <span className="toggle-row" title="Ligue se a empresa tem acordo com o empregado ou convenção coletiva que compensa horas (banco de horas) ou prevê a escala 12x36.">
          Tem acordo ou convenção coletiva<Interruptor ligado={vm.acordo} onMudar={vm.alternarAcordo} rotulo="Tem acordo ou convenção coletiva" />
        </span>
      </div>
      {estreita ? <DiasEmBlocos vm={vm} /> : (
      <div className="table-wrap">
        <table className="table-compact dp-tabela">
          <thead>
            <tr><th>Dia</th>{CAMPOS.map(c => <th key={c}>{c}</th>)}<th className="num">Total</th><th /></tr>
          </thead>
          <tbody>
            {DIAS_DA_SEMANA.map((nome, i) => {
              const d = vm.semana.dias[i];
              return (
                <tr key={nome}>
                  <td><b>{nome}</b></td>
                  {CAMPOS.map((c, k) => (
                    <td key={c}><CampoHora valor={vm.dias[i][k]} rotulo={nome + ': ' + c} onMudar={v => vm.mudarHorario(i, k, v)} /></td>
                  ))}
                  <td className="num"><b>{d.descanso ? '—' : horas(d.total)}</b></td>
                  <td><SeloDoDia vm={vm} i={i} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      {vm.exemplo && <p className="hint" style={{ margin: 0, padding: '10px 16px', borderTop: '1px solid var(--border)' }}>{vm.exemplo.explicacao}</p>}
      {vm.ajustes.length > 0 && (
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
          <p className="dp-titulo">O que ajustar</p>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
            {vm.ajustes.map((a, n) => (
              <li key={n}><b>{DIAS_DA_SEMANA[a.dia]}:</b> {a.porque}{a.artigo && <span className="fraco"> ({a.artigo})</span>}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * A hora digitada (02/12/2026: "melhora essa selecao deixa a pessoa digitar"; o relógio do navegador abria uma lista de
 * horas e minutos): aceita "8", "830", "0800" ou "8:30" e arruma para 08:30 ao sair do campo. Com os quatro números,
 * arruma na hora e pula para o próximo campo. Hora que não existe fica com a borda vermelha e não entra na conta.
 * O reloginho ao lado abre a lista das horas de meia em meia (02/12/2026: "coloca a opcao de selecionar e digitar tambem").
 */
function CampoHora({ valor, onMudar, rotulo }: { valor: string; onMudar: (v: string) => void; rotulo: string }) {
  const [texto, setTexto] = useState(valor);
  const [errada, setErrada] = useState(false);
  const editando = useRef(false);
  useEffect(() => { if (!editando.current) { setTexto(valor); setErrada(false); } }, [valor]);
  const fixar = (t: string): boolean => {
    const h = arrumarHora(t);
    if (h == null) { setErrada(true); return false; }
    setErrada(false);
    setTexto(h);
    if (h !== valor) onMudar(h);
    return true;
  };
  const proximo = (el: HTMLInputElement) => {
    const todos = [...document.querySelectorAll<HTMLInputElement>('input[data-hora]')];
    todos[todos.indexOf(el) + 1]?.focus();
  };
  return (
    <span className="campo-data-cal" style={{ display: 'flex', width: '100%' }}>
    <input type="text" data-hora="" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="--:--" value={texto} aria-label={rotulo}
      aria-invalid={errada || undefined} title={errada ? 'Hora que não existe: use de 00:00 a 23:59' : undefined}
      style={{ minWidth: 72, fontVariantNumeric: 'tabular-nums', borderColor: errada ? 'var(--danger)' : undefined }}
      onFocus={e => { editando.current = true; e.target.select(); }}
      onBlur={e => { editando.current = false; fixar(e.target.value); }}
      onKeyDown={e => { if (e.key === 'Enter' && fixar(e.currentTarget.value)) proximo(e.currentTarget); }}
      onChange={e => {
        const t = e.target.value.replace(/[^0-9:hH.]/g, '');
        setTexto(t);
        setErrada(false);
        if (/^\d{4}$/.test(t) || /^\d{2}[:hH.]\d{2}$/.test(t)) { if (fixar(t)) proximo(e.target); }
        else if (t === '') onMudar('');
      }} />
      <MenuSuspenso rotulo="" icone="clock" semSeta className="icon-btn icon-btn-sm" dica="Escolher na lista" flutuante direita largura={120}
        conteudo={fechar => (
          <div style={{ maxHeight: 260, overflowY: 'auto' }} ref={centrarNaHora}>
            {HORAS_DA_LISTA.map(h => (
              <button key={h} type="button" className="popover-item" aria-current={h === valor || undefined} data-perto={h === maisPerto(valor) || undefined}
                onClick={() => { editando.current = false; fixar(h); fechar(); }}>
                <span className="popover-marca">{h === valor && <Icone nome="check" width={14} height={14} />}</span>
                <span className="popover-texto num">{h}</span>
              </button>
            ))}
          </div>
        )} />
    </span>
  );
}

/** a hora da lista mais perto da do campo (em branco: 08:00), para a lista abrir nela */
function maisPerto(valor: string): string {
  const [h, m] = (valor || '08:00').split(':').map(Number);
  return String(h).padStart(2, '0') + (m >= 30 ? ':30' : ':00');
}
/** a lista abre com a hora do campo no meio (o menu flutuante só tem tamanho depois do primeiro quadro) */
function centrarNaHora(el: HTMLDivElement | null): void {
  if (!el) return;
  requestAnimationFrame(() => {
    const alvo = el.querySelector<HTMLElement>('[data-perto]');
    if (alvo) el.scrollTop = alvo.offsetTop - el.clientHeight / 2 + alvo.offsetHeight / 2;
  });
}

/** as horas da lista do reloginho: de meia em meia hora */
const HORAS_DA_LISTA = Array.from({ length: 48 }, (_, k) => String(Math.floor(k / 2)).padStart(2, '0') + (k % 2 ? ':30' : ':00'));

function SeloDoDia({ vm, i }: { vm: Vm; i: number }) {
  const d = vm.semana.dias[i];
  const selo = maisGrave(d.avisos);
  return selo ? <span className={CLASSE_DO_SELO[selo.tom]} title={selo.porque}>{selo.selo}</span>
    : d.descanso ? <span className="badge badge-neutral">Descanso</span> : <span className="badge badge-ok">Ok</span>;
}

/** No celular: um bloco por dia, o nome, o total e o selo em cima e os quatro horários em 2 × 2. */
function DiasEmBlocos({ vm }: { vm: Vm }) {
  return (
    <div>
      {DIAS_DA_SEMANA.map((nome, i) => {
        const d = vm.semana.dias[i];
        return (
          <div key={nome} style={{ padding: '10px 12px', borderTop: i ? '1px solid var(--border)' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <b>{nome}</b><span style={{ flex: 1 }} /><b className="num">{d.descanso ? '—' : horas(d.total)}</b><SeloDoDia vm={vm} i={i} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {CAMPOS.map((c, k) => (
                <label key={c} style={{ display: 'grid', gap: 2 }}>
                  <span className="hint" style={{ margin: 0 }}>{c}</span>
                  <CampoHora valor={vm.dias[i][k]} rotulo={nome + ': ' + c} onMudar={v => vm.mudarHorario(i, k, v)} />
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A nova regra numa janela, pelo botão do alto ("joga ela em um botao"): as três fases, a escolhida marcada. */
function JanelaDaRegra({ fase, fechar }: { fase: Fase; fechar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
    <div ref={janela} className="modal" role="dialog" aria-modal="true" aria-label="A nova regra (fim da 6x1)" style={{ maxWidth: 520 }}>
      <button type="button" className="modal-x" aria-label="Fechar" onClick={fechar}><Icone nome="x" width={16} height={16} /></button>
      <h3>A nova regra (fim da 6x1)</h3>
      <ul style={{ margin: '8px 0 0', paddingLeft: 20, display: 'grid', gap: 10 }}>
        {FASES.map(f => (
          <li key={f.horas} style={{ opacity: f.horas === fase ? 1 : 0.8 }}>
            <b className="num">{f.horas}h</b> · <b>{f.periodo.toLowerCase()}</b>{f.horas === fase && <> <span className="badge badge-ok">escolhida</span></>}
            <br />{f.resumo}
          </li>
        ))}
      </ul>
      <p className="hint" style={{ marginTop: 12 }}>
        <b>Ficam de fora:</b> quem é PJ, os servidores públicos e quem tem nível superior e ganha 2,5 vezes o teto do INSS ou mais
        (salvo negociação coletiva). O salário não pode ser reduzido. É uma simulação: na dúvida, fale com o escritório.
        Fonte: <a href="https://www12.senado.leg.br/noticias/materias/2026/10/16/congresso-promulga-o-fim-da-escala-6x1-e-aposentadoria-de-agentes-de-saude" target="_blank" rel="noopener noreferrer">Agência Senado, 16/10/2026</a>.
      </p>
      <div className="modal-actions"><button type="button" className="btn btn-primary" onClick={fechar}>Entendi</button></div>
    </div>
    </div>
  );
}
