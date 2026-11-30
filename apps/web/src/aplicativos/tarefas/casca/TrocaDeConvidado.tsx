// O modo convidado do modo desenvolvedor (26/11/2026: "No modo desenvolvedor coloca uma funcao de 2 usuarios ficticios, onde eu
// posso escolher o setor e a hierarquia"; "ai eu posso alterar entre os perfis"; "E ser duas pessoas diferentes vendo o nads,
// coloca no centro"; "O modo guest, apos ligar o desenvolvedor, fica 2 convidados"): no centro do topo, Eu · Convidado 1 ·
// Convidado 2; a engrenagem de cada convidado troca o nome, o setor e a hierarquia. Ser um convidado liga as tarefas de exemplo
// (tudo na memória, nada vai para o banco).
// O "Imitar…" (30/11/2026), no balão do seu nome: o admin ou o dono escolhe alguém da equipe e vê o nads como ela (menus, abas, permissões e as empresas
// dela); o aviso fixo no pé da tela diz quem está sendo imitado e volta a ser você. Enquanto imita, nada grava.
import type { usuarios } from '@nads/core';
import { Icone, MenuSuspenso } from '@nads/ui';
import { useState } from 'react';
import { useTrocaDeConvidado } from './useTrocaDeConvidado';

type Vm = ReturnType<typeof useTrocaDeConvidado>;

export function TrocaDeConvidado() {
  const vm = useTrocaDeConvidado();
  return (
    <>
      {vm.ligado && <BarraDoTeste vm={vm} />}
      {vm.imitando && <AvisoDeImitacao vm={vm} />}
    </>
  );
}

function BarraDoTeste({ vm }: { vm: Vm }) {
  return (
    <div className="troca-convidado" role="group" aria-label="Modo convidado (desenvolvedor)">
      {/* o "Imitar…" mora no balão do seu nome (30/11/2026: "coloca nesse balao"): clicar abre a equipe; quem não pode imitar só volta a ser você */}
      {vm.podeImitar ? (
        <MenuSuspenso className={'troca-convidado-btn troca-imitar' + (vm.sendoEu || vm.imitando ? ' ativo' : '')} semSeta flutuante largura={320}
          titulo="Ver o nads como…" dica={vm.imitando ? 'Vendo como ' + vm.imitando.nome + ' (nada grava). Clique para trocar ou voltar a ser você.' : 'Imitar alguém da equipe: ver o nads como a pessoa vê (só na tela; nada grava)'}
          rotulo={vm.imitando
            ? <><Icone nome="olho" width={14} height={14} />{vm.imitando.nome}<small>imitando</small></>
            : <><Icone nome="usuario" width={14} height={14} />{vm.eu}</>}
          conteudo={fechar => <ListaParaImitar vm={vm} fechar={fechar} />} />
      ) : (
        <button type="button" className={'troca-convidado-btn' + (vm.sendoEu ? ' ativo' : '')} onClick={vm.voltarAEu} title="Voltar a ser você">
          <Icone nome="usuario" width={14} height={14} />{vm.eu}
        </button>
      )}
      {vm.convidados.map(p => (
        <span key={p.uid} className={'troca-convidado-perfil' + (p.ativo ? ' ativo' : '')}>
          <button type="button" className="troca-convidado-btn" onClick={() => vm.ser(p)}
            title={'Ver o nads como ' + p.nome + ' (tarefas de exemplo, nada vai para o banco)'}>
            {p.nome}<small>{p.resumo}</small>
          </button>
          <MenuSuspenso className="troca-convidado-cfg" semSeta flutuante largura={240} titulo={'Ajustar ' + p.nome} dica={'Setor e hierarquia de ' + p.nome}
            rotulo={<Icone nome="settings" width={13} height={13} />}
            conteudo={() => (
              <div className="troca-convidado-form">
                <label><span>Nome</span>
                  <input type="text" className="input" defaultValue={p.nome} maxLength={40} onBlur={e => vm.mudar(p.uid, { nome: e.target.value.trim() })}
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                </label>
                <label><span>Setor</span>
                  <select className="input" value={p.departamento} onChange={e => vm.mudar(p.uid, { departamento: e.target.value as usuarios.Departamento })}>
                    {vm.setores.map(d => <option key={d.id} value={d.id}>{d.rotulo}</option>)}
                  </select>
                </label>
                <label><span>Hierarquia</span>
                  <select className="input" value={p.nivel} onChange={e => vm.mudar(p.uid, { nivel: e.target.value as usuarios.Nivel })}>
                    {vm.niveis.map(n => <option key={n.id} value={n.id}>{n.rotulo}</option>)}
                  </select>
                </label>
              </div>
            )} />
        </span>
      ))}
    </div>
  );
}

function ListaParaImitar({ vm, fechar }: { vm: Vm; fechar: () => void }) {
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const lista = vm.pessoas.filter(p => !termo || (p.nome + ' ' + p.resumo).toLocaleLowerCase('pt-BR').includes(termo));
  return (
    <div className="troca-imitar-menu">
      <button type="button" className={'troca-imitar-item troca-imitar-eu' + (vm.sendoEu ? ' ativo' : '')} onClick={() => { vm.voltarAEu(); fechar(); }}>
        <strong><Icone nome="usuario" width={13} height={13} />{vm.eu}</strong><small>{vm.sendoEu ? 'Você' : 'Voltar a mim'}</small>
      </button>
      <input type="search" className="input" placeholder="Procurar na equipe" value={busca} autoFocus onChange={e => setBusca(e.target.value)}
        aria-label="Procurar na equipe" />
      <div className="troca-imitar-lista" role="listbox" aria-label="Pessoas da equipe">
        {!vm.equipeCarregada && <p className="troca-imitar-vazio">Carregando a equipe…</p>}
        {vm.equipeCarregada && !lista.length && <p className="troca-imitar-vazio">Ninguém encontrado.</p>}
        {lista.map(p => (
          <button key={p.uid} type="button" role="option" aria-selected={vm.imitando?.uid === p.uid}
            className={'troca-imitar-item' + (vm.imitando?.uid === p.uid ? ' ativo' : '')} onClick={() => { vm.imitar(p); fechar(); }}>
            <strong>{p.nome}</strong><small>{p.resumo}</small>
          </button>
        ))}
      </div>
      <label className="troca-imitar-novidades">
        <input type="checkbox" checked={!!vm.imitando?.novidades} disabled={!vm.imitando} onChange={e => vm.novidades(e.target.checked)} />
        <span>Com as novidades do modo desenvolvedor</span>
      </label>
      <p className="troca-imitar-nota">Só na tela: o login continua o seu e nada grava no banco enquanto imita.</p>
    </div>
  );
}

/** O aviso fixo enquanto imita: quem a tela está sendo e o "Voltar a mim". */
function AvisoDeImitacao({ vm }: { vm: Vm }) {
  const i = vm.imitando!;
  return (
    <div className="aviso-imitacao" role="status" aria-live="polite">
      <Icone nome="olho" width={16} height={16} />
      <span>Vendo como <strong>{i.nome}</strong>{i.resumo ? ' · ' + i.resumo : ''}{i.novidades ? ' · com as novidades' : ''}</span>
      <span className="aviso-imitacao-trava"><Icone nome="lock" width={12} height={12} />nada grava</span>
      <button type="button" className="aviso-imitacao-voltar" onClick={vm.voltarAEu}>Voltar a mim</button>
    </div>
  );
}
