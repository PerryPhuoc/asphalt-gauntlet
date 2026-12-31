"use client";

import { useEffect, useMemo, useRef, useState, useTransition, useCallback } from "react";
import { type MapSummary, type TrackSummary } from "@/lib/domain";
import { applyAvailability, readAvailabilitySettings, subscribeAvailabilitySettings, type AvailabilityCandidate } from "@/lib/availability";
import { type PublicOptimizerCandidate } from "@/lib/public-data";
import { optimizeLineups, type OptimizerLineup, type OptimizerOutput } from "@/lib/optimizer";
import { EMPTY_TIME_SEGMENTS, parseVisitorTarget, type TimeSegments } from "@/lib/time";
import { getTiePackageSelectionKey, resolveTiePackageSelections } from "@/lib/tie-package-selection";
import styles from "@/app/page.module.css";
import availabilityStyles from "./Availability.module.css";
import { CarLoader } from "./gauntlet/CarLoader";
import { Garage } from "./gauntlet/Garage";
import { getTiePackageResolutionInput, ResultRow } from "./gauntlet/ResultRow";
import { emptySlots, type SelectedMemberState, type TrackSlot } from "./gauntlet/shared";
import { TrackPicker } from "./gauntlet/TrackPicker";
import { TrackSlots } from "./gauntlet/TrackSlots";
import { useAvailability } from "./gauntlet/useAvailability";

const EMPTY_OPTIMIZER_LINEUPS: OptimizerLineup[] = [];

type Props = {
  maps: MapSummary[];
  tracks: TrackSummary[];
  candidates: PublicOptimizerCandidate[];
};

export default function TrackSelection({ maps, tracks, candidates }: Props) {
  const [slots, setSlots] = useState<TrackSlot[]>(emptySlots);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const garage = useAvailability();
  const { availability, availabilityLoaded, toggleConfiguration } = garage;
  const [showAvailability, setShowAvailability] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<SelectedMemberState>({});
  const [resultHeight, setResultHeight] = useState<number | null>(null);
  const firstResultRef = useRef<HTMLDivElement>(null);
  const [worstFirst, setWorstFirst] = useState(false);
  const resultsViewportRef = useRef<HTMLDivElement>(null);
  const [isSorting, startSort] = useTransition();

  const trackById = useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);
  const availableCandidates = useMemo(() => {
    if (!availabilityLoaded) return [];
    return applyAvailability(
      candidates as (PublicOptimizerCandidate & AvailabilityCandidate)[],
      availability,
    ) as PublicOptimizerCandidate[];
  }, [availability, availabilityLoaded, candidates]);

  const candidateById = useMemo(
    () => new Map(availableCandidates.map((candidate) => [candidate.recordId, candidate])),
    [availableCandidates],
  );

  const selectedTrackIds = slots.flatMap((slot) => slot.trackId ? [slot.trackId] : []);
  const allTracksSelected = slots.every((slot) => slot.trackId !== null);
  const targetTimes = useMemo(() => slots.map((slot) => {
    try {
      return parseVisitorTarget(slot.time, slot.hasTypedInput);
    } catch {
      return null;
    }
  }), [slots]);
  const activeTargetCount = targetTimes.filter((time) => time !== null).length;

  const query = useMemo(
    () => ({ slots, targetTimes, availableCandidates }),
    [slots, targetTimes, availableCandidates],
  );
  const [applied, setApplied] = useState(query);
  const isCalculating = allTracksSelected && query !== applied;
  
  useEffect(() => {
    const timer = setTimeout(() => setApplied(query), 600);
    return () => clearTimeout(timer);
  }, [query]);
  
  const optimizerOutput: OptimizerOutput | null = useMemo(() => {
    if (!applied.slots.every((slot) => slot.trackId !== null)) return null;
    return optimizeLineups({
      tracks: applied.slots.map((slot, index) => ({
        trackId: slot.trackId as string,
        targetTimeMs: applied.targetTimes[index],
      })),
      candidates: applied.availableCandidates,
    });
  }, [applied]);

  const lineups = optimizerOutput?.lineups ?? EMPTY_OPTIMIZER_LINEUPS;
  const displayLineups = useMemo(
    () =>
      worstFirst
        ? [...lineups].sort(
            (a, b) => b.distinctCarCount - a.distinctCarCount || b.rank - a.rank,
          )
        : lineups,
    [lineups, worstFirst],
  );
  const [fog, setFog] = useState({ top: false, bottom: false });

  const updateFog = useCallback(() => {
    const el = resultsViewportRef.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 4;
    setFog((c) => (c.top === top && c.bottom === bottom ? c : { top, bottom }));
  }, []);

  useEffect(() => {
    const el = resultsViewportRef.current;
    if (!el) return;
  
    const frame = requestAnimationFrame(updateFog);
    const observer = new ResizeObserver(updateFog);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
  
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });
    
  const selectedTrackNames = applied.slots.map((slot) =>
    slot.trackId
      ? trackById.get(slot.trackId)?.name ?? "UNKNOWN TRACK"
      : "SELECT TRACK",
  );

  useEffect(
    () =>
      subscribeAvailabilitySettings(() => {
        const latestAvailability = readAvailabilitySettings();
        const availableRecordIds = new Set(
          applyAvailability(
            candidates as (PublicOptimizerCandidate & AvailabilityCandidate)[],
            latestAvailability,
          )
            .filter((candidate) => candidate.isAvailable)
            .map((candidate) => candidate.recordId),
        );

        setSelectedMembers((current) => {
          const next = { ...current };
          for (const lineup of lineups) {
            const resolution = resolveTiePackageSelections(
              getTiePackageResolutionInput(
                lineup,
                current,
                availableRecordIds,
              ),
            );
            for (const assignment of lineup.assignments) {
              if (assignment.kind !== "tie-package") continue;
              const packageId = assignment.tiePackage.id;
              const key = getTiePackageSelectionKey(lineup.identity, packageId);
              const recordId = current[key];
              if (
                recordId &&
                resolution.visitorSelections[packageId] !== recordId
              ) {
                next[key] = "";
              }
            }
          }

          if (
            Object.keys(current).length === Object.keys(next).length &&
            Object.keys(current).every((key) => current[key] === next[key])
          ) {
            return current;
          }
          return next;
        });
      }),
    [candidates, lineups],
  );

  useEffect(() => {
    const element = firstResultRef.current;
    if (!element || lineups.length === 0) {
      setResultHeight(null);
      return;
    }
    const updateHeight = () => {
      const rowHeight = element.getBoundingClientRect().height;
      if (rowHeight <= 0) return;
      const visibleRows = Math.min(lineups.length, 3);
      setResultHeight(Math.ceil(rowHeight * visibleRows + 14 * (visibleRows - 1)));
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, [lineups.length, optimizerOutput, worstFirst]);

  function updateSlotTime(index: number, time: TimeSegments, hasTypedInput: boolean) {
    setSlots((current) => current.map((slot, slotIndex) =>
      slotIndex === index ? { ...slot, time, hasTypedInput } : slot,
    ));
  }

  function chooseTrack(trackId: string) {
    if (pickerSlot === null) return;
    setSlots((current) => current.map((slot, index) =>
      index === pickerSlot ? { ...slot, trackId } : slot,
    ));
    setPickerSlot(null);
  }

  function clearTrack(index: number) {
    setSlots((current) => current.map((slot, slotIndex) =>
      slotIndex === index ? { ...slot, trackId: null, time: { ...EMPTY_TIME_SEGMENTS }, hasTypedInput: false } : slot,
    ));
  }

  function toggleOrder() {
    startSort(() => setWorstFirst((current) => !current));
    resultsViewportRef.current?.scrollTo({ top: 0 });
  }

  function selectTieMember(key: string, recordId: string) {
    setSelectedMembers((current) => ({ ...current, [key]: recordId }));
  }

  const canShowResults = allTracksSelected && optimizerOutput !== null;
  const notification = optimizerOutput?.notification ?? null;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brandMark}>
          <img src="/images/gauntlet-badge.png" alt="ALU Gauntlet" />
        </div>
        <div className={styles.brandCopy}>
          <p className={styles.eyebrow}>AGLO - ALU Gauntlet Lineup Optimizer</p>
          <h1>GAUNTLET</h1>
          <p>Find the strongest recorded combinations for your target times.</p>
        </div>
        <div className={availabilityStyles.headerActions}>
          <button
            className={availabilityStyles.availabilityToggle}
            type="button"
            aria-expanded={showAvailability}
            onClick={() => setShowAvailability((value) => !value)}
          >{showAvailability ? (
            "CLOSE GARAGE"
          ) : (
            <>
              <svg
                xmlns="http://w3.org"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
                color="yellow"
              >
                <path d="M16.5 6.5h-9c-.8 0-1.5.5-1.8 1.2L4.2 11l-1.9 1.1A1.5 1.5 0 0 0 1.5 13.4V17a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-.8h13v.8a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3.6a1.5 1.5 0 0 0-.8-1.3L19.8 11l-1.5-3.3a2 2 0 0 0-1.8-1.2zM8 8h8l1.2 2.8H6.8L8 8zm-4.5 5.2 3.2 1v1H3.5v-2zm5.5 1h6v1.3H9v-1.3zm11.5 1h-3.2v-1l3.2-1v2z" />
              </svg>
              GARAGE
            </>
          )}
          </button>
        </div>
      </header>

      <Garage
        {...garage}
        open={showAvailability}
        onClose={() => setShowAvailability(false)}
        candidates={candidates}
      />

      <TrackSlots
        slots={slots}
        trackById={trackById}
        onPick={setPickerSlot}
        onClear={clearTrack}
        onTimeChange={updateSlotTime}
      />

      <section className={styles.resultsSection} aria-labelledby="results-title">
        {isCalculating && <CarLoader />}
        <div className={styles.sectionHeading}>
          <div><span>02</span><h2 id="results-title">RECOMMENDED LINEUPS</h2></div>
          <p>
            {canShowResults
              ? activeTargetCount === 0
              : "AWAITING INPUT"}
          </p>
          {availabilityLoaded && lineups.length > 1 && (
            <button type="button" className={styles.sortToggle} onClick={toggleOrder} disabled={isSorting}>
              {isSorting ? <span className={styles.spinner} /> : "⇅"}{" "}
              {worstFirst ? "WORST → BEST" : "BEST → WORST"}
            </button>
          )}
        </div>
        <div className={styles.resultsFrame} data-top={fog.top} data-bottom={fog.bottom}>
          <div
            ref={resultsViewportRef}
            className={styles.resultsViewport}
            style={resultHeight ? { height: `${resultHeight}px` } : undefined}
          >
            {!availabilityLoaded && (
              <div className={styles.resultsPlaceholder}>LOADING SAVED AVAILABILITY...</div>
            )}
            {availabilityLoaded && !allTracksSelected && (
              <div className={styles.resultsPlaceholder}>SELECT FIVE DISTINCT TRACKS TO CONTINUE.</div>
            )}
            {availabilityLoaded && canShowResults && lineups.length > 0 && (
              <div className={styles.resultsList}>
                {displayLineups.map((lineup, index) => (
                  <div ref={index === 0 ? firstResultRef : undefined} key={lineup.identity}>
                    <ResultRow
                      lineup={lineup}
                      selectedMembers={selectedMembers}
                      candidateById={candidateById}
                      selectedTrackNames={selectedTrackNames}
                      onSelectTieMember={selectTieMember}
                      onDisableCar={toggleConfiguration}
                    />
                  </div>
                ))}
              </div>
            )}
            {availabilityLoaded && canShowResults && lineups.length === 0 && notification && (
              <div className={styles.notification} role="status">
                <span>NO LINEUP AVAILABLE</span>
                <strong>{notification.message}</strong>
              </div>
            )}
            {availabilityLoaded && canShowResults && lineups.length === 0 && !notification && (
              <div className={styles.resultsPlaceholder}>NO LINEUPS AVAILABLE.</div>
            )}
          </div>
        </div>
      </section>

      {pickerSlot !== null && (
        <TrackPicker
          maps={maps}
          tracks={tracks}
          selectedTrackIds={selectedTrackIds.filter((id) => id !== slots[pickerSlot]?.trackId)}
          onSelect={chooseTrack}
          onClose={() => setPickerSlot(null)}
        />
      )}

      {!availabilityLoaded && <span className={styles.srOnly}>Loading saved availability...</span>}
    </div>
  );
}
