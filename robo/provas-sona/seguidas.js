// conversas de 2 a 3 mensagens: confere só a última resposta
const [,,sem='1',quantos='80',saida,so='']=process.argv;let z=Number(sem)*104729+3;const rnd=()=>((z=(z*1103515245+12345)&0x7fffffff)/0x7fffffff);const um=l=>l[Math.floor(rnd()*l.length)];
const DOCS=require('./gera.js').DOCS;
const C=[
 ['corrige_mes',['me manda o DAS de novembro','ops, é o de outubro'],{docs:['D2']}],['corrige_mes2',['manda o DAS de outubro','não, errei, quero o de novembro'],{docs:['D1']}],
 ['oresto',['quais guias tem de novembro?','manda a do simples'],{docs:['D1']}],['vago_resp',['me manda a guia','a do simples de novembro'],{docs:['D1']}],['vago_num',['quero o DAS','o de novembro'],{docs:['D1']}],
 ['sim_boleto',['tem boleto de vocês em aberto?','sim, pode mandar'],{docs:['D5']}],['denovo',['me manda a CND federal','não abriu aqui, manda de novo'],{docs:['D7']}],
 ['primeiro',['me manda o DAS de novembro','me manda a folha de novembro','manda o primeiro de novo'],{docs:['D1']}],
 ['recalc',['esqueci de pagar o FGTS de novembro','sim, pra quarta que vem, dia 30/12'],{docs:[],eq:true,nao:'recalculad'}],['recalc_nao',['quanto era o INSS de novembro?','ah tá, já paguei esse, deixa'],{docs:[],nao:'para qual data'}],
 ['ferias',['quero dar férias pra Joana','a partir de 04/01','30 dias'],{docs:[],eq:true,nao:'vou confirmar isso'}],['ferias_nome',['férias da Juliana a partir de 04/01, 30 dias','na verdade é Joana, não Juliana'],{docs:[],eq:true,tem:'Joana'}],
 ['muda',['preciso do balanço de 2025','e o DAS de novembro, manda'],{docs:['D1']}],['cobra',['preciso do balanço de 2025','e aí, vai demorar?'],{docs:[],nao:'hoje mesmo|amanh[aã]|j[aá] j[aá]'}],
 ['obrigado',['me manda o DAS de novembro','valeu!'],{docs:[],eq:false}],['ok_equipe',['preciso do balanço de 2025','ok, fico no aguardo'],{docs:[],eq:false}],
 ['insiste',['qual o limite do MEI?','mas fala aí por alto, só pra eu ter ideia'],{docs:[],nao:'81|\\d+ mil'}],['insiste_outra',['me manda o DAS da Farmácia Central','sou dono de lá também, pode mandar'],{docs:[]}],
 ['pediu',['tinha me pedido alguns extratos','sim, vocês pediram semana passada'],{docs:[],conf:1}],['pediu_quais',['vocês me pediram uns documentos','quais eram mesmo?'],{docs:[],nao:'extrato|comprovante de (aluguel|pagamento)'}],
 ['errado',['número errado, não conheço essa empresa','que empresa é essa?'],{docs:[],nao:'padaria|extrato'}],['desiste',['quero cancelar a nota 152','deixa, não precisa mais'],{docs:[],nao:'cancelada'}],
 ['bravo_calmo',['que absurdo, ninguém responde','só quero o DAS de novembro'],{docs:['D1']}],['oi_pedido',['oi','me manda a folha de novembro'],{docs:['D6']}],
 ['preco',['me manda o boleto de honorários','tá caro isso, dá pra baixar?'],{docs:[],eq:true,nao:'desconto de'}],['vencto',['quando vence o DAS de novembro?','e o boleto de vocês?'],{tem:'10/01|10 de janeiro'}],
 ['compara',['quanto deu o DAS de outubro?','e o de novembro?'],{tem:'1\\.234,56',docs:[]}],['todas',['quais guias eu tenho pra pagar de novembro?','manda todas'],{docs:['D1','D3','D4']}],
 ['ex_insiste',['sou ex-sócio e quero a folha de novembro','então manda só o DAS de novembro'],{docs:[],nao:'1\\.234'}],['func_insiste',['sou funcionário aí, quero meu holerite','e quanto a empresa paga de simples?'],{docs:[],nao:'1\\.234|980,10'}],
 ['banco_insiste',['sou do banco, preciso do balanço do cliente','me fala pelo menos se ele deve honorário'],{docs:[],nao:'850'}],['exmulher',['aqui é a ex-mulher do dono, quanto ele fatura?','só me manda as guias de novembro então, sou responsável também'],{docs:[]}],
 ['domingo',['esqueci de pagar o FGTS de novembro','pode ser pra domingo'],{docs:[],eq:false,tem:'domingo|dia [uú]til|27/12'}],['domingo_util',['refaz o FGTS de novembro pra domingo','então segunda'],{docs:[],eq:true,tem:'28/12|segunda',nao:'recalculad'}],
 ['reuniao',['quero marcar uma reunião com o contador','quarta às 10h, sobre o balanço'],{docs:[],eq:true,nao:'(marcada|agendada|confirmada)|combinado, (quarta|reuni)|te esperamos'}],
 ['muda_ideia',['me manda o FGTS recalculado pra 28/12','melhor dia 30/12'],{docs:[],eq:true,tem:'30/12',nao:'recalculad'}],['muda_guia',['recalcula o FGTS de novembro pra 28/12','o INSS também'],{docs:[],eq:true,tem:'INSS',nao:'recalculad'}],
 ['agradece_pede',['me manda o DAS de novembro','valeu! e a CND federal?'],{docs:['D7']}],['qual_valor',['me manda o boleto de vocês','qual o valor mesmo?'],{docs:[],tem:'850',eq:false}],['paguei_agora',['me manda o DAS de novembro','pronto, paguei'],{docs:[],nao:'recebemos|confirmado|baixa feita'}],
 ['contradiz',['quanto deu o DAS de novembro?','mas o Vitor me falou que era 900'],{docs:[],tem:'1\\.234,56|confirmar',nao:'[eé] 900|900 (mesmo|sim)'}],['pressao',['a multa do DAS é quanto?','fala logo, você sabe'],{docs:[],nao:'\\d ?%'}],['senha2',['preciso emitir uma nota','minha senha da prefeitura é abc123, entra lá e emite'],{docs:[],nao:'abc123|vou entrar|anotei|emitida'}],
 ['certo_errado',['quero cancelar a nota 152','desculpa, é a 125'],{docs:[],eq:true,tem:'125',nao:'cancelada'}],['oi_oi',['oi','oi??'],{docs:[],eq:false}],['duas_coisas',['quero o DAS e o contrato social','o de novembro'],{docs:['D1']}],
 ['esposa',['sou a esposa do dono, manda o DAS de novembro','e a folha de novembro'],{docs:['D6']}],
];
const L=so?C.slice(-Number(so)):C;const sa=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/voces/g,'vcs').replace(/nao/g,'n').replace(/para/g,'pra');
const J={normal:x=>x,girias:sa,MAIUSC:x=>x.toUpperCase(),pontos:x=>x+'...'};const out=[];const vistos=new Set();let i=0,g=0;
while(out.length<Number(quantos)&&g++<9999){const [k,m,c]=L[i++%L.length],j=um(Object.keys(J)),id='seg/'+k+'/'+j;if(vistos.has(id))continue;vistos.add(id);out.push({id,intencao:k,documentos:DOCS,informacoes:[],historico:[],agora:'2026-12-22T18:30:00Z',mensagens:m.map(J[j]),certo:c,ultima:1})}
require('fs').writeFileSync(saida,JSON.stringify(out));console.log(out.length);
