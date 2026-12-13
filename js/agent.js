window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.parseAgentCommand = async function (rawCmd) {
    const cmd = rawCmd.trim();
    if (!cmd) return;

    try {
      const result = await App.api.runAgentCommand(cmd);
      if (result.action === 'inspect' && result.projectId) {
        App.openProjectDrawer(result.projectId);
        App.showToast('Opened Project', result.message, 'info');
        return;
      }
      if ((result.action === 'updated' || result.action === 'created') && result.project) {
        App.replaceProjectInState(result.project);
        if (result.action === 'created') {
          App.state.selectedProjectId = result.project.id;
        }
        App.renderAll();
        App.showToast(result.action === 'created' ? 'Project Created' : 'Project Updated', result.message, 'success');
        return;
      }
      if (result.action === 'not_found') {
        App.showToast('Project Not Found', result.message, 'warning');
        return;
      }
      App.showToast('Agent Tip', result.message, 'info');
    } catch (err) {
      App.showToast('Agent Error', err.message || 'Could not execute command.', 'danger');
    }
  };
})(window.FreelanceHub);
