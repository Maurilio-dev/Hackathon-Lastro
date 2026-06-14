const CORES = ["#4f8cff", "#34d399", "#f6b73c"]; // uma cor por imobiliária
const fmtBRL = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const stClass = (s) => "tag st-" + s.replace(/\s/g, "-");

let DADOS = null;

async function init() {
  const r = await fetch("/api/imobiliarias");
  DADOS = await r.json();

  const badge = document.getElementById("ia-badge");
  if (DADOS.iaAtiva) { badge.textContent = "IA: Claude ATIVA ✓"; badge.className = "badge badge-on"; }
  else { badge.textContent = "IA: inativa (modo fallback)"; badge.className = "badge badge-off"; }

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
    col.innerHTML = `<h3><span class="dot" style="background:${CORES[i]}"></span>${imob.nome}</h3>`;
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
    <div class="linha sensivel">🔒 ${c.proprietario} · ${c.contatoCliente} · comissão ${c.comissao}</div>
    <div style="margin-top:8px"><span class="${stClass(c.status)}">${c.status}</span> <span class="data" style="color:var(--muted);font-size:.74rem">atual. ${c.atualizadoEm}</span></div>`;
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
    <div class="lock" style="margin-top:6px">✓ sem proprietário, cliente, comissão ou preço</div>`;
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
    status.textContent = "Pronto ✓";
  } catch (e) {
    status.textContent = "Erro: " + e.message;
  } finally {
    btn.disabled = false;
  }
});

function renderResultado(res) {
  document.getElementById("resultado").hidden = false;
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

  document.getElementById("resultado").scrollIntoView({ behavior: "smooth", block: "start" });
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
    alerta = `<div class="alerta"><span class="ic">⚠️</span><div><b>Conflito detectado!</b> ${textoVend} As imobiliárias com dado desatualizado serão notificadas.</div></div>`;
  }

  const membros = c.itens.map((it) => `
    <div class="membro">
      <div class="left"><span class="${stClass(it.status)}">${it.status}</span> <span>${it.imobiliaria}</span> <span class="data">(${it.refInterna})</span></div>
      <span class="data">atual. ${it.atualizadoEm}</span>
    </div>`).join("");

  const sugestao = c.compartilhado
    ? `<div class="sugestao">Status sugerido pela rede (cadastro mais recente, de ${c.fonteStatus.imobiliaria} em ${c.fonteStatus.atualizadoEm}): <b>${c.statusSugerido}</b></div>`
    : "";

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
  el.innerHTML = `
    <div class="head">
      <span class="metodo ${metodoClass}">${d.metodo}</span>
      <span>${d.imobA} (${d.a}) × ${d.imobB} (${d.b})</span>
      <span class="${d.match ? "match-sim" : "match-nao"}">${d.match ? "✓ mesmo imóvel" : "✗ imóveis distintos"}</span>
      <span class="data">score ${d.score}${conf}</span>
    </div>
    <div class="just">${d.justificativa}</div>
    ${d.sinais && d.sinais.length ? `<div class="sinais">sinais: ${d.sinais.join(" · ")}</div>` : ""}`;
  return el;
}

init();
