window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.API_BASE_URL_STORAGE_KEY = 'freelance_project_hub_api_base_url_v1';

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  App.isLocalDevHost = function () {
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1';
  };

  App.getApiBaseUrl = function () {
    try {
      const params = new URLSearchParams(window.location.search);
      const paramApi = params.get('api');
      if (paramApi) {
        const cleaned = normalizeBaseUrl(paramApi);
        localStorage.setItem(App.API_BASE_URL_STORAGE_KEY, cleaned);
        return cleaned;
      }
      const saved = localStorage.getItem(App.API_BASE_URL_STORAGE_KEY);
      if (saved) return normalizeBaseUrl(saved);
    } catch (e) {
      // Ignore storage or URL parsing issues
    }
    if (App.HOSTING_API_BASE_URL) {
      return normalizeBaseUrl(App.HOSTING_API_BASE_URL);
    }
    return '';
  };

  App.setApiBaseUrl = function (url) {
    const cleaned = normalizeBaseUrl(url);
    try {
      if (cleaned) {
        localStorage.setItem(App.API_BASE_URL_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(App.API_BASE_URL_STORAGE_KEY);
      }
    } catch (e) {
      // Ignore
    }
    return cleaned;
  };

  App.isHostedWithoutBackend = function () {
    return !App.isLocalDevHost() && !App.getApiBaseUrl();
  };

  function buildHeaders(extraHeaders) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    if (App.state && App.state.idToken) {
      headers['Authorization'] = 'Bearer ' + App.state.idToken;
    }
    if (App.state && App.state.authRole) {
      headers['X-Auth-Role'] = App.state.authRole;
    }
    const baseUrl = App.getApiBaseUrl();
    if (baseUrl && baseUrl.includes('ngrok')) {
      headers['ngrok-skip-browser-warning'] = 'true';
    }
    return headers;
  }

  async function request(path, options) {
    const baseUrl = App.getApiBaseUrl();
    if (!App.isLocalDevHost() && !baseUrl) {
      throw new Error('Python FastAPI backend URL is not connected yet. Enter your backend API URL above first.');
    }
    const opts = Object.assign({ method: 'GET' }, options || {});
    opts.headers = buildHeaders(opts.headers);
    let resp;
    try {
      resp = await fetch(baseUrl + path, opts);
    } catch (networkErr) {
      throw new Error('Cannot reach Python FastAPI backend (' + (baseUrl || window.location.origin) + '). Check that your server/tunnel is running.');
    }
    const contentType = resp.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
    if (!resp.ok) {
      const detail = (data && data.detail) ? data.detail : ('Request failed (' + resp.status + ')');
      const err = new Error(detail);
      err.status = resp.status;
      throw err;
    }
    if (typeof data === 'string' && path.startsWith('/api/')) {
      throw new Error('Backend API URL returned HTML instead of JSON. Verify your Python FastAPI server URL.');
    }
    return data;
  }

  App.api = {
    checkHealth: function (overrideBaseUrl) {
      const target = normalizeBaseUrl(overrideBaseUrl || App.getApiBaseUrl());
      const headers = target.includes('ngrok') ? { 'ngrok-skip-browser-warning': 'true' } : {};
      return fetch(target + '/api/health', { headers: headers }).then(async function (resp) {
        if (!resp.ok) throw new Error('Health check returned HTTP ' + resp.status);
        return resp.json();
      });
    },
    getPublicConfig: function () {
      return request('/api/config/public', { headers: {} });
    },
    savePublicConfig: function (payload) {
      return request('/api/config/public', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    },
    verifySession: function (idToken, role) {
      return request('/api/auth/session', {
        headers: {
          'Authorization': 'Bearer ' + idToken,
          'X-Auth-Role': role
        }
      });
    },
    listProjects: function () {
      return request('/api/projects');
    },
    createProject: function (payload) {
      return request('/api/projects', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },
    updateProject: function (id, payload) {
      return request('/api/projects/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
    },
    deleteProject: function (id) {
      return request('/api/projects/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
    },
    changeStage: function (id, stage) {
      return request('/api/projects/' + encodeURIComponent(id) + '/stage', {
        method: 'POST',
        body: JSON.stringify({ stage: stage })
      });
    },
    addMilestone: function (id, text) {
      return request('/api/projects/' + encodeURIComponent(id) + '/milestones', {
        method: 'POST',
        body: JSON.stringify({ text: text })
      });
    },
    toggleMilestone: function (id, mid, done) {
      return request('/api/projects/' + encodeURIComponent(id) + '/milestones/' + encodeURIComponent(mid), {
        method: 'PATCH',
        body: JSON.stringify(done === undefined ? {} : { done: done })
      });
    },
    postLog: function (id, note, stage) {
      return request('/api/projects/' + encodeURIComponent(id) + '/logs', {
        method: 'POST',
        body: JSON.stringify({ note: note, stage: stage })
      });
    },
    grantClient: function (id, payload) {
      return request('/api/projects/' + encodeURIComponent(id) + '/clients', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },
    updateClientPermission: function (id, email, permission) {
      return request('/api/projects/' + encodeURIComponent(id) + '/clients/' + encodeURIComponent(email), {
        method: 'PATCH',
        body: JSON.stringify({ permission: permission })
      });
    },
    revokeClient: function (id, email) {
      return request('/api/projects/' + encodeURIComponent(id) + '/clients/' + encodeURIComponent(email), {
        method: 'DELETE'
      });
    },
    runAgentCommand: function (command) {
      return request('/api/agent/command', {
        method: 'POST',
        body: JSON.stringify({ command: command })
      });
    }
  };
})(window.FreelanceHub);
