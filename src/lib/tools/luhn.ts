import { err, ok, type ToolResult } from "./result";

export type CardNetwork = {
  name: string;
  /** The number lengths this network issues. */
  lengths: number[];
  /** Set when some of the network's numbers do not use a Luhn check digit. */
  note?: string;
};

export type LuhnStep = {
  digit: number;
  /** Every second digit from the right, the check digit not counted, is doubled. */
  doubled: boolean;
  /** What the digit adds to the sum: itself, or its double with 9 taken off above 9. */
  value: number;
};

export type LuhnResult = {
  /** The digits alone, separators removed. */
  digits: string;
  /** The digits in groups of four, as printed on a card. */
  grouped: string;
  valid: boolean;
  /** The last digit, which is the check digit when the number uses Luhn. */
  checkDigit: number;
  /** The check digit the other digits need; differs from `checkDigit` when invalid. */
  expectedCheckDigit: number;
  /** The Luhn sum over every digit, check digit included. Valid numbers sum to a multiple of 10. */
  sum: number;
  steps: LuhnStep[];
  /** The check digit to append if the whole input is a payload still missing its check digit. */
  appendDigit: number;
  /** The card network the leading digits belong to, when the length is a card number's. */
  network: CardNetwork | null;
  /** Whether the length is one the network issues; null without a network. */
  networkLengthOk: boolean | null;
  /** Numbers that differ by one swap of neighbouring digits and pass the check. */
  transpositions: string[];
};

type NetworkRule = CardNetwork & { ranges: [string, string][] };

/**
 * Issuer identification number (IIN) ranges of the major card networks.
 * Ranges are compared on as many leading digits as their bounds have, and the
 * first rule that matches wins, so narrower ranges come before broad ones.
 */
const NETWORKS: NetworkRule[] = [
  { name: "American Express", ranges: [["34", "34"], ["37", "37"]], lengths: [15] },
  { name: "Mir", ranges: [["2200", "2204"]], lengths: [16, 17, 18, 19] },
  { name: "Mastercard", ranges: [["51", "55"], ["2221", "2720"]], lengths: [16] },
  {
    name: "Maestro",
    ranges: [["5018", "5018"], ["5020", "5020"], ["5038", "5038"], ["5893", "5893"], ["6304", "6304"], ["6759", "6759"], ["6761", "6763"]],
    lengths: [12, 13, 14, 15, 16, 17, 18, 19],
  },
  { name: "JCB", ranges: [["3528", "3589"]], lengths: [16, 17, 18, 19] },
  { name: "Diners Club", ranges: [["300", "305"], ["3095", "3095"], ["36", "36"], ["38", "39"]], lengths: [14, 15, 16, 17, 18, 19] },
  { name: "Discover", ranges: [["6011", "6011"], ["644", "649"], ["65", "65"]], lengths: [16, 17, 18, 19] },
  {
    name: "UnionPay",
    ranges: [["62", "62"]],
    lengths: [16, 17, 18, 19],
    note: "Some UnionPay cards carry no Luhn check digit, so a failed check does not prove a UnionPay number wrong.",
  },
  { name: "Visa", ranges: [["4", "4"]], lengths: [13, 16, 19] },
];

/** Payment card numbers (ISO/IEC 7812) have 12 to 19 digits. */
const CARD_MIN = 12;
const CARD_MAX = 19;
const MIN_DIGITS = 2;
const MAX_DIGITS = 64;
const MAX_TRANSPOSITIONS = 5;
/** Spaces from the printed form, hyphens and dots from forms and documents. */
const SEPARATORS = /[\s\-.]/g;

function luhnValue(digit: number, doubled: boolean): number {
  if (!doubled) return digit;
  const twice = digit * 2;
  return twice > 9 ? twice - 9 : twice;
}

/** The Luhn sum of `digits`, doubling every second digit from the right starting with the last. */
function payloadSum(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const fromRight = digits.length - 1 - i;
    sum += luhnValue(Number(digits[i]), fromRight % 2 === 0);
  }
  return sum;
}

/** The digit that, appended to `payload`, makes it pass the Luhn check. */
export function luhnCheckDigit(payload: string): number {
  return (10 - (payloadSum(payload) % 10)) % 10;
}

/** Whether a string of digits, its check digit last, passes the Luhn check. */
export function passesLuhn(digits: string): boolean {
  return digits.length >= MIN_DIGITS && luhnCheckDigit(digits.slice(0, -1)) === Number(digits[digits.length - 1]);
}

export function groupDigits(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** The card network whose IIN range the number starts with, or null. */
export function detectNetwork(digits: string): CardNetwork | null {
  for (const rule of NETWORKS) {
    for (const [low, high] of rule.ranges) {
      const prefix = digits.slice(0, low.length);
      if (prefix.length === low.length && prefix >= low && prefix <= high) {
        return rule.note ? { name: rule.name, lengths: rule.lengths, note: rule.note } : { name: rule.name, lengths: rule.lengths };
      }
    }
  }
  return null;
}

function findTranspositions(digits: string): string[] {
  const found = new Set<string>();
  for (let i = 0; i < digits.length - 1; i++) {
    if (digits[i] === digits[i + 1]) continue;
    const swapped = digits.slice(0, i) + digits[i + 1] + digits[i] + digits.slice(i + 2);
    if (passesLuhn(swapped)) found.add(swapped);
    if (found.size === MAX_TRANSPOSITIONS) break;
  }
  return [...found];
}

/**
 * Checks a number against the Luhn (mod 10) algorithm used by payment cards,
 * IMEIs and many national identifiers, and explains the sum step by step.
 * Card numbers in print format or with hyphens are accepted. Input that is not
 * a number is an error; a number that fails the check is a result with
 * `valid: false`, so the UI can still show the digit it needs.
 */
export function checkLuhn(input: string): ToolResult<LuhnResult | null> {
  const trimmed = input.trim();
  if (trimmed === "") return ok(null);

  const digits = trimmed.replace(SEPARATORS, "");
  const invalid = digits.match(/\D/);
  if (invalid) {
    return err(`"${invalid[0]}" is not a digit. The Luhn check works on numbers made of the digits 0-9 only.`);
  }
  if (digits.length < MIN_DIGITS) {
    return err("Enter at least two digits: the number's digits followed by its check digit.");
  }
  if (digits.length > MAX_DIGITS) {
    return err(`That is ${digits.length} digits; this tool checks numbers of up to ${MAX_DIGITS} digits.`);
  }

  const steps: LuhnStep[] = [...digits].map((char, i) => {
    const digit = Number(char);
    const doubled = (digits.length - 1 - i) % 2 === 1;
    return { digit, doubled, value: luhnValue(digit, doubled) };
  });
  const sum = steps.reduce((total, step) => total + step.value, 0);
  const valid = sum % 10 === 0;
  const isCardLength = digits.length >= CARD_MIN && digits.length <= CARD_MAX;
  const network = isCardLength ? detectNetwork(digits) : null;

  return ok({
    digits,
    grouped: groupDigits(digits),
    valid,
    checkDigit: Number(digits[digits.length - 1]),
    expectedCheckDigit: luhnCheckDigit(digits.slice(0, -1)),
    sum,
    steps,
    appendDigit: luhnCheckDigit(digits),
    network,
    networkLengthOk: network ? network.lengths.includes(digits.length) : null,
    transpositions: valid ? [] : findTranspositions(digits),
  });
}
