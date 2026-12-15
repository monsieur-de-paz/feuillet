import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { FileDropWorkspace } from "./FileDropWorkspace";
import { setCsrf } from "./types";

const root = document.getElementById("file-drop-root");
if (root) {
  setCsrf(root.dataset.csrf ?? "");
  delete root.dataset.csrf;
  createRoot(root).render(
    <StrictMode><FileDropWorkspace maxSize={Number(root.dataset.maxSize)} /></StrictMode>,
  );
}
