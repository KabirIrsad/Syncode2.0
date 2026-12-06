import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

// Password input with a show/hide button. `labelRight` can hold a link such as "Forgot password?".
const PasswordField = ({ label, id, error, help, labelRight, className = "", ...inputProps }) => {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="block text-[14.5px] font-medium text-neutral-700">
          {label}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isVisible ? "text" : "password"}
          className={`h-10 w-full rounded-md border bg-white pl-3 pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 ${
            error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-neutral-300 focus:border-neutral-900 focus:ring-accent-100"
          }`}
          aria-invalid={Boolean(error)}
          {...inputProps}
        />
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-400 hover:text-neutral-800"
          aria-label={isVisible ? "Hide password" : "Show password"}
          title={isVisible ? "Hide password" : "Show password"}
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error ? <p className="mt-1.5 text-[14.5px] text-red-700">{error}</p> : help && <p className="mt-1.5 text-xs text-neutral-500">{help}</p>}
    </div>
  );
};

export default PasswordField;
