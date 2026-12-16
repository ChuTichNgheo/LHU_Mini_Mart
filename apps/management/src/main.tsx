import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Không tìm thấy phần tử #root để gắn ứng dụng Management.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
