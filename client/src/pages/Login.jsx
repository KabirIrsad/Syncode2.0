import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CodeStep, { PASSWORD_HELP } from "../components/auth/CodeStep";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { GOOGLE_CLIENT_ID } from "../config";
import EditorSketch from "../components/login/EditorSketch";
import Button from "../components/ui/Button";
import Logo from "../components/ui/Logo";
import PasswordField from "../components/ui/PasswordField";
import TextField from "../components/ui/TextField";
import { LANGUAGES } from "../constants";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi, getErrorMessage } from "../services/api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// The sign-in page has a few "views". Every way in ends with an emailed code ("verify"):
//   signin   - email + password            -> verify
//   register - name, email + password      -> verify
//   code     - email only (passwordless)   -> verify
//   forgot   - email                       -> verify (with a new password)
//   Google button (on signin/register)     -> verify
const HEADINGS = {
  signin: { eyebrow: "Welcome back", title: "Sign in" },
  register: { eyebrow: "New to Syncode", title: "Create an account" },
  code: { eyebrow: "No password", title: "Sign in with a code" },
  forgot: { eyebrow: "Password", title: "Reset your password" },
};

const VERIFY_TEXT = {
  login: { eyebrow: "Step 2 of 2", title: "Check your email" },
  password: { eyebrow: "Step 2 of 2 · confirm it's you", title: "Check your email" },
  google: { eyebrow: "Step 2 of 2 · confirm it's you", title: "Check your email" },
  register: { eyebrow: "Step 2 of 2 · confirm your email", title: "Check your email" },
  reset: { eyebrow: "Step 2 of 2", title: "Choose a new password" },
};

// Small underlined text button used to switch between views.
const SwitchLink = ({ onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className="font-medium text-neutral-900 underline decoration-neutral-300 decoration-1 underline-offset-4 hover:decoration-accent-500"
  >
    {children}
  </button>
);

const OrDivider = () => (
  <div className="my-7 flex items-center gap-3 font-mono text-[12.5px] uppercase tracking-widest text-neutral-400">
    <span className="h-px flex-1 bg-neutral-200" />
    or
    <span className="h-px flex-1 bg-neutral-200" />
  </div>
);

const Login = () => {
  const { setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";

  const [view, setView] = useState("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [serverConfig, setServerConfig] = useState(null);
  // Set once step 1 is done: { email, purpose, challengeToken, resendAfter }
  const [verification, setVerification] = useState(null);

  // Ask the auth service which sign-in methods are configured.
  useEffect(() => {
    authApi
      .get("/config")
      .then(({ data }) => setServerConfig(data))
      .catch(() => setServerConfig(null));
  }, []);

  const switchView = (nextView) => {
    setView(nextView);
    setError("");
    setPassword("");
  };

  const finishSignIn = (data) => {
    setUser(data.user);
    toast.success(data.isNewUser ? `Welcome to Syncode, ${data.user.username}!` : `Welcome back, ${data.user.username}!`);
    navigate(redirectTo, { replace: true });
  };

  // Moves to the code screen after a successful step 1.
  const goToVerify = (data, purpose) => {
    setVerification({
      email: data.email || email.trim(),
      purpose: data.purpose || purpose,
      challengeToken: data.challengeToken || null,
      resendAfter: data.resendAfter || 60,
    });
    setError("");
    if (data.message) toast.info(data.message);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address");
      return;
    }
    if ((view === "signin" || view === "register") && !password) {
      setError("Please enter your password");
      return;
    }

    setIsSubmitting(true);
    try {
      if (view === "signin") {
        const { data } = await authApi.post("/login", { email: trimmedEmail, password });
        goToVerify(data, "password");
      } else if (view === "register") {
        const { data } = await authApi.post("/register", { email: trimmedEmail, password, username: username.trim() || undefined });
        goToVerify(data, "register");
      } else if (view === "forgot") {
        const { data } = await authApi.post("/forgot-password", { email: trimmedEmail });
        goToVerify(data, "reset");
      } else {
        const { data } = await authApi.post("/send-otp", { email: trimmedEmail });
        goToVerify(data, "login");
      }
    } catch (requestError) {
      const retryAfter = requestError.response?.data?.retryAfter;
      // Email-code sign-in: a code was sent recently, so go to the code screen and show the wait.
      if (view === "code" && retryAfter) {
        setVerification({ email: trimmedEmail, purpose: "login", challengeToken: null, resendAfter: retryAfter });
      }
      setError(getErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const signInWithGoogle = async (credential) => {
    setError("");
    setIsGoogleLoading(true);
    try {
      const { data } = await authApi.post("/google", { credential });
      goToVerify(data, "google");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const heading = verification ? VERIFY_TEXT[verification.purpose] : HEADINGS[view];
  const showGoogle = !verification && (view === "signin" || view === "register");
  const submitLabel = { signin: "Continue", register: "Create account", code: "Send code", forgot: "Send code" }[view];

  return (
    <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
      {/* Left: what Syncode is (large screens only) */}
      <aside className="paper-grid relative hidden flex-col justify-between border-r border-neutral-200 px-12 py-10 lg:flex xl:px-16">
        <Logo />
        <div className="max-w-xl">
          <h2 className="font-display text-[60px] leading-[1.02] tracking-tight text-neutral-900 xl:text-[76px]">
            Write code <em className="text-accent-600">together</em>, in the same room.
          </h2>
          <p className="mt-6 max-w-lg text-[18px] leading-relaxed text-neutral-600">
            One shared editor, a whiteboard and a chat. See where everyone&apos;s cursor is, run the code, and pick up where you left off.
          </p>
          <div className="mt-10">
            <EditorSketch />
          </div>
        </div>
        <p className="font-mono text-[13.5px] text-neutral-500">{LANGUAGES.length} languages · live cursors · version history</p>
      </aside>

      {/* Right: the sign-in form */}
      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>

          {verification ? (
            <button
              onClick={() => setVerification(null)}
              className="mb-8 inline-flex items-center gap-1 text-[14.5px] text-neutral-500 hover:text-neutral-900"
            >
              <ArrowLeft className="h-4 w-4" /> {verification.purpose === "login" ? "Use a different email" : "Back"}
            </button>
          ) : (
            (view === "code" || view === "forgot") && (
              <button onClick={() => switchView("signin")} className="mb-8 inline-flex items-center gap-1 text-[14.5px] text-neutral-500 hover:text-neutral-900">
                <ArrowLeft className="h-4 w-4" /> Back to sign in
              </button>
            )
          )}

          <p className="eyebrow">{heading.eyebrow}</p>
          <h1 className="mt-3 font-display text-[48px] leading-none text-neutral-900">{heading.title}</h1>

          {verification ? (
            <>
              <p className="mt-3 text-sm text-neutral-600">
                {verification.purpose === "reset" ? "If an account exists for " : "We sent a 6-digit code to "}
                <span className="font-medium text-neutral-900">{verification.email}</span>
                {verification.purpose === "reset" ? ", we sent it a 6-digit code. " : ". "}
                It expires in 5 minutes.
              </p>
              <div className="mt-8">
                <CodeStep
                  email={verification.email}
                  purpose={verification.purpose}
                  challengeToken={verification.challengeToken}
                  resendAfter={verification.resendAfter}
                  onSuccess={finishSignIn}
                />
              </div>
              {error && <p className="mt-3 text-[14.5px] text-red-700">{error}</p>}
            </>
          ) : (
            <>
              <p className="mt-3 text-sm text-neutral-600">
                {view === "signin" && (
                  <>
                    New here? <SwitchLink onClick={() => switchView("register")}>Create an account</SwitchLink>
                  </>
                )}
                {view === "register" && (
                  <>
                    Already have an account? <SwitchLink onClick={() => switchView("signin")}>Sign in</SwitchLink>
                  </>
                )}
                {view === "code" && "We'll email you a one-time code. No password needed."}
                {view === "forgot" && "We'll email you a code to set a new password. This also works if you signed up with Google or an email code."}
              </p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
                {view === "register" && (
                  <TextField
                    id="username"
                    label="Name (optional)"
                    autoComplete="name"
                    maxLength={30}
                    placeholder="How others see you"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                  />
                )}
                <TextField
                  id="email"
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                  autoFocus
                />
                {(view === "signin" || view === "register") && (
                  <PasswordField
                    id="password"
                    label="Password"
                    autoComplete={view === "register" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    help={view === "register" ? PASSWORD_HELP : undefined}
                    labelRight={
                      view === "signin" && (
                        <button type="button" onClick={() => switchView("forgot")} className="text-xs text-neutral-500 hover:text-neutral-900">
                          Forgot password?
                        </button>
                      )
                    }
                  />
                )}
                {error && <p className="text-[14.5px] text-red-700">{error}</p>}
                <Button type="submit" className="w-full" isLoading={isSubmitting}>
                  {submitLabel} {!isSubmitting && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>

              {serverConfig && !serverConfig.emailOtpEnabled && (
                <p className="mt-3 text-xs text-amber-800">Email codes are not configured on the server yet (SMTP settings missing), so sign-in cannot finish.</p>
              )}

              {showGoogle && (
                <>
                  {GOOGLE_CLIENT_ID && (
                    <>
                      <OrDivider />
                      <GoogleSignInButton onCredential={signInWithGoogle} disabled={isGoogleLoading} />
                      {isGoogleLoading && <p className="mt-2 text-center text-xs text-neutral-500">Checking your Google account...</p>}
                    </>
                  )}
                  <p className="mt-6 text-center text-[14.5px] text-neutral-500">
                    <SwitchLink onClick={() => switchView("code")}>Email me a sign-in code instead</SwitchLink>
                  </p>
                </>
              )}

              <p className="mt-8 font-mono text-[12.5px] leading-relaxed text-neutral-400">
                Every sign-in is confirmed with a code sent to your email.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Login;
