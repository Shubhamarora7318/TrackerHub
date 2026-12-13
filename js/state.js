window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.state = {
    projects: [],
    session: null, // { role: 'owner' | 'client', email: string, name: string, uid: string, projectId: string }
    idToken: null,
    authRole: null, // 'owner' | 'client'
    perspective: 'owner', // 'owner' or 'client:<email>'
    activeView: 'board', // 'board' | 'table' | 'focus'
    selectedProjectId: 'PRJ-1',
    drawerProjectId: null,
    pendingDeleteId: null,
    tableFilter: 'all',
    tableSort: 'startDate',
    selectedLoginRole: 'owner',
    authMode: 'signin'
  };

  App.loadState = function () {
    App.state.projects = [];
    App.state.session = null;
    App.state.idToken = null;
    App.state.authRole = null;
  };

  App.replaceProjectInState = function (updatedProject) {
    if (!updatedProject || !updatedProject.id) return;
    const idx = App.state.projects.findIndex(function (p) { return p.id === updatedProject.id; });
    if (idx >= 0) {
      App.state.projects[idx] = updatedProject;
    } else {
      App.state.projects.unshift(updatedProject);
    }
  };

  App.refreshProjectsFromApi = function () {
    if (!App.state.idToken) return Promise.resolve([]);
    return App.api.listProjects().then(function (data) {
      App.state.projects = Array.isArray(data.projects) ? data.projects : [];
      if (App.state.projects.length > 0 && !App.state.projects.some(function (p) { return p.id === App.state.selectedProjectId; })) {
        App.state.selectedProjectId = App.state.projects[0].id;
      }
      App.renderAll();
      return App.state.projects;
    });
  };

  App.isOwnerPerspective = function () {
    return App.state.perspective === 'owner';
  };

  App.getActiveClientEmail = function () {
    if (App.state.perspective.startsWith('client:')) {
      return App.state.perspective.slice(7).toLowerCase();
    }
    return null;
  };

  App.getClientDisplayName = function (email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return 'Client Guest';
    for (let i = 0; i < App.state.projects.length; i += 1) {
      const clients = App.state.projects[i].sharedClients || [];
      const match = clients.find(function (c) {
        return c.email.toLowerCase() === normalized && c.name;
      });
      if (match) return match.name;
    }
    return normalized.split('@')[0] || 'Client Guest';
  };

  App.getVisibleProjects = function () {
    if (App.isOwnerPerspective()) {
      return App.state.projects;
    }
    const clientEmail = App.getActiveClientEmail();
    const sessionUid = App.state.session && App.state.session.uid ? App.state.session.uid : null;
    return App.state.projects.filter(function (p) {
      return Array.isArray(p.sharedClients) && p.sharedClients.some(function (c) {
        return c.email.toLowerCase() === clientEmail || (sessionUid && c.firebaseUid === sessionUid);
      });
    });
  };

  App.canEditProject = function (project) {
    if (!project) return false;
    if (App.isOwnerPerspective()) return true;
    const clientEmail = App.getActiveClientEmail();
    const sessionUid = App.state.session && App.state.session.uid ? App.state.session.uid : null;
    const entry = (project.sharedClients || []).find(function (c) {
      return c.email.toLowerCase() === clientEmail || (sessionUid && c.firebaseUid === sessionUid);
    });
    return Boolean(entry && entry.permission === 'edit');
  };

  App.getClientPermissionLabel = function (project) {
    const clientEmail = App.getActiveClientEmail();
    if (!clientEmail) return 'Owner';
    const sessionUid = App.state.session && App.state.session.uid ? App.state.session.uid : null;
    const entry = (project.sharedClients || []).find(function (c) {
      return c.email.toLowerCase() === clientEmail || (sessionUid && c.firebaseUid === sessionUid);
    });
    if (!entry) return 'No Access';
    return entry.permission === 'edit' ? 'Edit Mode' : 'View Only';
  };

  App.getActorLabel = function () {
    if (App.isOwnerPerspective()) return 'Freelancer Owner';
    const clientEmail = App.getActiveClientEmail();
    const clientName = App.getClientDisplayName(clientEmail);
    return clientName + ' (' + clientEmail + ')';
  };
})(window.FreelanceHub);
