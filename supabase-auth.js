/* VJ CloudTech Supabase authentication + mandatory TOTP MFA.
   Supabase Auth manages password hashing and sessions. No password is stored by this site. */
(() => {
  const ADMIN_EMAIL = 'vijaynellore@vjct.co.uk';
  const url = window.VJ_SUPABASE_URL;
  const key = window.VJ_SUPABASE_ANON_KEY;
  if (!url || !key || url.includes('PASTE_') || key.includes('PASTE_')) {
    window.vjAuthError = 'Supabase is not configured yet. Add the project URL and publishable key to supabase-config.js.';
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
  async function requireAdminAal2() {
    const { data: { user } } = await client.auth.getUser();
    if (!user || (user.email || '').toLowerCase() !== ADMIN_EMAIL) throw new Error('Access denied.');
    const aal = await getAal();
    if (aal.currentLevel !== 'aal2') throw new Error('Complete two-step verification first.');
    return user;
  }
  window.VJSecureAuth = {
    client, ADMIN_EMAIL, getAal, requireAdminAal2,
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      const aal = await getAal();
      if (aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
        const { data: factors, error: factorError } = await client.auth.mfa.listFactors();
        if (factorError) throw factorError;
        const totp = (factors.totp || []).find(f => f.status === 'verified');
        if (!totp) throw new Error('Your account needs an authenticator enrolled. Sign in, then use the enrolment option below.');
        const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: totp.id });
        if (challengeError) throw challengeError;
        const code = prompt('Enter the current 6-digit code from your authenticator app:');
        if (!code || !/^\d{6}$/.test(code)) throw new Error('A valid 6-digit verification code is required.');
        const { error: verifyError } = await client.auth.mfa.verify({ factorId: totp.id, challengeId: challenge.id, code });
        if (verifyError) throw verifyError;
      }
      return data;
    },
    async enrollTotp() {
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', issuer: 'VJ CloudTech' });
      if (error) throw error;
      const secret = data.totp.secret;
      const uri = data.totp.uri;
      const code = prompt('Add this account to an authenticator app. Secret (keep private): ' + secret + '\nThen enter the 6-digit code shown in the app to verify enrolment.');
      if (!code || !/^\d{6}$/.test(code)) throw new Error('A valid 6-digit code is required.');
      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: data.id });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await client.auth.mfa.verify({ factorId: data.id, challengeId: challenge.id, code });
      if (verifyError) throw verifyError;
      return { uri };
    },
    requireAdminAal2
  };
})();