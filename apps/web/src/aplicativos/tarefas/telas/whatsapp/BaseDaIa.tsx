// A base de conhecimento da IA (21/12/2026), nas Configurações do WhatsApp: o que a IA pode explicar ao cliente. Só o item
// aprovado vai para a IA; o rascunho não. Todos leem; quem grava e aprova é o admin (a regra de config). Sem o documento no
// banco, aparece o rascunho inicial do core (só a carta de balanço já aprovada), que vai para o banco na primeira gravação.
import { robos } from '@nads/core';
import { useId, useState } from 'react';
import { BotaoDoZap } from '../suporte/BasicosDoZap';
import { IconeDoZap } from '../suporte/IconeDoZap';
import { useBaseDaIa } from './useBaseDaIa';

const SETORES: readonly { valor: robos.ItemDoSaber['setor']; rotulo: string }[] = [
  { valor: '', rotulo: 'Geral' }, { valor: 'fiscal', rotulo: 'Fiscal' }, { valor: 'contabil', rotulo: 'Contábil' }, { valor: 'dp', rotulo: 'DP' },
];
const nomeDoSetor = (s: robos.ItemDoSaber['setor']) => SETORES.find(x => x.valor === s)?.rotulo || 'Geral';
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const idNovo = (pergunta: string) => semAcento(pergunta).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + Date.now().toString(36);

export function BaseDaIa() {
  const { itens, erro, setErro, gravando, lerDeNovo, podeMexer, marca, guardar, aprovar, aprovarVarios, apagar } = useBaseDaIa();
  const id = useId();
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<robos.ItemDoSaber | null>(null);

  if (!itens) return !erro ? <p className="zap-dica">Lendo a base…</p> : (
    <>
      <p className="zap-erro" role="alert">{erro}</p>
      <div className="zap-cartao"><button type="button" className="zap-opcao zap-config-item" onClick={lerDeNovo}><IconeDoZap nome="reiniciar" /><span>Tentar de novo</span></button></div>
    </>
  );

  if (editando) {
    const d = editando;
    const pronto = !!d.pergunta.trim() && !!d.resposta.trim() && !gravando;
    return (
      <form className="zap-pix-form" onSubmit={e => {
        e.preventDefault();
        if (!pronto) return;
        void guardar(d).then(ok => { if (ok) setEditando(null); });
      }}>
        <label htmlFor={id + 'p'} className="zap-caixinha"><small>Como o cliente pergunta (com os sinônimos, separados por vírgula)</small>
          <textarea id={id + 'p'} rows={2} autoFocus maxLength={robos.MAX_PERGUNTA_DO_SABER} value={d.pergunta} onChange={e => setEditando({ ...d, pergunta: e.target.value })} /></label>
        <label htmlFor={id + 'r'} className="zap-caixinha"><small>O que o escritório responde</small>
          <textarea id={id + 'r'} maxLength={robos.MAX_RESPOSTA_DO_SABER} value={d.resposta} onChange={e => setEditando({ ...d, resposta: e.target.value })} /></label>
        <small className="zap-pix-conta">{d.resposta.length}/{robos.MAX_RESPOSTA_DO_SABER}</small>
        <div className="zap-transferir-setores quatro" role="radiogroup" aria-label="Setor">
          {SETORES.map(s => <button key={s.valor || 'geral'} type="button" role="radio" aria-checked={d.setor === s.valor} onClick={() => setEditando({ ...d, setor: s.valor })}>{s.rotulo}</button>)}
        </div>
        <p className="zap-dica">Escreva só o que é certo para todos os clientes. Prazo ou valor de que não tem certeza: deixe "confirmar com a equipe". Alterado, o item volta a ser rascunho.</p>
        {erro && <p className="zap-erro" role="alert">{erro}</p>}
        <footer><button type="button" className="zap-cancelar" onClick={() => { setEditando(null); setErro(''); }}>Cancelar</button><button type="submit" className="zap-salvar" disabled={!pronto}>Salvar</button></footer>
      </form>
    );
  }

  const q = semAcento(busca.trim());
  const vistos = itens.filter(i => !q || semAcento(i.pergunta + ' ' + i.resposta + ' ' + nomeDoSetor(i.setor)).includes(q));
  const aprovados = itens.filter(i => i.aprovado).length;
  const rascunhos = vistos.filter(i => !i.aprovado).length;
  return (
    <>
      <p className="zap-dica">A IA só explica ao cliente o que está <b>aprovado</b> aqui (e a Legislação do DP). O resto ela não responde: diz que vai confirmar e passa ao setor. {aprovados} de {itens.length} aprovados.</p>
      <label className="zap-busca"><IconeDoZap nome="lupa" /><input type="text" placeholder="Pesquisar na base" aria-label="Pesquisar na base" value={busca} onChange={e => setBusca(e.target.value)} /></label>
      {erro && <p className="zap-erro" role="alert">{erro}</p>}
      <div className="zap-cartao">
        {podeMexer && !q && <button type="button" className="zap-opcao zap-config-item" onClick={() => setEditando({ id: idNovo('item'), pergunta: '', resposta: '', setor: '', aprovado: false, ...marca() })}><IconeDoZap nome="mais" /><span>Novo item</span></button>}
        {/* 21/12/2026: aprovar de uma vez os rascunhos da lista (com a busca, só os achados: "fiscal", "nota"...) */}
        {podeMexer && rascunhos > 0 && <button type="button" className="zap-opcao zap-config-item" disabled={gravando} onClick={() => { void aprovarVarios(vistos); }}><IconeDoZap nome="tique" /><span>{'Aprovar ' + (rascunhos === 1 ? 'o rascunho' : 'os ' + rascunhos + ' rascunhos') + (q ? ' achados' : '')}</span></button>}
        {vistos.map(i => (
          <div key={i.id} className="zap-opcao zap-saber">
            <span><b>{i.pergunta.split(',')[0]}</b><small>{i.resposta}</small>
              <small className="zap-saber-marca">{nomeDoSetor(i.setor)} · {i.aprovado ? 'Aprovado' : 'Rascunho'}{i.por ? ' · ' + i.por : ''}</small></span>
            {podeMexer && <>
              <button type="button" className={'zap-saber-aprovar' + (i.aprovado ? ' feito' : '')} disabled={gravando} onClick={() => aprovar(i)} title={i.aprovado ? 'Voltar a rascunho' : 'Aprovar: a IA passa a usar'}>{i.aprovado ? 'Aprovado' : 'Aprovar'}</button>
              <BotaoDoZap icone="lapis" rotulo="Editar" onClick={() => { setErro(''); setEditando({ ...i }); }} />
              <BotaoDoZap icone="lixeira" rotulo="Excluir" onClick={() => { void apagar(i); }} />
            </>}
          </div>
        ))}
        {!vistos.length && <p className="zap-dica">Nada com “{busca}”.</p>}
      </div>
      {!podeMexer && <p className="zap-dica">Só o admin altera e aprova os itens.</p>}
    </>
  );
}
