chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "translate-selection",
    title: 'Translate "%s"',
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "translate-selection" || !tab?.id) return;
  const text = info.selectionText?.trim();
  if (!text) return;
  chrome.tabs.sendMessage(tab.id, { type: "translate", text }, { frameId: 0 });
});
