// ViewModel do painel Senhas › Certificados (07/10/2026: "um dashboard de certificados próximos a vencer, vencidos,
// válidos"; depois "eu queria algo mais gráfico"): a validade fica às claras no cofre, então o painel não precisa abrir
// o cofre. As fatias por situação (a rosca), os vencimentos mês a mês dos próximos 12 meses (as barras), os cartões dos
// que pedem atenção e a lista filtrada por situação ou por mês; clicar abre a empresa (precisa do cofre aberto).
// A busca da lista (Savio, 15/10/2026: "colocar um campo de busca na rotina de armazenamento de certificados"): por
// empresa, código e CNPJ, sem acento e sem diferenciar maiúsculas.
import { cofre as c, empresas, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useOperador } from '../../casca/operador';
import { ligarAvisoDeCertificados, ouvirAvisoDeCertificadosLigado } from '../../dados/fonte';
import { useGmailDoEntregas } from '../../dados/repo';
import { useCofre } from './useCofre';
import { documentoCombina } from '../../../../comum/documentoNaBusca';

export type FiltroDeCertificados = 'vence' | 'vencido' | 'ok' | 'sem';

// a maiúscula vem daqui, não do CSS (revisão da UI, 16/10/2026: o capitalize das barras virava "eSocial" em "ESocial" no DP)
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function useCertificados() {
  const vm = useCofre();
  const { toast } = useRetorno();
  const clientes = useGmailDoEntregas().clientes().lista;
  const [busca, setBusca] = useState('');
  const [filtro, setFiltroBruto] = useState<FiltroDeCertificados>('vence');
  /** o mês das barras escolhido (aaaa-mm); com ele, a lista é a dos que vencem nesse mês */
  const [mes, setMes] = useState<string | null>(null);
  const [aberta, setAberta] = useState<{ nome: string; codigo: number | null } | null>(null);
  // ligar e desligar o aviso de vencimento (Vitor, 19/10/2026: "bota para desativar as notificações de certificados")
  const admin = !!useOperador().operador?.admin;
  const [avisos, setAvisos] = useState(true);
  useEffect(() => ouvirAvisoDeCertificadosLigado(setAvisos), []);
  const hoje = new Date();
  const todas = empresas.EMPRESAS_COM_DP.map(e => {
    const d = vm.itens.get(formatos.slug(e.nome));
    const s = c.situacaoDoCertificado(d?.temCertificado ? d.validade : undefined, hoje);
    return { chave: (e.codigo ?? '') + e.nome, codigo: e.codigo, nome: e.nome, validade: d?.temCertificado ? d.validade || '' : '', ...s };
  });
  type Linha = (typeof todas)[number];
  const contagem: Record<FiltroDeCertificados, number> = { vence: 0, vencido: 0, ok: 0, sem: 0 };
  for (const l of todas) contagem[l.situacao]++;

  const porMes = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    const chave = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const doMes = todas.filter(l => (l.situacao === 'vence' || l.situacao === 'ok') && l.validade.startsWith(chave));
    return { chave, rotulo: MESES[d.getMonth()], ano: i === 0 || d.getMonth() === 0 ? String(d.getFullYear()) : '', total: doMes.length, logo: doMes.some(l => l.situacao === 'vence') };
  });

  const porDias = (a: Linha, b: Linha) => (a.dias ?? 0) - (b.dias ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR');
  // o CNPJ de cada empresa vem do cadastro do Entregas (cliente com o mesmo código do ERP), sem pontuação
  const cnpjDoCodigo = new Map<number, string>();
  for (const k of clientes) { const cod = Number(k.codigo); if (k.codigo && Number.isFinite(cod) && k.documento) cnpjDoCodigo.set(cod, formatos.limparDocumento(k.documento)); }
  const q = formatos.normalizarTexto(busca);
  const bate = (l: Linha) => !q || formatos.normalizarTexto(l.nome).includes(q)
    || (l.codigo != null && String(l.codigo).includes(q))
    || documentoCombina(cnpjDoCodigo.get(l.codigo ?? -1), busca, 1);
  const daLista = (mes ? todas.filter(l => l.situacao !== 'sem' && l.validade.startsWith(mes)) : todas.filter(l => l.situacao === filtro)).filter(bate);
  const linhas = daLista.sort(!mes && filtro === 'vencido' ? (a, b) => porDias(b, a) : porDias);
  return {
    cofre: vm,
    carregando: vm.estado === 'carregando',
    // o centro da rosca é o total do anel, como no DP e no catálogo (revisão da UI, 18/10/2026: o anel tinha as 236 empresas
    // e o centro dizia só as 6 com certificado)
    totalDeEmpresas: todas.length,
    contagem, porMes, linhas, filtro, mes, busca, setBusca,
    /** o aviso de vencimento (o celular e o e-mail do robô e a faixa da Tarefas): o admin liga e desliga */
    admin, avisos,
    async alternarAvisos() {
      const novo = !avisos;
      try { await ligarAvisoDeCertificados(novo); toast(novo ? 'Avisos de certificado ligados.' : 'Avisos de certificado desligados.'); }
      catch (e) { toast('Não deu para mudar: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** os que pedem atenção: os que vencem logo (do mais perto) e os vencidos (do mais recente) */
    urgentes: [...todas.filter(l => l.situacao === 'vence').sort(porDias), ...todas.filter(l => l.situacao === 'vencido').sort((a, b) => porDias(b, a))],
    setFiltro: (f: FiltroDeCertificados) => { setFiltroBruto(f); setMes(null); },
    escolherMes: (m: string) => setMes(x => (x === m ? null : m)),
    aberta, abrir: (nome: string, codigo: number | null) => { if (vm.bloqueio) { toast(vm.bloqueio); return; } setAberta({ nome, codigo }); }, fechar: () => setAberta(null),
  };
}
