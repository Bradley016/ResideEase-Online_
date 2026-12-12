import { titleCase } from "../utils/formatters";
export default function StatusBadge({ value, type = "status" }) {
  const key = (value || "unknown").toLowerCase().replaceAll(" ", "_");
  return (
    <span className={`badge badge-${type}-${key}`}>
      {titleCase(value || "Unknown")}
    </span>
  );
}
