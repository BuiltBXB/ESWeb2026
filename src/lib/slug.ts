/** URL name from a display name, with a short random ending so names can repeat. */
export function makeSlug(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "profile";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}
