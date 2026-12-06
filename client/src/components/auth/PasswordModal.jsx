import { useEffect, useState } from "react";
import { authApi, getErrorMessage } from "../../services/api";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import CodeStep from "./CodeStep";

// Set or change the password of the signed-in user. Uses the same
// "emailed code + new password" flow as "Forgot password?".
const PasswordModal = ({ isOpen, onClose, user, onDone }) => {
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setChallenge(null);
      setError("");
    }
  }, [isOpen]);

  const sendCode = async () => {
    setError("");
    setIsSending(true);
    try {
      const { data } = await authApi.post("/forgot-password", { email: user.email });
      setChallenge(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={user.hasPassword ? "Change password" : "Set a password"}
      description={
        user.hasPassword
          ? "To keep your account safe, we confirm the change with a code sent to your email."
          : "Then you can also sign in with your email and password (always confirmed with an emailed code)."
      }
      size="sm"
    >
      {challenge ? (
        <CodeStep
          email={user.email}
          purpose="reset"
          challengeToken={challenge.challengeToken}
          resendAfter={challenge.resendAfter}
          onSuccess={onDone}
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-neutral-600">
            We&apos;ll send a 6-digit code to <span className="font-medium text-neutral-900">{user.email}</span>.
          </p>
          {error && <p className="text-[14.5px] text-red-700">{error}</p>}
          <Button className="w-full" onClick={sendCode} isLoading={isSending}>
            Email me a code
          </Button>
        </div>
      )}
    </Modal>
  );
};

export default PasswordModal;
