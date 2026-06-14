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
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .962 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.582a.5.5 0 0 1 0 .962L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.962 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
};
function icon(name, size = 16) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
}

let DADOS = null;

async function init() {
  const r = await fetch("/api/imobiliarias");
  DADOS = await r.json();

  const badge = document.getElementById("ia-badge");
  if (DADOS.iaAtiva) { badge.innerHTML = icon("sparkles") + " IA: Claude ATIVA"; badge.className = "hero-badge badge-on"; }
  else { badge.innerHTML = icon("sparkles") + " IA: inativa (fallback)"; badge.className = "hero-badge badge-off"; }

  renderColunas(false);
  document.getElementById("toggle-fp").addEventListener("change", (e) => {
    renderColunas(e.target.checked);
    document.getElementById("hint-modo").innerHTML = e.target.checked
      ? "Mostrando o <b>sinal mínimo</b> que sai de casa: hashes irreversíveis + status. Proprietário, cliente, comissão e preço <b>nunca</b> são enviados."
      : "Mostrando o <b>cadastro completo</b> — tudo isto fica na imobiliária. Ligue o botão acima para ver que só a impressão digital (hash) + status saem de casa.";
  });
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
    <div class="ref">${c.refInterna}</div>
    <div class="end">${c.endereco}</div>
    <div class="linha">${c.condominio || "—"} · ${c.area} m² · ${c.quartos}q · ${c.vagas} vaga(s)</div>
    <div class="linha">${fmtBRL(c.preco)} · matrícula ${c.matricula || "—"}</div>
    <div class="linha sensivel">${icon("lock", 13)} ${c.proprietario} · ${c.contatoCliente} · comissão ${c.comissao}</div>
    <div style="margin-top:8px"><span class="${stClass(c.status)}">${c.status}</span> <span class="data" style="color:var(--text-dim);font-size:.74rem">atual. ${c.atualizadoEm}</span></div>`;
  return d;
}

function cardFingerprint(f) {
  const d = document.createElement("div");
  d.className = "card";
  d.innerHTML = `
    <div class="ref">${f.refInterna}</div>
    <div class="kv">endereço&nbsp;→ <b>${f.enderecoHash}</b></div>
    <div class="kv">matrícula → <b>${f.matriculaHash || "(não enviada)"}</b></div>
    <div class="kv">IPTU&nbsp;&nbsp;&nbsp;&nbsp;→ <b>${f.iptuHash || "(não enviado)"}</b></div>
    <div class="linha" style="margin-top:6px">${f.area} m² · ${f.quartos}q · ${f.vagas} vaga(s)</div>
    <div class="kv">fotos: ${f.fotosTokens.join(" · ")}</div>
    <div style="margin-top:8px"><span class="${stClass(f.status)}">${f.status}</span></div>
    <div class="lock" style="margin-top:6px">${icon("check", 13)} sem proprietário, cliente, comissão ou preço</div>`;
  return d;
}

document.getElementById("btn-cruzar").addEventListener("click", async () => {
  const btn = document.getElementById("btn-cruzar");
  const status = document.getElementById("status-cruzar");
  btn.disabled = true;
  status.textContent = DADOS.iaAtiva
    ? "Gerando impressões digitais, agrupando e consultando a IA nos casos ambíguos…"
    : "Gerando impressões digitais e agrupando (IA inativa: usando fallback determinístico)…";

  try {
    const r = await fetch("/api/cruzar", { method: "POST" });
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

function renderResultado(res) {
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

  setActiveNav("sec-result");
  document.getElementById("sec-result").scrollIntoView({ behavior: "smooth", block: "start" });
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
      `<span class="pesoitem"><span class="${stClass(p.status)}">${p.status}</span> ${p.imobiliaria} · ${icon("star", 12)}${Math.round(p.reputacao * 100)}%${p.temMatricula ? " · " + icon("key", 12) + "matrícula" : ""} · peso <b>${p.peso}</b></span>`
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

// ---- tema (light/dark) ----
function aplicarTema(t) {
  document.documentElement.setAttribute("data-theme", t);
  const proximo = t === "dark" ? "claro" : "escuro";
  document.getElementById("theme-icon").innerHTML = icon(t === "dark" ? "sun" : "moon", 16);
  document.getElementById("theme-label").textContent = "Tema " + proximo;
  try { localStorage.setItem("tema", t); } catch {}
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

init();
