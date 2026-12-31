import { describe, expect, it } from "vitest";
import { checkLuhn, detectNetwork, groupDigits, luhnCheckDigit, passesLuhn, type LuhnResult } from "./luhn";
import type { ToolResult } from "./result";

// Well-known test numbers published by payment providers and in the Luhn
// literature; none of them is a real account.
const VISA = "4111111111111111";
const AMEX = "378282246310005";
const MASTERCARD = "5555555555554444";

function parsed(result: ToolResult<LuhnResult | null>): LuhnResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function errorOf(input: string): string {
  const result = checkLuhn(input);
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("luhnCheckDigit", () => {
  it("computes the textbook example", () => {
    // The worked example from the algorithm's usual description: 7992739871 needs a 3.
    expect(luhnCheckDigit("7992739871")).toBe(3);
  });

  it("returns 0 when the payload's sum is already a multiple of 10", () => {
    // "19": the 9 doubles to 18, counted as 9, plus 1 makes 10.
    expect(luhnCheckDigit("19")).toBe(0);
    expect(luhnCheckDigit("0")).toBe(0);
    // "91": the 1 doubles to 2, plus 9 makes 11, so the check digit is 9.
    expect(luhnCheckDigit("91")).toBe(9);
  });

  it("agrees with passesLuhn for every check digit of a payload", () => {
    const payload = "411111111111111";
    for (let digit = 0; digit <= 9; digit++) {
      expect(passesLuhn(`${payload}${digit}`), String(digit)).toBe(digit === luhnCheckDigit(payload));
    }
  });
});

describe("passesLuhn", () => {
  it("accepts known test numbers and rejects any single changed digit", () => {
    for (const number of [VISA, AMEX, MASTERCARD, "79927398713", "490154203237518"]) {
      expect(passesLuhn(number), number).toBe(true);
      for (let i = 0; i < number.length; i++) {
        const changed = number.slice(0, i) + String((Number(number[i]) + 1) % 10) + number.slice(i + 1);
        expect(passesLuhn(changed), changed).toBe(false);
      }
    }
  });

  it("rejects input too short to hold a check digit", () => {
    expect(passesLuhn("0")).toBe(false);
  });
});

describe("detectNetwork", () => {
  it.each([
    [VISA, "Visa"],
    [AMEX, "American Express"],
    [MASTERCARD, "Mastercard"],
    ["2223003122003222", "Mastercard"],
    ["6011111111111117", "Discover"],
    ["6445644564456445", "Discover"],
    ["3530111333300000", "JCB"],
    ["30569309025904", "Diners Club"],
    ["6304000000000000", "Maestro"],
    ["2200000000000004", "Mir"],
    ["6200000000000005", "UnionPay"],
  ])("recognises %s as %s", (number, name) => {
    expect(detectNetwork(number)?.name).toBe(name);
  });

  it("returns null for prefixes no network issues", () => {
    expect(detectNetwork("9999999999999995")).toBeNull();
    expect(detectNetwork("1234567812345670")).toBeNull();
  });
});

describe("groupDigits", () => {
  it("groups in fours, leaving any remainder last", () => {
    expect(groupDigits(VISA)).toBe("4111 1111 1111 1111");
    expect(groupDigits(AMEX)).toBe("3782 8224 6310 005");
    expect(groupDigits("123")).toBe("123");
  });
});

describe("checkLuhn", () => {
  it("returns null for empty input", () => {
    expect(checkLuhn("  \n ")).toEqual({ ok: true, value: null });
  });

  it("explains the sum of a valid number step by step", () => {
    const result = parsed(checkLuhn("79927398713"));
    expect(result.valid).toBe(true);
    expect(result.sum).toBe(70);
    expect(result.checkDigit).toBe(3);
    expect(result.expectedCheckDigit).toBe(3);
    expect(result.steps.map((step) => step.value)).toEqual([7, 9, 9, 4, 7, 6, 9, 7, 7, 2, 3]);
    expect(result.steps.map((step) => step.doubled)).toEqual([false, true, false, true, false, true, false, true, false, true, false]);
    expect(result.network).toBeNull();
    expect(result.networkLengthOk).toBeNull();
    expect(result.transpositions).toEqual([]);
  });

  it("accepts print format, hyphens and surrounding whitespace", () => {
    for (const input of ["4111 1111 1111 1111", "4111-1111-1111-1111", "  4111.1111.1111.1111\n"]) {
      const result = parsed(checkLuhn(input));
      expect(result.digits, input).toBe(VISA);
      expect(result.grouped, input).toBe("4111 1111 1111 1111");
      expect(result.valid, input).toBe(true);
    }
  });

  it("reports the check digit a failing number needs", () => {
    const result = parsed(checkLuhn("4111111111111112"));
    expect(result.valid).toBe(false);
    expect(result.checkDigit).toBe(2);
    expect(result.expectedCheckDigit).toBe(1);
    expect(result.sum % 10).not.toBe(0);
  });

  it("gives the digit to append when the input is a payload without its check digit", () => {
    expect(parsed(checkLuhn("7992739871")).appendDigit).toBe(3);
    expect(parsed(checkLuhn("411111111111111")).appendDigit).toBe(1);
  });

  it("finds the original number behind a swap of neighbouring digits", () => {
    const result = parsed(checkLuhn("4111111111111111".replace(/^41/, "14")));
    expect(result.valid).toBe(false);
    expect(result.transpositions).toContain(VISA);
    for (const candidate of result.transpositions) expect(passesLuhn(candidate), candidate).toBe(true);
  });

  it("cannot see a 09 to 90 swap, the one transposition Luhn misses", () => {
    // 0 and 9 contribute the same whether doubled or not (0 and 9), so swapping them keeps the sum.
    expect(passesLuhn("091")).toBe(true);
    expect(passesLuhn("901")).toBe(true);
    expect(parsed(checkLuhn("901")).transpositions).toEqual([]);
  });

  it("names the network and checks the length it issues", () => {
    const amex = parsed(checkLuhn(AMEX));
    expect(amex.network?.name).toBe("American Express");
    expect(amex.networkLengthOk).toBe(true);

    const short = parsed(checkLuhn("4111111111111"));
    expect(short.network?.name).toBe("Visa");
    expect(short.networkLengthOk).toBe(true);

    const fourteen = parsed(checkLuhn("41111111111111"));
    expect(fourteen.network?.name).toBe("Visa");
    expect(fourteen.networkLengthOk).toBe(false);
  });

  it("names no network for numbers outside card lengths", () => {
    expect(parsed(checkLuhn("4111111111")).network).toBeNull();
    expect(parsed(checkLuhn("41111111111111111111")).network).toBeNull();
  });

  it("carries the UnionPay note about cards without a Luhn digit", () => {
    expect(parsed(checkLuhn("6200000000000005")).network?.note).toMatch(/no Luhn check digit/);
  });

  it("rejects characters that are not digits", () => {
    expect(errorOf("4111 1111 1111 111a")).toBe('"a" is not a digit. The Luhn check works on numbers made of the digits 0-9 only.');
    expect(errorOf("+4111")).toMatch(/"\+" is not a digit/);
  });

  it("rejects input too short or too long to check", () => {
    expect(errorOf("7")).toMatch(/at least two digits/);
    expect(errorOf("1".repeat(65))).toMatch(/65 digits/);
  });
});
