const UPVOTE_BTN = '#root > main > section > div.tile-vote-panel.is-visible > button:nth-child(2)';

// Intercept the page's own fetch to detect vote budget exhaustion
let budgetExhausted = false;
const _fetch = window.fetch;
window.fetch = async function(...args) {
  const res = await _fetch(...args);
  const url = typeof args[0] === 'string' ? args[0] : args[0]?.url;
  if (url?.includes('/vote')) {
    res.clone().json().then(data => {
      if (data.vote_budget?.remaining === 0) {
        budgetExhausted = true;
      }
    }).catch(() => {});
  }
  return res;
};

async function log(msg) {
  const time = new Date().toLocaleTimeString();
  const entry = `[${time}] ${msg}`;
  console.log("[Bot]", msg);
  try {
    const { debugLog = [] } = await chrome.storage.local.get("debugLog");
    debugLog.push(entry);
    if (debugLog.length > 30) debugLog.splice(0, debugLog.length - 30);
    await chrome.storage.local.set({ debugLog });
  } catch (e) {} // extension context may be invalidated on reload
}

async function startBot() {
  const { botActive } = await chrome.storage.local.get("botActive");
  if (!botActive) return;

  await log("Bot started, waiting for page to settle...");
  await chrome.storage.local.set({ status: "Waiting for page to settle..." });
  await new Promise(r => setTimeout(r, 5000));

  // Click upvote to trigger Turnstile
  const upvoteBtn = document.querySelector(UPVOTE_BTN);
  if (upvoteBtn) {
    upvoteBtn.click();
    await log("Upvote button clicked — waiting for captcha...");
  } else {
    await log("WARNING: Upvote button not found in DOM");
  }
  await chrome.storage.local.set({ status: "Solve the captcha..." });

  // Wait until session is cloned to the API subdomain (i.e. captcha solved)
  let hasSession = false;
  for (let i = 0; i < 30; i++) {
    const { hasSession: found } = await chrome.runtime.sendMessage({ action: "check_session" });
    if (found) {
      hasSession = true;
      await log(`Session ready after ${i + 1}s`);
      break;
    }
    await new Promise(r => setTimeout(r, 1000));
  }

  if (!hasSession) {
    await log("ERROR: No session after 30s — cycling");
    await chrome.storage.local.set({ status: "No session found. Retrying..." });
    chrome.runtime.sendMessage({ action: "cycle_session" });
    return;
  }

  // Vote by clicking the button 10 times (or until budget hits 0)
  budgetExhausted = false;
  let successCount = 0;
  for (let i = 0; i < 10; i++) {
    const btn = document.querySelector(UPVOTE_BTN);
    if (!btn) {
      await log(`WARNING: Button gone at vote ${i + 1} — stopping`);
      break;
    }
    btn.click();
    successCount++;
    await chrome.storage.local.set({ status: `Voting... (${successCount}/10)` });
    await log(`Vote ${successCount}/10 clicked`);
    await new Promise(r => setTimeout(r, 750));
    if (budgetExhausted) {
      await log(`Budget exhausted at vote ${successCount} — resetting early`);
      break;
    }
  }

  await log(`Batch complete: ${successCount}/10`);

  for (let s = 3; s > 0; s--) {
    await chrome.storage.local.set({ status: `Resetting in ${s}s...` });
    await new Promise(r => setTimeout(r, 1000));
  }
  await log("Cycling session...");
  chrome.runtime.sendMessage({ action: "cycle_session" });
}

// Listen for "Vote Once" command from popup
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === "vote_once") {
    const btn = document.querySelector(UPVOTE_BTN);
    if (btn) {
      btn.click();
      console.log("[Bot] Manual vote cast via button click.");
    } else {
      console.warn("[Bot] vote_once: button not found");
    }
  }
});

startBot();
