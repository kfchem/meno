import { PAGE_TOUCH } from "../ui/features/Workspace/components/pageTouches";
import { tellCtrlPresses } from "../ui/features/Workspace/utils/ctrlPress";
import { pageEvent, PointerPage, type PageEvent, type Part } from "./pointerPage";

/** `win` as the app's window is on a Mac, `page` the part of it that is the page: a Ctrl-press there told as a right press before anything else hears it (utils/ctrlPress, put on first of all by ctrlPressFirst). Taken off by what is returned. */
export function macWindow(win: PointerPage, page: Part): () => void {
  page.setAttribute(PAGE_TOUCH);
  return tellCtrlPresses(win as unknown as Window);
}

/**
 * For a test that hands a thing on the page its events itself: each event
 * of a press on a Mac, given with what the web view says of it (`fields`:
 * for a Ctrl-press button 0 and Ctrl), as the thing hears it in the app - or
 * null, where it hears nothing of it: the click a Ctrl-press ends in.
 */
export function heardOnMac(): (type: string, fields: Record<string, unknown>) => PageEvent | null {
  const win = new PointerPage();
  const canvas = win.part();
  macWindow(win, canvas);
  return (type, fields) => {
    let heard: PageEvent | null = null;
    const hear = (e: PageEvent) => void (heard = e);
    canvas.addEventListener(type, hear);
    canvas.dispatchEvent(pageEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...fields }));
    canvas.removeEventListener(type, hear);
    return heard;
  };
}
