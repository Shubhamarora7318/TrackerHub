(function (App) {
  function init() {
    App.loadState();
    App.renderCurrentDates();
    App.bindEvents();
    App.updateAuthModeUI('signin');
    App.updateLoginRoleUI('owner');
    App.initFirebaseAuth();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.FreelanceHub);
