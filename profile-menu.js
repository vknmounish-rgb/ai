/* VJ CloudTech account menu and private profile avatars.
   Credentials stay in Supabase Auth. Avatar objects are private and scoped to the user's UUID. */
(() => {
  const ADMIN_EMAIL = window.VJSecureAuth?.ADMIN_EMAIL || 'vjcloudtech@vjct.co.uk';
  const COMMAND_CENTRE_ADMIN_EMAIL = 'vjcloudtech@vjct.co.uk';
  const COMMAND_CENTRE_URL = '/command-centre.html';
  const BUCKET = 'profile-avatars';
  const navWrap = document.querySelector('.nav-wrap');
  if (!navWrap || document.querySelector('.vj-auth-nav')) return;

  const navLinks = navWrap.querySelector('.nav-links');
  const profileNavLink = document.createElement('a');
  profileNavLink.className = 'vj-profile-nav-link';
  profileNavLink.href = 'profile.html';
  profileNavLink.textContent = 'My Profile';
  profileNavLink.hidden = true;
  const commandCentreNavLink = document.createElement('a');
  commandCentreNavLink.className = 'vj-command-centre-nav-link';
  commandCentreNavLink.href = COMMAND_CENTRE_URL;
  commandCentreNavLink.textContent = 'Command Centre';
  commandCentreNavLink.hidden = true;
  commandCentreNavLink.setAttribute('aria-label', 'Open the VJ CloudTech Command Centre');
  if (navLinks) {
    const contactLink = navLinks.querySelector('.btn');
    navLinks.insertBefore(profileNavLink, contactLink || null);
    navLinks.insertBefore(commandCentreNavLink, contactLink || null);
  }

  const control = document.createElement('div');
  control.className = 'vj-auth-nav';
  control.innerHTML = `
    <button class="vj-auth-icon-btn" type="button" aria-label="Account menu" aria-expanded="false" title="Account">
      <span class="vj-auth-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20c.7-3.4 3.3-5.2 7.2-5.2s6.5 1.8 7.2 5.2"></path></svg></span>
      <span class="vj-auth-label">Account</span>
      <span aria-hidden="true">⌄</span>
    </button>
    <div class="vj-auth-menu" hidden>
      <div class="vj-auth-menu-email">Not signed in</div>
      <div class="vj-auth-profile">
        <img class="vj-auth-profile-img" alt="Your profile picture" hidden>
        <label class="vj-auth-upload">Add / change picture<input class="vj-auth-file" type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
      </div>
      <a class="vj-auth-menu-link" href="login.html">Secure login (2-step)</a>
      <a class="vj-auth-menu-link" href="signup.html">Create user account</a>
      <a class="vj-auth-menu-link vj-auth-profile-link" href="profile.html" hidden>My Profile</a>
      <a class="vj-auth-menu-link vj-auth-admin-link" href="link-storage.html" hidden>Private link storage</a>
      <button class="vj-auth-signout" type="button" hidden>Sign out</button>
      <p class="vj-auth-status" role="status" aria-live="polite"></p>
    </div>`;
  navWrap.appendChild(control);

  const button = control.querySelector('.vj-auth-icon-btn');
  const menu = control.querySelector('.vj-auth-menu');
  const email = control.querySelector('.vj-auth-menu-email');
  const label = control.querySelector('.vj-auth-label');
  const avatar = control.querySelector('.vj-auth-avatar');
  const image = control.querySelector('.vj-auth-profile-img');
  const fileInput = control.querySelector('.vj-auth-file');
  const uploadLabel = control.querySelector('.vj-auth-upload');
  const adminLink = control.querySelector('.vj-auth-admin-link');
  const profileLink = control.querySelector('.vj-auth-profile-link');
  const loginMenuLink = control.querySelector('a[href="login.html"]');
  const signupMenuLink = control.querySelector('a[href="signup.html"]');
  const signOut = control.querySelector('.vj-auth-signout');
  const status = control.querySelector('.vj-auth-status');

  function toggle(open) {
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => toggle(menu.hidden));
  document.addEventListener('click', event => {
    if (!control.contains(event.target)) toggle(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggle(false);
  });

  async function renderUser(user) {
    status.textContent = '';
    const defaultIcon = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20c.7-3.4 3.3-5.2 7.2-5.2s6.5 1.8 7.2 5.2"></path></svg>';
    avatar.hidden = false;
    avatar.innerHTML = defaultIcon;
    image.hidden = true;

    if (!user) {
      email.textContent = 'Not signed in';
      label.textContent = 'Account';
      button.classList.remove('is-logged-in');
      uploadLabel.hidden = true;
      signOut.hidden = true;
      adminLink.hidden = true;
      profileLink.hidden = true;
      profileNavLink.hidden = true;
      commandCentreNavLink.hidden = true;
      if (loginMenuLink) loginMenuLink.hidden = false;
      if (signupMenuLink) signupMenuLink.hidden = false;
      const topLoginLink = document.querySelector('[data-secure-login]');
      if (topLoginLink) topLoginLink.hidden = false;
      return;
    }

    const userEmail = (user.email || '').toLowerCase();
    email.textContent = user.email || 'Signed in';
    label.textContent = 'My account';
    button.classList.add('is-logged-in');
    uploadLabel.hidden = false;
    signOut.hidden = false;
    profileLink.hidden = false;
    profileNavLink.hidden = false;
    commandCentreNavLink.hidden = true;
    if (loginMenuLink) loginMenuLink.hidden = true;
    if (signupMenuLink) signupMenuLink.hidden = true;
    const topLoginLink = document.querySelector('[data-secure-login]');
    if (topLoginLink) topLoginLink.hidden = true;

    const path = user.user_metadata?.avatar_path;
    if (path) {
      const { data, error } = await window.VJSecureAuth.client.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (!error && data?.signedUrl) {
        image.src = data.signedUrl;
        image.hidden = false;
        avatar.innerHTML = '<img src="' + data.signedUrl + '" alt="" aria-hidden="true">';
      }
    }

    let isAdminAal2 = false;
    if (userEmail === ADMIN_EMAIL) {
      try {
        const aal = await window.VJSecureAuth.getAal();
        isAdminAal2 = aal.currentLevel === 'aal2';
      } catch (_) {}
    }
    adminLink.hidden = !isAdminAal2;

    // The Command Centre entry is shown only after the named administrator
    // signs in and completes the existing Supabase TOTP MFA challenge.
    let maySeeCommandCentre = false;
    if (userEmail === COMMAND_CENTRE_ADMIN_EMAIL) {
      try {
        const [aal, factor] = await Promise.all([
          window.VJSecureAuth.getAal(),
          window.VJSecureAuth.getVerifiedTotp()
        ]);
        maySeeCommandCentre = aal.currentLevel === 'aal2' && !!factor;
      } catch (_) {}
    }
    commandCentreNavLink.hidden = !maySeeCommandCentre;
  }

  async function initialise() {
    const auth = window.VJSecureAuth;
    if (!auth?.client) {
      email.textContent = 'Sign-in service unavailable';
      uploadLabel.hidden = true;
      return;
    }
    const { data } = await auth.client.auth.getSession();
    await renderUser(data.session?.user || null);
    auth.client.auth.onAuthStateChange((_event, session) => {
      renderUser(session?.user || null);
    });
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
      status.textContent = 'Choose a JPG, PNG or WebP image.';
      fileInput.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      status.textContent = 'Image must be 2 MB or smaller.';
      fileInput.value = '';
      return;
    }
    const auth = window.VJSecureAuth;
    const { data: sessionData, error: sessionError } = await auth.client.auth.getSession();
    const user = sessionData.session?.user;
    if (sessionError || !user) {
      status.textContent = 'Sign in before uploading a profile picture.';
      return;
    }
    status.textContent = 'Uploading securely…';
    try {
      const previousPath = user.user_metadata?.avatar_path;
      const path = user.id + '/' + crypto.randomUUID() + '.' + (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg');
      const { error: uploadError } = await auth.client.storage.from(BUCKET).upload(path, file, {
        contentType: file.type, cacheControl: '3600', upsert: false
      });
      if (uploadError) throw uploadError;
      const { data: updated, error: updateError } = await auth.client.auth.updateUser({
        data: { avatar_path: path }
      });
      if (updateError) {
        await auth.client.storage.from(BUCKET).remove([path]);
        throw updateError;
      }
      if (previousPath) await auth.client.storage.from(BUCKET).remove([previousPath]);
      await renderUser(updated.user);
      status.textContent = 'Profile picture updated.';
    } catch (error) {
      status.textContent = error.message || 'Could not upload the profile picture. Please try again.';
    } finally {
      fileInput.value = '';
    }
  });

  signOut.addEventListener('click', async () => {
    status.textContent = 'Signing out…';
    try {
      await window.VJSecureAuth.signOut();
      await renderUser(null);
      toggle(false);
      location.href = '/';
    } catch (error) {
      status.textContent = error.message || 'Could not sign out.';
    }
  });

  initialise().catch(() => {
    email.textContent = 'Could not load account';
    uploadLabel.hidden = true;
  });
})();
