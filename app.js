import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// ⚠️ این دو رو از Supabase خودت کپی کن
const SUPABASE_URL = "https://jdtfjrfmepyyfsbfcupb.supabase.co";
const SUPABASE_KEY = "sb_publishable_vKPIt4qCAoVZ8wbRDZeFFA_Bk2_elVN";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------- گرفتن اسم کاربر (یادش می‌مونه) ----------
function getUserName() {
  let name = localStorage.getItem("userName");
  if (!name) {
    name = prompt("اسمت چیه؟") || "ناشناس";
    localStorage.setItem("userName", name);
  }
  return name;
}

const currentUser = getUserName();
document.getElementById("userName").value = currentUser;

// ---------- جستجو ----------
document.getElementById("searchInput").addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  render();
});

// ---------- فیلتر ----------
document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".filter-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    render();
  });
});

// ---------- رندر موضوعات ----------
let topicsCache = [];
let commentsCache = {};
let reactionsCache = {};
let checklistCache = {};
let highlightsCache = {};

let searchQuery = "";
let currentFilter = "all";

async function loadTopics() {
  const { data: topics, error } = await supabase
    .from("topics")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return console.error(error);
  topicsCache = topics || [];

  // comments
  const { data: comments } = await supabase
    .from("comments")
    .select("*")
    .order("created_at", { ascending: true });

  commentsCache = {};
  (comments || []).forEach((c) => {
    if (!commentsCache[c.topic_id]) commentsCache[c.topic_id] = [];
    commentsCache[c.topic_id].push(c);
  });
  Object.keys(commentsCache).forEach((tid) => {
    const all = commentsCache[tid];
    const roots = all.filter((c) => !c.parent_id);
    const children = all.filter((c) => c.parent_id);
    const sorted = [];
    roots.forEach((root) => {
      sorted.push(root);
      children
        .filter((c) => c.parent_id === root.id)
        .forEach((ch) => sorted.push(ch));
    });
    children.forEach((c) => {
      if (!sorted.find((s) => s.id === c.id)) sorted.push(c);
    });
    commentsCache[tid] = sorted;
  });

  const { data: reactions } = await supabase.from("reactions").select("*");
  reactionsCache = {};
  (reactions || []).forEach((r) => {
    if (!reactionsCache[r.topic_id]) reactionsCache[r.topic_id] = [];
    reactionsCache[r.topic_id].push(r);
  });

  // checklist
  const { data: checklist } = await supabase
    .from("checklist_items")
    .select("*")
    .order("created_at", { ascending: true });
  checklistCache = {};
  (checklist || []).forEach((item) => {
    if (!checklistCache[item.topic_id]) checklistCache[item.topic_id] = [];
    checklistCache[item.topic_id].push(item);
  });

  // highlights
  const { data: highlights } = await supabase.from("highlights").select("*");
  highlightsCache = {};
  (highlights || []).forEach((h) => {
    if (!highlightsCache[h.topic_id]) highlightsCache[h.topic_id] = [];
    highlightsCache[h.topic_id].push(h);
  });

  render();
}

// Reaction
function renderReactions(topicId, reactions) {
  const emojis = ["👍", "🔥", "🤔"];
  const myName = localStorage.getItem("userName") || currentUser;
  return `<div class="reactions">${emojis
    .map((emoji) => {
      const list = reactions.filter((r) => r.emoji === emoji);
      const mine = list.some((r) => r.user_name === myName);
      return `<button class="reaction-btn ${
        mine ? "active" : ""
      }" data-action="react" data-emoji="${emoji}">
        <span>${emoji}</span>${
        list.length > 0
          ? `<span class="reaction-count">${list.length}</span>`
          : ""
      }
      </button>`;
    })
    .join("")}</div>`;
}

// CheckList
function renderChecklist(topicId, items) {
  const total = items.length;
  const done = items.filter((i) => i.is_done).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  const progressBar =
    total > 0
      ? `<div class="checklist-progress">
         <div class="checklist-progress-bar" style="width:${percent}%"></div>
       </div>
       <div class="checklist-progress-text">${done} از ${total} انجام شده</div>`
      : "";

  const list = items
    .map(
      (item) => `
      <div class="checklist-item ${item.is_done ? "done" : ""}" data-item-id="${
        item.id
      }">
        <button class="checklist-check" data-action="toggle-check" title="${
          item.is_done ? "برگرد" : "تیک بزن"
        }">
          ${
            item.is_done
              ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>'
              : ""
          }
        </button>
        <span class="checklist-text">${escapeHtml(item.content)}</span>
        <button class="checklist-delete" data-action="delete-check" title="حذف">×</button>
      </div>`
    )
    .join("");

  return `
    <div class="checklist">
      ${total > 0 ? progressBar : ""}
      <div class="checklist-items">${list}</div>
      <div class="checklist-add">
        <input placeholder="زیرآیتم جدید..." data-check-input />
        <button data-action="add-check">+</button>
      </div>
    </div>
  `;
}

// HighLights
function renderHighlights(topicId, highlights) {
  if (!highlights || highlights.length === 0) return "";
  return `
    <div class="highlights">
      ${highlights
        .map(
          (h) => `
        <div class="highlight-item" data-highlight-id="${h.id}">
          <span class="highlight-text">"${escapeHtml(h.text_content)}"</span>
          <div class="highlight-meta">
            👤 ${escapeHtml(h.user_name || "ناشناس")}
            <button class="highlight-delete" data-action="delete-highlight" data-highlight-id="${
              h.id
            }">×</button>
          </div>
        </div>`
        )
        .join("")}
    </div>
  `;
}

function render() {
  const list = document.getElementById("topicsList");

  // فیلتر و جستجو
  const filtered = topicsCache.filter((t) => {
    // فیلتر وضعیت
    if (currentFilter === "pending" && t.status === "done") return false;
    if (currentFilter === "done" && t.status !== "done") return false;

    // جستجو
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const inTitle = (t.title || "").toLowerCase().includes(q);
      const inDesc = (t.description || "").toLowerCase().includes(q);
      const inComments = (commentsCache[t.id] || []).some((c) =>
        (c.content || "").toLowerCase().includes(q)
      );
      if (!inTitle && !inDesc && !inComments) return false;
    }
    return true;
  });

  // شمارنده
  const countEl = document.getElementById("resultCount");
  if (countEl) {
    countEl.textContent =
      filtered.length === topicsCache.length
        ? `${topicsCache.length} موضوع`
        : `${filtered.length} از ${topicsCache.length} موضوع`;
  }

  if (filtered.length === 0) {
    list.innerHTML =
      topicsCache.length === 0
        ? '<div class="card empty">هنوز موضوعی اضافه نشده</div>'
        : '<div class="card empty">چیزی با این جستجو/فیلتر پیدا نشد</div>';
    return;
  }

  list.innerHTML = filtered
    .map((t) => {
      const comments = commentsCache[t.id] || [];
      const isDone = t.status === "done";
      return `
      <div class="card topic-card ${isDone ? "done" : ""}" data-id="${t.id}">
        <div class="topic-header">
          <span class="topic-title ${isDone ? "done" : ""}">${escapeHtml(
        t.title
      )}</span>
          <div class="topic-actions">
            <button class="btn-icon link" data-action="copy-link" title="کپی لینک">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
              </svg>
            </button>
            <button class="btn-icon green" data-action="toggle" title="${
              isDone ? "برگرد" : "انجام شد"
            }">
              ${
                isDone
                  ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>'
                  : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>'
              }
            </button>
            <button class="btn-icon red" data-action="delete" title="حذف">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
        ${
          t.description
            ? `<div class="topic-desc">${escapeHtml(t.description)}</div>`
            : ""
        }
        <div class="topic-meta">👤 ${escapeHtml(
          t.created_by || "ناشناس"
        )} • 🕐 ${new Date(t.created_at).toLocaleString("fa-IR")}</div>

        ${renderReactions(t.id, reactionsCache[t.id] || [])}

        ${renderChecklist(t.id, checklistCache[t.id] || [])}

        ${renderHighlights(t.id, highlightsCache[t.id] || [])}

        ${comments
          .map((c) => {
            const isReply = !!c.parent_id;
            return `
            <div class="comment ${isReply ? "reply" : ""}" data-comment-id="${
              c.id
            }">
              ${isReply ? '<div class="reply-indicator">↳ پاسخ</div>' : ""}
              ${escapeHtml(c.content)}
              <div class="comment-meta">
                👤 ${escapeHtml(c.user_name || "ناشناس")} • ${new Date(
              c.created_at
            ).toLocaleString("fa-IR")}
                <button class="reply-btn" data-action="reply" data-comment-id="${
                  c.id
                }">پاسخ</button>
              </div>
              <div class="reply-form-container" data-reply-container="${
                c.id
              }" style="display:none">
                <input placeholder="پاسخ..." data-reply-input />
                <button data-action="send-reply" data-parent-id="${
                  c.id
                }">ارسال</button>
              </div>
            </div>
          `;
          })
          .join("")}


          <div class="comment-form">
            <input placeholder="کامنت بنویس..." data-comment-input />
            <button data-action="comment">ارسال</button>
          </div>
        </div>
      </div>
      `;
    })
    .join("");

  // هایلایت موضوع لینک‌شده
  const targetId = new URLSearchParams(location.search).get("topic");
  if (targetId) {
    const el = document.querySelector(`.topic-card[data-id="${targetId}"]`);
    if (el) {
      el.classList.add("highlighted");
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => el.classList.remove("highlighted"), 3500);
    }
  }
}
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- توست ----------
function showToast(msg) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove("show"), 2000);
}

// ---------- حضور ----------
async function updatePresence() {
  const name = localStorage.getItem("userName") || currentUser;
  if (!name) return;
  await supabase
    .from("presence")
    .upsert({ user_name: name, last_seen: new Date().toISOString() });
}

function renderPresence(rows) {
  const bar = document.getElementById("presenceBar");
  if (!bar) return;
  const now = Date.now();
  bar.innerHTML = rows
    .map((r) => {
      const diff = now - new Date(r.last_seen).getTime();
      const online = diff < 2 * 60 * 1000; // کمتر از ۲ دقیقه = آنلاین
      const label = online ? "آنلاین" : timeAgo(r.last_seen);
      return `<span class="presence-item"><span class="presence-dot ${
        online ? "online" : ""
      }"></span>${escapeHtml(r.user_name)} — ${label}</span>`;
    })
    .join("");
}

function timeAgo(iso) {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "همین الان";
  if (diff < 3600) return `${Math.floor(diff / 60)} دقیقه پیش`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ساعت پیش`;
  return `${Math.floor(diff / 86400)} روز پیش`;
}

async function loadPresence() {
  const { data } = await supabase.from("presence").select("*");
  if (data) renderPresence(data);
}

// ---------- اضافه کردن موضوع ----------
document.getElementById("addBtn").addEventListener("click", async () => {
  const title = document.getElementById("title").value.trim();
  const description = document.getElementById("description").value.trim();
  const userName =
    document.getElementById("userName").value.trim() || currentUser;

  if (!title) return alert("عنوان رو بنویس!");

  localStorage.setItem("userName", userName);

  const { error } = await supabase.from("topics").insert({
    title,
    description,
    created_by: userName,
  });

  if (error) return alert("خطا: " + error.message);

  document.getElementById("title").value = "";
  document.getElementById("description").value = "";
});

// ---------- دکمه‌های داخل کارت ----------
document.getElementById("topicsList").addEventListener("click", async (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  const card = e.target.closest(".topic-card");
  const id = card.dataset.id;
  const action = btn.dataset.action;

  // Reaction
  if (action === "react") {
    const emoji = btn.dataset.emoji;
    const myName = localStorage.getItem("userName") || currentUser;
    const existing = (reactionsCache[id] || []).find(
      (r) => r.emoji === emoji && r.user_name === myName
    );
    if (existing) {
      await supabase.from("reactions").delete().eq("id", existing.id);
    } else {
      await supabase
        .from("reactions")
        .insert({ topic_id: id, emoji, user_name: myName });
    }
    return;
  }

  // CheckList
  if (action === "toggle-check") {
    const itemId = btn.closest(".checklist-item").dataset.itemId;
    const item = (checklistCache[id] || []).find((i) => i.id === itemId);
    if (item) {
      await supabase
        .from("checklist_items")
        .update({ is_done: !item.is_done })
        .eq("id", itemId);
    }
    return;
  }

  if (action === "delete-check") {
    const itemId = btn.closest(".checklist-item").dataset.itemId;
    await supabase.from("checklist_items").delete().eq("id", itemId);
    return;
  }

  if (action === "add-check") {
    const input = card.querySelector("[data-check-input]");
    const content = input.value.trim();
    if (!content) return;
    await supabase.from("checklist_items").insert({ topic_id: id, content });
    input.value = "";
    return;
  }

  // Repley
  if (action === "reply") {
    const commentId = btn.dataset.commentId;
    const container = card.querySelector(
      `[data-reply-container="${commentId}"]`
    );
    if (container) {
      container.style.display =
        container.style.display === "none" ? "flex" : "none";
      if (container.style.display === "flex")
        container.querySelector("input").focus();
    }
    return;
  }

  if (action === "send-reply") {
    const parentId = btn.dataset.parentId;
    const container = card.querySelector(
      `[data-reply-container="${parentId}"]`
    );
    const input = container.querySelector("input");
    const content = input.value.trim();
    if (!content) return;
    const user_name = localStorage.getItem("userName") || "ناشناس";
    await supabase.from("comments").insert({
      topic_id: id,
      content,
      user_name,
      parent_id: parentId,
    });
    input.value = "";
    container.style.display = "none";
    return;
  }

  // HighLights
  if (action === "delete-highlight") {
    const hid = btn.dataset.highlightId;
    await supabase.from("highlights").delete().eq("id", hid);
    return;
  }

  // Link
  if (action === "copy-link") {
    const url = `${location.origin}${location.pathname}?topic=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("لینک کپی شد ✅");
    } catch {
      prompt("لینک رو کپی کن:", url);
    }
    return;
  }

  if (action === "toggle") {
    const topic = topicsCache.find((t) => t.id === id);
    const newStatus = topic.status === "done" ? "pending" : "done";
    await supabase.from("topics").update({ status: newStatus }).eq("id", id);
  }

  if (action === "delete") {
    if (!confirm("مطمئنی حذفش کنم؟")) return;
    await supabase.from("topics").delete().eq("id", id);
  }

  if (action === "comment") {
    const input = card.querySelector("[data-comment-input]");
    const content = input.value.trim();
    if (!content) return;
    const user_name = localStorage.getItem("userName") || "ناشناس";
    await supabase
      .from("comments")
      .insert({ topic_id: id, content, user_name });
    input.value = "";
  }
});

// ---------- Realtime ----------
function subscribeRealtime() {
  supabase
    .channel("all-changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "topics" },
      () => loadTopics()
    )

    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "comments" },
      () => loadTopics()
    )

    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "presence" },
      () => loadPresence()
    )

    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "checklist_items" },
      () => loadTopics()
    )

    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "highlights" },
      () => loadTopics()
    )
    .subscribe();
}

// ---------- شروع ----------
loadTopics();
subscribeRealtime();

loadPresence();
updatePresence();
setInterval(updatePresence, 60 * 1000);

// ---------- HighLight----------
document.addEventListener("mouseup", async (e) => {
  const selection = window.getSelection();
  const text = selection.toString().trim();

  // پاک کردن دکمه قبلی
  document.querySelectorAll(".highlight-popup").forEach((el) => el.remove());

  if (!text || text.length < 3) return;

  const range = selection.getRangeAt(0);
  const topicCard =
    range.commonAncestorContainer.parentElement?.closest(".topic-card");
  if (!topicCard) return;

  const topicId = topicCard.dataset.id;
  const rect = range.getBoundingClientRect();

  const popup = document.createElement("button");
  popup.className = "highlight-popup";
  popup.textContent = "🖍️ هایلایت کن";
  popup.style.position = "fixed";
  popup.style.top = `${rect.top - 45}px`;
  popup.style.left = `${rect.left + rect.width / 2}px`;
  popup.style.transform = "translateX(-50%)";
  popup.style.zIndex = "999";

  popup.addEventListener("click", async () => {
    const user_name = localStorage.getItem("userName") || "ناشناس";
    await supabase.from("highlights").insert({
      topic_id: topicId,
      text_content: text,
      user_name,
    });
    selection.removeAllRanges();
    popup.remove();
    showToast("هایلایت شد 🖍️");
  });

  document.body.appendChild(popup);

  // حذف دکمه با کلیک بیرون
  setTimeout(() => {
    document.addEventListener("click", function removePopup(ev) {
      if (!popup.contains(ev.target)) {
        popup.remove();
        document.removeEventListener("click", removePopup);
      }
    });
  }, 100);
});

// ---------- PrintPDF ----------
document.getElementById("printBtn").addEventListener("click", () => {
  // قبل از پرینت، فیلترها رو ریست کن تا همه موضوعات چاپ بشن
  document
    .querySelectorAll(".filter-btn")
    .forEach((b) => b.classList.remove("active"));
  document
    .querySelector('.filter-btn[data-filter="all"]')
    .classList.add("active");
  currentFilter = "all";
  searchQuery = "";
  document.getElementById("searchInput").value = "";
  render();

  // کمی صبر کن تا رندر تموم بشه، بعد پرینت
  setTimeout(() => {
    window.print();
  }, 300);
});
