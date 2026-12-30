// Plain text only. Keep offsets in the original Markdown for editor navigation.
export function plainPreview(source: string) {
  return source
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-+*]\s+(?:\[[ xX]\]\s*)?|\d+\.\s+|\x60{3}[^\n]*)/gm, "")
    .replace(
      /\[\[([^|\]\n]+)(?:\|([^\]\n]+))?\]\]/g,
      (_, target: string, label?: string) => label ?? target,
    )
    .replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|\x60|\*)([^\n]+?)\1/g, "$2")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
