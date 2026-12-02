// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoginResponseData } from '@shared/contracts/ojt-contract';
import { DEFAULT_DEMO_PASSWORD } from '@shared/seed/ojt-auth-accounts';
import { ojtApiClient } from '../api/ojt-client';
import { LoginPage } from '../components/auth/LoginPage';
import { OjtWorkspace } from '../shell/OjtWorkspace';

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  ojtApiClient.resetMockSeed();
});

afterEach(async () => {
  await ojtApiClient.logout();
  cleanup();
});

describe('LoginPage and role-based workspace navigation', () => {
  it('shows all 3 system roles and surfaces validation/credential errors', async () => {
    const user = userEvent.setup();
    render(<LoginPage onLoginSuccess={() => undefined} />);

    expect(screen.getByText('/student')).toBeTruthy();
    expect(screen.getByText('/company')).toBeTruthy();
    expect(screen.getByText('/admin')).toBeTruthy();

    await user.type(screen.getByLabelText('Email đăng nhập'), 'khoinmse170001@fpt.edu.vn');
    await user.type(screen.getByLabelText('Mật khẩu'), 'sai-mat-khau');
    await user.click(screen.getByTestId('login-submit-button'));

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Email hoặc mật khẩu không đúng',
    );
  });

  it('navigates to /student, /company, and /admin based on authenticated role', async () => {
    const user = userEvent.setup();
    render(<OjtWorkspace />);

    expect(window.location.pathname).toBe('/login');

    // 1. STUDENT login -> /student
    await user.click(screen.getByTestId('demo-preset-SV_SE170001'));
    await user.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/student');
    });
    expect(await screen.findByTestId('student-workspace')).toBeTruthy();
    expect(screen.getByTestId('session-user-bar').textContent).toContain('Nguyễn Minh Khôi');

    // Logout -> back to /login
    await user.click(screen.getByTestId('logout-button'));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/login');
    });

    // 2. COMPANY login -> /company
    await user.click(screen.getByTestId('demo-preset-COMP_FPT'));
    await user.click(screen.getByTestId('login-submit-button'));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/company');
    });
    expect(await screen.findByTestId('company-workspace')).toBeTruthy();

    // Logout -> back to /login
    await user.click(screen.getByTestId('logout-button'));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/login');
    });

    // 3. ADMIN login -> /admin
    await user.type(screen.getByLabelText('Email đăng nhập'), 'admin@fpt.edu.vn');
    await user.type(screen.getByLabelText('Mật khẩu'), DEFAULT_DEMO_PASSWORD);
    await user.click(screen.getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/admin');
    });
    expect(await screen.findByTestId('admin-workspace')).toBeTruthy();
  });

  it('shows configuration error when VITE_GOOGLE_CLIENT_ID is missing and runs real Google OAuth flow when configured', async () => {
    const user = userEvent.setup();
    const onLoginSuccess = vi.fn();

    const { rerender } = render(
      <LoginPage googleClientId="" onLoginSuccess={onLoginSuccess} />,
    );
    await user.click(screen.getByTestId('google-login-button'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'VITE_GOOGLE_CLIENT_ID',
    );

    const completedSession: LoginResponseData = {
      token: 'real-session-token',
      user: {
        userId: 'SV_SE180099',
        role: 'STUDENT',
        displayName: 'Lê Minh Tân',
        email: 'tanlmse180099@gmail.com',
        major: 'KTPM',
      },
    };

    const loginWithGoogle = vi
      .fn()
      .mockResolvedValueOnce({
        success: true,
        serverTime: '2026-12-01T09:00:00+07:00',
        data: {
          status: 'NEEDS_STUDENT_CODE',
          pendingToken: 'pending-123',
          googleProfile: {
            email: 'tanlmse180099@gmail.com',
            fullName: 'Lê Minh Tân',
          },
        },
      })
      .mockResolvedValueOnce({
        success: true,
        serverTime: '2026-12-01T09:00:00+07:00',
        data: {
          status: 'AUTHENTICATED',
          ...completedSession,
        },
      });

    const completeGoogleOnboarding = vi.fn().mockResolvedValueOnce({
      success: true,
      serverTime: '2026-12-01T09:00:00+07:00',
      data: completedSession,
    });

    const requestGoogleToken = vi.fn().mockResolvedValue('real-google-access-token');

    rerender(
      <LoginPage
        googleClientId="real-client-id.apps.googleusercontent.com"
        requestGoogleToken={requestGoogleToken}
        client={{
          login: vi.fn(),
          loginWithGoogle,
          completeGoogleOnboarding,
        }}
        onLoginSuccess={onLoginSuccess}
      />,
    );

    // First Google login -> asks for MSSV
    await user.click(screen.getByTestId('google-login-button'));
    expect(requestGoogleToken).toHaveBeenCalledWith('real-client-id.apps.googleusercontent.com');
    expect(loginWithGoogle).toHaveBeenCalledWith({ accessToken: 'real-google-access-token' });
    expect(await screen.findByTestId('google-onboarding-section')).toBeTruthy();

    await user.type(screen.getByTestId('onboarding-student-code-input'), 'SE180099');
    await user.click(screen.getByTestId('onboarding-submit-button'));
    expect(completeGoogleOnboarding).toHaveBeenCalledWith({
      pendingToken: 'pending-123',
      studentCode: 'SE180099',
      major: 'KTPM',
    });
    expect(onLoginSuccess).toHaveBeenCalledWith(completedSession);

    // Subsequent Google login -> enters directly without onboarding
    await user.click(screen.getByTestId('google-login-button'));
    expect(onLoginSuccess).toHaveBeenCalledTimes(2);
  });
});
