/** Strip Markdown so the chat shows ordinary text. */
export function plainAssistantReply(text: string): string {
  let next = text.replace(/\r\n/g, "\n");
  next = next.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, "$1");
  next = next.replace(/`([^`]+)`/g, "$1");
  next = next.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
  next = next.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  next = next.replace(/^#{1,6}\s+/gm, "");
  next = next.replace(/^\s{0,3}>\s?/gm, "");
  next = next.replace(/(\*\*|__)(.*?)\1/g, "$2");
  next = next.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2");
  next = next.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1$2");
  next = next.replace(/^\s*[-*+]\s+/gm, "");
  next = next.replace(/^\s*\d+\.\s+/gm, "");
  next = next.replace(/^[ \t]+/gm, "");
  next = next.replace(/\*\*|__/g, "");
  return next.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
