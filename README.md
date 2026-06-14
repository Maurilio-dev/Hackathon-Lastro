# Base de Imóveis Compartilhada — Protótipo (Hackathon Lastro)

Resolve o gargalo da **visita furada**: o cliente se interessa por um imóvel, marca visita
e descobre que já foi vendido. A solução é uma **camada inteligente** que fica por cima das
imobiliárias, mantém uma **identidade única por imóvel** e um **status de disponibilidade em
tempo real** — sem que nenhuma imobiliária precise expor dados sensíveis.

Não é um portal/vitrine (estilo ZAP). É infraestrutura **B2B**: o "encanamento" que sincroniza
o status entre imobiliárias parceiras.

> **Fonte de dados: feed VRSync do Grupo Zap.** Os imóveis são modelados nos campos que o
> XML do Grupo Zap (ZAP/VivaReal/OLX) realmente entrega — que **não inclui matrícula nem
> inscrição de IPTU**. Por isso o dedup usa só: geolocalização, endereço, área, cômodos,
> `Iptu` (R$) + condomínio (R$) e fotos. Ref: https://developers.grupozap.com/feeds/vrsync/elements/details.html

## O que a demo mostra

1. **3 imobiliárias** cadastram seus imóveis, cada uma do seu jeito (endereço abreviado, área
   arredondada, condomínio com nome diferente) — e às vezes com **status divergente**.
2. Um botão revela o **sinal mínimo** que cada uma compartilha: **hash do endereço**, **geocélula**
   (lat/long arredondados), atributos, `Iptu`+condomínio e status. Proprietário, cliente, comissão,
   preço e **matrícula** (que existe no CRM mas nem entra no feed) **nunca saem de casa**.
3. Ao **cruzar as bases**, o sistema:
   - gera as impressões digitais e agrupa por região (*blocking* por CEP);
   - pontua cada par por regras (geolocalização, endereço, área, cômodos, `Iptu`+condomínio, fotos);
   - nos casos **ambíguos**, um **agente de IA (Claude)** decide se é o mesmo imóvel;
   - atribui um **ID único** por imóvel físico (`IMV-XXXXXX`);
   - **detecta conflitos de status** e resolve por reputação × completude × recência × força do status.

Destaques de precisão: o **apto 52 e o apto 53 do mesmo prédio** (mesma geolocalização!) não são
fundidos — quem separa é o complemento; a venda do **studio** é detectada por **`Iptu` + condomínio
idênticos + fotos**, mesmo sem matrícula e com "Rua Augusta" vs "Av. Augusta".

## Como rodar

```bash
npm install
npm start
# abra http://localhost:3000
```

### Ativar a IA (Claude)

O motor funciona **sem chave** (cai num fallback determinístico — o painel avisa). Para usar o
Claude de verdade nos casos ambíguos, defina a variável de ambiente antes de subir:

```powershell
$env:ANTHROPIC_API_KEY = "sua-chave"
npm start
```

Modelo usado: `claude-opus-4-8`, com saída estruturada (JSON schema) para o veredito match/no-match.

## Importar XML real (feed VRSync do Grupo Zap)

No dashboard, em **"Importar XML (Grupo Zap)"**, você sobe um ou mais arquivos `.xml`
(formato VRSync). Cada arquivo é tratado como uma imobiliária (o nome vem do arquivo).
O sistema parseia, mostra as bases e aplica o mesmo dedup/IA dos dados de exemplo.

Para testar agora, há feeds prontos em **`exemplos-xml/`** (gerados por
`node gerar-exemplos-xml.mjs`). Importe os 3 e clique em "Cruzar bases".

Notas sobre o VRSync: o feed não traz matrícula nem status de venda. O status, quando
existe, vem de um `<Status>` (campo da camada de integração/CRM); sem ele, assume-se
DISPONÍVEL. As fotos viram tokens pelo nome do arquivo da URL — para casar fotos entre
imobiliárias diferentes na vida real, o passo seguinte é *embedding* de imagem.

### Ingestão automática (por URL) — modo "Automático"

Em vez de subir arquivos na mão, o servidor pode **buscar os feeds sozinho por URL**, num
intervalo — do mesmo jeito que os portais já leem o XML das imobiliárias. As fontes ficam
em **`feeds.json`** (`{ nome, url }` + `intervaloSegundos` + `usarIAautomatico`). No
dashboard, o modo **"Automático (URLs)"** mostra as fontes, a última atualização e o
resultado já cruzado, e atualiza sozinho. Endpoints: `GET /api/estado`,
`POST /api/atualizar-agora`. Os exemplos são servidos em `/exemplos/<arquivo>.xml` para
testar localmente; para dados reais, troque as URLs em `feeds.json` pelas URLs públicas de
XML dos CRMs (ex.: a "URL de integração" do Jetimob/ImobiBrasil). O refresh agendado roda
sem IA por padrão (barato); o botão "Atualizar agora" e a primeira carga usam a IA.

### Detecção proativa de venda + alertas (agente)

Como o servidor busca os feeds periodicamente, ele **compara uma busca com a anterior**: um
imóvel que **some do feed de uma imobiliária** mas continua anunciado por outra (mesmo imóvel,
checado por regras) = **provável venda** — o sinal mais confiável no VRSync (lá, "vendido" =
sair do feed), sem precisar de campo de status. O **Passo 4 (Alertas)** mostra esses casos +
os conflitos de status, cada um com a **mensagem de WhatsApp** que o agente enviaria ao
corretor para confirmar (com botão de copiar). Para demonstrar, o modo automático tem
**"Simular venda"** (remove um anúncio compartilhado de um feed) e **"Resetar"**. Endpoints:
`POST /api/simular-venda`, `POST /api/resetar-simulacao`.

### Confirmação humana + reputação dinâmica

"Sumiu do feed" é um indício, não prova (pode ser pausa, troca de mandato ou erro). Então a
provável venda vira uma **verificação "a confirmar"** com **nível de confiança** (alta quando a
imobiliária marcou VENDIDO e sumiu, ou quando há corroboração; baixa quando só 1 removeu). O
corretor que ainda anuncia responde **"Confirmar venda"** ou **"Ainda disponível"**
(`POST /api/verificar`), e isso ajusta a **reputação** (`reputacao.mjs`, dinâmica): quem sinaliza/
confirma certo sobe, quem é contestado desce — e essa reputação realimenta a resolução de
conflitos. Nunca se marca vendido automaticamente: o agente propõe, o humano decide.

## Resposta em linguagem natural (o agente fecha o ciclo)

Além dos botões, o corretor pode **responder por texto** ("pode tirar, vendi semana passada")
e o **Claude interpreta** (`interpretarResposta` em `ia.mjs`) classificando em
vendido / disponível / incerto — e o status é resolvido automaticamente, com a reputação
ajustada. Se a IA ficar **incerta**, ela diz e pede pra reformular. Endpoint:
`POST /api/verificar-texto` (com fallback por palavras-chave sem chave de API).

## Conectar um CRM (onboarding por URL)

No painel **"Automático (URLs)"**, em **"Conectar um CRM"**, a imobiliária cola a **URL do feed
XML** dela; o sistema **valida** (busca + parseia + mostra prévia: nº de imóveis + amostra) e,
ao confirmar, **adiciona ao `feeds.json`** e cruza na hora. Para testar há um 4º feed de exemplo
fora da configuração: `http://localhost:3000/exemplos/delta-imoveis.xml`. Endpoints:
`POST /api/validar-feed`, `POST /api/adicionar-feed`.

## Papéis e confidencialidade (Rede / Imobiliária / Corretor)

O seletor de perspectiva tem três papéis com **acessos diferentes** — controle de acesso que
protege os exclusivos:
- **Rede (operador)**: visão completa (demo/admin).
- **Imobiliária (gestor)**: a carteira **dela** + status de rede; nunca os exclusivos de outras.
- **Corretor (parceiro)** — acesso **restrito**: faz **consulta pontual de disponibilidade** por
  endereço (vê só "disponível / provável venda / vendido", **sem revelar de quem é o imóvel, se é
  exclusivo, dono ou comissão**) e **acompanha** imóveis específicos para receber alerta de provável
  venda só desses. **Não navega carteira nem exclusivos** — impedindo que um corretor "passe" os
  exclusivos de uma imobiliária para outra. A watchlist do corretor fica no navegador (localStorage).
  **O corretor nunca recebe os dados da rede no navegador**: as consultas passam por endpoints
  sanitizados (`/api/corretor/consultar`, `/status`) que devolvem só o status, sem identidade.

  **Limite anti-varredura:** a imobiliária define quantas consultas o corretor pode fazer
  (painel da Imobiliária → "Acesso dos corretores parceiros" → `POST /api/corretor/limite`).
  Cada consulta consome 1 (enforçado no servidor); ao zerar, o corretor é bloqueado e orientado a
  falar com a imobiliária. O painel do corretor mostra "X/N consultas restantes".

Princípio de fundo: a rede só revela um imóvel a quem **já o tem** (sobreposição) ou a quem faz uma
**consulta pontual**; nunca publica a lista de exclusivos de uma imobiliária.

## Painel da Imobiliária (perspectiva do cliente)

Na sidebar, o seletor **Rede / Imobiliária** alterna entre a visão de operador (todas as
bases) e a **experiência do cliente** — uma imobiliária logada vê só o que importa pra ela:
- **KPIs da carteira**: nº de imóveis, exclusivos, em comum na rede, em conflito, ações pendentes;
- **Ações pendentes**: as confirmações direcionadas a ela (provável venda → "Sim, foi vendido" /
  "Não, ainda disponível"), ligadas ao imóvel certo via `aindaAnunciadoRefs`;
- **Consultar disponibilidade**: busca por endereço para o corretor checar, antes da visita, se o
  imóvel ainda está disponível na rede (ou "cuidado: vendido/conflito");
- **Minha carteira**: cada imóvel com selo de status na rede (exclusivo / em comum / conflito / provável venda);
- **Valor gerado**: visitas furadas evitadas, imóveis monitorados, parceiros na rede;
- **O que você compartilha**: o sinal mínimo (com um hash real da carteira) × o que fica só no CRM.

Tudo é uma projeção do estado da rede filtrada para a imobiliária escolhida (seletor "Ver como").

## Mapa interativo

No **Passo 3 (Resultado)**, o alternador **Lista / Mapa** plota cada imóvel pela
geolocalização (Leaflet + tiles do OpenStreetMap/CARTO, sem chave de API), colorido por
estado: **conflito** (laranja), **em comum/2+ imobiliárias** (roxo), **único** (verde). Os
tiles acompanham o tema light/dark. Requer internet (biblioteca + tiles).

## Arquitetura

```
data.mjs           imóveis de exemplo (modelados nos campos do feed VRSync)
parser-vrsync.mjs  lê XML VRSync (fast-xml-parser) -> modelo interno de listing
fingerprint.mjs    "sinal mínimo": normalização + hash (sha256 + sal) — a impressão digital
matching.mjs       blocking -> score por regras -> juiz de IA -> union-find (IDs) -> conflitos
ia.mjs             juiz Claude (com fallback sem chave)
server.mjs         servidor HTTP nativo do Node + API (/api/imobiliarias, /api/importar, /api/cruzar)
public/            dashboard (HTML/CSS/JS puro)
exemplos-xml/      feeds VRSync de exemplo para testar a importação
gerar-exemplos-xml.mjs   gera os feeds de exemplo a partir de data.mjs
```

## Privacidade (o que vale destacar no pitch)

A imobiliária compartilha só `hash(CEP+número+complemento)`, a **geocélula** (lat/long arredondados),
atributos do feed (área, cômodos, `Iptu`/condomínio em R$) e o status — nunca o cliente, o
proprietário, a comissão ou a matrícula. Dois imóveis batem por similaridade desses sinais,
**sem a plataforma ver o cadastro completo**.

Sobre o combo **`Iptu` + condomínio (R$)**: como o feed do Zap não tem matrícula, esses dois valores
(específicos do imóvel) funcionam como uma "quase-impressão-digital" — os dois batendo juntos é um
sinal forte de mesmo imóvel.

Ponto fraco honesto: endereço tem baixa entropia (dá para tentar força bruta sobre o hash). Por
isso usamos um **sal secreto compartilhado** pela rede; numa versão futura, *Private Set
Intersection* (PSI) elevaria a garantia ao nível criptográfico.
