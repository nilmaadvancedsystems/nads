// A nota de gado vivo × a de carne, e a nota avulsa (série 890-899) entre dois clientes (23/12/2026). node teste-arquivador-notas.js
'use strict';
const R = require('./arquivador-regras'), K = require('./arquivador-chaves');
let total = 0, falhas = 0;
const igual = (nome, obtido, esperado) => { total++; if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); } };
const linhas = [{ codigo: 921, razao: 'PRODUTOR EXEMPLO ALFA', doc: '52998224725', regime: 'Física' }, { codigo: 931, razao: 'CRIADOR MODELO BETA', doc: '11144477735', regime: 'Física' }];
const cad = R.montarCadastro(linhas, linhas.map(l => l.codigo + ' - ' + l.razao));
const comDv = s => { for (let d = 0; d < 10; d++) if (K.chaveValida(s + d)) return s + d; throw new Error('chave'); };
const chave = (cnpj, serie, num) => comDv('3126' + '12' + cnpj + '55' + serie + String(num).padStart(9, '0') + '1' + '12345678');
const SEFAZ = '11222333000181', MERCADO = '11444777000161';
const danfe = (ch, emitente, doc, destino, docDestino, item) => 'NF-e\nRECEBEMOS DE ' + emitente + ' OS PRODUTOS E/OU SERVIÇOS CONSTANTES NA NOTA FISCAL ELETRÔNICA INDICADA ABAIXO.\nIDENTIFICAÇÃO DO EMITENTE\n' + emitente
  + '\nDANFE\nDOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA\nCHAVE DE ACESSO\n' + ch.replace(/(\d{4})(?=\d)/g, '$1 ') + '\nPROTOCOLO DE AUTORIZAÇÃO\n131268174753260 - 07/12/2026 11:09:35\nCNPJ / CPF\n' + doc
  + '\nDESTINATÁRIO / REMETENTE\n' + destino + '\n' + docDestino + '\nDATA DE EMISSÃO\n07/12/2026\nDADOS DOS PRODUTOS / SERVIÇOS\n' + item;
const decidir = (nome, texto, chaves) => R.decidir({ nome, rel: nome, texto: [texto] }, { cadastro: cad, hoje: new Date(2026, 11, 23), chaves });
const ver = d => [d.acao, d.motivo || null, d.cliente, (d.destinoRelativo || '') + '\\' + (d.nomeFinal || ''), (d.copias || []).map(c => [c.cliente, (c.destinoRelativo || '') + '\\'])];

// 1. gado vivo
const boi = 'GADO BOVINO PARA RECRIA 01022190 040 5.101 CB 8,00 6.250,00', carne = 'RETALHO CARNE BOVINO KG 02013000 060 5.405 KG 1,04 29,90', leite = 'LEITE 04029900 0102 5.102 UN 2,00';
igual('NCM 0102 é gado; carne, miúdos e o CST 0102 do leite não', [boi, carne, leite, 'MIUDOS BOVINO FIGADO 02062200 0500 5.929 KG'].map(R.ehGadoVivo), [true, false, false, false]);
igual('o boi com o NCM digitado errado continua gado; a ração para engorda não', ['GADO BOVINO PARA RECRIA/BEZERROS PARA RECRIA 05040011 040 5.101 CB 42,00', 'BOVINO MACHO PARA ABATE 99999999 051 1.101', 'RACAO PARA BOVINOS PARA ENGORDA 23099010 040 5.102 SC'].map(R.ehGadoVivo), [true, true, false]);
igual('a nota com carne e um boi vivo é de gado', R.ehGadoVivo(carne + '\n' + boi), true);
igual('sem a tabela: a palavra, menos a da carne, da ração e da vacina', ['VENDA DE GADO', 'NOVILHAS 12 MESES', 'CARNE DE GADO', 'CARNE BOVINO', 'RACAO PARA BOVINOS', 'VACINA BOVINOS'].map(R.ehGadoVivo), [true, true, false, false, false, false]);
igual('o protocolo de 15 dígitos não é a tabela dos produtos', R.ehGadoVivo('131268174753260 - VENDA DE GADO'), true);
const chM = chave(MERCADO, '001', 480);
const m = i => ver(decidir(chM + ' - MERCADO EXEMPLO LTDA.pdf', danfe(chM, 'MERCADO EXEMPLO LTDA', '11.444.777/0001-61', 'PRODUTOR EXEMPLO ALFA', '529.982.247-25', i)));
igual('a carne do mercado: RECEBIDOS\\NF-e, sem GADO no nome', [/RECEBIDOS\\NF-e\\/.test(m(carne)[3]), /GADO/.test(m(carne)[3])], [true, false]);
igual('o boi comprado: AGRO\\GADO', /RECEBIDOS\\ESPECÍFICOS\\AGRO\\GADO\\.*NF-e GADO 480/.test(m(boi)[3]), true);

// 2. a nota avulsa: a chave traz o CNPJ da SEFAZ
const chA = chave(SEFAZ, '891', 54000001), tA = danfe(chA, 'PRODUTOR EXEMPLO ALFA', '529.982.247-25', 'CRIADOR MODELO BETA', '111.444.777-35', boi);
const indice = { achar: ch => ch === chA ? [921, 931].map(cliente => ({ de: 'doc', cliente, sub: ['FISCAL', 'PESSOA FISICA', '06. XML', 'NF-e', '12'] })) : [] };
for (const nome of [chA + ' - PRODUTOR EXEMPLO ALFA.pdf', 'nota.pdf']) {
  const v = ver(decidir(nome, tA, indice));
  igual('a avulsa entre dois clientes (' + nome.slice(-12) + '): EMITIDOS no vendedor, RECEBIDOS no comprador, fora da pasta do XML',
    [v[0], v[2], /\\EMITIDOS\\/.test(v[3]), v[4].length, (v[4][0] || [])[0], /\\RECEBIDOS\\/.test((v[4][0] || [])[1]), /XML/.test(JSON.stringify(v))], ['ARQUIVAR', 921, true, 1, 931, true, false]);
}
igual('o emitente da avulsa: só na série 890 a 899', [R.emitenteDaAvulsa(chA, 'nota.pdf', tA, cad), R.emitenteDaAvulsa(chM, 'nota.pdf', tA, cad)], [[921], []]);
igual('... sem o quadro do destinatário, não adivinha', R.emitenteDaAvulsa(chA, 'nota.pdf', '529.982.247-25\n111.444.777-35', cad), []);
console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
process.exit(falhas ? 1 : 0);
