export const PAGE: string;
export const HERE: string;
export const SHOWN: readonly { id: string; title: string; says: string; html: string }[];
export function embedPage(script: string): string;
export function scriptNamed(): string;
