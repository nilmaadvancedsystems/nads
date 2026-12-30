// ViewModel de Senhas › Contas gov.br (Vitor, 07/10/2026: "importe essas senhas gov"): as contas gov.br de pessoas no
// cofre (o nome e o nível às claras; o CPF, a senha e a observação embaralhados), a busca, a importação da planilha (lê no
// navegador, mostra a prévia — novas e as que atualizam — e só grava embaralhado) e a conta aberta na janela.
import { cofre as c } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useCofre } from './useCofre';

/** a conta aberta: como está no cofre (lida) e como está na tela (gov) */
type ContaAberta = { id: string; lida: c.SenhaGov; gov: c.SenhaGov };
const formConta = (g?: c.SenhaGov) => ({ login: g?.login || '', senha: g?.senha || '', obs: g?.obs || '' });
/** o que chegou do banco, menos os campos que a pessoa mudou na tela (30/12/2026: a janela aberta voltava a senha que outro trocou) */
const juntar = (tela: c.SenhaGov, lida: c.SenhaGov, nova: c.SenhaGov): c.SenhaGov => {
  const t = formConta(tela), l = formConta(lida), n = formConta(nova);
  return { login: t.login === l.login ? n.login : t.login, senha: t.senha === l.senha ? n.senha : t.senha, obs: t.obs === l.obs ? n.obs : t.obs };
};

type Previa = { arquivo: string; contas: (c.ContaGovDaPlanilha & { id: string; existe: boolean })[]; ignoradas: number };

export function useContasGov() {
  const cofre = useCofre();
  const { toast } = useRetorno();
  const [busca, setBusca] = useState('');
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [importando, setImportando] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [conta, setConta] = useState<ContaAberta | null>(null);
  // a conta nova, digitada à mão (07/10/2026: "coloca um botão de adicionar senha gov")
  const [nova, setNova] = useState<{ nome: string; cpf: string; senha: string; obs: string } | null>(null);
  const [guardandoNova, setGuardandoNova] = useState(false);
  const [salvandoConta, setSalvandoConta] = useState(false);
  const q = busca.trim().toLowerCase();
  const contas = cofre.contasGov.filter(x => !q || x.nome.toLowerCase().includes(q)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const daAberta = aberta ? cofre.contasGov.find(x => x.id === aberta) || null : null;

  // a versão do documento no banco: outra pessoa salvou a mesma conta, lê de novo
  const doc = aberta ? cofre.itens.get(aberta) : undefined;
  const itemVersao = doc ? doc.versao + '|' + doc.atualizadoEm : '';
  useEffect(() => {
    if (!aberta) { setConta(null); return; }
    if (cofre.estado !== 'aberto') return;
    let vale = true;
    void cofre.lerPorId(aberta).then(s => {
      if (!vale) return;
      const nova = formConta(s?.gov);
      setConta(x => (x?.id === aberta ? { id: aberta, lida: nova, gov: juntar(x.gov, x.lida, nova) } : { id: aberta, lida: nova, gov: nova }));
    }).catch(() => { /* a chave do cofre está trocando: lê de novo quando ele abrir */ });
    return () => { vale = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, cofre.estado, itemVersao]);

  return {
    cofre,
    contas,
    total: cofre.contasGov.length,
    busca, setBusca,
    previa,
    importando,
    /** lê a planilha escolhida (nada sai do navegador) e monta a prévia */
    async escolherPlanilha(f: File | null) {
      if (!f) { setPrevia(null); return; }
      const r = c.lerPlanilhaDeSenhas(await f.arrayBuffer());
      if (r.erro) { toast(r.erro); return; }
      const ids = new Set(cofre.contasGov.map(x => x.id));
      const lista = await Promise.all(r.contas.map(async k => { const id = await c.idDaContaGov(k.cpf); return { ...k, id, existe: ids.has(id) }; }));
      setPrevia({ arquivo: f.name, contas: lista, ignoradas: r.ignoradas });
    },
    cancelarPrevia: () => setPrevia(null),
    async importar() {
      if (!previa || importando) return;
      setImportando(true);
      try {
        const n = await cofre.importarContasGov(previa.contas);
        if (n) { toast(n + (n === 1 ? ' conta salva' : ' contas salvas') + ' no cofre.'); setPrevia(null); }
      } catch (e) { toast('Não consegui importar: ' + (e instanceof Error ? e.message : String(e))); } finally { setImportando(false); }
    },
    aberta: daAberta,
    conta: conta && conta.id === aberta ? conta.gov : null,
    setConta: (gov: c.SenhaGov) => setConta(x => x && { ...x, gov }),
    abrir: (id: string) => { if (cofre.bloqueio) { toast(cofre.bloqueio); return; } setAberta(id); },
    fechar: () => setAberta(null),
    salvandoConta,
    async salvarConta() {
      if (!aberta || conta?.id !== aberta || salvandoConta) return;
      setSalvandoConta(true);
      try {
        // só o que a pessoa mudou vai, sobre a conta como está no banco; o CPF não muda (é ele que dá o lugar da conta no cofre)
        const salva = await cofre.salvarConta(aberta, atual => ({ ...juntar(conta.gov, conta.lida, atual), login: atual.login }));
        if (salva) setConta(x => (x?.id === aberta ? { id: aberta, lida: formConta(salva), gov: juntar(x.gov, conta.gov, salva) } : x));
      }
      catch (e) { toast('Não consegui salvar: ' + (e instanceof Error ? e.message : String(e))); }
      finally { setSalvandoConta(false); }
    },
    nova, setNova,
    guardandoNova,
    adicionar: () => setNova({ nome: '', cpf: '', senha: '', obs: '' }),
    /** o que falta para guardar a conta nova ('' = pode guardar) */
    faltaNaNova: !nova ? '' : !nova.nome.trim() ? 'Falta o nome' : nova.cpf.length !== 11 ? 'O CPF tem 11 dígitos' : !nova.senha ? 'Falta a senha' : '',
    async guardarNova() {
      if (!nova || guardandoNova) return;
      setGuardandoNova(true);
      try {
        const id = await c.idDaContaGov(nova.cpf);
        if (cofre.contasGov.some(x => x.id === id)) { toast('Esse CPF já está no cofre.'); setNova(null); setAberta(id); return; }
        const n = await cofre.importarContasGov([{ nome: nova.nome.trim().toUpperCase(), cpf: nova.cpf, senha: nova.senha, obs: nova.obs.trim(), nivel: '' }]);
        if (n) { toast('Salva no cofre.'); setNova(null); }
      } catch (e) { toast('Não consegui salvar: ' + (e instanceof Error ? e.message : String(e))); } finally { setGuardandoNova(false); }
    },
  };
}
