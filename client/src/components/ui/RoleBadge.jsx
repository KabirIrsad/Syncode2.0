import { ROLE_LABELS } from "../../constants";

const STYLES = {
  owner: "border-neutral-900 text-neutral-900",
  editor: "border-neutral-300 text-neutral-600",
  viewer: "border-dashed border-neutral-400 text-neutral-500",
};

const RoleBadge = ({ role }) => (
  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11.5px] leading-none font-medium uppercase tracking-wider ${STYLES[role] || STYLES.editor}`}>
    {ROLE_LABELS[role] || role}
  </span>
);

export default RoleBadge;
