import type { Dispatch, SetStateAction } from "react";
import type { CarClass } from "@/lib/domain";
import availabilityStyles from "../Availability.module.css";

export type Extension = "OC" | "EVO";

export type GarageFilters = {
  search: string;
  classes: CarClass[];
  stars: number[];
  extensions: Extension[];
};

export const EMPTY_FILTERS: GarageFilters = { search: "", classes: [], stars: [], extensions: [] };

function FilterRow<T extends string | number>({ label, options, selected, onChange, format = String }: {
  label: string;
  options: readonly T[];
  selected: T[];
  onChange: (next: T[]) => void;
  format?: (option: T) => string;
}) {
  return (
    <div className={availabilityStyles.garageFilterRow}>
      <span className={availabilityStyles.garageFilterLabel}>{label}</span>
      <div className={availabilityStyles.garageFilterOptions}>
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button key={option} type="button" aria-pressed={active}
              className={active ? availabilityStyles.filterActive : ""}
              onClick={() => onChange(active ? selected.filter((item) => item !== option) : [...selected, option])}>
              {format(option)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  filters: GarageFilters;
  setFilters: Dispatch<SetStateAction<GarageFilters>>;
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
};

export function GarageToolbar({ filters, setFilters, open, setOpen }: Props) {
  const set = (changes: Partial<GarageFilters>) => setFilters((current) => ({ ...current, ...changes }));

  return (
    <div className={availabilityStyles.garageToolbar}>
      <div className={availabilityStyles.garageSearch}>
        <input type="search" value={filters.search} onChange={(event) => set({ search: event.target.value })}
          placeholder="SEARCH CAR BRAND OR NAME..." aria-label="Search cars by brand or name" />
        {filters.search && (
          <button type="button" onClick={() => set({ search: "" })} aria-label="Clear search">clear</button>
        )}
      </div>

      <div className={availabilityStyles.garageFilterDropdown}>
        <button type="button" className={availabilityStyles.garageFilterToggle} aria-label="Toggle garage filters"
          aria-expanded={open} title="Filters" onClick={() => setOpen((current) => !current)}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5h16l-6.5 7.5v5l-3 1.5v-6.5L4 5z" />
          </svg>
        </button>

        {open && (
          <div className={availabilityStyles.garageFilterRows}>
            <FilterRow<CarClass> label="CLASSES" options={["D", "C", "B", "A", "S"]}
              selected={filters.classes} onChange={(classes) => set({ classes })} />
            <FilterRow<number> label="STARS" options={[1, 2, 3, 4, 5, 6]} format={(star) => `${star}★`}
              selected={filters.stars} onChange={(stars) => set({ stars })} />
            <FilterRow<Extension> label="EXTENSIONS" options={["OC", "EVO"]}
              selected={filters.extensions} onChange={(extensions) => set({ extensions })} />
          </div>
        )}
      </div>
    </div>
  );
}
