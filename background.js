async function bgLog(msg) {
  const time = new Date().toLocaleTimeString();
  const entry = `[${time}] [bg] ${msg}`;
  console.log("[BG]", msg);
  const { debugLog = [] } = await chrome.storage.local.get("debugLog");
  debugLog.push(entry);
  if (debugLog.length > 30) debugLog.splice(0, debugLog.length - 30);
  await chrome.storage.local.set({ debugLog });
}

async function clearAndReload(tabId) {
  const domains = ["paintastreet.com", "please.paintastreet.com"];
  let total = 0;
  for (const domain of domains) {
    const cookies = await chrome.cookies.getAll({ domain });
    for (const c of cookies) {
      const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
      await chrome.cookies.remove({
        url: `https://${host}${c.path}`,
        name: c.name
      }).catch(() => {});
      total++;
    }
  }
  await bgLog(`Cleared ${total} cookies — reloading tab ${tabId}`);
  chrome.tabs.reload(tabId).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "check_session") {
    // Check the API subdomain — only true once the clone is complete
    chrome.cookies.getAll({ domain: "please.paintastreet.com", name: "session" })
      .then(cookies => sendResponse({ hasSession: cookies.length > 0 }));
    return true; // keep channel open for async response
  }

  if (message.action === "cycle_session" && sender.tab) {
    clearAndReload(sender.tab.id);
  }

  if (message.action === "reset_id" && message.tabId) {
    clearAndReload(message.tabId);
  }
});

// Clone session on load
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status === 'complete' && tab.url?.includes("paintastreet.com")) {
    const cookies = await chrome.cookies.getAll({ domain: "paintastreet.com", name: "session" });
    if (cookies.length > 0) {
      await chrome.cookies.set({
        url: "https://please.paintastreet.com",
        domain: "please.paintastreet.com",
        name: "session",
        value: cookies[0].value,
        path: "/", secure: true, sameSite: "no_restriction"
      }).catch(() => {});
      await bgLog(`Session cloned to please.paintastreet.com (tab ${tabId})`);
    } else {
      await bgLog(`WARNING: No session cookie found on paintastreet.com to clone (tab ${tabId})`);
    }
  }
});
