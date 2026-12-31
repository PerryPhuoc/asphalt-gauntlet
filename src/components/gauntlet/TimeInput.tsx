import { useRef, type ChangeEvent, type KeyboardEvent } from "react";
import { type TimeSegments } from "@/lib/time";
import styles from "@/app/page.module.css";
import { type TrackSlot } from "./shared";

export function TimeInput({
  value,
  onChange,
  slotNumber,
}: {
  value: TrackSlot;
  onChange: (time: TimeSegments, hasTypedInput: boolean) => void;
  slotNumber: number;
}) {
  const minutesRef = useRef<HTMLInputElement>(null);
  const secondsRef = useRef<HTMLInputElement>(null);
  const millisecondsRef = useRef<HTMLInputElement>(null);

  function update(segment: keyof TimeSegments, rawValue: string) {
    const nextValue = rawValue.replace(/\D/g, "").slice(
      0,
      segment === "minutes" ? 1 : segment === "seconds" ? 2 : 3,
    );
    const next = { ...value.time, [segment]: nextValue };
    onChange(next, true);

    if (segment === "minutes" && nextValue.length === 1) {
      secondsRef.current?.focus();
    } else if (segment === "seconds" && nextValue.length === 2) {
      millisecondsRef.current?.focus();
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    segment: keyof TimeSegments,
  ) {
    if (event.key !== "Backspace") return;
    if (value.time[segment] !== "") return;
    if (segment === "milliseconds") secondsRef.current?.focus();
    if (segment === "seconds") minutesRef.current?.focus();
  }

  function handleChange(
    event: ChangeEvent<HTMLInputElement>,
    segment: keyof TimeSegments,
  ) {
    update(segment, event.target.value);
  }

  return (
    <div className={styles.timeInput} aria-label={`Target time for track slot ${slotNumber}`}>
      <input
        ref={minutesRef}
        aria-label="Minutes"
        inputMode="numeric"
        maxLength={1}
        placeholder="M"
        value={value.time.minutes}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "minutes")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "minutes")}
      />
      <span>:</span>
      <input
        ref={secondsRef}
        aria-label="Seconds"
        inputMode="numeric"
        maxLength={2}
        placeholder="SS"
        value={value.time.seconds}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "seconds")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "seconds")}
      />
      <span>.</span>
      <input
        ref={millisecondsRef}
        aria-label="Milliseconds"
        inputMode="numeric"
        maxLength={3}
        placeholder="mmm"
        value={value.time.milliseconds}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "milliseconds")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "milliseconds")}
      />
    </div>
  );
}
