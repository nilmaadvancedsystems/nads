// A Escala da equipe, dentro do Simulador de jornada (08/12/2026: "quero que integre essa planilha no simulador"): a
// planilha Gerador de Escala de Trabalho em 3 etapas. 1) a empresa, os horários e os feriados da cidade; 2) a equipe, uma
// janela por pessoa; 3) a escala do mês, com a troca de folga no clique, a conferência por semana, o papel e o link.
// Só desenha: o estado está em useEscalaDaEquipe e as contas em dados/equipe.
import { Alerta, BotaoIcone, CampoDataComCalendario, CampoEscolha, Icone, Interruptor, MenuSuspenso, Segmentado, SeletorMes, useJanela, useRetorno, Vazio } from '@nads/ui';
import { useRef, useState, type ReactNode } from 'react';
import { Tutorial } from '../../cliente/partes/Tutorial';
import { imprimirHtml } from '../../tarefas/telas/dp/imprimirHtml';
import { CODIGOS, diaDaPessoa, entradaESaida, equipeVazia, faltaNaPessoa, folgasParaTrocar, MAXIMO_DE_PESSOAS, nomeDoCodigo, nomeDoFeriado, semanasDoDomingo, type CodigoDoDia, type Pessoa } from '../dados/equipe';
import { conferirDia, dataBr, dataIso, DIAS_DA_SEMANA, horas, segundaDaSemana } from '../dados/jornadaDeTrabalho';
import { PASSOS_DA_EQUIPE } from '../dados/tutorial';
import { BarraDasEtapas } from './BarraDasEtapas';
import { CampoHora } from './CampoHora';
import { escalaParaImprimir } from './escalaParaImprimir';
import { useEscalaDaEquipe } from './useEscalaDaEquipe';
import { maisGrave, type Funcionario } from './useSimuladorDeJornada';

type Vm = ReturnType<typeof useEscalaDaEquipe>;
const ETAPAS = [{ id: 'horarios', rotulo: 'Horários' }, { id: 'equipe', rotulo: 'Equipe' }, { id: 'escala', rotulo: 'Escala' }] as const;
const CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const CAMPOS = ['Entrada', 'Saída para o almoço', 'Volta do almoço', 'Saída'];
const diaEMes = (iso: string) => dataBr(iso).slice(0, 5);
const nomeDe = (p: Pessoa) => p.nome.trim() || 'Sem nome';
const nomeDoDia = (iso: string) => DIAS_DA_SEMANA[Math.round((Date.parse(iso) - Date.parse(segundaDaSemana(iso))) / 86400000)];

export function EscalaDaEquipe({ estreita, funcionarios, ajuda, fecharAjuda }: { estreita: boolean; funcionarios: readonly Funcionario[]; ajuda: boolean; fecharAjuda: () => void }) {
  const vm = useEscalaDaEquipe();
  const { etapa, irParaEtapa, recebida } = vm;
  return (
    <>
      {recebida && (
        <section className="card" style={{ marginTop: 0 }}>
          <div className="card-head"><h3>Este link traz outra escala</h3></div>
          <p>{recebida.equipe.empresa || 'Uma equipe'}, com {recebida.equipe.pessoas.length === 1 ? '1 pessoa' : recebida.equipe.pessoas.length + ' pessoas'}. Se abrir, ela entra no lugar da que está neste navegador.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={vm.aceitarRecebida}>Abrir a do link</button>
            <button type="button" className="btn btn-outline" onClick={vm.recusarRecebida}>Ficar com a minha</button>
          </div>
        </section>
      )}
      <BarraDasEtapas etapas={ETAPAS} etapa={etapa} irPara={irParaEtapa} />
      <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
        {etapa === 0 && <EtapaHorarios vm={vm} estreita={estreita} />}
        {etapa === 1 && <EtapaEquipe vm={vm} funcionarios={funcionarios} />}
        {etapa === 2 && <EtapaEscala vm={vm} />}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
        {etapa > 0 && <button type="button" className="btn btn-outline" onClick={() => irParaEtapa(etapa - 1)}><Icone nome="chevronLeft" width={16} height={16} />Voltar</button>}
        <span style={{ flex: 1 }} />
        <span className="hint" style={{ margin: 0 }}>Etapa {etapa + 1} de {ETAPAS.length}</span>
        {etapa < 2 && <button type="button" className="btn btn-primary" onClick={() => irParaEtapa(etapa + 1)}>Continuar<Icone nome="chevronRight" width={16} height={16} /></button>}
      </div>
      {vm.pessoaAberta && <JanelaDaPessoa key={vm.pessoaAberta} vm={vm} id={vm.pessoaAberta} />}
      {vm.celula && <JanelaDaCelula key={vm.celula.pessoa + vm.celula.data} vm={vm} {...vm.celula} />}
      {ajuda && <Tutorial passos={PASSOS_DA_EQUIPE} abaAtual={ETAPAS[etapa].id} irPara={id => irParaEtapa(Math.max(0, ETAPAS.findIndex(e => e.id === id)))} onFechar={fecharAjuda} />}
    </>
  );
}

// ——— 1. os horários ———

function EtapaHorarios({ vm, estreita }: { vm: Vm; estreita: boolean }) {
  const e = vm.equipe;
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const iso = dataIso(data);
  const por = () => { if (iso) { vm.porFeriado(iso, nome); setData(''); setNome(''); } };
  return (
    <>
      <section className="card eq-horarios" style={{ margin: 0 }}>
        <div className="card-head"><h3>Os horários da empresa</h3><span style={{ flex: 1 }} />
          <button type="button" className="btn btn-outline" onClick={vm.novoHorario} disabled={e.horarios.length >= 40}><Icone nome="plus" width={16} height={16} />Novo horário</button></div>
        <div style={{ display: 'grid', gap: 16 }}>
          {e.horarios.map(x => {
            const c = conferirDia(x.h, false);
            const aviso = maisGrave(c.avisos);
            const uso = vm.horarioEmUso(x.id);
            return (
              <div key={x.id} style={{ display: 'grid', gap: 8, alignItems: 'end', gridTemplateColumns: estreita ? '1fr 1fr' : 'minmax(160px, 1.4fr) repeat(4, minmax(110px, 1fr)) 150px 36px' }}>
                <label style={{ display: 'grid', gap: 2, gridColumn: estreita ? '1 / -1' : undefined }}><span className="hint" style={{ margin: 0 }}>Nome</span>
                  <input type="text" value={x.nome} onChange={ev => vm.mudarHorario(x.id, { nome: ev.target.value })} /></label>
                {CAMPOS.map((n, k) => (
                  <div key={n} style={{ display: 'grid', gap: 2 }}><span className="hint" style={{ margin: 0 }}>{n}</span>
                    <CampoHora valor={x.h[k]} rotulo={x.nome + ': ' + n} onMudar={valor => vm.mudarHorario(x.id, { campo: k, valor })} /></div>
                ))}
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 34 }}><b className="num">{horas(c.total)}</b>
                  {aviso ? <span className={'badge ' + (aviso.tom === 'bad' ? 'badge-bad' : aviso.tom === 'warn' ? 'badge-warn' : 'badge-neutral')} title={aviso.porque}>{aviso.selo}</span> : c.total > 0 && <span className="badge badge-ok">Ok</span>}</span>
                <BotaoIcone icone="lixeira" titulo={uso ? 'Em uso na equipe: troque o horário das pessoas antes de excluir' : 'Excluir ' + x.nome} disabled={uso} onClick={() => vm.tirarHorario(x.id)} style={{ justifySelf: 'end' }} />
              </div>
            );
          })}
        </div>
      </section>
      <section className="card" style={{ margin: 0 }}>
        <div className="card-head"><h3>A empresa</h3></div>
        <div className="form-grid" style={{ marginTop: 0 }}>
          <div className="field"><label htmlFor="eq-empresa">Nome da empresa</label><input id="eq-empresa" type="text" maxLength={80} value={e.empresa} onChange={ev => vm.setDados({ empresa: ev.target.value })} placeholder="Sai no alto da folha" /></div>
          <div className="field"><label htmlFor="eq-atividade">Atividade</label><input id="eq-atividade" type="text" maxLength={80} value={e.atividade} onChange={ev => vm.setDados({ atividade: ev.target.value })} placeholder="Ex.: Comércio de móveis" /></div>
          <div className="field"><span className="field-rotulo">Ramo</span>
            <Segmentado valor={e.ramo} opcoes={[{ valor: 'comercio', rotulo: 'Comércio' }, { valor: 'demais', rotulo: 'Outras atividades' }]} onMudar={ramo => vm.setDados({ ramo })} />
            <p className="hint">Muda o domingo de folga: 1 a cada {e.ramo === 'comercio' ? 3 : 4} semanas (mulheres, 1 a cada 2).</p></div>
        </div>
      </section>
      <section className="card" style={{ margin: 0 }}>
        <div className="card-head"><h3>Feriados da cidade e do estado</h3></div>
        <p className="hint" style={{ marginTop: 0 }}>Os nacionais já estão na escala.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <CampoDataComCalendario valor={data} onMudar={setData} rotulo="Data do feriado" onEnter={por} />
          <input type="text" value={nome} maxLength={60} onChange={ev => setNome(ev.target.value)} onKeyDown={ev => { if (ev.key === 'Enter') por(); }} placeholder="Ex.: Aniversário da cidade" aria-label="Nome do feriado" style={{ flex: '1 1 180px', maxWidth: 320 }} />
          <button type="button" className="btn btn-outline" onClick={por} disabled={!iso}><Icone nome="plus" width={16} height={16} />Incluir</button>
        </div>
        {Object.keys(e.feriados).length > 0 && (
          <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 4 }}>
            {Object.entries(e.feriados).sort(([a], [b]) => a.localeCompare(b)).map(([d, n]) => (
              <li key={d} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b className="num">{dataBr(d)}</b><span>{n}</span><BotaoIcone pequeno icone="lixeira" titulo={'Excluir ' + n} onClick={() => vm.tirarFeriado(d)} /></li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

// ——— 2. a equipe ———

function EtapaEquipe({ vm, funcionarios }: { vm: Vm; funcionarios: readonly Funcionario[] }) {
  const e = vm.equipe;
  const { toast } = useRetorno();
  const arquivo = useRef<HTMLInputElement>(null);
  const [pendente, setPendente] = useState<{ titulo: string; texto: string; botao: string; fazer: () => void } | null>(null);
  const cheia = e.pessoas.length >= MAXIMO_DE_PESSOAS;
  const horario = (id: string) => e.horarios.find(h => h.id === id)?.nome || 'Não trabalha';
  const abrir = async (f: File) => {
    try {
      // o leitor de Excel só baixa quando alguém abre uma planilha
      const { lerPlanilhaDaEquipe } = await import('../dados/planilhaDaEquipe');
      const r = lerPlanilhaDaEquipe(await f.arrayBuffer());
      if ('erro' in r) { toast(r.erro); return; }
      const fazer = () => { vm.trocar(r.equipe, r.mes); toast(r.equipe.pessoas.length + ' pessoas trazidas da planilha.'); };
      if (e.pessoas.length) setPendente({ titulo: 'Trocar a equipe pela da planilha?', texto: 'A equipe, os horários e os ajustes que estão aqui saem, e entram os da planilha (' + r.equipe.pessoas.length + ' pessoas).', botao: 'Trocar', fazer });
      else fazer();
    } catch { toast('Não deu para ler este arquivo.'); }
  };
  const apagar = { titulo: 'Excluir a equipe?', texto: 'Saem as pessoas, os horários, os feriados e os ajustes deste navegador. Não dá para desfazer.', botao: 'Excluir', fazer: () => vm.trocar(equipeVazia()) };
  return (
    <section className="card dp-lista eq-equipe" style={{ margin: 0 }}>
      <input ref={arquivo} type="file" hidden accept=".xlsx,.xlsm,.xls" onChange={ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) void abrir(f); }} />
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">A equipe</h3><span className="badge badge-neutral">{e.pessoas.length}</span><span style={{ flex: 1 }} />
        <span className="eq-trazer"><MenuSuspenso rotulo="Trazer" icone="upload" flutuante direita largura={290} itens={[
          { rotulo: 'Da planilha de escala (Excel)', icone: 'upload', onClick: () => arquivo.current?.click() },
          { rotulo: 'Os funcionários do simulador', icone: 'equipe', desabilitado: cheia, onClick: () => vm.trazerDoSimulador(funcionarios) },
          ...(e.pessoas.length ? ['separador' as const, { rotulo: 'Excluir a equipe e começar de novo', icone: 'lixeira' as const, perigo: true, onClick: () => setPendente(apagar) }] : []),
        ]} /></span>
        <button type="button" className="btn btn-primary" onClick={vm.novaPessoa} disabled={cheia} title={cheia ? 'O limite é de ' + MAXIMO_DE_PESSOAS + ' pessoas' : undefined}><Icone nome="plus" width={16} height={16} />Nova pessoa</button>
      </div>
      {!e.pessoas.length ? <Vazio icone="equipe" titulo="Ninguém na equipe ainda" texto="Cadastre a primeira pessoa, ou use o Trazer para abrir a planilha já preenchida." /> : (
        <div className="table-wrap" style={{ maxHeight: 'none' }}>
          <table className="table-compact dp-tabela">
            <thead><tr><th>Nome</th><th>Segunda a sexta</th><th>Sábado</th><th>Domingo</th><th>Folga</th><th>Situação</th></tr></thead>
            <tbody>
              {e.pessoas.map(p => {
                const falta = faltaNaPessoa(p, e);
                return (
                  <tr key={p.id} className="dp-linha-abre" style={{ cursor: 'pointer' }} onClick={() => vm.abrirPessoa(p.id)}>
                    <td><button type="button" onClick={ev => { ev.stopPropagation(); vm.abrirPessoa(p.id); }} title="Abrir o cadastro" style={{ border: 0, padding: 0, background: 'none', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}><b>{nomeDe(p)}</b></button>{p.funcao && <div className="fraco">{p.funcao}</div>}</td>
                    <td>{horario(p.semana)}</td><td>{horario(p.sabado)}</td>
                    <td>{p.trabalhaDomingo ? horario(p.domingo) + ' · folga em 1 a cada ' + semanasDoDomingo(p, e.ramo) : 'Folga'}</td>
                    <td>{DIAS_DA_SEMANA[p.folga1]}{p.trabalhaDomingo && ' e ' + DIAS_DA_SEMANA[p.folga2].toLowerCase()}</td>
                    <td><span className={'badge ' + (falta ? 'badge-warn' : 'badge-ok')}>{falta || 'Ok'}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pendente && <Janela titulo={pendente.titulo} fechar={() => setPendente(null)} acoes={<>
        <button type="button" className="btn btn-outline" onClick={() => setPendente(null)}>Cancelar</button>
        <button type="button" className="btn btn-primary" onClick={() => { pendente.fazer(); setPendente(null); }}>{pendente.botao}</button></>}>{pendente.texto}</Janela>}
    </section>
  );
}

function Janela({ titulo, fechar, acoes, children }: { titulo: string; fechar: () => void; acoes: ReactNode; children: ReactNode }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="modal" role="dialog" aria-modal="true" aria-label={titulo} style={{ maxWidth: 640, display: 'flex', flexDirection: 'column' }}>
        <button type="button" className="modal-x" aria-label="Fechar" onClick={fechar}><Icone nome="x" width={16} height={16} /></button>
        <h3 style={{ paddingRight: 48 }}>{titulo}</h3>
        <div style={{ padding: 16, overflowY: 'auto' }}>{children}</div>
        <div className="modal-actions">{acoes}</div>
      </div>
    </div>
  );
}

function JanelaDaPessoa({ vm, id }: { vm: Vm; id: string }) {
  const e = vm.equipe;
  const p = e.pessoas.find(x => x.id === id);
  const [adm, setAdm] = useState(p?.admissao ? dataBr(p.admissao) : '');
  const [desl, setDesl] = useState(p?.desligamento ? dataBr(p.desligamento) : '');
  const { modal } = useRetorno();
  if (!p) return null;
  // a pessoa nova, ainda sem nome, sai sem perguntar
  async function excluir() {
    if (p!.nome.trim()) {
      const ok = await modal<boolean>({ icone: 'alert', titulo: 'Excluir ' + p!.nome.trim() + '?', texto: 'A pessoa e os ajustes dela saem da escala. Não dá para desfazer.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (!ok) return;
    }
    vm.excluirPessoa(id);
  }
  const mudar = (d: Partial<Pessoa>) => vm.mudarPessoa(id, d);
  const fechar = () => vm.abrirPessoa(null);
  const horarios = e.horarios.map(h => ({ valor: h.id, rotulo: h.nome || 'Sem nome' }));
  const folgas = DIAS_DA_SEMANA.slice(0, 6).map((rotulo, i) => ({ valor: String(i), rotulo: rotulo as string }));
  const falta = faltaNaPessoa(p, e);
  const semMargem = { padding: 0 };
  return (
    <Janela titulo={p.nome.trim() || 'Nova pessoa'} fechar={fechar} acoes={<>
      <button type="button" className="btn btn-outline" onClick={() => { void excluir(); }}><Icone nome="lixeira" width={16} height={16} />Excluir</button>
      <button type="button" className="btn btn-primary" onClick={fechar}>Pronto</button></>}>
      <div className="form-grid" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="eq-nome">Nome</label><input id="eq-nome" type="text" maxLength={60} value={p.nome} onChange={ev => mudar({ nome: ev.target.value })} /></div>
        <div className="field"><label htmlFor="eq-funcao">Função</label><input id="eq-funcao" type="text" maxLength={40} value={p.funcao} onChange={ev => mudar({ funcao: ev.target.value })} placeholder="Ex.: Vendas" /></div>
        <div className="field"><span className="field-rotulo">Sexo</span><CampoEscolha<'F' | 'M'> rotulo="Sexo" valor={p.sexo} opcoes={[{ valor: 'F', rotulo: 'Feminino' }, { valor: 'M', rotulo: 'Masculino' }]} onMudar={sexo => mudar({ sexo })} /></div>
        <div className="field"><span className="field-rotulo">Segunda a sexta</span><CampoEscolha rotulo="Horário de segunda a sexta" valor={p.semana} opcoes={horarios} onMudar={semana => mudar({ semana })} /></div>
        <div className="field"><span className="field-rotulo">Sábado</span>
          {/* quem não trabalha no sábado já tem nele a 1ª folga */}
          <CampoEscolha rotulo="Horário de sábado" valor={p.sabado || 'nao'} opcoes={[{ valor: 'nao', rotulo: 'Não trabalha' }, ...horarios]} onMudar={v => mudar(v === 'nao' ? { sabado: '', folga1: 5, folga2: p.folga2 === 5 ? 2 : p.folga2 } : { sabado: v })} /></div>
        <div className="field"><span className="field-rotulo">{p.trabalhaDomingo ? '1ª folga da semana' : 'Folga, além do domingo'}</span><CampoEscolha rotulo="1ª folga da semana" valor={String(p.folga1)} opcoes={folgas} onMudar={v => mudar({ folga1: Number(v) })} /></div>
      </div>
      <div style={{ display: 'grid', gap: 12, margin: '16px 0' }}>
        <span className="toggle-row" style={{ color: 'var(--ink)' }}><b>Trabalha aos domingos?</b><Interruptor ligado={p.trabalhaDomingo} onMudar={() => mudar({ trabalhaDomingo: !p.trabalhaDomingo })} rotulo="Trabalha aos domingos" /></span>
        {p.trabalhaDomingo && (
          <div className="form-grid" style={{ marginTop: 0 }}>
            <div className="field"><span className="field-rotulo">Horário de domingo</span><CampoEscolha rotulo="Horário de domingo" valor={p.domingo} opcoes={horarios} onMudar={domingo => mudar({ domingo })} /></div>
            <div className="field"><span className="field-rotulo">2ª folga da semana</span><CampoEscolha rotulo="2ª folga da semana" valor={String(p.folga2)} opcoes={folgas} onMudar={v => mudar({ folga2: Number(v) })} /><p className="hint" style={semMargem}>Na semana em que trabalha no domingo.</p></div>
            <div className="field"><span className="field-rotulo">Grupo do domingo</span><Segmentado valor={String(p.grupo)} opcoes={['1', '2', '3', '4'].map(v => ({ valor: v, rotulo: v }))} onMudar={v => mudar({ grupo: Number(v) })} /><p className="hint" style={semMargem}>Cada grupo folga num domingo. Aqui, 1 a cada {semanasDoDomingo(p, e.ramo)}.</p></div>
          </div>
        )}
        <span className="toggle-row" style={{ color: 'var(--ink)' }}><b>Trabalha em feriados?</b><Interruptor ligado={p.trabalhaFeriado} onMudar={() => mudar({ trabalhaFeriado: !p.trabalhaFeriado })} rotulo="Trabalha em feriados" /></span>
      </div>
      <div className="form-grid" style={{ marginTop: 0 }}>
        <div className="field"><span className="field-rotulo">Admissão (opcional)</span><CampoDataComCalendario rotulo="Admissão" valor={adm} onMudar={v => { setAdm(v); if (!v || dataIso(v)) mudar({ admissao: dataIso(v) || '' }); }} /></div>
        <div className="field"><span className="field-rotulo">Desligamento (opcional)</span><CampoDataComCalendario rotulo="Desligamento" valor={desl} onMudar={v => { setDesl(v); if (!v || dataIso(v)) mudar({ desligamento: dataIso(v) || '' }); }} /></div>
      </div>
      {falta && p.nome.trim() && <div style={{ marginTop: 12 }}><span className="badge badge-warn">{falta}</span></div>}
    </Janela>
  );
}

// ——— 3. a escala do mês ———

const FUNDO: Record<CodigoDoDia, string | undefined> = { T: undefined, F: 'var(--success-soft)', FER: 'var(--danger-soft)', FE: 'var(--info-soft)', L: 'var(--info-soft)', A: 'var(--info-soft)' };

function EtapaEscala({ vm }: { vm: Vm }) {
  const { escala, equipe } = vm;
  const { toast } = useRetorno();
  if (!equipe.pessoas.length) {
    return (
      <section className="card eq-escala" style={{ margin: 0 }}>
        <Vazio icone="calendar" titulo="Falta cadastrar a equipe" texto="Com os horários e a equipe, a escala do mês aparece aqui pronta."><button type="button" className="btn btn-primary" onClick={() => vm.irParaEtapa(1)}>Cadastrar a equipe</button></Vazio>
      </section>
    );
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(vm.link()); toast('Link copiado: quem abrir vê a mesma escala.'); } catch { toast('Não deu para copiar o link neste navegador.'); }
  };
  const fixa = { position: 'sticky' as const, left: 0, background: 'var(--surface)', zIndex: 2 };
  return (
    <>
      <div className="tarefas-barra-topo" style={{ margin: 0 }}>
        <SeletorMes rotulo="Mês da escala" valor={vm.mes} onMudar={vm.setMes} />
        <span className="tarefas-barra-espaco" />
        {vm.ajustesNoMes > 0 && <button type="button" className="btn btn-outline" onClick={vm.desfazerMes} title="As trocas, as férias e os outros ajustes do mês saem, e volta a escala automática"><Icone nome="girar" width={16} height={16} />Desfazer os ajustes do mês ({vm.ajustesNoMes})</button>}
        <button type="button" className="btn btn-outline" onClick={() => void copiar()} title="O link leva os nomes, os horários e a escala"><Icone nome="copiar" width={16} height={16} />Copiar o link</button>
        <button type="button" className="btn btn-outline" onClick={() => imprimirHtml(escalaParaImprimir(equipe, escala))}><Icone nome="printer" width={16} height={16} />Imprimir ou salvar em PDF</button>
      </div>
      <Alerta naLinha tom={escala.comAlerta ? undefined : 'ok'} titulo={escala.comAlerta ? (escala.comAlerta === 1 ? '1 pessoa com aviso neste mês.' : escala.comAlerta + ' pessoas com aviso neste mês.') : 'A escala do mês está dentro da regra.'} texto={escala.comAlerta ? 'O motivo está na conferência, embaixo da escala.' : undefined} />
      <section className="card dp-lista eq-escala" style={{ margin: 0 }}>
        <div className="table-wrap" style={{ maxHeight: 'none', border: 0 }}>
          <table className="table-compact" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
            <thead><tr>
              <th style={{ ...fixa, zIndex: 4 }}>Empregado</th>
              {escala.dias.map(d => (
                <th key={d.data} title={d.feriado || undefined} style={{ textAlign: 'center', padding: '6px 2px', minWidth: 42, color: d.feriado ? 'var(--danger)' : undefined }}>
                  <div className="num">{Number(d.data.slice(8))}</div><div style={{ fontWeight: d.dow === 6 ? 700 : 400 }}>{CURTOS[d.dow]}</div>
                </th>
              ))}
              <th className="num">Horas</th><th className="num">Folgas</th>
            </tr></thead>
            <tbody>
              {escala.linhas.map(l => (
                <tr key={l.pessoa.id}>
                  <td style={{ ...fixa, minWidth: 120, maxWidth: 190, whiteSpace: 'normal' }}>
                    <b>{nomeDe(l.pessoa)}</b>{l.alertas.length > 0 && <span title={l.alertas.join('\n')} style={{ color: 'var(--danger)', marginLeft: 4 }}><Icone nome="alert" width={14} height={14} /></span>}
                    <div className="fraco">{l.pessoa.funcao}</div>
                  </td>
                  {l.dias.map(d => (
                    <td key={d.data} style={{ padding: 1 }}>
                      {d.c && (
                        <button type="button" onClick={() => vm.abrirCelula({ pessoa: l.pessoa.id, data: d.data })} title={nomeDe(l.pessoa) + ', ' + diaEMes(d.data) + ': ' + nomeDoCodigo(d.c) + (d.mudado ? ' (mudado à mão)' : '')}
                          style={{ width: '100%', minWidth: 40, height: 46, padding: 0, border: '1px solid ' + (d.mudado ? 'var(--accent)' : 'transparent'), borderRadius: 6, background: FUNDO[d.c] || 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', display: 'grid', placeContent: 'center', justifyItems: 'center', lineHeight: 1.2 }}>
                          {d.c === 'T' ? entradaESaida(d.h).map((h, k) => <span key={k} className="num" style={{ fontSize: 'var(--fs-12)' }}>{h || '--:--'}</span>) : <b>{d.c}</b>}
                        </button>
                      )}
                    </td>
                  ))}
                  <td className="num"><b>{horas(l.total)}</b></td><td className="num">{l.folgas}</td>
                </tr>
              ))}
              <tr>
                <td style={fixa} className="fraco">Trabalhando</td>
                {escala.trabalhando.map((n, i) => <td key={escala.dias[i].data} className={n ? 'num' : 'num fraco'} style={{ textAlign: 'center' }}>{n}</td>)}
                <td /><td />
              </tr>
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ margin: 0, padding: '8px 12px' }}>Clique num dia para trocar a folga, lançar férias ou mudar o horário. {CODIGOS.filter(c => c.valor !== 'T').map(c => c.valor + ': ' + c.rotulo.toLowerCase()).join(' · ')}. O dia com contorno foi mudado à mão.</p>
      </section>
      <section className="card dp-lista" style={{ margin: 0 }}>
        <div className="dp-lista-topo"><h3 className="dp-titulo">Conferência</h3></div>
        <div className="table-wrap" style={{ maxHeight: 'none' }}>
          <table className="table-compact dp-tabela">
            <thead><tr>
              <th>Empregado</th>
              {escala.linhas[0].semanas.map(s => <th key={s.segunda} className="num" title={'Semana de segunda a domingo, na regra de ' + s.fase + 'h'}>{diaEMes(s.segunda)} · {s.fase}h</th>)}
              <th className="num" title="No máximo 6">Dias seguidos</th><th>Situação</th>
            </tr></thead>
            <tbody>
              {escala.linhas.map(l => (
                <tr key={l.pessoa.id}>
                  <td><b>{nomeDe(l.pessoa)}</b></td>
                  {l.semanas.map(s => <td key={s.segunda} className="num" style={{ color: s.acima || s.faltaFolga ? 'var(--danger)' : undefined }}>{horas(s.total)}<div className="fraco">{s.folgas === 1 ? '1 folga' : s.folgas + ' folgas'}</div></td>)}
                  <td className="num">{l.maiorSequencia}</td>
                  <td style={{ whiteSpace: 'normal', minWidth: 240 }}>{l.alertas.length ? <ul style={{ margin: 0, paddingLeft: 16 }}>{l.alertas.map(a => <li key={a}>{a}</li>)}</ul> : <span className="badge badge-ok">Dentro da regra</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** O dia de uma pessoa: trocar a folga com um clique, ou lançar o código (com o até, para férias e licença). */
function JanelaDaCelula({ vm, pessoa, data }: { vm: Vm; pessoa: string; data: string }) {
  const e = vm.equipe;
  const p = e.pessoas.find(x => x.id === pessoa);
  const atual = p ? diaDaPessoa(p, data, e) : null;
  const [c, setC] = useState<CodigoDoDia>(atual?.c || 'T');
  // só o horário escolhido à mão; sem ele, vale o de costume de cada dia (no período que passa pelo sábado, o do sábado)
  const [horario, setHorario] = useState(p?.ajustes[data]?.horario || 'costume');
  const [ate, setAte] = useState(dataBr(data));
  if (!p || !atual) return null;
  const fechar = () => vm.abrirCelula(null);
  const fim = dataIso(ate);
  const fimErrado = !fim || fim < data;
  const trocas = atual.c === 'T' ? folgasParaTrocar(p, data, e) : [];
  const feriado = nomeDoFeriado(data, e);
  const salvar = () => { if (fim) { vm.ajustar(p.id, data, fim, { c, ...(c === 'T' && horario !== 'costume' ? { horario } : {}) }); fechar(); } };
  return (
    <Janela titulo={nomeDe(p) + ' · ' + nomeDoDia(data) + ', ' + dataBr(data)} fechar={fechar} acoes={<>
      {atual.mudado && <button type="button" className="btn btn-outline" onClick={() => { vm.ajustar(p.id, data, data, null); fechar(); }}><Icone nome="girar" width={16} height={16} />Voltar à automática</button>}
      <button type="button" className="btn btn-primary" disabled={fimErrado} onClick={salvar}>Salvar</button></>}>
      <div style={{ display: 'grid', gap: 16 }}>
        {feriado && <span className="hint" style={{ margin: 0 }}>Feriado: {feriado}</span>}
        {trocas.length > 0 && (
          <div><b>Trocar a folga</b>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {trocas.map(f => <button key={f} type="button" className="btn btn-outline" title={'Folga em ' + diaEMes(data) + ' e trabalha em ' + diaEMes(f)} onClick={() => { vm.trocarFolga(p.id, data, f); fechar(); }}><Icone nome="repeat" width={16} height={16} />Com a de {nomeDoDia(f).toLowerCase()}, {diaEMes(f)}</button>)}
            </div>
          </div>
        )}
        <div><b>{trocas.length ? 'Ou mudar o dia' : 'Mudar o dia'}</b>
          <div style={{ marginTop: 8 }}><Segmentado valor={c} opcoes={CODIGOS.map(x => ({ valor: x.valor, rotulo: x.rotulo }))} onMudar={setC} /></div></div>
        <div className="form-grid" style={{ margin: 0 }}>
          {c === 'T' && <div className="field"><span className="field-rotulo">Horário</span><CampoEscolha rotulo="Horário do dia" valor={horario} opcoes={[{ valor: 'costume', rotulo: 'O de costume' }, ...e.horarios.map(h => ({ valor: h.id, rotulo: h.nome || 'Sem nome' }))]} onMudar={setHorario} /></div>}
          <div className="field"><span className="field-rotulo">Até</span><CampoDataComCalendario rotulo="Até que dia" valor={ate} onMudar={setAte} />{fimErrado && <p className="hint" style={{ padding: 0 }}>Escolha uma data a partir de {diaEMes(data)}.</p>}</div>
        </div>
      </div>
    </Janela>
  );
}
