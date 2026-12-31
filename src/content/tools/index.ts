import type { ToolContent } from "@/content/types";
import { acceptHeaderParserContent } from "./accept-header-parser";
import { contentDispositionParserContent } from "./content-disposition-parser";
import { contentTypeParserContent } from "./content-type-parser";
import { forwardedHeaderParserContent } from "./forwarded-header-parser";
import { serverTimingParserContent } from "./server-timing-parser";
import { rangeHeaderParserContent } from "./range-header-parser";
import { wwwAuthenticateParserContent } from "./www-authenticate-parser";
import { structuredFieldParserContent } from "./structured-field-parser";
import { ibanValidatorContent } from "./iban-validator";
import { luhnCheckerContent } from "./luhn-checker";
import { traceparentParserContent } from "./traceparent-parser";
import { ipv6ExpanderContent } from "./ipv6-expander";
import { punycodeConverterContent } from "./punycode-converter";
import { jsonPointerContent } from "./json-pointer";
import { jsonPatchContent } from "./json-patch";
import { jsonMergePatchContent } from "./json-merge-patch";
import { base32Content } from "./base32-encoder-decoder";
import { basicAuthContent } from "./basic-auth-header";
import { base64Content } from "./base64-encoder-decoder";
import { cacheControlParserContent } from "./cache-control-parser";
import { caseConverterContent } from "./case-converter";
import { chmodCalculatorContent } from "./chmod-calculator";
import { colorConverterContent } from "./color-converter";
import { cookieParserContent } from "./cookie-parser";
import { cronParserContent } from "./cron-parser";
import { cspParserContent } from "./csp-parser";
import { csvJsonContent } from "./csv-json-converter";
import { curlToFetchContent } from "./curl-to-fetch";
import { dataSizeConverterContent } from "./data-size-converter";
import { diffCheckerContent } from "./diff-checker";
import { envJsonContent } from "./env-json-converter";
import { hashGeneratorContent } from "./hash-generator";
import { hmacGeneratorContent } from "./hmac-generator";
import { hstsParserContent } from "./hsts-parser";
import { htmlEntitiesContent } from "./html-entity-encoder-decoder";
import { httpStatusCodesContent } from "./http-status-codes";
import { isoDurationConverterContent } from "./iso-duration-converter";
import { jsonEscapeContent } from "./json-escape-unescape";
import { jsonFormatterContent } from "./json-formatter";
import { jsonToTypescriptContent } from "./json-to-typescript";
import { jwtDecoderContent } from "./jwt-decoder";
import { jwtEncoderContent } from "./jwt-encoder";
import { linkHeaderParserContent } from "./link-header-parser";
import { loremIpsumGeneratorContent } from "./lorem-ipsum-generator";
import { markdownTableContent } from "./markdown-table-generator";
import { numberBaseContent } from "./number-base-converter";
import { passwordGeneratorContent } from "./password-generator";
import { permissionsPolicyParserContent } from "./permissions-policy-parser";
import { queryStringJsonContent } from "./query-string-json-converter";
import { regexTesterContent } from "./regex-tester";
import { semverCheckerContent } from "./semver-checker";
import { slugGeneratorContent } from "./slug-generator";
import { sortLinesContent } from "./sort-lines";
import { sriHashContent } from "./sri-hash-generator";
import { subnetCalculatorContent } from "./subnet-calculator";
import { textHexContent } from "./text-hex-converter";
import { timestampConverterContent } from "./timestamp-converter";
import { tokenCounterContent } from "./token-counter";
import { ulidGeneratorContent } from "./ulid-generator";
import { unicodeInspectorContent } from "./unicode-inspector";
import { urlEncoderContent } from "./url-encoder-decoder";
import { urlParserContent } from "./url-parser";
import { uuidGeneratorContent } from "./uuid-generator";
import { wordCounterContent } from "./word-counter";
import { yamlJsonContent } from "./yaml-json-converter";

/** Keyed by tool slug — a tool without content is caught by the registry test. */
export const TOOL_CONTENT: Record<string, ToolContent> = {
  "json-formatter": jsonFormatterContent,
  "base64-encoder-decoder": base64Content,
  "uuid-generator": uuidGeneratorContent,
  "ulid-generator": ulidGeneratorContent,
  "timestamp-converter": timestampConverterContent,
  "jwt-decoder": jwtDecoderContent,
  "regex-tester": regexTesterContent,
  "cron-parser": cronParserContent,
  "yaml-json-converter": yamlJsonContent,
  "case-converter": caseConverterContent,
  "slug-generator": slugGeneratorContent,
  "password-generator": passwordGeneratorContent,
  "diff-checker": diffCheckerContent,
  "jwt-encoder": jwtEncoderContent,
  "token-counter": tokenCounterContent,
  "url-encoder-decoder": urlEncoderContent,
  "hash-generator": hashGeneratorContent,
  "hmac-generator": hmacGeneratorContent,
  "sri-hash-generator": sriHashContent,
  "number-base-converter": numberBaseContent,
  "text-hex-converter": textHexContent,
  "base32-encoder-decoder": base32Content,
  "cookie-parser": cookieParserContent,
  "cache-control-parser": cacheControlParserContent,
  "csp-parser": cspParserContent,
  "hsts-parser": hstsParserContent,
  "permissions-policy-parser": permissionsPolicyParserContent,
  "link-header-parser": linkHeaderParserContent,
  "accept-header-parser": acceptHeaderParserContent,
  "content-disposition-parser": contentDispositionParserContent,
  "content-type-parser": contentTypeParserContent,
  "forwarded-header-parser": forwardedHeaderParserContent,
  "traceparent-parser": traceparentParserContent,
  "server-timing-parser": serverTimingParserContent,
  "range-header-parser": rangeHeaderParserContent,
  "www-authenticate-parser": wwwAuthenticateParserContent,
  "structured-field-parser": structuredFieldParserContent,
  "iban-validator": ibanValidatorContent,
  "luhn-checker": luhnCheckerContent,
  "ipv6-expander": ipv6ExpanderContent,
  "punycode-converter": punycodeConverterContent,
  "json-pointer": jsonPointerContent,
  "json-patch": jsonPatchContent,
  "json-merge-patch": jsonMergePatchContent,
  "basic-auth-header": basicAuthContent,
  "html-entity-encoder-decoder": htmlEntitiesContent,
  "color-converter": colorConverterContent,
  "csv-json-converter": csvJsonContent,
  "chmod-calculator": chmodCalculatorContent,
  "url-parser": urlParserContent,
  "subnet-calculator": subnetCalculatorContent,
  "sort-lines": sortLinesContent,
  "word-counter": wordCounterContent,
  "json-to-typescript": jsonToTypescriptContent,
  "json-escape-unescape": jsonEscapeContent,
  "semver-checker": semverCheckerContent,
  "unicode-inspector": unicodeInspectorContent,
  "data-size-converter": dataSizeConverterContent,
  "http-status-codes": httpStatusCodesContent,
  "curl-to-fetch": curlToFetchContent,
  "iso-duration-converter": isoDurationConverterContent,
  "markdown-table-generator": markdownTableContent,
  "env-json-converter": envJsonContent,
  "query-string-json-converter": queryStringJsonContent,
  "lorem-ipsum-generator": loremIpsumGeneratorContent,
};

export function getToolContent(slug: string): ToolContent {
  const content = TOOL_CONTENT[slug];
  if (!content) throw new Error(`No explainer content for tool: ${slug}`);
  return content;
}
