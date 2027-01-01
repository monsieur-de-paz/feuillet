import { FeuilletLogo } from "./FeuilletLogo";
import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import { api } from "./types";
import "./identity.css";

type KeyInfo = {
  id: string;
  label: string;
  created_at: string;
  last_used: string | null;
  origin: string;
};
type Identity = { login: string; keys: KeyInfo[] };
type Action = "register" | "rename" | "remove";

const supported =
  window.isSecureContext &&
  !!window.PublicKeyCredential &&
  !!navigator.credentials &&
  (location.protocol === "https:" || location.hostname === "localhost");

function bytes(value: string) {
  return Uint8Array.from(
    atob(value.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
}
function encode(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// Only remember the public credential ID, scoped to this Feuillet installation.
const keyHint = "feuillet.passkey:" + new URL(".", location.href).pathname;
function rememberedKey() {
  try { return localStorage.getItem(keyHint); }
  catch { return null; }
}

export async function authenticateWithKey(registration?: {
  password: string;
  label: string;
}, automatic?: AbortSignal, remember = false) {
  const remembered = automatic && rememberedKey();
  if (automatic && !remembered) return null;
  const action = registration ? "identity_register" : "identity_sign";
  const options = await api(
    action + "_options",
    registration ? { password: registration.password } : automatic ? { automatic: true, id: remembered } : {},
    {}, automatic,
  ).catch(error => {
    if (automatic) return null;
    throw error;
  });
  if (automatic && options?.available === false && rememberedKey() === remembered) {
    try { localStorage.removeItem(keyHint); } catch { /* Storage is optional. */ }
  }
  if (automatic && (!options?.publicKey || automatic.aborted || !document.hasFocus())) return null;
  const { publicKey } = options;
  publicKey.challenge = bytes(publicKey.challenge);
  if (remembered) publicKey.allowCredentials = [{ type: "public-key", id: bytes(remembered) }];
  if (registration) {
    publicKey.user.id = bytes(publicKey.user.id);
    for (const item of publicKey.excludeCredentials) item.id = bytes(item.id);
  }
  let key;
  try {
    key = (
      registration
        ? await navigator.credentials.create({ publicKey })
        : await navigator.credentials.get({ publicKey, signal: automatic })
    ) as PublicKeyCredential | null;
  } catch (error) {
    if (automatic) return null;
    if (error instanceof DOMException && error.name === "InvalidStateError")
      throw new Error("Cette clé est déjà enregistrée.");
    throw new Error(
      "Vérification annulée ou clé indisponible. Réessaie ou utilise ton mot de passe.",
    );
  }
  if (automatic && (!key || automatic.aborted)) return null;
  if (!key) throw new Error("Aucune clé sélectionnée.");
  const response = key.response;
  const common = {
    id: encode(key.rawId),
    clientDataJSON: encode(response.clientDataJSON),
  };
  if (registration && "attestationObject" in response) {
    return api(action, {
      ...common,
      label: registration?.label,
      attestationObject: encode(response.attestationObject as ArrayBuffer),
    });
  }
  const assertion = response as AuthenticatorAssertionResponse;
  const result = await api(action, {
    ...common,
    authenticatorData: encode(assertion.authenticatorData),
    signature: encode(assertion.signature),
    userHandle: assertion.userHandle && encode(assertion.userHandle),
  });
  if (remember && !automatic) {
    try { localStorage.setItem(keyHint, common.id); } catch { /* Manual login still works. */ }
  }
  return result;
}

export function KeyLogin({
  busy,
  onClick,
}: {
  busy: boolean;
  onClick: (remember: boolean) => void;
}) {
  const [choice, setRemember] = useState<boolean>();
  const remember = choice ?? !!rememberedKey();
  if (!supported) return null;
  return (
    <div className="key-login-group">
      <label className="key-remember">
        <input type="checkbox" checked={remember} disabled={busy} onChange={event => {
          const checked = event.currentTarget.checked;
          setRemember(checked);
          if (!checked) {
            try { localStorage.removeItem(keyHint); } catch { /* Storage unavailable. */ }
          }
        }} />
        Se souvenir de cet appareil
      </label>
      <button
        type="button"
        className="small-button key-login"
        disabled={busy}
        onClick={() => onClick(remember)}
      >
        <Fingerprint size={19} /> Utiliser une clé d’accès
      </button>
    </div>
  );
}

export function LoginFields() {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label className="login-field">
        <span>Identifiant</span>
        <input
          name="username"
          type="text"
          autoComplete="username"
          placeholder="Facultatif pour le propriétaire"
          spellCheck={false}
          autoCapitalize="none"
          maxLength={48}
        />
      </label>
      <div className="login-field">
        <label htmlFor="login-password">Mot de passe</label>
        <div className="login-password">
          <input
            id="login-password"
            name="password"
            type={visible ? "text" : "password"}
            required
            autoComplete="current-password"
          />
          <button
            type="button"
            aria-label={
              visible ? "Masquer le mot de passe" : "Afficher le mot de passe"
            }
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
    </>
  );
}

export function LoginPage({ busy, error, login, back, automatic }: {
  busy: boolean;
  error: string;
  login: (event?: React.FormEvent<HTMLFormElement>, signal?: AbortSignal, remember?: boolean) => Promise<void>;
  back?: () => void;
  automatic: boolean;
}) {
  const request = useRef<AbortController | null>(null);
  const [prompting, setPrompting] = useState(false);
  const startLogin = useRef(login);
  useEffect(() => {
    if (!supported || !automatic || !rememberedKey()) return;
    const controller = new AbortController();
    request.current = controller;
    function start() {
      if (controller.signal.aborted || !document.hasFocus()) return;
      window.removeEventListener("focus", start);
      setPrompting(true);
      void startLogin.current(undefined, controller.signal).finally(() => setPrompting(false));
    }
    const timer = window.setTimeout(() => {
      if (document.hasFocus()) start();
      else window.addEventListener("focus", start);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", start);
      controller.abort();
    };
  }, [automatic]);
  const cancel = () => request.current?.abort();
  return (
    <main className="login-page" onKeyDown={e => {
      if (e.key === "Escape" && !busy) back?.();
    }}>
      <svg className="login-landscape" viewBox="0 0 1440 380" preserveAspectRatio="none" fill="none" aria-hidden="true">
        {Array.from({ length: 19 }, (_, i) => (
          <path key={i} d={`M-20 ${40+i*18} C240 ${-40+i*24} 336 ${410-i*4} 720 ${324+i*6} S1140 ${-10+i*21} 1460 ${82+i*13}`} />
        ))}
      </svg>
      {back && <button type="button" className="login-back" disabled={busy && !prompting} onClick={() => { cancel(); back(); }}>
        <ArrowLeft size={17} /> Retour
      </button>}
      <form className="login-form" onInput={cancel} onSubmit={e => {
        e.preventDefault();
        cancel();
        if (!busy) void login(e);
      }}>
        <header>
          <div><FeuilletLogo size={34} /> Feuillet.</div>
          <h1>Connexion</h1>
        </header>
        <LoginFields />
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="login-actions">
          <button type="submit" className="primary-button" disabled={busy}>
            {busy && !prompting ? "Connexion…" : "Se connecter"} <ArrowRight size={17} />
          </button>
          <KeyLogin busy={busy} onClick={remember => { cancel(); void login(undefined, undefined, remember); }} />
        </div>
      </form>
    </main>
  );
}

export function IdentitySettings() {
  const [identity, setIdentity] = useState<Identity>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<{ action: Action; key?: KeyInfo }>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<Identity>("identity_settings", undefined, {}, controller.signal)
      .then(setIdentity)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  function choose(action?: Action, key?: KeyInfo) {
    setError("");
    setNotice("");
    setPending(action ? { action, key } : undefined);
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending || busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    try {
      const { action, key } = pending;
      const result =
        action === "register"
          ? await authenticateWithKey({
              password,
              label: String(form.get("label")),
            })
          : await api("identity_" + action, {
              password,
              login: form.get("username"),
              id: key?.id,
            });
      setIdentity(result);
      choose();
      setNotice(
        action === "register"
          ? "Clé ajoutée. Tu peux te connecter sans mot de passe."
          : action === "rename"
            ? "Identifiant mis à jour."
            : "Clé révoquée.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="identity-panel">
      {identity && (
        <>
          <div className="identity-row">
            <UserRound size={18} />
            <span>
              <small>Identifiant administrateur</small>
              <strong>{identity.login}</strong>
            </span>
            <button
              type="button"
              className="small-button"
              disabled={!!pending}
              onClick={() => choose("rename")}
            >
              <Pencil size={14} />
              Modifier
            </button>
          </div>
          {identity.keys.map((key) => (
            <div key={key.id} className="identity-row">
              <KeyRound size={18} />
              <span>
                <strong>{key.label}</strong>
                <small>
                  {key.origin} · {key.last_used ? "Utilisée" : "Créée"} le{" "}
                  {new Date(key.last_used || key.created_at).toLocaleDateString(
                    "fr-FR",
                  )}
                </small>
              </span>
              <button
                type="button"
                className="icon-button"
                disabled={!!pending}
                aria-label={"Révoquer " + key.label}
                onClick={() => choose("remove", key)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {!pending &&
            (supported ? (
              <button
                type="button"
                className="small-button"
                onClick={() => choose("register")}
              >
                <Fingerprint size={18} /> Ajouter une clé d’accès
              </button>
            ) : (
              <small>
                Pour ajouter une clé, ouvre Feuillet en HTTPS ou sur localhost
                avec un navigateur compatible.
              </small>
            ))}
          {pending && (
            <form className="identity-confirm" onSubmit={submit}>
              {pending.action === "register" && (
                <label>
                  Nom de la clé
                  <input
                    name="label"
                    placeholder="Par exemple, Mac personnel"
                    maxLength={80}
                    required
                    autoFocus
                  />
                </label>
              )}
              {pending.action === "rename" && (
                <label>
                  Nouvel identifiant
                  <input
                    name="username"
                    defaultValue={identity.login}
                    maxLength={48}
                    minLength={3}
                    autoComplete="username"
                    autoCapitalize="none"
                    required
                    autoFocus
                  />
                </label>
              )}
              {pending.action === "remove" && (
                <strong>Révoquer la clé « {pending.key?.label} » ?</strong>
              )}
              {pending.action !== "rename" && (
                <input
                  type="hidden"
                  name="username"
                  value={identity.login}
                  autoComplete="username"
                />
              )}
              <label>
                Confirme ton mot de passe
                <input
                  type="password"
                  name="password"
                  required
                  autoComplete="current-password"
                />
              </label>
              <div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => choose()}
                  className="small-button"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={busy}
                >
                  {busy
                    ? "Vérification…"
                    : pending.action === "register"
                      ? "Créer la clé"
                      : pending.action === "remove"
                        ? "Révoquer"
                        : "Valider"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
