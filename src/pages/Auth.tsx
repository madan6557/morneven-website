import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRevealTimer } from "@/hooks/useRevealTimer";
import { requestPasswordReset, submitPasswordResetRequest } from "@/services/accountApi";
import { TURNSTILE_SITE_KEY } from "@/lib/turnstile";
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
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const navigate = useNavigate();
  const { login, register, guestLogin } = useAuth();

  const resetForgotState = () => {
    setForgotView(null);
    setRequestNewPassword("");
    setRequestConfirmPassword("");
    setIdentityProof("");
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
    if (!validate()) return;
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Please complete the Turnstile security verification first.");
      return;
    }
    setSubmitting(true);
    try {
      if (isLogin) await login(email, password, turnstileToken || undefined);
      else await register(email, password, username, turnstileToken || undefined);
      navigate("/home");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Authentication failed");
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setFormError("");
    setSubmitting(true);
    try {
      await guestLogin();
      navigate("/home");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Guest access failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordEmail = async () => {
    setFormError("");
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setErrors((current) => ({ ...current, email: "Enter your email first" }));
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Please complete the Turnstile security verification first.");
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim().toLowerCase(), turnstileToken || undefined);
      setFormError("Password reset instructions were requested. Check your email if the account exists.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Password reset request failed");
    } finally {
      setTurnstileResetKey((k) => k + 1);
      setSubmitting(false);
    }
  };

  const handlePasswordResetRequest = async () => {
    setFormError("");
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
      setFormError("Please provide more complete personnel identity proof.");
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFormError("Please complete the Turnstile security verification first.");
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
      setFormError("Password reset request submitted. Wait for admin or author review, then use the credential confirmation page.");
      resetForgotState();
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
            {isLogin ? "LOGIN" : "REGISTER"}
          </h1>
          <div className="mecha-line w-24 mx-auto" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Email</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "auth-email-error" : undefined}
              className="w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="your@email.com"
            />
            {errors.email ? <p id="auth-email-error" className="text-xs text-destructive mt-1 font-body">{errors.email}</p> : null}
          </div>

          {!isLogin ? (
            <div>
              <label htmlFor="auth-username" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Username</label>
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
                className="w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                placeholder="Choose a username"
              />
              {errors.username ? <p id="auth-username-error" className="text-xs text-destructive mt-1 font-body">{errors.username}</p> : null}
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-password" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Password</label>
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
                className="w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                placeholder={isLogin ? "Password" : "Min 12 characters"}
              />
              <button
                type="button"
                onClick={togglePassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary"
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
                onClick={() => setForgotView((current) => (current ? null : "options"))}
                disabled={submitting}
                aria-expanded={Boolean(forgotView)}
                className="mt-2 text-xs text-primary hover:underline"
              >
                Forgot password?
              </button>
            ) : null}
          </div>

          {isLogin && forgotView ? (
            <div className="space-y-4 rounded-sm border border-border bg-card/80 p-4">
              {forgotView === "options" ? (
                <div className="space-y-3">
                  <p className="text-xs font-heading tracking-wider text-muted-foreground uppercase">Forgot Password Options</p>
                  <button
                    type="button"
                    onClick={() => setForgotView("email")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Reset password via email
                  </button>
                  <button
                    type="button"
                    onClick={() => setForgotView("request")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Request password reset
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/auth/password-reset/confirm")}
                    className="w-full rounded-sm border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/60 hover:bg-muted/40"
                  >
                    Already sent a request
                  </button>
                </div>
              ) : null}

              {forgotView === "email" ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Use your account email. If an account is found, password reset instructions will be sent via email.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleForgotPasswordEmail}
                      disabled={submitting}
                      className="flex-1 hud-border-sm py-2 bg-primary text-primary-foreground font-display text-[11px] tracking-[0.18em] uppercase hover:opacity-90"
                    >
                      {submitting ? "Processing" : "Request Email Reset"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotView("options")}
                      className="px-3 py-2 border border-border rounded-sm text-xs text-muted-foreground hover:bg-muted/40"
                    >
                      Back
                    </button>
                  </div>
                </div>
              ) : null}

              {forgotView === "request" ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Provide personnel details known only to the account owner, such as track, clearance, role, active team, and recent assignment context.
                  </p>
                  <div>
                    <label htmlFor="reset-username" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Account Username</label>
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
                      className="w-full mt-1 px-3 py-2 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      placeholder="Account username"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">New Password</label>
                    <div className="relative mt-1">
                      <input
                        id="reset-new-password"
                        name="resetNewPassword"
                        type={showRequestPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={requestNewPassword}
                        onChange={(event) => setRequestNewPassword(event.target.value)}
                        className="w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="Min 12 characters"
                      />
                      <button
                        type="button"
                        onClick={toggleRequestPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary"
                        aria-label={showRequestPassword ? "Hide new password" : "Show new password"}
                        aria-pressed={showRequestPassword}
                      >
                        {showRequestPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reset-confirm-password" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Confirm New Password</label>
                    <div className="relative mt-1">
                      <input
                        id="reset-confirm-password"
                        name="resetConfirmPassword"
                        type={showRequestConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={requestConfirmPassword}
                        onChange={(event) => setRequestConfirmPassword(event.target.value)}
                        className="w-full px-3 py-2 pr-10 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="Repeat new password"
                      />
                      <button
                        type="button"
                        onClick={toggleRequestConfirmPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary"
                        aria-label={showRequestConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                        aria-pressed={showRequestConfirmPassword}
                      >
                        {showRequestConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reset-identity-proof" className="font-heading text-xs tracking-wider text-muted-foreground uppercase">Personnel Identity Proof</label>
                    <textarea
                      id="reset-identity-proof"
                      name="identityProof"
                      value={identityProof}
                      onChange={(event) => setIdentityProof(event.target.value)}
                      className="w-full mt-1 min-h-[120px] px-3 py-2 bg-card border border-border rounded-sm text-sm font-body text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      placeholder="Example: GOV track, clearance L4, team lead X, recent assignment Y, and other relevant internal details."
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handlePasswordResetRequest}
                      disabled={submitting}
                      className="flex-1 hud-border-sm py-2 bg-primary text-primary-foreground font-display text-[11px] tracking-[0.18em] uppercase hover:opacity-90"
                    >
                      {submitting ? "Processing" : "Send Request"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotView("options")}
                      className="px-3 py-2 border border-border rounded-sm text-xs text-muted-foreground hover:bg-muted/40"
                    >
                      Back
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />

          {formError ? <p role="alert" className="text-xs text-destructive font-body">{formError}</p> : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full hud-border-sm py-2.5 bg-primary text-primary-foreground font-display text-xs tracking-[0.2em] uppercase hover:opacity-90 transition-opacity"
          >
            {submitting ? "Processing" : isLogin ? "Access" : "Register"}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="flex-1 mecha-line" />
          <span className="text-xs text-muted-foreground font-heading">OR</span>
          <div className="flex-1 mecha-line" />
        </div>

        <button
          type="button"
          onClick={handleGuest}
          disabled={submitting}
          className="w-full py-2.5 border border-border rounded-sm text-xs font-display tracking-[0.15em] text-muted-foreground hover:bg-muted transition-colors uppercase"
        >
          Guest Mode
        </button>

        <p className="text-center text-xs text-muted-foreground font-body">
          {isLogin ? "No account?" : "Already registered?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setErrors({});
              setFormError("");
              resetForgotState();
            }}
            className="text-primary hover:underline"
          >
            {isLogin ? "Register" : "Login"}
          </button>
        </p>

        {isLogin ? (
          <p className="text-center text-xs text-muted-foreground font-body">
            <Link to="/auth/password-reset/confirm" className="text-primary hover:underline">
              Already sent a request
            </Link>
          </p>
        ) : null}
      </motion.div>
    </main>
  );
}
