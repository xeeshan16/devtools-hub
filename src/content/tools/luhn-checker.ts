import type { ToolContent } from "@/content/types";

export const luhnCheckerContent: ToolContent = {
  howToUse: [
    "Paste a number with a Luhn check digit: a payment card number in groups of four, a 15-digit IMEI, or any identifier that ends in a mod 10 check digit. Spaces, hyphens and dots are ignored.",
    "The tool says whether the number passes, shows the sum digit by digit with the doubled digits marked, and names the card network its leading digits belong to, with the lengths that network issues. When the check fails you see the check digit the other digits need and any number one swap of neighbouring digits away that passes.",
    "To create a check digit, paste the number without it: the tool shows the digit to append. Everything runs in your browser; nothing you paste is sent anywhere. Use published test card numbers, never a real card.",
  ],
  examples: [
    {
      title: "A test card number",
      note: "Payment providers publish this Visa number for sandboxes; it passes the check but is not a real card.",
      input: "4111 1111 1111 1111",
      output: "Passes · the digits sum to 30 · Visa, 16 digits.",
    },
    {
      title: "The last digit mistyped",
      note: "Luhn catches every single wrong digit, and the tool shows which check digit fits.",
      input: "4111 1111 1111 1112",
      output: "Fails · the digits sum to 31 · with these digits the last one would be 1, not 2.",
    },
    {
      title: "Two digits swapped",
      note: "Swapping neighbouring digits usually breaks the sum, and the tool finds the swaps that repair it.",
      input: "1411 1111 1111 1111",
      output: "Fails · suggestions include 4111 1111 1111 1111.",
    },
    {
      title: "Completing a number",
      note: "The textbook payload from the algorithm's usual description, still missing its check digit.",
      input: "7992739871",
      output: "Append 3 to make 79927398713, which passes.",
    },
  ],
  faq: [
    {
      question: "How does the Luhn algorithm work?",
      answer:
        "Starting from the rightmost digit, which is the check digit, double every second digit moving left. When a doubled digit is greater than 9, subtract 9 (the same as adding its two digits). Add everything up: the number is valid when the total is a multiple of 10. To create a check digit, run the same steps on the number without it, treating its last digit as one to double, and pick the digit that brings the total up to the next multiple of 10.",
    },
    {
      question: "Which numbers use a Luhn check digit?",
      answer:
        "Payment card numbers (ISO/IEC 7812), the IMEI numbers that identify mobile phones, Canadian Social Insurance Numbers, US National Provider Identifiers and many loyalty and gift card numbers. Other identifiers use different schemes: IBANs use MOD 97, ISBN-10 uses mod 11 and EAN barcodes use alternating weights of 1 and 3, so a Luhn check says nothing about them.",
    },
    {
      question: "Does passing the check mean a card is real?",
      answer:
        "No. The Luhn check only catches typing mistakes: about one random number in ten passes it. Whether a card exists, is active and belongs to the person paying is something only the issuing bank can say through an authorization. Card forms run Luhn first so customers can fix a typo before a payment is even attempted.",
    },
    {
      question: "What mistakes does Luhn miss?",
      answer:
        "It catches every single wrong digit and almost every swap of two neighbouring digits. The one swap it cannot see is 09 for 90 (or the reverse), because 0 and 9 add the same amount whether they are doubled or not. It also misses some twin errors such as 22 for 55, and anything that changes several digits at once may happen to keep the sum a multiple of 10.",
    },
    {
      question: "How is the card network worked out?",
      answer:
        "The first six to eight digits of a card number are the issuer identification number (IIN, often called the BIN). Each network owns ranges of them: Visa numbers start with 4, Mastercard with 51 to 55 or 2221 to 2720, American Express with 34 or 37, and so on. The tool matches the major ranges and the lengths each network issues; it does not look up the issuing bank, and some UnionPay cards have no Luhn digit at all.",
    },
  ],
};
