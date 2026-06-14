const CORES = ["#9664FA", "#28E4A8", "#4DCFFC"]; // uma cor (da marca) por imobiliária
const fmtBRL = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const stClass = (s) => "tag st-" + s.replace(/\s/g, "-");

// ---- ícones Lucide (SVG inline, herdam a cor via currentColor) ----
const PATHS = {
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  check: '<path d="M20 6 9 17l-4-4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .962 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.582a.5.5 0 0 1 0 .962L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.962 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
};
function icon(name, size = 16) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
}
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

let DADOS = null;
let MODO = "exemplo";       // "exemplo" | "importar" | "automatico"
let ARQUIVOS = [];          // [{ nome, conteudo }] dos XML importados
let POLL = null;            // setInterval do modo automático
let MAPA = null, TILE = null, MAPA_LAYER = null, LAST_RES = null, VIEW = "lista";
let PERSP = "rede", PAINEL_ESTADO = null, PAINEL_NOME = null, CORRETOR_ESTADO = null;

const normalizar = (s) => String(s || "").normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "").toLowerCase();

function fpAtivo() { return document.getElementById("toggle-fp").checked; }

function setIaBadge() {
  const badge = document.getElementById("ia-badge");
  if (DADOS && DADOS.iaAtiva) { badge.innerHTML = icon("sparkles") + " IA: Claude ATIVA"; badge.className = "hero-badge badge-on"; }
  else { badge.innerHTML = icon("sparkles") + " IA: inativa (fallback)"; badge.className = "hero-badge badge-off"; }
}

async function carregarExemplo() {
  const r = await fetch("/api/imobiliarias");
  DADOS = await r.json();
  setIaBadge();
  renderColunas(fpAtivo());
}

async function init() {
  await carregarExemplo();

  document.getElementById("toggle-fp").addEventListener("change", (e) => {
    renderColunas(e.target.checked);
    document.getElementById("hint-modo").innerHTML = e.target.checked
      ? "Mostrando o <b>sinal mínimo</b> que sai de casa: hash do endereço, geocélula, IPTU+condomínio e status. Proprietário, cliente, comissão e matrícula <b>nunca</b> saem de casa."
      : "Mostrando o <b>cadastro completo</b> — tudo isto fica na imobiliária. Ligue o botão ao lado para ver que só a impressão digital (hash) + status saem de casa.";
  });

  // Alternar fonte: exemplo x importar XML x automático (URLs).
  document.querySelectorAll(".modo-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      MODO = b.dataset.modo;
      document.querySelectorAll(".modo-btn").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("painel-import").hidden = MODO !== "importar";
      document.getElementById("painel-auto").hidden = MODO !== "automatico";
      pararPoll();
      if (MODO === "exemplo") { document.getElementById("sec-result").hidden = true; await carregarExemplo(); }
      else if (MODO === "importar") {
        document.getElementById("sec-result").hidden = true;
        DADOS = { iaAtiva: DADOS?.iaAtiva, imobiliarias: [] };
        document.getElementById("colunas").innerHTML = ARQUIVOS.length
          ? '<p class="loading">Reimporte os arquivos para ver as bases.</p>'
          : '<p class="loading">Selecione os arquivos XML acima.</p>';
        if (ARQUIVOS.length) await importarArquivos();
      } else if (MODO === "automatico") {
        await entrarModoAuto();
      }
    });
  });

  document.getElementById("btn-atualizar").addEventListener("click", () => atualizarAuto(true));

  // Alternar Lista / Mapa
  document.querySelectorAll(".view-btn").forEach((b) => {
    b.addEventListener("click", () => {
      VIEW = b.dataset.view;
      document.querySelectorAll(".view-btn").forEach((x) => x.classList.toggle("active", x === b));
      const mapa = VIEW === "mapa";
      document.getElementById("clusters").hidden = mapa;
      document.getElementById("mapa-wrap").hidden = !mapa;
      if (mapa && LAST_RES) plotMapa(LAST_RES);
    });
  });
  document.getElementById("btn-simular").addEventListener("click", () => acaoAuto("/api/simular-venda", "Simulando venda (removendo um anúncio de um feed)…", true));
  document.getElementById("btn-resetar").addEventListener("click", () => acaoAuto("/api/resetar-simulacao", "Restaurando os feeds…", false));
  document.getElementById("btn-validar-feed").addEventListener("click", validarFeed);

  document.getElementById("file-xml").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    ARQUIVOS = [];
    for (const f of files) ARQUIVOS.push({ nome: f.name, conteudo: await f.text() });
    await importarArquivos();
  });
}

async function importarArquivos() {
  const diag = document.getElementById("diag-import");
  diag.innerHTML = `<div class="diag-item">${icon("search", 14)} Lendo ${ARQUIVOS.length} arquivo(s)…</div>`;
  try {
    const r = await fetch("/api/importar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ arquivos: ARQUIVOS }),
    });
    const res = await r.json();
    if (res.erro) throw new Error(res.erro);
    DADOS = res;
    setIaBadge();
    renderColunas(fpAtivo());
    diag.innerHTML = res.diagnostico.map((d) =>
      d.erro
        ? `<div class="diag-item erro">${icon("alert", 14)} ${d.imobiliaria}: ${d.erro}</div>`
        : `<div class="diag-item ok">${icon("check", 14)} ${d.imobiliaria}: ${d.total} imóvel(is) importado(s)</div>`
    ).join("") + `<div class="diag-item">${icon("check", 14)} Total: ${res.total} imóveis. Agora clique em “Cruzar bases”.</div>`;
  } catch (err) {
    diag.innerHTML = `<div class="diag-item erro">${icon("alert", 14)} Erro: ${err.message}</div>`;
  }
}

// ---- modo automático (busca os feeds por URL sozinho) ----
function pararPoll() { if (POLL) { clearInterval(POLL); POLL = null; } }

function haQuanto(iso) {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return `há ${s}s`;
  return `há ${Math.round(s / 60)} min`;
}

function renderEstado(e, scroll) {
  DADOS = { iaAtiva: e.iaAtiva, imobiliarias: e.imobiliarias || [] };
  renderColunas(fpAtivo());

  const fontes = (e.fontes || []).map((f) =>
    `<div class="fonte-item ${f.ok ? "ok" : "erro"}">${icon(f.ok ? "check" : "alert", 14)} <b>${f.nome}</b> <span class="url">${f.url}</span></div>`
  ).join("") + (e.erros || []).filter(x => x).map((x) => "").join("");
  document.getElementById("auto-fontes").innerHTML = fontes;

  const intervalo = e.intervaloSegundos ? ` · busca automática a cada ${e.intervaloSegundos}s` : "";
  const ia = e.usouIA ? " (com IA)" : " (sem IA)";
  document.getElementById("auto-status").innerHTML =
    `<span class="dot-live"></span> Atualizado <b>${haQuanto(e.atualizadoEm)}</b>${ia}${intervalo}`;

  if (e.resumo && (e.clusters || []).length >= 0 && e.atualizadoEm) {
    renderResultado(e, scroll);
  }
}

async function atualizarAuto(comIA) {
  const btn = document.getElementById("btn-atualizar");
  btn.disabled = true;
  document.getElementById("auto-status").innerHTML = `${icon("refresh", 14)} Buscando feeds por URL e cruzando${comIA ? " com IA" : ""}…`;
  try {
    const r = await fetch("/api/atualizar-agora", { method: "POST" });
    const e = await r.json();
    if (e.erro) throw new Error(e.erro);
    renderEstado(e, false);
  } catch (err) {
    document.getElementById("auto-status").innerHTML = `${icon("alert", 14)} Erro: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

async function acaoAuto(endpoint, msg, mostrarResetar) {
  document.getElementById("auto-status").innerHTML = `${icon("refresh", 14)} ${msg}`;
  try {
    const e = await (await fetch(endpoint, { method: "POST" })).json();
    if (e.erro) throw new Error(e.erro);
    renderEstado(e, true);
    document.getElementById("btn-resetar").hidden = !mostrarResetar;
  } catch (err) {
    document.getElementById("auto-status").innerHTML = `${icon("alert", 14)} Erro: ${err.message}`;
  }
}

async function entrarModoAuto() {
  document.getElementById("colunas").innerHTML = '<p class="loading">Buscando feeds por URL…</p>';
  await atualizarAuto(true); // primeira carga com IA, pra já mostrar tudo
  // Depois, reflete no painel as atualizações automáticas do servidor.
  pararPoll();
  POLL = setInterval(async () => {
    if (MODO !== "automatico") return pararPoll();
    try {
      const e = await (await fetch("/api/estado")).json();
      if (e.atualizadoEm) renderEstado(e, false);
    } catch {}
  }, 8000);
}

function renderColunas(modoFingerprint) {
  const root = document.getElementById("colunas");
  root.innerHTML = "";
  DADOS.imobiliarias.forEach((imob, i) => {
    const col = document.createElement("div");
    col.className = "coluna";
    const rep = imob.reputacao != null
      ? `<span class="rep" title="Histórico de acerto do status na rede">${icon("star", 13)} ${Math.round(imob.reputacao * 100)}%</span>`
      : "";
    col.innerHTML = `<h3><span class="dot" style="background:${CORES[i]}"></span>${imob.nome} ${rep}</h3>`;
    imob.imoveis.forEach((im) => {
      col.appendChild(modoFingerprint ? cardFingerprint(im.fingerprint) : cardCompleto(im.completo));
    });
    root.appendChild(col);
  });
}

function cardCompleto(c) {
  const d = document.createElement("div");
  d.className = "card";
  d.innerHTML = `
    <div class="ref">${c.refInterna} · ${c.propertyType}</div>
    <div class="end">${c.endereco}</div>
    <div class="linha">${c.condominio || "—"} · ${c.area} m² · ${c.quartos}q · ${c.suites} suíte(s) · ${c.banheiros} banh. · ${c.vagas} vaga(s)</div>
    <div class="linha">${fmtBRL(c.preco)} · IPTU ${fmtBRL(c.iptu)}/ano · cond. ${fmtBRL(c.condoFee)}/mês</div>
    <div class="linha" style="color:var(--text-dim)">matrícula ${c.matricula || "—"} <i>(no CRM, não vai no feed do Zap)</i></div>
    <div class="linha sensivel">${icon("lock", 13)} ${c.proprietario} · ${c.contatoCliente} · comissão ${c.comissao}</div>
    <div style="margin-top:8px"><span class="${stClass(c.status)}">${c.status}</span> <span class="data" style="color:var(--text-dim);font-size:.74rem">atual. ${c.atualizadoEm}</span></div>`;
  return d;
}

function cardFingerprint(f) {
  const d = document.createElement("div");
  d.className = "card";
  d.innerHTML = `
    <div class="ref">${f.refInterna} · ${f.propertyType}</div>
    <div class="kv">endereço&nbsp;→ <b>${f.enderecoHash}</b></div>
    <div class="kv">geocélula → <b>${f.geocell}</b></div>
    <div class="linha" style="margin-top:6px">${f.livingArea} m² · ${f.bedrooms}q · ${f.suites} suíte(s) · ${f.bathrooms} banh. · ${f.garage} vaga(s)</div>
    <div class="kv">Iptu ${f.iptu} · condomínio ${f.condoFee} <span style="color:var(--accent-light)">(quase-impressão-digital)</span></div>
    <div class="kv">fotos: ${f.fotosTokens.join(" · ")}</div>
    <div style="margin-top:8px"><span class="${stClass(f.status)}">${f.status}</span></div>
    <div class="lock" style="margin-top:6px">${icon("check", 13)} sem proprietário, cliente, comissão ou matrícula</div>`;
  return d;
}

document.getElementById("btn-cruzar").addEventListener("click", async () => {
  const btn = document.getElementById("btn-cruzar");
  const status = document.getElementById("status-cruzar");

  if (MODO === "automatico") { return atualizarAuto(true); }

  if (MODO === "importar" && !ARQUIVOS.length) {
    status.textContent = "Importe arquivos XML primeiro (modo “Importar XML”).";
    return;
  }

  btn.disabled = true;
  status.textContent = DADOS.iaAtiva
    ? "Gerando impressões digitais, agrupando e consultando a IA nos casos ambíguos…"
    : "Gerando impressões digitais e agrupando (IA inativa: usando fallback determinístico)…";

  try {
    const opts = { method: "POST", headers: { "Content-Type": "application/json" } };
    if (MODO === "importar") opts.body = JSON.stringify({ arquivos: ARQUIVOS });
    const r = await fetch("/api/cruzar", opts);
    const res = await r.json();
    if (res.erro) throw new Error(res.erro);
    renderResultado(res);
    status.textContent = "Pronto.";
  } catch (e) {
    status.textContent = "Erro: " + e.message;
  } finally {
    btn.disabled = false;
  }
});

function renderResultado(res, scroll = true) {
  document.getElementById("sec-result").hidden = false;
  const r = res.resumo;
  document.getElementById("resumo").innerHTML = `
    ${metric(r.totalAnuncios, "anúncios nas 3 bases")}
    ${metric(r.imoveisUnicos, "imóveis únicos (IDs)")}
    ${metric(r.compartilhados, "imóveis em comum")}
    ${metric(r.conflitos, "conflitos de status", true)}`;

  const cont = document.getElementById("clusters");
  cont.innerHTML = "";
  res.clusters.forEach((c) => cont.appendChild(cluster(c)));

  const dec = document.getElementById("decisoes");
  const ambiguas = res.decisoes.filter((d) => d.metodo.startsWith("IA") || d.metodo.startsWith("regras (fallback"));
  document.getElementById("bloco-decisoes").hidden = ambiguas.length === 0;
  dec.innerHTML = "";
  ambiguas.forEach((d) => dec.appendChild(decisao(d)));

  renderAlertas(res);

  LAST_RES = res;
  if (VIEW === "mapa") plotMapa(res);

  if (scroll) {
    setActiveNav("sec-result");
    document.getElementById("sec-result").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ---- alertas (conflitos de status + prováveis vendas) ----
function msgConflito(item, c) {
  return `Olá, ${item.imobiliaria}! Aqui é o assistente da rede Imóvel Vivo. O imóvel "${c.itens[0].enderecoNorm}" consta como ${item.status} na sua carteira, mas a rede indica ${c.statusSugerido} (informado por ${c.fonteStatus.imobiliaria}). Você confirma a situação atual? Responda para mantermos a base sincronizada.`;
}
function alertasDeConflito(clusters) {
  return (clusters || []).filter((c) => c.conflito).map((c) => {
    const stale = c.itens.filter((i) => i.status !== c.statusSugerido);
    return {
      tipo: "conflito",
      endereco: c.itens[0].enderecoNorm,
      descricao: `A rede indica <b>${c.statusSugerido}</b> (fonte: ${c.fonteStatus.imobiliaria}). Divergência em: ${stale.map((s) => s.imobiliaria + " (" + s.status + ")").join(", ")}.`,
      whatsapp: stale.map((s) => ({ para: s.imobiliaria, texto: msgConflito(s, c) })),
    };
  });
}

function waBubble(w) {
  return `<div class="wa-bubble">
    <div class="wa-head">${icon("message", 14)} Para <span class="para">${w.para}</span>
      <button class="wa-copy" data-texto="${esc(w.texto)}">${icon("copy", 13)} copiar</button>
    </div>
    <div class="wa-texto">${esc(w.texto)}</div>
  </div>`;
}

const CONF = {
  alta: { cls: "alta", label: "confiança alta" },
  "média": { cls: "media", label: "confiança média" },
  baixa: { cls: "baixa", label: "confiança baixa" },
};

function cardVerificacao(v) {
  const conf = CONF[v.confianca] || CONF.baixa;
  const wa = (v.whatsapp || []).map(waBubble).join("");
  let rodape;
  if (v.status === "pendente") {
    rodape = `<div class="verif-acao">
        <span class="verif-pergunta">O corretor de <b>${v.aindaAnunciadoPor.join(", ")}</b> reconhece a venda?</span>
        <div class="verif-btns">
          <button class="btn-resp vendido" data-id="${esc(v.id)}" data-resp="vendido">${icon("check", 14)} Confirmar venda</button>
          <button class="btn-resp disp" data-id="${esc(v.id)}" data-resp="disponivel">${icon("x", 14)} Ainda disponível</button>
        </div>
        ${respTextoHTML(v.id)}
      </div>`;
  } else {
    const ok = v.status === "vendido";
    rodape = `<div class="verif-resolvido ${ok ? "vendido" : "disp"}">${icon(ok ? "check" : "bell", 14)} ${v.resultado || (ok ? "Confirmado vendido." : "Mantido disponível.")}</div>`;
  }
  return `<div class="alerta-card provavel_venda">
    <div class="alerta-top">
      <span class="alerta-tag provavel_venda">${icon("tag", 13)} Provável venda</span>
      <span class="conf-chip ${conf.cls}">${icon("alert", 12)} ${conf.label}</span>
      <span class="alerta-end">${v.endereco}</span>
    </div>
    <div class="alerta-desc">Saiu do feed de <b>${v.removidoPor}</b>; ainda anunciado como disponível por <b>${v.aindaAnunciadoPor.join(", ")}</b>. <span class="muted">Motivo da confiança: ${v.confiancaMotivo}.</span></div>
    <div class="wa">${wa}</div>
    ${rodape}
  </div>`;
}

function cardConflito(a) {
  return `<div class="alerta-card conflito">
    <div class="alerta-top"><span class="alerta-tag conflito">${icon("bell", 13)} Conflito de status</span><span class="alerta-end">${a.endereco}</span></div>
    <div class="alerta-desc">${a.descricao}</div>
    <div class="wa">${a.whatsapp.map(waBubble).join("")}</div>
  </div>`;
}

async function resolverVerificacao(id, resposta) {
  try {
    const e = await (await fetch("/api/verificar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, resposta }),
    })).json();
    if (e.erro) throw new Error(e.erro);
    if (PERSP === "imobiliaria") { PAINEL_ESTADO = e; renderPainel(); }
    else renderEstado(e, false);
  } catch (err) { alert("Erro: " + err.message); }
}

// resposta em linguagem natural (a IA interpreta)
function respTextoHTML(id) {
  return `<div class="resp-texto">
    <div class="linha">
      <input class="resp-input" data-id="${esc(id)}" placeholder="ou responda por mensagem (ex.: “vendi semana passada”)" />
      <button class="resp-send" data-id="${esc(id)}">${icon("message", 14)} Enviar</button>
    </div>
    <div class="resp-status" data-id="${esc(id)}"></div>
  </div>`;
}
function wireRespostaTexto(container) {
  if (!container) return;
  container.querySelectorAll(".resp-send").forEach((b) => b.addEventListener("click", () => enviarResposta(b.dataset.id, container)));
  container.querySelectorAll(".resp-input").forEach((inp) => inp.addEventListener("keydown", (e) => { if (e.key === "Enter") enviarResposta(inp.dataset.id, container); }));
}
function enviarResposta(id, container) {
  const inp = [...container.querySelectorAll(".resp-input")].find((i) => i.dataset.id === id);
  const texto = inp ? inp.value.trim() : "";
  if (texto) resolverVerificacaoTexto(id, texto, container);
}
async function resolverVerificacaoTexto(id, texto, container) {
  const status = container ? [...container.querySelectorAll(".resp-status")].find((s) => s.dataset.id === id) : null;
  if (status) status.innerHTML = `${icon("message", 13)} Interpretando a resposta com IA…`;
  try {
    const e = await (await fetch("/api/verificar-texto", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, texto }),
    })).json();
    if (e.erro) throw new Error(e.erro);
    const interp = e.interpretacao || {};
    if (interp.decisao === "incerto") {
      if (status) status.innerHTML = `${icon("alert", 13)} A IA entendeu como incerto${interp.justificativa ? " — " + interp.justificativa : ""}. Tente reformular ou use os botões.`;
      return;
    }
    if (PERSP === "imobiliaria") { PAINEL_ESTADO = e; renderPainel(); }
    else renderEstado(e, false);
  } catch (err) { if (status) status.innerHTML = `${icon("alert", 13)} Erro: ${err.message}`; }
}

// onboarding: conectar um CRM por URL
async function validarFeed() {
  const nome = document.getElementById("feed-nome").value.trim();
  const url = document.getElementById("feed-url").value.trim();
  const prev = document.getElementById("feed-preview");
  if (!url) { prev.innerHTML = `<span class="erro">${icon("alert", 13)} Informe a URL do feed.</span>`; return; }
  prev.innerHTML = `${icon("search", 13)} Validando a URL…`;
  try {
    const r = await (await fetch("/api/validar-feed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome, url }) })).json();
    if (r.erro) throw new Error(r.erro);
    prev.innerHTML = `<span class="ok">${icon("check", 13)} ${r.total} imóvel(is) encontrados em “${r.nome}”.</span>
      <ul>${r.amostra.map((a) => `<li>${a}</li>`).join("")}</ul>
      <button class="btn-add" id="btn-add-feed">${icon("check", 14)} Adicionar à rede</button>`;
    document.getElementById("btn-add-feed").addEventListener("click", () => adicionarFeed(r.nome, url));
  } catch (err) { prev.innerHTML = `<span class="erro">${icon("alert", 13)} ${err.message}</span>`; }
}
async function adicionarFeed(nome, url) {
  const prev = document.getElementById("feed-preview");
  prev.innerHTML = `${icon("refresh", 13)} Adicionando e cruzando com a rede…`;
  try {
    const e = await (await fetch("/api/adicionar-feed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome, url }) })).json();
    if (e.erro) throw new Error(e.erro);
    renderEstado(e, true);
    prev.innerHTML = `<span class="ok">${icon("check", 13)} “${nome}” conectado à rede! Veja o resultado atualizado abaixo.</span>`;
    document.getElementById("feed-nome").value = "";
    document.getElementById("feed-url").value = "";
  } catch (err) { prev.innerHTML = `<span class="erro">${icon("alert", 13)} ${err.message}</span>`; }
}

function renderAlertas(res) {
  const verificacoes = res.verificacoes || [];
  const conflitos = alertasDeConflito(res.clusters);
  document.getElementById("sec-alertas").hidden = (verificacoes.length + conflitos.length) === 0;
  const cont = document.getElementById("alertas-cont");
  cont.innerHTML = verificacoes.map(cardVerificacao).join("") + conflitos.map(cardConflito).join("");

  cont.querySelectorAll(".wa-copy").forEach((b) => {
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.texto); const o = b.innerHTML; b.innerHTML = icon("check", 13) + " copiado"; setTimeout(() => (b.innerHTML = o), 1500); } catch {}
    });
  });
  cont.querySelectorAll(".btn-resp").forEach((b) => {
    b.addEventListener("click", () => resolverVerificacao(b.dataset.id, b.dataset.resp));
  });
  wireRespostaTexto(cont);
}

function metric(v, l, alert) {
  return `<div class="metric ${alert ? "alert" : ""}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
}

function cluster(c) {
  const d = document.createElement("div");
  d.className = "cluster" + (c.conflito ? " conflito" : "");
  const end = c.itens[0].enderecoNorm;

  let alerta = "";
  if (c.conflito) {
    const vendidoPor = c.itens.filter((x) => x.status === "VENDIDO").map((x) => x.imobiliaria);
    const anunciamPor = c.itens.filter((x) => x.status !== "VENDIDO").map((x) => x.imobiliaria);
    const textoVend = vendidoPor.length
      ? `Vendido/indisponível por <b>${vendidoPor.join(", ")}</b>, mas ainda anunciado como disponível por <b>${anunciamPor.join(", ")}</b>.`
      : `Status divergente entre as imobiliárias: ${c.statuses.join(" × ")}.`;
    alerta = `<div class="alerta">${icon("alert", 18)}<div><b>Conflito detectado!</b> ${textoVend} As imobiliárias com dado desatualizado serão notificadas.</div></div>`;
  }

  const membros = c.itens.map((it) => `
    <div class="membro">
      <div class="left"><span class="${stClass(it.status)}">${it.status}</span> <span>${it.imobiliaria}</span> <span class="data">(${it.refInterna})</span></div>
      <span class="data">atual. ${it.atualizadoEm}</span>
    </div>`).join("");

  let sugestao = "";
  if (c.compartilhado) {
    const pesos = c.resolucao.candidatos.map((p) =>
      `<span class="pesoitem"><span class="${stClass(p.status)}">${p.status}</span> ${p.imobiliaria} · ${icon("star", 12)}${Math.round(p.reputacao * 100)}%${p.cadastroCompleto ? " · cadastro completo" : ""} · peso <b>${p.peso}</b></span>`
    ).join("");
    sugestao = `
      <div class="resolucao">
        <div class="res-top">${icon("check", 16)} Status definido pela rede: <span class="${stClass(c.statusSugerido)}">${c.statusSugerido}</span></div>
        <div class="res-why">Por quê: ${c.resolucao.explicacao}.</div>
        <div class="pesos">${pesos}</div>
      </div>`;
  }

  d.innerHTML = `
    <div class="cluster-top">
      <span class="imv-id">${c.imovelId}</span>
      <span class="pill ${c.compartilhado ? "compart" : ""}">${c.compartilhado ? `${c.itens.length} imobiliárias` : "1 imobiliária"}</span>
    </div>
    <div class="end">${end}</div>
    ${alerta}
    <div class="membros">${membros}</div>
    ${sugestao}`;
  return d;
}

function decisao(d) {
  const el = document.createElement("div");
  el.className = "decisao";
  const metodoClass = d.metodo.startsWith("IA") ? "IA" : "regras";
  const conf = d.confiancaIA != null ? ` · confiança ${Math.round(d.confiancaIA * 100)}%` : "";
  const veredito = d.match
    ? `<span class="match-sim">${icon("check", 14)} mesmo imóvel</span>`
    : `<span class="match-nao">${icon("x", 14)} imóveis distintos</span>`;
  el.innerHTML = `
    <div class="head">
      <span class="metodo ${metodoClass}">${d.metodo}</span>
      <span>${d.imobA} (${d.a}) × ${d.imobB} (${d.b})</span>
      ${veredito}
      <span class="data" style="color:var(--text-dim);font-size:.78rem">score ${d.score}${conf}</span>
    </div>
    <div class="just">${d.justificativa}</div>
    ${d.sinais && d.sinais.length ? `<div class="sinais">sinais: ${d.sinais.join(" · ")}</div>` : ""}`;
  return el;
}

// ---- mapa interativo (Leaflet) ----
function initMapa() {
  if (MAPA || typeof L === "undefined") return;
  MAPA = L.map("mapa", { zoomControl: true }).setView([-23.56, -46.66], 13);
  MAPA_LAYER = L.layerGroup().addTo(MAPA);
  atualizarTiles();
}
function atualizarTiles() {
  if (!MAPA) return;
  if (TILE) MAPA.removeLayer(TILE);
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const url = dark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
  TILE = L.tileLayer(url, { subdomains: "abcd", maxZoom: 19, attribution: "&copy; OpenStreetMap &copy; CARTO" }).addTo(MAPA);
}
function corCluster(c) { return c.conflito ? "#FF793E" : (c.compartilhado ? "#9664FA" : "#28E4A8"); }
function plotMapa(res) {
  initMapa();
  if (!MAPA || !MAPA_LAYER) {
    document.getElementById("mapa").innerHTML = '<p class="loading" style="padding:20px">O mapa precisa de internet (Leaflet/OpenStreetMap).</p>';
    return;
  }
  MAPA_LAYER.clearLayers();
  const pts = [];
  (res.clusters || []).forEach((c) => {
    if (!c.lat || !c.lng) return;
    const m = L.circleMarker([c.lat, c.lng], { radius: 9, weight: 2, color: "#fff", fillColor: corCluster(c), fillOpacity: 0.92 });
    m.bindPopup(`<div class="map-pop"><b>${c.imovelId}</b><br>${c.itens[0].enderecoNorm}<br>${c.compartilhado ? c.itens.length + " imobiliárias" : "1 imobiliária"}${c.conflito ? " · conflito" : ""}<br>status: ${c.statusSugerido}</div>`);
    m.addTo(MAPA_LAYER);
    pts.push([c.lat, c.lng]);
  });
  if (pts.length) MAPA.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
  setTimeout(() => MAPA.invalidateSize(), 60);
}

// ---- PAINEL DA IMOBILIÁRIA (perspectiva cliente) ----
async function abrirPainel() {
  let estado = await (await fetch("/api/estado")).json();
  if (!estado.atualizadoEm) estado = await (await fetch("/api/atualizar-agora", { method: "POST" })).json();
  PAINEL_ESTADO = estado;

  const sel = document.getElementById("sel-imob");
  const nomes = (estado.imobiliarias || []).map((i) => i.nome);
  if (!nomes.includes(PAINEL_NOME)) PAINEL_NOME = nomes[0] || null;
  sel.innerHTML = nomes.map((n) => `<option ${n === PAINEL_NOME ? "selected" : ""}>${n}</option>`).join("");
  renderPainel();
}

function clusterDoImovel(nome, ref) {
  return (PAINEL_ESTADO.clusters || []).find((c) => c.itens.some((it) => it.imobiliaria === nome && it.refInterna === ref));
}

function renderPainel() {
  if (!PAINEL_ESTADO || !PAINEL_NOME) return;
  const nome = PAINEL_NOME;
  const imob = (PAINEL_ESTADO.imobiliarias || []).find((i) => i.nome === nome);
  if (!imob) return;
  const meus = imob.imoveis || [];

  document.getElementById("imob-nome").textContent = nome;
  document.getElementById("imob-rep").innerHTML = `${icon("star", 15)} reputação ${Math.round((imob.reputacao || 0) * 100)}%`;

  // verificações pendentes direcionadas a esta imobiliária
  const pendentes = (PAINEL_ESTADO.verificacoes || []).filter((v) => v.status === "pendente" && (v.aindaAnunciadoPor || []).includes(nome));
  const refsPendentes = new Set();
  pendentes.forEach((v) => (v.aindaAnunciadoRefs || []).forEach((r) => { if (r.imobiliaria === nome) refsPendentes.add(r.listingId); }));

  // status de rede por imóvel
  let exclusivos = 0, emComum = 0, conflitos = 0;
  const carteira = meus.map((m) => {
    const ref = m.completo.refInterna;
    const c = clusterDoImovel(nome, ref);
    let badge;
    if (refsPendentes.has(ref)) { badge = { cls: "venda", txt: "Provável venda — confirme", ic: "tag" }; emComum++; }
    else if (!c || c.itens.length === 1) { badge = { cls: "exclusivo", txt: "Exclusivo seu na rede", ic: "check" }; exclusivos++; }
    else if (c.conflito) { badge = { cls: "conflito", txt: "Conflito de status", ic: "bell" }; emComum++; conflitos++; }
    else { badge = { cls: "comum", txt: `Também em ${c.itens.length - 1} imobiliária(s)`, ic: "globe" }; emComum++; }
    return { m, badge };
  });

  // KPIs
  document.getElementById("imob-kpis").innerHTML = `
    ${kpi(meus.length, "imóveis na sua carteira")}
    ${kpi(exclusivos, "exclusivos seus")}
    ${kpi(emComum, "em comum na rede")}
    ${kpi(conflitos, "em conflito")}
    ${kpi(pendentes.length, "ações pendentes", true)}`;

  // ações pendentes
  document.getElementById("imob-acoes-sec").hidden = pendentes.length === 0;
  document.getElementById("imob-acoes").innerHTML = pendentes.map((v) => cardAcaoImob(v, nome)).join("");
  document.querySelectorAll("#imob-acoes .btn-resp").forEach((b) => b.addEventListener("click", () => resolverVerificacao(b.dataset.id, b.dataset.resp)));
  document.querySelectorAll("#imob-acoes .wa-copy").forEach((b) => b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(b.dataset.texto); const o = b.innerHTML; b.innerHTML = icon("check", 13) + " copiado"; setTimeout(() => (b.innerHTML = o), 1500); } catch {} }));
  wireRespostaTexto(document.getElementById("imob-acoes"));

  // minha carteira
  document.getElementById("imob-carteira").innerHTML = carteira.map(({ m, badge }) => `
    <div class="cart-item">
      <div class="cart-left">
        <div class="end">${m.completo.endereco}</div>
        <div class="meta">${m.completo.propertyType} · ${m.completo.area} m² · ${fmtBRL(m.completo.preco)} · <span class="${stClass(m.completo.status)}">${m.completo.status}</span></div>
      </div>
      <span class="cart-badge cb-${badge.cls}">${icon(badge.ic, 13)} ${badge.txt}</span>
    </div>`).join("");

  // valor gerado
  const parceiros = (PAINEL_ESTADO.imobiliarias || []).length;
  const furadasEvitadas = pendentes.length + conflitos;
  document.getElementById("imob-valor").innerHTML = `
    ${valor(furadasEvitadas, "visitas furadas evitadas (alertas ativos na sua carteira)")}
    ${valor(emComum, "imóveis seus que a rede está monitorando com parceiros")}
    ${valor(parceiros, "imobiliárias parceiras compartilhando dados com você")}`;

  // privacidade (concreto: mostra um hash real da carteira)
  const fp = meus[0] && meus[0].fingerprint;
  document.getElementById("imob-privacidade").innerHTML = `
    <div class="priv-col sai"><h4>${icon("check", 15)} Sai de casa (sinal mínimo)</h4>
      <ul>
        <li>${icon("check", 13)} hash do endereço${fp ? ` <span style="font-family:ui-monospace">(${fp.enderecoHash})</span>` : ""}</li>
        <li>${icon("check", 13)} geocélula, área e cômodos</li>
        <li>${icon("check", 13)} IPTU + condomínio (R$) e status</li>
      </ul>
    </div>
    <div class="priv-col fica"><h4>${icon("lock", 15)} Fica só com você</h4>
      <ul>
        <li>${icon("lock", 13)} contato do cliente / lead</li>
        <li>${icon("lock", 13)} proprietário e comissão</li>
        <li>${icon("lock", 13)} matrícula e dados internos do CRM</li>
      </ul>
    </div>`;

  const limInput = document.getElementById("lim-consultas");
  if (limInput) limInput.value = PAINEL_ESTADO.limiteCorretor || 10;

  renderBuscaDisp();
}

async function salvarLimiteCorretor() {
  const n = parseInt(document.getElementById("lim-consultas").value, 10);
  const st = document.getElementById("lim-status");
  try {
    const r = await (await fetch("/api/corretor/limite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limite: n }) })).json();
    st.innerHTML = `${icon("check", 13)} Limite salvo: ${r.limite} consultas por corretor.`;
    if (PAINEL_ESTADO) PAINEL_ESTADO.limiteCorretor = r.limite;
  } catch (e) { st.textContent = "Erro ao salvar."; }
}

function kpi(v, l, dest) { return `<div class="kpi ${dest ? "dest" : ""}"><div class="v">${v}</div><div class="l">${l}</div></div>`; }
function valor(v, l) { return `<div class="valor-card"><div class="v">${v}</div><div class="l">${l}</div></div>`; }

function cardAcaoImob(v, nome) {
  const wa = (v.whatsapp || []).find((w) => w.para === nome) || (v.whatsapp || [])[0];
  return `<div class="alerta-card provavel_venda">
    <div class="alerta-top">
      <span class="alerta-tag provavel_venda">${icon("tag", 13)} Provável venda</span>
      <span class="conf-chip ${v.confianca === "alta" ? "alta" : "baixa"}">${icon("alert", 12)} confiança ${v.confianca}</span>
      <span class="alerta-end">${v.endereco}</span>
    </div>
    <div class="alerta-desc">A <b>${v.removidoPor}</b> removeu este imóvel do anúncio (${v.confiancaMotivo}). Você ainda o anuncia como disponível — confirme a situação.</div>
    ${wa ? `<div class="wa">${waBubble(wa)}</div>` : ""}
    <div class="verif-acao">
      <span class="verif-pergunta">Você reconhece a venda?</span>
      <div class="verif-btns">
        <button class="btn-resp vendido" data-id="${esc(v.id)}" data-resp="vendido">${icon("check", 14)} Sim, foi vendido</button>
        <button class="btn-resp disp" data-id="${esc(v.id)}" data-resp="disponivel">${icon("x", 14)} Não, ainda disponível</button>
      </div>
      ${respTextoHTML(v.id)}
    </div>
  </div>`;
}

function renderBuscaDisp() {
  const q = normalizar(document.getElementById("imob-busca").value.trim());
  const cont = document.getElementById("imob-busca-res");
  if (!q) { cont.innerHTML = `<div class="busca-vazio">Digite um endereço para checar a disponibilidade na rede antes de marcar a visita.</div>`; return; }
  const achados = (PAINEL_ESTADO.clusters || []).filter((c) => normalizar(c.itens[0].enderecoNorm).includes(q)).slice(0, 8);
  if (!achados.length) { cont.innerHTML = `<div class="busca-vazio">Nenhum imóvel encontrado para “${esc(q)}”.</div>`; return; }
  cont.innerHTML = achados.map((c) => {
    const alerta = c.conflito || c.statusSugerido === "VENDIDO";
    const selo = alerta
      ? `<span class="cart-badge cb-venda">${icon("alert", 13)} cuidado: ${c.statusSugerido}${c.conflito ? " (conflito)" : ""}</span>`
      : `<span class="cart-badge cb-exclusivo">${icon("check", 13)} ${c.statusSugerido}</span>`;
    return `<div class="busca-item"><span class="end">${c.itens[0].enderecoNorm} <span style="color:var(--text-dim);font-weight:400">· ${c.compartilhado ? c.itens.length + " imobiliárias" : "1 imobiliária"}</span></span>${selo}</div>`;
  }).join("");
}

function trocarPerspectiva(p) {
  PERSP = p;
  document.querySelectorAll(".persp-btn").forEach((x) => x.classList.toggle("active", x.dataset.persp === p));
  document.getElementById("view-rede").hidden = p !== "rede";
  document.getElementById("view-imobiliaria").hidden = p !== "imobiliaria";
  document.getElementById("view-corretor").hidden = p !== "corretor";
  document.querySelector(".nav").style.display = p === "rede" ? "" : "none";
  if (p === "imobiliaria") abrirPainel();
  if (p === "corretor") abrirCorretor();
}

// ---- PAINEL DO CORRETOR (acesso restrito + limite anti-varredura) ----
// O corretor NÃO recebe os clusters da rede no navegador: tudo vem sanitizado
// dos endpoints /api/corretor/* (só status, sem identidade de imobiliária).
function getWatch() { try { return JSON.parse(localStorage.getItem("watchlist") || "[]"); } catch { return []; } }
function setWatch(a) { try { localStorage.setItem("watchlist", JSON.stringify(a)); } catch {} }
function seloNivel(n) {
  return ({ venda: { cls: "cb-venda", ic: "alert" }, vendido: { cls: "cb-venda", ic: "x" }, duvida: { cls: "cb-conflito", ic: "bell" }, disponivel: { cls: "cb-exclusivo", ic: "check" } })[n] || { cls: "cb-comum", ic: "globe" };
}
function atualizarRestantes(restantes, limite) {
  const el = document.getElementById("cor-restantes");
  el.textContent = `${restantes}/${limite} consultas restantes`;
  el.classList.toggle("zero", restantes <= 0);
}

async function abrirCorretor() {
  document.getElementById("cor-busca-res").innerHTML = `<div class="busca-vazio">Digite um endereço e clique em Consultar.</div>`;
  document.getElementById("cor-busca").value = "";
  try {
    const cfg = await (await fetch("/api/corretor/config")).json();
    atualizarRestantes(cfg.restantes, cfg.limite);
  } catch {}
  await renderWatch();
}

async function consultarCorretor() {
  const q = document.getElementById("cor-busca").value.trim();
  const cont = document.getElementById("cor-busca-res");
  if (!q) { cont.innerHTML = `<div class="busca-vazio">Digite um endereço para consultar.</div>`; return; }
  cont.innerHTML = `<div class="busca-vazio">${icon("search", 13)} Consultando…</div>`;
  try {
    const r = await (await fetch("/api/corretor/consultar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) })).json();
    if (r.bloqueado) {
      atualizarRestantes(0, r.limite);
      cont.innerHTML = `<div class="busca-vazio" style="color:var(--apricot)">${icon("lock", 13)} Limite de consultas atingido (${r.limite}). Fale com a imobiliária para liberar mais.</div>`;
      return;
    }
    atualizarRestantes(r.restantes, r.limite);
    if (!r.resultados.length) { cont.innerHTML = `<div class="busca-vazio">Nenhum imóvel encontrado para “${esc(q)}”.</div>`; return; }
    cont.innerHTML = r.resultados.map((x) => {
      const s = seloNivel(x.nivel);
      return `<div class="busca-item"><span class="end">${x.endereco}</span><span class="busca-acoes"><span class="cart-badge ${s.cls}">${icon(s.ic, 13)} ${x.label}</span><button class="btn-acomp" data-end="${esc(x.endereco)}">${icon("bell", 13)} Acompanhar</button></span></div>`;
    }).join("");
    cont.querySelectorAll(".btn-acomp").forEach((b) => b.addEventListener("click", () => {
      const a = getWatch(); if (!a.includes(b.dataset.end)) { a.push(b.dataset.end); setWatch(a); }
      b.innerHTML = icon("check", 13) + " acompanhando"; b.disabled = true;
      renderWatch();
    }));
  } catch (err) { cont.innerHTML = `<div class="busca-vazio" style="color:var(--apricot)">Erro: ${err.message}</div>`; }
}

async function renderWatch() {
  const cont = document.getElementById("cor-watch");
  const lista = getWatch();
  if (!lista.length) { cont.innerHTML = `<div class="busca-vazio">Você ainda não acompanha nenhum imóvel. Use a busca acima e clique em “Acompanhar”.</div>`; return; }
  try {
    const r = await (await fetch("/api/corretor/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enderecos: lista }) })).json();
    cont.innerHTML = (r.itens || []).map((x) => {
      const s = seloNivel(x.nivel);
      return `<div class="cart-item"><div class="cart-left"><div class="end">${x.endereco}</div><div class="meta">monitorado na rede</div></div><span class="busca-acoes"><span class="cart-badge ${s.cls}">${icon(s.ic, 13)} ${x.label}</span><button class="btn-rem" data-end="${esc(x.endereco)}" title="parar de acompanhar">${icon("x", 13)}</button></span></div>`;
    }).join("");
    cont.querySelectorAll(".btn-rem").forEach((b) => b.addEventListener("click", () => { setWatch(getWatch().filter((x) => x !== b.dataset.end)); renderWatch(); }));
  } catch (err) { cont.innerHTML = `<div class="busca-vazio">Erro ao carregar: ${err.message}</div>`; }
}

// ---- tema (light/dark) ----
function aplicarTema(t) {
  document.documentElement.setAttribute("data-theme", t);
  const proximo = t === "dark" ? "claro" : "escuro";
  document.getElementById("theme-icon").innerHTML = icon(t === "dark" ? "sun" : "moon", 16);
  document.getElementById("theme-label").textContent = "Tema " + proximo;
  try { localStorage.setItem("tema", t); } catch {}
  atualizarTiles();
}
document.getElementById("theme-toggle").addEventListener("click", () => {
  const atual = document.documentElement.getAttribute("data-theme");
  aplicarTema(atual === "dark" ? "light" : "dark");
});
(function () {
  let salvo = "dark";
  try { salvo = localStorage.getItem("tema") || "dark"; } catch {}
  aplicarTema(salvo);
})();

// ---- navegação ----
function setActiveNav(id) {
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.target === id));
}
document.querySelectorAll(".nav-item").forEach((n) => {
  n.addEventListener("click", () => {
    const el = document.getElementById(n.dataset.target);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveNav(n.dataset.target);
  });
});

// ---- perspectiva (Rede / Imobiliária) ----
document.querySelectorAll(".persp-btn").forEach((b) => b.addEventListener("click", () => trocarPerspectiva(b.dataset.persp)));
document.getElementById("sel-imob").addEventListener("change", (e) => { PAINEL_NOME = e.target.value; renderPainel(); });
document.getElementById("imob-busca").addEventListener("input", renderBuscaDisp);
document.getElementById("cor-buscar").addEventListener("click", consultarCorretor);
document.getElementById("cor-busca").addEventListener("keydown", (e) => { if (e.key === "Enter") consultarCorretor(); });
document.getElementById("btn-salvar-limite").addEventListener("click", salvarLimiteCorretor);

init();
