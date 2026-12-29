/** Whether a text's name says it is Markdown. */
export const isMarkdown = (name: string) => /\.(md|markdown)$/i.test(name);
