import type { ToolContent } from "@/content/types";

export const ibanValidatorContent: ToolContent = {
  howToUse: [
    "Paste an IBAN in any form: grouped in fours as printed on a statement, in one block as stored in a database, in lower case or with an IBAN: prefix.",
    "The tool checks the three things a bank checks before it accepts an IBAN: that the country issues IBANs, that the length matches that country's format, and that the MOD 97 check digits agree with the rest. It then shows the country, check digits and national account number (BBAN) separately, with both the print and electronic formats to copy.",
    "When the checksum fails, you see the check digits that account number would need and any IBAN one swap of neighbouring characters away that passes, the most common typing mistake. Everything runs in your browser; nothing you paste is sent anywhere.",
  ],
  examples: [
    {
      title: "A valid German IBAN",
      note: "The standard's textbook example, in print format.",
      input: "DE89 3704 0044 0532 0130 00",
      output: "Valid · Germany, 22 characters, SEPA · check digits 89 · BBAN 370400440532013000.",
    },
    {
      title: "Two characters swapped",
      note: "Swapping neighbouring digits breaks the checksum, and the tool finds the swap.",
      input: "GB82 WEST 1234 5698 7654 23",
      output: "Invalid: the check digits do not match · suggestions include GB82 WEST 1234 5698 7654 32.",
    },
    {
      title: "A digit missing",
      note: "Each country's IBANs have one fixed length, so a dropped digit shows up before the checksum.",
      input: "DE89 3704 0044 0532 0130 0",
      output: "Invalid: Germany IBANs have 22 characters; this one has 21, 1 character too few.",
    },
    {
      title: "Not an IBAN country",
      note: "Some countries, the United States among them, use other account formats and issue no IBANs.",
      input: "US12 3456 7890 1234",
      output: "Invalid: US is not a country that issues IBANs.",
    },
  ],
  faq: [
    {
      question: "What is an IBAN made of?",
      answer:
        "An International Bank Account Number (ISO 13616) is a two-letter ISO country code, two check digits and the Basic Bank Account Number (BBAN), the national account number in a format each country defines. The BBAN usually holds a bank code, often a branch code, and the account number, and can contain letters as well as digits. An IBAN has at most 34 characters, and every IBAN from one country has the same length.",
    },
    {
      question: "How are the check digits calculated?",
      answer:
        "The IBAN uses ISO 7064 MOD 97-10. Move the first four characters to the end, replace every letter with a number (A is 10, B is 11 and so on to Z at 35), and read the result as one large integer: for a valid IBAN it leaves a remainder of 1 when divided by 97. To create the check digits, put 00 in their place, compute the remainder and subtract it from 98. The method catches every single wrong character and almost every swap of two neighbouring characters.",
    },
    {
      question: "Does a valid IBAN mean the account exists?",
      answer:
        "No. A valid IBAN has the right structure and check digits, which catches typing mistakes, but only the bank can tell whether the account is open and who owns it. Many countries add their own national check digit inside the BBAN, which this tool does not verify, and in Europe payment providers offer a Verification of Payee check that compares the name with the account before a transfer is sent.",
    },
    {
      question: "What is the difference between the print and electronic formats?",
      answer:
        "The electronic format is what payment files, APIs and databases should store: capital letters and digits with no spaces. The print format splits the same IBAN into groups of four separated by spaces so people can read and type it. Forms should accept both and strip the spaces before validating, as this tool does.",
    },
    {
      question: "What do IBAN, BIC and SEPA have to do with each other?",
      answer:
        "The IBAN identifies an account and the BIC (also called the SWIFT code) identifies a bank. SEPA, the Single Euro Payments Area, is the set of countries where euro credit transfers and direct debits work the same way; inside SEPA the IBAN alone is enough and the BIC is optional. Several countries outside the European Union, such as Switzerland, Norway and the United Kingdom, take part in SEPA, while many IBAN countries in the Middle East, Africa and Latin America do not.",
    },
  ],
};
