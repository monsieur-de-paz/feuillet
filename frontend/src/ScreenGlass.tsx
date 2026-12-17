import { Glass } from "glisse";

export default function ScreenGlass() {
  return (
    <Glass
      variant="regular"
      tint="var(--tile-glass)"
      className="bento-glass-material"
      aria-hidden="true"
    />
  );
}
