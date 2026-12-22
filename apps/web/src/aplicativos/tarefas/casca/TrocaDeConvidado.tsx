// O modo convidado do modo desenvolvedor (26/11/2026: "No modo desenvolvedor coloca uma funcao de 2 usuarios ficticios, onde eu
// posso escolher o setor e a hierarquia"; "ai eu posso alterar entre os perfis"; "E ser duas pessoas diferentes vendo o nads,
// coloca no centro"; "O modo guest, apos ligar o desenvolvedor, fica 2 convidados"): no centro do topo, Eu · Convidado 1 ·
// Convidado 2; a engrenagem de cada convidado troca o nome, o setor e a hierarquia. Ser um convidado liga as tarefas de exemplo
// (tudo na memória, nada vai para o banco).
// O "Imitar…" (30/11/2026), no balão do seu nome: o admin ou o dono escolhe alguém da equipe e vê o nads como ela (menus, abas, permissões e as empresas
// dela); o aviso fixo no pé da tela diz quem está sendo imitado e volta a ser você. Enquanto imita, nada grava.
import type { usuarios } from '@nads/core';
import { focarAoAbrir, Icone, MenuSuspenso } from '@nads/ui';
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
        <MenuSuspenso className={'troca-convidado-btn troca-imitar' + (vm.sendoEu || vm.imitando ? ' ativo' : '')} semSeta flutuante largura={380}
          titulo="Ver o nads como…" dica={vm.imitando ? 'Vendo como ' + vm.imitando.nome + ' (nada é salvo). Clique para trocar ou voltar a ser você.' : 'Imitar alguém da equipe: ver o nads como a pessoa vê (só na tela; nada é salvo)'}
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
                  <input type="text" className="input" defaultValue={p.nome} maxLength={40} onBlur={e => { const nome = e.target.value.trim(); if (nome !== p.nome) vm.mudar(p.uid, { nome }); }}
                    // o Esc descarta: o campo volta ao nome de antes, e a saída do foco não tem o que salvar
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') e.currentTarget.value = p.nome; }} />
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

// o menu no padrão dos menus com busca do nads (30/11/2026: "dois scroll e visual que nao encaixa"): a busca fica parada e só a
// lista rola (.menu-busca-lista); os itens são os do MenuSuspenso (o ✓ em quem a tela está sendo)
function ListaParaImitar({ vm, fechar }: { vm: Vm; fechar: () => void }) {
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const lista = vm.pessoas.filter(p => !termo || (p.nome + ' ' + p.resumo).toLocaleLowerCase('pt-BR').includes(termo));
  const escolher = (p: Vm['pessoas'][number]) => { vm.imitar(p); fechar(); };
  return (
    <>
      <button type="button" className="popover-item" role="menuitemradio" aria-checked={vm.sendoEu} onClick={() => { vm.voltarAEu(); fechar(); }}>
        <span className="popover-marca">{vm.sendoEu && <Icone nome="check" />}</span>
        <span className="popover-texto"><b>{vm.eu}</b></span>
        <span className="popover-dica">{vm.sendoEu ? 'você' : 'voltar a mim'}</span>
      </button>
      <hr className="popover-sep" />
      <label className="busca-curta larga">
        <Icone nome="search" />
        {/* o foco depois de o menu aparecer (ele nasce escondido, enquanto mede onde cabe, e o autoFocus se perdia) */}
        <input type="text" placeholder="Imitar alguém da equipe" aria-label="Procurar na equipe" value={busca} onChange={e => setBusca(e.target.value)}
          ref={focarAoAbrir}
          onKeyDown={e => { if (e.key === 'Enter' && lista.length === 1) escolher(lista[0]); }} />
      </label>
      <div className="menu-busca-lista">
        {lista.map(p => (
          <button key={p.uid} type="button" className="popover-item" role="menuitemradio" aria-checked={vm.imitando?.uid === p.uid} onClick={() => escolher(p)}>
            <span className="popover-marca">{vm.imitando?.uid === p.uid && <Icone nome="check" />}</span>
            <span className="popover-texto">{p.nome}</span>
            <span className="popover-dica">{p.resumo}</span>
          </button>
        ))}
        {!vm.equipeCarregada && <p className="hint">Carregando a equipe…</p>}
        {vm.equipeCarregada && !lista.length && <p className="hint">Ninguém com essa busca.</p>}
      </div>
      <hr className="popover-sep" />
      <button type="button" className="popover-item" role="menuitemcheckbox" aria-checked={!!vm.imitando?.novidades} disabled={!vm.imitando}
        title={vm.imitando ? undefined : 'Escolha alguém primeiro'} onClick={() => vm.novidades(!vm.imitando?.novidades)}>
        <span className="popover-marca">{vm.imitando?.novidades && <Icone nome="check" />}</span>
        <span className="popover-texto">Com as novidades do modo desenvolvedor</span>
      </button>
    </>
  );
}

/** O aviso fixo enquanto imita: quem a tela está sendo e o "Voltar a mim". */
function AvisoDeImitacao({ vm }: { vm: Vm }) {
  const i = vm.imitando!;
  return (
    <div className="aviso-imitacao" role="status" aria-live="polite">
      <Icone nome="olho" width={16} height={16} />
      <span>Vendo como <strong>{i.nome}</strong>{i.resumo ? ' · ' + i.resumo : ''}{i.novidades ? ' · com as novidades' : ''}</span>
      <span className="aviso-imitacao-trava"><Icone nome="lock" width={12} height={12} />nada é salvo</span>
      <button type="button" className="aviso-imitacao-voltar" onClick={vm.voltarAEu}>Voltar a mim</button>
    </div>
  );
}
