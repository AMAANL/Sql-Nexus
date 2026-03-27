export function classNames(...values) {
  return values.filter(Boolean).join(" ");
}

export function formatLabel(value) {
  return value
    .replaceAll(".", " / ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
