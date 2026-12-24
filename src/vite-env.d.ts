interface ImportMetaEnv {
  /** 後端 API 網址，例如 http://localhost:8080/api/v3；只放公開網址。 */
  readonly VITE_API_BASE_URL?: string;
  /** 即時連線網址，例如 ws://localhost:8080/ws；只放公開網址。 */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
