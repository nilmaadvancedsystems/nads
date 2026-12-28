// GERADO — NÃO EDITE. Feito por scripts/robo-sci.mjs a partir de packages/core/src/sci/integracao e areaCliente/sciReport*.ts.
// Mudou alguma dessas fontes? Rode `node scripts/robo-sci.mjs` e commite este arquivo junto.
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region packages/core/src/formatos/documento.ts
const valorDe = (c) => c.charCodeAt(0) - 48;
const texto$2 = (v) => String(v ?? "");
const soNumeros = (v) => texto$2(v).replace(/\D/g, "");
const semPontuacao = (v) => texto$2(v).toUpperCase().replace(/^\s*(CNPJ|CPF)\b[\s:.]*/, "").replace(/[\s./\\\-‐‑‒–—−]/g, "");
const FORMA_DO_CNPJ = /^[A-Z\d]{12}\d{2}$/;
const TEM_LETRA = /[A-Z]/;
const PESOS = [
	6,
	5,
	4,
	3,
	2,
	9,
	8,
	7,
	6,
	5,
	4,
	3,
	2
];
function verificadorDoCnpj(base) {
	const pesos = PESOS.slice(PESOS.length - base.length);
	const r = [...base].reduce((s, c, i) => s + valorDe(c) * pesos[i], 0) % 11;
	return r < 2 ? 0 : 11 - r;
}
function cnpjLimpoConfere(d) {
	if (!FORMA_DO_CNPJ.test(d) || /^(\d)\1{13}$/.test(d)) return false;
	return verificadorDoCnpj(d.slice(0, 12)) === Number(d[12]) && verificadorDoCnpj(d.slice(0, 13)) === Number(d[13]);
}
function cnpjComLetras(v) {
	const d = semPontuacao(v);
	return TEM_LETRA.test(d) && cnpjLimpoConfere(d) ? d : "";
}
function limparDocumento(v) {
	return cnpjComLetras(v) || soNumeros(v);
}
function documentoDigitado(v) {
	const d = semPontuacao(v);
	return TEM_LETRA.test(d) && FORMA_DO_CNPJ.test(d) ? d : soNumeros(v);
}
const ehCnpj = (limpo) => FORMA_DO_CNPJ.test(limpo);
function cpfValido(v) {
	const d = documentoDigitado(v);
	if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
	const dv = (n) => {
		const r = [...d.slice(0, n)].reduce((s, c, i) => s + Number(c) * (n + 1 - i), 0) % 11;
		return r < 2 ? 0 : 11 - r;
	};
	return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
function documentoComPontuacao(v) {
	const d = limparDocumento(v);
	if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
	return ehCnpj(d) ? d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5") : d;
}
const FORMA_DA_CHAVE = /^\d{6}[A-Z\d]{12}\d{26}$/;
const ehChave = (limpa) => FORMA_DA_CHAVE.test(limpa);

//#endregion
//#region packages/core/src/areaCliente/guias.ts
const ROTULO_DA_SITUACAO_DA_GUIA = {
	"a vencer": "A vencer",
	"vence hoje": "Vence hoje",
	vencida: "Vencida"
};

//#endregion
//#region packages/core/src/areaCliente/sciReport.ts
const SCI_AUTH = "https://api-auth.sci.com.br";
const SCI_RELATORIO = "https://api-relatorio.sci.com.br";
const SCI_POR_PAGINA = 200;
const SCI_MARGEM_DO_JWT_MS = 3e5;
const SCI_MESES_NA_AREA = 3;
const objeto$2 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : null;
const texto$1 = (v) => typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
const numero = (v) => {
	const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
	return Number.isFinite(n) ? n : NaN;
};
const inteiro$1 = (v) => {
	const n = numero(v);
	return Number.isInteger(n) ? n : NaN;
};
const sim = (v) => v === true || v === 1 || v === "1" || v === "true";
function dataDoSci(v) {
	const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/.exec(texto$1(v));
	if (!m) return "";
	const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
	if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return "";
	return m[3] + "/" + m[2] + "/" + m[1];
}
function lerLoginDoSci(resposta, agora) {
	const r = objeto$2(resposta);
	const token = texto$1(r?.token);
	if (!token) return null;
	const validade = numero(r?.validade);
	return {
		token,
		expiraEm: agora + (validade > 0 ? validade : 3600) * 1e3
	};
}
function sessaoDoSciVale(s, agora) {
	return !!s && s.expiraEm - agora > 3e5;
}
function sessaoDoSciAindaAceita(s, agora) {
	return !!s && s.expiraEm > agora;
}
function lerEmpresasDoSci(resposta) {
	const lista = objeto$2(resposta)?.empresas;
	if (!Array.isArray(lista)) return [];
	const saida = [];
	for (const x of lista) {
		const e = objeto$2(x);
		const empresaId = inteiro$1(e?.empresaId);
		const cnpj = limparDocumento(texto$1(e?.numeroDocumento));
		if (Number.isInteger(empresaId) && empresaId > 0 && cnpj) saida.push({
			empresaId,
			nome: texto$1(e?.nome),
			cnpj
		});
	}
	return saida;
}
function empresaDoSciPeloDocumento(empresas, documento) {
	const d = limparDocumento(documento);
	if (!ehCnpj(d) && d.length !== 11) return null;
	const iguais = [...new Set(empresas.filter((e) => e.cnpj === d).map((e) => e.empresaId))];
	return iguais.length === 1 ? iguais[0] : null;
}
function competenciaDoSci(mes, ano) {
	const m = inteiro$1(mes);
	const a = inteiro$1(ano);
	if (!(a >= 2e3 && a <= 2100) || !(m >= 1 && m <= 13)) return "";
	return a + "-" + String(Math.min(m, 12)).padStart(2, "0");
}
function lerPublicacaoDoSci(x) {
	const p = objeto$2(x);
	if (!p) return null;
	const publicadosId = inteiro$1(p.publicadosId);
	const empresaId = inteiro$1(p.empresaId);
	const competencia = competenciaDoSci(p.mesRef, p.anoRef);
	if (!(publicadosId > 0) || !(empresaId > 0) || !competencia) return null;
	const valor = numero(p.valor);
	const valorPago = numero(p.valorPagamento);
	return {
		publicadosId,
		empresaId,
		competencia,
		tipo: texto$1(p.tipo),
		relatorioId: texto$1(p.relatorioId),
		nomeRelatorio: texto$1(p.nomeRelatorio),
		descricao: texto$1(p.descricao),
		vencimento: dataDoSci(p.dataVencimento),
		valor: Number.isFinite(valor) ? valor : 0,
		individual: sim(p.individual),
		visualizado: sim(p.visualizado),
		vistoEm: dataDoSci(p.dataHoraPrimeiraVisualizacao),
		pagamentoEm: dataDoSci(p.dataPagamento),
		valorPago: Number.isFinite(valorPago) ? valorPago : 0,
		funcionario: texto$1(p.nomeFuncionario),
		tipoFolha: texto$1(p.tipoFolha)
	};
}
function lerPaginaDePublicados(resposta) {
	const pub = objeto$2(objeto$2(resposta)?.publicados);
	const itens = (Array.isArray(pub?.dados) ? pub.dados : []).map(lerPublicacaoDoSci).filter((p) => !!p);
	const paginaAtual = inteiro$1(pub?.paginaAtual);
	const ultimaPagina = inteiro$1(pub?.ultimaPagina);
	return {
		itens,
		paginaAtual: paginaAtual > 0 ? paginaAtual : 1,
		ultimaPagina: ultimaPagina > 0 ? ultimaPagina : 1
	};
}
const referenciaDoSci = (competencia) => competencia.slice(5, 7) + "/" + competencia.slice(0, 4);
function janelaDoSci(hoje, meses = 3) {
	const comp = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
	return {
		de: comp(new Date(hoje.getFullYear(), hoje.getMonth() - Math.max(1, meses) + 1, 1)),
		ate: comp(hoje)
	};
}
function consultaDePublicados(p) {
	const q = new URLSearchParams({
		tipoDocumento: p.recibos ? "relatorio" : "imposto",
		status: "todos",
		empresaId: String(p.empresaId),
		referenciaInicial: referenciaDoSci(p.de),
		referenciaFinal: referenciaDoSci(p.ate),
		individual: p.recibos ? "true" : "false",
		page: String(p.pagina ?? 1),
		registrosPorPagina: String(200)
	});
	if (p.publicadosId) q.set("publicadosId", String(p.publicadosId));
	return q.toString();
}
const ROTULO_DA_SITUACAO_DO_SCI = {
	...ROTULO_DA_SITUACAO_DA_GUIA,
	"pagamento informado": "Pagamento informado"
};
function urlDoPdfDoSci(resposta) {
	const url = texto$1(objeto$2(resposta)?.urlPdf);
	return /^https:\/\/[^\s]+$/.test(url) ? url : "";
}

//#endregion
//#region packages/core/src/areaCliente/sciReportCliente.ts
function publicadosIdDaResposta(resposta) {
	const achar = (x, fundo) => {
		if (!x || typeof x !== "object" || fundo > 4) return 0;
		if (Array.isArray(x)) {
			for (const i of x) {
				const n = achar(i, fundo + 1);
				if (n) return n;
			}
			return 0;
		}
		const o = x;
		const n = Number(o.publicadosId);
		if (Number.isInteger(n) && n > 0) return n;
		for (const v of Object.values(o)) {
			const m = achar(v, fundo + 1);
			if (m) return m;
		}
		return 0;
	};
	return achar(resposta, 0);
}
var ErroDoSci = class extends Error {
	status;
	constructor(status, mensagem) {
		super(mensagem);
		this.status = status;
		this.name = "ErroDoSci";
	}
};
const MAX_PAGINAS$2 = 10;
function criarClienteSciReport(deps) {
	const agora = deps.agora ?? (() => Date.now());
	let sessao = null;
	const empresas = /* @__PURE__ */ new Map();
	async function json(r) {
		if (r.status === 204) return null;
		try {
			return await r.json();
		} catch {
			return null;
		}
	}
	const mensagemDe = (corpo) => {
		const m = corpo && typeof corpo === "object" ? corpo.mensagem : "";
		return typeof m === "string" && m.trim() ? m.trim().slice(0, 200) : "";
	};
	async function entrar() {
		if (sessaoDoSciAindaAceita(sessao, agora())) {
			const r = await deps.buscar(SCI_AUTH + "/api/v1/auth/refresh", {
				method: "POST",
				headers: { Authorization: "Bearer " + sessao.token }
			});
			const nova = r.status === 201 || r.status === 200 ? lerLoginDoSci(await json(r), agora()) : null;
			if (nova) return sessao = nova;
		}
		const s = await deps.segredos();
		if (!s.parceiro || !s.cliente) throw new ErroDoSci(0, "faltam os tokens do SCI Report");
		const r = await deps.buscar(SCI_AUTH + "/api/v1/auth/credencial/login", {
			method: "POST",
			headers: { Authorization: "Basic " + btoa(s.parceiro + ":" + s.cliente) }
		});
		const corpo = await json(r);
		const nova = r.status === 201 || r.status === 200 ? lerLoginDoSci(corpo, agora()) : null;
		if (!nova) throw new ErroDoSci(r.status, r.status === 401 ? "a SCI recusou os tokens (o de Parceiro ou o de Cliente)" : "o login na SCI não deu certo (" + r.status + ")");
		return sessao = nova;
	}
	async function chamar(metodo, caminho, montarCorpo) {
		for (let vez = 0; vez < 2; vez++) {
			const s = sessaoDoSciVale(sessao, agora()) ? sessao : await entrar();
			const r = await deps.buscar(SCI_RELATORIO + caminho, {
				method: metodo,
				headers: {
					Authorization: "Bearer " + s.token,
					Accept: "application/json"
				},
				...montarCorpo ? { body: montarCorpo() } : {}
			});
			if (r.status === 401 && vez === 0) {
				sessao = null;
				continue;
			}
			const corpo = await json(r);
			if (r.status >= 200 && r.status < 300) return corpo;
			throw new ErroDoSci(r.status, mensagemDe(corpo) || "o SCI Report respondeu " + r.status);
		}
		throw new ErroDoSci(401, "o SCI Report recusou o login");
	}
	return {
		async empresaPeloDocumento(documento) {
			const d = limparDocumento(documento);
			if (empresas.has(d)) return empresas.get(d) ?? null;
			if (!ehCnpj(d) && d.length !== 11) return null;
			const formatado = documentoComPontuacao(d);
			const id = empresaDoSciPeloDocumento(lerEmpresasDoSci(await chamar("GET", "/api/v1/empresa/busca/?" + new URLSearchParams({ numeroDocumento: formatado }).toString())), d);
			empresas.set(d, id);
			return id;
		},
		async individuais(empresaId, de, ate, publicadosId) {
			const todas = [];
			for (let pagina = 1; pagina <= MAX_PAGINAS$2; pagina++) {
				const p = lerPaginaDePublicados(await chamar("GET", "/api/v1/publicados/busca?" + consultaDePublicados({
					empresaId,
					de,
					ate,
					pagina,
					publicadosId,
					recibos: true
				})));
				todas.push(...p.itens.filter((x) => x.empresaId === empresaId && x.individual));
				if (p.paginaAtual >= p.ultimaPagina) break;
			}
			return todas;
		},
		async publicacoes(empresaId, de, ate, publicadosId) {
			const todas = [];
			for (let pagina = 1; pagina <= MAX_PAGINAS$2; pagina++) {
				const p = lerPaginaDePublicados(await chamar("GET", "/api/v1/publicados/busca?" + consultaDePublicados({
					empresaId,
					de,
					ate,
					pagina,
					publicadosId
				})));
				todas.push(...p.itens.filter((x) => x.empresaId === empresaId));
				if (p.paginaAtual >= p.ultimaPagina) break;
			}
			return todas;
		},
		async urlDoPdf(publicadosId, empresaId) {
			const q = new URLSearchParams({
				publicadoId: String(publicadosId),
				empresaId: String(empresaId)
			});
			const url = urlDoPdfDoSci(await chamar("PUT", "/api/v1/publicados/visualiza?" + q.toString()));
			if (!url) throw new ErroDoSci(0, "o SCI Report não devolveu o PDF");
			return url;
		},
		async publicar(campos, pdf, nomeDoArquivo) {
			const id = publicadosIdDaResposta(await chamar("POST", "/api/v1/publicacao-manual", () => {
				const f = new FormData();
				for (const [k, v] of Object.entries(campos)) f.append(k, v);
				f.append("arquivo", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), nomeDoArquivo.replace(/[^\w.-]+/g, "_") || "guia.pdf");
				return f;
			}));
			if (id) return id;
			const competencia = campos.anoRef + "-" + campos.mesRef;
			const venc = String(campos.dataVencimento || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
			const valor = Math.round(Number(campos.valor) * 100);
			const achada = (await this.publicacoes(Number(campos.empresaId), competencia, competencia)).filter((p) => p.vencimento === venc && Math.round(p.valor * 100) === valor && (!p.relatorioId || p.relatorioId === campos.relatorioId)).sort((x, y) => y.publicadosId - x.publicadosId)[0];
			if (achada) return achada.publicadosId;
			throw new ErroDoSci(0, "o SCI Report não devolveu o número da publicação");
		}
	};
}

//#endregion
//#region packages/core/src/sci/integracao/config.ts
const GUIAS_DO_SCI = [
	{
		chave: "DAS",
		rotulo: "DAS (Simples Nacional)"
	},
	{
		chave: "DARF-PIS",
		rotulo: "DARF do PIS"
	},
	{
		chave: "DARF-COFINS",
		rotulo: "DARF da COFINS"
	},
	{
		chave: "DARF-IRPJ",
		rotulo: "DARF do IRPJ"
	},
	{
		chave: "DARF-CSLL",
		rotulo: "DARF da CSLL"
	},
	{
		chave: "DARF-DCTFWEB",
		rotulo: "DARF da DCTFWeb (INSS/IRRF)"
	},
	{
		chave: "DARF",
		rotulo: "DARF (outros)"
	},
	{
		chave: "DAE-ICMS",
		rotulo: "DAE do ICMS normal"
	},
	{
		chave: "DAE-ANTECIPACAO",
		rotulo: "DAE da antecipação do ICMS"
	},
	{
		chave: "DAE-DIFAL",
		rotulo: "DAE do diferencial de alíquota"
	},
	{
		chave: "DAE-ST-ENTRADA",
		rotulo: "DAE do ICMS-ST de entrada"
	},
	{
		chave: "DAE-ST-SAIDA",
		rotulo: "DAE do ICMS-ST de saída"
	},
	{
		chave: "DAM-ISS",
		rotulo: "DAM do ISS"
	},
	{
		chave: "FGTS",
		rotulo: "FGTS"
	},
	{
		chave: "OUTRA",
		rotulo: "Outras guias"
	}
];
const CONFIG_DO_SCI_DESLIGADA = {
	areaCliente: false,
	publicarGuias: false,
	lerDeVolta: false,
	enviarXmls: false,
	conferirXmls: false,
	rhNet: false,
	empresas: [],
	relatorios: {},
	ocultas: [],
	atualizadoEm: "",
	atualizadoPor: ""
};
const CHAVES = new Set(GUIAS_DO_SCI.map((g) => g.chave));
function codigoDoRelatorio(v) {
	const t = String(v ?? "").trim().toUpperCase();
	if (!/^[0-9A-Z]{1,4}$/.test(t)) return "";
	return t.padStart(4, "0");
}
function configDoSci(doc) {
	const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
	const sim = (k) => d[k] === true;
	const empresas = Array.isArray(d.empresas) ? [...new Set(d.empresas.map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b) : [];
	const relatorios = {};
	const r = d.relatorios && typeof d.relatorios === "object" && !Array.isArray(d.relatorios) ? d.relatorios : {};
	for (const [k, v] of Object.entries(r)) {
		const c = codigoDoRelatorio(v);
		if (CHAVES.has(k) && c) relatorios[k] = c;
	}
	return {
		areaCliente: sim("areaCliente"),
		publicarGuias: sim("publicarGuias"),
		lerDeVolta: sim("lerDeVolta") && sim("publicarGuias"),
		enviarXmls: sim("enviarXmls"),
		conferirXmls: sim("conferirXmls"),
		rhNet: sim("rhNet"),
		empresas,
		relatorios,
		ocultas: publicacoesDoTexto(Array.isArray(d.ocultas) ? d.ocultas.join(" ") : ""),
		atualizadoEm: typeof d.atualizadoEm === "string" ? d.atualizadoEm : "",
		atualizadoPor: typeof d.atualizadoPor === "string" ? d.atualizadoPor : ""
	};
}
function documentoDaConfigDoSci(c, por, agora) {
	const limpa = configDoSci({
		...c,
		atualizadoEm: "",
		atualizadoPor: ""
	});
	return {
		areaCliente: limpa.areaCliente,
		publicarGuias: limpa.publicarGuias,
		lerDeVolta: limpa.lerDeVolta,
		enviarXmls: limpa.enviarXmls,
		conferirXmls: limpa.conferirXmls,
		rhNet: limpa.rhNet,
		empresas: limpa.empresas,
		relatorios: limpa.relatorios,
		ocultas: limpa.ocultas,
		atualizadoEm: agora.toISOString(),
		atualizadoPor: por
	};
}
function empresasDoTexto(texto) {
	return [...new Set(String(texto ?? "").split(/[^\d]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
}
function publicacoesDoTexto(texto) {
	return [...new Set(String(texto ?? "").split(/[^\d]+/).filter((n) => /^\d{1,12}$/.test(n) && Number(n) > 0))].slice(0, 200);
}
function semAsOcultas(guias, ocultas) {
	const fora = new Set(ocultas);
	return guias.filter((g) => !fora.has(String(g.id)));
}
const empresaNoSci = (c, codigo) => c.empresas.includes(Number(codigo));
const DAE_PELA_COLUNA = {
	"icms-ant": "DAE-ANTECIPACAO",
	"icms-arroz": "DAE-ANTECIPACAO",
	"icms-dif": "DAE-DIFAL",
	"icms-dif-ativo": "DAE-DIFAL",
	"st-ent": "DAE-ST-ENTRADA",
	"st-sai": "DAE-ST-SAIDA",
	icms: "DAE-ICMS"
};
function chaveDaGuiaNoSci(tipo, tributo, coluna = "") {
	const t = String(tipo ?? "").toUpperCase().trim();
	const tr = String(tributo ?? "").toUpperCase().trim();
	if (t === "DAE" && DAE_PELA_COLUNA[String(coluna ?? "").trim()]) return DAE_PELA_COLUNA[String(coluna).trim()];
	if (t === "DAS") return "DAS";
	if (t === "FGTS") return "FGTS";
	if (t === "DARF" && /^(INSS|IRRF|DCTFWEB)\b/.test(tr.replace(/\s+/g, ""))) return "DARF-DCTFWEB";
	if (t === "DARF") return [
		"PIS",
		"COFINS",
		"IRPJ",
		"CSLL"
	].includes(tr) ? "DARF-" + tr : "DARF";
	if (t === "DAE" && tr === "ICMS") return "DAE-ICMS";
	if (t === "DAM" && tr === "ISS") return "DAM-ISS";
	return "OUTRA";
}
function relatorioDaGuia(c, tipo, tributo, coluna = "") {
	const chave = chaveDaGuiaNoSci(tipo, tributo, coluna);
	return c.relatorios[chave] || (chave.startsWith("DARF-") ? c.relatorios.DARF : "") || c.relatorios.OUTRA || "";
}

//#endregion
//#region packages/core/src/formatos/index.ts
const DUAS_CASAS = new Intl.NumberFormat("pt-BR", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});
const DIA_EM_BRASILIA = new Intl.DateTimeFormat("pt-BR", {
	timeZone: "America/Sao_Paulo",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
});

//#endregion
//#region packages/core/src/sci/integracao/integraNet.ts
const INTEGRA_NET = "https://api-integranet.sci.com.br/api";
const INTEGRA_POR_LOTE = 50;
const TIPOS_NO_INTEGRA = [
	"nfe",
	"nfce",
	"cfe",
	"cte",
	"nfse"
];
function chaveDoXml(xml) {
	const m = /Id="(?:NFe|CTe|CFe)(\d{6}[A-Z\d]{12}\d{26})"/.exec(xml) || /<(?:\w+:)?ch(?:NFe|CTe|CFe)>(\d{6}[A-Z\d]{12}\d{26})</.exec(xml);
	return m ? m[1] : "";
}
function tipoNoIntegra(xml) {
	const chave = chaveDoXml(xml);
	if (chave) return {
		55: "nfe",
		65: "nfce",
		57: "cte",
		67: "cte",
		59: "cfe"
	}[chave.slice(20, 22)] ?? null;
	if (/<(?:\w+:)?(?:NFSe|CompNfse|Nfse|InfNfse|infNFSe)[\s>]/.test(xml) || /<(?:\w+:)?chNFSe>/.test(xml)) return "nfse";
	return null;
}
const ehEventoDoXml = (xml) => /<(?:\w+:)?tpEvento>/.test(xml) || /<(?:\w+:)?infPedReg[\s>]/.test(xml);
function nomeNoIntegra(nome, xml) {
	return (String(nome ?? "").replace(/\.xml$/i, "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 120) || chaveDoXml(xml) || "documento") + ".xml";
}
function xmlsParaEnviar(arquivos, jaForam = []) {
	const ja = new Set(jaForam);
	const vistos = /* @__PURE__ */ new Set();
	const itens = [];
	let ignorados = 0;
	for (const a of arquivos) {
		const tipo = tipoNoIntegra(a.xml);
		const nome = nomeNoIntegra(a.nome, a.xml);
		const chave = chaveDoXml(a.xml);
		const evento = ehEventoDoXml(a.xml);
		const marca = evento ? nome : chave || nome;
		if (!tipo || vistos.has(nome)) {
			ignorados++;
			continue;
		}
		vistos.add(nome);
		if (ja.has(marca)) continue;
		itens.push({
			nome,
			xml: a.xml,
			tipo,
			chave,
			evento
		});
	}
	const ordem = (x) => TIPOS_NO_INTEGRA.indexOf(x.tipo) * 2 + (x.evento ? 1 : 0);
	itens.sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome));
	const lotes = [];
	for (const x of itens) {
		const ultimo = lotes[lotes.length - 1];
		if (ultimo && ultimo.tipo === x.tipo && ultimo.itens.length < 50 && ultimo.itens[0].evento === x.evento) ultimo.itens.push(x);
		else lotes.push({
			tipo: x.tipo,
			itens: [x]
		});
	}
	return {
		lotes,
		ignorados
	};
}
const marcaDoEnviado = (x) => x.evento ? x.nome : x.chave || x.nome;
function periodoNoIntegra(competencia) {
	const [a, m] = competencia.split("-").map(Number);
	const ultimo = new Date(a, m, 0).getDate();
	const mm = String(m).padStart(2, "0");
	return {
		dataIni: "01-" + mm + "-" + a,
		dataFim: String(ultimo).padStart(2, "0") + "-" + mm + "-" + a
	};
}
function chavesDasUrls(resposta) {
	const lista = Array.isArray(resposta) ? resposta : [];
	const chaves = /* @__PURE__ */ new Set();
	for (const u of lista) {
		const m = /(\d{6}[A-Z\d]{12}\d{26})\.xml(?:[?#]|$)/i.exec(String(u ?? ""));
		if (m) chaves.add(m[1].toUpperCase());
	}
	return [...chaves];
}
function conferirComOSci(chavesDoSieg, chavesDoSci, canceladas = []) {
	const fora = new Set(canceladas);
	const sieg = new Set([...chavesDoSieg].filter((c) => ehChave(c) && !fora.has(c)));
	const sci = new Set([...chavesDoSci].filter((c) => ehChave(c)));
	return {
		noSieg: sieg.size,
		noSci: sci.size,
		faltamNoSci: [...sieg].filter((c) => !sci.has(c)).sort(),
		soNoSci: [...sci].filter((c) => !sieg.has(c) && !fora.has(c)).sort()
	};
}
function resumoDoIntegra(p) {
	const c = p.conferencia ?? null;
	return {
		em: p.agora.toISOString(),
		enviadas: p.enviadas,
		falhas: p.falhas,
		erro: String(p.erro ?? "").slice(0, 200),
		conferido: !!c,
		faltamNoSci: c ? c.faltamNoSci.length : 0,
		soNoSci: c ? c.soNoSci.length : 0,
		chavesFaltam: c ? c.faltamNoSci.slice(0, 50) : [],
		chavesSobram: c ? c.soNoSci.slice(0, 50) : []
	};
}
function lerResumoDoIntegra(v) {
	const o = v && typeof v === "object" && !Array.isArray(v) ? v : null;
	if (!o || typeof o.em !== "string") return null;
	const n = (k) => Number.isFinite(Number(o[k])) ? Math.max(0, Math.trunc(Number(o[k]))) : 0;
	const chaves = (k) => Array.isArray(o[k]) ? o[k].map(String).filter((c) => ehChave(c)).slice(0, 50) : [];
	return {
		em: o.em,
		enviadas: n("enviadas"),
		falhas: n("falhas"),
		erro: typeof o.erro === "string" ? o.erro.slice(0, 200) : "",
		conferido: o.conferido === true,
		faltamNoSci: n("faltamNoSci"),
		soNoSci: n("soNoSci"),
		chavesFaltam: chaves("chavesFaltam"),
		chavesSobram: chaves("chavesSobram")
	};
}
function fraseDoIntegra(r) {
	if (!r) return "";
	const partes = ["SCI: " + r.enviadas + (r.enviadas === 1 ? " enviada" : " enviadas")];
	if (r.falhas) partes.push(r.falhas + (r.falhas === 1 ? " falhou" : " falharam"));
	if (r.conferido) partes.push(r.faltamNoSci ? "faltam " + r.faltamNoSci + " no SCI" : "tudo no SCI");
	if (r.conferido && r.soNoSci) partes.push(r.soNoSci + " só no SCI");
	return partes.join(" · ");
}

//#endregion
//#region packages/core/src/sci/integracao/integraNetCliente.ts
const MAX_PAGINAS$1 = 60;
function criarClienteIntegraNet(deps) {
	async function cabecalhos() {
		const s = await deps.segredos();
		if (!s.parceiro || !s.cliente) throw new ErroDoSci(0, "faltam os tokens da SCI");
		return {
			"Service-Token": s.parceiro,
			Authorization: "Bearer " + s.cliente,
			Accept: "application/json"
		};
	}
	async function json(r) {
		try {
			return await r.json();
		} catch {
			return null;
		}
	}
	const mensagem = (corpo, status) => {
		const o = corpo && typeof corpo === "object" ? corpo : {};
		return ((typeof o.error === "string" ? o.error : typeof o.mensagem === "string" ? o.mensagem : "") || "o Integra NET respondeu " + status).slice(0, 200);
	};
	return {
		async enviar(cnpj, lotes) {
			const doc = limparDocumento(cnpj);
			const r = {
				enviadas: [],
				falhas: 0,
				erro: "",
				semLicenca: false
			};
			if (!ehCnpj(doc) && doc.length !== 11) return {
				...r,
				falhas: lotes.reduce((s, l) => s + l.itens.length, 0),
				erro: "a empresa está sem CNPJ"
			};
			const h = await cabecalhos();
			for (let k = 0; k < lotes.length; k++) {
				const lote = lotes[k];
				const resp = await deps.buscar(INTEGRA_NET + "/" + lote.tipo, {
					method: "POST",
					headers: {
						...h,
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						cnpj: doc,
						nomeArquivo: lote.itens.map((x) => x.nome)
					})
				});
				const corpo = await json(resp);
				if (resp.status === 403) {
					r.semLicenca = true;
					r.erro = mensagem(corpo, 403);
					r.falhas += lotes.slice(k).reduce((s, l) => s + l.itens.length, 0);
					return r;
				}
				if (resp.status === 401) throw new ErroDoSci(401, "o Integra NET recusou os tokens");
				const urls = resp.status === 200 && corpo && typeof corpo === "object" ? corpo : null;
				if (!urls) {
					r.falhas += lote.itens.length;
					r.erro = mensagem(corpo, resp.status);
					continue;
				}
				for (const x of lote.itens) {
					const url = typeof urls[x.nome] === "string" ? urls[x.nome] : "";
					if (!url.startsWith("https://")) {
						r.falhas++;
						r.erro = "o Integra NET não devolveu o endereço de " + x.nome;
						continue;
					}
					try {
						const put = await deps.buscar(url, {
							method: "PUT",
							headers: { "Content-Type": "application/octet-stream" },
							body: new TextEncoder().encode(x.xml)
						});
						if (put.status >= 200 && put.status < 300) r.enviadas.push(marcaDoEnviado(x));
						else {
							r.falhas++;
							r.erro = "o envio de " + x.nome + " voltou " + put.status;
						}
					} catch (e) {
						r.falhas++;
						r.erro = "o envio de " + x.nome + " falhou (" + String(e?.message ?? e).slice(0, 80) + ")";
					}
				}
			}
			return r;
		},
		async chavesDoMes(empresaId, tipo, movimentacao, competencia) {
			const h = await cabecalhos();
			const { dataIni, dataFim } = periodoNoIntegra(competencia);
			const todas = /* @__PURE__ */ new Set();
			let anterior = "";
			for (let page = 1; page <= MAX_PAGINAS$1; page++) {
				const q = new URLSearchParams({
					empresaId: String(empresaId),
					dataIni,
					dataFim,
					page: String(page)
				});
				const resp = await deps.buscar(INTEGRA_NET + "/" + tipo + "/" + movimentacao + "?" + q.toString(), {
					method: "GET",
					headers: h
				});
				if (resp.status === 404) break;
				const corpo = await json(resp);
				if (resp.status === 401) throw new ErroDoSci(401, "o Integra NET recusou os tokens");
				if (resp.status === 403) throw new ErroDoSci(403, mensagem(corpo, 403));
				if (resp.status !== 200) throw new ErroDoSci(resp.status, mensagem(corpo, resp.status));
				const chaves = chavesDasUrls(corpo);
				const assinatura = chaves.join(",");
				if (!chaves.length || assinatura === anterior) break;
				anterior = assinatura;
				chaves.forEach((c) => todas.add(c));
			}
			return [...todas];
		}
	};
}

//#endregion
//#region packages/core/src/sci/integracao/publicar.ts
const MAIOR_PDF_NO_SCI = 20971520;
function dataParaOSci(br) {
	const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(br ?? "").trim());
	if (!m) return "";
	const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
	return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? m[3] + "-" + m[2] + "-" + m[1] : "";
}
function idDaPublicacao(competencia, descricao) {
	return (competencia.replace("-", "").slice(2) + String(descricao ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)).slice(0, 10);
}
function erroDaGuiaParaPublicar(g, relatorioId, empresaId, tamanhoDoPdf) {
	if (!relatorioId) return "falta dizer, em Configurações › Integração SCI, o código do relatório desta guia no SCI Report";
	if (!empresaId) return "a empresa não foi achada no SCI Report pelo CNPJ";
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(g.competencia)) return "a guia está sem a competência";
	if (!dataParaOSci(g.vencimento)) return "a guia está sem o vencimento";
	if (!(g.valor > 0)) return "a guia está sem o valor";
	if (!(tamanhoDoPdf > 0)) return "a guia está sem o PDF";
	if (tamanhoDoPdf > 20971520) return "o PDF passa de 20 MB";
	return "";
}
function camposDaPublicacao(g, relatorioId, empresaId) {
	return {
		relatorioId,
		mesRef: g.competencia.slice(5, 7),
		anoRef: g.competencia.slice(0, 4),
		todaEmpresa: "false",
		empresaId: String(empresaId),
		dataVencimento: dataParaOSci(g.vencimento),
		valor: (Math.round(g.valor * 100) / 100).toFixed(2),
		id: idDaPublicacao(g.competencia, g.descricao),
		descricao: String(g.descricao ?? "").slice(0, 120)
	};
}
function jaPublicada(lista, g, relatorioId) {
	const valor = Math.round(g.valor * 100);
	return lista.find((p) => p.competencia === g.competencia && p.vencimento === g.vencimento && Math.round(p.valor * 100) === valor && (!relatorioId || !p.relatorioId || p.relatorioId === relatorioId)) ?? null;
}
function situacaoDeVolta(guardadas, daSci) {
	const porId = new Map(daSci.map((p) => [p.publicadosId, p]));
	let mudou = false;
	const publicadas = guardadas.map((g) => {
		const p = porId.get(g.publicadosId);
		if (!p) return g;
		const vistoEm = g.vistoEm || p.vistoEm || (p.visualizado && !g.vistoEm ? "?" : "");
		const pagamentoEm = g.pagamentoEm || p.pagamentoEm;
		if (vistoEm !== g.vistoEm || pagamentoEm !== g.pagamentoEm) mudou = true;
		return {
			...g,
			vistoEm,
			pagamentoEm
		};
	});
	return {
		publicadas,
		mudou,
		terminou: publicadas.length > 0 && publicadas.every((p) => !!p.pagamentoEm)
	};
}
function publicadasDoRegistro(v) {
	if (!Array.isArray(v)) return [];
	return v.flatMap((x) => {
		const o = x && typeof x === "object" ? x : null;
		const id = Number(o?.publicadosId);
		if (!o || !Number.isInteger(id) || id <= 0) return [];
		const t = (k) => typeof o[k] === "string" ? o[k] : "";
		return [{
			publicadosId: id,
			nome: t("nome"),
			vistoEm: t("vistoEm"),
			pagamentoEm: t("pagamentoEm")
		}];
	});
}
function fraseDaPublicacao(p) {
	if (p.pagamentoEm) return "pagamento informado " + p.pagamentoEm.slice(0, 5);
	if (p.vistoEm) return p.vistoEm === "?" ? "vista" : "vista " + p.vistoEm.slice(0, 5);
	return "ainda não vista";
}

//#endregion
//#region packages/core/src/sci/integracao/rhNet.ts
const RH_NET = "https://api2.rhnetsocial.com.br";
const RH_NET_POR_PAGINA = 100;
const ROTULO_DA_SITUACAO_RH = {
	nao_liberado: "Não liberado",
	liberado: "Liberado",
	aguardando_integracao: "Aguardando a folha",
	integrado: "Na folha",
	recusado: "Recusado"
};
const SITUACOES = new Set(Object.keys(ROTULO_DA_SITUACAO_RH));
const situacaoNoRhNet = (v) => typeof v === "string" && SITUACOES.has(v) ? v : "";
const objeto$1 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : null;
const texto = (v) => typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
const inteiro = (v) => {
	const n = Number(v);
	return Number.isInteger(n) && n > 0 ? n : 0;
};
function lerPaginaDoRhNet(resposta) {
	const r = objeto$1(resposta);
	const ret = r?.retorno;
	const itens = (Array.isArray(ret) ? ret : objeto$1(ret) ? [ret] : []).map(objeto$1).filter((x) => !!x);
	const p = objeto$1(r?.paginacao);
	const paginaAtual = inteiro(p?.pagina_atual) || 1;
	return {
		itens,
		paginaAtual,
		ultimaPagina: inteiro(p?.ultima_pagina) || paginaAtual,
		total: inteiro(p?.total) || itens.length
	};
}
function mensagemDoRhNet(resposta, status) {
	const r = objeto$1(resposta);
	const pendencias = pendenciasDaLiberacao(resposta);
	if (pendencias.length) return ("o RH NET não liberou: " + pendencias.join(" ")).slice(0, 300);
	const base = texto(r?.mensagem) || "o RH NET respondeu " + status;
	const erros = objeto$1(r?.erros) || objeto$1(r?.errors);
	const detalhe = erros ? Object.entries(erros).map(([k, v]) => k + ": " + (Array.isArray(v) ? v.map(texto).join(", ") : texto(v))).join("; ") : "";
	return (detalhe ? base + " (" + detalhe + ")" : base).slice(0, 300);
}
const CADASTROS_DO_RH = {
	departamentos: {
		caminho: "/api/v1/departamentos",
		id: "departamento_id",
		nome: ["departamento"],
		codigo: "cod_departamento",
		rotulo: "Departamentos"
	},
	funcoes: {
		caminho: "/api/v1/funcoes",
		id: "v_funcao_id",
		nome: ["funcao"],
		codigo: "cbo",
		rotulo: "Funções"
	},
	centrosCusto: {
		caminho: "/api/v1/centros-custo",
		id: "centro_custo_id",
		nome: ["nome", "centro_custo"],
		rotulo: "Centros de custo"
	},
	quadrosHorario: {
		caminho: "/api/v1/quadros-horarios",
		id: "v_quadro_horario_id",
		nome: ["descricao"],
		rotulo: "Quadros de horário"
	},
	sindicatos: {
		caminho: "/api/v1/sindicatos",
		id: "v_sindicato_id",
		nome: ["nome"],
		rotulo: "Sindicatos"
	}
};
function itensDoCadastro(recurso, itens) {
	const c = CADASTROS_DO_RH[recurso];
	const porId = /* @__PURE__ */ new Map();
	for (const x of itens) {
		const id = inteiro(x[c.id]);
		const nome = c.nome.map((k) => texto(x[k])).find(Boolean) || "";
		if (!id || !nome) continue;
		const codigo = c.codigo ? texto(x[c.codigo]) : "";
		porId.set(id, {
			id,
			nome: nome.slice(0, 120),
			...codigo ? { codigo: codigo.slice(0, 20) } : {}
		});
	}
	return [...porId.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}
function resumoDosCadastros(c) {
	return Object.keys(CADASTROS_DO_RH).map((k) => CADASTROS_DO_RH[k].rotulo + " " + c[k].length).join(" · ");
}
function lerCadastrosDoRhNet(v) {
	const o = objeto$1(v);
	if (!o) return null;
	const lista = (k) => (Array.isArray(o[k]) ? o[k] : []).flatMap((x) => {
		const i = objeto$1(x);
		const id = inteiro(i?.id);
		const nome = texto(i?.nome);
		return id && nome ? [{
			id,
			nome,
			...texto(i?.codigo) ? { codigo: texto(i?.codigo) } : {}
		}] : [];
	});
	return {
		departamentos: lista("departamentos"),
		funcoes: lista("funcoes"),
		centrosCusto: lista("centrosCusto"),
		quadrosHorario: lista("quadrosHorario"),
		sindicatos: lista("sindicatos")
	};
}
function informacoesDoJwt(jwt) {
	const partes = String(jwt ?? "").split(".");
	if (partes.length < 2) return {};
	try {
		const b64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
		const bin = atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
		const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
		return objeto$1(json) || {};
	} catch {
		return {};
	}
}
const numeroDoJwt = (jwt, chaves) => {
	const o = informacoesDoJwt(jwt);
	for (const k of chaves) {
		const n = inteiro(o[k]);
		if (n) return n;
	}
	return 0;
};
function dadosDoUsuarioNoJwt(jwt) {
	return objeto$1(objeto$1(informacoesDoJwt(jwt).usuario)?.dados) || {};
}
function empresaIdDoJwt(jwt) {
	const vinculadas = dadosDoUsuarioNoJwt(jwt).empresasVinculadas;
	if (Array.isArray(vinculadas)) {
		const ids = [...new Set(vinculadas.map(inteiro).filter(Boolean))];
		if (ids.length === 1) return ids[0];
		if (ids.length > 1) return 0;
	}
	return numeroDoJwt(jwt, [
		"empresa_id",
		"empresaId",
		"empresa",
		"emp_id"
	]);
}
const clienteIdDoJwt = (jwt) => inteiro(dadosDoUsuarioNoJwt(jwt).clienteId) || numeroDoJwt(jwt, [
	"cliente_id",
	"clienteId",
	"cliente"
]);
function fimDoPrazo(inicio, dias) {
	const [a, m, d] = inicio.split("-").map(Number);
	return new Date(Date.UTC(a, m - 1, d + dias - 1)).toISOString().slice(0, 10);
}
const DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
function erroDaAdmissao(a) {
	if (!texto(a.nome) || texto(a.nome).length < 3) return "falta o nome completo";
	if (!cpfValido(String(a.cpf ?? "").replace(/\D/g, ""))) return "o CPF não é válido";
	if (!DIA.test(String(a.admissao ?? ""))) return "falta a data de admissão";
	if (a.nascimento && !DIA.test(a.nascimento)) return "a data de nascimento está errada";
	if (a.salario !== void 0 && !(a.salario > 0)) return "o salário tem de ser maior que zero";
	if (a.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) return "o e-mail não parece certo";
	return "";
}
function corpoDaAdmissao(empresaId, a) {
	const digitos = (v) => String(v ?? "").replace(/\D/g, "");
	const cel = digitos(a.celular);
	const cpf = digitos(a.cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
	return {
		empresa_id: empresaId,
		tipo_colaborador: "funcionario",
		nome: texto(a.nome).toUpperCase(),
		cpf,
		admissao_data: a.admissao,
		nascimento_data: a.nascimento || null,
		sexo: a.sexo ?? null,
		email: texto(a.email) || null,
		ddd_celular: cel.length >= 10 ? cel.slice(0, 2) : null,
		celular: cel.length >= 10 ? cel.slice(2) : null,
		mae_nome: texto(a.maeNome).toUpperCase() || null,
		pis_numero: digitos(a.pis) || null,
		salario_base: a.salario ?? null,
		v_funcao_id: a.funcaoId ?? null,
		departamento_id: a.departamentoId ?? null,
		centro_custo_id: a.centroCustoId ?? null,
		v_quadro_horario_id: a.quadroHorarioId ?? null,
		v_sindicato_id: a.sindicatoId ?? null,
		classe_id: a.classe ?? 0,
		admissao_tipo_id: 1,
		categoria_esocial_id: a.categoriaEsocial ?? 101,
		funcionario_tipo_id: a.remuneracao ?? 0,
		contrato_tipo_id: a.contratoTipo === void 0 ? 1 : a.contratoTipo,
		etnia_id: a.etnia ?? null,
		estado_civil_id: a.estadoCivil ?? null,
		grau_instrucao_id: a.grauInstrucao ?? null,
		nacionalidade_id: 105,
		pais_nacionalidade_id: 105,
		nascimento_cidade_id: a.nascimentoCidadeIbge ?? null,
		rg: texto(a.rg) || null,
		rg_orgao_emissor: texto(a.rgOrgao).toUpperCase() || null,
		rg_uf: texto(a.rgUf).toUpperCase() || null,
		rg_emissao: a.rgEmissao || null,
		...a.endereco ? {
			endereco_cep: digitos(a.endereco.cep).replace(/^(\d{5})(\d{3})$/, "$1-$2") || null,
			endereco_logradouro_id: a.endereco.logradouroTipo || null,
			endereco: texto(a.endereco.logradouro).toUpperCase() || null,
			endereco_numero: texto(a.endereco.numero) || null,
			endereco_complemento: texto(a.endereco.complemento).toUpperCase() || null,
			endereco_bairro: texto(a.endereco.bairro).toUpperCase() || null,
			endereco_cidade_id: a.endereco.cidadeIbge ?? null
		} : {},
		hora_semanal: a.horasSemana ?? 44,
		hora_mensal: Math.min(220, Math.round((a.horasSemana ?? 44) * 5)),
		hora_diaria: Math.round((a.horasSemana ?? 44) / 6 * 100) / 100,
		horario_noturno: a.horarioNoturno ? 1 : 0,
		fgts_ocorrencia_id: 1,
		forma_pagamento: 0,
		prazo_experiencia: a.experienciaDias ?? 0,
		prazo_experiencia_fim: a.experienciaDias ? fimDoPrazo(a.admissao, a.experienciaDias) : null,
		...a.experienciaDias && a.prorrogacaoDias ? {
			prazo_experiencia_prorrogacao: a.prorrogacaoDias,
			prazo_experiencia_prorrogacao_fim: fimDoPrazo(a.admissao, a.experienciaDias + a.prorrogacaoDias)
		} : {},
		observacao: texto(a.observacao).slice(0, 500) || null,
		habilita_acesso_modulo_colaborador: false
	};
}
function admissaoDoRhNet(x) {
	const o = objeto$1(x);
	const id = inteiro(o?.funcionario_contribuinte_id);
	if (!o || !id) return null;
	return {
		id,
		situacao: situacaoNoRhNet(o.situacao),
		primeiroNome: texto(o.nome).split(/\s+/)[0] || "",
		admissao: texto(o.admissao_data).slice(0, 10)
	};
}
function corpoDaLiberacao(empresaId, ids, situacao, observacao = "") {
	return {
		empresa_id: empresaId,
		situacao,
		funcionario_contribuinte_id: [...new Set(ids.filter((n) => inteiro(n)))],
		...observacao ? { observacao_liberacao: observacao.slice(0, 500) } : {}
	};
}
function erroDoLancamento(l, tipo = "normais") {
	if (!inteiro(l.funcionarioId)) return "falta o funcionário";
	if (!inteiro(l.verbaId)) return "falta a verba";
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(l.competencia)) return "a competência está errada";
	if (l.valor === void 0 && l.referencia === void 0) return "falta o valor ou a referência";
	if (tipo === "centros-custos" && !inteiro(l.centroCustoId)) return "falta o centro de custo";
	if (tipo === "intermitentes" && !inteiro(l.contratoIntermitenteId)) return "falta o contrato intermitente";
	return "";
}
function corpoDosLancamentos(empresaId, lancamentos, tipo = "normais") {
	return { dados: lancamentos.map((l) => ({
		empresa_id: empresaId,
		funcionario_contribuinte_id: l.funcionarioId,
		v_verba_id: l.verbaId,
		competencia: l.competencia + "-01",
		valor: l.valor ?? null,
		referencia: l.referencia ?? null,
		...tipo === "centros-custos" ? { centro_custo_id: l.centroCustoId } : {},
		...tipo === "intermitentes" ? { contrato_intermitente_id: l.contratoIntermitenteId } : {}
	})) };
}
function corpoDaLiberacaoDaPlanilha(clienteId, empresaId, competencia, situacao, funcionarioId, observacao = "") {
	return {
		cliente_id: clienteId,
		empresa_id: empresaId,
		competencia: competencia + "-01",
		situacao,
		...funcionarioId ? { funcionario_contribuinte_id: funcionarioId } : {},
		...observacao ? { observacao_liberacao: observacao.slice(0, 250) } : {}
	};
}
const LIBERACAO_DA_PLANILHA = {
	normais: "/api/v1/liberacoes/planilhas-lancamentos-normais",
	intermitentes: "/api/v1/liberacoes/planilhas-lancamentos-intermitentes",
	"centros-custos": "/api/v1/liberacoes/planilhas-lancamentos-centros-custo"
};
const SITUACAO_NA_AREA = {
	integrado: "Na folha",
	nao_liberado: "Aguardando o escritório",
	liberado: "Indo para a folha",
	aguardando_integracao: "Indo para a folha",
	recusado: "Recusado"
};
function cpfMascarado(cpf) {
	const d = String(cpf ?? "").replace(/\D/g, "");
	return d.length === 11 ? "***." + d.slice(3, 6) + "." + d.slice(6, 9) + "-**" : "";
}
function cadastroParaArea(x, funcoes = /* @__PURE__ */ new Map()) {
	const o = objeto$1(x);
	const id = inteiro(o?.funcionario_contribuinte_id);
	const nome = texto(o?.nome).replace(/\s+/g, " ");
	if (!o || !id || !nome || o.cadastro_ativo === false || o.cadastroAtivo === false || texto(o.desligamento_data)) return null;
	const categoria = inteiro(o.categoria_esocial_id);
	const contribuinte = o.tipo_colaborador === "contribuinte";
	const funcao = funcoes.get(inteiro(o.v_funcao_id)) || "";
	const tipo = contribuinte ? categoria >= 721 && categoria <= 723 ? "Sócio – pró-labore" : "Contribuinte" : funcao || "Funcionário";
	const situacao = situacaoNoRhNet(o.situacao);
	return {
		id: "rh" + id,
		nome: nome.slice(0, 120),
		cpf: cpfMascarado(o.cpf),
		tipo: tipo.slice(0, 60),
		entrada: (texto(o.entrada_data) || texto(o.admissao_data)).slice(0, 10).replace(/^(?!\d{4}-\d{2}-\d{2}$).*$/, ""),
		situacao: situacao ? SITUACAO_NA_AREA[situacao] : ""
	};
}
function cadastrosParaArea(itens, funcoes = /* @__PURE__ */ new Map()) {
	const porId = /* @__PURE__ */ new Map();
	for (const x of itens) {
		const c = cadastroParaArea(x, funcoes);
		if (c) porId.set(c.id, c);
	}
	return [...porId.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}
const semAcento = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const REMUNERACAO = [
	[/hora|horista/, 2],
	[/dia|diarista/, 1],
	[/comiss/, 3],
	[/mes|mensal/, 0]
];
function doContratoDaArea(contrato) {
	const c = semAcento(contrato);
	if (/estag/.test(c)) return {
		classe: 2,
		categoriaEsocial: 901,
		contratoTipo: null
	};
	if (/aprendiz/.test(c)) return {
		classe: 0,
		categoriaEsocial: 103,
		contratoTipo: null
	};
	const exp = /experiencia/.test(c) ? /(\d+)\s*\+\s*(\d+)/.exec(c) ?? [
		"",
		"45",
		"45"
	] : null;
	return {
		classe: 0,
		categoriaEsocial: 101,
		contratoTipo: 1,
		...exp ? {
			experienciaDias: Number(exp[1]),
			prorrogacaoDias: Number(exp[2])
		} : {}
	};
}
function admissaoDoPedidoDaArea(texto, funcoes = []) {
	const campos = /* @__PURE__ */ new Map();
	for (const linha of String(texto ?? "").split(/\r?\n/)) {
		const m = /^([^:]{2,30}):\s*(.*)$/.exec(linha.trim());
		if (m) campos.set(semAcento(m[1]), m[2].trim());
	}
	const nome = campos.get("nome completo") ?? "";
	const cpf = (campos.get("cpf") ?? "").replace(/\D/g, "");
	const cargo = campos.get("cargo") ?? "";
	const inicio = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(campos.get("inicio") ?? "");
	const salarioTexto = (campos.get("salario") ?? "").replace(/[^\d,.]/g, "");
	const salario = salarioTexto ? Number(salarioTexto.replace(/\./g, "").replace(",", ".")) : NaN;
	if (!nome) return { erro: "o pedido veio sem o nome" };
	if (!cpf) return { erro: "o pedido veio sem o CPF (o RH NET exige)" };
	if (!inicio) return { erro: "o pedido veio sem a data de início" };
	const funcao = cargo ? funcoes.find((f) => semAcento(f.nome) === semAcento(cargo)) : void 0;
	const contrato = campos.get("contrato") ?? "";
	const recebe = campos.get("recebe por") ?? "";
	const nascido = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(campos.get("nascimento") ?? "");
	const pis = (campos.get("pis") ?? "").replace(/\D/g, "");
	const completo = cadastroCompletoDoPedido(campos);
	const observacao = [
		"Pedido pela Área do Cliente.",
		cargo && "Cargo pedido: " + cargo + ".",
		contrato && "Contrato: " + contrato + ".",
		recebe && "Recebe: " + recebe + ".",
		campos.get("observacoes") && "Observações: " + campos.get("observacoes")
	].filter(Boolean).join(" ");
	const admissao = {
		nome,
		cpf,
		admissao: inicio[3] + "-" + inicio[2] + "-" + inicio[1],
		observacao,
		...nascido ? { nascimento: nascido[3] + "-" + nascido[2] + "-" + nascido[1] } : {},
		...pis.length === 11 ? { pis } : {},
		...salario > 0 ? { salario } : {},
		...funcao ? { funcaoId: funcao.id } : {},
		...doContratoDaArea(contrato),
		remuneracao: REMUNERACAO.find(([r]) => r.test(semAcento(recebe)))?.[1] ?? 0,
		...completo.admissao
	};
	const erro = erroDaAdmissao(admissao);
	const idNoRhNet = Number((campos.get("id no rh net") ?? "").replace(/\D/g, "")) || 0;
	return erro ? { erro } : {
		admissao,
		cidades: completo.cidades,
		...idNoRhNet ? { idNoRhNet } : {}
	};
}
function cargosParaArea(funcoes) {
	const nomes = /* @__PURE__ */ new Map();
	for (const f of funcoes ?? []) {
		const n = String(f?.nome ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
		if (n && !nomes.has(n.toUpperCase())) nomes.set(n.toUpperCase(), n);
	}
	return [...nomes.values()].sort((a, b) => a.localeCompare(b, "pt-BR")).slice(0, 300);
}
function pendenciasDaLiberacao(resposta) {
	const lista = objeto$1(objeto$1(resposta)?.retorno)?.erros;
	if (!Array.isArray(lista)) return [];
	const saida = /* @__PURE__ */ new Set();
	for (const item of lista) {
		const o = objeto$1(item);
		if (!o) continue;
		const erros = objeto$1(o.erros);
		if (erros) for (const v of Object.values(erros)) for (const m of Array.isArray(v) ? v : [v]) {
			const t = texto(m).trim();
			if (t) saida.add(t);
		}
		const m = texto(o.mensagem).trim();
		if (m) saida.add(m);
	}
	return [...saida].slice(0, 20);
}
function situacaoDaAdmissaoNaEquipe(situacao) {
	switch (situacao) {
		case "cadastrado":
		case "nao_liberado": return {
			rotulo: "Não liberada",
			texto: "Pré-admissão no RH NET, ainda não liberada. Confira os dados e libere: o RH NET só aceita com o cadastro completo.",
			tom: "warn",
			podeLiberar: true
		};
		case "liberado": return {
			rotulo: "Liberada",
			texto: "Liberada no RH NET. Falta o SCI do escritório importar para a folha.",
			tom: "neutral",
			podeLiberar: false
		};
		case "aguardando_integracao": return {
			rotulo: "Aguardando integração",
			texto: "O SCI do escritório está importando para a folha.",
			tom: "neutral",
			podeLiberar: false
		};
		case "integrado": return {
			rotulo: "Na folha",
			texto: "Integrada: a pessoa já está na folha do SCI.",
			tom: "ok",
			podeLiberar: false
		};
		case "recusado": return {
			rotulo: "Recusada",
			texto: "O SCI do escritório recusou a admissão. Veja o motivo no RH NET.",
			tom: "bad",
			podeLiberar: false
		};
		case "enviando": return {
			rotulo: "Cadastrando",
			texto: "O robô está cadastrando no RH NET…",
			tom: "neutral",
			podeLiberar: false
		};
		case "excluido": return {
			rotulo: "Apagada",
			texto: "A admissão foi apagada do RH NET.",
			tom: "neutral",
			podeLiberar: false
		};
		default: return {
			rotulo: "Não cadastrada",
			texto: "Não foi para o RH NET. Cadastre direto lá.",
			tom: "bad",
			podeLiberar: false
		};
	}
}
const OPCOES_DA_ADMISSAO = {
	sexo: [["Feminino", 0], ["Masculino", 1]],
	estadoCivil: [
		["Solteiro(a)", 0],
		["Casado(a)", 1],
		["União estável", 6],
		["Divorciado(a)", 2],
		["Separado(a) judicialmente", 5],
		["Viúvo(a)", 3],
		["Outro", 4]
	],
	racaCor: [
		["Branca", 1],
		["Parda", 3],
		["Preta", 4],
		["Amarela", 0],
		["Indígena", 2],
		["Não quero informar", 5]
	],
	escolaridade: [
		["Analfabeto", 1],
		["Fundamental incompleto (até o 5º ano)", 2],
		["5º ano completo", 3],
		["Fundamental incompleto (6º ao 9º ano)", 4],
		["Fundamental completo", 5],
		["Médio incompleto", 6],
		["Médio completo", 7],
		["Superior incompleto", 8],
		["Superior completo", 9],
		["Pós-graduação", 12],
		["Mestrado", 10],
		["Doutorado", 11]
	],
	logradouro: [
		["Rua", 1],
		["Avenida", 2],
		["Travessa", 37],
		["Praça", 31],
		["Alameda", 3],
		["Estrada", 16],
		["Rodovia", 4],
		["Fazenda", 18],
		["Sítio", 36],
		["Outros", 5]
	]
};
const UFS = [
	"AC",
	"AL",
	"AM",
	"AP",
	"BA",
	"CE",
	"DF",
	"ES",
	"GO",
	"MA",
	"MG",
	"MS",
	"MT",
	"PA",
	"PB",
	"PE",
	"PI",
	"PR",
	"RJ",
	"RN",
	"RO",
	"RR",
	"RS",
	"SC",
	"SE",
	"SP",
	"TO"
];
const codigoDaOpcao = (lista, v) => {
	const alvo = semAcento(v ?? "");
	return alvo ? lista.find(([r]) => semAcento(r) === alvo)?.[1] : void 0;
};
const cidadeUf = (v) => {
	const m = /^(.+?)\s*[/-]\s*([A-Za-z]{2})$/.exec(String(v ?? "").trim());
	return m ? {
		nome: m[1].trim(),
		uf: m[2].toUpperCase()
	} : void 0;
};
const diaIso = (v) => {
	const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(v ?? "").trim());
	return m ? m[3] + "-" + m[2] + "-" + m[1] : void 0;
};
function cadastroCompletoDoPedido(campos) {
	const c = (k) => campos.get(k) ?? "";
	const O = OPCOES_DA_ADMISSAO;
	const nascimento = cidadeUf(c("cidade de nascimento"));
	const cidade = cidadeUf(c("cidade"));
	const cep = c("cep").replace(/\D/g, "");
	const celular = c("celular").replace(/\D/g, "");
	const horas = Number(c("horas por semana").replace(",", "."));
	return {
		admissao: {
			...codigoDaOpcao(O.sexo, c("sexo")) !== void 0 ? { sexo: codigoDaOpcao(O.sexo, c("sexo")) } : {},
			...codigoDaOpcao(O.estadoCivil, c("estado civil")) !== void 0 ? { estadoCivil: codigoDaOpcao(O.estadoCivil, c("estado civil")) } : {},
			...codigoDaOpcao(O.racaCor, c("raca/cor")) !== void 0 ? { etnia: codigoDaOpcao(O.racaCor, c("raca/cor")) } : {},
			...codigoDaOpcao(O.escolaridade, c("escolaridade")) !== void 0 ? { grauInstrucao: codigoDaOpcao(O.escolaridade, c("escolaridade")) } : {},
			...c("nome da mae") ? { maeNome: c("nome da mae") } : {},
			...c("rg") ? { rg: c("rg") } : {},
			...c("orgao emissor") ? { rgOrgao: c("orgao emissor") } : {},
			.../^[A-Za-z]{2}$/.test(c("uf do rg")) ? { rgUf: c("uf do rg").toUpperCase() } : {},
			...diaIso(c("emissao do rg")) ? { rgEmissao: diaIso(c("emissao do rg")) } : {},
			...celular.length >= 10 ? { celular } : {},
			...cep.length === 8 && c("logradouro") ? { endereco: {
				cep,
				logradouroTipo: codigoDaOpcao(O.logradouro, c("tipo de logradouro")) ?? 1,
				logradouro: c("logradouro"),
				numero: c("numero") || "S/N",
				...c("complemento") ? { complemento: c("complemento") } : {},
				bairro: c("bairro")
			} } : {},
			...horas > 0 && horas <= 44 ? { horasSemana: horas } : {},
			...c("trabalha a noite") ? { horarioNoturno: /^sim/i.test(c("trabalha a noite")) } : {}
		},
		cidades: {
			...nascimento ? { nascimento } : {},
			...cidade && cep.length === 8 ? { endereco: {
				...cidade,
				cep
			} } : {}
		}
	};
}
function codigoIbgeDaCidade(lista, nome) {
	const alvo = semAcento(nome).replace(/[^a-z0-9 ]/g, "");
	const achadas = lista.filter((m) => semAcento(m.nome).replace(/[^a-z0-9 ]/g, "") === alvo);
	return achadas.length === 1 && /^\d{7}$/.test(String(achadas[0].id)) ? Number(achadas[0].id) : 0;
}
function podeApagarNoRhNet(situacao) {
	return [
		"cadastrado",
		"nao_liberado",
		"liberado",
		"recusado"
	].includes(situacao);
}

//#endregion
//#region packages/core/src/sci/integracao/rhNetCliente.ts
const MAX_PAGINAS = 30;
function criarClienteRhNet(deps) {
	const agora = deps.agora ?? (() => Date.now());
	let sessao = null;
	let ids = null;
	async function json(r) {
		if (r.status === 204) return null;
		try {
			return await r.json();
		} catch {
			return null;
		}
	}
	async function entrar() {
		if (sessaoDoSciAindaAceita(sessao, agora())) {
			const r = await deps.buscar(SCI_AUTH + "/api/v1/auth/refresh", {
				method: "POST",
				headers: { Authorization: "Bearer " + sessao.token }
			});
			const nova = r.status === 201 || r.status === 200 ? lerLoginDoSci(await json(r), agora()) : null;
			if (nova) return sessao = nova;
		}
		const t = await deps.tokens();
		if (!t.parceiro || !t.empresa) throw new ErroDoSci(0, "faltam os tokens do RH NET desta empresa");
		const r = await deps.buscar(SCI_AUTH + "/api/v1/auth/credencial/login", {
			method: "POST",
			headers: { Authorization: "Basic " + btoa(t.parceiro + ":" + t.empresa) }
		});
		const nova = r.status === 201 || r.status === 200 ? lerLoginDoSci(await json(r), agora()) : null;
		if (!nova) throw new ErroDoSci(r.status, r.status === 401 ? "a SCI recusou os tokens (o de Parceiro ou o da empresa)" : "o login na SCI não deu certo (" + r.status + ")");
		ids = {
			empresaId: t.empresaId || empresaIdDoJwt(nova.token),
			clienteId: t.clienteId || clienteIdDoJwt(nova.token)
		};
		return sessao = nova;
	}
	async function chamar(metodo, caminho, corpo) {
		for (let vez = 0; vez < 2; vez++) {
			const s = sessaoDoSciVale(sessao, agora()) ? sessao : await entrar();
			const r = await deps.buscar(RH_NET + caminho, {
				method: metodo,
				headers: {
					Authorization: "Bearer " + s.token,
					Accept: "application/json",
					...corpo ? { "Content-Type": "application/json" } : {}
				},
				...corpo ? { body: JSON.stringify(corpo) } : {}
			});
			if (r.status === 401 && vez === 0) {
				sessao = null;
				continue;
			}
			const resposta = await json(r);
			if (r.status >= 200 && r.status < 300) return resposta;
			throw new ErroDoSci(r.status, r.status === 403 ? "o RH NET não está liberado para esta empresa (ou o token não é de um usuário dela)" : mensagemDoRhNet(resposta, r.status));
		}
		throw new ErroDoSci(401, "o RH NET recusou o login");
	}
	async function identificacao() {
		if (!ids || !sessaoDoSciVale(sessao, agora())) await entrar();
		if (!ids?.empresaId) throw new ErroDoSci(0, "o número da empresa no RH NET não veio no token: informe-o na configuração do robô");
		return ids;
	}
	async function listar(caminho, filtros = {}) {
		const { empresaId } = await identificacao();
		const itens = [];
		for (let page = 1; page <= MAX_PAGINAS; page++) {
			const q = new URLSearchParams({
				empresa_id: String(empresaId),
				page: String(page),
				per_page: String(100),
				...filtros
			});
			const p = lerPaginaDoRhNet(await chamar("GET", caminho + "?" + q.toString()));
			itens.push(...p.itens);
			if (!p.itens.length || p.paginaAtual >= p.ultimaPagina) break;
		}
		return itens;
	}
	return {
		identificacao,
		async cadastros() {
			const c = {};
			for (const k of Object.keys(CADASTROS_DO_RH)) c[k] = itensDoCadastro(k, await listar(CADASTROS_DO_RH[k].caminho));
			return c;
		},
		async admissoes(situacao) {
			return (await listar("/api/v1/admissoes", situacao ? { situacao } : {})).map(admissaoDoRhNet).filter((a) => !!a);
		},
		async cadastrosParaArea() {
			const funcoes = new Map(itensDoCadastro("funcoes", await listar(CADASTROS_DO_RH.funcoes.caminho)).map((f) => [f.id, f.nome]));
			return cadastrosParaArea(await listar("/api/v1/admissoes"), funcoes);
		},
		async excluirAdmissao(id) {
			if (!(Number.isInteger(id) && id > 0)) throw new ErroDoSci(0, "falta o número do funcionário no RH NET");
			const { empresaId } = await identificacao();
			await chamar("DELETE", "/api/v1/admissoes", {
				empresa_id: empresaId,
				funcionario_contribuinte_id: id
			});
		},
		async atualizarAdmissao(id, a) {
			const erro = erroDaAdmissao(a);
			if (erro) throw new ErroDoSci(0, erro);
			if (!(Number.isInteger(id) && id > 0)) throw new ErroDoSci(0, "falta o número do funcionário no RH NET");
			const { empresaId } = await identificacao();
			await chamar("PUT", "/api/v1/admissoes", {
				...corpoDaAdmissao(empresaId, a),
				funcionario_contribuinte_id: id
			});
		},
		async criarAdmissao(a) {
			const erro = erroDaAdmissao(a);
			if (erro) throw new ErroDoSci(0, erro);
			const { empresaId } = await identificacao();
			const resposta = await chamar("POST", "/api/v1/admissoes", corpoDaAdmissao(empresaId, a));
			const criada = admissaoDoRhNet(resposta?.retorno);
			if (!criada) throw new ErroDoSci(0, "o RH NET não devolveu o número do funcionário");
			return criada;
		},
		async liberarAdmissoes(lista, situacao, observacao) {
			const { empresaId } = await identificacao();
			if (!lista.length) return;
			const r = await chamar("POST", "/api/v1/liberacoes/admissoes", corpoDaLiberacao(empresaId, lista, situacao, observacao));
			const pendencias = pendenciasDaLiberacao(r);
			if (pendencias.length) throw new ErroDoSci(207, "o RH NET não liberou: " + pendencias.join(" ").slice(0, 280));
		},
		async criarLancamentos(lancamentos, tipo = "normais") {
			const erro = lancamentos.map((l) => erroDoLancamento(l, tipo)).find(Boolean);
			if (erro) throw new ErroDoSci(0, erro);
			if (!lancamentos.length) return 0;
			const { empresaId } = await identificacao();
			await chamar("POST", "/api/v1/planilhas-lancamentos/" + tipo, corpoDosLancamentos(empresaId, lancamentos, tipo));
			return lancamentos.length;
		},
		async liberarLancamentos(competencia, situacao, tipo = "normais", funcionarioId) {
			const { empresaId, clienteId } = await identificacao();
			if (!clienteId) throw new ErroDoSci(0, "o número da contabilidade na SCI não veio no token: informe-o na configuração do robô");
			await chamar("POST", LIBERACAO_DA_PLANILHA[tipo], corpoDaLiberacaoDaPlanilha(clienteId, empresaId, competencia, situacao, funcionarioId));
		}
	};
}

//#endregion
//#region packages/core/src/sci/integracao/tokens.ts
const CHAVE_PUBLICA_DOS_TOKENS = "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAuJ+obs/U1uUpDTAINpgC53pdVDpgLocCt6Wz/Mso1v5fql4AJOXxrs87kKRgEw9Z3WbDmZuBXdZ1EujIrPFdtWyXGR7v9daLz71713XkQ6W+O2JBDA43+F1vPvdbWBBFtRvP3lhc8OFPcOJh61fbqTY7rXwnbCivgh+fXC15S6W4rNWBEqINlQGFyOuopH3devy1uteIEWK3r1X8p9r66IxtukeUkmTJfWiRiZKrFQRB9Mwvilngv7P3xGoPvc57E6wgCAFYdRXEObZNYElusDjHmNm+obnXahPbAW4uTG9FrnITH4AUfH/Lp78eucY6FPw9gG/nPyZCJQF+d2bCd3vZQ1j2wIjShbE6t1PVjReMpqOpdvHnRg9maRtG2ajI7KmdgoMFsFLgvsLy3NgwvZLGnlPDH27xTL0Frzp/XlBMQuP5PglQ6LI3tbhr9AGfOlsWz26H8rIjS4GOyf5GFlpVqiSBLw60sCu6zZ8OW2sYnxtJ6r96bjDwMXfFVS6pAgMBAAE=";
const ALGORITMO = {
	name: "RSA-OAEP",
	hash: "SHA-256"
};
const sutil = (s) => s ?? globalThis.crypto.subtle;
const deBase64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const paraBase64 = (b) => {
	let s = "";
	for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
	return btoa(s);
};
function erroDoToken(token) {
	const t = String(token ?? "").trim();
	if (!t) return "Cole o token.";
	if (/\s/.test(t)) return "O token não tem espaços: confira se colou só ele.";
	if (t.length < 20) return "Token curto demais: confira se colou ele inteiro.";
	if (t.length > 180) return "Token comprido demais: confira se colou só ele.";
	return "";
}
async function cifrarToken(token, chavePublica = CHAVE_PUBLICA_DOS_TOKENS, subtle) {
	const erro = erroDoToken(token);
	if (erro) throw new Error(erro);
	const chave = await sutil(subtle).importKey("spki", deBase64(chavePublica), ALGORITMO, false, ["encrypt"]);
	return paraBase64(await sutil(subtle).encrypt(ALGORITMO, chave, new TextEncoder().encode(token.trim())));
}
async function decifrarToken(cifrado, chavePrivada, subtle) {
	const chave = await sutil(subtle).importKey("pkcs8", deBase64(chavePrivada.replace(/\s/g, "")), ALGORITMO, false, ["decrypt"]);
	return new TextDecoder().decode(await sutil(subtle).decrypt(ALGORITMO, chave, deBase64(cifrado)));
}
const objeto = (x) => x && typeof x === "object" && !Array.isArray(x) ? x : null;
const codigoValido = (k) => /^\d{1,6}$/.test(k);
function tokensDoDocumento(x) {
	const saida = {};
	for (const [k, v] of Object.entries(objeto(objeto(x)?.empresas) ?? {})) {
		const o = objeto(v);
		if (!codigoValido(k) || !o || typeof o.cifrado !== "string" || !o.cifrado) continue;
		saida[k] = {
			cifrado: o.cifrado,
			em: String(o.em ?? ""),
			por: String(o.por ?? "")
		};
	}
	return saida;
}
function documentoDosTokens(atuais, codigo, cifrado, por, agora) {
	const empresas = { ...atuais };
	if (cifrado) empresas[String(codigo)] = {
		cifrado,
		em: agora.toISOString(),
		por
	};
	else delete empresas[String(codigo)];
	return {
		empresas,
		atualizadoEm: agora.toISOString()
	};
}
function testesDoDocumento(x) {
	const saida = {};
	for (const [k, v] of Object.entries(objeto(objeto(x)?.empresas) ?? {})) {
		const o = objeto(v);
		if (!codigoValido(k) || !o) continue;
		saida[k] = {
			ok: o.ok === true,
			texto: String(o.texto ?? ""),
			em: String(o.em ?? ""),
			doToken: String(o.doToken ?? "")
		};
	}
	return saida;
}
function tokensParaTestar(tokens, testes) {
	return Object.keys(tokens).filter((k) => testes[k]?.doToken !== tokens[k].em);
}
function situacaoDoToken(token, teste) {
	if (!token) return {
		texto: "Sem token cadastrado aqui",
		tom: ""
	};
	const quando = (iso) => {
		const d = new Date(iso);
		return isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", {
			dateStyle: "short",
			timeStyle: "short",
			timeZone: "America/Sao_Paulo"
		});
	};
	if (!teste || teste.doToken !== token.em) return {
		texto: "Token gravado em " + quando(token.em) + ". O robô testa em até 1 minuto…",
		tom: "warn"
	};
	return teste.ok ? {
		texto: "Funcionando (testado em " + quando(teste.em) + ")" + (teste.texto ? ": " + teste.texto : ""),
		tom: "ok"
	} : {
		texto: "Não funcionou: " + (teste.texto || "erro sem explicação") + ". Gere outro token no SCI WEB e cole aqui.",
		tom: "bad"
	};
}

//#endregion
exports.CADASTROS_DO_RH = CADASTROS_DO_RH;
exports.CHAVE_PUBLICA_DOS_TOKENS = CHAVE_PUBLICA_DOS_TOKENS;
exports.CONFIG_DO_SCI_DESLIGADA = CONFIG_DO_SCI_DESLIGADA;
exports.ErroDoSci = ErroDoSci;
exports.GUIAS_DO_SCI = GUIAS_DO_SCI;
exports.INTEGRA_NET = INTEGRA_NET;
exports.INTEGRA_POR_LOTE = INTEGRA_POR_LOTE;
exports.LIBERACAO_DA_PLANILHA = LIBERACAO_DA_PLANILHA;
exports.MAIOR_PDF_NO_SCI = MAIOR_PDF_NO_SCI;
exports.OPCOES_DA_ADMISSAO = OPCOES_DA_ADMISSAO;
exports.RH_NET = RH_NET;
exports.RH_NET_POR_PAGINA = RH_NET_POR_PAGINA;
exports.ROTULO_DA_SITUACAO_RH = ROTULO_DA_SITUACAO_RH;
exports.SITUACAO_NA_AREA = SITUACAO_NA_AREA;
exports.TIPOS_NO_INTEGRA = TIPOS_NO_INTEGRA;
exports.UFS = UFS;
exports.admissaoDoPedidoDaArea = admissaoDoPedidoDaArea;
exports.admissaoDoRhNet = admissaoDoRhNet;
exports.cadastroParaArea = cadastroParaArea;
exports.cadastrosParaArea = cadastrosParaArea;
exports.camposDaPublicacao = camposDaPublicacao;
exports.cargosParaArea = cargosParaArea;
exports.chaveDaGuiaNoSci = chaveDaGuiaNoSci;
exports.chaveDoXml = chaveDoXml;
exports.chavesDasUrls = chavesDasUrls;
exports.cifrarToken = cifrarToken;
exports.clienteIdDoJwt = clienteIdDoJwt;
exports.codigoDoRelatorio = codigoDoRelatorio;
exports.codigoIbgeDaCidade = codigoIbgeDaCidade;
exports.conferirComOSci = conferirComOSci;
exports.configDoSci = configDoSci;
exports.corpoDaAdmissao = corpoDaAdmissao;
exports.corpoDaLiberacao = corpoDaLiberacao;
exports.corpoDaLiberacaoDaPlanilha = corpoDaLiberacaoDaPlanilha;
exports.corpoDosLancamentos = corpoDosLancamentos;
exports.cpfMascarado = cpfMascarado;
exports.criarClienteIntegraNet = criarClienteIntegraNet;
exports.criarClienteRhNet = criarClienteRhNet;
exports.criarClienteSciReport = criarClienteSciReport;
exports.dataParaOSci = dataParaOSci;
exports.decifrarToken = decifrarToken;
exports.documentoDaConfigDoSci = documentoDaConfigDoSci;
exports.documentoDosTokens = documentoDosTokens;
exports.ehEventoDoXml = ehEventoDoXml;
exports.empresaIdDoJwt = empresaIdDoJwt;
exports.empresaNoSci = empresaNoSci;
exports.empresasDoTexto = empresasDoTexto;
exports.erroDaAdmissao = erroDaAdmissao;
exports.erroDaGuiaParaPublicar = erroDaGuiaParaPublicar;
exports.erroDoLancamento = erroDoLancamento;
exports.erroDoToken = erroDoToken;
exports.fimDoPrazo = fimDoPrazo;
exports.fraseDaPublicacao = fraseDaPublicacao;
exports.fraseDoIntegra = fraseDoIntegra;
exports.idDaPublicacao = idDaPublicacao;
exports.informacoesDoJwt = informacoesDoJwt;
exports.itensDoCadastro = itensDoCadastro;
exports.jaPublicada = jaPublicada;
exports.janelaDoSci = janelaDoSci;
exports.lerCadastrosDoRhNet = lerCadastrosDoRhNet;
exports.lerPaginaDoRhNet = lerPaginaDoRhNet;
exports.lerResumoDoIntegra = lerResumoDoIntegra;
exports.marcaDoEnviado = marcaDoEnviado;
exports.mensagemDoRhNet = mensagemDoRhNet;
exports.nomeNoIntegra = nomeNoIntegra;
exports.pendenciasDaLiberacao = pendenciasDaLiberacao;
exports.periodoNoIntegra = periodoNoIntegra;
exports.podeApagarNoRhNet = podeApagarNoRhNet;
exports.publicacoesDoTexto = publicacoesDoTexto;
exports.publicadasDoRegistro = publicadasDoRegistro;
exports.relatorioDaGuia = relatorioDaGuia;
exports.resumoDoIntegra = resumoDoIntegra;
exports.resumoDosCadastros = resumoDosCadastros;
exports.semAsOcultas = semAsOcultas;
exports.situacaoDaAdmissaoNaEquipe = situacaoDaAdmissaoNaEquipe;
exports.situacaoDeVolta = situacaoDeVolta;
exports.situacaoDoToken = situacaoDoToken;
exports.situacaoNoRhNet = situacaoNoRhNet;
exports.testesDoDocumento = testesDoDocumento;
exports.tipoNoIntegra = tipoNoIntegra;
exports.tokensDoDocumento = tokensDoDocumento;
exports.tokensParaTestar = tokensParaTestar;
exports.xmlsParaEnviar = xmlsParaEnviar;