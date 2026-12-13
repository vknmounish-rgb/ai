/* VJ CloudTech Supabase Auth. Password verification and hashing are handled by Supabase Auth.
   The browser stores only the Supabase-managed session, never the user's password. */
(() => {
  const ADMIN_EMAIL = 'vjcloudtech@vjct.co.uk';
  const url = window.VJ_SUPABASE_URL;
  const key = window.VJ_SUPABASE_ANON_KEY;
  if (!url || !key || url.includes('PASTE_') || key.includes('PASTE_')) {
    window.vjAuthError = 'Supabase has not been configured. Check supabase-config.js.';
    return;
  }
  if (!window.supabase?.createClient) {
    window.vjAuthError = 'Supabase client library could not be loaded.';
    return;
  }
  const client = window.supabase.createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.vjSupabase = client;

  async function getAal() {
    const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    return data;
  }
  async function getTotpFactors() {
    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw error;
    return data.totp || [];
  }
  async function getVerifiedTotp() {
    return (await getTotpFactors()).find((factor) => factor.status === 'verified') || null;
  }
  async function requireAdminAal2() {
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user || (user.email || '').toLowerCase() !== ADMIN_EMAIL) {
      throw new Error('Access denied. This page is reserved for the authorised administrator.');
    }
    const aal = await getAal();
    if (aal.currentLevel !== 'aal2') throw new Error('Complete authenticator verification before accessing private storage.');
    if (!(await getVerifiedTotp())) throw new Error('An authenticator must be enrolled before accessing private storage.');
    return user;
  }

  window.VJSecureAuth = {
    client, ADMIN_EMAIL, getAal, getVerifiedTotp, requireAdminAal2,
    async startSignIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: String(password || '')
      });
      if (error) throw error;
      const user = data.user;
      if (!user || !user.email_confirmed_at) {
        await client.auth.signOut();
        throw new Error('Verify your email address before signing in. Check your inbox for the confirmation code.');
      }

      // VJ CloudTech accepts exactly one TOTP factor and no phone MFA factors.
      // The TOTP secret is added to Zoho OneAuth by scanning the QR code.
      const { data: listed, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      const totp = listed.totp || [];
      const phone = listed.phone || [];
      if (phone.length > 0 || totp.length > 1) {
        await client.auth.signOut();
        throw new Error('This account has more than one authenticator factor. Sign-in is blocked until support helps reset the extra factor. Contact vjcloudtech@vjct.co.uk.');
      }

      const verified = totp.find((factor) => factor.status === 'verified');
      if (verified) {
        const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: verified.id });
        if (challengeError) throw challengeError;
        return {
          mode: 'challenge',
          user,
          factorId: verified.id,
          challengeId: challenge.id,
          factorName: 'Zoho OneAuth'
        };
      }

      // Preserve an unfinished setup. Automatically deleting it on every login
      // changes the secret/QR and can trap the user in a repeated setup loop.
      const pending = totp.find((factor) => factor.status === 'unverified');
      if (pending) {
        return {
          mode: 'pending',
          user,
          factorId: pending.id,
          factorName: 'Zoho OneAuth'
        };
      }

      // MFA is optional for standard accounts; the authorised administrator must use TOTP.
      if ((user.email || '').toLowerCase() !== ADMIN_EMAIL) return { mode: 'ok', user };

      const { data: setup, error: setupError } = await client.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'VJ CloudTech',
        friendlyName: 'VJ CloudTech - OneAuth'
      });
      if (setupError) throw setupError;
      return {
        mode: 'enroll',
        user,
        factorId: setup.id,
        qrCode: setup.totp.qr_code,
        uri: setup.totp.uri,
        secret: setup.totp.secret
      };
    },
    async restartPendingTotpEnrollment(factorId) {
      const { data: listed, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      const pending = (listed.totp || []).find((factor) => factor.id === factorId && factor.status === 'unverified');
      if (!pending) throw new Error('The unfinished authenticator setup was not found. Sign in again.');
      const { error: removeError } = await client.auth.mfa.unenroll({ factorId: pending.id });
      if (removeError) throw removeError;
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'VJ CloudTech',
        friendlyName: 'VJ CloudTech - OneAuth'
      });
      if (error) throw error;
      return { factorId: data.id, qrCode: data.totp.qr_code, uri: data.totp.uri, secret: data.totp.secret };
    },
    async beginTotpEnrollment() {
      const { data: listed, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      const verified = (listed.totp || []).find((factor) => factor.status === 'verified');
      if (verified) throw new Error('An authenticator is already connected to this account. Sign out and sign in again to verify it.');
      const pending = (listed.totp || []).find((factor) => factor.status === 'unverified');
      if (pending) throw new Error('An unfinished authenticator setup already exists. Sign in and enter the code from the authenticator app you originally scanned. The existing setup has been preserved.');

      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'VJ CloudTech authenticator'
      });
      if (error) throw error;
      return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
    },
    async verifyTotpEnrollment(factorId, code) {
      const otp = String(code || '').trim();
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the current 6-digit code from Zoho OneAuth.');
      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;
      const { error } = await client.auth.mfa.verify({ factorId, challengeId: challenge.id, code: otp });
      if (error) throw error;
      const aal = await getAal();
      if (aal.currentLevel !== 'aal2') throw new Error('Authenticator setup was not confirmed. Please try again.');
      return client.auth.getUser();
    },
    async cancelTotpEnrollment(factorId) {
      if (!factorId) return;
      const { data, error } = await client.auth.mfa.listFactors();
      if (error) throw error;
      const pending = (data.totp || []).find((factor) => factor.id === factorId && factor.status !== 'verified');
      if (pending) {
        const { error: removeError } = await client.auth.mfa.unenroll({ factorId });
        if (removeError) throw removeError;
      }
    },
    async challengeFactor(factorId) {
      const { data, error } = await client.auth.mfa.challenge({ factorId });
      if (error) throw error;
      return data.id;
    },
    async verifyCode(_factorId, _challengeId, code) {
      const otp = String(code || '').trim();
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the current code from Zoho OneAuth.');

      // Re-read the signed-in user's verified factor instead of trusting a
      // factor ID carried through the page state. This prevents an empty,
      // stale, or malformed factor_id from reaching Supabase.
      const factor = await getVerifiedTotp();
      if (!factor || typeof factor.id !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(factor.id)) {
        throw new Error('No valid verified authenticator was found for this account. Please sign in again or contact support.');
      }

      const { error } = await client.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: otp
      });
      if (error) throw error;
      const aal = await getAal();
      if (aal.currentLevel !== 'aal2') throw new Error('Verification did not establish the required security level. Try again.');
      return client.auth.getUser();
    },
    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    }
  };
})();