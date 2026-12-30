import Link from "next/link";
import ui from "./SiteHeader.module.css";

type Props = { garageOpen: boolean; onToggleGarage: () => void };

export function SiteHeader({ garageOpen, onToggleGarage }: Props) {
  return (
    <header className={ui.bar}>
      <div className={ui.brand}><h1>AGLO</h1><small>ALU Gauntlet Lineup Optimizer · Unofficial fan tool</small></div>
      <nav className={ui.dock} aria-label="Site">
        <button type="button" aria-expanded={garageOpen} onClick={onToggleGarage}>
          {garageOpen ? "CLOSE" : "GARAGE"}
        </button>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
    </header>
  );
}
