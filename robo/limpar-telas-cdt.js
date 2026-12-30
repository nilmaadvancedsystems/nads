// A limpeza única das telas da CDT (29/12/2026; o dono: "remove essas cdt q nem e uma cdt"). De 27/11 a 05/12/2026 o robô das
// certidões salvou a TELA "CDT emitida" do site da SEF-MG no lugar da certidão, uma por empresa; em 22/12 o arquivador levou
// todas para CERTIDÕES\ESTADUAL\TELAS DA CDT. Aqui elas saem das pastas dos clientes para a quarentena do Drive
// (G:\Meu Drive\_QUARENTENA ARQUIVADOR, com o caminho de origem; nada é apagado).
// Roda no NILMA-SERVER, pelo G: a nuvem só pode mexer nos arquivos que ela mesma criou (a tentativa de 29/12, 17h25, foi recusada).
// Só sai o PDF que está direto numa pasta com esse nome e que, lido, é mesmo a tela; o resto fica e é contado. A pasta que ficou
// vazia sai junto. Roda uma vez; o fim fica em robo/telasDaCdt (com erro no meio, tenta de novo).
const fs = require('fs');
const path = require('path');
const PASTA = 'TELAS DA CDT';
const SUB = ['SOCIETÁRIO', 'CERTIDÕES', 'ESTADUAL', PASTA];
// = certidoes.eTelaDaCdt (que traz o navegador junto; o teste confere que as duas dizem o mesmo)
const eTela = t => /CDT\s+EMITIDA/i.test(String(t || '')) && /BAIXAR\s+CERTID/i.test(String(t || ''));

/** O texto do PDF inteiro (o textoDoPdf devolve as páginas, não o texto). */
async function lerTexto(buffer) {
  const r = await require('./arquivador-novo').textoDoPdf(buffer);
  if (r.erro) throw new Error('PDF ilegível: ' + r.erro);
  return r.paginas.join('\n');
}

/** drive: a pasta do Drive no disco ("G:\Meu Drive"). Devolve { clientes, telas, ficaram, pastas, erros }. */
async function limparTelasDaCdt(drive, log, { anos = ['2026', '2027'], dia, ler = lerTexto } = {}) {
  const conta = { clientes: 0, telas: 0, ficaram: 0, pastas: 0, erros: 0 };
  const quarentena = path.join(drive, '_QUARENTENA ARQUIVADOR', dia || new Date().toLocaleDateString('pt-BR').replace(/\//g, '-'), PASTA);
  for (const ano of anos) {
    const raiz = path.join(drive, ano);
    if (!fs.existsSync(raiz)) continue;
    for (const cliente of (await fs.promises.readdir(raiz)).filter(n => /^\d+ - /.test(n))) {
      conta.clientes++;
      const pasta = path.join(raiz, cliente, ...SUB);
      try {
        if (!fs.existsSync(pasta)) continue;
        let sobrou = 0;
        for (const nome of await fs.promises.readdir(pasta)) {
          if (nome.toLowerCase() === 'desktop.ini') continue;
          const de = path.join(pasta, nome);
          if (!/\.pdf$/i.test(nome) || !eTela(await ler(await fs.promises.readFile(de)))) { sobrou++; conta.ficaram++; log('telas da CDT: não é a tela, ficou:', de); continue; }
          const para = path.join(quarentena, ano, cliente, nome);
          if (fs.existsSync(para)) throw new Error('já existe na quarentena: ' + para);
          await fs.promises.mkdir(path.dirname(para), { recursive: true });
          await fs.promises.rename(de, para);
          conta.telas++;
        }
        if (!sobrou) { await fs.promises.rmdir(pasta); conta.pastas++; }   // só sai vazia
      } catch (err) { conta.erros++; log('telas da CDT:', pasta, 'ficou para depois -', err.message); }
    }
  }
  return conta;
}

/** null quando já foi feita. Sem nenhum cliente (o G: montando) não vale como feita. */
async function rodarUmaVez(db, drive, log, op) {
  const ref = db.collection('robo').doc('telasDaCdt');
  const s = await ref.get();
  if (s.exists && s.data().feitoEm && s.data().telas) return null;
  const conta = await limparTelasDaCdt(drive, log, op);
  if (!conta.clientes) throw new Error('nenhuma pasta de cliente abriu');
  const agora = new Date().toISOString(), antes = (s.exists && s.data().telas) || 0;
  await ref.set(Object.assign({}, conta, { telas: conta.telas + antes, em: agora, feitoEm: conta.erros ? '' : agora }));
  log('telas da CDT na quarentena do Drive:', conta.telas, '· ficaram', conta.ficaram, '· pastas', conta.pastas, '· erros', conta.erros);
  return conta;
}

/** o: { db, drive, log, ocupado, ocupar, desocupar }: 5 min depois de ligar, quando o arquivador estiver livre; com erro, 3 tentativas. */
function iniciarLimpezaDasTelasDaCdt(o) {
  let vezes = 0;
  const relogio = setInterval(async () => {
    if (o.ocupado()) return;
    if (++vezes > 3) return clearInterval(relogio);
    o.ocupar();
    try { const r = await rodarUmaVez(o.db, o.drive, o.log); if (!r || !r.erros) clearInterval(relogio); }
    catch (err) { o.log('telas da CDT:', err.message); }
    finally { o.desocupar(); }
  }, 5 * 60 * 1000);
}

module.exports = { PASTA, eTela, lerTexto, limparTelasDaCdt, rodarUmaVez, iniciarLimpezaDasTelasDaCdt };
