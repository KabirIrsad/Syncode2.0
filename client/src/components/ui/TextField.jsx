// A labelled text input with an optional error/help message.
const TextField = ({ label, id, error, help, className = "", ...inputProps }) => (
  <div className={className}>
    {label && (
      <label htmlFor={id} className="mb-1.5 block text-[14.5px] font-medium text-neutral-700">
        {label}
      </label>
    )}
    <input
      id={id}
      className={`h-11 w-full rounded-md border bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 disabled:bg-neutral-100 disabled:text-neutral-500 ${
        error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-neutral-300 focus:border-neutral-900 focus:ring-accent-100"
      }`}
      aria-invalid={Boolean(error)}
      {...inputProps}
    />
    {error ? <p className="mt-1.5 text-[14.5px] text-red-700">{error}</p> : help && <p className="mt-1.5 text-xs text-neutral-500">{help}</p>}
  </div>
);

export default TextField;
