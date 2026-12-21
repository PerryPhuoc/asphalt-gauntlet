/** Time input and display helpers. All internal values are integer milliseconds. */

export interface TimeSegments {
  minutes: string;
  seconds: string;
  milliseconds: string;
}

export const EMPTY_TIME_SEGMENTS: Readonly<TimeSegments> = Object.freeze({
  minutes: "",
  seconds: "",
  milliseconds: "",
});

function readDigits(
  value: string,
  segmentName: keyof TimeSegments,
  maximumLength: number,
): string {
  const normalized = value.trim();

  if (!/^\d*$/.test(normalized)) {
    throw new Error(`${segmentName} must contain digits only.`);
  }

  if (normalized.length > maximumLength) {
    throw new Error(`${segmentName} may contain at most ${maximumLength} digit(s).`);
  }

  return normalized;
}

/**
 * Parse M : SS . MMM segments into milliseconds.
 * Missing segments are zero; short millisecond values are right-padded:
 * "3" -> 300ms and "12" -> 120ms.
 */
export function parseTimeSegments(segments: TimeSegments): number {
  const minutesText = readDigits(segments.minutes, "minutes", 1);
  const secondsText = readDigits(segments.seconds, "seconds", 2);
  const millisecondsText = readDigits(segments.milliseconds, "milliseconds", 3);

  const minutes = minutesText === "" ? 0 : Number(minutesText);
  const seconds = secondsText === "" ? 0 : Number(secondsText);
  const milliseconds =
    millisecondsText === "" ? 0 : Number(millisecondsText.padEnd(3, "0"));

  if (seconds > 59) {
    throw new Error("seconds must be between 00 and 59.");
  }

  return minutes * 60_000 + seconds * 1_000 + milliseconds;
}

/** Parse a display-formatted M:SS.mmm value. */
export function parseTimeString(value: string): number {
  const match = /^(\d+):(\d{1,2})\.(\d{1,3})$/.exec(value.trim());

  if (!match) {
    throw new Error('Time must use the format M:SS.mmm (for example, "0:25.123").');
  }

  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  const milliseconds = Number(match[3].padEnd(3, "0"));

  if (!Number.isSafeInteger(minutes) || seconds > 59) {
    throw new Error("Time contains an out-of-range value.");
  }

  return minutes * 60_000 + seconds * 1_000 + milliseconds;
}

/** Format non-negative integer milliseconds as M:SS.mmm. */
export function formatTimeMs(timeMs: number): string {
  if (!Number.isSafeInteger(timeMs) || timeMs < 0) {
    throw new Error("timeMs must be a non-negative safe integer.");
  }

  const minutes = Math.floor(timeMs / 60_000);
  const seconds = Math.floor((timeMs % 60_000) / 1_000);
  const milliseconds = timeMs % 1_000;

  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(
    milliseconds,
  ).padStart(3, "0")}`;
}

/**
 * Convert visitor segments to an optional target.
 * Focus alone is represented by hasTypedInput=false and never activates it.
 * A typed zero is also inactive, as required by the visitor input rules.
 */
export function parseVisitorTarget(
  segments: TimeSegments,
  hasTypedInput: boolean,
): number | null {
  if (!hasTypedInput) {
    return null;
  }

  const parsed = parseTimeSegments(segments);
  return parsed === 0 ? null : parsed;
}

/** Validate the Record invariant: average time may equal, but not beat, best time. */
export function validateRecordTimes(
  bestTimeMs: number,
  averageTimeMs: number,
): void {
  if (!Number.isSafeInteger(bestTimeMs) || bestTimeMs <= 0) {
    throw new Error("Best time must be a positive integer number of milliseconds.");
  }

  if (!Number.isSafeInteger(averageTimeMs) || averageTimeMs < bestTimeMs) {
    throw new Error("Average time must be an integer greater than or equal to best time.");
  }
}
