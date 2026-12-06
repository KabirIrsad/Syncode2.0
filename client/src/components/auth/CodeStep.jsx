import { useEffect, useRef, useState } from "react";
import useCountdown from "../../hooks/useCountdown";
import { authApi, getErrorMessage } from "../../services/api";
import Button from "../ui/Button";
import PasswordField from "../ui/PasswordField";

export const PASSWORD_HELP = "At least 8 characters, with a letter and a number.";

// The "enter the 6-digit code" step. It finishes every sign-in:
//   - email code only        -> sends { email, otp }
//   - password / Google      -> sends { challengeToken, otp }
//   - reset password         -> sends { challengeToken, otp, newPassword }
// onSuccess receives the response ({ user, isNewUser }); the session cookie is already set.
const CodeStep = ({ email, purpose, challengeToken, resendAfter = 60, onSuccess }) => {
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const resendTimer = useCountdown();
  const otpInputRef = useRef(null);
  const isReset = purpose === "reset";

  useEffect(() => {
    resendTimer.start(resendAfter);
    otpInputRef.current?.focus();
    // Only when a new challenge starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeToken, email]);

  const verify = async (event) => {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit code from the email");
      return;
    }
    setIsVerifying(true);
    try {
      const body = challengeToken ? { challengeToken, otp } : { email, otp };
      if (isReset) body.newPassword = newPassword;
      const { data } = await authApi.post("/verify-otp", body);
      onSuccess(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setOtp("");
      otpInputRef.current?.focus();
    } finally {
      setIsVerifying(false);
    }
  };

  const resend = async () => {
    setError("");
    setIsResending(true);
    try {
      const { data } = await authApi.post("/send-otp", challengeToken ? { challengeToken } : { email });
      resendTimer.start(data.resendAfter || 60);
    } catch (requestError) {
      const retryAfter = requestError.response?.data?.retryAfter;
      if (retryAfter) resendTimer.start(retryAfter);
      setError(getErrorMessage(requestError));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <>
      <form onSubmit={verify} className="space-y-4" noValidate>
        {isReset && (
          <PasswordField
            id="new-password"
            label="New password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            help={PASSWORD_HELP}
          />
        )}
        <div>
          <label htmlFor="otp" className="mb-1.5 block text-[14.5px] font-medium text-neutral-700">
            Verification code
          </label>
          <input
            ref={otpInputRef}
            id="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="······"
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`h-14 w-full rounded-md border bg-white text-center font-mono text-[28px] tracking-[0.6em] text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:ring-2 ${
              error ? "border-red-400 focus:ring-red-100" : "border-neutral-300 focus:border-neutral-900 focus:ring-accent-100"
            }`}
          />
          {error && <p className="mt-1.5 text-[14.5px] text-red-700">{error}</p>}
        </div>
        <Button type="submit" className="w-full" isLoading={isVerifying} disabled={otp.length !== 6 || (isReset && !newPassword)}>
          {isReset ? "Save password and sign in" : "Verify and continue"}
        </Button>
      </form>

      <p className="mt-5 text-[14.5px] text-neutral-500">
        Didn&apos;t get it?{" "}
        {resendTimer.secondsLeft > 0 ? (
          <span className="font-mono">Resend in {resendTimer.secondsLeft}s</span>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={isResending}
            className="font-medium text-neutral-900 underline decoration-accent-500 decoration-2 underline-offset-4 hover:text-accent-700 disabled:text-neutral-400"
          >
            {isResending ? "Sending..." : "Resend code"}
          </button>
        )}
      </p>
    </>
  );
};

export default CodeStep;
