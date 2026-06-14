// ---------------------------------------------------------------------------
// Servidor do protótipo. Sem frameworks — só o http nativo do Node.
//   GET  /                    -> dashboard
//   GET  /exemplos/<arq>.xml  -> serve os feeds VRSync de exemplo (p/ testar por URL)
//   GET  /api/imobiliarias    -> dados de EXEMPLO (colunas) + fingerprints
//   POST /api/importar        -> recebe arquivos XML (upload manual), parseia e devolve colunas
//   POST /api/cruzar          -> motor de identidade + IA (exemplo OU arquivos enviados)
//   GET  /api/estado          -> estado da INGESTÃO AUTOMÁTICA (feeds por URL, já cruzado)
//   POST /api/atualizar-agora -> força a busca dos feeds por URL agora (com IA)
// ---------------------------------------------------------------------------

import "./env.mjs"; // carrega o .env antes de tudo que lê process.env (ex.: a chave da IA)
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, extname, basename } from "node:path";

import { IMOBILIARIAS, LISTINGS } from "./data.mjs";
import { fingerprintPublico } from "./fingerprint.mjs";
import { cruzarBases, comparar } from "./matching.mjs";
import { IA_ATIVA, interpretarResposta } from "./ia.mjs";
import { parseFeeds } from "./parser-vrsync.mjs";
import { getReputacao, ajustarReputacao, resetReputacao } from "./reputacao.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const LIMITE_BODY = 40 * 1024 * 1024;

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".svg": "image/svg+xml" };

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(data) });
  res.end(data);
}

function lerJson(req) {
  return new Promise((resolve, reject) => {
    let bruto = "", tamanho = 0;
    req.on("data", (c) => { tamanho += c.length; if (tamanho > LIMITE_BODY) { reject(new Error("arquivo grande demais")); req.destroy(); return; } bruto += c; });
    req.on("end", () => { try { resolve(bruto ? JSON.parse(bruto) : {}); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

function viewColunas(listings) {
  const nomes = [...new Set(listings.map((l) => l.imobiliaria))];
  return nomes.map((nome) => ({
    nome,
    reputacao: getReputacao(nome),
    imoveis: listings.filter((l) => l.imobiliaria === nome).map((l) => ({
      completo: {
        refInterna: l.listingId, propertyType: l.propertyType,
        endereco: `${l.address}, ${l.streetNumber}${l.complement ? " - " + l.complement : ""}`,
        condominio: l.condominio,
        area: l.livingArea, quartos: l.bedrooms, suites: l.suites, banheiros: l.bathrooms, vagas: l.garage,
        preco: l.listPrice, iptu: l.iptu, condoFee: l.condoFee,
        matricula: l.matricula,
        proprietario: l.proprietario || "—", contatoCliente: l.contatoCliente || "—", comissao: l.comissao || "—",
        status: l.status, atualizadoEm: l.atualizadoEm,
      },
      fingerprint: fingerprintPublico(l),
    })),
  }));
}

// ---- INGESTÃO AUTOMÁTICA POR URL + DETECÇÃO PROATIVA DE VENDA ---------------
let ESTADO = { atualizadoEm: null, atualizando: false, fontes: [], erros: [], resumo: null, clusters: [], decisoes: [], imobiliarias: [], verificacoes: [], intervaloSegundos: 0 };
let timer = null;

const VISTOS = new Map();          // chave(imobiliária||listingId) -> { listing } da última vez visto
const REMOVIDOS = new Set();       // chaves "removidas" para simular venda na demo
const VERIFICACOES = new Map();    // id -> verificação (persistente: mantém a resolução)

let LIMITE_CORRETOR = 10;          // limite de consultas que a imobiliária aplica ao corretor
let CONSULTAS_CORRETOR = 0;        // consultas já feitas (anti-varredura)
const norm = (s) => String(s || "").normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "").toLowerCase();

const chave = (l) => `${l.imobiliaria}||${l.listingId}`;
const enderecoDe = (l) => `${l.address}, ${l.streetNumber}${l.complement ? " - " + l.complement : ""}`;

function msgVenda(agencia, l) {
  return `Olá, ${agencia}! Aqui é o assistente da rede Imóvel Vivo. O imóvel "${enderecoDe(l)}" (ref. ${l.listingId}) saiu hoje do anúncio da ${l.imobiliaria} — indício de venda ou locação. Ele ainda consta como DISPONÍVEL na sua carteira. Você confirma a situação? Responda VENDIDO ou DISPONÍVEL para mantermos a rede sincronizada.`;
}

// "Sumiu do feed" é um INDÍCIO, não prova. A confiança cresce com a corroboração.
function nivelConfianca(removido, qtdRemovidos, irmaosPresentes) {
  if (removido.status === "VENDIDO")
    return { nivel: "alta", motivo: "a imobiliária marcou VENDIDO e removeu do feed" };
  if (qtdRemovidos >= 2)
    return { nivel: "alta", motivo: "removido do feed de várias imobiliárias" };
  if (irmaosPresentes.some((l) => l.status === "VENDIDO"))
    return { nivel: "alta", motivo: "outra imobiliária já marca como vendido" };
  return { nivel: "baixa", motivo: "apenas 1 imobiliária removeu o anúncio (pode ser pausa, troca de mandato ou erro de feed)" };
}

// Detecta imóveis que sumiram do feed de uma imobiliária mas seguem anunciados
// como disponíveis por outra → cria/atualiza uma VERIFICAÇÃO ("a confirmar").
function detectarVendas(atuais) {
  const chavesAtuais = new Set(atuais.map(chave));
  const desaparecidos = [...VISTOS.values()].map((v) => v.listing).filter((l) => !chavesAtuais.has(chave(l)));

  for (const rem of desaparecidos) {
    const irmaosPresentes = atuais.filter((l) => comparar(rem, l).mesmoImovel);
    const disponiveis = irmaosPresentes.filter((l) => l.status !== "VENDIDO"); // quem ainda mostra disponível
    if (!disponiveis.length) continue; // rede já concorda que saiu — sem divergência

    const id = `${rem.imobiliaria}||${rem.listingId}`;
    const existente = VERIFICACOES.get(id);
    if (existente && existente.status !== "pendente") continue; // já resolvida pelo corretor

    const qtdRemovidos = 1 + desaparecidos.filter((o) => o !== rem && comparar(rem, o).mesmoImovel).length;
    const conf = nivelConfianca(rem, qtdRemovidos, irmaosPresentes);
    const agencias = [...new Set(disponiveis.map((l) => l.imobiliaria))];
    VERIFICACOES.set(id, {
      id, status: "pendente",
      endereco: enderecoDe(rem),
      removidoPor: rem.imobiliaria,
      listingId: rem.listingId,
      aindaAnunciadoPor: agencias,
      aindaAnunciadoRefs: disponiveis.map((l) => ({ imobiliaria: l.imobiliaria, listingId: l.listingId })),
      confianca: conf.nivel,
      confiancaMotivo: conf.motivo,
      whatsapp: agencias.map((ag) => ({ para: ag, texto: msgVenda(ag, rem) })),
    });
  }
  for (const l of atuais) VISTOS.set(chave(l), { listing: l }); // atualiza memória com os presentes
}

async function carregarConfigFeeds() {
  try { return JSON.parse(await readFile(join(__dirname, "feeds.json"), "utf8")); }
  catch { return { intervaloSegundos: 0, usarIAautomatico: false, fontes: [] }; }
}

async function buscarTexto(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "ImovelVivo/0.1" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

async function atualizarFeeds(usarIA) {
  if (ESTADO.atualizando) return ESTADO;
  ESTADO.atualizando = true;
  const cfg = await carregarConfigFeeds();
  const arquivos = [], erros = [];
  for (const f of cfg.fontes || []) {
    try { arquivos.push({ nome: f.nome, conteudo: await buscarTexto(f.url) }); }
    catch (e) { erros.push({ nome: f.nome, url: f.url, erro: e?.message || "falha" }); }
  }
  const todos = parseFeeds(arquivos).listings;
  const listings = todos.filter((l) => !REMOVIDOS.has(chave(l))); // simulação de venda (demo)

  detectarVendas(listings);

  let resultado = { resumo: { totalAnuncios: 0, imoveisUnicos: 0, compartilhados: 0, conflitos: 0, decisoesIA: 0 }, clusters: [], decisoes: [] };
  if (listings.length) resultado = await cruzarBases(listings, { usarIA });
  ESTADO = {
    atualizadoEm: new Date().toISOString(),
    atualizando: false,
    fontes: (cfg.fontes || []).map((f) => ({ nome: f.nome, url: f.url, ok: !erros.find((e) => e.url === f.url) })),
    erros,
    intervaloSegundos: cfg.intervaloSegundos || 0,
    usouIA: usarIA && IA_ATIVA,
    imobiliarias: viewColunas(listings),
    verificacoes: [...VERIFICACOES.values()],
    limiteCorretor: LIMITE_CORRETOR,
    ...resultado,
  };
  return ESTADO;
}

async function iniciarAgendador() {
  const cfg = await carregarConfigFeeds();
  const seg = cfg.intervaloSegundos || 0;
  if (timer) clearInterval(timer);
  if (seg > 0) {
    timer = setInterval(() => { atualizarFeeds(!!cfg.usarIAautomatico).catch(() => {}); }, seg * 1000);
    console.log(`  ▸ Ingestão automática a cada ${seg}s (IA ${cfg.usarIAautomatico ? "on" : "off"} no automático)`);
  }
}

// Aplica a resolução de uma verificação (por botão ou por texto) + reputação.
function aplicarResolucao(v, decisao, sufixo = "") {
  if (decisao === "vendido") {
    v.status = "vendido";
    ajustarReputacao(v.removidoPor, +0.03);
    v.aindaAnunciadoPor.forEach((a) => ajustarReputacao(a, +0.02));
    v.resultado = `Confirmado VENDIDO por ${v.aindaAnunciadoPor.join(", ")}. Status propagado para a rede; reputações atualizadas.${sufixo}`;
  } else {
    v.status = "disponivel";
    v.aindaAnunciadoPor.forEach((a) => ajustarReputacao(a, +0.02));
    ajustarReputacao(v.removidoPor, -0.03);
    v.resultado = `Corretor confirmou DISPONÍVEL. Mantido disponível; o indício da ${v.removidoPor} foi contestado. Reverificar em 72h.${sufixo}`;
  }
  v.resolvidoEm = new Date().toISOString();
}

async function salvarConfigFeeds(cfg) {
  await writeFile(join(__dirname, "feeds.json"), JSON.stringify(cfg, null, 2), "utf8");
}

// Status que o CORRETOR pode ver: sem identidade da imobiliária, sem exclusividade.
function provavelVendaClusterServ(c) {
  return [...VERIFICACOES.values()].some((v) => v.status === "pendente" && (v.aindaAnunciadoRefs || []).some((r) => c.itens.some((it) => it.imobiliaria === r.imobiliaria && it.refInterna === r.listingId)));
}
function statusSanitizado(c) {
  if (provavelVendaClusterServ(c)) return { nivel: "venda", label: "Provável venda — confirme antes da visita" };
  if (c.statusSugerido === "VENDIDO") return { nivel: "vendido", label: "Vendido" };
  if (c.conflito) return { nivel: "duvida", label: "Disponibilidade em dúvida" };
  return { nivel: "disponivel", label: "Disponível" };
}
async function clustersAtuais() {
  if (!ESTADO.atualizadoEm && !ESTADO.atualizando) await atualizarFeeds(false);
  return ESTADO.clusters || [];
}

// ---- ROTEAMENTO ------------------------------------------------------------
async function servirArquivo(res, arquivo) {
  try {
    const conteudo = await readFile(arquivo);
    res.writeHead(200, { "Content-Type": MIME[extname(arquivo)] || "application/octet-stream" });
    res.end(conteudo);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 - não encontrado");
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  // Feeds de exemplo servidos por URL (para testar a ingestão automática localmente).
  if (req.method === "GET" && p.startsWith("/exemplos/")) {
    const arquivo = join(__dirname, "exemplos-xml", basename(p));
    if (extname(arquivo) !== ".xml") { res.writeHead(403); return res.end("403"); }
    return servirArquivo(res, arquivo);
  }

  if (req.method === "GET" && p === "/api/imobiliarias") {
    return json(res, 200, { iaAtiva: IA_ATIVA, imobiliarias: viewColunas(LISTINGS) });
  }

  if (req.method === "POST" && p === "/api/importar") {
    try {
      const body = await lerJson(req);
      const arquivos = body.arquivos || [];
      if (!arquivos.length) return json(res, 400, { erro: "nenhum arquivo enviado" });
      const { listings, diagnostico } = parseFeeds(arquivos);
      if (!listings.length) return json(res, 400, { erro: "nenhum imóvel encontrado nos XML", diagnostico });
      return json(res, 200, { iaAtiva: IA_ATIVA, imobiliarias: viewColunas(listings), diagnostico, total: listings.length });
    } catch (err) { return json(res, 400, { erro: err?.message || "falha ao importar" }); }
  }

  if (req.method === "POST" && p === "/api/cruzar") {
    try {
      const body = await lerJson(req);
      let listings = LISTINGS;
      if (body.arquivos && body.arquivos.length) listings = parseFeeds(body.arquivos).listings;
      if (!listings.length) return json(res, 400, { erro: "sem imóveis para cruzar" });
      const resultado = await cruzarBases(listings, { usarIA: true });
      return json(res, 200, { iaAtiva: IA_ATIVA, ...resultado });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao cruzar bases" }); }
  }

  // Estado da ingestão automática (busca lazy na primeira vez).
  if (req.method === "GET" && p === "/api/estado") {
    if (!ESTADO.atualizadoEm && !ESTADO.atualizando) { atualizarFeeds(false).catch(() => {}); }
    return json(res, 200, { iaAtiva: IA_ATIVA, ...ESTADO });
  }

  if (req.method === "POST" && p === "/api/atualizar-agora") {
    try { const e = await atualizarFeeds(true); return json(res, 200, { iaAtiva: IA_ATIVA, ...e }); }
    catch (err) { return json(res, 500, { erro: err?.message || "erro ao atualizar" }); }
  }

  // Demo: "remove" de um feed um anúncio cuja venda deixe OUTRA imobiliária ainda
  // anunciando como disponível — para disparar a verificação.
  if (req.method === "POST" && p === "/api/simular-venda") {
    try {
      let alvo = null;
      for (const c of ESTADO.clusters || []) {
        if (!c.compartilhado || c.itens.length < 2) continue;
        const temDisponivel = c.itens.some((i) => i.status !== "VENDIDO");
        if (!temDisponivel) continue;
        // prefere remover um item já marcado VENDIDO (a que vendeu e tirou do ar); senão o primeiro
        alvo = c.itens.find((i) => i.status === "VENDIDO") || c.itens[0];
        // garante que sobra alguém disponível após remover
        if (c.itens.filter((i) => i !== alvo && i.status !== "VENDIDO").length) break;
        alvo = null;
      }
      if (!alvo) return json(res, 400, { erro: "nenhum imóvel compartilhado adequado para simular (atualize primeiro)" });
      REMOVIDOS.add(`${alvo.imobiliaria}||${alvo.refInterna}`);
      const e = await atualizarFeeds(false);
      return json(res, 200, { iaAtiva: IA_ATIVA, simulado: { imobiliaria: alvo.imobiliaria, listingId: alvo.refInterna }, ...e });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao simular" }); }
  }

  // Resposta do corretor a uma verificação: { id, resposta: "vendido" | "disponivel" }.
  if (req.method === "POST" && p === "/api/verificar") {
    try {
      const body = await lerJson(req);
      const v = VERIFICACOES.get(body.id);
      if (!v) return json(res, 404, { erro: "verificação não encontrada" });
      if (body.resposta !== "vendido" && body.resposta !== "disponivel") return json(res, 400, { erro: "resposta inválida" });
      aplicarResolucao(v, body.resposta);
      const e = await atualizarFeeds(false); // recalcula colunas/conflitos com a nova reputação
      return json(res, 200, { iaAtiva: IA_ATIVA, ...e });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao verificar" }); }
  }

  // Resposta em LINGUAGEM NATURAL: { id, texto }. A IA interpreta e resolve.
  if (req.method === "POST" && p === "/api/verificar-texto") {
    try {
      const body = await lerJson(req);
      const v = VERIFICACOES.get(body.id);
      if (!v) return json(res, 404, { erro: "verificação não encontrada" });
      const interpretacao = await interpretarResposta(body.texto || "", v.endereco);
      if (interpretacao.decisao === "vendido" || interpretacao.decisao === "disponivel") {
        aplicarResolucao(v, interpretacao.decisao, ` (interpretado da mensagem: “${(body.texto || "").trim()}”)`);
        const e = await atualizarFeeds(false);
        return json(res, 200, { iaAtiva: IA_ATIVA, interpretacao, ...e });
      }
      return json(res, 200, { iaAtiva: IA_ATIVA, interpretacao, ...ESTADO }); // incerto: não resolve
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao interpretar" }); }
  }

  // Onboarding: validar uma URL de feed (busca + parseia + prévia), sem persistir.
  if (req.method === "POST" && p === "/api/validar-feed") {
    try {
      const body = await lerJson(req);
      if (!body.url) return json(res, 400, { erro: "informe a URL do feed" });
      const xml = await buscarTexto(body.url);
      const nome = body.nome || "Imobiliária";
      const { listings } = parseFeeds([{ nome, conteudo: xml }]);
      if (!listings.length) return json(res, 400, { erro: "nenhum imóvel encontrado no XML dessa URL" });
      const amostra = listings.slice(0, 3).map((l) => `${l.address}, ${l.streetNumber}${l.complement ? " - " + l.complement : ""}`);
      return json(res, 200, { ok: true, nome, total: listings.length, amostra });
    } catch (err) { return json(res, 400, { erro: "falha ao ler a URL: " + (err?.message || "erro") }); }
  }

  // Onboarding: adicionar a fonte ao feeds.json e cruzar imediatamente.
  if (req.method === "POST" && p === "/api/adicionar-feed") {
    try {
      const body = await lerJson(req);
      if (!body.url || !body.nome) return json(res, 400, { erro: "informe nome e URL" });
      const cfg = await carregarConfigFeeds();
      cfg.fontes = cfg.fontes || [];
      if (!cfg.fontes.find((f) => f.url === body.url)) cfg.fontes.push({ nome: body.nome, url: body.url });
      await salvarConfigFeeds(cfg);
      const e = await atualizarFeeds(true);
      return json(res, 200, { iaAtiva: IA_ATIVA, adicionado: { nome: body.nome, url: body.url }, ...e });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao adicionar feed" }); }
  }

  if (req.method === "POST" && p === "/api/resetar-simulacao") {
    try { REMOVIDOS.clear(); VERIFICACOES.clear(); resetReputacao(); CONSULTAS_CORRETOR = 0; const e = await atualizarFeeds(true); return json(res, 200, { iaAtiva: IA_ATIVA, ...e }); }
    catch (err) { return json(res, 500, { erro: err?.message || "erro ao resetar" }); }
  }

  // ---- CORRETOR (acesso restrito + limite anti-varredura) ----
  if (req.method === "GET" && p === "/api/corretor/config") {
    return json(res, 200, { limite: LIMITE_CORRETOR, usadas: CONSULTAS_CORRETOR, restantes: Math.max(0, LIMITE_CORRETOR - CONSULTAS_CORRETOR) });
  }

  // A imobiliária define o limite de consultas do corretor.
  if (req.method === "POST" && p === "/api/corretor/limite") {
    try {
      const body = await lerJson(req);
      const n = Math.max(1, Math.min(999, Math.round(Number(body.limite) || 0)));
      LIMITE_CORRETOR = n;
      return json(res, 200, { limite: LIMITE_CORRETOR, usadas: CONSULTAS_CORRETOR, restantes: Math.max(0, LIMITE_CORRETOR - CONSULTAS_CORRETOR) });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao salvar limite" }); }
  }

  // Consulta pontual do corretor: consome 1 do limite, devolve só status (sem identidade).
  if (req.method === "POST" && p === "/api/corretor/consultar") {
    try {
      const body = await lerJson(req);
      if (CONSULTAS_CORRETOR >= LIMITE_CORRETOR) return json(res, 200, { bloqueado: true, restantes: 0, limite: LIMITE_CORRETOR });
      const q = norm(body.q || "");
      if (!q) return json(res, 200, { resultados: [], restantes: LIMITE_CORRETOR - CONSULTAS_CORRETOR, limite: LIMITE_CORRETOR });
      CONSULTAS_CORRETOR++;
      const cs = await clustersAtuais();
      const resultados = cs.filter((c) => norm(c.itens[0].enderecoNorm).includes(q)).slice(0, 8)
        .map((c) => ({ endereco: c.itens[0].enderecoNorm, ...statusSanitizado(c) }));
      return json(res, 200, { resultados, restantes: Math.max(0, LIMITE_CORRETOR - CONSULTAS_CORRETOR), limite: LIMITE_CORRETOR });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro na consulta" }); }
  }

  // Status dos imóveis que o corretor acompanha (não consome o limite).
  if (req.method === "POST" && p === "/api/corretor/status") {
    try {
      const body = await lerJson(req);
      const ends = body.enderecos || [];
      const cs = await clustersAtuais();
      const itens = ends.map((end) => {
        const c = cs.find((x) => x.itens[0].enderecoNorm === end);
        return { endereco: end, ...(c ? statusSanitizado(c) : { nivel: "semdados", label: "sem dados na rede" }) };
      });
      return json(res, 200, { itens });
    } catch (err) { return json(res, 500, { erro: err?.message || "erro ao consultar status" }); }
  }

  if (req.method === "GET") {
    const rel = p === "/" ? "/public/index.html" : "/public" + p;
    const arquivo = join(__dirname, rel);
    if (!arquivo.startsWith(join(__dirname, "public"))) { res.writeHead(403); return res.end("403"); }
    return servirArquivo(res, arquivo);
  }

  res.writeHead(405); res.end("405");
});

server.listen(PORT, () => {
  console.log(`\n  Base de imóveis compartilhada — protótipo`);
  console.log(`  ▸ http://localhost:${PORT}`);
  console.log(`  ▸ IA (Claude) ${IA_ATIVA ? "ATIVA ✓" : "inativa (defina ANTHROPIC_API_KEY p/ ativar)"}`);
  iniciarAgendador();
});
