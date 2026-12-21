import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

const initialWorkspace =
  new URLSearchParams(window.location.search).get("mode") === "lab"
    ? "protocol-lab"
    : "studio";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App initialWorkspace={initialWorkspace} />
  </React.StrictMode>
);
