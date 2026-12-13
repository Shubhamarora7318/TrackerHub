window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.FIREBASE_CFG_STORAGE_KEY = 'freelance_project_hub_firebase_cfg_v2';
  App.LEGACY_FIREBASE_CFG_KEY = 'freelance_project_hub_firebase_cfg_v1';
  App.serverFirebaseConfig = null;

  // Replace these placeholder values with your Owner Firebase Web App config
  // or configure them via .env / the Firebase Settings UI panel.
  App.DEFAULT_FIREBASE_CONFIG = {
    apiKey: 'YOUR_OWNER_FIREBASE_API_KEY',
    authDomain: 'YOUR_OWNER_PROJECT_ID.firebaseapp.com',
    projectId: 'YOUR_OWNER_PROJECT_ID',
    storageBucket: 'YOUR_OWNER_PROJECT_ID.firebasestorage.app',
    messagingSenderId: 'YOUR_OWNER_SENDER_ID',
    appId: 'YOUR_OWNER_APP_ID'
  };

  // Separate Firebase Web App config for the Client Portal (Client's own Google Firebase ID / Project).
  App.DEFAULT_CLIENT_FIREBASE_CONFIG = {
    apiKey: 'YOUR_CLIENT_FIREBASE_API_KEY',
    authDomain: 'YOUR_CLIENT_PROJECT_ID.firebaseapp.com',
    projectId: 'YOUR_CLIENT_PROJECT_ID',
    storageBucket: 'YOUR_CLIENT_PROJECT_ID.firebasestorage.app',
    messagingSenderId: 'YOUR_CLIENT_SENDER_ID',
    appId: 'YOUR_CLIENT_APP_ID'
  };

  function readLocalSettings() {
    try {
      const raw = localStorage.getItem(App.FIREBASE_CFG_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
      // Migrate legacy v1 owner-only config if present
      const legacyRaw = localStorage.getItem(App.LEGACY_FIREBASE_CFG_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        return {
          ownerEmail: legacy.ownerEmail,
          ownerConfig: legacy.config,
          clientConfig: null
        };
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  App.isFirebaseConfigured = function (config) {
    if (!config || !config.apiKey || !config.authDomain || !config.projectId) {
      return false;
    }
    return (
      !String(config.apiKey).includes('YOUR_') &&
      !String(config.projectId).includes('YOUR_') &&
      !String(config.authDomain).includes('YOUR_')
    );
  };

  App.getFirebaseSettings = function () {
    const saved = readLocalSettings();
    const server = App.serverFirebaseConfig;
    const hosted = App.HOSTING_FIREBASE_CONFIG;

    const ownerConfig = (server && App.isFirebaseConfigured(server.ownerConfig))
      ? server.ownerConfig
      : ((hosted && App.isFirebaseConfigured(hosted.ownerConfig))
          ? hosted.ownerConfig
          : ((saved && App.isFirebaseConfigured(saved.ownerConfig))
              ? saved.ownerConfig
              : App.DEFAULT_FIREBASE_CONFIG));

    const clientConfig = (server && App.isFirebaseConfigured(server.clientConfig))
      ? server.clientConfig
      : ((hosted && App.isFirebaseConfigured(hosted.clientConfig))
          ? hosted.clientConfig
          : ((saved && App.isFirebaseConfigured(saved.clientConfig))
              ? saved.clientConfig
              : App.DEFAULT_CLIENT_FIREBASE_CONFIG));

    const ownerEmail = (
      (server && server.ownerEmail && server.ownerEmail !== 'owner@freelancehub.io')
        ? server.ownerEmail
        : ((saved && saved.ownerEmail)
            ? saved.ownerEmail
            : (server && server.ownerEmail ? server.ownerEmail : App.OWNER_EMAIL))
    ).trim().toLowerCase();

    return {
      ownerConfig: ownerConfig,
      clientConfig: clientConfig,
      ownerEmail: ownerEmail,
      ownerConfigured: App.isFirebaseConfigured(ownerConfig),
      clientConfigured: App.isFirebaseConfigured(clientConfig),
      hasSavedOverride: Boolean(
        (saved && (App.isFirebaseConfigured(saved.ownerConfig) || App.isFirebaseConfigured(saved.clientConfig))) ||
        (server && (server.ownerConfigured || server.clientConfigured))
      )
    };
  };

  App.saveFirebaseSettings = function (ownerConfig, ownerEmail, clientConfig) {
    const payload = {
      ownerEmail: (ownerEmail || App.OWNER_EMAIL).trim().toLowerCase(),
      ownerConfig: ownerConfig || App.DEFAULT_FIREBASE_CONFIG,
      clientConfig: clientConfig || App.DEFAULT_CLIENT_FIREBASE_CONFIG
    };
    try {
      localStorage.setItem(App.FIREBASE_CFG_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // Ignore storage quota issues
    }
    return payload;
  };

  App.clearFirebaseSettings = function () {
    try {
      localStorage.removeItem(App.FIREBASE_CFG_STORAGE_KEY);
      localStorage.removeItem(App.LEGACY_FIREBASE_CFG_KEY);
    } catch (e) {
      // Ignore
    }
  };
})(window.FreelanceHub);
