/**
 * Browser-based Google OAuth 2.0 sign-in for Gemini without requiring a manual API key.
 * Uses the OAuth 2.0 token flow in a popup window and returns a Bearer access token
 * compatible with Google's OpenAI-compatible Gemini endpoint.
 */

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
const CLIENT_ID_STORAGE_KEY = "videolab-google-oauth-client-id";

export const GOOGLE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/generative-language.retriever",
  "openid",
  "email",
  "profile",
].join(" ");

export interface GoogleOAuthResult {
  accessToken: string;
  expiresIn: number;
  email?: string;
  name?: string;
}

export function getGoogleOAuthClientId(): string {
  const envId = (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim();
  if (envId) return envId;
  try {
    return localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveGoogleOAuthClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Called early in main.tsx when this window is the OAuth redirect popup.
 * Returns true if the popup handled the callback and should stop booting the app.
 */
export function handleGoogleOAuthPopupCallback(): boolean {
  if (typeof window === "undefined" || !window.opener) return false;
  const hash = window.location.hash;
  if (!hash || (!hash.includes("access_token=") && !hash.includes("error="))) {
    return false;
  }
  const params = new URLSearchParams(hash.slice(1));
  const payload = {
    type: "videolab-google-oauth",
    accessToken: params.get("access_token"),
    expiresIn: Number(params.get("expires_in") || "3600"),
    state: params.get("state"),
    error: params.get("error"),
    errorDescription: params.get("error_description"),
  };
  try {
    window.opener.postMessage(payload, window.location.origin);
  } finally {
    window.close();
  }
  return true;
}

export async function signInWithGoogleOAuth(clientId?: string): Promise<GoogleOAuthResult> {
  const resolvedId = (clientId ?? getGoogleOAuthClientId()).trim();
  if (!resolvedId) {
    throw new Error("Enter your Google OAuth Client ID first (or set VITE_GOOGLE_OAUTH_CLIENT_ID).");
  }

  const state = crypto.randomUUID();
  const redirectUri = window.location.origin + "/";
  const authUrl = new URL(GOOGLE_AUTH_URL);
  authUrl.searchParams.set("client_id", resolvedId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "token");
  authUrl.searchParams.set("scope", GOOGLE_OAUTH_SCOPES);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("prompt", "select_account");

  const width = 520;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    authUrl.toString(),
    "videolab-google-oauth",
    `width=${width},height=${height},left=${left},top=${top},popup=yes`,
  );

  if (!popup) {
    throw new Error("Popup blocked by browser. Allow popups for this site and try again.");
  }

  const tokenData = await new Promise<{ accessToken: string; expiresIn: number }>((resolve, reject) => {
    const timer = window.setInterval(() => {
      if (popup.closed) {
        cleanup();
        reject(new Error("Google sign-in was cancelled."));
      }
    }, 350);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.type !== "videolab-google-oauth") return;
      if (data.state !== state) return;
      cleanup();
      if (typeof data.error === "string" && data.error) {
        reject(new Error(typeof data.errorDescription === "string" && data.errorDescription ? data.errorDescription : data.error));
        return;
      }
      if (typeof data.accessToken !== "string" || !data.accessToken) {
        reject(new Error("Google did not return an access token."));
        return;
      }
      resolve({
        accessToken: data.accessToken,
        expiresIn: typeof data.expiresIn === "number" ? data.expiresIn : 3600,
      });
    };

    const cleanup = () => {
      window.clearInterval(timer);
      window.removeEventListener("message", onMessage);
    };

    window.addEventListener("message", onMessage);
  });

  let email: string | undefined;
  let name: string | undefined;
  try {
    const infoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.accessToken}` },
    });
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { email?: string; name?: string };
      email = info.email;
      name = info.name;
    }
  } catch {
    // non-fatal: token still works even if userinfo fetch fails
  }

  return {
    accessToken: tokenData.accessToken,
    expiresIn: tokenData.expiresIn,
    email,
    name,
  };
}
