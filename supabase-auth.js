/* VJ CloudTech Supabase Auth. Password verification and hashing are handled by Supabase Auth.
   The browser stores only the Supabase-managed session, never the user's password. */
(() => {
  const ADMIN_EMAIL = 'vijaynellore@vjct.co.uk';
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
  async function getVerifiedTotp() {
    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw error;
    return (data.totp || []).find((factor) => factor.status === 'verified') || null;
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
      // Use Supabase's assurance-level result as the source of truth for
      // whether this account has MFA configured. A verified factor must never
      // silently fall through to a normal sign-in.
      const aal = await getAal();
      const factor = await getVerifiedTotp();
      const mfaRequired = aal.nextLevel === 'aal2' || Boolean(factor);

      // Accounts without a verified authenticator can sign in normally.
      // Unverified enrollment attempts are not active MFA factors.
      if (!mfaRequired) return { mode: 'ok', user };

      // If Supabase says MFA is required but the factor list cannot provide a
      // verified TOTP factor, fail closed rather than bypassing verification.
      if (!factor) {
        await client.auth.signOut();
        throw new Error('This account requires authenticator verification, but no verified authenticator is available. Please contact support. Do not create a new authenticator yet.');
      }

      return { mode: 'challenge', user, factorId: factor.id, factorName: factor.friendly_name || 'your chosen authenticator' };
    },
    async beginTotpEnrollment() {
      const { data: listed, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      const verified = (listed.totp || []).find((factor) => factor.status === 'verified');
      if (verified) throw new Error('An authenticator is already connected to this account. Sign out and sign in again to verify it.');

      // Remove abandoned, unverified setup attempts so the company account can
      // start a clean enrollment instead of reusing an expired QR/secret.
      for (const factor of (listed.totp || []).filter((item) => item.status !== 'verified')) {
        const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
        if (error) throw error;
      }
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'VJ CloudTech authenticator'
      });
      if (error) throw error;
      return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
    },
    async verifyTotpEnrollment(factorId, code) {
      const otp = String(code || '').trim();
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the current 6-digit code from Microsoft Authenticator.');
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
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the current code from your authenticator app.');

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