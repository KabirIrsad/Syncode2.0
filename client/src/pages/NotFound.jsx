import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="paper-grid flex min-h-full flex-col items-center justify-center px-4 text-center">
    <p className="font-display text-[120px] italic leading-none text-neutral-900">
      4<span className="text-accent-500">0</span>4
    </p>
    <h1 className="mt-4 text-lg font-medium text-neutral-900">Page not found</h1>
    <p className="mt-1 text-sm text-neutral-500">The page you are looking for does not exist.</p>
    <Link to="/" className="mt-8 inline-flex h-10 items-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-neutral-50 hover:bg-neutral-700">
      Back to dashboard
    </Link>
  </div>
);

export default NotFound;
