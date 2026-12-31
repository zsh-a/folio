import { UIProvider } from "@folio/react";
import { ReaderNavigation } from "./pwa/ReaderNavigation";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./reader-entry.css";
import "./theme/browser";

import { createRoot } from "react-dom/client";
import { App } from "@folio/reader-studio/app";
import { AppUpdateProvider } from "@folio/react";

/** Mount Reader without booting the workspace-wide Studio Runtime. */
export function mountReader(container: HTMLElement): void {
  createRoot(container).render(
    <UIProvider>
      <AppUpdateProvider>
        <ReaderNavigation>
          <App workspaceCollections />
        </ReaderNavigation>
      </AppUpdateProvider>
    </UIProvider>,
  );
}
