import Spinner from "./Spinner";

const VARIANTS = {
  primary: "bg-neutral-900 text-neutral-50 hover:bg-neutral-700 disabled:bg-neutral-300 disabled:text-neutral-500",
  accent: "bg-accent-500 text-white hover:bg-accent-600 disabled:bg-accent-200",
  secondary: "border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-900 disabled:border-neutral-200 disabled:text-neutral-400",
  ghost: "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:text-neutral-300",
  danger: "bg-red-700 text-white hover:bg-red-800 disabled:bg-red-300",
  "danger-ghost": "text-red-700 hover:bg-red-50 disabled:text-red-300",
};

const SIZES = {
  sm: "h-9 px-3.5 text-[14.5px] gap-1.5",
  md: "h-11 px-5 text-sm gap-2 [&_svg]:h-[18px] [&_svg]:w-[18px]",
  icon: "h-9 w-9 justify-center",
};

const Button = ({ variant = "primary", size = "md", isLoading = false, className = "", children, disabled, ...props }) => {
  return (
    <button
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-medium transition-[color,background-color,border-color,transform] active:translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
};

export default Button;
