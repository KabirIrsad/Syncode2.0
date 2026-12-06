// Wordmark: "syncode" in monospace followed by a blinking caret block.
const Logo = ({ className = "" }) => (
  <span className={`inline-flex items-baseline font-mono text-[19px] font-semibold tracking-tight text-neutral-900 ${className}`}>
    syncode
    <span className="ml-0.5 inline-block h-[0.95em] w-[0.5em] translate-y-[0.12em] animate-blink bg-accent-500" aria-hidden="true" />
  </span>
);

export default Logo;
