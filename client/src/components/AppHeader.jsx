import { Link } from "react-router-dom";
import Logo from "./ui/Logo";
import ProfileMenu from "./ProfileMenu";

const AppHeader = () => (
  <header className="sticky top-0 z-40 border-b border-neutral-200 bg-neutral-50/90 backdrop-blur">
    <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
      <Link to="/" aria-label="Syncode home" className="rounded-sm">
        <Logo />
      </Link>
      <ProfileMenu />
    </div>
  </header>
);

export default AppHeader;
