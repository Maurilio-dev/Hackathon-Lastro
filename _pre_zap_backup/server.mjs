// ---------------------------------------------------------------------------
// Servidor do protótipo. Sem frameworks — só o http nativo do Node.
//   GET  /                  -> dashboard
//   GET  /api/imobiliarias  -> dados crus (em casa) + fingerprints (enviados)
//   POST /api/cruzar        -> roda o motor de identidade + IA e devolve grupos
// ---------------------------------------------------------------------------

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, extname } from "node:path";

import { IMOBILIARIAS, LISTINGS, REPUTACAO } from "./data.mjs";
import { fingerprintPublico } from "./fingerprint.mjs";
import { cruzarBases } from "./matching.mjs";
import { IA_ATIVA } from "./ia.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(data) });
  res.end(data);
}

async function servirEstatico(res, urlPath) {
  const rel = urlPath === "/" ? "/public/index.html" : "/public" + urlPath;
  const arquivo = join(__dirname, rel);
  if (!arquivo.startsWith(join(__dirname, "public"))) { res.writeHead(403); return res.end("403"); }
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

  if (req.method === "GET" && url.pathname === "/api/imobiliarias") {
    // Para cada imobiliária: cadastros completos (ficam em casa) + o que sai (fingerprint).
    const porImob = IMOBILIARIAS.map((nome) => {
      const listings = LISTINGS.filter((l) => l.imobiliaria === nome);
      return {
        nome,
        reputacao: REPUTACAO[nome] ?? null,
        imoveis: listings.map((l) => ({
          completo: {
            refInterna: l.refInterna, endereco: l.endereco, condominio: l.condominio,
            area: l.area, quartos: l.quartos, vagas: l.vagas, preco: l.preco,
            matricula: l.matricula, iptu: l.iptu,
            proprietario: l.proprietario, contatoCliente: l.contatoCliente, comissao: l.comissao,
            status: l.status, atualizadoEm: l.atualizadoEm,
          },
          fingerprint: fingerprintPublico(l),
        })),
      };
    });
    return json(res, 200, { iaAtiva: IA_ATIVA, imobiliarias: porImob });
  }

  if (req.method === "POST" && url.pathname === "/api/cruzar") {
    try {
      const resultado = await cruzarBases(LISTINGS, { usarIA: true });
      return json(res, 200, { iaAtiva: IA_ATIVA, ...resultado });
    } catch (err) {
      return json(res, 500, { erro: err?.message || "erro ao cruzar bases" });
    }
  }

  if (req.method === "GET") return servirEstatico(res, url.pathname);

  res.writeHead(405); res.end("405");
});

server.listen(PORT, () => {
  console.log(`\n  Base de imóveis compartilhada — protótipo`);
  console.log(`  ▸ http://localhost:${PORT}`);
  console.log(`  ▸ IA (Claude) ${IA_ATIVA ? "ATIVA ✓" : "inativa (defina ANTHROPIC_API_KEY p/ ativar)"}\n`);
});
