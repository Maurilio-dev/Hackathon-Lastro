// ---------------------------------------------------------------------------
// Reputação DINÂMICA das imobiliárias (0–1).
//
// Começa de um valor-base (data.mjs) e é ajustada conforme as confirmações:
// quem informa o status certo sobe; quem é contestado/erra desce. Essa
// reputação realimenta a resolução de conflitos (matching.mjs) — fechando o
// loop de incentivo à honestidade.
// ---------------------------------------------------------------------------

import { REPUTACAO as BASE } from "./data.mjs";

const ajustes = new Map(); // nome -> delta acumulado

export function getReputacao(nome) {
  const base = BASE[nome] ?? 0.7;
  const aj = ajustes.get(nome) || 0;
  return Math.max(0.05, Math.min(0.99, Number((base + aj).toFixed(3))));
}

export function ajustarReputacao(nome, delta) {
  ajustes.set(nome, (ajustes.get(nome) || 0) + delta);
  return getReputacao(nome);
}

export function resetReputacao() {
  ajustes.clear();
}
