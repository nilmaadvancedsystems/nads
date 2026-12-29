// ViewModel de Configurações › Desenvolvedor › Sona (29/12/2026: "configurar e mudar os usuarios... e salvar direto"): os caminhos da
// Sona com quem ela chama em cada um, e os tempos da espera. Cada toque grava na hora. Só quem abre a Sona pode ser escolhido.
import { robos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useOperador } from '../../../casca/operador';
import { ajustesDaSona, type AjustesGravados } from '../../../dados/ajustesDaSona';
import { useAcesso } from '../../../dados/repo';

export interface PessoaDoCaminho { uid: string; nome: string; marcada: boolean }
export interface LinhaDoCaminho {
  id: robos.CaminhoDaSona; grupo: string; rotulo: string;
  /** o que aparece à direita: os nomes, ou "Fiscal inteiro" */
  quem: string;
  como: string;
  /** o dono mudou este caminho */
  mudou: boolean;
  pessoas: PessoaDoCaminho[];
}
export type Tempo = 'chamarDeNovoMin' | 'perguntarMin';

const SETOR = { fiscal: 'Fiscal', dp: 'DP', contabil: 'Contábil' } as const;
const COMO: Record<robos.Caminho['como'], string> = { direto: 'Ela já passa para', escolha: 'O cliente escolhe entre', uma: 'Ela diz o nome e passa para' };
const TEMPOS: readonly [Tempo, string][] = [['chamarDeNovoMin', 'Chama de novo quem não aceitou depois de'], ['perguntarMin', 'Pergunta ao cliente se ele aguarda depois de']];
const iguais = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every(x => b.includes(x));

export function useAjustesDaSona() {
  const acesso = useAcesso();
  const equipe = acesso.equipe();
  const { operador } = useOperador();
  const { toast } = useRetorno();
  const [gravados, setGravados] = useState<AjustesGravados | null>(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState<robos.CaminhoDaSona | null>(null);
  useEffect(() => ajustesDaSona().ouvir(setGravados, m => setErro('Não li os ajustes: ' + m)), []);
  const admin = !!operador?.admin;
  const lista: robos.PessoaDaEquipe[] = equipe.lista.map(u => ({ uid: u.uid, nome: u.nome, departamento: u.departamento, nivel: u.nivel, ativo: u.ativo }));
  const nomeDe = (uid: string) => String(lista.find(p => p.uid === uid)?.nome || '').trim();
  const podem = lista.filter(robos.podeSerEscolhido).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const ajustes = gravados?.ajustes ?? robos.SEM_AJUSTES;

  /** os de agora: a escolha do dono ou o de sempre */
  const deAgora = (id: robos.CaminhoDaSona): string[] => robos.escolhidos(lista, ajustes, id)?.map(p => p.uid) ?? robos.deSempre(lista, id);

  const linhas: LinhaDoCaminho[] = robos.CAMINHOS_DA_SONA.map(c => {
    const uids = deAgora(c.id), mudou = !!robos.escolhidos(lista, ajustes, c.id);
    const setorInteiro = !mudou && c.como === 'direto' && uids.length > 1;
    return {
      id: c.id, grupo: c.grupo, rotulo: c.rotulo, mudou, como: COMO[c.como],
      quem: setorInteiro ? SETOR[c.setor] + ' inteiro' : uids.length ? uids.map(nomeDe).join(', ') : 'ninguém',
      pessoas: podem.map(p => ({ uid: p.uid, nome: String(p.nome).trim(), marcada: uids.includes(p.uid) })),
    };
  });

  async function gravar(novo: robos.AjustesDaSona) {
    if (!admin) { toast('Só um administrador muda a Sona.'); return; }
    setErro('');
    try {
      await ajustesDaSona().gravar(novo, { nome: operador?.nome || '', uid: acesso.meuUid() });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setErro(/permission|insufficient/i.test(m) ? 'O banco não deixou: só o administrador salva.' : 'Não salvou: ' + m);
    }
  }
  const comQuem = (id: robos.CaminhoDaSona, uids: string[]) => {
    const quem = { ...ajustes.quem };
    // igual ao de sempre não é escolha: quem entrar no setor depois continua entrando
    if (!uids.length || iguais(uids, robos.deSempre(lista, id))) delete quem[id]; else quem[id] = uids;
    void gravar({ ...ajustes, quem });
  };

  return {
    carregado: !!gravados && equipe.carregada,
    erro, linhas, admin, aberto,
    grupos: [...new Set(linhas.map(l => l.grupo))],
    abrir: (id: robos.CaminhoDaSona) => setAberto(a => (a === id ? null : id)),
    marcar(id: robos.CaminhoDaSona, uid: string) {
      if (robos.CAMINHOS_DA_SONA.find(x => x.id === id)!.como === 'uma') { comQuem(id, [uid]); return; }
      const atual = deAgora(id), novo = atual.includes(uid) ? atual.filter(u => u !== uid) : [...atual, uid];
      if (!novo.length) { toast('Deixe pelo menos uma pessoa.'); return; }
      comQuem(id, novo);
    },
    voltar: (id: robos.CaminhoDaSona) => comQuem(id, []),
    tempos: TEMPOS.map(([id, rotulo]) => {
      const [min, max] = robos.LIMITE_DOS_TEMPOS[id];
      const minimo = id === 'perguntarMin' ? Math.max(min, ajustes.chamarDeNovoMin + 1) : min;
      return { id, rotulo, valor: ajustes[id], menos: ajustes[id] > minimo, mais: ajustes[id] < max };
    }),
    ajustarTempo(id: Tempo, passo: 1 | -1) { void gravar(robos.lerAjustes({ ...ajustes, [id]: ajustes[id] + passo })); },
    gravadoPor: gravados?.por ? 'Salvo por ' + gravados.por + (gravados.em ? ' em ' + new Date(gravados.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '') : '',
  };
}
