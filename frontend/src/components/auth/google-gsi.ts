const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleErrorResponse {
  type?: string;
  message?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    prompt?: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: GoogleErrorResponse) => void;
  }) => GoogleTokenClient;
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

let scriptLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In chỉ khả dụng trên trình duyệt.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          scriptLoadPromise = null;
          reject(new Error('Không tải được thư viện Google Identity Services.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Không tải được thư viện Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

/**
 * Opens the real Google OAuth 2.0 account-selection popup and returns an `access_token`
 * verified against the configured Google OAuth Client ID.
 */
export async function requestGoogleAccessToken(clientId: string): Promise<string> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new Error(
      'Chưa cấu hình VITE_GOOGLE_CLIENT_ID trong frontend/.env.local để đăng nhập Google thật.',
    );
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services chưa sẵn sàng trên trình duyệt.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: (response) => {
        if (response.error) {
          reject(
            new Error(
              response.error_description ||
                'Đăng nhập Google bị từ chối hoặc chưa hoàn tất.',
            ),
          );
          return;
        }
        if (!response.access_token) {
          reject(new Error('Không nhận được mã truy cập từ Google.'));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.'));
          return;
        }
        if (err.type === 'popup_failed_to_open') {
          reject(
            new Error(
              'Trình duyệt đã chặn cửa sổ bật lên của Google. Vui lòng cho phép popup rồi thử lại.',
            ),
          );
          return;
        }
        reject(new Error(err.message || 'Không thể mở cửa sổ đăng nhập Google.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });
}

