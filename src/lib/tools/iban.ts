import { err, ok, type ToolResult } from "./result";

export type IbanCountry = {
  name: string;
  /** Total IBAN length, country code and check digits included. */
  length: number;
  /** Whether the country takes part in the Single Euro Payments Area schemes. */
  sepa: boolean;
};

export type IbanResult = {
  /** Electronic format: capitals, no spaces. */
  electronic: string;
  /** Print format: groups of four separated by spaces. */
  printed: string;
  countryCode: string;
  /** Null when the country does not issue IBANs. */
  country: IbanCountry | null;
  checkDigits: string;
  /** The national account number that follows the check digits. */
  bban: string;
  /** True when every check below passed. */
  valid: boolean;
  /** Why the IBAN fails, in the order the checks run. */
  problems: string[];
  /**
   * The check digits this BBAN needs, when they differ from the ones written.
   * A typo in the BBAN is more likely than in the check digits, so the UI
   * offers this as information, not a fix.
   */
  expectedCheckDigits: string | null;
  /**
   * IBANs that differ by one swap of neighbouring characters and pass the
   * checksum, offered only when the country and length are right.
   */
  transpositions: string[];
};

/**
 * Countries in the IBAN registry, with the length each one's IBANs must have.
 * Data from the registry as published at https://www.iban.com/structure.
 */
export const IBAN_COUNTRIES: Record<string, IbanCountry> = {
  AD: { name: "Andorra", length: 24, sepa: true },
  AE: { name: "United Arab Emirates", length: 23, sepa: false },
  AL: { name: "Albania", length: 28, sepa: true },
  AT: { name: "Austria", length: 20, sepa: true },
  AZ: { name: "Azerbaijan", length: 28, sepa: false },
  BA: { name: "Bosnia and Herzegovina", length: 20, sepa: false },
  BE: { name: "Belgium", length: 16, sepa: true },
  BG: { name: "Bulgaria", length: 22, sepa: true },
  BH: { name: "Bahrain", length: 22, sepa: false },
  BI: { name: "Burundi", length: 27, sepa: false },
  BR: { name: "Brazil", length: 29, sepa: false },
  BY: { name: "Belarus", length: 28, sepa: false },
  CH: { name: "Switzerland", length: 21, sepa: true },
  CR: { name: "Costa Rica", length: 22, sepa: false },
  CY: { name: "Cyprus", length: 28, sepa: true },
  CZ: { name: "Czechia", length: 24, sepa: true },
  DE: { name: "Germany", length: 22, sepa: true },
  DJ: { name: "Djibouti", length: 27, sepa: false },
  DK: { name: "Denmark", length: 18, sepa: true },
  DO: { name: "Dominican Republic", length: 28, sepa: false },
  EE: { name: "Estonia", length: 20, sepa: true },
  EG: { name: "Egypt", length: 29, sepa: false },
  ES: { name: "Spain", length: 24, sepa: true },
  FI: { name: "Finland", length: 18, sepa: true },
  FK: { name: "Falkland Islands", length: 18, sepa: false },
  FO: { name: "Faroe Islands", length: 18, sepa: false },
  FR: { name: "France", length: 27, sepa: true },
  GB: { name: "United Kingdom", length: 22, sepa: true },
  GE: { name: "Georgia", length: 22, sepa: false },
  GI: { name: "Gibraltar", length: 23, sepa: true },
  GL: { name: "Greenland", length: 18, sepa: false },
  GR: { name: "Greece", length: 27, sepa: true },
  GT: { name: "Guatemala", length: 28, sepa: false },
  HN: { name: "Honduras", length: 28, sepa: false },
  HR: { name: "Croatia", length: 21, sepa: true },
  HU: { name: "Hungary", length: 28, sepa: true },
  IE: { name: "Ireland", length: 22, sepa: true },
  IL: { name: "Israel", length: 23, sepa: false },
  IQ: { name: "Iraq", length: 23, sepa: false },
  IS: { name: "Iceland", length: 26, sepa: true },
  IT: { name: "Italy", length: 27, sepa: true },
  JO: { name: "Jordan", length: 30, sepa: false },
  KW: { name: "Kuwait", length: 30, sepa: false },
  KZ: { name: "Kazakhstan", length: 20, sepa: false },
  LB: { name: "Lebanon", length: 28, sepa: false },
  LC: { name: "Saint Lucia", length: 32, sepa: false },
  LI: { name: "Liechtenstein", length: 21, sepa: true },
  LT: { name: "Lithuania", length: 20, sepa: true },
  LU: { name: "Luxembourg", length: 20, sepa: true },
  LV: { name: "Latvia", length: 21, sepa: true },
  LY: { name: "Libya", length: 25, sepa: false },
  MC: { name: "Monaco", length: 27, sepa: true },
  MD: { name: "Moldova", length: 24, sepa: true },
  ME: { name: "Montenegro", length: 22, sepa: true },
  MK: { name: "North Macedonia", length: 19, sepa: true },
  MN: { name: "Mongolia", length: 20, sepa: false },
  MR: { name: "Mauritania", length: 27, sepa: false },
  MT: { name: "Malta", length: 31, sepa: true },
  MU: { name: "Mauritius", length: 30, sepa: false },
  NI: { name: "Nicaragua", length: 28, sepa: false },
  NL: { name: "Netherlands", length: 18, sepa: true },
  NO: { name: "Norway", length: 15, sepa: true },
  OM: { name: "Oman", length: 23, sepa: false },
  PK: { name: "Pakistan", length: 24, sepa: false },
  PL: { name: "Poland", length: 28, sepa: true },
  PS: { name: "Palestine", length: 29, sepa: false },
  PT: { name: "Portugal", length: 25, sepa: true },
  QA: { name: "Qatar", length: 29, sepa: false },
  RO: { name: "Romania", length: 24, sepa: true },
  RS: { name: "Serbia", length: 22, sepa: true },
  RU: { name: "Russia", length: 33, sepa: false },
  SA: { name: "Saudi Arabia", length: 24, sepa: false },
  SC: { name: "Seychelles", length: 31, sepa: false },
  SD: { name: "Sudan", length: 18, sepa: false },
  SE: { name: "Sweden", length: 24, sepa: true },
  SI: { name: "Slovenia", length: 19, sepa: true },
  SK: { name: "Slovakia", length: 24, sepa: true },
  SM: { name: "San Marino", length: 27, sepa: true },
  SO: { name: "Somalia", length: 23, sepa: false },
  ST: { name: "Sao Tome and Principe", length: 25, sepa: false },
  SV: { name: "El Salvador", length: 28, sepa: false },
  TL: { name: "Timor-Leste", length: 23, sepa: false },
  TN: { name: "Tunisia", length: 24, sepa: false },
  TR: { name: "Türkiye", length: 26, sepa: false },
  UA: { name: "Ukraine", length: 29, sepa: false },
  VA: { name: "Vatican City", length: 22, sepa: true },
  VG: { name: "British Virgin Islands", length: 24, sepa: false },
  XK: { name: "Kosovo", length: 20, sepa: false },
  YE: { name: "Yemen", length: 30, sepa: false },
};

const PREFIX = /^IBAN\s*:?\s*/i;
/** Separators people paste: spaces from the print format, hyphens and dots from forms. */
const SEPARATORS = /[\s\-.]/g;
const MIN_LENGTH = 5;
const MAX_LENGTH = 34;
const MAX_TRANSPOSITIONS = 5;

/**
 * ISO 7064 MOD 97-10 over an IBAN rearranged with its first four characters
 * at the end, letters counting as 10 to 35. Works digit by digit, so the
 * number never overflows.
 */
function mod97(rearranged: string): number {
  let remainder = 0;
  for (const char of rearranged) {
    const value = char <= "9" ? char : String(char.charCodeAt(0) - 55);
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder;
}

function passesChecksum(iban: string): boolean {
  return mod97(iban.slice(4) + iban.slice(0, 4)) === 1;
}

/** The two check digits that make `countryCode` + digits + `bban` pass. */
export function computeCheckDigits(countryCode: string, bban: string): string {
  return String(98 - mod97(`${bban}${countryCode}00`)).padStart(2, "0");
}

export function formatIban(electronic: string): string {
  return electronic.replace(/(.{4})(?=.)/g, "$1 ");
}

function findTranspositions(iban: string): string[] {
  const found = new Set<string>();
  for (let i = 2; i < iban.length - 1; i++) {
    if (iban[i] === iban[i + 1]) continue;
    const swapped = iban.slice(0, i) + iban[i + 1] + iban[i] + iban.slice(i + 2);
    if (!/^\d\d$/.test(swapped.slice(2, 4))) continue;
    if (passesChecksum(swapped)) found.add(swapped);
    if (found.size === MAX_TRANSPOSITIONS) break;
  }
  return [...found];
}

/**
 * Validates an International Bank Account Number (ISO 13616): the country
 * code, the length that country uses and the MOD 97 check digits. Input in
 * print format, with an "IBAN" prefix or in lower case is accepted. Input that
 * cannot be an IBAN at all is an error; an IBAN that fails a check is a result
 * with `valid: false` and the reasons, so the UI can still show its parts.
 */
export function validateIban(input: string): ToolResult<IbanResult | null> {
  const trimmed = input.trim();
  if (trimmed === "") return ok(null);

  const electronic = trimmed.replace(PREFIX, "").replace(SEPARATORS, "").toUpperCase();
  const invalid = electronic.match(/[^A-Z0-9]/);
  if (invalid) {
    return err(`"${invalid[0]}" cannot appear in an IBAN, which uses only letters A-Z and digits 0-9.`);
  }
  if (electronic.length < MIN_LENGTH) {
    return err(`An IBAN starts with a two-letter country code and two check digits, then the account number; "${electronic}" is too short.`);
  }
  if (!/^[A-Z]{2}/.test(electronic)) {
    return err(`An IBAN starts with a two-letter country code, such as DE or GB, not "${electronic.slice(0, 2)}".`);
  }
  if (!/^[A-Z]{2}\d\d/.test(electronic)) {
    return err(`The two characters after the country code are check digits, so they must be digits, not "${electronic.slice(2, 4)}".`);
  }

  const countryCode = electronic.slice(0, 2);
  const checkDigits = electronic.slice(2, 4);
  const bban = electronic.slice(4);
  const country = IBAN_COUNTRIES[countryCode] ?? null;
  const problems: string[] = [];

  if (!country) {
    problems.push(`${countryCode} is not a country that issues IBANs, so no bank will accept this one.`);
    if (electronic.length > MAX_LENGTH) {
      problems.push(`IBANs have at most ${MAX_LENGTH} characters; this one has ${electronic.length}.`);
    }
  } else if (electronic.length !== country.length) {
    const diff = electronic.length - country.length;
    const amount = `${Math.abs(diff)} character${Math.abs(diff) === 1 ? "" : "s"}`;
    problems.push(
      `${country.name} IBANs have ${country.length} characters; this one has ${electronic.length}, ${amount} too ${diff > 0 ? "many" : "few"}.`,
    );
  }
  const lengthOk = country !== null && electronic.length === country.length;

  const checksumOk = passesChecksum(electronic);
  let expectedCheckDigits: string | null = null;
  if (!checksumOk) {
    // Check digits for a country that issues no IBANs would only mislead.
    if (country) expectedCheckDigits = computeCheckDigits(countryCode, bban);
    problems.push("The check digits do not match the rest of the IBAN, so at least one character is wrong.");
  } else if (checkDigits === "00" || checkDigits === "01" || checkDigits === "99") {
    expectedCheckDigits = computeCheckDigits(countryCode, bban);
    problems.push(`Check digits ${checkDigits} are never issued; the standard uses 02 to 98, which here is ${expectedCheckDigits}.`);
  }

  return ok({
    electronic,
    printed: formatIban(electronic),
    countryCode,
    country,
    checkDigits,
    bban,
    valid: problems.length === 0,
    problems,
    expectedCheckDigits,
    transpositions: checksumOk || !lengthOk ? [] : findTranspositions(electronic).map(formatIban),
  });
}
