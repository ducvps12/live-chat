// NemarkChat TikTok Extension - Popup Script
const DEFAULT_SERVER = 'https://nemarkchat.com';
const DEFAULT_WORKSPACE = '69bfd57cfd909f6469310a48';

document.addEventListener('DOMContentLoaded', async () => {
  const serverInput = document.getElementById('serverUrl');
  const workspaceInput = document.getElementById('workspaceId');
  const autoReplySwitch = document.getElementById('autoReply');
  const btnSave = document.getElementById('btn-save');
  const btnOpenTikTok = document.getElementById('btn-open-tiktok');
  const btnOpenCRM = document.getElementById('btn-open-crm');
  const toast = document.getElementById('save-toast');
  const crmStatusText = document.getElementById('crm-status-text');
  const tiktokAccountText = document.getElementById('tiktok-account');
  const bridgeStatusText = document.getElementById('bridge-status');

  // 1. Load saved config
  chrome.storage.local.get(['serverUrl', 'workspaceId', 'autoReplyEnabled', 'lastDetectedAccount'], (data) => {
    serverInput.value = data.serverUrl || DEFAULT_SERVER;
    workspaceInput.value = data.workspaceId || DEFAULT_WORKSPACE;
    autoReplySwitch.checked = data.autoReplyEnabled !== false;

    if (data.lastDetectedAccount) {
      tiktokAccountText.textContent = data.lastDetectedAccount;
    }

    // Check status
    checkServerStatus(serverInput.value, workspaceInput.value);
  });

  // 2. Save settings
  btnSave.addEventListener('click', () => {
    const serverUrl = (serverInput.value || DEFAULT_SERVER).trim().replace(/\/+$/, '');
    const workspaceId = (workspaceInput.value || DEFAULT_WORKSPACE).trim();
    const autoReplyEnabled = autoReplySwitch.checked;

    chrome.storage.local.set({ serverUrl, workspaceId, autoReplyEnabled }, () => {
      toast.style.display = 'block';
      setTimeout(() => {
        toast.style.display = 'none';
      }, 2500);

      // Notify content script in current tab if on TikTok
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, {
            type: 'SETTINGS_UPDATED',
            payload: { serverUrl, workspaceId, autoReplyEnabled }
          }).catch(() => {});
        }
      });

      checkServerStatus(serverUrl, workspaceId);
    });
  });

  // 3. Open TikTok button
  btnOpenTikTok.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.tiktok.com/messages' });
  });

  // 4. Open CRM button
  btnOpenCRM.addEventListener('click', () => {
    const serverUrl = (serverInput.value || DEFAULT_SERVER).trim().replace(/\/+$/, '');
    const workspaceId = (workspaceInput.value || DEFAULT_WORKSPACE).trim();
    chrome.tabs.create({ url: `${serverUrl}/workspace/${workspaceId}/inbox?channel=tiktok` });
  });

  // Function to test backend health
  async function checkServerStatus(server, wsId) {
    try {
      crmStatusText.textContent = 'Đang kiểm tra...';
      const res = await fetch(`${server}/api/workspaces/${wsId}/tiktok/status`);
      if (res.ok) {
        const json = await res.json();
        crmStatusText.textContent = 'Đã kết nối';
        crmStatusText.style.color = '#4ade80';
        if (json?.data?.username) {
          tiktokAccountText.textContent = json.data.username;
        }
        if (json?.data?.isOnline) {
          bridgeStatusText.textContent = 'Đang hoạt động';
          bridgeStatusText.style.color = '#4ade80';
        }
      } else {
        crmStatusText.textContent = 'Lỗi HTTP ' + res.status;
        crmStatusText.style.color = '#f87171';
      }
    } catch (e) {
      crmStatusText.textContent = 'Chưa kết nối';
      crmStatusText.style.color = '#f87171';
    }
  }
});
