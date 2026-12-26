/* Müll-Karte für Home Assistant – Tonnen nebeneinander, mit Terminsuche und ICS-Upload */
(() => {
  const VERSION = "1.5.1";
  const DAYS_AHEAD = 400;

  const DEFAULT_BINS = [
    { name: "Restmüll", keywords: "restmüll, restabfall, hausmüll, graue tonne, schwarze tonne", color: "#565d64", lid: "#33393e", badge: "mdi:trash-can" },
    { name: "Bio", keywords: "bio, grüngut, braune tonne", color: "#85593a", lid: "#66422a", badge: "mdi:leaf" },
    { name: "Papier", keywords: "papier, pappe, blaue tonne", color: "#2f74c0", lid: "#235a97", badge: "mdi:newspaper-variant" },
    { name: "Gelbe Tonne", keywords: "gelb, wertstoff, leichtverpackung, lvp", color: "#f5c518", lid: "#dca900", badge: "mdi:recycle" },
  ];
  const SHAPES = { tonne: "Tonne", icon: "Eigenes Icon (mdi:…)" };
  const BADGES = { "": "Keins", "mdi:trash-can": "Müll", "mdi:leaf": "Blatt", "mdi:newspaper-variant": "Papier", "mdi:recycle": "Recycling", "mdi:bottle-wine": "Glas", "mdi:pine-tree": "Tannenbaum", "mdi:sofa": "Sperrmüll" };

  // ---------- Hilfen ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const safeColor = (c, fallback) => (/^#[0-9a-f]{3,8}$/i.test(c || "") ? c : fallback);
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const daysUntil = (s) => Math.round((fromIso(s) - fromIso(today())) / 864e5);
  const shortDate = (s) => { const d = fromIso(s); return `${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`; };
  const longDate = (s) => { const d = fromIso(s); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
  const relative = (n) => (n === 0 ? "Heute" : n === 1 ? "Morgen" : `in ${n} Tagen`);

  const sizeOf = (c) => Math.min(200, Math.max(50, Number(c.size) || 100));

  const words = (bin) => {
    const list = String(bin.keywords || "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
    return list.length ? list : [String(bin.name || "").trim().toLowerCase()].filter(Boolean);
  };
  const matches = (bin, title) => { const t = String(title || "").toLowerCase(); return words(bin).some((w) => t.includes(w)); };

  const fetchEvents = async (hass, entity) => {
    const start = fromIso(today()); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + DAYS_AHEAD);
    const raw = await hass.callApi("GET", `calendars/${entity}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);
    return raw
      .map((e) => ({ title: e.summary || "", date: e.start.date || iso(new Date(e.start.dateTime)), uid: e.uid, recurring: !!(e.rrule || e.recurrence_id) }))
      .filter((e) => e.date >= today())
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  // ---------- ICS lesen ----------
  const decode = (buf) => {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch { return new TextDecoder("windows-1252").decode(buf); }
  };
  const icsDate = (v) => {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v.trim());
    if (!m) return null;
    if (m[7]) return iso(new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])));
    return `${m[1]}-${m[2]}-${m[3]}`;
  };
  // Liefert die Termine einer Wiederholung oder null, wenn die Regel nicht unterstützt wird.
  const expand = (start, rule) => {
    const r = Object.fromEntries(rule.toUpperCase().split(";").filter(Boolean).map((p) => p.split("=")));
    const known = ["FREQ", "INTERVAL", "COUNT", "UNTIL", "WKST", "BYDAY"];
    if (Object.keys(r).some((k) => !known.includes(k))) return null;
    if (r.BYDAY && r.FREQ !== "WEEKLY") return null;
    const step = Math.max(1, parseInt(r.INTERVAL || "1", 10));
    const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
    const horizon = addDays(today(), DAYS_AHEAD);
    const until = r.UNTIL ? icsDate(r.UNTIL) : null;
    const last = until && until < horizon ? until : horizon;
    const out = [];
    const push = (d) => { if (d >= start && d <= last && out.length < count) out.push(d); };
    if (r.FREQ === "DAILY") {
      for (let d = start; d <= last && out.length < count; d = addDays(d, step)) push(d);
    } else if (r.FREQ === "WEEKLY") {
      const codes = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
      const own = (fromIso(start).getDay() + 6) % 7;
      const wanted = r.BYDAY ? r.BYDAY.split(",").map((c) => codes.indexOf(c)).sort((a, b) => a - b) : [own];
      if (wanted.includes(-1)) return null;
      const lead = r.WKST === "SU" ? (own + 1) % 7 : own;
      const pos = (i) => (r.WKST === "SU" ? (i + 1) % 7 : i);
      wanted.sort((a, b) => pos(a) - pos(b));
      for (let w = addDays(start, -lead); w <= last && out.length < count; w = addDays(w, 7 * step)) wanted.forEach((i) => push(addDays(w, pos(i))));
    } else if (r.FREQ === "MONTHLY" || r.FREQ === "YEARLY") {
      const s = fromIso(start);
      const months = r.FREQ === "YEARLY" ? 12 * step : step;
      for (let i = 0; i < 5000 && out.length < count; i++) {
        const d = new Date(s.getFullYear(), s.getMonth() + i * months, s.getDate(), 12);
        if (iso(d) > last) break;
        if (d.getDate() === s.getDate()) push(iso(d));
      }
    } else return null;
    return out;
  };
  const parseIcs = (text) => {
    const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
    const events = []; let unsupported = 0; let ev = null; let nested = 0;
    for (const line of lines) {
      const up = line.trim().toUpperCase();
      if (up === "BEGIN:VEVENT") { ev = { ex: [], extra: [] }; nested = 0; continue; }
      if (!ev) continue;
      if (up.startsWith("BEGIN:")) { nested++; continue; }
      if (up === "END:VEVENT") {
        if (ev.title && ev.start && !ev.cancelled) {
          let dates = [ev.start];
          if (ev.rrule) { const all = expand(ev.start, ev.rrule); if (all) dates = all; else unsupported++; }
          dates.concat(ev.extra).filter((d) => !ev.ex.includes(d)).forEach((date) => events.push({ title: ev.title, date, uid: ev.uid, override: ev.recurrence }));
        }
        ev = null; continue;
      }
      if (up.startsWith("END:")) { nested--; continue; }
      if (nested) continue;
      const m = /^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1].toUpperCase(); const val = m[3];
      const list = () => val.split(",").map(icsDate).filter(Boolean);
      if (key === "SUMMARY") ev.title = val.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
      else if (key === "DTSTART") ev.start = icsDate(val);
      else if (key === "RRULE") ev.rrule = val.trim();
      else if (key === "EXDATE") ev.ex.push(...list());
      else if (key === "RDATE") ev.extra.push(...list());
      else if (key === "UID") ev.uid = val.trim();
      else if (key === "RECURRENCE-ID") ev.recurrence = icsDate(val);
      else if (key === "STATUS") ev.cancelled = val.trim().toUpperCase() === "CANCELLED";
    }
    // Verschobene Einzeltermine einer Serie ersetzen den ursprünglichen Termin.
    const moved = new Set(events.filter((e) => e.override).map((e) => `${e.uid}|${e.override}`));
    const seen = new Set();
    const list = events
      .filter((e) => e.override || !moved.has(`${e.uid}|${e.date}`))
      .filter((e) => { const k = `${e.date}|${e.title}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .map(({ title, date }) => ({ title, date }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return { events: list, unsupported };
  };

  // ---------- Symbole ----------
  const guessBadge = (bin) => {
    const t = `${bin.name} ${bin.keywords}`.toLowerCase();
    const hit = [[/weihnacht|tannen/, "pine-tree"], [/sperr/, "sofa"], [/glas/, "bottle-wine"], [/papier|pappe/, "newspaper-variant"], [/bio|grün|laub/, "leaf"], [/gelb|wertstoff|verpack/, "recycle"], [/rest|haus/, "trash-can"]].find(([r]) => r.test(t));
    return hit ? `mdi:${hit[1]}` : "";
  };
  const badgeOf = (bin) => bin.badge ?? guessBadge(bin);
  const fullHex = (c) => {
    const v = safeColor(c, "#6b7280");
    return v.length < 7 ? `#${[...v.slice(1, 4)].map((x) => x + x).join("")}` : v.slice(0, 7);
  };
  const isLight = (c) => { const n = parseInt(fullHex(c).slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 165; };
  let gradientId = 0;
  const symbol = (bin) => {
    const c = safeColor(bin.color, "#6b7280"); const l = safeColor(bin.lid, c);
    if (bin.shape === "icon") return `<ha-icon icon="${esc(bin.icon || "mdi:trash-can")}" style="color:${c}"></ha-icon>`;
    const g = `g${++gradientId}`; const badge = badgeOf(bin);
    const body = "M14 27h52l-5.4 54.5a5.5 5.5 0 0 1-5.5 5H24.900a5.500 5.500 0 0 1-5.500-5z";
    const lid = "M8 26v-3c0-7 5-11 13-12 12-2 26-2 38 0 8 1 13 5 13 12v3a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z";
    const wheel = (x) => `<rect x="${x}" y="74" width="10" height="17" rx="4" fill="#24282c"/><rect x="${x + 2.5}" y="77" width="2" height="11" rx="1" fill="#fff" fill-opacity=".18"/>`;
    return `<div class="bin"><svg viewBox="0 8 80 87" aria-hidden="true"><defs>
      <linearGradient id="${g}a"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".2" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
      <linearGradient id="${g}b" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
      <ellipse cx="40" cy="91" rx="31" ry="3" fill="#000" fill-opacity=".16"/>${wheel(14)}${wheel(56)}
      <path d="${body}" fill="${c}"/><path d="${body}" fill="url(#${g}a)"/>
      <path d="M14.200 29h51.600l-.5 5H14.700z" fill="#000" fill-opacity=".2"/>
      <path d="M22 78h36" stroke="#000" stroke-opacity=".14" stroke-width="2" stroke-linecap="round"/>
      <path d="${lid}" fill="${l}"/><path d="${lid}" fill="url(#${g}b)"/>
      <path d="M17 17c13-3.500 33-3.500 46 0" stroke="#fff" stroke-opacity=".4" stroke-width="1.800" stroke-linecap="round" fill="none"/>
      <rect x="29" y="24" width="22" height="7.500" rx="3.700" fill="${l}"/><rect x="29" y="24" width="22" height="7.500" rx="3.700" fill="#000" fill-opacity=".22"/><rect x="32" y="25.500" width="16" height="1.600" rx=".8" fill="#fff" fill-opacity=".35"/>
      </svg>${badge ? `<ha-icon icon="${esc(badge)}" style="color:${isLight(c) ? "rgba(0,0,0,.68)" : "rgba(255,255,255,.94)"}"></ha-icon>` : ""}</div>`;
  };
  const BIN_CSS = `
    .bin{position:relative;height:var(--h);width:calc(var(--h)*80/87)}.bin svg{display:block;width:100%;height:100%}
    .bin ha-icon{position:absolute;left:50%;top:56%;transform:translate(-50%,-50%);width:var(--badge);height:var(--badge);--mdc-icon-size:var(--badge);display:flex}`;

  // ---------- Home-Assistant-Hilfen ----------
  const FLOW = "config/config_entries/flow";
  const writable = (hass, entity) => !!((hass.states[entity]?.attributes.supported_features || 0) & 1);
  const waitForCalendar = async (hass, entryId) => {
    for (let i = 0; i < 40; i++) {
      const hit = (await hass.callWS({ type: "config/entity_registry/list" })).find((e) => e.config_entry_id === entryId && e.entity_id.startsWith("calendar."));
      if (hit) return hit.entity_id;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error("Der Kalender wurde eingerichtet, ist aber noch nicht verfügbar. Wähle ihn gleich oben aus.");
  };
  const freeName = (hass, base) => {
    const names = Object.values(hass.states).map((s) => s.attributes.friendly_name);
    let name = base; for (let n = 2; names.includes(name); n++) name = `${base} ${n}`;
    return name;
  };
  const createLocalCalendar = async (hass) => {
    const flow = await hass.callApi("POST", FLOW, { handler: "local_calendar" });
    const done = await hass.callApi("POST", `${FLOW}/${flow.flow_id}`, { calendar_name: freeName(hass, "Müllabfuhr"), import: "create_empty" });
    if (done.type !== "create_entry") throw new Error("Der lokale Kalender konnte nicht angelegt werden.");
    return waitForCalendar(hass, done.result.entry_id);
  };
  const errorText = (e) => e?.body?.message || e?.message || "unbekannter Fehler";

  // ---------- ICS-Upload (in Karte und Einstellungen) ----------
  class MuellIcs extends HTMLElement {
    constructor() {
      super(); this.attachShadow({ mode: "open" }); this.bins = [];
      this.shadowRoot.innerHTML = `<style>${BOX_CSS}</style><input type="file" accept=".ics,text/calendar" hidden><div class="panel"></div>`;
      const input = this.shadowRoot.querySelector("input");
      input.addEventListener("change", async () => { const f = input.files[0]; if (f) await this._readFile(f); input.value = ""; });
    }
    open() { if (!this._upload?.busy) this.shadowRoot.querySelector("input").click(); }
    reset() { if (!this._upload?.busy) { this._upload = null; this._renderPanel(); } }

    async _readFile(file) {
      try {
        const { events, unsupported } = parseIcs(decode(await file.arrayBuffer()));
        const future = events.filter((e) => e.date >= today());
        if (!events.length) throw new Error("In dieser Datei wurden keine Termine gefunden.");
        if (!future.length) throw new Error("Alle Termine in dieser Datei liegen in der Vergangenheit.");
        await this._prepare(file.name, future, unsupported);
      } catch (e) { this._upload = { done: errorText(e), error: true }; }
      this._renderPanel();
    }
    // Schreibt in den gewählten Kalender, sonst in den früher angelegten Speicher-Kalender, sonst in einen neuen.
    async _prepare(file, events, unsupported) {
      this._target = [this.entity, this.store].find((e) => e && writable(this.hass, e));
      this._events = this._target ? await fetchEvents(this.hass, this._target) : [];
      this._upload = { file, events, unsupported, replace: false };
    }
    async copyFrom(entity, name) {
      if (this._upload?.busy) return;
      this._upload = { busy: "Termine werden gelesen …" }; this._renderPanel();
      try {
        const seen = new Set();
        const events = (await fetchEvents(this.hass, entity)).filter((e) => { const k = `${e.date}|${e.title}`; return e.title && !seen.has(k) && seen.add(k); }).map(({ title, date }) => ({ title, date }));
        if (!events.length) throw new Error("In diesem Kalender stehen keine kommenden Termine.");
        await this._prepare(`Termine aus „${name}“`, events, 0);
      } catch (e) { this._upload = { done: errorText(e), error: true }; }
      this._renderPanel();
    }

    _plan() {
      const u = this._upload; const key = (e) => `${e.date}|${e.title}`;
      const have = new Set(this._events.map(key)); const incoming = new Set(u.events.map(key));
      const from = u.events[0].date; const to = u.events[u.events.length - 1].date;
      return {
        from, to,
        add: u.events.filter((e) => !have.has(key(e))),
        old: this._events.filter((e) => e.uid && !e.recurring && e.date >= from && e.date <= to && !incoming.has(key(e)) && this.bins.some((b) => matches(b, e.title))),
      };
    }

    _renderPanel() {
      const box = this.shadowRoot.querySelector(".panel"); const u = this._upload;
      if (!box) return;
      if (!u) { box.innerHTML = ""; return; }
      if (u.busy) { box.innerHTML = `<div class="box" role="status">${esc(u.busy)}</div>`; return; }
      if (u.done) {
        box.innerHTML = `<div class="box ${u.error ? "err" : ""}" role="status">${esc(u.done)}<div class="btns"><button class="close">Schließen</button></div></div>`;
      } else {
        const p = this._plan(); const counts = {};
        u.events.forEach((e) => { counts[e.title] = (counts[e.title] || 0) + 1; });
        const canDelete = !!((this.hass.states[this._target]?.attributes.supported_features || 0) & 2);
        const work = p.add.length || (u.replace && p.old.length);
        box.innerHTML = `<div class="box"><b>${esc(u.file)}</b>
          <div>${u.events.length} Termine, ${longDate(p.from)} bis ${longDate(p.to)}</div>
          <ul>${Object.entries(counts).map(([t, n]) => `<li>${n} × ${esc(t)}${this.bins.some((b) => matches(b, t)) ? "" : ` <em>(keiner Tonne zugeordnet)</em>`}</li>`).join("")}</ul>
          <div>${p.add.length} neu, ${u.events.length - p.add.length} schon vorhanden</div>${!this._target ? "<div>Dafür wird ein neuer lokaler Kalender „Müllabfuhr“ angelegt.</div>" : this._target !== this.entity ? `<div>Gespeichert wird im Kalender „${esc(this.hass.states[this._target].attributes.friendly_name || this._target)}“.</div>` : ""}
          ${u.unsupported ? `<div class="err">${u.unsupported} Serientermin(e) mit ungewöhnlicher Regel: nur der erste Termin wird übernommen.</div>` : ""}
          ${canDelete && p.old.length ? `<label><input type="checkbox" ${u.replace ? "checked" : ""}> ${p.old.length} alte Mülltermine in diesem Zeitraum löschen, die nicht in der Datei stehen</label>` : ""}
          <div class="btns"><button class="close">Abbrechen</button><button class="go" ${work ? "" : "disabled"}>Übernehmen</button></div></div>`;
        box.querySelector("input")?.addEventListener("change", (e) => { u.replace = e.target.checked; this._renderPanel(); });
        box.querySelector(".go").addEventListener("click", () => this._import(p));
      }
      box.querySelector(".close").addEventListener("click", () => { this._upload = null; this._renderPanel(); });
    }

    async _import(plan) {
      let entity_id = this._target; const replace = this._upload.replace; let added = 0; let removed = 0;
      const status = (t) => { this._upload = { busy: t }; this._renderPanel(); };
      try {
        if (!entity_id) { status("Kalender wird angelegt …"); entity_id = this._target = await createLocalCalendar(this.hass); }
        if (entity_id !== this.entity) {
          this.entity = this.store = entity_id;
          this.dispatchEvent(new CustomEvent("calendar-changed", { detail: entity_id }));
        }
        for (const e of plan.add) {
          status(`Termine werden eingetragen … ${added + 1} von ${plan.add.length}`);
          await this.hass.callWS({ type: "calendar/event/create", entity_id, event: { summary: e.title, dtstart: e.date, dtend: addDays(e.date, 1) } });
          added++;
        }
        if (replace) for (const uid of new Set(plan.old.map((e) => e.uid))) {
          status("Alte Termine werden gelöscht …");
          await this.hass.callWS({ type: "calendar/event/delete", entity_id, uid });
          removed++;
        }
        this._upload = { done: `Fertig: ${added} Termine eingetragen${removed ? `, ${removed} alte gelöscht` : ""}.` };
      } catch (e) {
        this._upload = { error: true, done: `Abgebrochen nach ${added} von ${plan.add.length} Terminen: ${errorText(e)}. Du kannst die Datei einfach noch einmal hochladen, doppelte Termine werden übersprungen.` };
      }
      this._renderPanel();
      this.dispatchEvent(new CustomEvent("imported"));
    }
  }

  // ---------- Terminsuche über „Waste Collection Schedule“ ----------
  const WCS = "waste_collection_schedule";
  const HACS_LINK = "https://my.home-assistant.io/redirect/hacs_repository/?owner=mampfes&repository=hacs_waste_collection_schedule&category=integration";
  const plain = (t) => t.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
  class MuellSuche extends HTMLElement {
    constructor() {
      super(); this.attachShadow({ mode: "open" }); this._query = ""; this._url = ""; this._state = { step: "start" };
      this._ics = document.createElement("muell-ics");
      this._ics.addEventListener("calendar-changed", (e) => this._found(e.detail, { store: e.detail }));
      this._ics.addEventListener("imported", () => this.dispatchEvent(new CustomEvent("imported")));
    }
    set hass(h) { this._hass = h; this._ics.hass = h; if (!this._drawn) this._render(); else this._renderSave(); }
    set entity(e) { this._ics.entity = e; this._renderSave(); }
    set store(e) { this._ics.store = e; }
    set bins(b) { this._ics.bins = b; }
    connectedCallback() { clearTimeout(this._bye); }
    disconnectedCallback() { this._bye = setTimeout(() => { if (!this.isConnected) this._abort(); }, 1000); }
    _found(entity, more = {}) { this.dispatchEvent(new CustomEvent("calendar-found", { detail: { entity, ...more } })); }
    _abort() { const id = this._flow; this._flow = null; if (id) this._hass.callApi("DELETE", `${FLOW}/${id}`).catch(() => {}); }
    _go(state) { this._state = state; this._render(); }
    async _post(data) { const r = await this._hass.callApi("POST", `${FLOW}/${this._flow}`, data); if (r.type !== "form") this._flow = null; return r; }

    // Nur für Kalender, in die man nicht schreiben kann (Entsorger oder ICS-Link).
    _renderSave() {
      const box = this.shadowRoot.querySelector(".save"); const entity = this._ics.entity; if (!box) return;
      const st = this._hass.states[entity]; const name = st && !writable(this._hass, entity) ? st.attributes.friendly_name || entity : "";
      if (box.dataset.for === name) return;
      box.dataset.for = name;
      box.innerHTML = name ? `<h3>Termine fest speichern</h3><div>Kopiert alle kommenden Termine in einen eigenen Kalender. Sie bleiben dann auch ohne die Verbindung erhalten. Neue Termine holst du einmal im Jahr mit einer neuen Suche.</div><button>Jetzt speichern</button>` : "";
      box.querySelector("button")?.addEventListener("click", () => this._ics.copyFrom(entity, name));
    }
    async _connect() {
      let url = this._url.trim().replace(/^webcals?:/i, "https:"); this._linkError = "";
      try { if (!/^https?:$/.test(new URL(url).protocol)) url = ""; } catch { url = ""; }
      if (!url) { this._linkError = "Das ist kein gültiger Link. Er muss mit https:// oder webcal:// beginnen."; return this._render(); }
      this._abort(); this._ics.reset(); this._go({ step: "busy", text: "ICS-Link wird geprüft …" });
      try {
        const flow = await this._hass.callApi("POST", FLOW, { handler: "remote_calendar" }); this._flow = flow.flow_id;
        const r = await this._post({ calendar_name: freeName(this._hass, "Müllabfuhr ICS-Link"), url, verify_ssl: true });
        if (r.type === "create_entry") {
          const entity = await waitForCalendar(this._hass, r.result.entry_id);
          this._url = ""; this._found(entity); return this._go({ step: "done", title: "ICS-Link" });
        }
        const key = r.type === "abort" ? r.reason : r.step_id === "auth" ? "auth" : r.errors?.base;
        this._linkError = {
          already_configured: "Dieser Link ist schon eingerichtet. Wähle oben den passenden Kalender aus.",
          auth: "Dieser Link verlangt eine Anmeldung. Richte ihn unter Einstellungen → Geräte & Dienste mit „Remote Calendar“ ein.",
          forbidden: "Der Server des Entsorgers lehnt den Abruf ab. Lade die ICS-Datei stattdessen selbst hoch.",
          timeout_connect: "Der Server hat nicht rechtzeitig geantwortet. Versuche es später noch einmal.",
          cannot_connect: "Der Link ist nicht erreichbar. Prüfe, ob er vollständig ist.",
          invalid_ics_file: "Hinter dem Link steckt kein lesbarer Kalender. Kopiere den direkten Link zur ICS-Datei.",
        }[key] || `Der Link konnte nicht eingerichtet werden (${key}).`;
      } catch (e) {
        this._linkError = e?.status_code === 404 ? "Dein Home Assistant kennt „Remote Calendar“ noch nicht. Aktualisiere Home Assistant oder lade die ICS-Datei hoch." : errorText(e);
      }
      this._abort(); this._go({ step: "start" });
    }

    async _start() {
      const query = this._query.trim(); if (!query) return;
      this._linkError = "";
      this._ics.reset(); this._go({ step: "busy", text: "Entsorger werden gesucht …" });
      try {
        this._abort();
        const country = { AT: "Austria", CH: "Switzerland" }[this._hass.config.country] || "Germany";
        const flow = await this._hass.callApi("POST", FLOW, { handler: WCS }); this._flow = flow.flow_id;
        const src = await this._post({ country });
        const field = src.data_schema[0]; this._field = field.name;
        const need = plain(query).split(" ");
        const hits = field.selector.select.options.filter((o) => o.value && need.every((w) => plain(o.label).includes(w)))
          .map((o) => { const m = /^(.*) \(([^()]*)\)$/.exec(o.label); return { value: o.value, title: m ? m[1] : o.label, module: m ? m[2] : "" }; });
        const rank = (h) => { const t = plain(h.title); const q = need.join(" "); return t === q ? 0 : t.startsWith(q) ? 1 : 2; };
        hits.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "de"));
        if (!hits.length) this._abort();
        this._go({ step: "hits", hits, query });
      } catch (e) {
        this._flow = null;
        this._go(e?.status_code === 404 ? { step: "missing" } : { step: "error", text: errorText(e) });
      }
    }
    async _pick(hit) {
      this._go({ step: "busy", text: "Einen Moment …" });
      try {
        this._texts = (await this._hass.callWS({ type: "frontend/get_translations", language: "de", category: "config", integration: [WCS], config_flow: true }).catch(() => null))?.resources || {};
        await this._handle(await this._post({ [this._field]: hit.value }), hit.title);
      } catch (e) { this._abort(); this._go({ step: "error", text: errorText(e) }); }
    }
    async _submit(data, title) {
      const before = this._state;
      this._go({ step: "busy", text: "Termine werden beim Entsorger abgefragt …" });
      try { await this._handle(await this._post(data), title); }
      catch (e) { if (this._flow && e?.status_code === 400) this._go({ ...before, values: data, fail: errorText(e) }); else { this._abort(); this._go({ step: "error", text: errorText(e) }); } }
    }
    async _handle(r, title) {
      if (r.type === "form" && r.step_id === "flow_type") r = await this._post({});
      if (r.type === "form") return this._go({ step: "form", form: r, title });
      if (r.type === "abort") return this._go({ step: "error", text: r.reason === "already_configured" ? "Dieser Entsorger ist mit diesen Angaben schon eingerichtet. Wähle oben den passenden Kalender aus." : `Abgebrochen: ${r.reason}` });
      const entity = await waitForCalendar(this._hass, r.result.entry_id);
      this._found(entity);
      this._go({ step: "done", title });
    }

    _fieldHtml(f, step, values) {
      if (f.name === "calendar_title") return "";
      const sel = f.selector?.select; const kind = f.selector ? Object.keys(f.selector)[0] : f.type;
      const label = this._texts[`component.${WCS}.config.step.${step}.data.${f.name}`] || f.name.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()).replace(/^Strasse$/, "Straße");
      const hint = this._texts[`component.${WCS}.config.step.${step}.data_description.${f.name}`];
      const v = values?.[f.name] ?? f.description?.suggested_value ?? f.default ?? "";
      const base = `data-f="${esc(f.name)}"`; let input;
      const raw = sel ? sel.options : f.type === "select" ? f.options : null;
      const many = sel?.multiple || f.selector?.text?.multiple;
      if (kind === "boolean") return `<label class="chk"><input type="checkbox" ${base} ${v === true ? "checked" : ""}> ${esc(label)}</label>`;
      if (kind === "object") input = null;
      else if (raw) {
        const opts = raw.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : typeof o === "object" ? o : { value: o, label: o }));
        const chosen = [].concat(v).map(String); const fits = opts.some((o) => chosen.includes(String(o.value)));
        input = `<select ${base} ${many ? "multiple" : ""}>${many ? "" : `<option value="" ${fits ? "" : "selected"}>Bitte wählen</option>`}${opts.map((o) => `<option value="${esc(o.value)}" ${chosen.includes(String(o.value)) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}${sel?.custom_value && !many ? `<option value="\u0001">Andere Eingabe …</option>` : ""}</select>`;
      } else {
        const type = ["integer", "float", "number"].includes(kind) ? 'type="number" step="any"' : kind === "date" ? 'type="date"' : 'type="text"';
        input = `<input ${type} ${base} value="${esc([].concat(v).join(", "))}">`;
      }
      if (!input) return f.required ? `<p class="err">„${esc(label)}“ lässt sich hier nicht ausfüllen. Richte den Entsorger unter Einstellungen → Geräte &amp; Dienste ein.</p>` : "";
      return `<label>${esc(label)}${f.required ? "" : " (optional)"}${input}${hint ? `<small>${esc(hint)}</small>` : ""}${many ? "<small>Mehrere Werte sind möglich.</small>" : ""}</label>`;
    }
    _collect(schema) {
      const data = {}; const missing = [];
      for (const f of schema) {
        const el = [...this.shadowRoot.querySelectorAll("[data-f]")].find((x) => x.dataset.f === f.name); if (!el) continue;
        const kind = f.selector ? Object.keys(f.selector)[0] : f.type;
        let v = el.type === "checkbox" ? el.checked : el.multiple ? [...el.selectedOptions].map((o) => o.value) : el.value.trim();
        if (v === "" || (Array.isArray(v) && !v.length)) { if (f.required) missing.push(f.name); continue; }
        if (f.selector?.text?.multiple && typeof v === "string") v = v.split(",").map((x) => x.trim()).filter(Boolean);
        if (["integer", "float", "number"].includes(kind)) v = Number(v);
        data[f.name] = v;
      }
      return { data, missing };
    }
    _formErrors(r) {
      const suggested = (name) => r.data_schema.some((f) => f.name === name && f.selector?.select?.options.length);
      if (Object.keys(r.errors || {}).some(suggested)) return ["Diese Angabe wurde so nicht gefunden. Wähle unten einen Vorschlag aus."];
      return [...new Set(Object.values(r.errors || {}))].map((k) => (this._texts[`component.${WCS}.config.error.${k}`] || k)
        .replace(/\{(\w+)\}/g, (_, n) => r.description_placeholders?.[n] ?? ""));
    }
    _render() {
      if (!this._hass) return;
      this._drawn = true; const s = this._state; let body = "";
      const upload = `<button class="ics">ICS-Datei hochladen</button>`;
      if (s.step === "busy") body = `<div role="status">${esc(s.text)}</div>`;
      if (s.step === "hits") body = s.hits.length
        ? `<div>Welcher Eintrag passt?</div><div class="hits">${s.hits.slice(0, 15).map((h) => `<button>${esc(h.title)} <small>${esc(h.module)}</small></button>`).join("")}</div>${s.hits.length > 15 ? `<div>${s.hits.length - 15} weitere Treffer. Gib den Namen genauer ein.</div>` : ""}<div>Nicht dabei? ${upload}</div>`
        : `<div role="status">Zu „${esc(s.query)}“ wurde nichts gefunden. Versuche den Landkreis oder den Namen des Entsorgers, oder nutze unten einen ICS-Link oder eine ICS-Datei.</div>${upload}`;
      if (s.step === "missing") body = `<div role="status">Für die Suche fehlt die kostenlose Integration „Waste Collection Schedule“. Installiere sie über HACS und starte Home Assistant neu. Ohne sie kannst du unten einen ICS-Link einfügen oder eine ICS-Datei hochladen.</div><div class="btns"><a href="${HACS_LINK}" target="_blank" rel="noreferrer">In HACS öffnen</a>${upload}</div>`;
      if (s.step === "error") body = `<div class="err" role="alert">${esc(s.text)}</div><div>Du kannst es noch einmal versuchen oder die Termine selbst hochladen.</div>${upload}`;
      if (s.step === "done") body = `<div role="status">Gefunden! Die Termine von „${esc(s.title)}“ sind verbunden und aktualisieren sich von selbst. Klicke zum Übernehmen unten rechts auf „Speichern“.</div>`;
      if (s.step === "form") {
        const errs = [...this._formErrors(s.form), ...(s.fail ? [s.fail] : [])];
        body = `<b>${esc(s.title)}</b>${errs.map((e) => `<div class="err" role="alert">${esc(e)}</div>`).join("")}<div class="err miss" role="alert"></div>
          ${s.form.data_schema.map((f) => this._fieldHtml(f, s.form.step_id, s.values)).join("")}
          <div class="btns"><button class="back">Abbrechen</button><button class="go">Termine abrufen</button></div><div>Klappt es nicht? ${upload}</div>`;
      }
      this.shadowRoot.innerHTML = `<style>${EDITOR_CSS}${SEARCH_CSS}</style><h3>Termine suchen</h3>
        <form class="find"><input aria-label="Ort, Landkreis oder Entsorger" placeholder="Ort, Landkreis oder Entsorger" value="${esc(this._query)}"><button ${s.step === "busy" ? "disabled" : ""}>Suchen</button></form>
        ${s.step === "start" ? "" : `<div class="res">${body}</div>`}
        <h3>ICS-Link oder Datei</h3><div>Viele Entsorger bieten ihren Kalender als Link an („Kalender abonnieren“). Dafür brauchst du keine Zusatzintegration.</div>
        <form class="find link"><input aria-label="ICS-Link" inputmode="url" placeholder="https://… oder webcal://…" value="${esc(this._url)}"><button ${s.step === "busy" ? "disabled" : ""}>Verbinden</button></form>
        ${this._linkError ? `<div class="err" role="alert">${esc(this._linkError)}</div>` : ""}
        ${s.step === "start" || s.step === "done" || s.step === "busy" ? `<div>Oder ${upload}</div>` : ""}
        <div class="save"></div>`;
      const root = this.shadowRoot; root.append(this._ics); this._renderSave();
      const link = root.querySelector(".link");
      link.querySelector("input").addEventListener("input", (e) => { this._url = e.target.value; });
      link.addEventListener("submit", (e) => { e.preventDefault(); this._connect(); });
      const find = root.querySelector(".find");
      find.querySelector("input").addEventListener("input", (e) => { this._query = e.target.value; });
      find.addEventListener("submit", (e) => { e.preventDefault(); this._start(); });
      root.querySelector(".ics")?.addEventListener("click", () => this._ics.open());
      root.querySelectorAll(".hits button").forEach((b, i) => b.addEventListener("click", () => this._pick(s.hits[i])));
      root.querySelector(".back")?.addEventListener("click", () => { this._abort(); this._go({ step: "start" }); });
      root.querySelectorAll("select[data-f]").forEach((el) => el.addEventListener("change", () => {
        if (el.value !== "\u0001") return;
        const input = document.createElement("input"); input.dataset.f = el.dataset.f; el.replaceWith(input); input.focus();
      }));
      root.querySelector(".go")?.addEventListener("click", () => {
        const { data, missing } = this._collect(s.form.data_schema);
        if (missing.length) root.querySelector(".miss").textContent = "Bitte fülle alle Pflichtfelder aus.";
        else this._submit(data, s.title);
      });
    }
  }
  const SEARCH_CSS = `
    :host{gap:10px;padding:12px;border:1px solid var(--divider-color);border-radius:12px}h3{margin:0}
    .find{display:flex;gap:8px}.find input{flex:1;min-width:0}
    .save{display:flex;flex-direction:column;align-items:flex-start;gap:8px;line-height:1.45}.save:empty{display:none}
    .res{display:flex;flex-direction:column;align-items:stretch;gap:12px;line-height:1.45;overflow-wrap:anywhere}.res>.ics{align-self:flex-start}
    .hits{display:flex;flex-direction:column;gap:6px;max-height:300px;overflow:auto}.hits button{text-align:left;flex:none}
    small{color:var(--secondary-text-color)}.err{color:var(--error-color)}.err:empty{display:none}
    select[multiple]{height:120px}.btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    .go,.find button{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
    a{color:var(--primary-color)}`;

  // ---------- Karte ----------
  class MuellKarte extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._events = null;
      this._ics = document.createElement("muell-ics"); this._ics.addEventListener("imported", () => this._load()); }
    static getConfigElement() { return document.createElement("muell-karte-editor"); }
    static getStubConfig(hass) {
      const all = Object.keys(hass?.states || {}).filter((e) => e.startsWith("calendar."));
      const entity = all.find((e) => /m(ü|ue|u)ll|abfall|abfuhr|waste/i.test(e)) || all[0] || "";
      return { entity, title: "Müllabfuhr", bins: DEFAULT_BINS.map((b) => ({ ...b })) };
    }
    setConfig(config) {
      if (config.bins !== undefined && !Array.isArray(config.bins)) throw new Error("„bins“ muss eine Liste sein.");
      const changed = this._config?.entity !== config.entity;
      this._config = { sort: "datum", show_empty: true, show_upload: true, ...config, bins: config.bins || DEFAULT_BINS };
      if (changed) { this._events = null; this._error = null; this._stamp = null; this._ics.reset(); if (this._hass) this._load(); }
      this._render();
    }
    set hass(hass) {
      const first = !this._hass; this._hass = hass; this._ics.hass = hass;
      const st = hass.states[this._config?.entity];
      const stamp = st ? `${st.state}|${st.last_updated}` : "fehlt";
      if (stamp !== this._stamp) { this._stamp = stamp; this._load(); } else if (first) this._render();
    }
    connectedCallback() {
      this._timer = setInterval(() => this._load(), 10 * 60 * 1000);
      this._wake = () => { if (!document.hidden) this._load(); };
      document.addEventListener("visibilitychange", this._wake);
      if (this._hass) this._load();
    }
    disconnectedCallback() { clearInterval(this._timer); document.removeEventListener("visibilitychange", this._wake); }
    getCardSize() { return 3; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

    async _load() {
      const entity = this._config?.entity;
      if (!this._hass || !entity) return this._render();
      if (!this._hass.states[entity]) { this._error = `Kalender „${entity}“ wurde nicht gefunden.`; return this._render(); }
      const run = (this._run = (this._run || 0) + 1);
      try {
        const events = await fetchEvents(this._hass, entity);
        if (run !== this._run) return;
        this._events = events; this._error = null;
      } catch (e) {
        if (run !== this._run) return;
        this._error = "Die Termine konnten nicht geladen werden.";
      }
      this._render();
    }

    _tiles() {
      const list = this._config.bins.map((bin, i) => {
        const ev = (this._events || []).find((e) => e.date >= today() && matches(bin, e.title));
        return { bin, i, date: ev?.date, days: ev ? daysUntil(ev.date) : null };
      }).filter((t) => !t.bin.hidden && (t.date || this._config.show_empty));
      const rank = (t) => (t.days === 0 ? 0 : t.days === 1 ? 1 : t.date ? 2 : 3);
      return list.sort((a, b) => rank(a) - rank(b) || (this._config.sort === "fest" ? 0 : (a.days ?? 0) - (b.days ?? 0)) || a.i - b.i);
    }

    _render() {
      if (!this._config) return;
      const c = this._config;
      const st = this._hass?.states[c.entity];
      const canWrite = !!((st?.attributes.supported_features || 0) & 1);
      const upload = c.show_upload && canWrite;
      let body;
      if (!c.entity) body = `<p class="msg">Öffne die Karteneinstellungen, um deine Termine zu suchen oder hochzuladen.</p>`;
      else if (this._error) body = `<p class="msg err">${esc(this._error)}</p>`;
      else if (!this._events) body = `<p class="msg">Termine werden geladen …</p>`;
      else {
        const tiles = this._tiles();
        body = tiles.length ? `<div class="row" role="list" style="--s:${sizeOf(c) / 100};--t:${(sizeOf(c) + 100) / 200}">${tiles.map((t) => {
          const cls = t.days === 1 ? "tile soon" : t.days === 0 ? "tile now" : t.date ? "tile" : "tile none";
          return `<div class="${cls}" role="listitem" style="--bin:${safeColor(t.bin.color, "#6b7280")}">
            <div class="sym">${symbol(t.bin)}</div>
            <div class="name">${esc(t.bin.name)}</div>
            <div class="date">${t.date ? shortDate(t.date) : "kein Termin"}</div>
            ${t.date ? `<div class="rel">${relative(t.days)}</div>` : ""}</div>`;
        }).join("")}</div>` : c.bins.length && c.bins.every((b) => b.hidden) ? `<p class="msg">Alle Tonnen sind ausgeblendet.</p>` : `<p class="msg">Keine Termine vorhanden.${upload ? " Lade oben eine ICS-Datei hoch." : ""}</p>`;
      }
      this.shadowRoot.innerHTML = `<style>${CARD_CSS}</style><ha-card>
        ${c.title || upload ? `<div class="head"><span class="title">${esc(c.title)}</span>${upload ? `<button class="up" title="ICS-Datei hochladen" aria-label="ICS-Datei hochladen"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 16v-6H5l7-7 7 7h-4v6H9m-4 4v-2h14v2H5z"/></svg></button>` : ""}</div>` : ""}
        ${body}</ha-card>`;
      this._ics.entity = c.entity; this._ics.bins = c.bins;
      if (upload) this.shadowRoot.querySelector("ha-card").append(this._ics);
      this.shadowRoot.querySelector(".up")?.addEventListener("click", () => this._ics.open());
    }
  }

  const BOX_CSS = `.panel{color:var(--primary-text-color)}.err{color:var(--error-color)}
    button{font:inherit;cursor:pointer}button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
    .box{margin-top:12px;padding:12px;border-radius:10px;border:1px solid var(--divider-color);font-size:.92rem;line-height:1.5;overflow-wrap:anywhere}
    .box ul{margin:4px 0;padding-left:20px}.box em{color:var(--secondary-text-color)}
    .btns{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
    .btns button{padding:8px 14px;border-radius:8px;border:1px solid var(--divider-color);background:none;color:inherit}
    .btns .go{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
    .btns button:disabled{opacity:.45;cursor:default}`;

  const CARD_CSS = `
    ha-card{container-type:inline-size;padding:8px;color:var(--primary-text-color)}
    .head{display:flex;align-items:center;justify-content:space-between;min-height:24px;padding:0 4px 4px}
    .title{font-size:1.1rem;line-height:1.3;font-weight:500}
    button{font:inherit;cursor:pointer}
    .up{display:grid;place-items:center;width:40px;height:40px;margin:-8px -8px -8px auto;padding:0;border:0;border-radius:50%;background:none;color:var(--secondary-text-color)}
    .up:hover{background:color-mix(in srgb,var(--primary-text-color) 8%,transparent)}
    .up svg{width:20px;height:20px}
    button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
    .row{display:flex;flex-wrap:wrap;gap:6px}
    .tile{flex:1 1 calc(82px*var(--s));min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;padding:6px 2px;border-radius:12px;border:2px solid transparent;box-sizing:border-box}
    .now,.soon{background:color-mix(in srgb,var(--bin) 20%,transparent);border-color:var(--bin)}
    
    .none{opacity:.5}
    .sym{--h:calc(80px*var(--s));--badge:calc(26px*var(--s));height:var(--h);display:grid;place-items:center}
    .sym>ha-icon{--mdc-icon-size:calc(var(--h)*.88)}${BIN_CSS}
    .name{margin-top:4px;font-size:calc(1.2rem*var(--t));font-weight:700;line-height:1.15;max-width:100%;overflow-wrap:anywhere;hyphens:auto}
    .date,.rel{white-space:nowrap}.date{margin-top:1px;font-size:calc(1.1rem*var(--t));font-weight:600;font-variant-numeric:tabular-nums}
    .rel{margin-top:3px;font-size:calc(.98rem*var(--t));font-weight:500;color:var(--secondary-text-color)}
    .soon .rel,.now .rel{padding:2px 10px;border-radius:99px;font-weight:700;background:var(--primary-text-color);color:var(--card-background-color,#fff)}
    .msg{margin:8px 4px}.err{color:var(--error-color)}
    @container (max-width:400px){.sym{--h:calc(71px*var(--s));--badge:calc(23px*var(--s))}.row{gap:3px}.tile{padding:6px 0;flex-basis:calc(74px*var(--s))}
      .tile:first-child:nth-last-child(n+5):nth-last-child(-n+6),.tile:first-child:nth-last-child(n+5):nth-last-child(-n+6)~.tile{flex-basis:30%}
      .name{font-size:calc(1.02rem*var(--t))}.date{font-size:calc(.98rem*var(--t))}.rel{font-size:calc(.86rem*var(--t))}.soon .rel,.now .rel{padding:2px 9px}}`;

  // ---------- Einstellungen ----------
  class MuellKarteEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" });
      this._search = document.createElement("muell-suche");
      this._search.addEventListener("calendar-found", (e) => {
        this._pending = { patch: e.detail, old: this._config.entity || "", until: Date.now() + 8000 };
        this._set(e.detail, true); this._loadTitles();
      });
      this._search.addEventListener("imported", () => this._loadTitles()); }
    setConfig(config) {
      const same = JSON.stringify(config) === JSON.stringify(this._config);
      const entityChanged = config.entity !== this._config?.entity;
      if (same) return;
      this._config = JSON.parse(JSON.stringify(config));
      // Beim Start eines neuen Kalenders liefert Home Assistant manchmal kurz den alten Stand: neuen Kalender erneut setzen.
      const pend = this._pending;
      if (pend && Date.now() < pend.until && (config.entity || "") === pend.old) {
        clearTimeout(this._retry);
        this._retry = setTimeout(() => { if (this._pending === pend && this._config.entity !== pend.patch.entity) { this._set(pend.patch, true); this._loadTitles(); } }, 200);
      }
      this._render();
      if (entityChanged) this._loadTitles();
    }
    set hass(hass) { const first = !this._hass; this._hass = hass; this._search.hass = hass; if (first) { this._render(); this._loadTitles(); } }
    async _loadTitles() {
      this._titles = [];
      if (this._hass && this._config?.entity) {
        try { this._titles = [...new Set((await fetchEvents(this._hass, this._config.entity)).map((e) => e.title))]; } catch { /* Karte zeigt den Fehler */ }
      }
      this._renderUnmatched();
    }
    get _bins() { return this._config.bins || DEFAULT_BINS; }
    _set(patch, redraw) {
      this._config = { ...this._config, ...patch };
      this._search.bins = this._bins;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: JSON.parse(JSON.stringify(this._config)) }, bubbles: true, composed: true }));
      if (redraw) this._render(); else this._renderUnmatched();
    }
    _setBin(i, patch, redraw) { this._set({ bins: this._bins.map((b, n) => (n === i ? { ...b, ...patch } : { ...b })) }, redraw); }
    _move(i, by) { const bins = this._bins.map((b) => ({ ...b })); const [b] = bins.splice(i, 1); bins.splice(i + by, 0, b); this._set({ bins }, true); }

    _render() {
      if (!this._config || !this._hass) return;
      const c = this._config; const bins = this._bins;
      const cals = Object.keys(this._hass.states).filter((e) => e.startsWith("calendar."));
      if (c.entity && !cals.includes(c.entity)) cals.unshift(c.entity);
      const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(label)}</option>`;
      const check = (key, label) => `<label class="chk"><input type="checkbox" data-c="${key}" ${c[key] !== false ? "checked" : ""}> ${label}</label>`;
      this.shadowRoot.innerHTML = `<style>${EDITOR_CSS}</style>
        <label>Kalender<select data-c="entity">${opt("", "Bitte wählen", c.entity || "")}${cals.map((e) => opt(e, this._hass.states[e]?.attributes.friendly_name || e, c.entity)).join("")}</select></label>
        <div class="search"></div><label>Titel<input data-c="title" value="${esc(c.title)}"></label>
        <label>Reihenfolge (heute und morgen stehen immer vorn)<select data-c="sort">${opt("datum", "Nach Datum", c.sort || "datum")}${opt("fest", "Wie hier eingestellt", c.sort)}</select></label>
        <label><span>Größe: <span class="pct">${sizeOf(c)}</span> %</span><input type="range" min="50" max="200" step="10" data-c="size" value="${sizeOf(c)}"></label>
        ${check("show_empty", "Tonnen ohne Termin anzeigen")}${check("show_upload", "Knopf zum ICS-Upload anzeigen")}
        <h3>Tonnen</h3>
        ${bins.map((b, i) => `<fieldset data-i="${i}" class="${b.hidden ? "off" : ""}">
          <label class="chk"><input type="checkbox" data-show ${b.hidden ? "" : "checked"}> Auf der Karte anzeigen</label>
          <div class="top"><div class="pre">${symbol(b)}</div><label>Name<input data-b="name" value="${esc(b.name)}"></label></div>
          <div class="grid"><label>Symbol<select data-b="shape">${Object.entries(SHAPES).map(([v, l]) => opt(v, l, b.shape === "icon" ? "icon" : "tonne")).join("")}</select></label>
          <label>Farbe<input type="color" data-b="color" value="${fullHex(b.color)}"></label>
          ${b.shape === "icon" ? "" : `<label>Deckel<input type="color" data-b="lid" value="${fullHex(b.lid || b.color)}"></label>`}</div>
          ${b.shape === "icon" ? `<label>Icon<input data-b="icon" placeholder="mdi:trash-can" value="${esc(b.icon)}"></label>` : `<label>Zeichen auf der Tonne<select data-b="badge">${Object.entries({ ...BADGES, ...(BADGES[badgeOf(b)] ? {} : { [badgeOf(b)]: badgeOf(b) }) }).map(([v, l]) => opt(v, l, badgeOf(b))).join("")}</select></label>`}
          <label>Begriffe im Kalender (mit Komma getrennt)<input data-b="keywords" placeholder="${esc(b.name)}" value="${esc(b.keywords)}"></label>
          <div class="acts"><button data-a="up" ${i ? "" : "disabled"}>Nach vorn</button><button data-a="down" ${i < bins.length - 1 ? "" : "disabled"}>Nach hinten</button><button data-a="del">Entfernen</button></div>
        </fieldset>`).join("")}
        <button class="add">Tonne hinzufügen</button><div class="unmatched"></div>`;
      const root = this.shadowRoot;
      this._search.entity = c.entity; this._search.store = c.store; this._search.bins = bins; root.querySelector(".search").replaceWith(this._search);
      root.querySelectorAll("[data-c]").forEach((el) => el.addEventListener("change", () => {
        const key = el.dataset.c;
        if (key === "entity") this._pending = null;
        this._set({ [key]: el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value });
        if (key === "entity") { this._search.entity = el.value; this._loadTitles(); }
      }));
      root.querySelector("[type=range]").addEventListener("input", (e) => { root.querySelector(".pct").textContent = e.target.value; });
      root.querySelectorAll("fieldset").forEach((f) => {
        const i = +f.dataset.i;
        f.querySelectorAll("[data-b]").forEach((el) => el.addEventListener("change", () => {
          this._setBin(i, { [el.dataset.b]: el.value }, el.dataset.b === "shape");
          const pre = f.querySelector(".pre"); if (pre.isConnected) pre.innerHTML = symbol(this._bins[i]);
        }));
        f.querySelector("[data-show]").addEventListener("change", (e) => { this._setBin(i, { hidden: !e.target.checked }); f.classList.toggle("off", !e.target.checked); });
        f.querySelectorAll("[data-a]").forEach((el) => el.addEventListener("click", () => {
          if (el.dataset.a === "del") this._set({ bins: this._bins.filter((_, n) => n !== i) }, true);
          else this._move(i, el.dataset.a === "up" ? -1 : 1);
        }));
      });
      root.querySelector(".add").addEventListener("click", () => this._add("Neue Tonne"));
      this._renderUnmatched();
    }
    _add(name, keywords = "") { this._set({ bins: [...this._bins.map((b) => ({ ...b })), { name, keywords, color: "#4f8f5b", lid: "#3b6e45", badge: guessBadge({ name, keywords }) }] }, true); }
    _renderUnmatched() {
      const box = this.shadowRoot.querySelector(".unmatched"); if (!box) return;
      const open = (this._titles || []).filter((t) => t && !this._bins.some((b) => matches(b, t))).slice(0, 20);
      box.innerHTML = open.length ? `<h3>Im Kalender gefunden, noch ohne Tonne</h3>${open.map((t) => `<button>${esc(t)} hinzufügen</button>`).join("")}` : "";
      box.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => this._add(open[i], open[i].replace(/,.*/, ""))));
    }
  }

  const EDITOR_CSS = `
    :host{display:flex;flex-direction:column;gap:14px;color:var(--primary-text-color)}
    label{display:flex;flex-direction:column;gap:4px;font-size:.85rem;color:var(--secondary-text-color);min-width:0}
    .chk{flex-direction:row;align-items:center;gap:8px;font-size:.95rem;color:inherit}
    input:not([type=checkbox]),select{font:inherit;font-size:1rem;width:100%;height:42px;box-sizing:border-box;padding:0 10px;border:1px solid var(--divider-color);border-radius:8px;background:var(--card-background-color,#fff);color:var(--primary-text-color)}
    input[type=range]{padding:0!important;border:0!important;accent-color:var(--primary-color)}
    input[type=color]{padding:4px;cursor:pointer}
    h3{margin:8px 0 0;font-size:1rem;font-weight:500}
    fieldset{display:flex;flex-direction:column;gap:12px;margin:0;padding:12px;border:1px solid var(--divider-color);border-radius:12px;min-width:0}
    .off>:not(.chk){opacity:.5}
    .top{display:flex;align-items:center;gap:12px}.top label{flex:1}
    .pre{width:48px;height:54px;display:grid;place-items:center}.pre{--h:49px;--badge:16px}.pre>ha-icon{--mdc-icon-size:44px}${BIN_CSS}
    .grid{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}
    .acts{display:flex;flex-wrap:wrap;gap:8px}
    button{font:inherit;font-size:.9rem;padding:8px 12px;border:1px solid var(--divider-color);border-radius:8px;background:none;color:inherit;cursor:pointer}
    button:disabled{opacity:.4;cursor:default}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--primary-color);outline-offset:1px}
    .add{align-self:flex-start}.unmatched{display:flex;flex-wrap:wrap;gap:8px}.unmatched h3{width:100%}`;

  if (!customElements.get("muell-ics")) customElements.define("muell-ics", MuellIcs);
  if (!customElements.get("muell-suche")) customElements.define("muell-suche", MuellSuche);
  if (!customElements.get("muell-karte")) customElements.define("muell-karte", MuellKarte);
  if (!customElements.get("muell-karte-editor")) customElements.define("muell-karte-editor", MuellKarteEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "muell-karte")) window.customCards.push({ type: "muell-karte", name: "Müllabfuhr", description: "Tonnen nebeneinander, mit Terminsuche und ICS-Upload", preview: true });
  console.info(`Müll-Karte ${VERSION}`);
})();
