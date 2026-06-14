// ---------------------------------------------------------------------------
// Dados simulados de 3 imobiliárias parceiras.
//
// Cada imobiliária cadastra os MESMOS imóveis físicos de formas diferentes
// (endereço abreviado, área arredondada, nome do condomínio variado), e às
// vezes com status divergente. É exatamente o cenário real que gera a "visita
// furada": o imóvel foi vendido por uma, mas continua anunciado por outra.
//
// Campos sensíveis (proprietario, contatoCliente, comissao, preco) NUNCA saem
// da imobiliária — ver fingerprint.mjs. Aqui eles existem só para mostrar, no
// painel, o que fica "em casa".
// ---------------------------------------------------------------------------

export const IMOBILIARIAS = ["Imobiliária Alfa", "Beta Imóveis", "Gama Negócios"];

// Reputação de cada imobiliária na rede (0 a 1): histórico de o status informado
// se confirmar correto. Na vida real seria CALCULADA com o tempo; aqui é semeada.
// Usada para resolver conflitos: a fonte mais confiável "ganha".
export const REPUTACAO = {
  "Imobiliária Alfa": 0.92,
  "Beta Imóveis": 0.78,
  "Gama Negócios": 0.65,
};

export const LISTINGS = [
  // === Imóvel físico 1: Apto Ed. Solar das Flores, R. das Acácias 120 / apto 52
  // Cadastrado nas 3, com CONFLITO de status (Alfa vendeu, Beta e Gama não sabem).
  {
    imobiliaria: "Imobiliária Alfa",
    refInterna: "ALF-1001",
    endereco: "Rua das Acácias, 120 - apto 52",
    cep: "01410-001", numero: "120", complemento: "apto 52",
    bairro: "Jardins", cidade: "São Paulo",
    area: 92, quartos: 3, vagas: 1,
    condominio: "Edifício Solar das Flores",
    matricula: "98.123", iptu: "045.221.0052-7",
    preco: 480000,
    proprietario: "Marcos A. Pereira", contatoCliente: "cliente: João (11) 9____-1234", comissao: "6%",
    fotos: ["ph_a17", "ph_c02", "ph_e55", "ph_f31"],
    status: "VENDIDO", atualizadoEm: "2026-06-10",
  },
  {
    imobiliaria: "Beta Imóveis",
    refInterna: "BET-204",
    endereco: "R. Acácias, 120 apt 52",
    cep: "01410-001", numero: "120", complemento: "apt 52",
    bairro: "Jardins", cidade: "São Paulo",
    area: 90, quartos: 3, vagas: 1,
    condominio: "Ed. Solar Flores",
    matricula: null, iptu: null,
    preco: 475000,
    proprietario: "(não informado)", contatoCliente: "lead: Mariana", comissao: "5%",
    fotos: ["ph_a17", "ph_c02", "ph_e55"],
    status: "DISPONÍVEL", atualizadoEm: "2026-05-28",
  },
  {
    imobiliaria: "Gama Negócios",
    refInterna: "GAM-77",
    endereco: "R. das Acacias nº 120, ap 52",
    cep: "01410-001", numero: "120", complemento: "ap 52",
    bairro: "Jardim Paulista", cidade: "São Paulo",
    area: 92, quartos: 3, vagas: 1,
    condominio: "Solar das Flores",
    matricula: null, iptu: null,
    preco: 489000,
    proprietario: "(não informado)", contatoCliente: "lead: Pedro", comissao: "6%",
    fotos: ["ph_a17", "ph_e55", "ph_f31"],
    status: "DISPONÍVEL", atualizadoEm: "2026-04-15",
  },

  // === Imóvel físico 2: MESMO PRÉDIO, unidade diferente (apto 53).
  // Armadilha para o dedup: NÃO pode ser fundido com o apto 52.
  {
    imobiliaria: "Beta Imóveis",
    refInterna: "BET-209",
    endereco: "Rua das Acácias, 120 - apto 53",
    cep: "01410-001", numero: "120", complemento: "apto 53",
    bairro: "Jardins", cidade: "São Paulo",
    area: 92, quartos: 3, vagas: 1,
    condominio: "Edifício Solar das Flores",
    matricula: "98.124", iptu: "045.221.0053-5",
    preco: 495000,
    proprietario: "Helena Souza", contatoCliente: "lead: Carla", comissao: "6%",
    fotos: ["ph_b20", "ph_d44", "ph_g08"],
    status: "DISPONÍVEL", atualizadoEm: "2026-06-01",
  },

  // === Imóvel físico 3: Casa Rua Ipê Amarelo 45. Conflito leve (negociação x disponível).
  {
    imobiliaria: "Imobiliária Alfa",
    refInterna: "ALF-1042",
    endereco: "Rua Ipê Amarelo, 45",
    cep: "04532-060", numero: "45", complemento: "",
    bairro: "Itaim", cidade: "São Paulo",
    area: 180, quartos: 4, vagas: 2,
    condominio: "",
    matricula: "112.880", iptu: "088.110.0045-2",
    preco: 1250000,
    proprietario: "Família Ribeiro", contatoCliente: "cliente: Ana (11) 9____-7788", comissao: "6%",
    fotos: ["ph_h10", "ph_i77", "ph_j03"],
    status: "DISPONÍVEL", atualizadoEm: "2026-06-09",
  },
  {
    imobiliaria: "Beta Imóveis",
    refInterna: "BET-251",
    endereco: "R. Ipê Amarelo, 45 - casa",
    cep: "04532-060", numero: "45", complemento: "",
    bairro: "Itaim Bibi", cidade: "São Paulo",
    area: 178, quartos: 4, vagas: 2,
    condominio: "",
    matricula: null, iptu: null,
    preco: 1230000,
    proprietario: "(não informado)", contatoCliente: "lead: Rafael", comissao: "5%",
    fotos: ["ph_h10", "ph_i77"],
    status: "EM_NEGOCIAÇÃO", atualizadoEm: "2026-06-11",
  },

  // === Imóvel físico 4: Studio Rua Augusta 900. Match FORTE por matrícula + conflito.
  {
    imobiliaria: "Imobiliária Alfa",
    refInterna: "ALF-1099",
    endereco: "Rua Augusta, 900 - studio 12",
    cep: "01304-001", numero: "900", complemento: "studio 12",
    bairro: "Consolação", cidade: "São Paulo",
    area: 30, quartos: 1, vagas: 0,
    condominio: "Augusta Lofts",
    matricula: "12.555", iptu: "031.402.0012-9",
    preco: 320000,
    proprietario: "Lucas Martins", contatoCliente: "lead: Bia", comissao: "6%",
    fotos: ["ph_k01", "ph_l02"],
    status: "DISPONÍVEL", atualizadoEm: "2026-03-30",
  },
  {
    imobiliaria: "Gama Negócios",
    refInterna: "GAM-90",
    endereco: "Av. Augusta, 900 ap 12",
    cep: "01304-001", numero: "900", complemento: "12",
    bairro: "Consolação", cidade: "SP",
    area: 31, quartos: 1, vagas: 0,
    condominio: "Edifício Augusta Lofts",
    matricula: "12.555", iptu: null,
    preco: 318000,
    proprietario: "(não informado)", contatoCliente: "lead: Otávio", comissao: "5%",
    fotos: ["ph_k01", "ph_l02"],
    status: "VENDIDO", atualizadoEm: "2026-06-12",
  },

  // === Imóvel físico 5: Caso AMBÍGUO (sem matrícula, área e condomínio divergem um pouco).
  // É o caso onde a IA precisa decidir.
  {
    imobiliaria: "Beta Imóveis",
    refInterna: "BET-260",
    endereco: "Rua Haddock Lobo, 50",
    cep: "01414-000", numero: "50", complemento: "",
    bairro: "Cerqueira César", cidade: "São Paulo",
    area: 75, quartos: 2, vagas: 1,
    condominio: "Residencial Haddock",
    matricula: null, iptu: null,
    preco: 690000,
    proprietario: "(não informado)", contatoCliente: "lead: Sofia", comissao: "5%",
    fotos: ["ph_m11", "ph_n22"],
    status: "DISPONÍVEL", atualizadoEm: "2026-05-20",
  },
  {
    imobiliaria: "Gama Negócios",
    refInterna: "GAM-101",
    endereco: "R. Haddock Lobo, 50 - apto 22",
    cep: "01414-000", numero: "50", complemento: "apto 22",
    bairro: "Cerqueira César", cidade: "São Paulo",
    area: 78, quartos: 2, vagas: 1,
    condominio: "Ed. Haddock Lobo",
    matricula: null, iptu: null,
    preco: 705000,
    proprietario: "(não informado)", contatoCliente: "lead: Tiago", comissao: "6%",
    fotos: ["ph_m11", "ph_n22"],
    status: "DISPONÍVEL", atualizadoEm: "2026-05-22",
  },

  // === Imóveis únicos (só uma imobiliária) — não geram cluster nem conflito.
  {
    imobiliaria: "Gama Negócios",
    refInterna: "GAM-55",
    endereco: "Av. Paulista, 2000 - apto 141",
    cep: "01310-100", numero: "2000", complemento: "apto 141",
    bairro: "Bela Vista", cidade: "São Paulo",
    area: 65, quartos: 2, vagas: 1,
    condominio: "Paulista Prime",
    matricula: "200.501", iptu: "010.998.0141-3",
    preco: 880000,
    proprietario: "Inv. Paulista Ltda", contatoCliente: "lead: Eduardo", comissao: "6%",
    fotos: ["ph_o33", "ph_p44"],
    status: "DISPONÍVEL", atualizadoEm: "2026-06-13",
  },
  {
    imobiliaria: "Imobiliária Alfa",
    refInterna: "ALF-1120",
    endereco: "Rua Oscar Freire, 300 - cobertura",
    cep: "01426-001", numero: "300", complemento: "cobertura",
    bairro: "Jardins", cidade: "São Paulo",
    area: 220, quartos: 4, vagas: 3,
    condominio: "Maison Oscar Freire",
    matricula: "301.770", iptu: "022.500.0300-1",
    preco: 3200000,
    proprietario: "R. Almeida", contatoCliente: "cliente: Fernanda", comissao: "6%",
    fotos: ["ph_q55", "ph_r66"],
    status: "DISPONÍVEL", atualizadoEm: "2026-06-05",
  },
];
