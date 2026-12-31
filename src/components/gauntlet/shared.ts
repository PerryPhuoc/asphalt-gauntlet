import { EMPTY_TIME_SEGMENTS, type TimeSegments } from "@/lib/time";

export const SLOT_COUNT = 5;

export type TrackSlot = {
  trackId: string | null;
  time: TimeSegments;
  hasTypedInput: boolean;
};

export type SelectedMemberState = Record<string, string>;

export function emptySlots(): TrackSlot[] {
  return Array.from({ length: SLOT_COUNT }, () => ({
    trackId: null,
    time: { ...EMPTY_TIME_SEGMENTS },
    hasTypedInput: false,
  }));
}
