// ---------------------------------------------------------------------------
// Parser de feed XML VRSync (Grupo Zap: ZAP/VivaReal/OLX).
//
// Recebe o conteúdo de um ou mais arquivos XML (cada arquivo = uma imobiliária)
// e devolve a lista achatada de imóveis no modelo interno usado pelo motor de
// deduplicação — usando SÓ os campos que o feed entrega.
//
// Tolerâncias: nomes de tag em qualquer caixa, namespaces, elementos com
// atributos (ex.: <ListPrice currency="BRL">480000</ListPrice>), Listing único
// ou em array. Status e data de atualização não são padrão do VRSync: lemos
// <Status>/<UpdatedAt> se existirem (campo da camada de integração/CRM), senão
// assumimos DISPONÍVEL / data de hoje.
// ---------------------------------------------------------------------------

import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: true,
  parseTagValue: true,
});

function ci(obj, name) {
  if (!obj || typeof obj !== "object") return undefined;
  const k = Object.keys(obj).find((k) => k.toLowerCase() === name.toLowerCase());
  return k ? obj[k] : undefined;
}
function txt(v) {
  if (v == null) return "";
  if (typeof v === "object") return "#text" in v ? String(v["#text"]) : "";
  return String(v);
}
function n(v) {
  const t = txt(v).replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "");
  const x = parseFloat(t);
  return isNaN(x) ? 0 : x;
}
function nFloat(v) {
  const t = txt(v).replace(",", ".").replace(/[^0-9.\-]/g, "");
  const x = parseFloat(t);
  return isNaN(x) ? 0 : x;
}

// Tipo VRSync vem como "Residential / Apartment" — pegamos o último segmento.
function normTipo(s) {
  const t = txt(s);
  if (!t) return "Imóvel";
  const parts = t.split("/");
  return parts[parts.length - 1].trim() || t.trim();
}

// Token de foto = nome do arquivo da URL, sem extensão (heurística simples).
function tokenFoto(url) {
  const u = String(url).split("?")[0].split("#")[0];
  const file = u.substring(u.lastIndexOf("/") + 1);
  return file.replace(/\.[a-z0-9]+$/i, "").toLowerCase() || u;
}

// Coleta recursiva de todos os nós <Listing> (em qualquer profundidade).
function coletarListings(node, out) {
  if (!node || typeof node !== "object") return;
  for (const [k, v] of Object.entries(node)) {
    if (/^listing$/i.test(k)) {
      if (Array.isArray(v)) out.push(...v);
      else out.push(v);
    } else if (Array.isArray(v)) {
      v.forEach((x) => coletarListings(x, out));
    } else if (typeof v === "object") {
      coletarListings(v, out);
    }
  }
}

const hoje = () => new Date().toISOString().slice(0, 10);

function mapearListing(L, imobiliaria, idx) {
  const det = ci(L, "Details") || {};
  const loc = ci(L, "Location") || {};
  const midiaNode = ci(L, "Media") || {};
  let itens = ci(midiaNode, "Item") || ci(midiaNode, "Picture") || ci(midiaNode, "Photo") || [];
  if (!Array.isArray(itens)) itens = itens ? [itens] : [];
  const media = itens.map((it) => tokenFoto(txt(it) || ci(it, "Url") || "")).filter(Boolean);

  const livingArea = n(ci(det, "LivingArea")) || n(ci(det, "ConstructedArea")) || n(ci(det, "UsableArea")) || n(ci(det, "LotArea"));

  return {
    imobiliaria,
    listingId: txt(ci(L, "ListingID")) || txt(ci(L, "ListingId")) || `${imobiliaria.slice(0, 3).toUpperCase()}-${idx + 1}`,
    propertyType: normTipo(ci(det, "PropertyType")),
    address: txt(ci(loc, "Address")),
    streetNumber: txt(ci(loc, "StreetNumber")),
    complement: txt(ci(loc, "Complement")),
    postalCode: txt(ci(loc, "PostalCode")) || "00000-000",
    neighborhood: txt(ci(loc, "Neighborhood")),
    city: txt(ci(loc, "City")),
    latitude: nFloat(ci(loc, "Latitude")),
    longitude: nFloat(ci(loc, "Longitude")),
    livingArea,
    bedrooms: n(ci(det, "Bedrooms")),
    bathrooms: n(ci(det, "Bathrooms")),
    suites: n(ci(det, "Suites")),
    garage: n(ci(det, "Garage")),
    unitFloor: n(ci(det, "UnitFloor")),
    yearBuilt: n(ci(det, "YearBuilt")),
    condominio: txt(ci(det, "BuildingName")) || txt(ci(L, "Title")) || "",
    features: [],
    iptu: n(ci(det, "Iptu")) || n(ci(det, "YearlyTax")),
    condoFee: n(ci(det, "PropertyAdministrationFee")) || n(ci(det, "CondoFee")),
    listPrice: n(ci(det, "ListPrice")) || n(ci(det, "RentalPrice")),
    media,
    // CRM-only (não existem no feed) — só para contraste no painel:
    matricula: null, proprietario: "—", contatoCliente: "—", comissao: "—",
    // Não-padrão do VRSync — vêm da camada de integração se existirem:
    status: (txt(ci(L, "Status")) || "DISPONÍVEL").toUpperCase().replace(/\s+/g, "_"),
    atualizadoEm: txt(ci(L, "UpdatedAt")) || txt(ci(L, "ListDate")) || hoje(),
  };
}

// Nome da imobiliária derivado do nome do arquivo (sem extensão).
function nomeDoArquivo(nome) {
  return String(nome).replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim() || "Imobiliária";
}

// Parseia um arquivo. Retorna { imobiliaria, listings, erro? }.
export function parseArquivo({ nome, conteudo }) {
  const imobiliaria = nomeDoArquivo(nome);
  try {
    const doc = parser.parse(conteudo);
    const brutos = [];
    coletarListings(doc, brutos);
    const listings = brutos.map((L, i) => mapearListing(L, imobiliaria, i));
    return { imobiliaria, listings };
  } catch (e) {
    return { imobiliaria, listings: [], erro: e?.message || "falha ao ler XML" };
  }
}

// Parseia vários arquivos e devolve a lista achatada de imóveis + diagnóstico.
export function parseFeeds(arquivos) {
  const porArquivo = arquivos.map(parseArquivo);
  const listings = porArquivo.flatMap((r) => r.listings);
  return {
    listings,
    diagnostico: porArquivo.map((r) => ({ imobiliaria: r.imobiliaria, total: r.listings.length, erro: r.erro || null })),
  };
}
