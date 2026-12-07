// O Simulador de jornada, a página aberta para mandar aos clientes (02/12/2026: o dono trouxe o simulador da EC 141, o fim
// da escala 6x1; "quero que seja um pagina separada do nads, e para mandar aos clientes"; "achei feio, muita informacao").
// Sem login e sem nada do sistema do escritório, no molde do formulário do Mandei: a regra em três botões, os três números
// da semana, um recado só, o cartão da semana com um selo por dia, o que ajustar (só quando há) e a explicação da nova
// regra num botão que abre a janela; o tutorial guiado da Área do Cliente (abre sozinho na primeira visita e volta no
// "Como usar"; 02/12/2026: "joga ela em um botao, ou algo assim, monta um tutorial tipo da area do cliente").
// 04/12/2026 ("vamos melhorar o simulador"; o dono marcou as quatro ideias e pediu as férias e as referências — Sebrae,
// Caltrab, Pontotel): vários funcionários, cada um com nome e salário; o tipo de cada dia (férias, feriado, atestado); o
// custo das horas extras no mês; a mesma escala nas três fases com o que mudar; o link para compartilhar e o PDF.
// 04/12/2026 ("o cliente queria poder fazer mensal"): Semana ou Mês no alto; o mês é um calendário (de segunda a domingo)
// em que cada dia mostra o horário, o total e o selo, e o clique abre a janela do dia para mudar só ele.
// 04/12/2026 ("so ficou feio"; "tem como fazer em etapas"): em 4 etapas, uma de cada vez, com a barra de passos do registro
// do funcionário da Área do Cliente (o ✓ na etapa vista) e o Voltar/Continuar: 1) o funcionário (nome, salário e acordo),
// 2) a regra (44h, 42h ou 40h, com a explicação à vista), 3) os horários (semana ou mês), 4) o resultado (os números, o que
// ajustar, o antes e depois, todos os funcionários e o mandar para o escritório).
// A tela só desenha: o estado está em useSimuladorDeJornada e as contas em dados/.
import { Alerta, Icone, Interruptor, MarcaN, MenuSuspenso, Segmentado, SeletorMes, useJanela, useRetorno, type ItemMenu, type NomeIcone } from '@nads/ui';
import { nomeDoMes, type DiaMontado } from '../dados/mes';
import type { DiaConferido } from '../dados/jornadaDeTrabalho';
import type { Modo } from './useSimuladorDeJornada';
import { imprimirHtml } from '../../tarefas/telas/dp/imprimirHtml';
import { relatorioParaImprimir } from './relatorioParaImprimir';
import { useEffect, useRef, useState } from 'react';
// o tutorial da Área do Cliente (o desenho dele está no cliente.css)
import { Tutorial } from '../../cliente/partes/Tutorial';
import '../../cliente/cliente.css';
import { passosDoSimulador } from '../dados/tutorial';
import { arrumarHora, DIAS_DA_SEMANA, FASES, hojeIso, horas, reais, semHorario, TIPOS_DO_DIA, type Fase, type TipoDoDia, type Tom } from '../dados/jornadaDeTrabalho';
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
  // a tela toda (02/12/2026: "aproveita o tamanho da tela"), uma etapa de cada vez
  const etapa = vm.etapa;
  return (
    <div style={{ padding: estreita ? '12px 12px 48px' : '16px 32px 64px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 16px', borderBottom: '1px solid var(--border)' }}>
        <span className="brand-mark" aria-hidden="true"><MarcaN /></span><b>Nilma Contabilidade</b>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-ghost" onClick={vm.abrirTutorial}><Icone nome="ajuda" width={16} height={16} />Como usar</button>
      </header>
      <header className="topbar"><div>
        <h2 className="page-title">Simulador de jornada</h2>
        <p className="page-desc">Veja, em 4 etapas, se a escala da empresa cabe na nova regra do fim da 6x1 e quanto custa o que passar.</p>
      </div></header>

      <BarraDasEtapas vm={vm} />

      <div style={{ marginTop: 16 }}>
        {etapa === 0 && <EtapaFuncionario vm={vm} />}
        {etapa === 1 && <EtapaRegra vm={vm} estreita={estreita} />}
        {etapa === 2 && <EtapaHorarios vm={vm} estreita={estreita} />}
        {etapa === 3 && <EtapaResultado vm={vm} />}
      </div>

      {/* Voltar e Continuar, como no registro do funcionário da Área do Cliente */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
        {etapa > 0 ? <button type="button" className="btn btn-outline" onClick={() => vm.irParaEtapa(etapa - 1)}><Icone nome="chevronLeft" width={16} height={16} />Voltar</button> : <span />}
        <span style={{ flex: 1 }} />
        <span className="hint" style={{ margin: 0 }}>Etapa {etapa + 1} de {ETAPAS.length}</span>
        {etapa < ETAPAS.length - 1
          ? <button type="button" className="btn btn-primary" onClick={() => vm.irParaEtapa(etapa + 1)}>Continuar<Icone nome="chevronRight" width={16} height={16} /></button>
          : <button type="button" className="btn btn-outline" onClick={() => vm.irParaEtapa(2)}><Icone nome="lapis" width={16} height={16} />Mudar os horários</button>}
      </div>

      {vm.diaAberto && <JanelaDoDia vm={vm} data={vm.diaAberto} />}
      {vm.tutorialAberto && <Tutorial passos={passosDoSimulador(vm.modo)} abaAtual={ETAPAS[etapa].id} irPara={id => vm.irParaEtapa(Math.max(0, ETAPAS.findIndex(e => e.id === id)))} onFechar={vm.fecharTutorial} />}
    </div>
  );
}

/** as 4 etapas (04/12/2026: "tem como fazer em etapas") */
const ETAPAS = [
  { id: 'funcionario', rotulo: 'Funcionário' },
  { id: 'regra', rotulo: 'Regra' },
  { id: 'horarios', rotulo: 'Horários' },
  { id: 'resultado', rotulo: 'Resultado' },
] as const;

/** a barra das etapas: a do registro do funcionário da Área do Cliente (o número, ou o ✓ da etapa vista, e o nome); tocar leva à etapa */
function BarraDasEtapas({ vm }: { vm: Vm }) {
  return (
    <div className="cli-app" style={{ minHeight: 0, background: 'none' }}>
      <ol className="cli-pa-passos sim-etapas" aria-label="As etapas do simulador">
        {ETAPAS.map((e, i) => (
          <li key={e.id} className={(i === vm.etapa ? 'agora' : '') + (i < vm.etapa ? ' pronto' : '')}>
            <button type="button" aria-current={i === vm.etapa ? 'step' : undefined} onClick={() => vm.irParaEtapa(i)}>
              <i aria-hidden="true">{i < vm.etapa ? <Icone nome="check" width={12} height={12} /> : i + 1}</i>
              <span>{e.rotulo}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Etapa 1: quem é o funcionário (ou o cargo), o salário (só para o custo) e se há acordo ou convenção. */
function EtapaFuncionario({ vm }: { vm: Vm }) {
  const itens: ItemMenu[] = [
    ...vm.funcionarios.map(x => ({ rotulo: x.nome, marcado: x.id === vm.funcionario.id, onClick: () => vm.escolher(x.id) })),
    'separador',
    { rotulo: 'Novo funcionário', icone: 'plus', onClick: vm.novo },
    { rotulo: 'Duplicar a escala deste', icone: 'copiar', onClick: vm.duplicar },
    ...(vm.funcionarios.length > 1 ? [{ rotulo: 'Excluir este funcionário', icone: 'lixeira' as NomeIcone, perigo: true, onClick: () => vm.excluir(vm.funcionario.id) }] : []),
  ];
  return (
    <section className="card sim-funcionario" style={{ margin: 0 }}>
      <div className="card-head">
        <h3>Quem você quer simular?</h3>
        <span style={{ flex: 1 }} />
        <MenuSuspenso rotulo={vm.funcionarios.length > 1 ? vm.funcionarios.length + ' funcionários' : 'Outro funcionário'} icone="equipe" direita itens={itens} dica="Trocar, criar ou duplicar a escala de um funcionário" />
      </div>
      <div className="field">
        <label htmlFor="sim-nome">Nome ou cargo</label>
        <input id="sim-nome" type="text" value={vm.funcionario.nome} onChange={e => vm.setNome(e.target.value)} placeholder="Ex.: Caixa, Maria, Estoque" />
      </div>
      <div className="field">
        <label htmlFor="sim-salario">Salário (opcional)</label>
        <input id="sim-salario" type="text" inputMode="decimal" value={vm.funcionario.salario} onChange={e => vm.setSalario(e.target.value)} placeholder="Ex.: 2.500,00" style={{ maxWidth: 240 }} />
        <p className="hint">Só para mostrar quanto custam as horas extras. Fica neste navegador.</p>
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <span className="toggle-row" style={{ color: 'var(--ink)' }}>
          <b>Tem acordo ou convenção coletiva?</b><Interruptor ligado={vm.acordo} onMudar={vm.alternarAcordo} rotulo="Tem acordo ou convenção coletiva" />
        </span>
        <p className="hint">Ligue se a empresa tem banco de horas, compensação ou a escala 12x36 no acordo com o empregado ou na convenção do sindicato.</p>
      </div>
    </section>
  );
}

/** Etapa 2: a regra, com as três fases à vista. */
function EtapaRegra({ vm, estreita }: { vm: Vm; estreita: boolean }) {
  return (
    <section className="card sim-regra" style={{ margin: 0 }}>
      <div className="card-head"><h3>Qual regra você quer simular?</h3></div>
      <Segmentado valor={String(vm.fase)} opcoes={OPCOES_DA_FASE.map(o => ({ ...o, rotulo: estreita ? o.rotulo.split(' · ')[0] : o.rotulo }))} onMudar={v => vm.setFase(Number(v) as Fase)} />
      <ul style={{ margin: '16px 0 0', paddingLeft: 20, display: 'grid', gap: 10 }}>
        {FASES.map(f => (
          <li key={f.horas} style={{ opacity: f.horas === vm.fase ? 1 : 0.7 }}>
            <b className="num">{f.horas}h</b> · <b>{f.periodo.toLowerCase()}</b>{f.horas === vm.fase && <> <span className="badge badge-ok">escolhida</span></>}
            <br />{f.resumo}
          </li>
        ))}
      </ul>
      <p className="hint" style={{ marginTop: 12 }}>
        <b>Ficam de fora:</b> quem é PJ, os servidores públicos e quem tem nível superior e ganha 2,5 vezes o teto do INSS ou mais
        (salvo negociação coletiva). O salário não pode ser reduzido. É uma simulação: na dúvida, fale com o escritório.
        Fonte: <a href="https://www12.senado.leg.br/noticias/materias/2026/10/16/congresso-promulga-o-fim-da-escala-6x1-e-aposentadoria-de-agentes-de-saude" target="_blank" rel="noopener noreferrer">Agência Senado, 16/10/2026</a>.
      </p>
    </section>
  );
}

/** Etapa 3: os horários da semana ou o calendário do mês. */
function EtapaHorarios({ vm, estreita }: { vm: Vm; estreita: boolean }) {
  const s = vm.semana;
  return (
    <>
      <div className="tarefas-barra-topo">
        {/* de quem são os horários (07/12/2026: "coloca para mostrar o funcionario selecionado"), e dá para trocar aqui */}
        <MenuSuspenso icone="equipe" dica="De quem são estes horários: clique para trocar" titulo="Funcionário selecionado"
          rotulo={<b style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vm.funcionario.nome.trim() || 'Sem nome'}</b>}
          itens={[
            ...vm.funcionarios.map(x => ({ rotulo: x.nome.trim() || 'Sem nome', marcado: x.id === vm.funcionario.id, onClick: () => vm.escolher(x.id) })),
            'separador',
            { rotulo: 'Novo funcionário', icone: 'plus', onClick: vm.novo },
          ]} />
        <span className="sim-modo"><Segmentado valor={vm.modo} opcoes={[{ valor: 'semana', rotulo: 'Uma semana' }, { valor: 'mes', rotulo: 'O mês inteiro' }]} onMudar={v => vm.setModo(v as Modo)} /></span>
        {vm.modo === 'mes' && <SeletorMes rotulo="Mês" valor={vm.mesEscolhido} onMudar={vm.setMes} />}
        <span className="tarefas-barra-espaco" />
        {vm.modo === 'semana' ? (
          <>
            {/* sem a explicação ao lado do nome (02/12/2026: "ta pequeno dms ta flicando as letras"): ela aparece embaixo dos horários */}
            <span className="sim-exemplos"><MenuSuspenso rotulo="Exemplos" icone="lampada" direita largura={280} dica="Carregar uma escala pronta"
              itens={vm.exemplos.map(e => ({ rotulo: e.nome, marcado: vm.exemplo?.id === e.id, onClick: () => vm.carregarExemplo(e.id) }))} /></span>
            <button type="button" className="btn btn-outline" onClick={vm.limpar} title="Apaga os horários deste funcionário"><Icone nome="lixeira" width={16} height={16} />Limpar</button>
          </>
        ) : vm.mudadosNoMes > 0 && (
          <button type="button" className="btn btn-outline" onClick={vm.voltarMes} title="Desfaz o que foi mudado nos dias deste mês">
            <Icone nome="girar" width={16} height={16} />Desfazer as mudanças do mês ({vm.mudadosNoMes})
          </button>
        )}
      </div>
      {vm.modo === 'semana' ? (
        <>
          {/* o resultado na hora, numa linha (o resto fica na etapa Resultado) */}
          <p className="hint sim-numeros" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 'var(--fs-14)' }}>
            <span>Semana de <b className="num">{horas(s.total)}</b> de <b className="num">{horas(s.limite)}</b></span>
            {vm.recado && <span className={CLASSE_DO_SELO[vm.recado.tom]} title={vm.recado.porque}>{vm.recado.tom === 'ok' ? 'Cabe' : vm.recado.selo}</span>}
          </p>
          <div className="sim-horarios"><CartaoDaSemana vm={vm} estreita={estreita} /></div>
        </>
      ) : <div className="sim-horarios"><CalendarioDoMes vm={vm} estreita={estreita} /></div>}
    </>
  );
}

/** Etapa 4: o resultado — os números, o recado, o que ajustar, o antes e depois, todos os funcionários e o mandar. */
function EtapaResultado({ vm }: { vm: Vm }) {
  const ajustes = vm.modo === 'mes'
    ? vm.mesConferido.semanas.flatMap(s => s.dias.flatMap((d, i) => (d.noMes ? s.conferida.dias[i].avisos.filter(a => a.tom === 'bad' || a.tom === 'warn').map(a => ({ ...a, quando: DIAS_DA_SEMANA[i] + ', ' + dataCurta(d.data) })) : [])))
    : vm.ajustes.map(a => ({ ...a, quando: DIAS_DA_SEMANA[a.dia] }));
  return (
    <>
      <p className="hint" style={{ margin: '0 0 8px', fontSize: 'var(--fs-14)' }}>
        <b>{vm.funcionario.nome}</b> · regra de {vm.fase}h · {vm.modo === 'mes' ? nomeDoMes(vm.mesEscolhido) : 'uma semana'}{vm.acordo ? ' · com acordo ou convenção' : ''}
      </p>
      <div className="sim-numeros">{vm.modo === 'mes' ? <NumerosDoMes vm={vm} /> : <Numeros vm={vm} />}</div>
      {vm.modo === 'semana' && vm.recado && <Alerta naLinha tom={vm.recado.tom === 'ok' ? 'ok' : undefined} titulo={vm.recado.texto} texto={vm.recado.tom === 'ok' ? undefined : vm.recado.porque + (vm.recado.artigo ? ' (' + vm.recado.artigo + ')' : '')} />}
      {ajustes.length > 0 && (
        <section className="card" style={{ margin: '16px 0 0' }}>
          <div className="card-head"><h3>O que ajustar</h3><span className="badge badge-neutral">{ajustes.length}</span></div>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
            {ajustes.slice(0, 30).map((a, n) => (
              <li key={n}><b>{a.quando}:</b> {a.porque}{a.artigo && <span className="fraco"> ({a.artigo})</span>}</li>
            ))}
          </ul>
        </section>
      )}
      {vm.modo === 'semana' && <div className="sim-comparar" style={{ marginTop: 16 }}><AntesEDepois vm={vm} /></div>}
      {vm.funcionarios.length > 1 && <div style={{ marginTop: 16 }}><TodosOsFuncionarios vm={vm} /></div>}
      <div className="sim-compartilhar" style={{ marginTop: 16 }}><Compartilhar vm={vm} /></div>
    </>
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
      <Painel tom="info" icone="clock" rotulo="Total da semana" valor={horas(s.total)}
        dica={s.abonados ? 'limite de ' + horas(s.limite) + ' (' + vm.fase + 'h menos ' + horas(s.descontoDoLimite) + ' de férias, feriado ou atestado)' : 'limite de ' + vm.fase + 'h'} />
      <Painel tom={passou ? 'laranja' : 'ok'} icone={passou ? 'alert' : 'checkCircle'} rotulo={passou ? 'Passou do limite' : 'Ainda cabe'}
        valor={horas(Math.abs(s.saldo))} dica={passou ? 'são horas extras' : 'até o limite da semana'} />
      <Painel tom={s.descansos >= s.descansosExigidos ? 'ok' : 'aviso'} icone="calendar" rotulo="Dias de descanso" valor={String(s.descansos)}
        dica={'a regra de ' + vm.fase + 'h pede ' + s.descansosExigidos} />
      {/* o custo das horas extras (04/12/2026): só com o salário; sem ele, o convite para informar */}
      {vm.salario > 0 ? (
        <Painel tom={vm.custo.custoNoMes > 0 ? 'laranja' : 'ok'} icone="dinheiro" rotulo="Horas extras no mês" valor={reais(vm.custo.custoNoMes)}
          dica={'hora a ' + reais(vm.custo.valorDaHora) + ' (salário ÷ ' + vm.fase * 5 + '); a extra, ' + reais(vm.custo.valorDaHoraExtra)} />
      ) : (
        <Painel tom="neutro" icone="dinheiro" rotulo="Horas extras no mês" valor={horas(Math.round(vm.custo.extrasNoMes))} dica="informe o salário para ver quanto custam" />
      )}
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
                  <td><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b>{nome}</b><TipoDoDiaMenu vm={vm} i={i} /></span></td>
                  {CAMPOS.map((c, k) => (
                    <td key={c}><CampoHora valor={vm.dias[i][k]} rotulo={nome + ': ' + c} desligado={semHorario(vm.tipos[i])} onMudar={v => vm.mudarHorario(i, k, v)} /></td>
                  ))}
                  <td className="num"><b>{d.total ? horas(d.total) : '—'}</b></td>
                  <td><SeloDoDia vm={vm} i={i} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      {vm.exemplo && <p className="hint" style={{ margin: 0, padding: '10px 16px', borderTop: '1px solid var(--border)' }}>{vm.exemplo.explicacao}</p>}
    </section>
  );
}

/**
 * A hora digitada (02/12/2026: "melhora essa selecao deixa a pessoa digitar"; o relógio do navegador abria uma lista de
 * horas e minutos): aceita "8", "830", "0800" ou "8:30" e arruma para 08:30 ao sair do campo. Com os quatro números,
 * arruma na hora e pula para o próximo campo. Hora que não existe fica com a borda vermelha e não entra na conta.
 * O reloginho ao lado abre a lista das horas de meia em meia (02/12/2026: "coloca a opcao de selecionar e digitar tambem").
 */
function CampoHora({ valor, onMudar, rotulo, desligado }: { valor: string; onMudar: (v: string) => void; rotulo: string; /** dia de folga, férias ou atestado */ desligado?: boolean }) {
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
    <input type="text" data-hora="" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="--:--" value={desligado ? '' : texto} aria-label={rotulo} disabled={desligado}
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
      {!desligado && <MenuSuspenso rotulo="" icone="clock" semSeta className="icon-btn icon-btn-sm" dica="Escolher na lista" flutuante direita largura={120}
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
        )} />}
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
  const tipo = vm.tipos[i];
  if (!selo && tipo !== 'normal' && tipo !== 'folga' && d.total === 0) return <span className="badge badge-neutral" title="Não conta como folga; o limite da semana cai na proporção">Abonado</span>;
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
              <b>{nome}</b><TipoDoDiaMenu vm={vm} i={i} /><span style={{ flex: 1 }} /><b className="num">{d.total ? horas(d.total) : '—'}</b><SeloDoDia vm={vm} i={i} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {CAMPOS.map((c, k) => (
                <label key={c} style={{ display: 'grid', gap: 2 }}>
                  <span className="hint" style={{ margin: 0 }}>{c}</span>
                  <CampoHora valor={vm.dias[i][k]} rotulo={nome + ': ' + c} desligado={semHorario(vm.tipos[i])} onMudar={v => vm.mudarHorario(i, k, v)} />
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}


/**
 * O tipo do dia (04/12/2026: "possibilidade de ferias"): Férias, Feriado ou Atestado num menu pequeno ao lado do nome. O
 * dia normal não mostra nada além do ▾; o marcado mostra o nome dele.
 */
function TipoDoDiaMenu({ vm, i }: { vm: Vm; i: number }) {
  const atual = vm.tipos[i];
  const rotulo = TIPOS_DO_DIA.find(t => t.valor === atual)?.rotulo || '';
  return (
    <MenuSuspenso rotulo={atual === 'normal' ? '' : rotulo} titulo={'Tipo do dia: ' + DIAS_DA_SEMANA[i]} dica="Marcar folga, férias, feriado ou atestado" flutuante largura={180}
      className={'btn btn-ghost' + (atual === 'normal' ? '' : ' ativo')} compacto
      itens={TIPOS_DO_DIA.map(t => ({ rotulo: t.rotulo, marcado: t.valor === atual, onClick: () => vm.setTipo(i, t.valor) }))} />
  );
}

/** A mesma escala nas três fases (04/12/2026: "Comparar antes e depois"): cabe ou não, as extras, o custo e o que mudar. */
function AntesEDepois({ vm }: { vm: Vm }) {
  const comSalario = vm.salario > 0;
  return (
    <section className="card dp-lista" style={{ margin: 0 }}>
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">Antes e depois: esta escala nas três fases</h3>
      </div>
      <div className="table-wrap">
        <table className="table-compact dp-tabela">
          <thead>
            <tr><th>Regra</th><th className="num">Semana</th><th className="num">Extras na semana</th><th className="num">Descansos</th>{comSalario && <th className="num">Extras no mês</th>}<th>Situação</th><th>O que mudar</th></tr>
          </thead>
          <tbody>
            {vm.comparacao.map(c => (
              <tr key={c.fase.horas} className={c.fase.horas === vm.fase ? 'linha-atual' : undefined}>
                <td><b className="num">{c.fase.horas}h</b> <span className="fraco">{c.fase.periodo.toLowerCase()}</span></td>
                <td className="num">{horas(c.semana.total)} de {horas(c.semana.limite)}</td>
                <td className="num">{c.custo.extrasNaSemana ? <b>{horas(c.custo.extrasNaSemana)}</b> : '—'}</td>
                <td className="num">{c.semana.descansos} de {c.semana.descansosExigidos}</td>
                {comSalario && <td className="num">{c.custo.custoNoMes ? <b>{reais(c.custo.custoNoMes)}</b> : '—'}</td>}
                <td>{c.recado ? <span className={CLASSE_DO_SELO[c.recado.tom]} title={c.recado.porque}>{c.recado.tom === 'ok' ? 'Cabe' : c.recado.selo}</span> : '—'}</td>
                <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{c.mudar.length ? c.mudar.join(' ') : <span className="fraco">Nada</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ margin: 0, padding: '10px 16px', borderTop: '1px solid var(--border)' }}>
        O salário não muda, mas a hora fica mais cara: o divisor cai de 220 (44h) para 210 (42h) e 200 (40h). Extras com 50% a mais,
        no mês de 4,33 semanas, sem os reflexos (DSR, férias, 13º e FGTS).
      </p>
    </section>
  );
}

/** Todos os funcionários na regra escolhida (04/12/2026: "Vários funcionários"); clicar abre o funcionário. */
function TodosOsFuncionarios({ vm }: { vm: Vm }) {
  const comSalario = vm.resumo.some(r => r.temSalario);
  const totalNoMes = vm.resumo.reduce((t, r) => t + r.custo.custoNoMes, 0);
  return (
    <section className="card dp-lista" style={{ margin: 0 }}>
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">Todos os funcionários na regra de {vm.fase}h</h3>
        <span className="badge badge-neutral">{vm.resumo.length}</span>
      </div>
      <div className="table-wrap">
        <table className="table-compact dp-tabela">
          <thead><tr><th>Funcionário</th><th className="num">Semana</th><th className="num">Extras na semana</th>{comSalario && <th className="num">Extras no mês</th>}<th>Situação</th></tr></thead>
          <tbody>
            {vm.resumo.map(r => (
              <tr key={r.id} className={'dp-linha-abre' + (r.id === vm.funcionario.id ? ' linha-atual' : '')} onClick={() => vm.escolher(r.id)} title={'Abrir ' + r.nome}>
                <td><b>{r.nome}</b></td>
                <td className="num">{horas(r.semana.total)} de {horas(r.semana.limite)}</td>
                <td className="num">{r.custo.extrasNaSemana ? horas(r.custo.extrasNaSemana) : '—'}</td>
                {comSalario && <td className="num">{r.temSalario ? (r.custo.custoNoMes ? reais(r.custo.custoNoMes) : '—') : <span className="fraco">sem salário</span>}</td>}
                <td>{r.recado ? <span className={CLASSE_DO_SELO[r.recado.tom]} title={r.recado.porque}>{r.recado.tom === 'ok' ? 'Dentro da regra' : r.recado.selo}</span> : <span className="fraco">sem horários</span>}</td>
              </tr>
            ))}
            {comSalario && (
              <tr><td><b>Total</b></td><td /><td />{<td className="num"><b>{reais(totalNoMes)}</b></td>}<td /></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Compartilhar (04/12/2026: "Compartilhar e imprimir"): copiar o link e o PDF, à vista no fim. 07/12/2026: sem o WhatsApp. */
function Compartilhar({ vm }: { vm: Vm }) {
  const { toast } = useRetorno();
  const copiar = async () => {
    try { await navigator.clipboard.writeText(vm.link()); toast('Link copiado: quem abrir vê as mesmas escalas.'); } catch { toast('Não deu para copiar o link neste navegador.'); }
  };
  return (
    <section className="card" style={{ margin: 0 }}>
      <div className="card-head"><h3>Compartilhar ou imprimir</h3></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" className="btn btn-outline" onClick={() => void copiar()}><Icone nome="copiar" width={16} height={16} />Copiar o link</button>
        <button type="button" className="btn btn-outline" onClick={() => imprimirHtml(relatorioParaImprimir(vm.funcionarios, vm.fase))}><Icone nome="printer" width={16} height={16} />Imprimir ou salvar em PDF</button>
      </div>
      <p className="hint">O link leva os horários, os nomes e os salários de {vm.funcionarios.length > 1 ? 'todos os ' + vm.funcionarios.length + ' funcionários' : 'este funcionário'}: quem abrir vê as mesmas escalas.</p>
    </section>
  );
}

// ——— o mês (04/12/2026: "o cliente queria poder fazer mensal") ———

const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const dataCurta = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
/** "08:00" → "8h", "17:24" → "17h24" */
const horaCurta = (h: string) => { const [a, b] = h.split(':'); return Number(a) + 'h' + (b === '00' ? '' : b); };
/** "8h–12h · 13h–17h" */
function horariosCurtos(h: readonly string[]): string {
  const p = [h[0] && h[1] ? horaCurta(h[0]) + '–' + horaCurta(h[1]) : '', h[2] && h[3] ? horaCurta(h[2]) + '–' + horaCurta(h[3]) : ''].filter(Boolean);
  return p.join(' · ');
}

/** Os números do mês e o recado (na etapa Resultado). */
function NumerosDoMes({ vm }: { vm: Vm }) {
  const m = vm.mesConferido;
  const recado = maisGrave(m.avisos);
  const contam = m.semanas.filter(s => s.contaNoMes);
  const exigidas = contam.reduce((t, s) => t + s.conferida.descansosExigidos, 0);
  const folgas = contam.reduce((t, s) => t + s.conferida.descansos, 0);
  return (
    <>
      <div className="stat-grid dp-numeros" style={{ marginBottom: 0 }}>
        <Painel tom="info" icone="clock" rotulo={'Horas em ' + nomeDoMes(vm.mesEscolhido).split(' de ')[0]} valor={horas(m.totalNoMes)} dica={contam.length + ' semanas no mês, limite de ' + vm.fase + 'h cada'} />
        <Painel tom={m.extrasNoMes ? 'laranja' : 'ok'} icone={m.extrasNoMes ? 'alert' : 'checkCircle'} rotulo="Horas extras no mês" valor={horas(m.extrasNoMes)}
          dica={vm.salario > 0 ? (m.custoNoMes ? 'custam ' + reais(m.custoNoMes) + ' (hora extra a ' + reais((vm.salario / (vm.fase * 5)) * 1.5) + ')' : 'nenhum custo a mais') : 'informe o salário para ver quanto custam'} />
        <Painel tom={folgas >= exigidas ? 'ok' : 'aviso'} icone="calendar" rotulo="Folgas nas semanas do mês" valor={folgas + ' de ' + exigidas} dica={'a regra de ' + vm.fase + 'h pede ' + (vm.fase === 44 ? '1' : '2') + ' por semana'} />
        <Painel tom={m.maiorSequencia > 6 ? 'laranja' : 'neutro'} icone="repeat" rotulo="Dias seguidos sem folga" valor={String(m.maiorSequencia)} dica="no máximo 6" />
      </div>
      {recado && <Alerta naLinha tom={recado.tom === 'ok' ? 'ok' : undefined} titulo={recado.texto} texto={recado.tom === 'ok' ? undefined : recado.porque + (recado.artigo ? ' (' + recado.artigo + ')' : '')} />}
    </>
  );
}

/** O calendário do mês (na etapa Horários): cada dia segue a semana; o clique muda só ele. */
function CalendarioDoMes({ vm, estreita }: { vm: Vm; estreita: boolean }) {
  return (
    <section className="card dp-lista" style={{ margin: 0 }}>
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">{nomeDoMes(vm.mesEscolhido).replace(/^./, c => c.toUpperCase())}</h3>
        <span className="hint" style={{ margin: 0 }}>Cada dia começa com os horários de <b>Uma semana</b>; clique num dia para mudar só ele. Os feriados nacionais já vêm marcados.</span>
      </div>
      {estreita ? <MesEmLista vm={vm} /> : <MesEmGrade vm={vm} />}
      <p className="hint" style={{ margin: 0, padding: '10px 16px', borderTop: '1px solid var(--border)' }}>
        Cada semana vai de segunda a domingo e conta no mês em que cai a quinta-feira dela. Os dias apagados são do mês vizinho.
      </p>
    </section>
  );
}

function SeloDoDiaDoMes({ d, c }: { d: DiaMontado; c: DiaConferido }) {
  const selo = maisGrave(c.avisos);
  if (selo) return <span className={CLASSE_DO_SELO[selo.tom]} title={selo.porque}>{selo.selo}</span>;
  if (d.t !== 'normal' && d.t !== 'folga') return <span className="badge badge-neutral" title={d.feriado}>{TIPOS_DO_DIA.find(t => t.valor === d.t)?.rotulo}</span>;
  return c.descanso ? <span className="fraco">Folga</span> : null;
}

/** No computador: o calendário com as 7 colunas em linhas finas (04/12/2026: "so ficou feio": sem caixa em cada dia) e, no fim de cada linha, o total da semana. */
function MesEmGrade({ vm }: { vm: Vm }) {
  const colunas = 'repeat(7, minmax(0, 1fr)) 110px';
  const linha = '1px solid var(--border)';
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: colunas, borderBottom: linha }}>
        {DIAS_CURTOS.map(d => <span key={d} className="hint" style={{ margin: 0, padding: '6px 10px', fontWeight: 600 }}>{d}</span>)}
        <span className="hint" style={{ margin: 0, padding: '6px 10px', fontWeight: 600, textAlign: 'right' }}>Semana</span>
      </div>
      {vm.mesConferido.semanas.map(s => (
        <div key={s.dias[0].data} style={{ display: 'grid', gridTemplateColumns: colunas, borderBottom: linha }}>
          {s.dias.map((d, i) => {
            const c = s.conferida.dias[i];
            const hoje = d.data === hojeIso();
            return (
              <button key={d.data} type="button" className="dp-linha-abre" onClick={() => vm.abrirDia(d.data)} title={'Mudar ' + DIAS_DA_SEMANA[i].toLowerCase() + ', ' + dataCurta(d.data)}
                style={{ padding: '8px 10px', minHeight: 72, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2, cursor: 'pointer', opacity: d.noMes ? 1 : 0.4,
                  border: 0, borderRight: linha, background: d.mudado ? 'var(--accent-soft)' : 'none', color: 'inherit', font: 'inherit' }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <b className="num" style={{ color: d.feriado ? 'var(--danger)' : undefined }}>{Number(d.data.slice(8, 10))}</b>
                  {hoje && <span className="hint" style={{ margin: 0 }}>hoje</span>}
                  <span style={{ flex: 1 }} />
                  {c.total > 0 && <span className="num" style={{ fontSize: 'var(--fs-12)', fontWeight: 600 }}>{horas(c.total)}</span>}
                </span>
                <span className="hint num" style={{ margin: 0, lineHeight: 1.3 }}>{horariosCurtos(d.h) || d.feriado || ''}</span>
                <span style={{ marginTop: 'auto' }}><SeloDoDiaDoMes d={d} c={c} /></span>
              </button>
            );
          })}
          <div style={{ padding: '8px 10px', textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', gap: 2, opacity: s.contaNoMes ? 1 : 0.5 }}>
            <b className="num">{horas(s.conferida.total)}</b>
            <span className="hint" style={{ margin: 0 }}>de {horas(s.conferida.limite)}</span>
            {s.conferida.saldo < 0 && <span className="badge badge-bad">+{horas(-s.conferida.saldo)}</span>}
          </div>
        </div>
      ))}
      <p className="hint" style={{ margin: 0, padding: '8px 10px' }}>O dia com fundo colorido foi mudado à mão; o número em vermelho é feriado.</p>
    </div>
  );
}

/** No celular: as semanas uma embaixo da outra, um dia por linha. */
function MesEmLista({ vm }: { vm: Vm }) {
  return (
    <div>
      {vm.mesConferido.semanas.map(s => (
        <div key={s.dias[0].data} style={{ borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'var(--surface-2)' }}>
            <b>Semana de {dataCurta(s.dias[0].data)}</b><span style={{ flex: 1 }} />
            <span className="num">{horas(s.conferida.total)} de {horas(s.conferida.limite)}</span>
            {s.conferida.saldo < 0 && <span className="badge badge-bad">+{horas(-s.conferida.saldo)}</span>}
          </div>
          {s.dias.map((d, i) => {
            const c = s.conferida.dias[i];
            return (
              <button key={d.data} type="button" onClick={() => vm.abrirDia(d.data)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px 12px', border: 0, borderTop: '1px solid var(--border)', background: 'none', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer', opacity: d.noMes ? 1 : 0.45 }}>
                <b style={{ width: 70, color: d.feriado ? 'var(--danger)' : undefined }}>{DIAS_CURTOS[i]} {d.data.slice(8, 10)}</b>
                <span className="hint num" style={{ margin: 0, flex: 1 }}>{horariosCurtos(d.h) || d.feriado || ''}</span>
                {c.total > 0 && <b className="num">{horas(c.total)}</b>}
                <SeloDoDiaDoMes d={d} c={c} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** A janela de um dia do mês: o tipo, os quatro horários, o resultado e o voltar à semana padrão. */
function JanelaDoDia({ vm, data }: { vm: Vm; data: string }) {
  const janela = useRef<HTMLDivElement>(null);
  const fechar = () => vm.abrirDia(null);
  useJanela(janela, fechar);
  const semana = vm.mesConferido.semanas.find(s => s.dias.some(d => d.data === data));
  const i = semana ? semana.dias.findIndex(d => d.data === data) : -1;
  if (!semana || i < 0) return null;
  const d = semana.dias[i];
  const c = semana.conferida.dias[i];
  const sem = semHorario(d.t);
  const titulo = DIAS_DA_SEMANA[i] + ', ' + dataCurta(data) + '/' + data.slice(0, 4);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="modal" role="dialog" aria-modal="true" aria-label={titulo} style={{ maxWidth: 560 }}>
        <button type="button" className="modal-x" aria-label="Fechar" onClick={fechar}><Icone nome="x" width={16} height={16} /></button>
        <h3>{titulo}</h3>
        {d.feriado && <p className="hint" style={{ margin: 0, paddingBottom: 0 }}>Feriado nacional: {d.feriado}. Se a empresa abre, lance o horário (é pago em dobro, a não ser que dê outra folga).</p>}
        <div style={{ padding: '16px 16px 12px', overflowX: 'auto' }}>
          <Segmentado valor={d.t} opcoes={TIPOS_DO_DIA.map(t => ({ valor: t.valor, rotulo: t.rotulo }))} onMudar={t => vm.setTipoDoDia(data, t as TipoDoDia)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, padding: '0 16px' }}>
          {CAMPOS.map((nome, k) => (
            <label key={nome} style={{ display: 'grid', gap: 2 }}>
              <span className="hint" style={{ margin: 0 }}>{nome}</span>
              <CampoHora valor={d.h[k]} rotulo={titulo + ': ' + nome} desligado={sem} onMudar={v => vm.mudarHorarioDoDia(data, k, v)} />
            </label>
          ))}
        </div>
        <p style={{ margin: 0 }}>
          <b>{c.total ? horas(c.total) + ' de trabalho' : d.t === 'normal' || d.t === 'folga' ? 'Folga' : 'Dia abonado: não conta como folga e o limite da semana cai'}</b>
          {!d.mudado && <span className="hint"> · segue a semana padrão</span>}
        </p>
        {c.avisos.length > 0 && (
          <ul style={{ margin: 0, padding: '0 16px 16px 36px', display: 'grid', gap: 4 }}>
            {c.avisos.map(a => <li key={a.selo}><span className={CLASSE_DO_SELO[a.tom]}>{a.selo}</span> {a.porque}{a.artigo && <span className="fraco"> ({a.artigo})</span>}</li>)}
          </ul>
        )}
        <div className="modal-actions">
          {d.mudado && <button type="button" className="btn btn-outline" onClick={() => vm.voltarDia(data)}><Icone nome="girar" width={16} height={16} />Voltar à semana padrão</button>}
          <button type="button" className="btn btn-primary" onClick={fechar}>Pronto</button>
        </div>
      </div>
    </div>
  );
}
