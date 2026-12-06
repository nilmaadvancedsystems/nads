// ViewModel da proteção do login: se este login precisa ser liberado (proteção ligada, não é admin, ainda não
// liberado), o pedido e o código; e, para o admin, os pedidos esperando (aprovar mostra o código para passar à pessoa).
import { usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useAcesso } from '../../dados/repo';

/** sempre: vale para todos, admin inclusive, mesmo com a proteção desligada (o Financeiro, Vitor, 09/11/2026). */
export function useLiberacao(admin: boolean, sempre = false) {
  const repo = useAcesso();
  const { toast } = useRetorno();
  const config = repo.config();
  const sessao = repo.minhaSessao();
  const pedido = repo.meuPedido();
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  return {
    /** ainda sabendo se precisa */
    carregando: sempre ? !sessao.carregada : !config.carregada || (config.protecao && !admin && !sessao.carregada),
    precisa: sempre ? sessao.carregada && !sessao.liberada : config.protecao && !admin && sessao.carregada && !sessao.liberada,
    pedido,
    /** sem pedido, recusado, revogado ou com o código vencido: mostra "Pedir liberação" */
    pedirDeNovo: usuarios.precisaPedirDeNovo(pedido),
    /** aprovado por uma tela de admin com o nads desatualizado: o código não vale; o admin atualiza e aprova de novo */
    adminDesatualizado: usuarios.aprovadoSemPrazo(pedido),
    codigo,
    setCodigo: (v: string) => { setErro(''); setCodigo(usuarios.codigoDigitado(v)); },
    enviando,
    erro,
    async pedir() {
      setEnviando(true);
      try { await repo.pedir(usuarios.computadorDoNavegador(navigator.userAgent)); } catch (err) { toast('Não consegui pedir: ' + (err as Error).message); } finally { setEnviando(false); }
    },
    async confirmar() {
      if (codigo.length !== 6) { setErro('O código tem 6 números.'); return; }
      setEnviando(true);
      try { await repo.confirmar(codigo); } catch (err) {
        setErro(/venceu/.test((err as Error).message) ? 'O código venceu. Peça a liberação de novo.' : 'Código errado. Confira com quem liberou.');
      } finally { setEnviando(false); }
    },
  };
}

export function useAvisosDeLiberacao(admin: boolean) {
  const repo = useAcesso();
  const { toast } = useRetorno();
  const [codigos, setCodigos] = useState<{ nome: string; computador: string; codigo: string }[]>([]);
  // o pedido aprovado sai da lista na hora (03/12/2026, Vitor: "ao clicar em aprovar, já sai a pop-up de aprovação ... fica só a do
  // número"), sem esperar o banco tirar o pedido de pendente
  const [aprovados, setAprovados] = useState<string[]>([]);
  return {
    pendentes: admin ? repo.pendentes().filter(p => !aprovados.includes(p.id)) : [],
    codigos,
    async aprovar(p: usuarios.PedidoDeLiberacao) {
      setAprovados(l => [...l, p.id]);
      try {
        const codigo = await repo.aprovar(p);
        setCodigos(l => [...l, { nome: p.nome, computador: p.computador, codigo }]);
      } catch (err) {
        setAprovados(l => l.filter(id => id !== p.id));
        toast('Não consegui aprovar: ' + (err as Error).message);
      }
    },
    copiar(codigo: string) {
      void navigator.clipboard?.writeText(codigo).then(() => toast('Código copiado.'), () => toast('Não consegui copiar.'));
    },
    async recusar(p: usuarios.PedidoDeLiberacao) {
      try { await repo.recusar(p); toast('Pedido de ' + p.nome + ' recusado.'); } catch (err) { toast('Não consegui recusar: ' + (err as Error).message); }
    },
    fecharCodigo: (codigo: string) => setCodigos(l => l.filter(c => c.codigo !== codigo)),
  };
}
