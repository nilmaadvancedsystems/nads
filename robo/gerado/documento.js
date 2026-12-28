// GERADO — NÃO EDITE. Feito por scripts/robo-documento.mjs a partir de packages/core/src/formatos/documento.ts.
// Mudou a fonte? Rode `node scripts/robo-documento.mjs` e commite este arquivo junto.
Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region packages/core/src/formatos/documento.ts
const valorDe = (c) => c.charCodeAt(0) - 48;
const texto = (v) => String(v ?? "");
const soNumeros = (v) => texto(v).replace(/\D/g, "");
const semPontuacao = (v) => texto(v).toUpperCase().replace(/^\s*(CNPJ|CPF)\b[\s:.]*/, "").replace(/[\s./\\\-‐‑‒–—−]/g, "");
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
const cnpjValido = (v) => cnpjLimpoConfere(limparDocumento(v));
function cpfValido(v) {
	const d = documentoDigitado(v);
	if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
	const dv = (n) => {
		const r = [...d.slice(0, n)].reduce((s, c, i) => s + Number(c) * (n + 1 - i), 0) % 11;
		return r < 2 ? 0 : 11 - r;
	};
	return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
const documentoValido = (v) => cnpjValido(v) || cpfValido(v);
function documentoComPontuacao(v) {
	const d = limparDocumento(v);
	if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
	return ehCnpj(d) ? d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5") : d;
}
function raizDoCnpj(v) {
	const d = limparDocumento(v);
	return ehCnpj(d) ? d.slice(0, 8) : "";
}
function mascaraDocumento(v) {
	const cru = semPontuacao(v).replace(/[^A-Z\d]/g, "");
	const comLetra = TEM_LETRA.test(cru);
	const s = comLetra ? cru.slice(0, 12) + cru.slice(12).replace(/\D/g, "").slice(0, 2) : cru.slice(0, 14);
	if (!comLetra && s.length <= 11) return s.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
	return s.slice(0, 2) + (s.length > 2 ? "." + s.slice(2, 5) : "") + (s.length > 5 ? "." + s.slice(5, 8) : "") + (s.length > 8 ? "/" + s.slice(8, 12) : "") + (s.length > 12 ? "-" + s.slice(12) : "");
}
function cnpjsComLetrasNoTexto(t) {
	const achados = [];
	for (const m of texto(t).matchAll(/(?<!\d)[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\s?\/\s?[A-Z\d]{4}\s?-\s?\d{2}(?!\d)|(?<![A-Z\d])[A-Z\d]{12}-?\d{2}(?![A-Z\d])/gi)) {
		const cnpj = cnpjComLetras(m[0]);
		if (cnpj) achados.push({
			cnpj,
			inicio: m.index,
			fim: m.index + m[0].length
		});
	}
	return achados;
}
const FORMA_DA_CHAVE = /^\d{6}[A-Z\d]{12}\d{26}$/;
function limparChave(v) {
	const d = semPontuacao(v).replace(/^(NFE|CTE|MDFE)/, "");
	return TEM_LETRA.test(d) && FORMA_DA_CHAVE.test(d) && chaveLimpaConfere(d) ? d : soNumeros(v);
}
const ehChave = (limpa) => FORMA_DA_CHAVE.test(limpa);
function chaveLimpaConfere(d) {
	if (!FORMA_DA_CHAVE.test(d)) return false;
	let soma = 0, peso = 2;
	for (let i = 42; i >= 0; i--) {
		soma += valorDe(d[i]) * peso;
		peso = peso === 9 ? 2 : peso + 1;
	}
	const r = soma % 11;
	return (r < 2 ? 0 : 11 - r) === Number(d[43]);
}
const chaveValida = (v) => chaveLimpaConfere(limparChave(v));
const emissorDaChave = (v) => {
	const d = limparChave(v);
	return ehChave(d) ? d.slice(6, 20) : "";
};

//#endregion
exports.chaveValida = chaveValida;
exports.cnpjValido = cnpjValido;
exports.cnpjsComLetrasNoTexto = cnpjsComLetrasNoTexto;
exports.cpfValido = cpfValido;
exports.documentoComPontuacao = documentoComPontuacao;
exports.documentoDigitado = documentoDigitado;
exports.documentoValido = documentoValido;
exports.ehChave = ehChave;
exports.ehCnpj = ehCnpj;
exports.emissorDaChave = emissorDaChave;
exports.limparChave = limparChave;
exports.limparDocumento = limparDocumento;
exports.mascaraDocumento = mascaraDocumento;
exports.raizDoCnpj = raizDoCnpj;