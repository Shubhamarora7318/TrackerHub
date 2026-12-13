window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.bindEvents = function () {
    document.getElementById('authTabSignIn').addEventListener('click', function () {
      App.updateAuthModeUI('signin');
    });
    document.getElementById('authTabSignUp').addEventListener('click', function () {
      App.updateAuthModeUI('signup');
    });

    document.getElementById('selectOwnerRoleBtn').addEventListener('click', function () {
      App.updateLoginRoleUI('owner');
    });
    document.getElementById('selectClientRoleBtn').addEventListener('click', function () {
      App.updateLoginRoleUI('client');
    });

    const toggleBackendBtn = document.getElementById('toggleBackendApiBtn');
    const backendApiForm = document.getElementById('backendApiForm');
    const clearBackendBtn = document.getElementById('clearBackendApiBtn');
    if (toggleBackendBtn && backendApiForm) {
      toggleBackendBtn.addEventListener('click', function () {
        backendApiForm.classList.toggle('hidden');
      });
    }
    if (clearBackendBtn) {
      clearBackendBtn.addEventListener('click', function () {
        App.setApiBaseUrl('');
        const inp = document.getElementById('backendApiUrlInput');
        if (inp) inp.value = '';
        App.initFirebaseAuth();
        App.showToast('API URL Cleared', 'Cleared saved Python backend URL.', 'info');
      });
    }
    if (backendApiForm) {
      backendApiForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const url = document.getElementById('backendApiUrlInput').value.trim();
        if (!url) return;
        try {
          await App.api.checkHealth(url);
          App.setApiBaseUrl(url);
          App.clearLoginError();
          await App.initFirebaseAuth();
          App.showToast('API Connected', 'Connected to Python FastAPI backend.', 'success');
        } catch (err) {
          App.showLoginError('Could not connect to ' + url + '/api/health (' + (err.message || 'network error') + ').');
        }
      });
    }

    document.getElementById('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const email = document.getElementById('loginEmailInput').value.trim().toLowerCase();
      const password = document.getElementById('loginPasswordInput').value;
      if (App.state.authMode === 'signup') {
        App.signUpWithEmail(email, password);
      } else {
        App.signInWithEmail(email, password);
      }
    });

    document.getElementById('forgotPasswordBtn').addEventListener('click', function () {
      const email = document.getElementById('loginEmailInput').value.trim();
      App.sendPasswordReset(email);
    });

    document.getElementById('googleSignInBtn').addEventListener('click', function () {
      App.signInWithGoogle();
    });

    document.getElementById('unmappedSignOutBtn').addEventListener('click', function () {
      App.signOut();
    });

    document.getElementById('logoutBtn').addEventListener('click', function () {
      App.signOut();
    });

    document.querySelectorAll('.view-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.state.activeView = btn.getAttribute('data-view');
        App.renderAll();
      });
    });

    document.getElementById('perspectiveSelect').addEventListener('change', function (e) {
      App.state.perspective = e.target.value;
      App.closeProjectDrawer();
      App.renderAll();
    });

    document.getElementById('switchBackOwnerBtn').addEventListener('click', function () {
      App.state.perspective = 'owner';
      App.closeProjectDrawer();
      App.renderAll();
    });

    document.getElementById('quickProjectSelect').addEventListener('change', function (e) {
      if (e.target.value) {
        App.state.selectedProjectId = e.target.value;
        App.openProjectDrawer(e.target.value);
      }
    });

    document.getElementById('testReminderBtn').addEventListener('click', function () {
      const visible = App.getVisibleProjects().filter(function (p) { return p.reminderEnabled && p.stage !== 'completed'; });
      if (visible.length > 0) {
        const first = visible[0];
        App.showToast('Teams Schedule Reminder', first.title + ' (' + App.getScheduleBadge(first).text + ')', 'info');
      } else {
        App.showToast('All Caught Up', 'No pending schedule reminders.', 'success');
      }
    });

    document.getElementById('headerNewProjectBtn').addEventListener('click', function () {
      App.openProjectModal(null);
    });
    document.getElementById('mobileFabCreateBtn').addEventListener('click', function () {
      App.openProjectModal(null);
    });

    document.getElementById('closeModalBtn').addEventListener('click', App.closeProjectModal);
    document.getElementById('cancelModalBtn').addEventListener('click', App.closeProjectModal);
    document.getElementById('projectModalForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!App.isOwnerPerspective()) {
        App.showToast('Restricted Action', 'Only the Freelancer Owner can save project details.', 'warning');
        return;
      }
      const editId = document.getElementById('modalProjectId').value;
      const payload = {
        title: document.getElementById('modalTitleInput').value.trim(),
        client: document.getElementById('modalClientInput').value.trim() || 'Internal',
        stage: document.getElementById('modalStageInput').value,
        startDate: document.getElementById('modalStartDateInput').value,
        dueDate: document.getElementById('modalDueDateInput').value,
        description: document.getElementById('modalDescriptionInput').value.trim(),
        privateNotes: document.getElementById('modalPrivateNotesInput').value.trim(),
        reminderEnabled: document.getElementById('modalReminderInput').checked
      };

      if (payload.startDate && payload.dueDate && payload.dueDate < payload.startDate) {
        App.showToast('Invalid Dates', 'Target / Due Date cannot be earlier than Start Date.', 'warning');
        return;
      }

      try {
        if (editId) {
          const res = await App.api.updateProject(editId, payload);
          App.replaceProjectInState(res.project);
          App.showToast('Project Updated', payload.title + ' saved.', 'success');
        } else {
          const res = await App.api.createProject(payload);
          App.replaceProjectInState(res.project);
          App.state.selectedProjectId = res.project.id;
          App.showToast('Project Created', payload.title + ' added.', 'success');
        }
        App.closeProjectModal();
        App.renderAll();
      } catch (err) {
        App.showToast('Save Failed', err.message || 'Could not save project.', 'danger');
      }
    });

    document.getElementById('agentCommandForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const input = document.getElementById('agentCommandInput');
      App.parseAgentCommand(input.value);
      input.value = '';
    });
    document.querySelectorAll('.cmd-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        const cmd = chip.getAttribute('data-cmd');
        document.getElementById('agentCommandInput').value = cmd;
        App.parseAgentCommand(cmd);
      });
    });

    document.querySelectorAll('.table-filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.state.tableFilter = btn.getAttribute('data-filter');
        App.renderTableView();
      });
    });
    document.getElementById('tableSortSelect').addEventListener('change', function (e) {
      App.state.tableSort = e.target.value;
      App.renderTableView();
    });

    document.getElementById('closeDrawerBtn').addEventListener('click', App.closeProjectDrawer);
    document.getElementById('projectDrawerBackdrop').addEventListener('click', function (e) {
      if (e.target === this) App.closeProjectDrawer();
    });
    document.getElementById('drawerPrevBtn').addEventListener('click', function () {
      const visible = App.getVisibleProjects();
      if (visible.length === 0) return;
      const idx = visible.findIndex(function (p) { return p.id === App.state.drawerProjectId; });
      const prev = visible[(idx - 1 + visible.length) % visible.length];
      App.openProjectDrawer(prev.id);
    });
    document.getElementById('drawerNextBtn').addEventListener('click', function () {
      const visible = App.getVisibleProjects();
      if (visible.length === 0) return;
      const idx = visible.findIndex(function (p) { return p.id === App.state.drawerProjectId; });
      const next = visible[(idx + 1) % visible.length];
      App.openProjectDrawer(next.id);
    });

    document.body.addEventListener('click', async function (e) {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) {
        return;
      }
      const action = actionEl.getAttribute('data-action');
      const id = actionEl.getAttribute('data-id');

      try {
        if (action === 'inspect') {
          if (e.target.closest('[data-no-inspect="true"]')) return;
          App.openProjectDrawer(id);
        } else if (action === 'select-focus') {
          App.state.selectedProjectId = id;
          App.state.pendingDeleteId = null;
          App.renderHeaderAndPerspective();
          App.renderFocusView();
        } else if (action === 'stage') {
          const newStage = actionEl.getAttribute('data-stage');
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p && App.canEditProject(p)) {
            const res = await App.api.changeStage(id, newStage);
            App.replaceProjectInState(res.project);
            App.renderAll();
            App.showToast('Stage Updated', res.project.title + ' -> ' + App.getStageMeta(newStage).label, 'success');
          }
        } else if (action === 'toggle-reminder') {
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p && App.canEditProject(p)) {
            const nextRem = !p.reminderEnabled;
            const res = await App.api.updateProject(id, {
              reminderEnabled: nextRem,
              logText: (nextRem ? 'Enabled' : 'Disabled') + ' schedule reminders.'
            });
            App.replaceProjectInState(res.project);
            App.renderAll();
          }
        } else if (action === 'open-edit-modal') {
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p) App.openProjectModal(p);
        } else if (action === 'delete-project') {
          if (App.isOwnerPerspective()) {
            App.state.pendingDeleteId = id;
            App.renderAll();
          }
        } else if (action === 'cancel-delete-project') {
          App.state.pendingDeleteId = null;
          App.renderAll();
        } else if (action === 'confirm-delete-project') {
          if (App.isOwnerPerspective()) {
            const removed = App.state.projects.find(function (item) { return item.id === id; });
            await App.api.deleteProject(id);
            App.state.projects = App.state.projects.filter(function (item) { return item.id !== id; });
            App.state.pendingDeleteId = null;
            if (App.state.drawerProjectId === id) {
              App.closeProjectDrawer();
            }
            if (App.state.selectedProjectId === id) {
              App.state.selectedProjectId = App.state.projects.length > 0 ? App.state.projects[0].id : null;
            }
            App.renderAll();
            App.showToast('Project Deleted', (removed ? removed.title : id) + ' removed.', 'info');
          }
        } else if (action === 'copy-summary') {
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p) {
            const summary = p.title + ' (' + App.getStageMeta(p.stage).label + ')\nStart: ' + p.startDate + ' | Target: ' + p.dueDate + '\nScope: ' + p.description;
            App.copyTextToClipboard(summary).then(function () {
              App.showToast('Copied Summary', 'Client summary copied to clipboard.', 'success');
            });
          }
        } else if (action === 'remove-client') {
          const email = actionEl.getAttribute('data-email');
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p && App.isOwnerPerspective()) {
            const res = await App.api.revokeClient(id, email);
            App.replaceProjectInState(res.project);
            App.renderAll();
            App.showToast('Access Revoked', 'Removed ' + email + ' from ' + p.id, 'info');
          }
        } else if (action === 'preview-client') {
          const email = actionEl.getAttribute('data-email');
          App.state.perspective = 'client:' + email.toLowerCase();
          App.closeProjectDrawer();
          App.renderAll();
        }
      } catch (err) {
        App.showToast('Action Failed', err.message || 'Server request failed.', 'danger');
      }
    });

    document.body.addEventListener('change', async function (e) {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.getAttribute('data-action');
      const id = actionEl.getAttribute('data-id');

      try {
        if (action === 'toggle-milestone') {
          const mid = actionEl.getAttribute('data-mid');
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p && App.canEditProject(p)) {
            const res = await App.api.toggleMilestone(id, mid);
            App.replaceProjectInState(res.project);
            App.renderAll();
          }
        } else if (action === 'change-client-perm') {
          const email = actionEl.getAttribute('data-email');
          const p = App.state.projects.find(function (item) { return item.id === id; });
          if (p && App.isOwnerPerspective()) {
            const res = await App.api.updateClientPermission(id, email, actionEl.value);
            App.replaceProjectInState(res.project);
            App.renderAll();
            App.showToast('Permission Updated', email + ' is now in ' + actionEl.value.toUpperCase() + ' mode.', 'success');
          }
        }
      } catch (err) {
        App.showToast('Update Failed', err.message || 'Server request failed.', 'danger');
        App.renderAll();
      }
    });

    document.body.addEventListener('submit', async function (e) {
      const form = e.target;
      const action = form.getAttribute('data-action');
      if (!action) return;
      e.preventDefault();
      const id = form.getAttribute('data-id');
      const p = App.state.projects.find(function (item) { return item.id === id; });
      if (!p) return;

      try {
        if (action === 'add-milestone' && App.canEditProject(p)) {
          const text = form.elements.milestoneText.value.trim();
          if (text) {
            const res = await App.api.addMilestone(id, text);
            App.replaceProjectInState(res.project);
            App.renderAll();
          }
        } else if (action === 'post-update' && App.canEditProject(p)) {
          const note = form.elements.updateNote.value.trim();
          const stage = form.elements.updateStage.value;
          if (note) {
            const res = await App.api.postLog(id, note, stage);
            App.replaceProjectInState(res.project);
            App.renderAll();
            App.showToast('Update Logged', 'Added entry to ' + p.id + ' history.', 'success');
          }
        } else if (action === 'grant-client' && App.isOwnerPerspective()) {
          const clientName = form.elements.clientName.value.trim() || 'Client Guest';
          const clientEmail = form.elements.clientEmail.value.trim().toLowerCase();
          const clientUid = form.elements.clientUid ? form.elements.clientUid.value.trim() : '';
          const clientPerm = form.elements.clientPerm.value;
          if (clientEmail) {
            const res = await App.api.grantClient(id, {
              email: clientEmail,
              name: clientName,
              permission: clientPerm,
              firebaseUid: clientUid || null
            });
            App.replaceProjectInState(res.project);
            App.renderAll();
            App.showToast('Client Access Granted', clientEmail + ' can now access ' + p.id + ' in ' + clientPerm.toUpperCase() + ' mode.', 'success');
          }
        }
      } catch (err) {
        App.showToast('Request Failed', err.message || 'Server request failed.', 'danger');
      }
    });
  };
})(window.FreelanceHub);
