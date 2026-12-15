/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly REACT_APP_API_URL?: string;
  readonly REACT_APP_GOOGLE_OAUTH_CLIENT_ID?: string;
  readonly REACT_APP_KAKAO_REST_API_KEY?: string;
  readonly REACT_APP_KAKAO_REDIRECT_URI?: string;
}

declare module 'react-fullpage';
