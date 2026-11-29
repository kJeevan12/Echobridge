import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import Landing from "./Landing.jsx";
import "./styles.css";

// No hash in the URL = home page. "Get started" goes to #home and opens the dashboard.
function Root() {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const f = () => { setHash(location.hash.slice(1)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return hash ? <App /> : <Landing />;
}

createRoot(document.getElementById("root")).render(<Root />);