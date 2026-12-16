// ViewModel da aba Clientes do app (01/12/2026, a aba Clientes do entregas.html): a busca por nome, código ou CNPJ, só os que
// recebem pelo Entregas ou todos, a região, e em cada cliente o mapa e a ligação num toque; tocar abre a página do cliente do
// nads (Resumo, Entregas mês a mês, Cadastro, Receita, Contatos, Documentos e Ações).
import { entregas } from '@nads/core';
import { useMemo, useState } from 'react';
import { useEntregasDeDocumentos } from '../../tarefas/dados/repo';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { abrirFora, vibrar } from '../dados/aparelho';

const POR_VEZ = 60;

export function useClientesNoCelular() {
  const repo = useEntregasDeDocumentos();
  const janelas = useJanelasDasEntregas();
  const clientes = repo.clientes();
  const naRota = repo.naRota().lista;
  const [busca, setBusca] = useState('');
  const [soEntregas, setSoEntregas] = useState(true);
  const [zona, setZona] = useState('');
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const comParada = useMemo(() => new Set(naRota.map(e => e.clienteId).filter(Boolean)), [naRota]);
  const q = busca.trim();
  const filtrados = useMemo(() => clientes.lista
    .filter(c => c.ativo && (!soEntregas || c.entrega || comParada.has(c.id)) && (!zona || c.zona === zona) && (!q || entregas.clienteCombina(c, q)))
    .sort((a, b) => entregas.rotuloDoCliente(a).localeCompare(entregas.rotuloDoCliente(b), 'pt-BR', { numeric: true })),
  [clientes.lista, soEntregas, zona, q, comParada]);

  return {
    carregando: !clientes.carregada,
    erro: clientes.erro,
    busca, setBusca: (v: string) => { setBusca(v); setMostrar(POR_VEZ); },
    soEntregas, setSoEntregas: (v: boolean) => { vibrar('leve'); setSoEntregas(v); setMostrar(POR_VEZ); },
    zonas: entregas.ZONAS.map(z => ({ ...z, ativa: zona === z.valor, alternar: () => { vibrar('leve'); setZona(x => (x === z.valor ? '' : z.valor)); setMostrar(POR_VEZ); } })),
    total: filtrados.length,
    clientes: filtrados.slice(0, mostrar).map(c => {
      const mapa = entregas.linkDoMapa(c);
      const ligar = entregas.linkDaLigacao(c.telefone);
      return {
        id: c.id,
        nome: entregas.rotuloDoCliente(c),
        iniciais: entregas.iniciaisDoCliente(c.nomeFantasia || c.nome),
        sub: [c.cidade || c.bairro, c.zona ? entregas.rotuloDaZona(c.zona) : 'sem região'].filter(Boolean).join(' · '),
        naRota: comParada.has(c.id),
        abrir: () => janelas.abrir({ tipo: 'cliente', clienteId: c.id, consulta: false }),
        irAteLa: mapa ? () => { vibrar('leve'); abrirFora(mapa); } : null,
        ligar: ligar ? () => { vibrar('leve'); abrirFora(ligar); } : null,
      };
    }),
    mais: filtrados.length > mostrar ? 'Mostrar mais ' + Math.min(POR_VEZ, filtrados.length - mostrar) : '',
    mostrarMais: () => setMostrar(m => m + POR_VEZ),
  };
}
