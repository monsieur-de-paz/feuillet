import { Glass } from "glisse";

export default function ScreenGlass({ refract }: { refract: boolean }) {
  return (
    <>
      <Glass
        variant="regular"
        tint="var(--tile-glass)"
        className="bento-glass-material"
        data-glisse-refraction={refract ? undefined : "off"}
        aria-hidden="true"
      />
      <span className="bento-glass-veil" aria-hidden="true" />
    </>
  );
}
