// ViewModel da janela Novo usuário (Cadastro › Usuários; o "Criar acesso" do Entregas): nome, senha, departamento, nível e os papéis a
// mais; mostra o login que a pessoa vai usar e os papéis que a conta vai ter. Só o Diretor e o Dono criam (a regra do banco).
import { usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { linkDoConvite } from './linkDoConvite';
import { useOperador } from '../../../casca/operador';
import { useAcesso } from '../../../dados/repo';

/** Os papéis que se dão à mão (o resto vem do departamento e do nível). */
const EXTRAS: readonly usuarios.Papel[] = ['admin', 'office_boy', 'equipe_geral', 'desenvolvedor', 'financeiro'];

export function useNovoUsuario(aoCriar: () => void = () => {}) {
  const repo = useAcesso();
  const { toast } = useRetorno();
  const mudaEquipe = usuarios.podeExcluirUsuarios(useOperador().operador);
  const [nome, setNome] = useState('');
  const [sobrenome, setSobrenome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [departamento, setDepartamento] = useState<usuarios.Departamento | ''>('');
  const [nivel, setNivel] = useState<usuarios.Nivel | ''>('');
  const [extras, setExtras] = useState<usuarios.Papel[]>([]);
  const [tentou, setTentou] = useState(false);
  const [criando, setCriando] = useState(false);
  const [link, setLink] = useState('');
  const [gerandoLink, setGerandoLink] = useState(false);

  const conta: usuarios.NovaConta = { nome, sobrenome, email, senha, departamento, nivel, extras };
  const emails = repo.equipe().lista.map(p => p.email);
  const erros = usuarios.conferirNovaConta(conta, emails, repo.equipe().lista.map(p => p.nome));
  const limpo = nome.trim().replace(/\s+/g, ' ');
  const papeis = usuarios.papeisDaContaNova(usuarios.ehDepartamento(departamento) ? departamento : null, usuarios.ehNivel(nivel) ? nivel : null, extras)
    .filter(p => p !== 'staff');

  return {
    exemplos: repo.exemplos,
    nome, setNome, sobrenome, setSobrenome, email, setEmail, senha, setSenha, departamento, setDepartamento, nivel, setNivel,
    login: email.trim().toLowerCase() || (limpo.length >= 2 ? usuarios.emailDoNome(limpo) : ''),
    departamentos: usuarios.DEPARTAMENTOS,
    niveis: usuarios.NIVEIS_ESCOLHIVEIS,
    extras: usuarios.PAPEIS.filter(p => EXTRAS.includes(p.id)).map(p => ({ ...p, on: extras.includes(p.id) })),
    alternarExtra: (p: usuarios.Papel) => setExtras(l => (l.includes(p) ? l.filter(x => x !== p) : [...l, p])),
    /** os papéis que a conta vai ter (os do cargo + os marcados) */
    papeis: papeis.map(p => usuarios.PAPEIS.find(x => x.id === p)?.rotulo || p),
    erros: tentou ? erros : [],
    iniciais: limpo ? usuarios.iniciais(usuarios.nomeCompleto({ nome: limpo, sobrenome })) : '?',
    criando,
    /** o link de cadastro (15/10/2026): a pessoa abre, escolhe o nome e a senha e entra com o cargo e os papéis daqui */
    link, gerandoLink,
    podeGerarLink: usuarios.ehDepartamento(departamento) && usuarios.ehNivel(nivel),
    async gerarLink() {
      if (!mudaEquipe) { toast('Só o Diretor ou o Dono muda a equipe.'); return; }
      if (!usuarios.ehDepartamento(departamento) || !usuarios.ehNivel(nivel)) { toast('Escolha o departamento e o nível: a pessoa entra com eles.'); return; }
      if (gerandoLink) return;
      setGerandoLink(true);
      try {
        const codigo = await repo.criarConviteDeCadastro({ departamento, nivel, extras });
        setLink(linkDoConvite(codigo));
        toast('Link de cadastro criado: vale 24 horas e uma vez só.');
      } catch (err) { toast('Não consegui gerar o link: ' + (err as Error).message); } finally { setGerandoLink(false); }
    },
    copiar: () => { void navigator.clipboard.writeText(link).then(() => toast('Link copiado.'), () => toast('Não consegui copiar; selecione o link e copie.')); },
    async criar() {
      setTentou(true);
      if (!mudaEquipe) { toast('Só o Diretor ou o Dono muda a equipe.'); return; }
      if (erros.length || criando) return;
      setCriando(true);
      try {
        await repo.criarConta(conta);
        toast('Acesso criado para ' + limpo + ': entra com o nome (' + usuarios.chaveDoNome(limpo) + ')' + (email.trim() ? ' ou com o e-mail.' : '.'));
        aoCriar();
      } catch (err) {
        toast(err instanceof Error ? err.message : String(err));
      } finally { setCriando(false); }
    },
  };
}
