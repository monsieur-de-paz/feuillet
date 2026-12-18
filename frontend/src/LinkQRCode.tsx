import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

export function LinkQRCode({
  url,
  label,
  filename,
}: {
  url: string;
  label: string;
  filename: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [shape, setShape] = useState<{ path: string; size: number }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setShape(undefined);
    setError(false);
    void import("qrcode-generator")
      .then(({ default: createQR }) => {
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
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [url]);
  if (error)
    return <p role="alert">QR code indisponible. Tu peux copier le lien.</p>;
  if (!shape) return <p role="status">Génération du QR code…</p>;
  return (
    <div className="utility-qr">
      <svg
        ref={svg}
        role="img"
        aria-label={label}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${shape.size} ${shape.size}`}
        width="192"
        height="192"
        shapeRendering="crispEdges"
      >
        <rect width="100%" height="100%" fill="white" />
        <path d={shape.path} fill="#111" />
      </svg>
      <button
        className="small-button"
        type="button"
        onClick={() => {
          if (!svg.current) return;
          const blob = new Blob(
            [new XMLSerializer().serializeToString(svg.current)],
            { type: "image/svg+xml" },
          );
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}
      >
        <Download size={16} aria-hidden="true" /> Enregistrer le QR code
      </button>
    </div>
  );
}
