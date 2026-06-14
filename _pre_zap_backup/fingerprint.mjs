// ---------------------------------------------------------------------------
// "Sinal mínimo": transforma o cadastro completo de um imóvel na impressão
// digital que a imobiliária compartilha com a rede — sem expor dados sensíveis.
//
// O que SAI de casa: hashes (irreversíveis) de matrícula/IPTU/endereço, mais
// atributos pouco identificáveis (área, quartos, tokens de foto) e o status.
// O que FICA em casa: proprietário, contato do cliente, comissão e preço.
// ---------------------------------------------------------------------------

import { createHash } from "node:crypto";

// Sal secreto compartilhado pela rede. Impede que alguém de fora teste todos os
// CEPs/números possíveis e reverta os hashes por força bruta (ver README).
const SALT = "rede-imoveis::v1::segredo-compartilhado";

export function hash(value) {
  return createHash("sha256").update(SALT + "|" + value).digest("hex");
}

// Mostra só os primeiros caracteres do hash (no painel) — o suficiente para
// provar que dois bateram, sem poluir a tela.
export function shortHash(h) {
  return h ? h.slice(0, 12) + "…" : null;
}

const DIACRITICOS = new RegExp("[\\u0300-\\u036f]", "g");
const SEM_ACENTO = (s) =>
  (s || "").normalize("NFD").replace(DIACRITICOS, "");

export function normalizarTexto(s) {
  return SEM_ACENTO(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

// Canoniza o complemento para comparar unidades: "apto 52" = "ap 52" = "52".
const TIPOS_UNIDADE = ["apartamento", "apto", "apt", "ap", "studio", "sala", "conj", "conjunto", "bloco", "casa", "unidade", "un"];
export function normalizarComplemento(c) {
  let t = normalizarTexto(c);
  if (!t) return "";
  const tokens = t.split(" ").filter((tok) => !TIPOS_UNIDADE.includes(tok));
  const limpo = tokens.join(" ").trim();
  return limpo || t; // se sobrou nada (ex.: "cobertura"), mantém o texto normalizado
}

// Remove palavras genéricas do nome do condomínio antes de comparar.
const RUIDO_CONDOMINIO = ["edificio", "ed", "residencial", "condominio", "cond", "maison"];
export function normalizarCondominio(c) {
  const tokens = normalizarTexto(c).split(" ").filter((t) => t && !RUIDO_CONDOMINIO.includes(t));
  return tokens.join(" ");
}

// Constrói a impressão digital "enviada" pela imobiliária.
export function construirFingerprint(listing) {
  const complementoCanon = normalizarComplemento(listing.complemento);
  const enderecoChave = [listing.cep, listing.numero, complementoCanon].join("|");
  return {
    imobiliaria: listing.imobiliaria,
    refInterna: listing.refInterna,
    // ---- impressões digitais irreversíveis ----
    enderecoHash: hash(enderecoChave),
    matriculaHash: listing.matricula ? hash(normalizarTexto(listing.matricula)) : null,
    iptuHash: listing.iptu ? hash(normalizarTexto(listing.iptu)) : null,
    // ---- atributos de baixa identificabilidade ----
    cep: listing.cep, // usado só para "blocking" (agrupar candidatos por região)
    numero: listing.numero,
    temComplemento: complementoCanon !== "",
    complementoCanon, // usado internamente; representa o "embedding" da unidade
    area: listing.area,
    quartos: listing.quartos,
    vagas: listing.vagas,
    condominioNorm: normalizarCondominio(listing.condominio),
    enderecoNorm: normalizarTexto(listing.endereco),
    bairro: listing.bairro,
    fotos: listing.fotos, // tokens (proxy de embeddings de imagem)
    // ---- sinal de negócio ----
    status: listing.status,
    atualizadoEm: listing.atualizadoEm,
  };
}

// Versão "pública" do fingerprint para exibir no painel (sem campos internos).
export function fingerprintPublico(listing) {
  const fp = construirFingerprint(listing);
  return {
    imobiliaria: fp.imobiliaria,
    refInterna: fp.refInterna,
    enderecoHash: shortHash(fp.enderecoHash),
    matriculaHash: shortHash(fp.matriculaHash),
    iptuHash: shortHash(fp.iptuHash),
    area: fp.area,
    quartos: fp.quartos,
    vagas: fp.vagas,
    fotosTokens: fp.fotos,
    status: fp.status,
    atualizadoEm: fp.atualizadoEm,
  };
}
