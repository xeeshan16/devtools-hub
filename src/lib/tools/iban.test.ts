import { describe, expect, it } from "vitest";
import { IBAN_COUNTRIES, computeCheckDigits, formatIban, validateIban, type IbanResult } from "./iban";
import type { ToolResult } from "./result";

// The textbook examples from the IBAN standard's documentation; not real accounts.
const GB = "GB82WEST12345698765432";
const DE = "DE89370400440532013000";

function parsed(result: ToolResult<IbanResult | null>): IbanResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function errorOf(input: string): string {
  const result = validateIban(input);
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("validateIban", () => {
  it("returns null for empty input", () => {
    expect(validateIban("  \n ")).toEqual({ ok: true, value: null });
  });

  it("accepts a valid IBAN and splits it into its parts", () => {
    expect(parsed(validateIban(GB))).toEqual({
      electronic: GB,
      printed: "GB82 WEST 1234 5698 7654 32",
      countryCode: "GB",
      country: { name: "United Kingdom", length: 22, sepa: true },
      checkDigits: "82",
      bban: "WEST12345698765432",
      valid: true,
      problems: [],
      expectedCheckDigits: null,
      transpositions: [],
    });
  });

  it("accepts the print format, lower case, separators and an IBAN prefix", () => {
    for (const input of ["DE89 3704 0044 0532 0130 00", "de89370400440532013000", "IBAN: DE89-3704-0044-0532-0130-00", "iban DE89.3704.0044.0532.0130.00"]) {
      const result = parsed(validateIban(input));
      expect(result.electronic, input).toBe(DE);
      expect(result.valid, input).toBe(true);
    }
  });

  it("reports a wrong checksum with the check digits the BBAN needs", () => {
    const result = parsed(validateIban("GB83WEST12345698765432"));
    expect(result.valid).toBe(false);
    expect(result.expectedCheckDigits).toBe("82");
    expect(result.problems).toEqual(["The check digits do not match the rest of the IBAN, so at least one character is wrong."]);
  });

  it("finds the original IBAN behind a swap of neighbouring characters", () => {
    const result = parsed(validateIban("GB82WEST12345698765423"));
    expect(result.valid).toBe(false);
    expect(result.transpositions).toContain("GB82 WEST 1234 5698 7654 32");
    for (const candidate of result.transpositions) {
      expect(parsed(validateIban(candidate)).valid, candidate).toBe(true);
    }
  });

  it("checks the length for the country", () => {
    const short = parsed(validateIban("DE8937040044053201300"));
    expect(short.valid).toBe(false);
    expect(short.problems[0]).toBe("Germany IBANs have 22 characters; this one has 21, 1 character too few.");
    expect(short.transpositions).toEqual([]);

    const long = parsed(validateIban(`${DE}12`));
    expect(long.problems[0]).toBe("Germany IBANs have 22 characters; this one has 24, 2 characters too many.");
  });

  it("rejects country codes that do not issue IBANs", () => {
    const result = parsed(validateIban("US12345678901234"));
    expect(result.valid).toBe(false);
    expect(result.country).toBeNull();
    expect(result.problems[0]).toBe("US is not a country that issues IBANs, so no bank will accept this one.");
    expect(result.expectedCheckDigits).toBeNull();
  });

  it("flags check digits the standard never issues even when the checksum passes", () => {
    // 97 and 00 are congruent modulo 97, so both pass; only 02-98 are issued.
    // Find a BBAN whose issued check digits are 97, so 00 also passes.
    let found = "";
    for (let n = 0; n < 10000 && !found; n++) {
      const candidate = `WEST1234569876${String(n).padStart(4, "0")}`;
      if (computeCheckDigits("GB", candidate) === "97") found = candidate;
    }
    expect(found).not.toBe("");
    const zero = parsed(validateIban(`GB00${found}`));
    expect(zero.valid).toBe(false);
    expect(zero.expectedCheckDigits).toBe("97");
    expect(zero.problems).toEqual(["Check digits 00 are never issued; the standard uses 02 to 98, which here is 97."]);
  });

  it("rejects characters an IBAN cannot contain", () => {
    expect(errorOf("GB82_WEST")).toBe('"_" cannot appear in an IBAN, which uses only letters A-Z and digits 0-9.');
    expect(errorOf("DE89 3704 ÄB")).toContain('"Ä"');
  });

  it("rejects input too short or without a country code and check digits", () => {
    expect(errorOf("GB82")).toContain("too short");
    expect(errorOf("1289370400440532013000")).toContain('not "12"');
    expect(errorOf("DEXX370400440532013000")).toContain('not "XX"');
  });
});

describe("IBAN_COUNTRIES", () => {
  it("uses ISO country codes and lengths the standard allows", () => {
    for (const [code, country] of Object.entries(IBAN_COUNTRIES)) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(country.length, code).toBeGreaterThanOrEqual(15);
      expect(country.length, code).toBeLessThanOrEqual(34);
    }
  });

  it("knows the shortest and longest registered formats", () => {
    expect(IBAN_COUNTRIES.NO.length).toBe(15);
    expect(IBAN_COUNTRIES.RU.length).toBe(33);
  });
});

describe("computeCheckDigits and formatIban", () => {
  it("computes check digits that make the IBAN pass", () => {
    expect(computeCheckDigits("DE", "370400440532013000")).toBe("89");
    // A two-digit result below 10 keeps its leading zero.
    for (let n = 0; n < 200; n++) {
      const bban = `37040044053201${String(n).padStart(4, "0")}`;
      const digits = computeCheckDigits("DE", bban);
      expect(digits).toMatch(/^\d\d$/);
      expect(parsed(validateIban(`DE${digits}${bban}`)).valid, bban).toBe(true);
    }
  });

  it("groups the electronic format in fours", () => {
    expect(formatIban("NO9386011117947")).toBe("NO93 8601 1117 947");
    expect(formatIban(DE)).toBe("DE89 3704 0044 0532 0130 00");
  });
});
