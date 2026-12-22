// O andamento da REINF que estava no navegador vai para o banco uma vez (22/12/2026). Até aqui cada pessoa tinha o seu, no
// localStorage ('nads-reinf'); na primeira vez que alguém do Fiscal (ou o admin, que são quem grava) abre a tela, o que ela mudou
// sobe. A empresa que já está no banco não é sobrescrita: vale quem chegou primeiro, e o aviso diz quais ficaram diferentes para a
// pessoa conferir. Deu certo, a chave vira 'nads-reinf-levado' (uma cópia, para não perder nada); deu errado, fica como estava e
// tenta de novo na próxima abertura. Nos exemplos e no modo desenvolvedor, nada muda no navegador.
import { tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect } from 'react';
import { emConsulta } from '../../../../../comum/travaDoModoDev';
import { useOperador } from '../../../casca/operador';
import { useReinfDoFiscal } from '../../../dados/repo';

const CHAVE = 'nads-reinf';
const LEVADO = 'nads-reinf-levado';
/** uma tentativa por abertura do nads (a tela pode abrir em mais de uma aba de dentro) */
let tentou = false;

const guardado = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
function marcarLevado(texto: string) {
  try { localStorage.setItem(LEVADO, texto); localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: levar de novo não muda nada */ }
}

export function useLevarDoNavegador() {
  const repo = useReinfDoFiscal();
  const { carregada, falhou } = repo.andamento();
  const op = useOperador().operador;
  const { aviso } = useRetorno();
  const pode = !repo.exemplos && carregada && !falhou && !!op && (op.admin || op.departamento === 'fiscal') && !emConsulta();
  useEffect(() => {
    if (!pode || tentou) return;
    const texto = guardado();
    if (!texto) return;
    tentou = true;
    const lista = t.reinfDoNavegador(texto);
    if (!lista.length) { marcarLevado(texto); return; }
    repo.levarDoNavegador(lista).then(r => {
      if (!r) return;
      marcarLevado(texto);
      if (r.levadas.length || r.diferentes.length) {
        aviso({
          tom: r.diferentes.length ? 'info' : 'ok', titulo: 'O andamento da REINF agora é o mesmo para toda a equipe',
          texto: (r.levadas.length ? r.levadas.length + (r.levadas.length === 1 ? ' empresa deste navegador foi para o banco.' : ' empresas deste navegador foram para o banco.') : '')
            + (r.diferentes.length ? (r.levadas.length ? ' ' : '') + 'Já estavam no banco com outro andamento, confira: ' + r.diferentes.join(', ') + '.' : ''),
        });
      }
    }, () => aviso({ tom: 'erro', titulo: 'O andamento da REINF deste navegador não foi para o banco', texto: 'Nada se perdeu: o nads tenta de novo na próxima vez que abrir.' }));
  }, [pode, repo, aviso]);
}
