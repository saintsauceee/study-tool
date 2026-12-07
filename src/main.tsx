import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "./styles.css";
import App from "./App";

// No StrictMode: its double-run effects fight pdf.js over the same canvas.
createRoot(document.getElementById("root")!).render(<App />);
