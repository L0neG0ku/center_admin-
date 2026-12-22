import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell from "../../components/auth/AuthShell/AuthShell.jsx";
import Field from "../../components/ui/Field/Field.jsx";
import Button from "../../components/ui/Button/Button.jsx";
import Icon from "../../icons/Icon.jsx";
import { useAuth } from "../../auth/AuthContext.jsx";
import {
  requestPasswordReset,
  resetPassword,
  verifyPasswordResetToken,
} from "../../api/endpoints.js";
import { loginFeatures } from "../../data/login.js";
import "../Activate/Activate.css";

/**
 * Where an emailed reset link lands.
 *
 * Deliberately the same shape as Activate: both are "prove you can read this
 * inbox, then choose a password", and an owner should not have to learn two
 * screens for the same act. It borrows Activate's stylesheet for that reason
 * rather than growing a near-copy of it.
 *
 * The one thing worth saying out loud on this page is that resetting signs
 * every other session out. Somebody resetting often does it because another
 * person has the old password, and they should know it worked.
 */

/** Password rules, checked here and enforced again by the API. */
const RULES = [
  { id: "length", label: "At least 8 characters", test: (v) => v.length >= 8 },
  { id: "upper", label: "One uppercase letter", test: (v) => /[A-Z]/.test(v) },
  { id: "number", label: "One number", test: (v) => /\d/.test(v) },
];

const brand = {
  titleLead: "Forgotten it happens.",
  titleAccent: "Choose a new password",
  body: "Set a new password and you're straight back into your dashboard.",
  features: loginFeatures,
};

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { adoptSession } = useAuth();
  const token = params.get("token");

  // checking | valid | invalid
  const [state, setState] = useState(token ? "checking" : "invalid");
  const [reason, setReason] = useState(
    token ? "" : "This link is missing its reset token."
  );

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState(false);
  /* Echoed back by a successful check, so the page can name the account. */
  const [account, setAccount] = useState({ email: "", fullName: "" });
  /* Typed when the link is dead: a spent token tells us nothing about which
     account it belonged to, by design, so we have to ask. */
  const [retryEmail, setRetryEmail] = useState("");

  /* Check the token before showing the form. /password/reset/verify always
     resolves 200 — a bad token comes back as { valid: false, reason }, not as
     an HTTP error. Branch on the body. */
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();

    verifyPasswordResetToken(token, { signal: controller.signal })
      .then((data) => {
        if (data?.valid) {
          setAccount({ email: data.email || "", fullName: data.full_name || "" });
          setState("valid");
          return;
        }
        setState("invalid");
        setReason(
          data?.reason ||
            "This reset link is no longer valid. It may have expired or already been used."
        );
      })
      .catch((error) => {
        if (error?.name === "AbortError") return;
        setState("invalid");
        setReason(error?.message || "We couldn't check this link. Please try again.");
      });

    return () => controller.abort();
  }, [token]);

  const failed = RULES.filter((rule) => !rule.test(password));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setNotice("");

    const next = {};
    if (failed.length) next.password = "Your password doesn't meet the rules below.";
    if (password !== confirm) next.confirm = "These passwords don't match.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await resetPassword(token, password);
      await adoptSession();
      navigate("/dashboard", { replace: true });
    } catch (error) {
      if (error?.fields) setErrors(error.fields);
      // A link that lapsed between the check and the submit lands here.
      if (error?.status === 400 || error?.status === 410) {
        setState("invalid");
        setReason(error.message || "This reset link has expired.");
      } else {
        setNotice(error?.message || "Couldn't set your password. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const requestNewLink = async (event) => {
    event?.preventDefault();
    setNotice("");

    const target = (account.email || retryEmail).trim();
    if (!target) {
      setNotice("Enter the email address you sign in with.");
      return;
    }

    try {
      await requestPasswordReset(target);
      // Always the same answer whatever the account's state — deliberate, so
      // nobody can use this to discover which emails are registered. Never
      // branch on the response.
      setSent(true);
    } catch (error) {
      setNotice(error?.message || "Couldn't send a new link. Please contact us.");
    }
  };

  if (state === "checking") {
    return (
      <AuthShell brand={brand}>
        <div className="activate activate--centered" role="status">
          <span className="activate__spinner" aria-hidden="true" />
          <p>Checking your reset link…</p>
        </div>
      </AuthShell>
    );
  }

  if (state === "invalid") {
    return (
      <AuthShell brand={brand}>
        <div className="activate activate--centered">
          <span className="activate__warn">
            <Icon name="alertCircle" size={30} />
          </span>
          <h1 className="activate__title">This link doesn&apos;t work</h1>
          <p className="activate__sub">{reason}</p>

          {sent ? (
            <p className="activate__ok" role="status">
              <Icon name="checkCircle" size={16} />
              If that email has a Kribble account, a new link is on its way.
            </p>
          ) : (
            <form className="activate__resend" onSubmit={requestNewLink}>
              <Field
                id="retryEmail"
                label="Your email address"
                type="email"
                icon="mail"
                required
                placeholder="you@example.com"
                value={retryEmail}
                onChange={setRetryEmail}
                hint="We'll send a fresh reset link if this email has an account."
              />
              <Button type="submit" size="lg">
                Send me a new link
              </Button>
            </form>
          )}

          {notice ? (
            <p className="activate__error" role="alert">
              {notice}
            </p>
          ) : null}

          <p className="activate__foot">
            Or <Link to="/login">log in with your phone</Link> — a one-time code
            works without a password.
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell brand={brand}>
      <form className="activate" onSubmit={handleSubmit} noValidate>
        <h1 className="activate__title">
          {account.fullName
            ? `Hi ${account.fullName.split(" ")[0]}, choose a new password`
            : "Choose a new password"}
        </h1>
        <p className="activate__sub">
          {account.email ? (
            <>
              You&apos;ll sign in as <strong>{account.email}</strong>. Anywhere
              you&apos;re already signed in will be signed out.
            </>
          ) : (
            "Anywhere you're already signed in will be signed out."
          )}
        </p>

        <div className="activate__fields">
          <Field
            id="password"
            label="New password"
            type="password"
            icon="lock"
            required
            placeholder="Choose a password"
            value={password}
            onChange={setPassword}
            error={errors.password}
          />
          <Field
            id="confirm"
            label="Confirm password"
            type="password"
            icon="lock"
            required
            placeholder="Type it again"
            value={confirm}
            onChange={setConfirm}
            error={errors.confirm}
          />
        </div>

        <ul className="activate__rules">
          {RULES.map((rule) => {
            const met = rule.test(password);
            return (
              <li key={rule.id} className={met ? "is-met" : ""}>
                <Icon name={met ? "checkCircle" : "minusCircle"} size={15} />
                {rule.label}
              </li>
            );
          })}
        </ul>

        {notice ? (
          <p className="activate__error" role="alert">
            <Icon name="alertCircle" size={16} />
            {notice}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="activate__submit" disabled={saving}>
          {saving ? "Saving…" : "Set password and continue"}
        </Button>
      </form>
    </AuthShell>
  );
}
