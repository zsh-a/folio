import { UIProvider } from "@folio/react";
import "@folio/react/base.css";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";

const container = document.getElementById("root");
if (container === null) throw new Error("missing #root");

createRoot(container).render(
  <UIProvider>
    <App />
  </UIProvider>,
);
