import { AdminDomainError } from "./errors";

export function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AdminDomainError("VALIDATION", `${fieldName} is required.`);
  }
  return value.trim();
}

export function requireOptionalString(value: unknown, fieldName: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new AdminDomainError("VALIDATION", `${fieldName} must be text.`);
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

export function requireEnumValue<const T extends readonly string[]>(
  value: unknown,
  allowedValues: T,
  fieldName: string,
): T[number] {
  if (typeof value !== "string" || !allowedValues.includes(value as T[number])) {
    throw new AdminDomainError("VALIDATION", `${fieldName} has an invalid value.`);
  }
  return value as T[number];
}

export function requirePositiveInteger(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new AdminDomainError("VALIDATION", `${fieldName} must be a positive integer.`);
  }
  return value;
}

export function requireNonNegativeInteger(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new AdminDomainError("VALIDATION", `${fieldName} must be a non-negative integer.`);
  }
  return value;
}

export function requireValidUrl(
  value: unknown,
  fieldName: string,
  protocols: readonly string[] = ["https:"],
): string {
  const input = requireNonEmptyString(value, fieldName);
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new AdminDomainError("VALIDATION", `${fieldName} must be a valid URL.`);
  }
  if (!protocols.includes(parsed.protocol)) {
    throw new AdminDomainError("VALIDATION", `${fieldName} must use ${protocols.join(" or ")}.`);
  }
  return parsed.toString();
}

export function requireUuid(value: unknown, fieldName: string): string {
  const input = requireNonEmptyString(value, fieldName);
  const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!pattern.test(input)) {
    throw new AdminDomainError("VALIDATION", `${fieldName} is invalid.`);
  }
  return input;
}
