export const titleCase = (value) =>
  (value || "").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const dateTime = (value) =>
  value
    ? new Date(value).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Date unavailable";
export const initials = (name) =>
  (name || "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
