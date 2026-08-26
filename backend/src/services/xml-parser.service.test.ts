import { IcmsTaxCodeType, OperationType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { parseNfeXml } from "./xml-parser.service.js";

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">
  <NFe>
    <infNFe Id="NFe35260811222333000181550010000001231000001234">
      <ide><tpNF>1</tpNF><idDest>2</idDest><finNFe>1</finNFe><indFinal>1</indFinal><dhEmi>2026-08-20T10:00:00-03:00</dhEmi></ide>
      <emit><CNPJ>11222333000181</CNPJ><xNome>Fornecedor Exemplo</xNome><IE>110042490114</IE><CRT>1</CRT><enderEmit><UF>SP</UF></enderEmit></emit>
      <dest><CNPJ>45723174000110</CNPJ><xNome>Mercado Destino</xNome><indIEDest>9</indIEDest><enderDest><UF>MG</UF></enderDest></dest>
      <det nItem="1">
        <prod><cProd>ABC1</cProd><xProd>Leite UHT integral</xProd><NCM>04012010</NCM><CFOP>5102</CFOP></prod>
        <imposto>
          <PIS><PISAliq><CST>01</CST></PISAliq></PIS>
          <COFINS><COFINSAliq><CST>01</CST></COFINSAliq></COFINS>
          <ICMS><ICMSSN201><orig>0</orig><CSOSN>201</CSOSN><vBCST>100.00</vBCST><vICMSST>18.00</vICMSST></ICMSSN201></ICMS>
        </imposto>
      </det>
    </infNFe>
  </NFe>
</nfeProc>`;

describe("parser de NF-e", () => {
  it("extrai identificação, operação e tributos do item", () => {
    const result = parseNfeXml(Buffer.from(xml));
    expect(result.key).toBe("35260811222333000181550010000001231000001234");
    expect(result.declaredOperationType).toBe(OperationType.EXIT);
    expect(result.competence).toBe("2026-08");
    expect(result.issuer).toEqual({ cnpj: "11222333000181", legalName: "Fornecedor Exemplo", state: "SP", stateRegistration: "110042490114" });
    expect(result.recipient).toEqual({ cnpj: "45723174000110", legalName: "Mercado Destino", state: "MG", stateRegistration: null });
    expect(result).toMatchObject({ destinationIndicator: "2", invoicePurpose: "1", finalConsumer: true, recipientIeIndicator: "9", issuerCrt: "1" });
    expect(result.items).toEqual([
      expect.objectContaining({
        itemNumber: 1,
        productCode: "ABC1",
        productDescription: "Leite UHT integral",
        ncm: "04012010",
        cfop: "5102",
        pisCst: "01",
        cofinsCst: "01",
        icmsCst: "201",
        icmsOrigin: "0",
        icmsTaxCode: "201",
        icmsTaxCodeType: IcmsTaxCodeType.CSOSN,
        icmsStBase: 100,
        icmsStAmount: 18,
      }),
    ]);
  });

  it("rejeita entidades XML", () => {
    expect(() => parseNfeXml(Buffer.from("<!DOCTYPE x [<!ENTITY y 'z'>]><x>&y;</x>"))).toThrow(
      "declaração de entidade",
    );
  });
});
