// Runs only on the tab you click it on. There is no standing access to any site.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !/^https?:/.test(tab.url || "")) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["fill.js", "panel.js"] }); } catch (e) { console.warn("InternAI Copilot can't run on this page", e.message); }
});
