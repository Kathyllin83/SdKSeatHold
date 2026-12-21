interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly VITE_RESERVA_AQUI_ENGINE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
