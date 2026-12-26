/** Puts a newly heard piece after what is already written, with one space between. */
export function join(before: string, piece: string): string {
  const p = piece.trim();
  if (!p) return before;
  if (!before || /\s$/.test(before)) return before + p;
  return `${before} ${p}`;
}
