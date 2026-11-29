import { Image as ImageIcon, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, safeLink } from "./types";
import "./InternetImagePicker.css";

export type InternetImage = {
  provider: "commons" | "openverse" | "nasa";
  id?: string;
  title: string;
  label?: string;
  thumb: string;
  source_url: string;
  source_name: string;
  license: string;
};

const examples = ["Bras robotisé", "Pont suspendu", "Renard roux"];
type SearchState = {
  query: string;
  images: InternetImage[];
  warnings: string[];
};
function ImageResult({
  image,
  busy,
  onPick,
}: {
  image: InternetImage;
  busy: boolean;
  onPick: (image: InternetImage) => void;
}) {
  const [unavailable, setUnavailable] = useState(false);
  const title = (image.label || image.title.replace(/^File:/, "")).replace(
    /_/g,
    " ",
  );
  return (
    <div className="internet-result">
      <button
        type="button"
        disabled={busy}
        onClick={() => onPick(image)}
        aria-label={`Importer ${title}`}
      >
        <span className="internet-thumbnail">
          {unavailable ? (
            <ImageIcon size={24} aria-label="Aperçu indisponible" />
          ) : (
            <img
              src={image.thumb}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setUnavailable(true)}
            />
          )}
        </span>
        <strong title={title}>{title}</strong>
      </button>
      <a
        href={safeLink(image.source_url)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {image.source_name}
        {image.license ? ` · ${image.license}` : ""} ↗
      </a>
    </div>
  );
}

export function InternetImagePicker({
  busy,
  onPick,
}: {
  busy: boolean;
  onPick: (image: InternetImage) => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function search(value: string) {
    const term = value.trim();
    if (!term) return;
    current.current?.abort();
    const request = new AbortController();
    current.current = request;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await api<{
        images: InternetImage[];
        warnings: string[];
      }>("image_search", undefined, { q: term }, request.signal);
      if (!request.signal.aborted) setResult({ ...response, query: term });
    } catch (failure) {
      if (!request.signal.aborted) setError((failure as Error).message);
    } finally {
      if (current.current === request) {
        current.current = null;
        if (!request.signal.aborted) setLoading(false);
      }
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(query);
  }
  return (
    <div className="internet-picker">
      <form
        onSubmit={submit}
        className="internet-search"
        role="search"
        aria-label="Images sur Internet"
      >
        <input
          type="search"
          required
          maxLength={120}
          aria-label="Rechercher une image"
          placeholder="Un sujet, un objet, un paysage…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="submit"
          className="primary-button"
          disabled={busy || !query.trim()}
        >
          <Search size={17} aria-hidden="true" /> Rechercher
        </button>
      </form>
      {!result && !loading && !error && (
        <div className="internet-examples">
          {examples.map((example) => (
            <button
              type="button"
              className="small-button"
              key={example}
              disabled={busy}
              onClick={() => {
                setQuery(example);
                void search(example);
              }}
            >
              {example}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="muted">
          Recherche d’images…
        </p>
      )}
      {result && (
        <>
          <p role="status" className="internet-result-count">
            {result.images.length
              ? `${result.images.length} résultat${result.images.length === 1 ? "" : "s"} pour « ${result.query} »`
              : `Aucune image pertinente pour « ${result.query} ».`}
          </p>
          {result.warnings.length > 0 && (
            <p className="muted internet-source-status">
              Sources indisponibles pour cette recherche –{" "}
              {result.warnings.join(", ")}.
            </p>
          )}
          {result.images.length > 0 && (
            <div
              className="internet-results"
              role="region"
              aria-label="Résultats de recherche"
              tabIndex={0}
            >
              {result.images.map((image) => (
                <ImageResult
                  key={`${result.query}-${image.provider}-${image.id || image.title}`}
                  image={image}
                  busy={busy}
                  onPick={onPick}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
