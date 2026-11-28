/** Decode the historical formats used to store Garmin raw stress readings. */
export function parseStressMeasurementValue(value: string): unknown[] {
  let cleaned = value.trim();
  if (cleaned.startsWith('{"{') || cleaned.startsWith('{"{\\"')) {
    cleaned = `[${cleaned.substring(1, cleaned.length - 1)}]`;
  }
  cleaned = cleaned.replace(/\\"/g, '"').replace(/"(\{.*?\})"/g, '$1');
  if (cleaned.match(/\}\s*\{/)) {
    cleaned = `[${cleaned.replace(/\}\s*\{/g, '},{')}]`;
  }
  const parsed: unknown = JSON.parse(cleaned);
  return Array.isArray(parsed) ? parsed.flat() : [parsed];
}
