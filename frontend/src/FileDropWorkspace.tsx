import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Download, FileUp, FileText, Link2, LockKeyhole, QrCode, Settings2 } from "lucide-react";
import { api, sizeLabel, thumbUrl, uploadLibraryFile, type FileRecord } from "./types";
import { errorText } from "./database-types";
import { LibraryNavigator, LibrarySearchField, fileExtension } from "./LibraryNavigator";

type Transfer = {
  token: string; file_id: string; name: string | null; expires_at: number;
  downloads: number; download_limit: number | null; status: "active" | "expired" | "revoked" | "exhausted";
  protected: boolean;
};
type TransferList = { transfers: Transfer[] };
const statusLabel = { active: "Actif", expired: "Expiré ou indisponible", revoked: "Révoqué", exhausted: "Limite atteinte" };
const expires = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function transferUrl(token: string) {
  return new URL(`transfer.php?key=${token}`, location.href).href;
}

function TransferQR({ url }: { url: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [shape, setShape] = useState<{ path: string; size: number }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void import("qrcode-generator").then(({ default: createQR }) => {
      if (!active) return;
      const qr = createQR(0, "M");
      qr.addData(url);
      qr.make();
      const count = qr.getModuleCount();
      let path = "";
      for (let y = 0; y < count; y++)
        for (let x = 0; x < count; x++)
          if (qr.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
      setShape({ path, size: count + 8 });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [url]);
  if (error) return <p role="alert">QR code indisponible. Tu peux copier le lien.</p>;
  if (!shape) return <p role="status">Génération du QR code…</p>;
  return <div className="utility-qr">
    <svg ref={svg} role="img" aria-label="QR code du lien de téléchargement" xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${shape.size} ${shape.size}`} width="192" height="192" shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="white" /><path d={shape.path} fill="#111" />
    </svg>
    <button className="small-button" type="button" onClick={() => {
      if (!svg.current) return;
      const blob = new Blob([new XMLSerializer().serializeToString(svg.current)], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "transfert-feuillet.svg";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }}><Download size={16} aria-hidden="true" /> Enregistrer le QR code</button>
  </div>;
}

function TransferFile({ file }: { file: FileRecord }) {
  const extension = fileExtension(file.name);
  return <>
    <span className="transfer-file-icon" aria-hidden="true">
      {file.mime.startsWith("image/") ? <img src={thumbUrl(file.id, 96)} alt="" loading="lazy" decoding="async" /> : <FileText size={21} />}
    </span>
    <span className="transfer-file-label"><strong>{file.name}</strong>
      <small>{[extension.toUpperCase(), sizeLabel(file.size)].filter(Boolean).join(" · ")}</small>
    </span>
  </>;
}

function TransferFilePicker({ files, onPick, disabled }: {
  files: FileRecord[]; onPick: (id: string) => void; disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  return <section className="transfer-file-picker" aria-label="Bibliothèque de fichiers">
    <LibrarySearchField value={query} onChange={value => { setQuery(value); setLimit(24); }} />
    <LibraryNavigator files={files} query={query} requested={null}>
      {visible => <>
        <div className="transfer-file-results">
          {visible.slice(0, limit).map(file => (
            <button type="button" className="transfer-file-result" key={file.id} disabled={disabled}
              aria-label={`Choisir ${file.name}`} onClick={() => onPick(file.id)}>
              <TransferFile file={file} /><span className="transfer-file-pick">Choisir</span>
            </button>
          ))}
        </div>
        {visible.length > limit && <button className="small-button" type="button" onClick={() => setLimit(limit + 24)}>
          Afficher plus de fichiers
        </button>}
      </>}
    </LibraryNavigator>
  </section>;
}

function UploadProgress({ progress, name }: { progress: number; name: string }) {
  const gradient = useId();
  const percent = Math.floor(Math.max(0, Math.min(1, progress)) * 100);
  const saving = percent === 100;

  return <div className="drop-upload-progress" data-saving={saving}>
    <div className="drop-meter" role="progressbar" aria-label="Progression de l’envoi"
      aria-valuenow={percent} aria-valuetext={saving ? "Fichier envoyé, enregistrement en cours" : undefined}>
      <div className="drop-meter-halo" aria-hidden="true" />
      <svg className="drop-meter-ring" viewBox="0 0 160 160" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop className="drop-ring-start" offset="0%" />
            <stop className="drop-ring-peak" offset="52%" />
            <stop className="drop-ring-end" offset="100%" />
          </linearGradient>
        </defs>
        <circle className="drop-meter-track" cx="80" cy="80" r="63" />
        <circle className="drop-meter-value" cx="80" cy="80" r="63" pathLength="100"
          stroke={`url(#${gradient})`} strokeDasharray="100" style={{ strokeDashoffset: 100 - percent }} />
      </svg>
      <span className="drop-meter-orbit" aria-hidden="true" />
      <span className="drop-meter-number" aria-hidden="true">{percent}<small> %</small></span>
    </div>
    <p className="drop-meter-phase" role="status">{saving ? "Enregistrement dans la bibliothèque…" : "Envoi du fichier…"}</p>
    <small className="drop-meter-filename">{name}</small>
  </div>;
}

export function FileDropWorkspace({ maxSize }: { maxSize: number }) {
  const initialFile = new URLSearchParams(location.search).get("file") || "";
  const [view, setView] = useState<"upload" | "share">(initialFile ? "share" : "upload");
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [lastFile, setLastFile] = useState<FileRecord | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [selected, setSelected] = useState(initialFile);
  const [changingFile, setChangingFile] = useState(false);
  const [hours, setHours] = useState("168");
  const [code, setCode] = useState("");
  const [limit, setLimit] = useState("");
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [shareReady, setShareReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const focusNewLink = useRef(false);
  const focusSelectedFile = useRef(false);
  const selectedFileButton = useRef<HTMLButtonElement>(null);
  const working = useRef(false);

  useEffect(() => {
    if (view !== "share") return;
    setShareReady(false);
    const controller = new AbortController();
    Promise.all([api<{ files: FileRecord[] }>("files", undefined, {}, controller.signal),
      api<TransferList>("transfer_list", undefined, {}, controller.signal)])
      .then(([library, links]) => {
        if (controller.signal.aborted) return;
        setFiles(library.files);
        setTransfers(links.transfers);
        setSelected(current => library.files.some(file => file.id === current) ? current : "");
        setShareReady(true);
      })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)); });
    return () => controller.abort();
  }, [view]);

  useEffect(() => {
    if (!localFile || !matchMedia("(pointer: fine)").matches) return;
    const field = nameRef.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    const suffix = localFile.name.lastIndexOf(".");
    field.setSelectionRange(0, suffix > 0 ? suffix : localFile.name.length);
  }, [localFile]);

  useEffect(() => {
    if (!expanded || !focusNewLink.current) return;
    focusNewLink.current = false;
    linkRef.current?.focus();
  }, [expanded]);

  useEffect(() => {
    if (!focusSelectedFile.current) return;
    focusSelectedFile.current = false;
    selectedFileButton.current?.focus({ preventScroll: true });
  }, [selected, changingFile]);

  async function perform(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try { await work(); }
    catch (error) { setError(errorText(error)); }
    finally { working.current = false; setBusy(false); }
  }
  function choose(file?: File) {
    if (!file) return;
    setNotice("");
    setLastFile(null);
    if (maxSize && file.size > maxSize) {
      setError(`Ce fichier dépasse la limite de ${sizeLabel(maxSize)}.`);
      setLocalFile(null);
      return;
    }
    setError("");
    setLocalFile(file);
    setName(file.name);
  }
  function upload(event: FormEvent) {
    event.preventDefault();
    if (!localFile) return;
    void perform(async () => {
      setProgress(0);
      try {
        const file = await uploadLibraryFile(localFile, name, setProgress);
        setLocalFile(null);
        setLastFile(file);
      } finally { setProgress(null); }
    });
  }
  function createTransfer(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    void perform(async () => {
      const result = await api<TransferList & { token: string }>("transfer_create", {
        file_id: selected, hours: Number(hours), code, message, download_limit: limit ? Number(limit) : null,
      });
      setTransfers(result.transfers);
      focusNewLink.current = true;
      setExpanded(result.token);
      setQr(false);
      setCode("");
      setMessage("");
      setNotice("Lien créé.");
    });
  }
  function revoke(token: string) {
    void perform(async () => {
      const result = await api<TransferList>("transfer_revoke", { token });
      setTransfers(result.transfers);
      setConfirm(null);
      setExpanded(null);
      setNotice("Lien révoqué.");
    });
  }

  const selectedFile = files.find(file => file.id === selected);
  return <main className="utility-workspace drop-workspace" data-view={view}>
    <div className="utility-heading"><h1>Dépôt de fichiers</h1></div>
    <nav className="utility-switch" aria-label="Dépôt de fichiers">
      <button type="button" disabled={busy} aria-pressed={view === "upload"} onClick={() => { setView("upload"); setError(""); setNotice(""); }}>
        <FileUp size={17} aria-hidden="true" /> Déposer
      </button>
      <button type="button" disabled={busy} aria-pressed={view === "share"} onClick={() => { setView("share"); setError(""); setNotice(""); }}>
        <Link2 size={17} aria-hidden="true" /> Partager
      </button>
    </nav>
    {error && <p className="utility-error" role="alert">{error}</p>}
    {notice && view === "share" && <p className="utility-notice" role="status"><Check size={17} aria-hidden="true" /> {notice}</p>}
    {view === "upload" ? <form className="utility-panel utility-fields" onSubmit={upload}>
      <input ref={inputRef} className="utility-file-input" type="file" tabIndex={-1} aria-label="Choisir le fichier à déposer"
        onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
      {progress !== null ? <UploadProgress progress={progress} name={name} />
        : <div className="drop-selection">
          {lastFile && <p className="drop-complete" role="status">
            <span className="drop-complete-icon" aria-hidden="true"><Check size={18} /></span>
            « {lastFile.name} » a été ajouté à la bibliothèque.
          </p>}
          <button className="utility-drop-zone" type="button" disabled={busy} data-dragging={dragging}
            data-selected={!!localFile} onClick={() => inputRef.current?.click()} onDragOver={event => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              setDragging(!busy);
            }} onDragLeave={() => setDragging(false)} onDrop={event => {
              event.preventDefault();
              setDragging(false);
              if (!busy) choose(event.dataTransfer.files[0]);
            }}>
            <span className="drop-file-emblem" aria-hidden="true"><FileUp size={28} /></span>
            <strong>{localFile ? localFile.name : lastFile ? "Déposer un autre fichier" : "Choisir ou déposer un fichier"}</strong>
            <small>{localFile ? `${sizeLabel(localFile.size)} · Cliquer pour remplacer` : maxSize ? `Jusqu’à ${sizeLabel(maxSize)}` : "Vers ta bibliothèque Feuillet"}</small>
          </button>
          {localFile && <div className="drop-file-actions">
            <label>Nom dans la bibliothèque
              <input ref={nameRef} value={name} onChange={event => setName(event.target.value)} required maxLength={240} disabled={busy} />
            </label>
            <button className="utility-primary" disabled={!name.trim() || busy}>
              Envoyer dans la bibliothèque
            </button>
          </div>}
          {lastFile && <button className="small-button drop-share-file" type="button" onClick={() => {
            setSelected(lastFile.id); setChangingFile(false); setView("share"); setNotice("");
          }}><Link2 size={16} aria-hidden="true" /> Partager ce fichier</button>}
        </div>}
    </form> : <>
      <form className="utility-panel utility-fields" onSubmit={createTransfer} aria-busy={busy}>
        <h2>Créer un lien de téléchargement</h2>
        {selectedFile && <div className="transfer-file-selection">
          <TransferFile file={selectedFile} />
          <button ref={selectedFileButton} className="small-button" type="button" aria-expanded={changingFile} disabled={busy}
            onClick={() => setChangingFile(!changingFile)}>{changingFile ? "Fermer la recherche" : "Changer de fichier"}</button>
        </div>}
        {!shareReady && !error && <p className="utility-caption" role="status">Ouverture de la bibliothèque…</p>}
        {shareReady && (!selectedFile || changingFile) && <TransferFilePicker files={files} disabled={busy}
          onPick={id => { focusSelectedFile.current = true; setSelected(id); setChangingFile(false); }} />}
        {selectedFile && <>
          <div className="transfer-link-options">
            <label>Expire après
              <select value={hours} onChange={event => setHours(event.target.value)} disabled={busy}>
                <option value="1">1 heure</option><option value="24">1 jour</option>
                <option value="72">3 jours</option><option value="168">7 jours</option>
                <option value="336">14 jours</option><option value="720">30 jours</option>
              </select>
            </label>
            <details className="transfer-advanced" onInvalid={event => { event.currentTarget.open = true; }}>
              <summary><Settings2 size={17} aria-hidden="true" /> Protection et options du lien</summary>
              <div className="utility-fields">
                <div className="utility-grid">
                  <label>Code d’accès facultatif
                    <input type="password" autoComplete="new-password" value={code} minLength={6} maxLength={64}
                      onChange={event => setCode(event.target.value)} placeholder="Au moins 6 caractères" disabled={busy} />
                  </label>
                  <label>Nombre maximal de téléchargements
                    <input type="number" min={1} max={10000} placeholder="Illimité" value={limit}
                      onChange={event => setLimit(event.target.value)} disabled={busy} />
                  </label>
                </div>
                <label>Message au destinataire, facultatif
                  <textarea rows={2} maxLength={400} value={message} onChange={event => setMessage(event.target.value)} disabled={busy} />
                </label>
              </div>
            </details>
          </div>
          <p className="utility-caption">Toute personne disposant du lien peut télécharger le fichier. Si tu ajoutes un code d’accès, envoie-le séparément.</p>
          <button className="utility-primary" disabled={!shareReady || busy || changingFile}><Link2 size={16} aria-hidden="true" /> Créer le lien</button>
        </>}
      </form>
      <section className="utility-shares" aria-label="Liens de téléchargement">
        <h2>Liens de téléchargement</h2>
        {!transfers.length && <p className="utility-caption">Aucun lien créé pour le moment.</p>}
        {transfers.map(transfer => {
          const url = transferUrl(transfer.token);
          const isOpen = expanded === transfer.token;
          const active = transfer.status === "active" && transfer.expires_at * 1000 > Date.now();
          const status = transfer.status === "active" && !active ? "expired" : transfer.status;
          return <article className="utility-panel utility-transfer" key={transfer.token}>
            <div className="utility-transfer-title">
              <strong>{transfer.name || "Fichier indisponible"}</strong>
              <span className="utility-chip" data-active={active}>{statusLabel[status]}</span>
              {transfer.protected && <LockKeyhole size={15} aria-label="Protégé par un code" />}
            </div>
            <small>{transfer.downloads}{transfer.download_limit === null ? "" : ` / ${transfer.download_limit}`} téléchargement{transfer.downloads === 1 ? "" : "s"}
              {" · "}Expire le {expires.format(transfer.expires_at * 1000)}</small>
            {active && <div className="utility-actions">
              <button type="button" className="small-button" aria-expanded={isOpen} onClick={() => {
                setExpanded(isOpen ? null : transfer.token); setQr(false); setConfirm(null);
              }}><Link2 size={16} aria-hidden="true" /> {isOpen ? "Masquer le lien" : "Afficher le lien"}</button>
              {confirm === transfer.token ? <>
                <button type="button" className="small-button utility-danger" disabled={busy} onClick={() => revoke(transfer.token)}>Confirmer la révocation</button>
                <button type="button" className="small-button" onClick={() => setConfirm(null)}>Annuler</button>
              </> : <button type="button" className="small-button" onClick={() => setConfirm(transfer.token)}>Révoquer</button>}
            </div>}
            {active && isOpen && <>
              <label className="utility-url">Lien à partager<input ref={linkRef} readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>
              <div className="utility-actions">
                <button type="button" className="small-button" onClick={async () => {
                  try { await navigator.clipboard.writeText(url); setCopied(transfer.token); setError(""); }
                  catch { setError("Sélectionne le lien pour le copier manuellement."); }
                }}>{copied === transfer.token ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  <span aria-live="polite">{copied === transfer.token ? "Lien copié" : "Copier"}</span>
                </button>
                <button type="button" className="small-button" aria-expanded={qr} onClick={() => setQr(!qr)}>
                  <QrCode size={16} aria-hidden="true" /> QR code
                </button>
              </div>
              {qr && <TransferQR key={url} url={url} />}
            </>}
          </article>;
        })}
      </section>
    </>}
  </main>;
}
