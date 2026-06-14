// ---------------------------------------------------------------------------
// Dados simulados de 3 imobiliárias parceiras — agora modelados nos campos
// REALMENTE disponíveis no feed XML VRSync do Grupo Zap (ZAP/VivaReal/OLX).
//
// IMPORTANTE: o VRSync NÃO transporta número de matrícula nem inscrição de IPTU.
// Só temos: endereço, geolocalização (lat/long), área, cômodos, Iptu (R$),
// taxa de condomínio (R$), tipo do imóvel, fotos.  Ref:
//   https://developers.grupozap.com/feeds/vrsync/elements/details.html
//
// Campos do feed VRSync (públicos)         -> usados na deduplicação
// Campos só do CRM (matrícula, proprietário, cliente, comissão) -> ficam em casa
// ---------------------------------------------------------------------------

export const IMOBILIARIAS = ["Imobiliária Alfa", "Beta Imóveis", "Gama Negócios"];

// Reputação na rede (0–1): histórico de o status informado se confirmar correto.
export const REPUTACAO = {
  "Imobiliária Alfa": 0.92,
  "Beta Imóveis": 0.78,
  "Gama Negócios": 0.65,
};

export const LISTINGS = [
  // === Imóvel físico 1: Apto Ed. Solar das Flores, R. das Acácias 120 / apto 52
  // Nas 3 imobiliárias, com CONFLITO de status. Sem matrícula, o dedup junta por
  // geo + endereço + área + (Iptu+condomínio) + fotos.
  {
    imobiliaria: "Imobiliária Alfa", listingId: "ALF-1001",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "Rua das Acácias", streetNumber: "120", complement: "apto 52",
    postalCode: "01410-001", neighborhood: "Jardins", city: "São Paulo",
    latitude: -23.56102, longitude: -46.67001,
    livingArea: 92, bedrooms: 3, bathrooms: 2, suites: 1, garage: 1, unitFloor: 5, yearBuilt: 2012,
    condominio: "Edifício Solar das Flores", features: ["Piscina", "Academia", "Portaria 24h"],
    iptu: 3200, condoFee: 850, listPrice: 480000,
    media: ["ph_a17", "ph_c02", "ph_e55", "ph_f31"],
    matricula: "98.123", proprietario: "Marcos A. Pereira", contatoCliente: "cliente: João (11) 9____-1234", comissao: "6%",
    status: "VENDIDO", atualizadoEm: "2026-06-10",
  },
  {
    imobiliaria: "Beta Imóveis", listingId: "BET-204",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "R. Acácias", streetNumber: "120", complement: "apt 52",
    postalCode: "01410-001", neighborhood: "Jardins", city: "São Paulo",
    latitude: -23.56110, longitude: -46.66995,
    livingArea: 90, bedrooms: 3, bathrooms: 2, suites: 1, garage: 1, unitFloor: 5, yearBuilt: 2012,
    condominio: "Ed. Solar Flores", features: ["Piscina", "Academia"],
    iptu: 3200, condoFee: 850, listPrice: 475000,
    media: ["ph_a17", "ph_c02", "ph_e55"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Mariana", comissao: "5%",
    status: "DISPONÍVEL", atualizadoEm: "2026-05-28",
  },
  {
    imobiliaria: "Gama Negócios", listingId: "GAM-77",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "R. das Acacias", streetNumber: "120", complement: "ap 52",
    postalCode: "01410-001", neighborhood: "Jardim Paulista", city: "São Paulo",
    latitude: -23.56098, longitude: -46.67008,
    livingArea: 92, bedrooms: 3, bathrooms: 2, suites: 1, garage: 1, unitFloor: 5, yearBuilt: 2012,
    condominio: "Solar das Flores", features: ["Piscina"],
    iptu: 3200, condoFee: 850, listPrice: 489000,
    media: ["ph_a17", "ph_e55", "ph_f31"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Pedro", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-04-15",
  },

  // === Imóvel físico 2: MESMO PRÉDIO/coordenada, unidade diferente (apto 53).
  // Sem matrícula, a geolocalização é IGUAL — quem separa é o complemento.
  {
    imobiliaria: "Beta Imóveis", listingId: "BET-209",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "Rua das Acácias", streetNumber: "120", complement: "apto 53",
    postalCode: "01410-001", neighborhood: "Jardins", city: "São Paulo",
    latitude: -23.56104, longitude: -46.67000,
    livingArea: 92, bedrooms: 3, bathrooms: 2, suites: 1, garage: 1, unitFloor: 5, yearBuilt: 2012,
    condominio: "Edifício Solar das Flores", features: ["Piscina", "Academia"],
    iptu: 3300, condoFee: 850, listPrice: 495000,
    media: ["ph_b20", "ph_d44", "ph_g08"],
    matricula: "98.124", proprietario: "Helena Souza", contatoCliente: "lead: Carla", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-06-01",
  },

  // === Imóvel físico 3: Casa Rua Ipê Amarelo 45. Conflito leve. Sem condomínio
  // (casa) -> o combo Iptu+condomínio não ajuda; cai na decisão da IA.
  {
    imobiliaria: "Imobiliária Alfa", listingId: "ALF-1042",
    propertyType: "Casa", usageType: "Residencial",
    address: "Rua Ipê Amarelo", streetNumber: "45", complement: "",
    postalCode: "04532-060", neighborhood: "Itaim", city: "São Paulo",
    latitude: -23.58604, longitude: -46.67902,
    livingArea: 180, bedrooms: 4, bathrooms: 3, suites: 2, garage: 2, unitFloor: 0, yearBuilt: 2008,
    condominio: "", features: ["Quintal", "Churrasqueira"],
    iptu: 9800, condoFee: 0, listPrice: 1250000,
    media: ["ph_h10", "ph_i77", "ph_j03"],
    matricula: "112.880", proprietario: "Família Ribeiro", contatoCliente: "cliente: Ana (11) 9____-7788", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-06-09",
  },
  {
    imobiliaria: "Beta Imóveis", listingId: "BET-251",
    propertyType: "Casa", usageType: "Residencial",
    address: "R. Ipê Amarelo", streetNumber: "45", complement: "",
    postalCode: "04532-060", neighborhood: "Itaim Bibi", city: "São Paulo",
    latitude: -23.58610, longitude: -46.67896,
    livingArea: 178, bedrooms: 4, bathrooms: 3, suites: 2, garage: 2, unitFloor: 0, yearBuilt: 2008,
    condominio: "", features: ["Quintal"],
    iptu: 9600, condoFee: 0, listPrice: 1230000,
    media: ["ph_h10", "ph_i77"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Rafael", comissao: "5%",
    status: "EM_NEGOCIAÇÃO", atualizadoEm: "2026-06-11",
  },

  // === Imóvel físico 4: Studio Rua Augusta 900. SEM matrícula, mas Iptu (R$) +
  // condomínio (R$) IDÊNTICOS funcionam como "quase-impressão-digital" => match forte.
  {
    imobiliaria: "Imobiliária Alfa", listingId: "ALF-1099",
    propertyType: "Studio", usageType: "Residencial",
    address: "Rua Augusta", streetNumber: "900", complement: "studio 12",
    postalCode: "01304-001", neighborhood: "Consolação", city: "São Paulo",
    latitude: -23.55401, longitude: -46.66202,
    livingArea: 30, bedrooms: 1, bathrooms: 1, suites: 0, garage: 0, unitFloor: 1, yearBuilt: 2019,
    condominio: "Augusta Lofts", features: ["Lavanderia", "Coworking"],
    iptu: 1400, condoFee: 480, listPrice: 320000,
    media: ["ph_k01", "ph_l02"],
    matricula: "12.555", proprietario: "Lucas Martins", contatoCliente: "lead: Bia", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-03-30",
  },
  {
    imobiliaria: "Gama Negócios", listingId: "GAM-90",
    propertyType: "Studio", usageType: "Residencial",
    address: "Av. Augusta", streetNumber: "900", complement: "12",
    postalCode: "01304-001", neighborhood: "Consolação", city: "SP",
    latitude: -23.55398, longitude: -46.66205,
    livingArea: 31, bedrooms: 1, bathrooms: 1, suites: 0, garage: 0, unitFloor: 1, yearBuilt: 2019,
    condominio: "Edifício Augusta Lofts", features: ["Coworking"],
    iptu: 1400, condoFee: 480, listPrice: 318000,
    media: ["ph_k01", "ph_l02"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Otávio", comissao: "5%",
    status: "VENDIDO", atualizadoEm: "2026-06-12",
  },

  // === Imóvel físico 5: AMBÍGUO. Sem complemento num lado, área e condomínio (R$)
  // divergem -> a IA decide se é o mesmo imóvel.
  {
    imobiliaria: "Beta Imóveis", listingId: "BET-260",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "Rua Haddock Lobo", streetNumber: "50", complement: "",
    postalCode: "01414-000", neighborhood: "Cerqueira César", city: "São Paulo",
    latitude: -23.56001, longitude: -46.66498,
    livingArea: 75, bedrooms: 2, bathrooms: 2, suites: 1, garage: 1, unitFloor: 8, yearBuilt: 2015,
    condominio: "Residencial Haddock", features: ["Academia"],
    iptu: 4100, condoFee: 720, listPrice: 690000,
    media: ["ph_m11", "ph_n22"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Sofia", comissao: "5%",
    status: "DISPONÍVEL", atualizadoEm: "2026-05-20",
  },
  {
    imobiliaria: "Gama Negócios", listingId: "GAM-101",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "R. Haddock Lobo", streetNumber: "50", complement: "apto 22",
    postalCode: "01414-000", neighborhood: "Cerqueira César", city: "São Paulo",
    latitude: -23.56006, longitude: -46.66492,
    livingArea: 80, bedrooms: 2, bathrooms: 2, suites: 1, garage: 1, unitFloor: 2, yearBuilt: 2015,
    condominio: "Ed. Haddock Lobo", features: ["Academia", "Piscina"],
    iptu: 4300, condoFee: 900, listPrice: 705000,
    media: ["ph_m11", "ph_z99"],
    matricula: null, proprietario: "(não informado)", contatoCliente: "lead: Tiago", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-05-22",
  },

  // === Imóveis únicos (só uma imobiliária).
  {
    imobiliaria: "Gama Negócios", listingId: "GAM-55",
    propertyType: "Apartamento", usageType: "Residencial",
    address: "Av. Paulista", streetNumber: "2000", complement: "apto 141",
    postalCode: "01310-100", neighborhood: "Bela Vista", city: "São Paulo",
    latitude: -23.56501, longitude: -46.65802,
    livingArea: 65, bedrooms: 2, bathrooms: 1, suites: 1, garage: 1, unitFloor: 14, yearBuilt: 2016,
    condominio: "Paulista Prime", features: ["Portaria 24h"],
    iptu: 5200, condoFee: 1100, listPrice: 880000,
    media: ["ph_o33", "ph_p44"],
    matricula: "200.501", proprietario: "Inv. Paulista Ltda", contatoCliente: "lead: Eduardo", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-06-13",
  },
  {
    imobiliaria: "Imobiliária Alfa", listingId: "ALF-1120",
    propertyType: "Cobertura", usageType: "Residencial",
    address: "Rua Oscar Freire", streetNumber: "300", complement: "cobertura",
    postalCode: "01426-001", neighborhood: "Jardins", city: "São Paulo",
    latitude: -23.56302, longitude: -46.67201,
    livingArea: 220, bedrooms: 4, bathrooms: 5, suites: 4, garage: 3, unitFloor: 12, yearBuilt: 2020,
    condominio: "Maison Oscar Freire", features: ["Piscina privativa", "Terraço"],
    iptu: 18000, condoFee: 4200, listPrice: 3200000,
    media: ["ph_q55", "ph_r66"],
    matricula: "301.770", proprietario: "R. Almeida", contatoCliente: "cliente: Fernanda", comissao: "6%",
    status: "DISPONÍVEL", atualizadoEm: "2026-06-05",
  },
];
