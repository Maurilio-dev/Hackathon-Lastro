// ---------------------------------------------------------------------------
// Gera arquivos XML no formato VRSync (Grupo Zap), um por imobiliária, a partir
// dos dados de exemplo. Serve para testar a importação na própria aplicação.
//   node gerar-exemplos-xml.mjs   ->  cria exemplos-xml/<imobiliaria>.xml
// ---------------------------------------------------------------------------

import { writeFile, mkdir } from "node:fs/promises";
import { LISTINGS, IMOBILIARIAS } from "./data.mjs";

const TIPO_VRSYNC = {
  "Apartamento": "Residential / Apartment",
  "Casa": "Residential / Home",
  "Studio": "Residential / Studio",
  "Cobertura": "Residential / Penthouse",
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const slug = (s) => s.normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function listingXML(l) {
  const media = l.media
    .map((t) => `        <Item medium="image" caption="Foto">https://cdn.exemplo.com/${l.listingId}/${t}.jpg</Item>`)
    .join("\n");
  return `    <Listing>
      <ListingID>${esc(l.listingId)}</ListingID>
      <Title>${esc(l.condominio || l.propertyType)} - ${esc(l.address)}</Title>
      <TransactionType>For Sale</TransactionType>
      <!-- Status e UpdatedAt não são padrão VRSync: vêm da camada de integração -->
      <Status>${esc(l.status)}</Status>
      <UpdatedAt>${esc(l.atualizadoEm)}</UpdatedAt>
      <Details>
        <PropertyType>${esc(TIPO_VRSYNC[l.propertyType] || l.propertyType)}</PropertyType>
        <Description>${esc(`${l.propertyType} em ${l.neighborhood}, ${l.livingArea} m2, ${l.bedrooms} dormitorios. Anuncio de exemplo para teste de importacao VRSync.`)}</Description>
        <ListPrice currency="BRL">${l.listPrice}</ListPrice>
        <Iptu currency="BRL" period="Yearly">${l.iptu}</Iptu>
        <PropertyAdministrationFee currency="BRL">${l.condoFee}</PropertyAdministrationFee>
        <LivingArea unit="square metres">${l.livingArea}</LivingArea>
        <Bedrooms>${l.bedrooms}</Bedrooms>
        <Bathrooms>${l.bathrooms}</Bathrooms>
        <Suites>${l.suites}</Suites>
        <Garage>${l.garage}</Garage>
        <UnitFloor>${l.unitFloor}</UnitFloor>
        <YearBuilt>${l.yearBuilt}</YearBuilt>
      </Details>
      <Location displayAddress="All">
        <Country abbreviation="BR">Brasil</Country>
        <State abbreviation="SP">São Paulo</State>
        <City>${esc(l.city)}</City>
        <Neighborhood>${esc(l.neighborhood)}</Neighborhood>
        <Address>${esc(l.address)}</Address>
        <StreetNumber>${esc(l.streetNumber)}</StreetNumber>
        <Complement>${esc(l.complement)}</Complement>
        <PostalCode>${esc(l.postalCode)}</PostalCode>
        <Latitude>${l.latitude}</Latitude>
        <Longitude>${l.longitude}</Longitude>
      </Location>
      <ContactInfo>
        <Name>${esc(l.imobiliaria)}</Name>
      </ContactInfo>
      <Media>
${media}
      </Media>
    </Listing>`;
}

function feedXML(imobiliaria, listings) {
  const corpo = listings.map(listingXML).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<ListingDataFeed xmlns="http://www.vivareal.com/schemas/1.0/VRSync">
  <Header>
    <Provider>${esc(imobiliaria)}</Provider>
    <Email>contato@${slug(imobiliaria)}.com.br</Email>
  </Header>
  <Listings>
${corpo}
  </Listings>
</ListingDataFeed>
`;
}

await mkdir("exemplos-xml", { recursive: true });
for (const nome of IMOBILIARIAS) {
  const listings = LISTINGS.filter((l) => l.imobiliaria === nome);
  const arquivo = `exemplos-xml/${slug(nome)}.xml`;
  await writeFile(arquivo, feedXML(nome, listings), "utf8");
  console.log(`gerado: ${arquivo} (${listings.length} imóveis)`);
}
