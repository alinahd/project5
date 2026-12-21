window.DNA = window.DNA || {}; DNA.config = { demoData: false };
/* hosted online (not on this computer): no server, so no accounts, and the AI page sits next to the app */
if (!/^(localhost|127\.0\.0\.1|\[::1\])?$/.test(location.hostname)) Object.assign(DNA.config, { accounts: false, aiOrigin: location.origin, aiPage: new URL('ai-bridge/index.html', location.href.split('#')[0].split('?')[0]).href });
