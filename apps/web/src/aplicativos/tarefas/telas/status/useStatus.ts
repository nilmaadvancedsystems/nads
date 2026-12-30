// ViewModel do status da equipe (23/12/2026): o status de uma pessoa, o que está marcado para depois e como mudar. O da própria
// pessoa fica no popup da foto; o dos outros, na janela de Usuários (só quem administra). A regra é a do core (usuarios/status).
import { usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useAcesso } from '../../dados/repo';

const oArtigo = (a: usuarios.Ausencia) => (a.tipo === 'ferias' ? { nome: 'As férias', fim: 'serão retiradas' } : { nome: 'A folga', fim: 'será retirada' });
const separadas = (a: usuarios.Ausencia, b: usuarios.Ausencia) => (!!a.volta && a.volta <= b.de) || (!!b.volta && b.volta <= a.de);

export function useStatus(uid: string, ligado = true) {
  const repo = useAcesso();
  const { modal, toast } = useRetorno();
  useEffect(() => (ligado ? repo.ouvirStatus() : undefined), [repo, ligado]);
  // o de agora vence sozinho na hora marcada, sem o documento mudar
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { if (!ligado) return; const r = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(r); }, [ligado]);
  const [salvando, setSalvando] = useState(false);
  const doc = repo.status()[uid];
  const lido = usuarios.lerStatus(doc);
  const pessoa = repo.equipe().lista.find(p => p.uid === uid);

  async function gravar(novo: usuarios.DocStatus, ok: string): Promise<boolean> {
    if (!uid || salvando) return false;
    setSalvando(true);
    try { await repo.gravarStatus(uid, novo); setAgora(Date.now()); toast(ok); return true; }
    catch (e) { toast('Não consegui salvar o status: ' + (e as Error).message); return false; }
    finally { setSalvando(false); }
  }

  const emVigor = usuarios.ausenciaDe(doc, agora);
  const marcada = usuarios.ausenciaMarcada(doc, agora);
  const status = usuarios.statusDaPessoa(doc, agora);
  /** vale na hora; se a pessoa está de férias ou folga, ela acaba aqui (a marcada para depois continua) */
  const escolher = (tipo: 'disponivel' | 'ausente') => (tipo === 'ausente' ? gravar(usuarios.ficarAusente(doc, Date.now()), 'Status: Ausente.') : gravar(usuarios.disponivelDeNovo(doc, Date.now()), 'Status: Disponível.'));
  /** só cabe uma ausência: a nova, de outro tipo e em outros dias, tira a que já está marcada; pergunta antes (no mesmo período é correção) */
  async function marcarAusencia(a: usuarios.Ausencia): Promise<boolean> {
    const antes = emVigor || marcada;
    if (antes && antes.tipo !== a.tipo && separadas(antes, a)) {
      const { nome, fim } = oArtigo(antes);
      const sim = await modal({
        icone: 'alert', titulo: 'Trocar por ' + usuarios.ROTULO_DO_STATUS[a.tipo].toLowerCase() + '?',
        texto: nome + ' de ' + usuarios.diaCurto(antes.de) + (antes.volta ? ' (volta ' + usuarios.diaCurto(antes.volta) + ')' : '') + ' ' + fim + ': só dá para marcar uma ausência de cada vez.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Trocar', valor: true, variante: 'btn-primary' }],
      });
      if (!sim) return false;
    }
    return gravar({ agora: lido.agora, ausencia: a }, 'Status salvo: ' + usuarios.ROTULO_DO_STATUS[a.tipo] + '.');
  }
  const outros = repo.equipe().lista.filter(p => p.ativo && p.uid !== uid).sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    uid, salvando, emVigor, marcada,
    cargo: pessoa && (pessoa.departamento || pessoa.nivel) ? usuarios.rotuloDoCargo(pessoa) : '',
    status,
    colegas: outros.filter(p => !!pessoa?.departamento && p.departamento === pessoa.departamento),
    demais: outros.filter(p => !pessoa?.departamento || p.departamento !== pessoa.departamento),
    nomeDe: (u: string) => repo.equipe().lista.find(p => p.uid === u)?.nome || '',
    /** o clique no status: Disponível vira Ausente, e Ausente volta */
    alternar: () => escolher(status.tipo === 'disponivel' ? 'ausente' : 'disponivel'),
    escolher,
    marcarAusencia,
    tirarAusencia: () => gravar({ agora: lido.agora, ausencia: null }, 'Ausência retirada.'),
  };
}
export type VmStatus = ReturnType<typeof useStatus>;

/** O da pessoa logada (uid '' enquanto a equipe não carregou, ou sem login). */
export function useMeuStatus(ligado: boolean): VmStatus {
  return useStatus(useAcesso().meuUid(), ligado);
}
