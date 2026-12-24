import type { ReactNode } from "react";
import type { OrbitalForm } from "../../../lib/chem/orbitals";

/**
 * The orbitals' icons in Quick Add (docs/EDITOR-2D.md, *Orbital lobes*), drawn as its others are, on a 20-unit square: each the orbital
 * itself, its first phase solid and the other open. A hybrid's lobe behind grows from sp to sp3 as it does on the page, and each stands
 * another way, to be told apart at a glance; a bond's lies on its bond.
 */
export const ORBITAL_ICONS: Record<OrbitalForm, ReactNode> = {
  s: <circle cx="10" cy="10" r="5.4" fill="currentColor" />,
  p: (
    <>
      <path d="M10 10 C11.3 9, 13 7.3, 13 5 C13 3.5, 11.7 2.2, 10 2.2 C8.3 2.2, 7 3.5, 7 5 C7 7.3, 8.7 9, 10 10 Z" fill="currentColor" />
      <path d="M10 10 C8.7 11, 7 12.7, 7 15 C7 16.5, 8.3 17.8, 10 17.8 C11.7 17.8, 13 16.5, 13 15 C13 12.7, 11.3 11, 10 10 Z" />
    </>
  ),
  sp: (
    <>
      <path d="M6.3 10 C7.8 11.4, 10.2 13.4, 13.7 13.4 C16 13.4, 17.9 11.9, 17.9 10 C17.9 8.1, 16 6.6, 13.7 6.6 C10.2 6.6, 7.8 8.6, 6.3 10 Z" fill="currentColor" />
      <path d="M6.3 10 C5.8 9.2, 4.9 8, 3.6 8 C2.8 8, 2.1 8.9, 2.1 10 C2.1 11.1, 2.8 12, 3.6 12 C4.9 12, 5.8 10.8, 6.3 10 Z" />
    </>
  ),
  sp2: (
    <>
      <path d="M7.4 11.5 C9.4 12, 12.3 12.6, 15.2 10.9 C17.1 9.8, 17.9 7.6, 16.9 6 C16 4.4, 13.7 3.9, 11.8 5 C8.9 6.7, 7.9 9.5, 7.4 11.5 Z" fill="currentColor" />
      <path d="M7.4 11.5 C6.3 11, 4.7 10.3, 3.4 11 C2.6 11.5, 2.4 12.9, 3.1 14 C3.7 15.1, 5 15.7, 5.8 15.2 C7.1 14.4, 7.3 12.7, 7.4 11.5 Z" />
    </>
  ),
  sp3: (
    <>
      <path d="M9.1 11.6 C10.9 11.2, 13.7 10.4, 15.2 7.8 C16.2 6.1, 15.7 3.9, 14.1 3 C12.4 2, 10.3 2.7, 9.3 4.4 C7.8 7, 8.5 9.8, 9.1 11.6 Z" fill="currentColor" />
      <path d="M9.1 11.6 C7.6 11.8, 5.6 12.1, 4.6 13.7 C4 14.7, 4.6 16.2, 5.9 17 C7.3 17.8, 8.9 17.5, 9.5 16.5 C10.4 14.9, 9.7 12.9, 9.1 11.6 Z" />
    </>
  ),
  sigma: (
    <>
      <path d="M1.5 10 H18.5" />
      <ellipse cx="10" cy="10" rx="5.6" ry="3.2" fill="currentColor" />
    </>
  ),
  pi: (
    <>
      <path d="M2 10 H18" />
      <ellipse cx="10" cy="5" rx="6" ry="2.2" fill="currentColor" />
      <ellipse cx="10" cy="15" rx="6" ry="2.2" />
    </>
  ),
};

/** What opens the orbitals' row, in *Scheme*: a p orbital on each atom of a bond, as orbitals are most drawn. */
export const ORBITALS_ICON: ReactNode = (
  <>
    <path d="M5.2 10 H14.8" />
    <path d="M5.2 10 C6.3 9.1, 7.7 7.6, 7.7 5.5 C7.7 4.1, 6.6 3, 5.2 3 C3.8 3, 2.7 4.1, 2.7 5.5 C2.7 7.6, 4.2 9.1, 5.2 10 Z M14.8 10 C15.9 9.1, 17.3 7.6, 17.3 5.5 C17.3 4.1, 16.2 3, 14.8 3 C13.4 3, 12.3 4.1, 12.3 5.5 C12.3 7.6, 13.8 9.1, 14.8 10 Z" fill="currentColor" />
    <path d="M5.2 10 C4.2 10.9, 2.7 12.4, 2.7 14.5 C2.7 15.9, 3.8 17, 5.2 17 C6.6 17, 7.7 15.9, 7.7 14.5 C7.7 12.4, 6.3 10.9, 5.2 10 Z M14.8 10 C13.8 10.9, 12.3 12.4, 12.3 14.5 C12.3 15.9, 13.4 17, 14.8 17 C16.2 17, 17.3 15.9, 17.3 14.5 C17.3 12.4, 15.9 10.9, 14.8 10 Z" />
  </>
);
