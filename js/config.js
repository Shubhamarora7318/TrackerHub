window.FreelanceHub = window.FreelanceHub || {};

(function (App) {
  App.STORAGE_KEY = 'freelance_project_hub_v6';
  App.SESSION_KEY = 'freelance_project_hub_session_v6';
  App.getTodayDateString = function () {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  };

  App.getOffsetDateString = function (offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  };

  App.getTodayDisplayDate = function () {
    return new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  Object.defineProperty(App, 'REFERENCE_TODAY', {
    get: function () {
      return App.getTodayDateString();
    }
  });
  App.OWNER_EMAIL = 'owner@freelancehub.io';

  App.DEFAULT_PROJECTS = [
    {
      id: 'PRJ-1',
      title: 'Project 1 - SaaS Marketing Website & Brand Kit',
      client: 'Northstar Labs',
      stage: 'scheduled',
      startDate: '2026-12-12',
      dueDate: '2026-12-20',
      description: 'Design and build responsive landing page, pricing grid, and brand typography tokens.',
      privateNotes: 'Internal rate: $95/hr. Keep 20% buffer for animation polish.',
      reminderEnabled: true,
      visibility: 'private',
      sharedClients: [],
      milestones: [
        { id: 'm1', text: 'Wireframes & design system tokens', done: true },
        { id: 'm2', text: 'Responsive hero & pricing page build', done: false },
        { id: 'm3', text: 'Client QA & deployment', done: false }
      ],
      logs: [
        { timestamp: '2026-12-10 10:15', actor: 'Freelancer Owner', text: 'Created Project 1 scheduled to start on 2026-12-12.' }
      ]
    },
    {
      id: 'PRJ-2',
      title: 'Project 2 - Mobile App Onboarding & KYC Flow',
      client: 'ABC Client',
      stage: 'in_progress',
      startDate: '2026-12-08',
      dueDate: '2026-12-16',
      description: 'Interactive 4-step mobile onboarding, ID verification screens, and API integration.',
      privateNotes: 'Confidential internal margin note: Escalate any compliance scope creep immediately.',
      reminderEnabled: true,
      visibility: 'private',
      sharedClients: [
        { email: 'abc@client.com', name: 'ABC Client', permission: 'edit' }
      ],
      milestones: [
        { id: 'm21', text: 'OTP & phone verification flow', done: true },
        { id: 'm22', text: 'Document upload & liveness UI', done: true },
        { id: 'm23', text: 'Final UAT sign-off with ABC Client', done: false }
      ],
      logs: [
        { timestamp: '2026-12-08 09:00', actor: 'Freelancer Owner', text: 'Started Project 2 (Private project shared with ABC Client in Edit Mode).' },
        { timestamp: '2026-12-11 16:40', actor: 'ABC Client [Edit Mode]', text: 'Updated description to include ID verification screens.' }
      ]
    },
    {
      id: 'PRJ-3',
      title: 'Project 3 - E-Commerce Checkout Speed Audit',
      client: 'Veloce Retail',
      stage: 'in_progress',
      startDate: '2026-12-05',
      dueDate: '2026-12-13',
      description: 'Core Web Vitals optimization, cart bundle splitting, and Stripe Express Checkout.',
      privateNotes: 'Deliver Lighthouse before/after PDF report.',
      reminderEnabled: true,
      visibility: 'private',
      sharedClients: [],
      milestones: [
        { id: 'm31', text: 'Baseline Lighthouse & bundle audit', done: true },
        { id: 'm32', text: 'Lazy-load third-party scripts', done: false }
      ],
      logs: [
        { timestamp: '2026-12-05 11:20', actor: 'Freelancer Owner', text: 'Started Project 3 performance sprint.' }
      ]
    },
    {
      id: 'PRJ-4',
      title: 'Project 4 - Analytics Dashboard Component Library',
      client: 'MetricPulse',
      stage: 'completed',
      startDate: '2026-11-25',
      dueDate: '2026-12-04',
      description: 'Delivered 18 accessible chart & KPI card components with dark/light theme support.',
      privateNotes: 'Invoice #1042 paid in full.',
      reminderEnabled: false,
      visibility: 'private',
      sharedClients: [],
      milestones: [
        { id: 'm41', text: 'KPI summary cards & tables', done: true },
        { id: 'm42', text: 'Documentation & handoff', done: true }
      ],
      logs: [
        { timestamp: '2026-12-04 17:05', actor: 'Freelancer Owner', text: 'Marked Project 4 as Completed.' }
      ]
    }
  ];

  App.escapeHtml = function (str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  App.generateProjectId = function (projects) {
    let maxNum = 0;
    (projects || []).forEach(function (p) {
      const match = String(p.id || '').match(/^PRJ-(\d+)$/i);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return 'PRJ-' + (maxNum + 1);
  };

  App.getNowStamp = function () {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return App.getTodayDateString() + ' ' + hh + ':' + mm;
  };

  App.getDayDiff = function (dateStr) {
    const today = new Date(App.getTodayDateString() + 'T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  };

  App.getScheduleBadge = function (project) {
    if (project.stage === 'completed') {
      return { text: 'Completed', cls: 'bg-[#E7F5ED] text-[#237B4B]' };
    }
    const startDiff = App.getDayDiff(project.startDate);
    const dueDiff = App.getDayDiff(project.dueDate);
    if (project.stage === 'scheduled' && startDiff === 0) {
      return { text: 'Starts Today', cls: 'bg-[#E8EBFA] text-[#5B5FC7]' };
    }
    if (project.stage === 'scheduled' && startDiff > 0) {
      return { text: 'Starts in ' + startDiff + 'd', cls: 'bg-[#E8EBFA] text-[#3D3E78]' };
    }
    if (dueDiff < 0) {
      return { text: 'Overdue ' + Math.abs(dueDiff) + 'd', cls: 'bg-[#FDF3F4] text-[#C4314B]' };
    }
    if (dueDiff === 0) {
      return { text: 'Due Today', cls: 'bg-[#FFF4E5] text-[#C57000]' };
    }
    return { text: 'Due in ' + dueDiff + 'd', cls: 'bg-[#FFF4E5] text-[#C57000]' };
  };

  App.getStageMeta = function (stage) {
    if (stage === 'scheduled') {
      return { label: 'Scheduled / Start', dot: 'bg-[#5B5FC7]', pill: 'bg-[#E8EBFA] text-[#5B5FC7]' };
    }
    if (stage === 'in_progress') {
      return { label: 'In Progress', dot: 'bg-[#C57000]', pill: 'bg-[#FFF4E5] text-[#C57000]' };
    }
    return { label: 'Completed', dot: 'bg-[#237B4B]', pill: 'bg-[#E7F5ED] text-[#237B4B]' };
  };

  App.getInitials = function (name) {
    const cleaned = String(name || '').trim();
    if (!cleaned) return 'CL';
    const parts = cleaned.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  };

  App.copyTextToClipboard = function (text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        App.fallbackCopy(text);
      });
    }
    App.fallbackCopy(text);
    return Promise.resolve();
  };

  App.fallbackCopy = function (text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  };
})(window.FreelanceHub);
