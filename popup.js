const statusDiv = document.getElementById('status');
const logDiv = document.getElementById('log');

// Update UI from storage
async function updateUI() {
  const { status, botActive, debugLog = [] } = await chrome.storage.local.get(["status", "botActive", "debugLog"]);
  statusDiv.innerText = status || "Idle";
  document.getElementById('start').style.background = botActive ? "#666" : "#28a745";

  const wasAtBottom = logDiv.scrollHeight - logDiv.scrollTop <= logDiv.clientHeight + 2;
  logDiv.innerText = debugLog.join('\n');
  if (wasAtBottom) logDiv.scrollTop = logDiv.scrollHeight;
}
setInterval(updateUI, 1000);

document.getElementById('start').addEventListener('click', async () => {
    await chrome.storage.local.set({ botActive: true, status: "Starting..." });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.reload(tab.id);
});

document.getElementById('stop').addEventListener('click', async () => {
    await chrome.storage.local.set({ botActive: false, status: "Stopped" });
});

document.getElementById('current').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { action: "vote_once" });
});

document.getElementById('reset').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.storage.local.set({ status: "Resetting ID..." });
    chrome.runtime.sendMessage({ action: "reset_id", tabId: tab.id });
});

document.getElementById('clear-log').addEventListener('click', async () => {
    await chrome.storage.local.set({ debugLog: [] });
    logDiv.innerText = '';
});