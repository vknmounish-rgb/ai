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
    client, ADMIN_EMAIL, getAal, requireAdminAal2,
    async startSignIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: String(password || '')
      });
      if (error) throw error;
      const user = data.user;
      if (!user || !user.email_confirmed_at) {
        await client.auth.signOut();
        throw new Error('Verify your email address before signing in. Check your inbox for the confirmation link.');
      }
      const aal = await getAal();
      if (aal.currentLevel === 'aal2') return { mode: 'ok', user };

      const factor = await getVerifiedTotp();
      if (factor) {
        const { data: challenge, error: challengeError } =
          await client.auth.mfa.challenge({ factorId: factor.id });
        if (challengeError) throw challengeError;
        return { mode: 'challenge', user, factorId: factor.id, challengeId: challenge.id };
      }

      // Remove abandoned unverified factors so a fresh QR can be generated.
      const { data: listed, error: listError } = await client.auth.mfa.listFactors();
      if (listError) throw listError;
      for (const pending of listed.totp || []) {
        if (pending.status !== 'verified') {
          const { error: removeError } = await client.auth.mfa.unenroll({ factorId: pending.id });
          if (removeError) throw removeError;
        }
      }
      const { data: enrolled, error: enrollError } = await client.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'VJ CloudTech',
        friendlyName: 'VJ CloudTech authenticator'
      });
      if (enrollError) throw enrollError;
      return { mode: 'enrol', user, factorId: enrolled.id, qrCode: enrolled.totp.qr_code };
    },
    async challengeFactor(factorId) {
      const { data, error } = await client.auth.mfa.challenge({ factorId });
      if (error) throw error;
      return data.id;
    },
    async verifyCode(factorId, challengeId, code) {
      const otp = String(code || '').trim();
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the current code from your authenticator app.');
      const { error } = await client.auth.mfa.verify({ factorId, challengeId, code: otp });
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
