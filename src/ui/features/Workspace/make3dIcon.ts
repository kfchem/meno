/**
 * The icon of making a 3D structure: the letters "3D" as a chemist writes
 * them (docs/LOOK.md, *Icons*), drawn in lines as Meno's own icons are - on
 * the 20-unit square, lines 1.8 wide, ends and corners round - squarish, the
 * ink centred on the square's middle. The paths both the right-click menu's
 * icon (menuIcons `MENU_ICONS.make3d`) and the page's 3D button of a
 * selection (pageGl/icons, components/Make3dButton2D) draw: one home.
 */
export const MAKE3D_ICON_PATHS = [
  // (the 3)
  "M3.4 5.6 H6.6 Q8.4 5.6 8.4 7.4 V8.2 Q8.4 10 6.6 10 H5.2 M6.6 10 Q8.4 10 8.4 11.8 V12.6 Q8.4 14.4 6.6 14.4 H3.4",
  // (the D)
  "M11.2 5.6 H13.8 Q16.6 5.6 16.6 8.4 V11.6 Q16.6 14.4 13.8 14.4 H11.2 Z",
] as const;
