// ---------------------------------------------------------------------------
// Juiz de IA: nos casos ambíguos (score na banda intermediária), o Claude
// decide se dois anúncios descrevem o MESMO imóvel físico.
//
// Recebe apenas o "sinal compartilhável" (endereço normalizado, área, quartos,
// condomínio, sobreposição de fotos) — nunca proprietário, cliente ou comissão.
//
// Se não houver ANTHROPIC_API_KEY, cai num fallback determinístico para a demo
// nunca quebrar (e o painel deixa isso explícito).
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";

const TEM_CHAVE = !!process.env.ANTHROPIC_API_KEY;
const client = TEM_CHAVE ? new Anthropic() : null;

const SCHEMA = {
  type: "object",
  properties: {
    mesmo_imovel: { type: "boolean" },
    confianca: { type: "number" },
    justificativa: { type: "string" },
  },
  required: ["mesmo_imovel", "confianca", "justificativa"],
  additionalProperties: false,
};

function descrever(fp) {
  return [
    `Tipo: ${fp.propertyType}`,
    `Endereço: ${fp.enderecoNorm}`,
    `Bairro: ${fp.bairro}`,
    `Área: ${fp.livingArea} m²`,
    `Quartos: ${fp.bedrooms} | Suítes: ${fp.suites} | Banheiros: ${fp.bathrooms} | Vagas: ${fp.garage}`,
    `Iptu (R$/ano): ${fp.iptu} | Condomínio (R$/mês): ${fp.condoFee}`,
    `Condomínio (nome): ${fp.condominioNorm || "(não informado)"}`,
    `Tem nº de unidade/complemento: ${fp.temComplemento ? "sim" : "não"}`,
  ].join("\n");
}

export async function julgarComIA(fpA, fpB, { usarIA = true, simFotos = 0 } = {}) {
  if (!usarIA || !TEM_CHAVE) {
    // Fallback: sem IA, usa fotos + área como desempate.
    const match = simFotos >= 0.5;
    return {
      metodo: "regras (fallback sem IA)",
      match,
      confianca: match ? 0.7 : 0.4,
      justificativa: match
        ? "Sem IA disponível: alta sobreposição de fotos sugere o mesmo imóvel."
        : "Sem IA disponível: sinais ambíguos insuficientes para fundir.",
    };
  }

  const prompt = `Você é um especialista em identificação de imóveis. Avalie se os DOIS anúncios abaixo, de imobiliárias diferentes, descrevem o MESMO imóvel físico (mesma unidade, mesmo apartamento/casa) — e não apenas imóveis parecidos ou no mesmo prédio.

Considere variações comuns de cadastro: abreviações de endereço, área arredondada (alguns m² de diferença é normal), nomes de condomínio escritos de formas diferentes. Mas unidades diferentes no mesmo endereço são imóveis DISTINTOS.

ANÚNCIO A:
${descrever(fpA)}
Sobreposição de fotos com o anúncio B: ${Math.round(simFotos * 100)}%

ANÚNCIO B:
${descrever(fpB)}

Responda em JSON: mesmo_imovel (boolean), confianca (0 a 1), justificativa (uma frase curta, em português).`;

  try {
    const resp = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 1024,
      output_config: { format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    });
    const texto = resp.content.find((b) => b.type === "text")?.text ?? "{}";
    const out = JSON.parse(texto);
    return {
      metodo: "IA",
      match: !!out.mesmo_imovel,
      confianca: typeof out.confianca === "number" ? Number(out.confianca.toFixed(2)) : null,
      justificativa: out.justificativa || "(sem justificativa)",
    };
  } catch (err) {
    return {
      metodo: "IA (erro, usou fallback)",
      match: simFotos >= 0.5,
      confianca: null,
      justificativa: "Falha ao consultar a IA: " + (err?.message || "erro desconhecido"),
    };
  }
}

// ---------------------------------------------------------------------------
// Interpreta a resposta em LINGUAGEM NATURAL do corretor a uma verificação
// ("vendi semana passada", "tá disponível sim") -> vendido | disponivel | incerto.
// ---------------------------------------------------------------------------
const SCHEMA_RESP = {
  type: "object",
  properties: {
    decisao: { type: "string", enum: ["vendido", "disponivel", "incerto"] },
    confianca: { type: "number" },
    justificativa: { type: "string" },
  },
  required: ["decisao", "justificativa"],
  additionalProperties: false,
};

function fallbackResposta(texto) {
  const t = (texto || "").toLowerCase();
  if (/(vend|alug|fech|sa[ií]u|negoci|n[aã]o\s+est|n[aã]o\s+dispon|indispon)/.test(t))
    return { decisao: "vendido", confianca: 0.6, justificativa: "(sem IA) termos indicam que saiu do mercado", viaIA: false };
  if (/(dispon|ainda|sim|continua|ativo|\bok\b)/.test(t))
    return { decisao: "disponivel", confianca: 0.6, justificativa: "(sem IA) termos indicam disponível", viaIA: false };
  return { decisao: "incerto", confianca: 0.3, justificativa: "(sem IA) não reconheci a resposta", viaIA: false };
}

export async function interpretarResposta(texto, endereco) {
  if (!TEM_CHAVE) return fallbackResposta(texto);
  const prompt = `Um corretor respondeu a uma confirmação sobre o imóvel "${endereco}". Pergunta: o imóvel foi vendido/alugado, ou ainda está disponível?\n\nResposta do corretor (linguagem natural): "${texto}"\n\nClassifique a intenção em:\n- "vendido": saiu do mercado (vendido, alugado, fechado, em escritura, não está mais disponível)\n- "disponivel": continua à venda/disponível\n- "incerto": não dá para determinar com segurança\n\nResponda em JSON: decisao, confianca (0 a 1), justificativa (uma frase curta em português).`;
  try {
    const resp = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 512,
      output_config: { format: { type: "json_schema", schema: SCHEMA_RESP } },
      messages: [{ role: "user", content: prompt }],
    });
    const out = JSON.parse(resp.content.find((b) => b.type === "text")?.text ?? "{}");
    return {
      decisao: out.decisao || "incerto",
      confianca: typeof out.confianca === "number" ? Number(out.confianca.toFixed(2)) : null,
      justificativa: out.justificativa || "",
      viaIA: true,
    };
  } catch (e) {
    return fallbackResposta(texto);
  }
}

export const IA_ATIVA = TEM_CHAVE;
