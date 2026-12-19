import { createRoot } from "react-dom/client";
import App from "./app/App";
import { initNativeShell } from "./lib/nativeBootstrap";
import "./styles/index.css";

initNativeShell();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element #root not found");
}

createRoot(root).render(<App />);
