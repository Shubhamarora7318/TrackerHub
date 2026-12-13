window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.showToast = function (title, message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const borderClass =
      type === 'success' ? 'border-l-4 border-l-[#237B4B]' :
      type === 'warning' ? 'border-l-4 border-l-[#C57000]' :
      type === 'danger' ? 'border-l-4 border-l-[#C4314B]' :
      'border-l-4 border-l-[#5B5FC7]';

    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto bg-white border border-[#E1DFDD] ' + borderClass + ' rounded-xl p-3 shadow-lg transition-all';
    toast.innerHTML =
      '<div class="flex items-start justify-between gap-2">' +
        '<div>' +
          '<p class="text-xs font-bold text-[#242424]">' + App.escapeHtml(title) + '</p>' +
          '<p class="text-[11px] text-[#616161] mt-0.5">' + App.escapeHtml(message) + '</p>' +
        '</div>' +
        '<button type="button" class="text-[#616161] hover:text-[#242424] text-xs font-bold px-1">&times;</button>' +
      '</div>';
    toast.querySelector('button').addEventListener('click', function () {
      toast.remove();
    });
    container.appendChild(toast);
    setTimeout(function () {
      if (toast.parentNode) toast.remove();
    }, 4200);
  };

  App.renderCurrentDates = function () {
    const formatted = App.getTodayDisplayDate();
    const loginBadge = document.getElementById('loginDateBadge');
    const headerDate = document.getElementById('headerTodayDate');
    if (loginBadge) loginBadge.textContent = formatted;
    if (headerDate) headerDate.textContent = formatted;
  };

  App.renderLoginGate = function () {
    const loginScreen = document.getElementById('loginScreen');
    const workspaceShell = document.getElementById('workspaceShell');
    if (!App.state.session) {
      loginScreen.classList.remove('hidden');
      workspaceShell.classList.add('hidden');
    } else {
      loginScreen.classList.add('hidden');
      workspaceShell.classList.remove('hidden');
    }
  };

  App.showLoginError = function (message) {
    const errBox = document.getElementById('loginErrorBox');
    if (!errBox) return;
    errBox.textContent = message;
    errBox.classList.remove('hidden');
  };

  App.clearLoginError = function () {
    const errBox = document.getElementById('loginErrorBox');
    if (!errBox) return;
    errBox.textContent = '';
    errBox.classList.add('hidden');
  };

  App.setAuthLoading = function (isLoading) {
    const submitBtn = document.getElementById('loginSubmitBtn');
    const submitLabel = document.getElementById('loginSubmitLabel');
    const googleBtn = document.getElementById('googleSignInBtn');
    if (submitBtn) submitBtn.disabled = isLoading;
    if (googleBtn) googleBtn.disabled = isLoading;
    if (submitLabel) {
      submitLabel.textContent = isLoading
        ? 'Authenticating...'
        : (App.state.authMode === 'signup' ? 'Create Firebase Account' : 'Sign In with Email');
    }
  };

  App.showUnmappedNotice = function (email, ownerEmail, uid) {
    const box = document.getElementById('unmappedUserNotice');
    const text = document.getElementById('unmappedUserText');
    if (!box || !text) return;
    const uidLine = uid ? ('<br /><span class="text-[11px] text-[#616161]">Client Google Firebase ID: <code class="font-mono text-[#242424] bg-white/80 px-1.5 py-0.5 rounded">' + App.escapeHtml(uid) + '</code></span>') : '';
    text.innerHTML =
      'Signed into Client Google Firebase as <strong>' + App.escapeHtml(email || 'unknown') + '</strong>, but this account is not invited on any project yet.' +
      uidLine +
      '<br /><span class="text-[11px] text-[#616161]">Ask the Freelancer Owner to grant access to your email or Firebase ID, or switch to Owner Login.</span>';
    box.classList.remove('hidden');
  };

  App.hideUnmappedNotice = function () {
    const box = document.getElementById('unmappedUserNotice');
    if (box) box.classList.add('hidden');
  };

  App.renderFirebaseSetupState = function (ownerConfigured, clientConfigured, sdkAvailable, settings) {
    const fileWarn = document.getElementById('fileProtocolWarning');
    if (fileWarn) {
      if (window.location.protocol === 'file:') {
        fileWarn.classList.remove('hidden');
      } else {
        fileWarn.classList.add('hidden');
      }
    }

    const loopbackWarn = document.getElementById('loopbackHostWarning');
    if (loopbackWarn) {
      if (window.location.hostname === '127.0.0.1') {
        const port = window.location.port ? (':' + window.location.port) : '';
        const link = document.getElementById('switchLocalhostLink');
        if (link) link.href = 'http://localhost' + port;
        loopbackWarn.classList.remove('hidden');
      } else {
        loopbackWarn.classList.add('hidden');
      }
    }

    const setupNotice = document.getElementById('firebaseSetupNotice');
    if (setupNotice) {
      if (!ownerConfigured || !clientConfigured || !sdkAvailable) {
        setupNotice.classList.remove('hidden');
      } else {
        setupNotice.classList.add('hidden');
      }
    }

    const backendBanner = document.getElementById('backendApiBanner');
    if (backendBanner) {
      if (!App.isLocalDevHost() && window.location.protocol !== 'file:') {
        backendBanner.classList.remove('hidden');
        const currentUrl = App.getApiBaseUrl();
        const statusText = document.getElementById('backendApiStatusText');
        const apiForm = document.getElementById('backendApiForm');
        const apiInput = document.getElementById('backendApiUrlInput');
        if (apiInput && currentUrl) apiInput.value = currentUrl;
        if (currentUrl) {
          if (statusText) statusText.innerHTML = 'Connected to Python API: <code class="font-mono text-[#3D3E78]">' + App.escapeHtml(currentUrl) + '</code>';
          if (apiForm) apiForm.classList.add('hidden');
        } else {
          if (statusText) statusText.textContent = 'Hosted on Firebase — connect your Python FastAPI backend URL (Render, Railway, Cloudflare Tunnel, or ngrok):';
          if (apiForm) apiForm.classList.remove('hidden');
        }
      } else {
        backendBanner.classList.add('hidden');
      }
    }
  };

  App.updateAuthModeUI = function (mode) {
    App.state.authMode = mode;
    const signInTab = document.getElementById('authTabSignIn');
    const signUpTab = document.getElementById('authTabSignUp');
    const submitLabel = document.getElementById('loginSubmitLabel');
    const passwordInput = document.getElementById('loginPasswordInput');
    const forgotBtn = document.getElementById('forgotPasswordBtn');
    App.clearLoginError();

    if (mode === 'signup') {
      signUpTab.className = 'min-h-[38px] rounded-lg text-xs font-semibold bg-white text-[#5B5FC7] shadow-2xs transition';
      signInTab.className = 'min-h-[38px] rounded-lg text-xs font-medium text-[#616161] hover:text-[#242424] transition';
      submitLabel.textContent = 'Create Firebase Account';
      passwordInput.setAttribute('autocomplete', 'new-password');
      forgotBtn.classList.add('hidden');
    } else {
      signInTab.className = 'min-h-[38px] rounded-lg text-xs font-semibold bg-white text-[#5B5FC7] shadow-2xs transition';
      signUpTab.className = 'min-h-[38px] rounded-lg text-xs font-medium text-[#616161] hover:text-[#242424] transition';
      submitLabel.textContent = 'Sign In with Email';
      passwordInput.setAttribute('autocomplete', 'current-password');
      forgotBtn.classList.remove('hidden');
    }
  };

  App.updateLoginRoleUI = function (role) {
    App.state.selectedLoginRole = role;
    const ownerBtn = document.getElementById('selectOwnerRoleBtn');
    const clientBtn = document.getElementById('selectClientRoleBtn');
    const authTabs = document.getElementById('authModeTabs');
    const label = document.getElementById('loginEmailLabel');
    const input = document.getElementById('loginEmailInput');
    App.clearLoginError();

    if (role === 'owner') {
      ownerBtn.className = 'text-left p-3 rounded-xl border-2 border-[#5B5FC7] bg-[#E8EBFA]/60 transition focus:outline-none';
      clientBtn.className = 'text-left p-3 rounded-xl border border-[#E1DFDD] bg-white hover:border-[#5B5FC7]/60 transition focus:outline-none';
      if (authTabs) authTabs.classList.add('hidden');
      App.updateAuthModeUI('signin');
      label.textContent = 'Owner Email Address';
      input.placeholder = 'Enter owner email';
    } else {
      clientBtn.className = 'text-left p-3 rounded-xl border-2 border-[#5B5FC7] bg-[#E8EBFA]/60 transition focus:outline-none';
      ownerBtn.className = 'text-left p-3 rounded-xl border border-[#E1DFDD] bg-white hover:border-[#5B5FC7]/60 transition focus:outline-none';
      if (authTabs) authTabs.classList.remove('hidden');
      label.textContent = 'Client Email (Client Google Firebase ID)';
      input.placeholder = 'Enter invited client email';
    }
  };

  App.renderHeaderAndPerspective = function () {
    const visible = App.getVisibleProjects();
    if (visible.length > 0 && !visible.some(function (p) { return p.id === App.state.selectedProjectId; })) {
      App.state.selectedProjectId = visible[0].id;
    } else if (visible.length === 0) {
      App.state.selectedProjectId = null;
    }

    const avatar = document.getElementById('currentUserAvatar');
    const nameLabel = document.getElementById('currentUserNameLabel');
    if (App.state.session) {
      if (App.state.session.role === 'owner') {
        const ownerName = App.state.session.name || 'Owner';
        avatar.textContent = App.getInitials(ownerName === 'Freelancer Owner' ? 'FO' : ownerName);
        nameLabel.textContent = ownerName;
      } else {
        const displayName = App.state.session.name || App.getClientDisplayName(App.state.session.email);
        avatar.textContent = App.getInitials(displayName);
        nameLabel.textContent = displayName;
      }
    }

    const perspectiveWrap = document.getElementById('perspectiveSelectorWrap');
    const perspectiveSelect = document.getElementById('perspectiveSelect');
    if (App.state.session && App.state.session.role === 'owner') {
      perspectiveWrap.classList.remove('hidden');
      const clientEmails = new Map();
      App.state.projects.forEach(function (p) {
        (p.sharedClients || []).forEach(function (c) {
          clientEmails.set(c.email.toLowerCase(), (c.name || c.email) + ' (' + p.id + ')');
        });
      });
      let opts = '<option value="owner">Owner: Freelancer (All Projects)</option>';
      clientEmails.forEach(function (label, email) {
        opts += '<option value="client:' + App.escapeHtml(email) + '">Preview: ' + App.escapeHtml(label) + '</option>';
      });
      perspectiveSelect.innerHTML = opts;
      if (!Array.from(perspectiveSelect.options).some(function (o) { return o.value === App.state.perspective; })) {
        App.state.perspective = 'owner';
      }
      perspectiveSelect.value = App.state.perspective;
    } else {
      perspectiveWrap.classList.add('hidden');
    }

    const clientBanner = document.getElementById('clientPerspectiveBanner');
    const clientBannerText = document.getElementById('clientBannerText');
    const switchBackBtn = document.getElementById('switchBackOwnerBtn');
    if (!App.isOwnerPerspective()) {
      clientBanner.classList.remove('hidden');
      const clientEmail = App.getActiveClientEmail();
      const clientName = App.getClientDisplayName(clientEmail);
      clientBannerText.innerHTML =
        'Viewing as <strong>' + App.escapeHtml(clientName) + '</strong> (' + App.escapeHtml(clientEmail) + ') &bull; Private projects not shared with you are hidden.';
      if (App.state.session && App.state.session.role === 'owner') {
        switchBackBtn.classList.remove('hidden');
      } else {
        switchBackBtn.classList.add('hidden');
      }
    } else {
      clientBanner.classList.add('hidden');
    }

    const headerNewBtn = document.getElementById('headerNewProjectBtn');
    const mobileFab = document.getElementById('mobileFabCreateBtn');
    if (App.isOwnerPerspective()) {
      headerNewBtn.classList.remove('hidden');
      mobileFab.classList.remove('hidden');
    } else {
      headerNewBtn.classList.add('hidden');
      mobileFab.classList.add('hidden');
    }

    const quickSelect = document.getElementById('quickProjectSelect');
    if (visible.length === 0) {
      quickSelect.innerHTML = '<option value="">No visible projects</option>';
    } else {
      quickSelect.innerHTML = visible.map(function (p) {
        return '<option value="' + App.escapeHtml(p.id) + '">' + App.escapeHtml(p.title) + '</option>';
      }).join('');
      quickSelect.value = App.state.selectedProjectId;
    }

    document.querySelectorAll('.view-tab').forEach(function (btn) {
      const isActive = btn.getAttribute('data-view') === App.state.activeView;
      btn.className = isActive
        ? 'view-tab min-h-[38px] px-3 rounded-lg text-xs font-semibold transition bg-white text-[#5B5FC7] shadow-2xs'
        : 'view-tab min-h-[38px] px-3 rounded-lg text-xs font-medium text-[#616161] hover:text-[#242424] transition';
    });
  };

  App.renderReminders = function () {
    const visible = App.getVisibleProjects();
    const activeReminders = visible.filter(function (p) {
      return p.reminderEnabled && p.stage !== 'completed';
    });
    document.getElementById('reminderCountBadge').textContent = String(activeReminders.length);

    const container = document.getElementById('reminderChipsContainer');
    if (activeReminders.length === 0) {
      container.innerHTML = '<span class="text-xs text-[#616161]">No active schedule reminders right now.</span>';
      return;
    }

    container.innerHTML = activeReminders.map(function (p) {
      const badge = App.getScheduleBadge(p);
      return (
        '<button type="button" data-action="inspect" data-id="' + App.escapeHtml(p.id) + '" class="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E1DFDD] bg-[#FAFAFA] hover:bg-[#E8EBFA]/60 hover:border-[#5B5FC7]/40 flex items-center gap-2 text-left transition">' +
          '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold ' + badge.cls + '">' + App.escapeHtml(badge.text) + '</span>' +
          '<span class="text-xs font-semibold text-[#242424] truncate max-w-[200px] sm:max-w-[260px]">' + App.escapeHtml(p.title) + '</span>' +
          '<span class="text-[11px] text-[#616161] hidden sm:inline">(' + App.escapeHtml(p.startDate) + ' &rarr; ' + App.escapeHtml(p.dueDate) + ')</span>' +
        '</button>'
      );
    }).join('');
  };

  App.renderBoardView = function () {
    const visible = App.getVisibleProjects();
    const stages = ['scheduled', 'in_progress', 'completed'];

    stages.forEach(function (stage) {
      const list = visible.filter(function (p) { return p.stage === stage; });
      document.getElementById('count-' + stage).textContent = String(list.length);
      const col = document.getElementById('col-' + stage);

      if (list.length === 0) {
        col.innerHTML = '<div class="border border-dashed border-[#D1D1D1] rounded-xl p-6 text-center text-xs text-[#616161]">No projects in this stage</div>';
        return;
      }

      col.innerHTML = list.map(function (p) {
        const badge = App.getScheduleBadge(p);
        const totalM = (p.milestones || []).length;
        const doneM = (p.milestones || []).filter(function (m) { return m.done; }).length;
        const pct = totalM > 0 ? Math.round((doneM / totalM) * 100) : (p.stage === 'completed' ? 100 : 0);
        const editable = App.canEditProject(p);
        const sharedCount = (p.sharedClients || []).length;

        let actionFooter = '';
        if (editable) {
          const startBtn = p.stage !== 'in_progress'
            ? '<button type="button" data-action="stage" data-stage="in_progress" data-id="' + App.escapeHtml(p.id) + '" class="min-h-[34px] px-2.5 rounded-lg bg-[#FFF4E5] hover:bg-[#FFE8C8] text-[#C57000] text-[11px] font-semibold transition">Start / Update</button>'
            : '<span></span>';
          const completeBtn = p.stage !== 'completed'
            ? '<button type="button" data-action="stage" data-stage="completed" data-id="' + App.escapeHtml(p.id) + '" class="min-h-[34px] px-2.5 rounded-lg bg-[#E7F5ED] hover:bg-[#D2ECDD] text-[#237B4B] text-[11px] font-semibold transition">Mark Complete</button>'
            : '<span class="text-[11px] font-semibold text-[#237B4B]">Done &check;</span>';
          actionFooter = '<div class="pt-1.5 border-t border-[#F0F0F0] flex items-center justify-between gap-1.5" data-no-inspect="true">' + startBtn + completeBtn + '</div>';
        }

        const clientPermBadge = !App.isOwnerPerspective()
          ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#E8EBFA] text-[#5B5FC7]">' + App.escapeHtml(App.getClientPermissionLabel(p)) + '</span>'
          : '';

        return (
          '<article data-action="inspect" data-id="' + App.escapeHtml(p.id) + '" class="cursor-pointer bg-white border border-[#E1DFDD] hover:border-[#5B5FC7] rounded-xl p-3.5 shadow-2xs hover:shadow-md transition space-y-2.5">' +
            '<div class="flex items-start justify-between gap-2">' +
              '<div class="flex flex-wrap items-center gap-1.5">' +
                '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold ' + badge.cls + '">' + App.escapeHtml(badge.text) + '</span>' +
                '<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#F5F5F5] text-[#616161]">Private' + (sharedCount > 0 ? ' + ' + sharedCount + ' Client' : '') + '</span>' +
                clientPermBadge +
              '</div>' +
              '<button type="button" data-action="inspect" data-id="' + App.escapeHtml(p.id) + '" aria-label="View Project Details" class="text-xs font-semibold text-[#5B5FC7] hover:underline shrink-0">View</button>' +
            '</div>' +
            '<div>' +
              '<h4 class="text-sm font-bold text-[#242424] leading-snug">' + App.escapeHtml(p.title) + '</h4>' +
              '<p class="text-[11px] font-medium text-[#616161] mt-0.5">Client: ' + App.escapeHtml(p.client || 'Internal') + '</p>' +
            '</div>' +
            '<p class="text-xs text-[#616161] line-clamp-2">' + App.escapeHtml(p.description) + '</p>' +
            '<div class="grid grid-cols-2 gap-2 pt-1 text-[11px] bg-[#FAFAFA] p-2 rounded-lg border border-[#F0F0F0]">' +
              '<div>' +
                '<span class="text-[#616161] block">Start Date</span>' +
                '<span class="font-semibold text-[#242424]">' + App.escapeHtml(p.startDate) + '</span>' +
              '</div>' +
              '<div>' +
                '<span class="text-[#616161] block">' + (p.stage === 'completed' ? 'Completed' : 'Target Date') + '</span>' +
                '<span class="font-semibold text-[#242424]">' + App.escapeHtml(p.dueDate) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="space-y-1">' +
              '<div class="flex justify-between text-[11px]">' +
                '<span class="text-[#616161]">Deliverables (' + doneM + '/' + totalM + ')</span>' +
                '<span class="font-semibold text-[#242424]">' + pct + '%</span>' +
              '</div>' +
              '<div class="w-full h-1.5 bg-[#EFEFEF] rounded-full overflow-hidden">' +
                '<div class="h-full bg-[#5B5FC7] rounded-full transition-all" style="width: ' + pct + '%"></div>' +
              '</div>' +
            '</div>' +
            actionFooter +
          '</article>'
        );
      }).join('');
    });
  };

  App.renderTableView = function () {
    let visible = App.getVisibleProjects().slice();
    if (App.state.tableFilter !== 'all') {
      visible = visible.filter(function (p) { return p.stage === App.state.tableFilter; });
    }
    visible.sort(function (a, b) {
      if (App.state.tableSort === 'title') return a.title.localeCompare(b.title);
      if (App.state.tableSort === 'dueDate') return a.dueDate.localeCompare(b.dueDate);
      return a.startDate.localeCompare(b.startDate);
    });

    document.querySelectorAll('.table-filter-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-filter') === App.state.tableFilter;
      btn.className = active
        ? 'table-filter-btn min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-[#5B5FC7] text-white'
        : 'table-filter-btn min-h-[36px] px-3 rounded-xl text-xs font-medium bg-[#F5F5F5] text-[#616161]';
    });

    const tbody = document.getElementById('projectsTableBody');
    if (visible.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-xs text-[#616161]">No matching projects found.</td></tr>';
      return;
    }

    tbody.innerHTML = visible.map(function (p) {
      const meta = App.getStageMeta(p.stage);
      const totalM = (p.milestones || []).length;
      const doneM = (p.milestones || []).filter(function (m) { return m.done; }).length;
      const pct = totalM > 0 ? Math.round((doneM / totalM) * 100) : (p.stage === 'completed' ? 100 : 0);
      const sharedCount = (p.sharedClients || []).length;
      const privacyLabel = 'Private' + (sharedCount > 0 ? ' + ' + sharedCount + ' Client' : '');
      const permLabel = !App.isOwnerPerspective()
        ? ' &bull; <span class="font-semibold text-[#5B5FC7]">' + App.escapeHtml(App.getClientPermissionLabel(p)) + '</span>'
        : '';

      return (
        '<tr data-action="inspect" data-id="' + App.escapeHtml(p.id) + '" class="hover:bg-[#FAFAFA] cursor-pointer">' +
          '<td class="py-3 px-4">' +
            '<div class="font-bold text-[#242424]">' + App.escapeHtml(p.title) + '</div>' +
            '<div class="text-[11px] text-[#616161]">' + App.escapeHtml(p.client) + ' &bull; ' + privacyLabel + permLabel + '</div>' +
          '</td>' +
          '<td class="py-3 px-4"><span class="px-2 py-0.5 rounded-md text-[11px] font-semibold ' + meta.pill + '">' + meta.label + '</span></td>' +
          '<td class="py-3 px-4 font-medium">' + App.escapeHtml(p.startDate) + '</td>' +
          '<td class="py-3 px-4 font-medium">' + App.escapeHtml(p.dueDate) + '</td>' +
          '<td class="py-3 px-4">' +
            '<div class="flex items-center gap-2">' +
              '<div class="w-20 h-1.5 bg-[#EFEFEF] rounded-full overflow-hidden"><div class="h-full bg-[#5B5FC7]" style="width:' + pct + '%"></div></div>' +
              '<span class="text-[11px] font-semibold">' + pct + '%</span>' +
            '</div>' +
          '</td>' +
          '<td class="py-3 px-4 text-right">' +
            '<button type="button" data-action="inspect" data-id="' + App.escapeHtml(p.id) + '" class="min-h-[34px] px-3 rounded-lg bg-[#E8EBFA] text-[#5B5FC7] font-semibold text-xs">Open</button>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  };

  App.renderSingleProjectInspector = function (projectId) {
    const visible = App.getVisibleProjects();
    const project = visible.find(function (p) { return p.id === projectId; }) || visible[0];
    if (!project) {
      return '<div class="bg-white border border-[#E1DFDD] rounded-2xl p-8 text-center text-sm text-[#616161]">No project available in this view.</div>';
    }

    const isOwner = App.isOwnerPerspective();
    const editable = App.canEditProject(project);
    const meta = App.getStageMeta(project.stage);
    const badge = App.getScheduleBadge(project);
    const totalM = (project.milestones || []).length;
    const doneM = (project.milestones || []).filter(function (m) { return m.done; }).length;
    const pct = totalM > 0 ? Math.round((doneM / totalM) * 100) : (project.stage === 'completed' ? 100 : 0);
    const isConfirmingDelete = App.state.pendingDeleteId === project.id;

    const milestonesHtml = (project.milestones || []).map(function (m) {
      return (
        '<label class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#E1DFDD] bg-[#FAFAFA] ' + (editable ? 'cursor-pointer hover:bg-[#F2F3FC]' : 'opacity-80') + '">' +
          '<span class="flex items-center gap-2.5 text-xs ' + (m.done ? 'line-through text-[#616161]' : 'text-[#242424] font-medium') + '">' +
            '<input type="checkbox" data-action="toggle-milestone" data-id="' + App.escapeHtml(project.id) + '" data-mid="' + App.escapeHtml(m.id) + '" ' + (m.done ? 'checked' : '') + ' ' + (!editable ? 'disabled' : '') + ' class="w-4 h-4 rounded text-[#5B5FC7]" />' +
            '<span>' + App.escapeHtml(m.text) + '</span>' +
          '</span>' +
        '</label>'
      );
    }).join('');

    const logsHtml = (project.logs || []).slice().reverse().map(function (log) {
      return (
        '<div class="border-l-2 border-[#5B5FC7] pl-3 py-1">' +
          '<div class="flex items-center gap-2 text-[11px] text-[#616161]">' +
            '<span class="font-semibold text-[#242424]">' + App.escapeHtml(log.actor) + '</span>' +
            '<span>&bull;</span>' +
            '<span>' + App.escapeHtml(log.timestamp) + '</span>' +
          '</div>' +
          '<p class="text-xs text-[#242424] mt-0.5">' + App.escapeHtml(log.text) + '</p>' +
        '</div>'
      );
    }).join('');

    const sharedClientsHtml = (project.sharedClients || []).map(function (c) {
      const uidBadge = c.firebaseUid
        ? '<span class="inline-block mt-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E8EBFA] text-[#3D3E78]">Firebase ID: ' + App.escapeHtml(c.firebaseUid) + '</span>'
        : '';
      return (
        '<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E1DFDD]">' +
          '<div>' +
            '<p class="text-xs font-bold text-[#242424]">' + App.escapeHtml(c.name || c.email) + '</p>' +
            '<p class="text-[11px] text-[#616161]">' + App.escapeHtml(c.email) + '</p>' +
            uidBadge +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<select data-action="change-client-perm" data-id="' + App.escapeHtml(project.id) + '" data-email="' + App.escapeHtml(c.email) + '" class="min-h-[34px] px-2.5 rounded-lg border border-[#E1DFDD] text-xs font-semibold bg-white">' +
              '<option value="view" ' + (c.permission === 'view' ? 'selected' : '') + '>View Only</option>' +
              '<option value="edit" ' + (c.permission === 'edit' ? 'selected' : '') + '>Edit Mode</option>' +
            '</select>' +
            '<button type="button" data-action="remove-client" data-id="' + App.escapeHtml(project.id) + '" data-email="' + App.escapeHtml(c.email) + '" class="min-h-[34px] px-2.5 rounded-lg text-xs text-[#C4314B] hover:bg-[#FDF3F4] font-semibold">Revoke</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    let ownerActionButtons = '';
    if (isOwner) {
      ownerActionButtons =
        '<button type="button" data-action="open-edit-modal" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[38px] px-3 rounded-xl bg-[#5B5FC7] hover:bg-[#4F52B2] text-white text-xs font-semibold">Edit Details</button>';
      if (isConfirmingDelete) {
        ownerActionButtons +=
          '<button type="button" data-action="confirm-delete-project" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[38px] px-3 rounded-xl bg-[#C4314B] hover:bg-[#A5263D] text-white text-xs font-semibold">Confirm Delete</button>' +
          '<button type="button" data-action="cancel-delete-project" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[38px] px-2.5 rounded-xl border border-[#E1DFDD] hover:bg-[#F5F5F5] text-xs font-semibold text-[#616161]">Cancel</button>';
      } else {
        ownerActionButtons +=
          '<button type="button" data-action="delete-project" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[38px] px-3 rounded-xl border border-[#C4314B]/40 text-[#C4314B] hover:bg-[#FDF3F4] text-xs font-semibold">Delete</button>';
      }
    }

    return (
      '<div class="space-y-4">' +
        '<div class="bg-white border border-[#E1DFDD] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">' +
          '<div class="flex flex-wrap items-start justify-between gap-2">' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold ' + meta.pill + '">' + meta.label + '</span>' +
              '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold ' + badge.cls + '">' + App.escapeHtml(badge.text) + '</span>' +
              '<span class="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#F5F5F5] text-[#616161]">Private Project</span>' +
              (!isOwner ? '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#E8EBFA] text-[#5B5FC7]">' + App.escapeHtml(App.getClientPermissionLabel(project)) + '</span>' : '') +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<button type="button" data-action="copy-summary" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[38px] px-3 rounded-xl border border-[#E1DFDD] hover:bg-[#F5F5F5] text-xs font-semibold text-[#242424]">Copy Summary</button>' +
              ownerActionButtons +
            '</div>' +
          '</div>' +
          '<div>' +
            '<h2 class="text-lg font-bold text-[#242424]">' + App.escapeHtml(project.title) + '</h2>' +
            '<p class="text-xs text-[#616161] mt-0.5">Client: <strong class="text-[#242424]">' + App.escapeHtml(project.client) + '</strong></p>' +
          '</div>' +
          '<p class="text-xs sm:text-sm text-[#242424] bg-[#FAFAFA] p-3.5 rounded-xl border border-[#EFEFEF] leading-relaxed">' +
            App.escapeHtml(project.description) +
          '</p>' +
          '<div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">' +
            '<div class="p-3 rounded-xl border border-[#E1DFDD] bg-white">' +
              '<span class="text-[11px] text-[#616161] block">Start Date</span>' +
              '<span class="text-sm font-bold text-[#242424]">' + App.escapeHtml(project.startDate) + '</span>' +
            '</div>' +
            '<div class="p-3 rounded-xl border border-[#E1DFDD] bg-white">' +
              '<span class="text-[11px] text-[#616161] block">' + (project.stage === 'completed' ? 'Completed Date' : 'Target Date') + '</span>' +
              '<span class="text-sm font-bold text-[#242424]">' + App.escapeHtml(project.dueDate) + '</span>' +
            '</div>' +
            '<div class="col-span-2 sm:col-span-1 p-3 rounded-xl border border-[#E1DFDD] bg-white flex items-center justify-between">' +
              '<div>' +
                '<span class="text-[11px] text-[#616161] block">Reminders</span>' +
                '<span class="text-xs font-bold text-[#242424]">' + (project.reminderEnabled ? 'Active' : 'Off') + '</span>' +
              '</div>' +
              (editable ? '<button type="button" data-action="toggle-reminder" data-id="' + App.escapeHtml(project.id) + '" class="min-h-[34px] px-2.5 rounded-lg bg-[#E8EBFA] text-[#5B5FC7] text-xs font-semibold">Toggle</button>' : '') +
            '</div>' +
          '</div>' +
          (isOwner
            ? '<div class="p-3.5 rounded-xl bg-[#FFF9EC] border border-[#C57000]/30 space-y-1">' +
                '<div class="flex items-center justify-between">' +
                  '<span class="text-[11px] font-bold uppercase tracking-wider text-[#C57000]">Private Freelancer Notes (Hidden from Clients)</span>' +
                '</div>' +
                '<p class="text-xs text-[#242424]">' + App.escapeHtml(project.privateNotes || 'No private notes recorded.') + '</p>' +
              '</div>'
            : '') +
        '</div>' +

        '<div class="bg-white border border-[#E1DFDD] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">' +
          '<div class="flex items-center justify-between">' +
            '<h3 class="text-xs font-bold uppercase tracking-wider text-[#616161]">Deliverables &amp; Milestones (' + doneM + '/' + totalM + ')</h3>' +
            '<span class="text-xs font-bold text-[#5B5FC7]">' + pct + '%</span>' +
          '</div>' +
          '<div class="w-full h-2 bg-[#EFEFEF] rounded-full overflow-hidden">' +
            '<div class="h-full bg-[#5B5FC7] rounded-full transition-all" style="width:' + pct + '%"></div>' +
          '</div>' +
          '<div class="space-y-2">' + (milestonesHtml || '<p class="text-xs text-[#616161]">No milestones added yet.</p>') + '</div>' +
          (editable
            ? '<form data-action="add-milestone" data-id="' + App.escapeHtml(project.id) + '" class="flex gap-2 pt-1">' +
                '<input type="text" name="milestoneText" required placeholder="Add new deliverable item..." class="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E1DFDD] text-xs focus:outline-none focus:ring-2 focus:ring-[#5B5FC7]" />' +
                '<button type="submit" class="min-h-[40px] px-3.5 rounded-xl bg-[#5B5FC7] text-white text-xs font-semibold">Add</button>' +
              '</form>'
            : '') +
        '</div>' +

        (isOwner
          ? '<div class="bg-white border border-[#E1DFDD] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<div>' +
                  '<h3 class="text-xs font-bold uppercase tracking-wider text-[#616161]">Project Privacy &amp; Client View/Edit Access</h3>' +
                  '<p class="text-[11px] text-[#616161] mt-0.5">Whole project is Private. Grant specific clients View or Edit access.</p>' +
                '</div>' +
                ((project.sharedClients || []).length > 0
                  ? '<button type="button" data-action="preview-client" data-email="' + App.escapeHtml(project.sharedClients[0].email) + '" class="min-h-[36px] px-3 rounded-xl bg-[#E8EBFA] text-[#5B5FC7] text-xs font-semibold">Preview as ' + App.escapeHtml(project.sharedClients[0].name || 'Client') + '</button>'
                  : '') +
              '</div>' +
              '<div class="space-y-2">' + (sharedClientsHtml || '<p class="text-xs text-[#616161]">Strictly private &mdash; not shared with any external client.</p>') + '</div>' +
              '<form data-action="grant-client" data-id="' + App.escapeHtml(project.id) + '" class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">' +
                '<input type="text" name="clientName" placeholder="Client Name (e.g. ABC Client)" class="sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-[#E1DFDD] text-xs" />' +
                '<input type="email" name="clientEmail" required placeholder="Client Email (e.g. abc@client.com)" class="sm:col-span-4 min-h-[40px] px-3 rounded-xl border border-[#E1DFDD] text-xs" />' +
                '<input type="text" name="clientUid" placeholder="Google Firebase UID (optional)" class="sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-[#E1DFDD] text-xs font-mono" />' +
                '<select name="clientPerm" class="sm:col-span-1 min-h-[40px] px-2 rounded-xl border border-[#E1DFDD] text-xs bg-white">' +
                  '<option value="edit">Edit</option>' +
                  '<option value="view">View</option>' +
                '</select>' +
                '<button type="submit" class="sm:col-span-1 min-h-[40px] px-2.5 rounded-xl bg-[#5B5FC7] text-white text-xs font-semibold">Grant</button>' +
              '</form>' +
            '</div>'
          : '') +

        '<div class="bg-white border border-[#E1DFDD] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">' +
          '<h3 class="text-xs font-bold uppercase tracking-wider text-[#616161]">Update &amp; Audit History Log</h3>' +
          (editable
            ? '<form data-action="post-update" data-id="' + App.escapeHtml(project.id) + '" class="space-y-2">' +
                '<div class="flex flex-col sm:flex-row gap-2">' +
                  '<input type="text" name="updateNote" required placeholder="Log progress note or scope update..." class="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E1DFDD] text-xs" />' +
                  '<select name="updateStage" class="min-h-[40px] px-2.5 rounded-xl border border-[#E1DFDD] text-xs bg-white">' +
                    '<option value="scheduled" ' + (project.stage === 'scheduled' ? 'selected' : '') + '>Scheduled</option>' +
                    '<option value="in_progress" ' + (project.stage === 'in_progress' ? 'selected' : '') + '>In Progress</option>' +
                    '<option value="completed" ' + (project.stage === 'completed' ? 'selected' : '') + '>Completed</option>' +
                  '</select>' +
                  '<button type="submit" class="min-h-[40px] px-4 rounded-xl bg-[#5B5FC7] text-white text-xs font-semibold">Log Update</button>' +
                '</div>' +
              '</form>'
            : '<div class="p-2.5 rounded-xl bg-[#F5F5F5] text-xs text-[#616161]">Read-only View Mode: Ask the Freelancer Owner to enable Edit Mode if you need to post updates.</div>') +
          '<div class="space-y-2.5 pt-2 max-h-60 overflow-y-auto">' + logsHtml + '</div>' +
        '</div>' +
      '</div>'
    );
  };

  App.renderFocusView = function () {
    const visible = App.getVisibleProjects();
    const listEl = document.getElementById('focusProjectList');
    if (visible.length === 0) {
      listEl.innerHTML = '<p class="text-xs text-[#616161] px-1">No projects available.</p>';
    } else {
      listEl.innerHTML = visible.map(function (p) {
        const active = p.id === App.state.selectedProjectId;
        const meta = App.getStageMeta(p.stage);
        return (
          '<button type="button" data-action="select-focus" data-id="' + App.escapeHtml(p.id) + '" class="w-full text-left p-3 rounded-xl border transition ' + (active ? 'border-[#5B5FC7] bg-[#E8EBFA]/60' : 'border-[#E1DFDD] bg-white hover:bg-[#FAFAFA]') + '">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="text-xs font-bold text-[#242424] truncate">' + App.escapeHtml(p.title) + '</span>' +
              '<span class="w-2 h-2 rounded-full shrink-0 ' + meta.dot + '"></span>' +
            '</div>' +
            '<p class="text-[11px] text-[#616161] mt-0.5">' + App.escapeHtml(p.startDate) + ' &rarr; ' + App.escapeHtml(p.dueDate) + '</p>' +
          '</button>'
        );
      }).join('');
    }

    document.getElementById('focusDetailContainer').innerHTML = App.renderSingleProjectInspector(App.state.selectedProjectId);
  };

  App.renderAll = function () {
    App.renderLoginGate();
    if (!App.state.session) return;

    App.renderHeaderAndPerspective();
    App.renderReminders();

    const boardSec = document.getElementById('boardViewSection');
    const tableSec = document.getElementById('tableViewSection');
    const focusSec = document.getElementById('focusViewSection');

    boardSec.classList.add('hidden');
    tableSec.classList.add('hidden');
    focusSec.classList.add('hidden');

    if (App.state.activeView === 'board') {
      boardSec.classList.remove('hidden');
      App.renderBoardView();
    } else if (App.state.activeView === 'table') {
      tableSec.classList.remove('hidden');
      App.renderTableView();
    } else {
      focusSec.classList.remove('hidden');
      App.renderFocusView();
    }

    if (App.state.drawerProjectId) {
      document.getElementById('drawerDetailContainer').innerHTML = App.renderSingleProjectInspector(App.state.drawerProjectId);
    }
  };

  App.openProjectDrawer = function (projectId) {
    App.state.drawerProjectId = projectId;
    App.state.selectedProjectId = projectId;
    App.state.pendingDeleteId = null;
    const backdrop = document.getElementById('projectDrawerBackdrop');
    document.getElementById('drawerDetailContainer').innerHTML = App.renderSingleProjectInspector(projectId);
    backdrop.classList.remove('hidden');
    App.renderHeaderAndPerspective();
  };

  App.closeProjectDrawer = function () {
    App.state.drawerProjectId = null;
    App.state.pendingDeleteId = null;
    document.getElementById('projectDrawerBackdrop').classList.add('hidden');
  };

  App.openProjectModal = function (project) {
    if (!App.isOwnerPerspective()) {
      App.showToast('Restricted Action', 'Only the Freelancer Owner can create or edit project core dates.', 'warning');
      return;
    }
    const modal = document.getElementById('projectModalBackdrop');
    document.getElementById('projectModalTitle').textContent = project ? 'Edit Project Details' : 'Create New Project';
    document.getElementById('modalProjectId').value = project ? project.id : '';
    document.getElementById('modalTitleInput').value = project ? project.title : '';
    document.getElementById('modalClientInput').value = project ? project.client : '';
    document.getElementById('modalStageInput').value = project ? project.stage : 'scheduled';
    document.getElementById('modalStartDateInput').value = project ? project.startDate : App.getTodayDateString();
    document.getElementById('modalDueDateInput').value = project ? project.dueDate : App.getOffsetDateString(7);
    document.getElementById('modalDescriptionInput').value = project ? project.description : '';
    document.getElementById('modalPrivateNotesInput').value = project ? (project.privateNotes || '') : '';
    document.getElementById('modalReminderInput').checked = project ? Boolean(project.reminderEnabled) : true;
    modal.classList.remove('hidden');
  };

  App.closeProjectModal = function () {
    document.getElementById('projectModalBackdrop').classList.add('hidden');
  };
})(window.FreelanceHub);
