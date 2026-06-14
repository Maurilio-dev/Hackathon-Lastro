// ---------------------------------------------------------------------------
// "Sinal mínimo" a partir do feed VRSync (Grupo Zap).
//
// O feed do Zap NÃO traz matrícula nem inscrição de IPTU. Então a impressão
// digital é montada com o que existe: hash do endereço (CEP+nº+complemento),
// geocélula (lat/long arredondados), atributos físicos, Iptu (R$) + condomínio
// (R$) como "quase-impressão-digital", e tokens de foto.
//
// Continua FORA: proprietário, contato do cliente, comissão (e a matrícula, que
// existe no CRM mas o feed do Zap nem transporta).
// ---------------------------------------------------------------------------

import { createHash } from "node:crypto";

const SALT = "rede-imoveis::v1::segredo-compartilhado";

export function hash(value) {
  return createHash("sha256").update(SALT + "|" + value).digest("hex");
}
export function shortHash(h) {
  return h ? h.slice(0, 12) + "…" : null;
}

const DIACRITICOS = new RegExp("[\\u0300-\\u036f]", "g");
const SEM_ACENTO = (s) => (s || "").normalize("NFD").replace(DIACRITICOS, "");

export function normalizarTexto(s) {
  return SEM_ACENTO(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

const TIPOS_UNIDADE = ["apartamento", "apto", "apt", "ap", "studio", "sala", "conj", "conjunto", "bloco", "casa", "unidade", "un"];
export function normalizarComplemento(c) {
  let t = normalizarTexto(c);
  if (!t) return "";
  const tokens = t.split(" ").filter((tok) => !TIPOS_UNIDADE.includes(tok));
  return tokens.join(" ").trim() || t;
}

const RUIDO_CONDOMINIO = ["edificio", "ed", "residencial", "condominio", "cond", "maison"];
export function normalizarCondominio(c) {
  return normalizarTexto(c).split(" ").filter((t) => t && !RUIDO_CONDOMINIO.includes(t)).join(" ");
}

// Geocélula: lat/long arredondados a 4 casas (~11 m). Compartilhar a célula em
// vez das coordenadas exatas é uma escolha de privacidade (não aponta a porta).
export function geocelula(lat, lng) {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

// Distância aproximada em metros (haversine).
export function distanciaMetros(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const lat1 = a.latitude * rad, lat2 = b.latitude * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function construirFingerprint(l) {
  const complementoCanon = normalizarComplemento(l.complement);
  const enderecoChave = [l.postalCode, l.streetNumber, complementoCanon].join("|");
  return {
    imobiliaria: l.imobiliaria,
    refInterna: l.listingId,
    // ---- impressão digital irreversível ----
    enderecoHash: hash(enderecoChave),
    geocell: geocelula(l.latitude, l.longitude),
    latitude: l.latitude, longitude: l.longitude,
    // ---- atributos do feed (públicos, baixa identificabilidade) ----
    postalCode: l.postalCode, // usado para blocking
    streetNumber: l.streetNumber,
    temComplemento: complementoCanon !== "",
    complementoCanon,
    propertyType: l.propertyType,
    livingArea: l.livingArea,
    bedrooms: l.bedrooms, bathrooms: l.bathrooms, suites: l.suites, garage: l.garage,
    unitFloor: l.unitFloor,
    condominioNorm: normalizarCondominio(l.condominio),
    enderecoNorm: normalizarTexto(`${l.address} ${l.streetNumber} ${l.complement}`),
    bairro: l.neighborhood,
    iptu: l.iptu, condoFee: l.condoFee, // Iptu (R$) + taxa de condomínio (R$)
    media: l.media,
    // ---- sinal de negócio ----
    status: l.status, atualizadoEm: l.atualizadoEm,
  };
}

// Versão "pública" exibida no painel (só o que sai de casa).
export function fingerprintPublico(l) {
  const fp = construirFingerprint(l);
  return {
    imobiliaria: fp.imobiliaria, refInterna: fp.refInterna,
    enderecoHash: shortHash(fp.enderecoHash),
    geocell: fp.geocell,
    propertyType: fp.propertyType,
    livingArea: fp.livingArea, bedrooms: fp.bedrooms, bathrooms: fp.bathrooms, suites: fp.suites, garage: fp.garage,
    iptu: fp.iptu, condoFee: fp.condoFee,
    fotosTokens: fp.media,
    status: fp.status, atualizadoEm: fp.atualizadoEm,
  };
}
