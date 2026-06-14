// ---------------------------------------------------------------------------
// Motor de identidade do imóvel (entity resolution / record linkage).
//
// Pipeline:
//   1. construir fingerprints (sinal mínimo)
//   2. blocking: só comparar imóveis do mesmo CEP (evita O(n²) e protege dados)
//   3. score por regras: matrícula/IPTU (forte), endereço, área, fotos, condomínio
//   4. banda ambígua -> juiz de IA (Claude) decide "mesmo imóvel?"
//   5. union-find -> agrupa em um ID único (IMV-xxxx)
//   6. detecta conflitos de status dentro de cada grupo
// ---------------------------------------------------------------------------

import { construirFingerprint } from "./fingerprint.mjs";
import { julgarComIA } from "./ia.mjs";
import { REPUTACAO } from "./data.mjs";

// Quão "forte" é cada afirmação de status. VENDIDO raramente é marcado por
// acidente — é uma mudança ativa, então pesa mais que DISPONÍVEL (que muitas
// vezes é só o cadastro velho que ninguém mexeu).
const FORCA_STATUS = { "VENDIDO": 1.6, "EM_NEGOCIAÇÃO": 1.2, "DISPONÍVEL": 1.0 };

function diasEntre(a, b) {
  return Math.abs((new Date(a) - new Date(b)) / 86400000);
}

// Decide o status "verdadeiro" de um grupo ponderando 3 fatores por anúncio:
// reputação da imobiliária × ter matrícula × recência da atualização — e depois
// dando mais peso a afirmações fortes (VENDIDO). Devolve a fonte vencedora e o
// porquê, para o painel mostrar de forma transparente.
function resolverStatus(itens, fpsPorRef) {
  const dataMaisRecente = [...itens].map((i) => i.atualizadoEm).sort().at(-1);

  const candidatos = itens.map((it) => {
    const fp = fpsPorRef[it.refInterna];
    const reputacao = REPUTACAO[it.imobiliaria] ?? 0.7;
    const temMatricula = !!fp.matriculaHash;
    const fatorMatricula = temMatricula ? 1.25 : 1.0;
    const fatorRecencia = Math.max(0.5, 1 - diasEntre(dataMaisRecente, it.atualizadoEm) / 180);
    const peso = reputacao * fatorMatricula * fatorRecencia;
    return { ...it, reputacao, temMatricula, peso: Number(peso.toFixed(3)) };
  });

  // Voto ponderado por status (peso da fonte × força do status).
  const votos = {};
  for (const c of candidatos) {
    votos[c.status] = (votos[c.status] || 0) + c.peso * (FORCA_STATUS[c.status] || 1);
  }
  const statusSugerido = Object.entries(votos).sort((a, b) => b[1] - a[1])[0][0];
  const fonte = candidatos
    .filter((c) => c.status === statusSugerido)
    .sort((a, b) => b.peso - a.peso)[0];

  const motivos = [];
  if ((FORCA_STATUS[statusSugerido] || 1) > 1) motivos.push(`"${statusSugerido}" é uma afirmação forte (raramente acidental)`);
  motivos.push(`fonte de maior confiança: ${fonte.imobiliaria} (reputação ${Math.round(fonte.reputacao * 100)}%)`);
  if (fonte.temMatricula) motivos.push("possui matrícula");
  motivos.push(`atualizado em ${fonte.atualizadoEm}`);

  return {
    statusSugerido,
    fonte,
    candidatos: candidatos.sort((a, b) => b.peso - a.peso),
    explicacao: motivos.join(" · "),
  };
}

// ---- similaridades auxiliares ---------------------------------------------

function jaccard(a, b) {
  const sa = new Set(a), sb = new Set(b);
  if (sa.size === 0 && sb.size === 0) return 0;
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  return inter / (sa.size + sb.size - inter);
}

function tokensIguais(a, b) {
  if (!a && !b) return 0;
  return jaccard(a.split(" ").filter(Boolean), b.split(" ").filter(Boolean));
}

function areaProxima(a, b) {
  if (!a || !b) return false;
  return Math.abs(a - b) / Math.max(a, b) <= 0.05; // tolerância de 5%
}

// ---- score entre dois fingerprints ----------------------------------------
// Retorna { score, sinais[], conflitoUnidade }
function pontuar(fpA, fpB) {
  const sinais = [];
  let score = 0;

  // Matrícula: prova quase definitiva.
  if (fpA.matriculaHash && fpB.matriculaHash) {
    if (fpA.matriculaHash === fpB.matriculaHash) {
      score += 0.65; sinais.push("matrícula idêntica (hash)");
    } else {
      score -= 0.6; sinais.push("matrículas diferentes");
    }
  }
  // IPTU: muito forte.
  if (fpA.iptuHash && fpB.iptuHash) {
    if (fpA.iptuHash === fpB.iptuHash) { score += 0.4; sinais.push("IPTU idêntico (hash)"); }
    else { score -= 0.4; sinais.push("IPTU diferente"); }
  }

  // Endereço (CEP+número garantidos iguais pelo blocking; aqui o nº reforça).
  if (fpA.numero === fpB.numero) { score += 0.15; sinais.push("mesmo número"); }

  // Unidade (complemento canônico).
  let conflitoUnidade = false;
  if (fpA.temComplemento && fpB.temComplemento) {
    if (fpA.complementoCanon === fpB.complementoCanon) {
      score += 0.2; sinais.push("mesma unidade/complemento");
    } else {
      conflitoUnidade = true; sinais.push("unidades diferentes (mesmo prédio)");
    }
  }

  // Atributos físicos.
  if (areaProxima(fpA.area, fpB.area)) { score += 0.15; sinais.push("área compatível (±5%)"); }
  if (fpA.quartos === fpB.quartos) { score += 0.05; }
  if (fpA.vagas === fpB.vagas) { score += 0.05; }

  // Condomínio (texto fuzzy).
  const simCond = tokensIguais(fpA.condominioNorm, fpB.condominioNorm);
  if (simCond > 0) { score += 0.15 * simCond; if (simCond >= 0.5) sinais.push("condomínio semelhante"); }

  // Fotos (proxy de embeddings).
  const simFotos = jaccard(fpA.fotos, fpB.fotos);
  if (simFotos > 0) { score += 0.25 * simFotos; sinais.push(`fotos em comum (${Math.round(simFotos * 100)}%)`); }

  return { score: Math.max(0, Math.min(1, score)), sinais, conflitoUnidade, simFotos };
}

// ---- union-find ------------------------------------------------------------
function criarUF(n) {
  const pai = Array.from({ length: n }, (_, i) => i);
  const achar = (x) => { while (pai[x] !== x) { pai[x] = pai[pai[x]]; x = pai[x]; } return x; };
  const unir = (a, b) => { pai[achar(a)] = achar(b); };
  return { achar, unir };
}

// Gera um ID estável e curto a partir dos membros do grupo.
function idImovel(refs, hash) {
  const base = [...refs].sort().join(",");
  return "IMV-" + hash(base).slice(0, 6).toUpperCase();
}

const LIMIAR_AUTO = 0.85; // >= : mesmo imóvel automaticamente
const LIMIAR_IA = 0.55; // entre IA e AUTO: chama o juiz de IA; abaixo: separados

// ---- pipeline principal ----------------------------------------------------
export async function cruzarBases(listings, { usarIA = true } = {}) {
  const { hash } = await import("./fingerprint.mjs");
  const fps = listings.map(construirFingerprint);
  const n = fps.length;

  // 1. Blocking por CEP.
  const blocos = new Map();
  fps.forEach((fp, i) => {
    if (!blocos.has(fp.cep)) blocos.set(fp.cep, []);
    blocos.get(fp.cep).push(i);
  });

  // 2. Avaliar pares dentro de cada bloco.
  const uf = criarUF(n);
  const decisoes = [];

  for (const indices of blocos.values()) {
    for (let a = 0; a < indices.length; a++) {
      for (let b = a + 1; b < indices.length; b++) {
        const i = indices[a], j = indices[b];
        const { score, sinais, conflitoUnidade, simFotos } = pontuar(fps[i], fps[j]);

        const par = {
          a: fps[i].refInterna, b: fps[j].refInterna,
          imobA: fps[i].imobiliaria, imobB: fps[j].imobiliaria,
          score: Number(score.toFixed(2)), sinais,
        };

        // Unidades diferentes no mesmo prédio => nunca é o mesmo imóvel.
        if (conflitoUnidade && !(fps[i].matriculaHash && fps[i].matriculaHash === fps[j].matriculaHash)) {
          par.metodo = "regras"; par.match = false;
          par.justificativa = "Mesmo endereço, mas unidades/complementos diferentes — imóveis distintos.";
          decisoes.push(par);
          continue;
        }

        if (score >= LIMIAR_AUTO) {
          par.metodo = "regras"; par.match = true;
          par.justificativa = "Score alto por sinais fortes (matrícula/endereço/fotos).";
          uf.unir(i, j);
        } else if (score >= LIMIAR_IA) {
          // 3. Banda ambígua -> juiz de IA.
          const veredito = await julgarComIA(fps[i], fps[j], { usarIA, simFotos });
          par.metodo = veredito.metodo; par.match = veredito.match;
          par.confiancaIA = veredito.confianca;
          par.justificativa = veredito.justificativa;
          if (veredito.match) uf.unir(i, j);
        } else {
          par.metodo = "regras"; par.match = false;
          par.justificativa = "Sinais insuficientes — imóveis tratados como distintos.";
        }
        decisoes.push(par);
      }
    }
  }

  // 4. Montar clusters (grupos) a partir do union-find.
  const grupos = new Map();
  for (let i = 0; i < n; i++) {
    const r = uf.achar(i);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(i);
  }

  const fpsPorRef = Object.fromEntries(fps.map((f) => [f.refInterna, f]));
  const clusters = [];
  for (const membros of grupos.values()) {
    const refs = membros.map((i) => fps[i].refInterna);
    const imovelId = idImovel(refs, hash);
    const itens = membros.map((i) => ({
      imobiliaria: fps[i].imobiliaria,
      refInterna: fps[i].refInterna,
      enderecoNorm: fps[i].enderecoNorm,
      status: fps[i].status,
      atualizadoEm: fps[i].atualizadoEm,
    }));

    // 5. Conflito de status: a mesma identidade tem status divergentes?
    const statuses = [...new Set(itens.map((x) => x.status))];
    const conflito = membros.length > 1 && statuses.length > 1;

    // Resolução inteligente: reputação × matrícula × recência × força do status.
    const resolucao = resolverStatus(itens, fpsPorRef);

    clusters.push({
      imovelId,
      compartilhado: membros.length > 1,
      itens,
      statuses,
      conflito,
      statusSugerido: resolucao.statusSugerido,
      fonteStatus: resolucao.fonte,
      resolucao,
    });
  }

  // Ordena: conflitos primeiro, depois compartilhados, depois únicos.
  clusters.sort((a, b) =>
    (b.conflito - a.conflito) || (b.compartilhado - a.compartilhado) || a.imovelId.localeCompare(b.imovelId));

  return {
    clusters,
    decisoes,
    resumo: {
      totalAnuncios: n,
      imoveisUnicos: clusters.length,
      compartilhados: clusters.filter((c) => c.compartilhado).length,
      conflitos: clusters.filter((c) => c.conflito).length,
      decisoesIA: decisoes.filter((d) => d.metodo === "IA").length,
    },
  };
}
