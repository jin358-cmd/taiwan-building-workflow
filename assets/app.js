const KEY_GATES = "nbw-gates-v1";
const KEY_X = "nbw-conflicts-v1";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

function loadJSON(path) {
  return fetch(path).then((r) => {
    if (!r.ok) throw new Error(path);
    return r.json();
  });
}

function loadCSV(path) {
  return fetch(path)
    .then((r) => r.text())
    .then((text) => {
      const lines = text.trim().split(/\r?\n/);
      const headers = lines[0].split(",");
      return lines.slice(1).map((line) => {
        const cols = line.split(",");
        const row = {};
        headers.forEach((h, i) => {
          row[h] = cols[i] ?? "";
        });
        return row;
      });
    });
}

function getGates() {
  try {
    return JSON.parse(localStorage.getItem(KEY_GATES) || "{}");
  } catch {
    return {};
  }
}
function setGates(map) {
  localStorage.setItem(KEY_GATES, JSON.stringify(map));
}
function getConflicts() {
  try {
    return JSON.parse(localStorage.getItem(KEY_X) || "{}");
  } catch {
    return {};
  }
}
function setConflicts(map) {
  localStorage.setItem(KEY_X, JSON.stringify(map));
}

function cycle(state) {
  if (state === "doing") return "done";
  if (state === "done") return "pending";
  return "doing";
}

function stateLabel(state) {
  if (state === "doing") return "進行中";
  if (state === "done") return "完成";
  return "待開始";
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function table(headers, rows) {
  const th = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`
    )
    .join("");
  return `<div style="overflow-x:auto"><table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function nextGate(gates, phases) {
  for (const phase of phases) {
    for (const item of phase.items) {
      const st = gates[item.id] || "pending";
      if (st !== "done") {
        return `${item.id} ${item.name} · ${phase.name}（${stateLabel(st)}）`;
      }
    }
  }
  return "全部關卡已完成";
}

function renderOverview(workflow) {
  const nodes = [
    ["土地調查試算", "確認分區、容積、權利與財務"],
    ["簽約過戶", "開發權確定，基地可進設計"],
    ["委任建築＋室內", "必須同一時間委任，不可等建照"],
    ["基本設計同步", "平面、淨高、管井、開口一次定案"],
    ["都審／雜項（視基地）", "都設、擋土開挖、水保時程另計"],
    ["送照前衝突檢討", "I5 強制關卡，未過不得送件"],
    ["建照核發", "承造、監造、鄰房鑑定後才開挖"],
    ["工班綜合協調", "圖說版次凍結、進場順序"],
    ["基礎與結構", "預留孔、降板、預埋一次做對"],
    ["裝修／使照／點交", "消防會勘、缺點表、使用執照"],
  ];
  return `
    <h2>關鍵路徑</h2>
    <div class="callout warn">
      <b>室內必須與建築同步委任</b>
      不可等建照核發後才找室內設計師。格局、淨高、管井、降板、開口若在送照後才改，幾乎都要變更設計。
    </div>
    <div class="flow">
      ${nodes
        .map(
          ([t, d], i) => `
        <div class="node ${i === 2 || i === 5 ? "hot" : ""}">
          <em>${String(i + 1).padStart(2, "0")}</em>
          <div><b>${escapeHtml(t)}</b><div class="meta">${escapeHtml(d)}</div></div>
        </div>`
        )
        .join("")}
    </div>
    <h2>四階段關卡</h2>
    ${table(
      ["階段", "主責", "典型工期", "通過關卡"],
      workflow.phases.map((p) => [
        escapeHtml(p.name),
        escapeHtml(p.owner),
        `${p.durationMonths[0]}–${p.durationMonths[1]} 月`,
        escapeHtml(p.gate),
      ])
    )}
  `;
}

function renderPhase(phase) {
  const steps = phase.steps || [];
  const checks = phase.checkpoints || [];
  const meetings = phase.meetings || [];
  let html = `<h2>${escapeHtml(phase.name)}</h2>
    <p>主責：${escapeHtml(phase.owner)} · 典型 ${phase.durationMonths[0]}–${phase.durationMonths[1]} 月 · 關卡：${escapeHtml(phase.gate)}</p>`;
  if (steps.length) {
    html += table(
      ["編號", "工作", "負責", "產出", "主要風險"],
      steps.map((s) => [
        s.id,
        escapeHtml(s.name),
        escapeHtml(s.owner),
        escapeHtml(s.output),
        escapeHtml(s.risk),
      ])
    );
  }
  if (checks.length) {
    html += table(
      ["關卡", "階段", "時機", "必檢項目"],
      checks.map((c) => [
        c.id,
        escapeHtml(c.stage),
        escapeHtml(c.timing),
        escapeHtml(c.items.join("、")),
      ])
    );
  }
  if (meetings.length) {
    html += `<p>固定會議詳見「專案執行 → 會議議程」。</p>`;
    html += table(
      ["會議", "時機", "出席"],
      meetings.map((m) => [
        escapeHtml(m.name),
        escapeHtml(m.when),
        escapeHtml(m.attendees.join("、")),
      ])
    );
  }
  return html;
}

function renderExecute(gateData, conflictData, meetingData) {
  const gates = getGates();
  const xs = getConflicts();
  const pass = conflictData.items.filter((i) => xs[i.id]).length;
  return `
    <h2>專案執行</h2>
    <p>${escapeHtml(gateData.instruction)} 點選關卡循環：待開始 → 進行中 → 完成。狀態存在此瀏覽器。</p>
    <div class="toolbar">
      <button class="ghost" data-exec="gates">關卡進度</button>
      <button class="ghost" data-exec="conflicts">衝突檢討</button>
      <button class="ghost" data-exec="meetings">會議議程</button>
      <button class="ghost" id="reset-gates">重置關卡</button>
    </div>
    <div id="exec-gates">
      ${gateData.phases
        .map((phase) => {
          const done = phase.items.filter((i) => gates[i.id] === "done").length;
          return `
            <h3>${escapeHtml(phase.name)} <span class="tag">${done}/${phase.items.length}</span></h3>
            <p class="meta">關卡：${escapeHtml(phase.gate)}</p>
            <ul class="checks">
              ${phase.items
                .map((item) => {
                  const st = gates[item.id] || "pending";
                  return `<li class="${st}" data-gate="${item.id}">
                    <span class="id">${item.id}</span>
                    <div><div class="name">${escapeHtml(item.name)}</div><div class="meta">${stateLabel(st)}</div></div>
                  </li>`;
                })
                .join("")}
            </ul>`;
        })
        .join("")}
    </div>
    <div id="exec-conflicts" hidden>
      <div class="callout ${pass === conflictData.items.length ? "ok" : "warn"}">
        <b>${escapeHtml(conflictData.title)}</b>
        ${escapeHtml(conflictData.rule)} 目前通過 ${pass} / ${conflictData.items.length}。
      </div>
      <ul class="checks">
        ${conflictData.items
          .map((item) => {
            const on = Boolean(xs[item.id]);
            return `<li class="${on ? "done" : ""}" data-x="${item.id}">
              <span class="id">${item.id}</span>
              <div>
                <div class="name">${escapeHtml(item.item)}</div>
                <div class="meta">時機：${escapeHtml(item.when)} · 會簽：${escapeHtml(item.owners)} · 若失敗：${escapeHtml(item.fail)}</div>
              </div>
            </li>`;
          })
          .join("")}
      </ul>
    </div>
    <div id="exec-meetings" hidden>
      <div class="meeting-nav">
        ${meetingData.meetings
          .map(
            (m, i) =>
              `<button data-meeting="${m.id}" class="${i === 0 ? "on" : ""}">${m.id} ${escapeHtml(m.name)}</button>`
          )
          .join("")}
      </div>
      <div id="meeting-body"></div>
    </div>
  `;
}

function renderMeeting(m) {
  return `
    <p>時機：${escapeHtml(m.when)} · 出席：${escapeHtml(m.attendees.join("、"))}</p>
    <h3>議程</h3>
    <ol class="ol">${m.agenda.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ol>
    <p>產出：${escapeHtml(m.outputs.join("、"))}</p>
  `;
}

function renderVendors(data) {
  const months = 24;
  const rows = data.vendors
    .map((v) => {
      const start = v.months[0];
      const end = v.months[1];
      const left = ((start - 1) / months) * 100;
      const width = ((end - start + 1) / months) * 100;
      const opt = v.optional ? '<span class="tag">視基地</span>' : "";
      const need = v.interior ? '<span class="tag need">室內會簽</span>' : "";
      return `
        <article class="vendor${v.optional ? " opt" : ""}" id="${v.id}">
          <div class="seq">${String(v.seq).padStart(2, "0")}</div>
          <div>
            <h3 class="who">${escapeHtml(v.name)} ${opt} ${need}</h3>
            <p class="when">${escapeHtml(v.stage)} · ${escapeHtml(v.when)} · 第 ${start}–${end} 月</p>
            <div class="vbar" title="第 ${start}–${end} 月"><span style="left:${left}%;width:${width}%"></span></div>
            <div class="bits">
              <div><b>工作範圍</b>　${escapeHtml(v.scope.join("、"))}</div>
              <div><b>交接對象</b>　${escapeHtml(v.handoff.join("、"))}</div>
            </div>
          </div>
        </article>`;
    })
    .join("");
  return `
    <h2>${escapeHtml(data.title)}</h2>
    <p>${escapeHtml(data.note)}</p>
    <p>共 ${data.vendors.length} 家，由土地開發編到點交。標示「視基地」者非每案必發包。</p>
    <div class="vlist">${rows}</div>
  `;
}

function renderTrades(groups) {
  return `
    <h2>各工班工種廠商施工討論</h2>
    <p>每個工種進場前開一次介面會議。標示「室內會簽」者，室內設計師必須出席。</p>
    ${groups
      .map(
        (g) => `
      <h3>${escapeHtml(g.group)}</h3>
      ${table(
        ["工種", "進場時機", "討論重點", "介面工種", "室內會簽"],
        g.trades.map((t) => [
          escapeHtml(t.name),
          escapeHtml(t.enter),
          escapeHtml(t.discuss.join("、")),
          escapeHtml(t.interfaces.join("、")),
          t.interior ? '<span class="tag need">需要</span>' : "否",
        ])
      )}
    `
      )
      .join("")}
  `;
}

function renderSchedule(rows) {
  const months = 24;
  const phaseClass = (p) => {
    if (p.includes("土地")) return "";
    if (p.includes("室內")) return "interior";
    if (p.includes("建築師") || p.includes("送建照")) return "permit";
    return "build";
  };
  const body = rows
    .map((r) => {
      const start = Number(r["起始月"]);
      const end = Number(r["結束月"]);
      const left = ((start - 1) / months) * 100;
      const width = ((end - start + 1) / months) * 100;
      return `<tr>
        <td>${escapeHtml(r["工作包"])}</td>
        <td>${escapeHtml(r["階段"])}</td>
        <td>${start}–${end}</td>
        <td>${escapeHtml(r["工期月"])}</td>
        <td><div class="gantt-bar ${phaseClass(r["階段"])}"><span style="left:${left}%;width:${width}%"></span></div></td>
      </tr>`;
    })
    .join("");
  return `
    <h2>施工期程表（基準 24 個月）</h2>
    <p>土地確定後起算。透天 RC 4–5 層典型值；小集合住宅結構與使照段再加 6–12 個月。</p>
    <div class="gantt">
      <table class="gantt-table">
        <thead><tr><th>工作包</th><th>階段</th><th>月</th><th>工期</th><th>第 1–24 月</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
  `;
}

function showTab(id) {
  $$(".panel").forEach((p) => p.classList.toggle("active", p.id === id));
  $$("nav.tabs button").forEach((b) => {
    if (b.dataset.tab === id) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  history.replaceState(null, "", `#${id}`);
}

function showExec(which) {
  $("#exec-gates").hidden = which !== "gates";
  $("#exec-conflicts").hidden = which !== "conflicts";
  $("#exec-meetings").hidden = which !== "meetings";
  $$("[data-exec]").forEach((b) => {
    b.style.background = b.dataset.exec === which ? "var(--ink)" : "transparent";
    b.style.color = b.dataset.exec === which ? "var(--paper)" : "";
  });
}

function refreshStats(gateData, conflictData) {
  const gates = getGates();
  const xs = getConflicts();
  const all = gateData.phases.flatMap((p) => p.items);
  const done = all.filter((i) => gates[i.id] === "done").length;
  const pass = conflictData.items.filter((i) => xs[i.id]).length;
  $("#stat-done").textContent = `${done}/${all.length}`;
  $("#stat-conflict").textContent = `${pass}/${conflictData.items.length}`;
  $("#next-label").textContent = nextGate(gates, gateData.phases);
}

async function main() {
  const [workflow, gates, conflicts, meetings, trades, schedule, vendors] = await Promise.all([
    loadJSON("data/workflow.json"),
    loadJSON("data/關卡清單.json"),
    loadJSON("data/衝突檢討表.json"),
    loadJSON("data/會議議程.json"),
    loadJSON("data/工種廠商.json"),
    loadCSV("data/施工期程表.csv"),
    loadJSON("data/協作廠商.json"),
  ]);

  $("#overview").innerHTML = renderOverview(workflow);
  $("#vendors").innerHTML = renderVendors(vendors);
  $("#land").innerHTML = renderPhase(workflow.phases.find((p) => p.id === "land"));
  $("#architect").innerHTML = renderPhase(workflow.phases.find((p) => p.id === "architect"));
  $("#interior").innerHTML = renderPhase(workflow.phases.find((p) => p.id === "interior"));
  $("#trades").innerHTML =
    renderPhase(workflow.phases.find((p) => p.id === "trades")) + renderTrades(trades);
  $("#schedule").innerHTML = renderSchedule(schedule);
  $("#execute").innerHTML = renderExecute(gates, conflicts, meetings);
  $("#meeting-body").innerHTML = renderMeeting(meetings.meetings[0]);
  refreshStats(gates, conflicts);
  showExec("gates");

  document.body.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]");
    if (tab) showTab(tab.dataset.tab);

    const exec = e.target.closest("[data-exec]");
    if (exec) showExec(exec.dataset.exec);

    const gate = e.target.closest("[data-gate]");
    if (gate) {
      const map = getGates();
      map[gate.dataset.gate] = cycle(map[gate.dataset.gate]);
      setGates(map);
      $("#execute").innerHTML = renderExecute(gates, conflicts, meetings);
      showExec("gates");
      refreshStats(gates, conflicts);
    }

    const x = e.target.closest("[data-x]");
    if (x) {
      const map = getConflicts();
      map[x.dataset.x] = !map[x.dataset.x];
      setConflicts(map);
      $("#execute").innerHTML = renderExecute(gates, conflicts, meetings);
      showExec("conflicts");
      refreshStats(gates, conflicts);
    }

    if (e.target.id === "reset-gates") {
      setGates({});
      $("#execute").innerHTML = renderExecute(gates, conflicts, meetings);
      showExec("gates");
      refreshStats(gates, conflicts);
    }

    const meetBtn = e.target.closest("[data-meeting]");
    if (meetBtn) {
      $$("[data-meeting]").forEach((b) => b.classList.toggle("on", b === meetBtn));
      const m = meetings.meetings.find((x) => x.id === meetBtn.dataset.meeting);
      $("#meeting-body").innerHTML = renderMeeting(m);
    }
  });

  const hash = location.hash.replace("#", "");
  if (["overview", "vendors", "execute", "land", "architect", "interior", "trades", "schedule"].includes(hash)) {
    showTab(hash);
  }
}

main().catch((err) => {
  $("#next-label").textContent = "資料讀取失敗：" + err.message;
});
