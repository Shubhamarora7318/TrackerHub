window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.firebaseApps = { owner: false, client: false };
  App.authUnsubscribers = [];

  function formatFirebaseError(err) {
    const code = err && err.code ? err.code : '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password should be at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Google sign-in popup was closed before completing sign-in.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Google sign-in popup was blocked by your browser. Allow popups or try again.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Google Sign-In is not enabled yet. Enable Google under Firebase Console -> Authentication -> Sign-in method.';
    }
    if (code === 'auth/unauthorized-domain') {
      if (window.location.hostname === '127.0.0.1') {
        const port = window.location.port ? (':' + window.location.port) : '';
        return '127.0.0.1 is not in Firebase Authorized Domains. Open http://localhost' + port + ' instead, or add 127.0.0.1 in Firebase Console -> Authentication -> Settings -> Authorized domains.';
      }
      return 'This domain (' + window.location.hostname + ') is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.';
    }
    if (code === 'auth/operation-not-supported-in-this-environment') {
      return 'Firebase Auth requires http://localhost or https:// (file:// is not supported).';
    }
    return (err && err.message) ? err.message : 'Authentication failed. Please try again.';
  }

  function getNamedAppName(role) {
    return role === 'client' ? 'clientApp' : 'ownerApp';
  }

  function getAuthForRole(role) {
    if (!window.firebase || typeof window.firebase.app !== 'function') return null;
    const appName = getNamedAppName(role);
    const exists = (window.firebase.apps || []).some(function (a) { return a.name === appName; });
    if (!exists) return null;
    return window.firebase.app(appName).auth();
  }

  function clearAuthListeners() {
    App.authUnsubscribers.forEach(function (unsub) {
      try {
        if (typeof unsub === 'function') unsub();
      } catch (e) {
        // Ignore
      }
    });
    App.authUnsubscribers = [];
  }

  async function deleteExistingNamedApps() {
    if (!window.firebase || !window.firebase.apps) return;
    const existing = window.firebase.apps.slice();
    for (let i = 0; i < existing.length; i += 1) {
      try {
        await existing[i].delete();
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  }

  async function verifyFirebaseUserWithBackend(firebaseUser, role) {
    if (!firebaseUser) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      const result = await App.api.verifySession(idToken, role);
      if (result.status === 'authorized' && result.session) {
        App.state.idToken = idToken;
        App.state.authRole = role;
        App.state.session = result.session;
        App.state.perspective = result.perspective;
        App.hideUnmappedNotice();
        App.clearLoginError();
        await App.refreshProjectsFromApi();
        App.showToast('Signed In', 'Authenticated as ' + result.session.email + '.', 'success');
      } else if (result.status === 'unmapped') {
        App.state.idToken = null;
        App.state.authRole = null;
        App.state.session = null;
        App.renderAll();
        App.showUnmappedNotice(result.email || firebaseUser.email, result.ownerEmail, result.uid || firebaseUser.uid);
      }
    } catch (err) {
      App.state.idToken = null;
      App.state.authRole = null;
      App.state.session = null;
      if (err && err.status === 403) {
        const authInstance = getAuthForRole(role);
        if (authInstance && authInstance.currentUser) {
          authInstance.signOut().catch(function () {});
        }
      }
      App.renderAll();
      App.showLoginError(err.message || 'Backend Firebase verification failed.');
    }
  }

  function attachRoleAuthListener(role) {
    const authInstance = getAuthForRole(role);
    if (!authInstance) return;

    authInstance.getRedirectResult().catch(function (err) {
      if (err && err.code) {
        console.error('[FirebaseAuth redirect]', err);
        const msg = formatFirebaseError(err);
        App.showLoginError(msg);
        App.showToast('Google Sign-In Error', msg, 'danger');
      }
    });

    const unsubState = authInstance.onAuthStateChanged(function (user) {
      if (user) {
        verifyFirebaseUserWithBackend(user, role);
      } else if (App.state.authRole === role) {
        App.state.idToken = null;
        App.state.authRole = null;
        App.state.session = null;
        App.state.projects = [];
        App.hideUnmappedNotice();
        App.renderAll();
      }
    });

    const unsubToken = authInstance.onIdTokenChanged(function (user) {
      if (user && App.state.authRole === role) {
        user.getIdToken().then(function (token) {
          App.state.idToken = token;
        }).catch(function () {});
      }
    });

    App.authUnsubscribers.push(unsubState, unsubToken);
  }

  App.initFirebaseAuth = async function () {
    try {
      if (window.location.protocol !== 'file:' && (App.isLocalDevHost() || App.getApiBaseUrl())) {
        App.serverFirebaseConfig = await App.api.getPublicConfig();
      } else {
        App.serverFirebaseConfig = null;
      }
    } catch (e) {
      App.serverFirebaseConfig = null;
    }

    const settings = App.getFirebaseSettings();
    App.OWNER_EMAIL = settings.ownerEmail;
    if (typeof App.updateLoginRoleUI === 'function') {
      App.updateLoginRoleUI(App.state.selectedLoginRole || 'owner');
    }

    // If browser localStorage had configs while server had none, sync them up once
    if (
      window.location.protocol !== 'file:' &&
      App.serverFirebaseConfig &&
      !App.serverFirebaseConfig.ownerConfigured &&
      !App.serverFirebaseConfig.clientConfigured &&
      (settings.ownerConfigured || settings.clientConfigured)
    ) {
      try {
        App.serverFirebaseConfig = await App.api.savePublicConfig({
          ownerEmail: settings.ownerEmail,
          ownerConfig: settings.ownerConfig,
          clientConfig: settings.clientConfig
        });
      } catch (e) {
        // Ignore if initial sync is rejected
      }
    }

    const sdkAvailable = typeof window.firebase !== 'undefined' && typeof window.firebase.auth === 'function';
    if (typeof App.renderFirebaseSetupState === 'function') {
      App.renderFirebaseSetupState(settings.ownerConfigured, settings.clientConfigured, sdkAvailable, settings);
    }

    if (!sdkAvailable) {
      App.firebaseApps.owner = false;
      App.firebaseApps.client = false;
      App.state.session = null;
      App.renderAll();
      return false;
    }

    clearAuthListeners();
    await deleteExistingNamedApps();

    App.firebaseApps.owner = false;
    App.firebaseApps.client = false;

    try {
      if (settings.ownerConfigured) {
        window.firebase.initializeApp(settings.ownerConfig, getNamedAppName('owner'));
        App.firebaseApps.owner = true;
        attachRoleAuthListener('owner');
      }
      if (settings.clientConfigured) {
        window.firebase.initializeApp(settings.clientConfig, getNamedAppName('client'));
        App.firebaseApps.client = true;
        attachRoleAuthListener('client');
      }
      App.renderAll();
      return App.firebaseApps.owner || App.firebaseApps.client;
    } catch (e) {
      App.showLoginError(formatFirebaseError(e));
      return false;
    }
  };

  function ensureRoleFirebaseReady(role) {
    const authInstance = getAuthForRole(role);
    if (!authInstance) {
      const label = role === 'client' ? 'Client Google Firebase' : 'Owner Firebase';
      App.showLoginError(label + ' is not configured yet. Open Firebase Settings to add its firebaseConfig JSON.');
      return null;
    }
    return authInstance;
  }

  App.signInWithEmail = function (email, password) {
    const role = App.state.selectedLoginRole || 'owner';
    const authInstance = ensureRoleFirebaseReady(role);
    if (!authInstance) return Promise.resolve();

    App.setAuthLoading(true);
    App.clearLoginError();
    return authInstance.signInWithEmailAndPassword(email, password)
      .then(function () {
        App.showToast('Signed In', 'Authenticated with ' + (role === 'client' ? 'Client' : 'Owner') + ' Firebase.', 'success');
      })
      .catch(function (err) {
        App.showLoginError(formatFirebaseError(err));
      })
      .finally(function () {
        App.setAuthLoading(false);
      });
  };

  App.signUpWithEmail = function (email, password) {
    const role = App.state.selectedLoginRole || 'owner';
    if (role === 'owner') {
      App.showLoginError('Creating a new account is disabled for Freelancer Owner. Please sign in.');
      return Promise.resolve();
    }
    const authInstance = ensureRoleFirebaseReady(role);
    if (!authInstance) return Promise.resolve();

    App.setAuthLoading(true);
    App.clearLoginError();
    return authInstance.createUserWithEmailAndPassword(email, password)
      .then(function () {
        App.showToast('Account Created', 'Firebase account created and signed in.', 'success');
      })
      .catch(function (err) {
        App.showLoginError(formatFirebaseError(err));
      })
      .finally(function () {
        App.setAuthLoading(false);
      });
  };

  App.signInWithGoogle = function () {
    const role = App.state.selectedLoginRole || 'owner';
    const authInstance = ensureRoleFirebaseReady(role);
    if (!authInstance) return Promise.resolve();

    App.setAuthLoading(true);
    App.clearLoginError();
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    return authInstance.signInWithPopup(provider)
      .catch(function (err) {
        console.error('[FirebaseAuth Google]', err);
        if (err && err.code === 'auth/popup-blocked') {
          App.showToast('Popup Blocked', 'Redirecting to Google Sign-In...', 'info');
          return authInstance.signInWithRedirect(provider);
        }
        const msg = formatFirebaseError(err);
        App.showLoginError(msg);
        App.showToast('Google Sign-In Error', msg, 'danger');
      })
      .finally(function () {
        App.setAuthLoading(false);
      });
  };

  App.sendPasswordReset = function (email) {
    const role = App.state.selectedLoginRole || 'owner';
    const authInstance = ensureRoleFirebaseReady(role);
    if (!authInstance) return Promise.resolve();

    if (!email) {
      App.showLoginError('Enter your email address above first to send a password reset link.');
      return Promise.resolve();
    }
    App.clearLoginError();
    return authInstance.sendPasswordResetEmail(email)
      .then(function () {
        App.showToast('Reset Email Sent', 'Check ' + email + ' for your password reset link.', 'info');
      })
      .catch(function (err) {
        App.showLoginError(formatFirebaseError(err));
      });
  };

  App.signOut = async function () {
    App.closeProjectDrawer();
    const ownerAuth = getAuthForRole('owner');
    const clientAuth = getAuthForRole('client');
    if (ownerAuth && ownerAuth.currentUser) {
      await ownerAuth.signOut();
    }
    if (clientAuth && clientAuth.currentUser) {
      await clientAuth.signOut();
    }
    App.state.idToken = null;
    App.state.authRole = null;
    App.state.session = null;
    App.state.projects = [];
    App.hideUnmappedNotice();
    App.renderAll();
    App.showToast('Signed Out', 'You have been signed out.', 'info');
  };
})(window.FreelanceHub);
