import { createRoot } from "react-dom/client";
import App from "./app/App";
import { publicSiteOrigin } from "./lib/siteUrl";
import "./styles/index.css";

const c = document.createElement("link");
c.setAttribute("rel", "canonical");
c.setAttribute("href", `${publicSiteOrigin}/`);
document.head.appendChild(c);

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element #root not found");
}

createRoot(root).render(<App />);
