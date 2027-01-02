/** What a check in TypeScript takes of manual.mjs: a page's examples. */
export function parsePage(source: string, where: string, link?: (target: string, at: string) => string, given?: { script?: string }): { examples: { kind: string; text: string; section: string; at: string }[] };
