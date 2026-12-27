const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";

interface GoogleCodeResponse {
  code?: string;
  error?: string;
  error_description?: string;
}

interface GoogleCodeClientError {
  type?: string;
  message?: string;
}

interface GoogleCodeClient {
  requestCode: () => void;
}

interface GoogleAccountsOAuth2 {
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode?: "popup" | "redirect";
    select_account?: boolean;
    callback: (response: GoogleCodeResponse) => void;
    error_callback?: (error: GoogleCodeClientError) => void;
  }) => GoogleCodeClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export class GoogleAuthCancelledError extends Error {
  constructor() {
    super("Google sign-in was cancelled.");
    this.name = "GoogleAuthCancelledError";
  }
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google sign-in is only available in the browser."));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );

    const handleLoad = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
      } else {
        gisLoadPromise = null;
        reject(new Error("Google Identity Services did not initialize properly."));
      }
    };

    const handleError = () => {
      gisLoadPromise = null;
      reject(new Error("Failed to load Google Sign-In script. Please check your connection."));
    };

    if (existing) {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener("load", handleLoad, { once: true });
      existing.addEventListener("error", handleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = handleLoad;
    script.onerror = handleError;
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestGoogleAuthCode(): Promise<string> {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error(
      "Google sign-in is not configured. Missing NEXT_PUBLIC_GOOGLE_CLIENT_ID."
    );
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Google Identity Services is unavailable right now.");
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initCodeClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "openid email profile",
      ux_mode: "popup",
      select_account: true,
      callback: (response) => {
        if (response.error) {
          if (response.error === "access_denied") {
            reject(new GoogleAuthCancelledError());
            return;
          }
          reject(
            new Error(
              response.error_description ||
                "Google sign-in failed. Please try again."
            )
          );
          return;
        }
        if (!response.code) {
          reject(new Error("Google did not return an authorization code."));
          return;
        }
        resolve(response.code);
      },
      error_callback: (err) => {
        if (err.type === "popup_closed") {
          reject(new GoogleAuthCancelledError());
          return;
        }
        if (err.type === "popup_failed_to_open") {
          reject(
            new Error(
              "Could not open Google sign-in popup. Please allow popups and try again."
            )
          );
          return;
        }
        reject(new Error(err.message || "Google sign-in could not be completed."));
      },
    });

    client.requestCode();
  });
}
