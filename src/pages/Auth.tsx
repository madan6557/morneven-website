import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRevealTimer } from "@/hooks/useRevealTimer";
import { requestPasswordReset, submitPasswordResetRequest } from "@/services/accountApi";
import { TURNSTILE_SITE_KEY } from "@/lib/turnstile";
import { Button } from "@/components/ui/button";
import { TurnstileWidget } from "@/components/TurnstileWidget";

type ForgotView = "options" | "email" | "request";

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { revealed: showPassword, toggle: togglePassword } = useRevealTimer();
  const [forgotView, setForgotView] = useState<ForgotView | null>(null);
  const [requestNewPassword, setRequestNewPassword] = useState("");
  const [requestConfirmPassword, setRequestConfirmPassword] = useState("");
  const [identityProof, setIdentityProof] = useState("");
  const { revealed: showRequestPassword, toggle: toggleRequestPassword } = useRevealTimer();
  const { revealed: showRequestConfirmPassword, toggle: toggleRequestConfirmPassword } = useRevealTimer();
  const [errors, setErrors] = useState<{ email?: string; username?: string; password?: string }>({});
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const navigate = useNavigate();
  const topic = useLocation().state?.topic;
  const destination = ["/projects", "/lore", "/maps", "/gallery"].includes(topic) ? topic : "/home";
  const { login, register, guestLogin } = useAuth();
  const submitLabel = forgotView === "email"
    ? "Send reset email"
    : forgotView === "request"
      ? "Send request"
      : (isLogin ? "Sign in" : "Create account");

  const resetForgotState = () => {
    setForgotView(null);
    setRequestNewPassword("");
    setRequestConfirmPassword("");
    setIdentityProof("");
  };

  const changeRecoveryView = (next: ForgotView | null) => {
    setErrors({});
    setFormError("");
    setNotice("");
    if (next === null) resetForgotState();
    else setForgotView(next);
  };

  const validate = () => {
    const nextErrors: typeof errors = {};
    if (!email || !/\S+@\S+\.\S+/.test(email)) nextErrors.email = "Valid email required";
    if (!isLogin && (!username || username.length < 3)) nextErrors.username = "Min 3 characters";
    if (!password || password.length < (isLogin ? 1 : 12)) {
      nextErrors.password = isLogin ? "Password required" : "Min 12 characters";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");
    setNotice("");
    if (submitting) return;
    if (forgotView === "email") return handleForgotPasswordEmail();
    if (forgotView === "request") return handlePasswordResetRequest();
    if (forgotView || !validate()) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Complete the security check.");
      return;
    }
    setSubmitting(true);
    try {
      if (isLogin) await login(email, password, turnstileToken || undefined);
      else await register(email, password, username, turnstileToken || undefined);
      navigate(destination);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Authentication failed");
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setFormError("");
    setNotice("");
    setSubmitting(true);
    try {
      await guestLogin();
      navigate(destination);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Guest access failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordEmail = async () => {
    setFormError("");
    setNotice("");
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setErrors((current) => ({ ...current, email: "Enter your email first" }));
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Complete the security check.");
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim().toLowerCase(), turnstileToken || undefined);
      setNotice("If this email is registered, check your inbox for reset instructions.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Password reset request failed");
    } finally {
      setTurnstileResetKey((k) => k + 1);
      setSubmitting(false);
    }
  };

  const handlePasswordResetRequest = async () => {
    setFormError("");
    setNotice("");
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setFormError("Account email is required.");
      return;
    }
    if (!username || username.trim().length < 3) {
      setFormError("Account username is required.");
      return;
    }
    if (requestNewPassword.length < 12) {
      setFormError("New password must be at least 12 characters.");
      return;
    }
    if (requestConfirmPassword !== requestNewPassword) {
      setFormError("New password confirmation does not match.");
      return;
    }
    if (identityProof.trim().length < 12) {
      setFormError("Enter at least 12 characters about your personnel record.");
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Complete the security check.");
      return;
    }
    setSubmitting(true);
    try {
      await submitPasswordResetRequest({
        email: email.trim().toLowerCase(),
        username: username.trim(),
        newPassword: requestNewPassword,
        confirmPassword: requestConfirmPassword,
        identityProof: identityProof.trim(),
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      setNotice("Request sent. After approval, open “Check a reset request” to confirm your credentials.");
      resetForgotState();
      setForgotView("options");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Password reset request failed");
    } finally {
      setTurnstileResetKey((k) => k + 1);
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4 relative overflow-hidden">
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative w-full max-w-sm space-y-6 z-10"
      >
        <div className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 w-[285%] mecha-line opacity-60" />
        <div className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 w-[285%] mecha-line opacity-60" />

        <div className="text-center space-y-1">
          <p className="font-display text-[10px] tracking-[0.3em] text-muted-foreground uppercase mb-2">Morneven Institute</p>
          <h1 className="font-display text-xl tracking-[0.15em] text-primary">
            {forgotView ? "Reset password" : isLogin ? "Sign in" : "Create account"}
          </h1>
          <div className="mecha-line w-24 mx-auto" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {forgotView !== "options" && (
            <div>
                <label htmlFor="auth-email" className="font-body text-sm font-medium text-foreground">Email</label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete={isLogin ? "username" : "email"}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? "auth-email-error" : undefined}
                  className="h-11 w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="your@email.com"
                />
                {errors.email ? <p id="auth-email-error" className="text-xs text-destructive mt-1 font-body">{errors.email}</p> : null}
            </div>
          )}

          {!isLogin ? (
            <div>
              <label htmlFor="auth-username" className="font-body text-sm font-medium text-foreground">Username</label>
              <input
                id="auth-username"
                name="username"
                type="text"
                autoComplete="nickname"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                aria-invalid={errors.username ? true : undefined}
                aria-describedby={errors.username ? "auth-username-error" : undefined}
                className="h-11 w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {errors.username ? <p id="auth-username-error" className="text-xs text-destructive mt-1 font-body">{errors.username}</p> : null}
            </div>
          ) : null}

          {!forgotView && (
            <div>
                <label htmlFor="auth-password" className="font-body text-sm font-medium text-foreground">Password</label>
                <div className="relative mt-1">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? "auth-password-error" : undefined}
                    className="h-11 w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    placeholder={isLogin ? undefined : "At least 12 characters"}
                  />
                  <button
                    type="button"
                    onClick={togglePassword}
                    className="absolute right-0 top-1/2 grid size-10 -translate-y-1/2 place-items-center text-muted-foreground hover:text-primary"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password ? <p id="auth-password-error" className="text-xs text-destructive mt-1 font-body">{errors.password}</p> : null}
                {isLogin ? (
                  <button
                    type="button"
                    onClick={() => changeRecoveryView("options")}
                    disabled={submitting}
                    aria-expanded={Boolean(forgotView)}
                    className="mt-1 min-h-11 text-sm text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                ) : null}
            </div>
          )}

          {isLogin && forgotView ? (
            <div className="space-y-4 rounded-md border border-border bg-card p-4">
              {forgotView === "options" ? (
                <div className="space-y-3">
                  <p className="text-xs font-heading tracking-wider text-muted-foreground uppercase">Account recovery</p>
                  <button
                    type="button"
                    onClick={() => changeRecoveryView("email")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Send a reset email
                  </button>
                  <button
                    type="button"
                    onClick={() => changeRecoveryView("request")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Request a personnel review
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/auth/password-reset/confirm")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Check a reset request
                  </button>
                </div>
              ) : null}

              {forgotView === "email" ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    We’ll send instructions to the account email above.
                  </p>
                </div>
              ) : null}

              {forgotView === "request" ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Include your track, clearance, or a recent assignment so a reviewer can verify your identity.
                  </p>
                  <div>
                    <label htmlFor="reset-username" className="font-body text-sm font-medium text-foreground">Account Username</label>
                    <input
                      id="reset-username"
                      name="resetUsername"
                      type="text"
                      autoComplete="nickname"
                      spellCheck={false}
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      className="h-11 w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="font-body text-sm font-medium text-foreground">New Password</label>
                    <div className="relative mt-1">
                      <input
                        id="reset-new-password"
                        name="resetNewPassword"
                        type={showRequestPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={requestNewPassword}
                        onChange={(event) => setRequestNewPassword(event.target.value)}
                        className="h-11 w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="Min 12 characters"
                      />
                      <button
                        type="button"
                        onClick={toggleRequestPassword}
                        className="absolute right-0 top-1/2 grid size-10 -translate-y-1/2 place-items-center text-muted-foreground hover:text-primary"
                        aria-label={showRequestPassword ? "Hide new password" : "Show new password"}
                        aria-pressed={showRequestPassword}
                      >
                        {showRequestPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reset-confirm-password" className="font-body text-sm font-medium text-foreground">Confirm New Password</label>
                    <div className="relative mt-1">
                      <input
                        id="reset-confirm-password"
                        name="resetConfirmPassword"
                        type={showRequestConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={requestConfirmPassword}
                        onChange={(event) => setRequestConfirmPassword(event.target.value)}
                        className="h-11 w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        onClick={toggleRequestConfirmPassword}
                        className="absolute right-0 top-1/2 grid size-10 -translate-y-1/2 place-items-center text-muted-foreground hover:text-primary"
                        aria-label={showRequestConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                        aria-pressed={showRequestConfirmPassword}
                      >
                        {showRequestConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reset-identity-proof" className="font-body text-sm font-medium text-foreground">Personnel Identity Proof</label>
                    <textarea
                      id="reset-identity-proof"
                      name="identityProof"
                      value={identityProof}
                      onChange={(event) => setIdentityProof(event.target.value)}
                      className="w-full mt-1 min-h-[120px] px-3 py-2 bg-card border border-border rounded-sm text-base font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div hidden={forgotView === "options" || !TURNSTILE_SITE_KEY}>
            <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
          </div>

          {notice && <p role="status" className="text-sm text-foreground">{notice}</p>}
          {formError ? <p role="alert" className="text-xs text-destructive font-body">{formError}</p> : null}

          {forgotView !== "options" && (
            <Button type="submit" size="lg" className="w-full" isLoading={submitting} loadingText="Please wait…">
              {submitLabel}
            </Button>
          )}
          {forgotView && (
            <div className="flex flex-wrap gap-2">
              {forgotView !== "options" && (
                <Button type="button" variant="ghost" onClick={() => changeRecoveryView("options")} disabled={submitting}>
                  Recovery options
                </Button>
              )}
              <Button type="button" variant="link" onClick={() => changeRecoveryView(null)} disabled={submitting}>
                Back to sign in
              </Button>
            </div>
          )}
        </form>

        {!forgotView && (
          <div className="space-y-3 border-t border-border pt-4">
            <Button type="button" variant="outline" size="lg" className="w-full" onClick={handleGuest} disabled={submitting}>
              Continue as guest
            </Button>
            <p className="flex flex-wrap items-center justify-center text-sm text-muted-foreground">
              {isLogin ? "No account?" : "Already registered?"}
              <Button
                type="button"
                variant="link"
                disabled={submitting}
                onClick={() => {
                  setIsLogin(!isLogin);
                  changeRecoveryView(null);
                }}
              >
                {isLogin ? "Create account" : "Sign in"}
              </Button>
            </p>
          </div>
        )}
      </motion.div>
    </main>
  );
}
