/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_APP_MODE?: string;
  readonly VITE_CUSTOMER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
