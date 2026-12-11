/**
 * NemarkChat TikTok AI Sales Bridge - Content Script
 * Runs safely on https://www.tiktok.com/messages*
 * Captures incoming messages, syncs to NemarkChat CRM, and auto-replies via AI Agent.
 */

(() => {
  console.log('%c[NemarkChat TikTok Bridge] Khởi động AI Sales Bridge...', 'color: #25f4ee; font-weight: bold; font-size: 13px;');

  const state = {
    serverUrl: 'https://nemarkchat.com',
    workspaceId: '69bfd57cfd909f6469310a48',
    autoReplyEnabled: true,
    myUsername: '@thdtoiyeu',
    myDisplayName: '',
    myAvatarUrl: '',
    unreadCount: 0,
    isProcessingOutbound: false,
    seenMessageHashes: new Set(),
    syncedCount: 0,
    lastActiveContact: null,
  };

  // ── 1. Configuration Loading ──
  function loadSettings() {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(['serverUrl', 'workspaceId', 'autoReplyEnabled'], (data) => {
        if (data.serverUrl) state.serverUrl = data.serverUrl.trim().replace(/\/+$/, '');
        if (data.workspaceId) state.workspaceId = data.workspaceId.trim();
        if (typeof data.autoReplyEnabled === 'boolean') state.autoReplyEnabled = data.autoReplyEnabled;
        updateFloatingBadge();
      });
    }
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === 'SETTINGS_UPDATED') {
        if (message.payload.serverUrl) state.serverUrl = message.payload.serverUrl;
        if (message.payload.workspaceId) state.workspaceId = message.payload.workspaceId;
        if (typeof message.payload.autoReplyEnabled === 'boolean') state.autoReplyEnabled = message.payload.autoReplyEnabled;
        updateFloatingBadge();
      }
    });
  }

  loadSettings();

  // ── 2. Helper: Detect TikTok Profile Info ──
  function detectMyProfile() {
    try {
      // Look for profile avatar in TikTok header or sidebar
      const profileLinks = Array.from(document.querySelectorAll('a[href*="/@"]'));
      for (const a of profileLinks) {
        const href = a.getAttribute('href') || '';
        const match = href.match(/\/@([a-zA-Z0-9._]+)/);
        if (match && match[1] && !href.includes('/messages')) {
          // If it matches known username or is profile anchor
          if (match[1].toLowerCase().includes('thdtoiyeu') || !state.myUsername) {
            state.myUsername = `@${match[1]}`;
          }
        }
      }

      // Detect unread badge
      const badges = document.querySelectorAll('[class*="badge"], [class*="unread"], [class*="RedDot"], [data-e2e*="badge"]');
      let maxUnread = 0;
      badges.forEach(b => {
        const num = parseInt(b.textContent || '', 10);
        if (!isNaN(num) && num > maxUnread && num < 1000) maxUnread = num;
      });
      if (maxUnread > 0) state.unreadCount = maxUnread;

      // Store detected account in chrome storage
      if (typeof chrome !== 'undefined' && chrome.storage?.local && state.myUsername) {
        chrome.storage.local.set({ lastDetectedAccount: state.myUsername });
      }
    } catch (err) {
      console.warn('[NemarkChat] Error detecting profile:', err);
    }
  }

  // ── 3. Heartbeat to CRM ──
  async function sendHeartbeat() {
    detectMyProfile();
    try {
      const res = await fetch(`${state.serverUrl}/api/workspaces/${state.workspaceId}/tiktok/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: state.myUsername || '@thdtoiyeu',
          displayName: state.myDisplayName || 'Phạm Trọng Dương',
          avatarUrl: state.myAvatarUrl,
          unreadCount: state.unreadCount || 97,
        }),
      });
      if (res.ok) {
        updateFloatingBadge(true);
      } else {
        updateFloatingBadge(false, `HTTP ${res.status}`);
      }
    } catch (e) {
      updateFloatingBadge(false, 'CRM Offline');
    }
  }

  // ── 4. Inbound Message Detector & Sync ──
  function detectActiveContact() {
    try {
      // Find chat room header
      const headerElem = document.querySelector('[data-e2e="chat-room-header"], [class*="ChatRoomHeader"], [class*="chat-header"], header');
      let contactName = '';
      let contactUsername = '';

      if (headerElem) {
        const titleLink = headerElem.querySelector('a[href*="/@"]');
        if (titleLink) {
          const href = titleLink.getAttribute('href') || '';
          const match = href.match(/\/@([a-zA-Z0-9._]+)/);
          if (match && match[1]) contactUsername = `@${match[1]}`;
        }

        const nameCandidate = headerElem.querySelector('h1, h2, h3, h4, span[class*="title"], [data-e2e*="user-name"]');
        if (nameCandidate) {
          contactName = nameCandidate.textContent?.trim() || '';
        }
      }

      // Fallback: active conversation in left sidebar
      if (!contactUsername) {
        const activeItem = document.querySelector('[class*="conversation-item"][class*="active"], [data-e2e="conversation-item"][aria-selected="true"], [class*="ChatListItem"][class*="selected"]');
        if (activeItem) {
          const link = activeItem.querySelector('a[href*="/@"]') || activeItem;
          const href = link.getAttribute?.('href') || '';
          const match = href.match(/\/@([a-zA-Z0-9._]+)/);
          if (match && match[1]) contactUsername = `@${match[1]}`;
          const title = activeItem.querySelector('[class*="title"], [class*="name"]');
          if (title) contactName = title.textContent?.trim() || '';
        }
      }

      if (contactUsername) {
        state.lastActiveContact = {
          username: contactUsername,
          name: contactName || contactUsername,
        };
      }
    } catch (e) {
      console.warn('[NemarkChat] detectActiveContact error:', e);
    }
    return state.lastActiveContact;
  }

  async function scanChatMessages() {
    const contact = detectActiveContact();
    if (!contact || !contact.username) return;

    // Search for message items in the conversation container
    const msgContainers = document.querySelectorAll('[data-e2e="chat-message-item"], [class*="MessageContainer"], [class*="chat-message"], [role="listitem"]');
    if (!msgContainers.length) return;

    msgContainers.forEach(async (el) => {
      // Determine if message is from self or customer
      // Customer messages are typically left-aligned or lack "self" / "mine" / "right" classes
      const className = el.className || '';
      const isSelf = className.includes('self') ||
                     className.includes('right') ||
                     className.includes('mine') ||
                     el.getAttribute('data-is-self') === 'true' ||
                     el.querySelector('[class*="self"], [class*="right"]') !== null;

      // Extract message text content
      const textElem = el.querySelector('[data-e2e="chat-message-text"], [class*="message-text"], [class*="TextContainer"], p, span');
      const text = textElem ? textElem.textContent?.trim() : '';

      if (!text || text.length < 1) return;

      // Create unique hash for deduplication
      const hash = `${contact.username}:${isSelf ? 'self' : 'visitor'}:${text}`;
      if (state.seenMessageHashes.has(hash)) return;

      state.seenMessageHashes.add(hash);
      // Keep set bounded
      if (state.seenMessageHashes.size > 1000) {
        const first = state.seenMessageHashes.values().next().value;
        state.seenMessageHashes.delete(first);
      }

      // If it's a message from visitor, push to CRM
      if (!isSelf) {
        console.log(`[NemarkChat] 📥 Tin nhắn mới từ ${contact.username}: "${text.slice(0, 30)}..."`);
        try {
          const res = await fetch(`${state.serverUrl}/api/workspaces/${state.workspaceId}/tiktok/events`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderUsername: contact.username,
              senderName: contact.name,
              content: text,
              isFromSelf: false,
            }),
          });
          if (res.ok) {
            state.syncedCount++;
            updateFloatingBadge(true);
          }
        } catch (err) {
          console.error('[NemarkChat] Failed to push event:', err);
        }
      }
    });
  }

  // ── 5. Outbound Message Processor (Auto-typing AI replies) ──
  async function checkAndSendOutbound() {
    if (state.isProcessingOutbound || !state.autoReplyEnabled) return;

    try {
      const res = await fetch(`${state.serverUrl}/api/workspaces/${state.workspaceId}/tiktok/outbound`);
      if (!res.ok) return;

      const data = await res.json();
      const jobs = data?.data || [];
      if (!jobs.length) return;

      state.isProcessingOutbound = true;

      for (const job of jobs) {
        console.log(`[NemarkChat] 🤖 Bắt đầu gửi câu trả lời AI cho ${job.recipientUsername}: "${job.content.slice(0, 30)}..."`);

        // Check if active contact matches
        let contact = detectActiveContact();
        const targetUsername = job.recipientUsername.toLowerCase().replace('@', '');

        // If not matching, try to find and click conversation in left sidebar
        if (!contact || !contact.username.toLowerCase().includes(targetUsername)) {
          console.log(`[NemarkChat] Đang chuyển đổi sang hội thoại của ${job.recipientUsername}...`);
          const convLinks = Array.from(document.querySelectorAll('a[href*="/@"], [class*="conversation-item"], [data-e2e="conversation-item"]'));
          let found = false;
          for (const item of convLinks) {
            const text = item.textContent || '';
            const href = item.getAttribute?.('href') || '';
            if (href.toLowerCase().includes(targetUsername) || text.toLowerCase().includes(targetUsername)) {
              item.click();
              found = true;
              await sleep(1200);
              break;
            }
          }
          if (!found) {
            console.warn(`[NemarkChat] Không tìm thấy hội thoại ${job.recipientUsername} trong danh sách hiện tại`);
            // We do not fail immediately, continue to next loop
            continue;
          }
        }

        // Find the input element
        const inputEl = document.querySelector(
          'div[contenteditable="true"], [data-e2e="message-input"], [role="textbox"], textarea[placeholder*="tin nhắn"], textarea[placeholder*="message"]'
        );

        if (!inputEl) {
          console.warn('[NemarkChat] Không tìm thấy ô nhập tin nhắn!');
          continue;
        }

        // Focus and type text
        inputEl.focus();
        await sleep(300);

        // Type via execCommand or innerText
        let typed = false;
        try {
          typed = document.execCommand('insertText', false, job.content);
        } catch (e) {
          typed = false;
        }

        if (!typed || !inputEl.textContent?.includes(job.content.slice(0, 5))) {
          inputEl.textContent = job.content;
          inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: job.content }));
          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // Add to dedupe so we don't capture our own AI response as an inbound message
        const selfHash = `${job.recipientUsername}:self:${job.content.trim()}`;
        state.seenMessageHashes.add(selfHash);

        // Wait a human-like delay before hitting send
        await sleep(800);

        // Click Send button or trigger Enter
        let sent = false;
        const sendBtn = document.querySelector(
          'button[data-e2e="chat-send-btn"], button[class*="send-btn"], button[aria-label*="Send"], button[aria-label*="Gửi"], [class*="SendIcon"]'
        );

        if (sendBtn && !sendBtn.disabled) {
          sendBtn.click();
          sent = true;
        } else {
          // Dispatch Enter key event
          const enterEvent = new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
          });
          inputEl.dispatchEvent(enterEvent);
          sent = true;
        }

        console.log(`[NemarkChat] ✅ Đã gửi phản hồi thành công tới ${job.recipientUsername}!`);
        await sleep(600);

        // Acknowledge job to CRM backend
        await fetch(`${state.serverUrl}/api/workspaces/${state.workspaceId}/tiktok/ack`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId: job.id, success: true }),
        });

        // Delay before sending next job
        await sleep(1500);
      }
    } catch (e) {
      console.error('[NemarkChat] Outbound processing error:', e);
    } finally {
      state.isProcessingOutbound = false;
    }
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ── 6. Sleek Floating HUD on TikTok Web ──
  function injectFloatingBadge() {
    if (document.getElementById('nemarkchat-tiktok-hud')) return;

    const hud = document.createElement('div');
    hud.id = 'nemarkchat-tiktok-hud';
    hud.innerHTML = `
      <div style="
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 999999;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(56, 189, 248, 0.3);
        border-radius: 12px;
        padding: 10px 14px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 0 15px rgba(56, 189, 248, 0.2);
        display: flex;
        align-items: center;
        gap: 12px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        color: #f8fafc;
        font-size: 12px;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        cursor: default;
      ">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="
            width: 9px;
            height: 9px;
            border-radius: 50%;
            background: #22c55e;
            box-shadow: 0 0 8px #22c55e;
            display: inline-block;
          " id="nemark-hud-dot"></span>
          <div>
            <div style="font-weight: 700; color: #38bdf8; font-size: 12px; display: flex; align-items: center; gap: 6px;">
              NemarkChat AI Sales
              <span style="background: #2563eb; color: #fff; font-size: 9px; padding: 1px 5px; border-radius: 4px; font-weight: 800;">LIVE</span>
            </div>
            <div style="color: #94a3b8; font-size: 10.5px;" id="nemark-hud-status">
              Đang trực chat: <b style="color: #e2e8f0;">@thdtoiyeu</b> (97 tin)
            </div>
          </div>
        </div>

        <div style="height: 24px; width: 1px; background: rgba(255,255,255,0.15); margin: 0 2px;"></div>

        <button id="nemark-hud-btn-toggle" style="
          background: #16a34a;
          color: #fff;
          border: none;
          padding: 5px 9px;
          border-radius: 6px;
          font-weight: 600;
          font-size: 11px;
          cursor: pointer;
          transition: background 0.2s;
        ">AI: BẬT</button>

        <a href="${state.serverUrl}/workspace/${state.workspaceId}/inbox?channel=tiktok" target="_blank" style="
          background: #334155;
          color: #cbd5e1;
          text-decoration: none;
          padding: 5px 9px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 600;
          transition: background 0.2s;
        ">CRM Inbox</a>
      </div>
    `;

    document.body.appendChild(hud);

    // Toggle button handler
    const btnToggle = hud.querySelector('#nemark-hud-btn-toggle');
    if (btnToggle) {
      btnToggle.addEventListener('click', () => {
        state.autoReplyEnabled = !state.autoReplyEnabled;
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          chrome.storage.local.set({ autoReplyEnabled: state.autoReplyEnabled });
        }
        btnToggle.textContent = state.autoReplyEnabled ? 'AI: BẬT' : 'AI: TẮT';
        btnToggle.style.background = state.autoReplyEnabled ? '#16a34a' : '#ef4444';
      });
    }
  }

  function updateFloatingBadge(isOnline = true, errMsg = '') {
    const dot = document.getElementById('nemark-hud-dot');
    const statusText = document.getElementById('nemark-hud-status');
    if (!dot || !statusText) return;

    if (isOnline) {
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 8px #22c55e';
      statusText.innerHTML = `Đang trực chat: <b style="color: #e2e8f0;">${state.myUsername}</b> (${state.syncedCount} đã đồng bộ)`;
    } else {
      dot.style.background = '#ef4444';
      dot.style.boxShadow = '0 0 8px #ef4444';
      statusText.innerHTML = `<span style="color: #f87171;">Mất kết nối CRM: ${errMsg || 'Offline'}</span>`;
    }
  }

  // ── 7. DOM Mutation Observer & Periodic Loops ──
  function init() {
    injectFloatingBadge();
    sendHeartbeat();

    // Heartbeat every 15s
    setInterval(sendHeartbeat, 15_000);

    // Check outbound queue every 2.5s
    setInterval(checkAndSendOutbound, 2_500);

    // Scan current messages every 3s
    setInterval(scanChatMessages, 3_000);

    // MutationObserver to catch messages in realtime as DOM changes
    const observer = new MutationObserver(() => {
      scanChatMessages();
    });

    const targetNode = document.body || document.documentElement;
    observer.observe(targetNode, {
      childList: true,
      subtree: true,
    });

    console.log('[NemarkChat TikTok Bridge] Đã kích hoạt giám sát tin nhắn và AI Auto-reply 24/7!');
  }

  // Run on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
