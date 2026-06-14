// Carrega variáveis de um arquivo .env em desenvolvimento.
// Em produção (Render, Railway, etc.), as variáveis vêm do ambiente do host,
// então o .env não existe e simplesmente usamos o que já está no process.env.
// Importe este módulo ANTES de qualquer outro que leia process.env.
try {
  process.loadEnvFile(); // Node >= 20.12 / 21.7 — lê o .env da pasta atual
} catch {
  // sem arquivo .env: seguimos com as variáveis já presentes no ambiente
}
