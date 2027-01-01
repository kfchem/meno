import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

/** A column name's sort chevron in the column's tables: down or up where it is sorted by, else its room kept, unseen. */
export default function SortChevron({ sorted, down }: { sorted: boolean; down: boolean }) {
  return sorted && down ? <ChevronDownIcon className="h-3 w-3 shrink-0" /> : <ChevronUpIcon className={clsx("h-3 w-3 shrink-0", !sorted && "invisible")} />;
}
