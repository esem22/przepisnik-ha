// Przepisnik HA 0.1.1 — local, read-only recipe viewer.
const NS = "przepisnik";
const LIMIT = 40 * 1024 * 1024;
const collator = new Intl.Collator("pl", { sensitivity: "base", numeric: true });

const fold = value => String(value ?? "").toLocaleLowerCase("pl").replace(/ł/g, "l")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const sortNames = values => [...new Set(values.filter(Boolean))].sort(collator.compare);
const make = (tag, cls, txt) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (txt !== undefined) el.textContent = txt;
  return el;
};
const timeText = value => /^\d+(?:[.,]\d+)?$/.test(value) ? value + " min" : value;
const typeText = value => {
  const v = String(value ?? "");
  if (v === "traditional") return "Tradycyjny";
  if (["mc", "mcc", "mc_connect", "mc-connect", "monsieur_cuisine", "robot", "machine"].includes(v.toLowerCase())) return "Monsieur Cuisine";
  return v;
};

class PrzepisnikPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.data = { recipes: [], categories: [], subcategories: [], formats: {} };
    this.selected = "";
    this.detailToken = 0;
    this.importing = false;
    this.initialized = false;
    this.isLoading = false;
    this.showDetail = false;
  }

  set hass(value) {
    this._hass = value;
    if (this.initialized) {
      this.$("menu").hass = value;
      this.$("import").hidden = !value.user?.is_admin;
      this.$("import").disabled = this.importing;
      this.$("github").hidden = !value.user?.is_admin;
      this.$("github").disabled = this.importing;
      if (!value.user?.is_admin) this.$("github-form").hidden = true;
      if (!this.loaded && !this.isLoading && this.isConnected) this.load();
    }
  }
  set narrow(value) {
    this._narrow = value;
    if (this.initialized) this.$("menu").narrow = value;
  }
  set panel(value) { this._panel = value; }
  set route(value) { this._route = value; }

  connectedCallback() {
    if (!this.initialized) {
      this.shadowRoot.innerHTML = `
      <style>
        :host {
          --paper:var(--card-background-color,#fff);
          --ink:var(--primary-text-color,#202923);
          --muted:var(--secondary-text-color,#6b756e);
          --line:var(--divider-color,#dce2dd);
          --surface:var(--primary-background-color,#f3f5f2);
          --accent:var(--primary-color,#38836b);
          display:block; height:100%; min-height:0; color:var(--ink);
          background:var(--surface); font-family:var(--paper-font-body1_-_font-family,Roboto,Arial,sans-serif);
          box-sizing:border-box; font-size:15px;
        }
        *, *:before, *:after {box-sizing:border-box}
        [hidden] {display:none!important}
        .shell {height:100%; display:flex; flex-direction:column; min-height:0}
        .header {display:flex; align-items:center; gap:12px; min-height:64px; padding:12px 24px; flex-wrap:wrap;
          background:var(--paper); border-bottom:1px solid var(--line); flex:none}
        ha-menu-button {flex:none}
        h1 {margin:0; font-size:24px; font-weight:650; letter-spacing:-.4px}
        .grow {flex:1}
        .button {appearance:none; border:1px solid var(--line); color:var(--ink); background:var(--paper);
          font:inherit; font-weight:550; padding:10px 15px; border-radius:10px; cursor:pointer; white-space:nowrap}
        .primary {background:var(--accent); color:var(--text-primary-color,#fff); border:1px solid var(--accent)}
        .button:disabled {opacity:.55; cursor:wait}
        button:focus-visible,select:focus-visible,input:focus-visible {outline:2px solid var(--accent);outline-offset:2px}
        #status {padding:9px 24px; font-size:13px; font-weight:550; background:var(--paper); border-bottom:1px solid var(--line)}
        #status.error {color:var(--error-color,#b00020)}
        .github-form {background:var(--paper); border-bottom:1px solid var(--line); padding:14px 24px; flex:none}
        .github-row {display:flex; align-items:center; gap:8px; max-width:1100px; flex-wrap:wrap}
        .github-row input {min-width:180px; flex:1; width:auto}
        .github-help {font-size:12px; color:var(--muted); line-height:1.55; margin:7px 0 0}
        .workspace {display:grid; grid-template-columns:minmax(265px,335px) minmax(0,1fr); gap:0;
          max-width:1600px; width:100%; margin:0 auto; flex:1; min-height:0; overflow:hidden}
        .catalog {display:flex; flex-direction:column; min-height:0; padding:20px 16px 16px; border-right:1px solid var(--line); overflow:hidden}
        .searchwrap {background:var(--paper); border:1px solid var(--line); border-radius:12px; padding:12px; margin-bottom:12px}
        label {display:block; font-size:12px; color:var(--muted); font-weight:600; margin-bottom:5px}
        input,select {font:inherit; width:100%; color:var(--ink); background:var(--paper); border:1px solid var(--line);
          border-radius:8px; padding:10px; outline:0; min-width:0}
        .filters {display:grid; grid-template-columns:1fr; gap:10px; margin-top:12px}
        .favourite {display:flex; gap:8px; align-items:center; margin:11px 1px 0; font-size:13px; cursor:pointer; color:var(--ink)}
        .favourite input {width:17px;height:17px;accent-color:var(--accent);margin:0}
        .catalog-meta {color:var(--muted); font-size:12px; margin:3px 4px 10px; display:flex; justify-content:space-between; gap:8px}
        .recipe-list {overflow:auto; min-height:0; flex:1; display:flex; flex-direction:column; gap:6px; padding:2px 2px 12px}
        .recipe-button {text-align:left; width:100%; display:flex; align-items:center; gap:12px; border:1px solid transparent;
          color:var(--ink); font:inherit; background:transparent; padding:12px 10px; border-radius:10px; cursor:pointer}
        .recipe-button:hover {background:var(--paper);border-color:var(--line)}
        .recipe-button[aria-selected="true"] {background:var(--paper); border-color:var(--accent)}
        .recipe-icon {flex:0 0 34px; width:34px; height:34px; border-radius:9px; display:grid;place-items:center;
          background:var(--paper);border:1px solid var(--line);font-size:19px}
        .recipe-text {min-width:0; flex:1}
        .recipe-name {font-weight:620; font-size:14px; line-height:1.35; overflow-wrap:anywhere}
        .recipe-meta {display:block;color:var(--muted);font-size:12px;margin-top:3px;line-height:1.35}
        .favmark {font-size:17px;color:#e2a72b}
        .empty {padding:24px 12px; text-align:center; color:var(--muted); line-height:1.6}
        .reader {overflow:auto; min-width:0; min-height:0; padding:24px 28px 40px}
        .page {max-width:1000px; margin:auto}
        .hero {border:1px solid var(--line); background:var(--paper); border-radius:16px; padding:25px 28px; margin-bottom:18px}
        .eyebrow {font-weight:650; font-size:12px; color:var(--muted); margin:0 0 9px; display:flex;gap:8px;flex-wrap:wrap}
        .category-pill {display:inline-flex; align-items:center; gap:6px; border:1px solid var(--line); padding:5px 9px; border-radius:8px; color:var(--ink)}
        h2 {font-size:clamp(24px,3vw,34px);line-height:1.15;margin:0 0 13px;font-weight:680;letter-spacing:-.4px;overflow-wrap:anywhere}
        .subtitle {white-space:pre-wrap;line-height:1.6;margin:12px 0 0}
        .facts {display:flex;flex-wrap:wrap;gap:10px 18px;font-size:13px;color:var(--muted);margin-top:13px}
        .facts span {display:inline-flex;gap:6px;align-items:baseline}
        .facts strong {color:var(--ink);font-weight:620}
        .photo {display:block;width:100%;max-height:360px;object-fit:contain;object-position:center;background:var(--surface);
          border-radius:12px;margin-top:18px}
        .detail-grid {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.58fr);gap:16px;align-items:start}
        .section {border:1px solid var(--line);border-radius:14px;background:var(--paper);padding:20px 22px;min-width:0}
        .section h3 {font-size:18px;font-weight:650;margin:0 0 16px;display:flex;align-items:center;gap:8px}
        .section h4 {font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.3px;margin:20px 0 7px;line-height:1.35}
        .section h4:first-of-type {margin-top:12px}
        .ingredients {list-style:none;padding:0;margin:0}
        .ingredient {display:flex;gap:8px;align-items:start;line-height:1.45;padding:8px 0;border-bottom:1px solid var(--line)}
        .ingredient:last-child {border-bottom:0}
        .qty {font-weight:650;min-width:54px;flex-shrink:0;max-width:40%;overflow-wrap:anywhere}
        .iname {min-width:0;overflow-wrap:anywhere}
        .step {display:grid;grid-template-columns:27px minmax(0,1fr);gap:10px;margin-bottom:16px;line-height:1.6}
        .step:last-child {margin-bottom:0}
        .num {display:grid;place-items:center;width:26px;height:26px;border-radius:8px;border:1px solid var(--line);font-size:12px;font-weight:650;background:var(--surface)}
        .step-text {white-space:pre-wrap;overflow-wrap:anywhere}
        .params {display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
        .parameter {font-size:12px;border:1px solid var(--line);border-radius:7px;padding:3px 6px;background:var(--surface);color:var(--ink)}
        .notes {margin-top:16px}
        .notes-content {white-space:pre-wrap;line-height:1.65;overflow-wrap:anywhere}
        .source {margin-top:16px;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
        a {color:var(--accent)}
        #back {display:none}
        @media(max-width:1050px) {.reader{padding:18px}.detail-grid{grid-template-columns:1fr}.section{padding:18px}}
        @media(max-width:720px) {
          .header{padding:10px 12px;gap:7px;min-height:56px} h1{font-size:20px}.button{padding:9px 11px;font-size:13px}
          .github-form{padding:12px}.github-row input{min-width:100%;width:100%}
          #status{padding:9px 12px}.workspace{display:flex;flex-direction:column;overflow:auto}
          .catalog{padding:14px 12px;flex:1;border:0;overflow:visible}.recipe-list{overflow:visible}
          .filters{grid-template-columns:1fr 1fr}.reader{display:none;overflow:visible;padding:13px 10px 30px}
          .workspace.detail-open .catalog{display:none}.workspace.detail-open .reader{display:block}
          .workspace.detail-open #back{display:inline-block;margin-bottom:12px}.hero{padding:18px}
          .detail-grid{gap:12px}.section{padding:17px}.hero{margin-bottom:12px}
        }
      </style>
      <div class="shell">
        <header class="header">
          <ha-menu-button id="menu"></ha-menu-button>
          <h1>Przepisy</h1>
          <div class="grow"></div>
          <button class="button" id="refresh" type="button" aria-label="Odśwież listę">Odśwież</button>
          <button class="button primary" id="import" type="button" hidden>Importuj JSON</button>
          <button class="button primary" id="github" type="button" hidden aria-expanded="false" aria-controls="github-form">Importuj z GitHuba</button>
          <input type="file" id="file" accept=".json,application/json" hidden>
        </header>
        <form id="github-form" class="github-form" hidden>
          <label for="github-url">Adres pliku JSON w GitHubie</label>
          <div class="github-row">
            <input id="github-url" type="url" required autocomplete="off" spellcheck="false" placeholder="https://github.com/esem22/.../blob/main/przepisy.json">
            <button type="submit" class="button primary" id="github-submit">Pobierz plik</button>
            <button type="button" class="button" id="github-close">Anuluj</button>
          </div>
          <p class="github-help">Publiczne repozytorium. Możesz wkleić adres pliku na GitHubie lub jego link Raw.</p>
        </form>
        <div id="status" role="status" hidden></div>
        <div class="workspace" id="workspace">
          <aside class="catalog">
            <div class="searchwrap">
              <label for="search">Szukaj przepisu</label>
              <input id="search" type="search" placeholder="Nazwa, kategoria, tag…" autocomplete="off">
              <div class="filters">
                <div><label for="category">Kategoria</label><select id="category"></select></div>
                <div><label for="subcategory">Podkategoria</label><select id="subcategory"></select></div>
              </div>
              <label class="favourite"><input type="checkbox" id="favorite"> Tylko ulubione</label>
            </div>
            <div class="catalog-meta"><span id="count"></span><span id="date"></span></div>
            <div id="list" class="recipe-list" role="listbox" aria-label="Lista przepisów"></div>
          </aside>
          <main class="reader" id="reader">
            <button type="button" class="button" id="back">← Powrót do listy</button>
            <div class="page" id="detail"></div>
          </main>
        </div>
      </div>`;
      this.initialized = true;
      for (const id of ["search", "favorite", "subcategory", "category"]) {
        this.$(id).addEventListener(id === "search" ? "input" : "change", () => this.renderList());
      }
      this.$("refresh").addEventListener("click", () => this.load(true));
      this.$("import").addEventListener("click", () => this.$("file").click());
      this.$("github").addEventListener("click", () => this.toggleGitHubForm(this.$("github-form").hidden));
      this.$("github-close").addEventListener("click", () => this.toggleGitHubForm(false));
      this.$("github-form").addEventListener("submit", event => {
        event.preventDefault();
        this.importGitHub(this.$("github-url").value);
      });
      this.$("file").addEventListener("change", () => {
        const file = this.$("file").files?.[0];
        this.$("file").value = "";
        if (file) this.importBackup(file);
      });
      this.$("back").addEventListener("click", () => {
        this.showDetail = false;
        this.$("workspace").classList.remove("detail-open");
      });
      this.renderFilters();
      this.placeholder("Wczytywanie przepisów…");
    }
    if (this._hass) {
      this.$("menu").hass = this._hass;
      this.$("menu").narrow = this._narrow;
      this.$("import").hidden = !this._hass.user?.is_admin;
      this.$("github").hidden = !this._hass.user?.is_admin;
      if (!this.loaded && !this.isLoading) this.load();
    }
  }

  $(id) { return this.shadowRoot.getElementById(id); }
  ws(command, params = {}) { return this._hass.callWS({ type: NS + "/" + command, ...params }); }
  status(message = "", error = false) {
    const el = this.$("status");
    el.textContent = message;
    el.classList.toggle("error", error);
    el.hidden = !message;
  }
  placeholder(text) { this.$("detail").replaceChildren(make("div", "empty", text)); }

  async load(refresh = false) {
    if (this.isLoading || !this._hass) return;
    this.isLoading = true;
    this.$("refresh").disabled = true;
    if (refresh) this.status("Odświeżanie…");
    try {
      this.data = await this.ws("list");
      this.loaded = true;
      this.renderFilters();
      this.renderList();
      if (this.selected && this.data.recipes.some(r => r.id === this.selected)) {
        await this.openRecipe(this.selected, this.showDetail);
      } else {
        this.selected = "";
        this.showDetail = false;
        this.$("workspace").classList.remove("detail-open");
        this.placeholder(this.data.recipes.length ? "Wybierz przepis z listy." : "Nie ma jeszcze przepisów. Zaimportuj kopię JSON Przepisnika.");
      }
      if (refresh) this.status("Lista została odświeżona.");
      else if (!this.importing) this.status("");
      return true;
    } catch (error) {
      this.loaded = true;
      this.status("Nie udało się wczytać przepisów: " + (error?.message || "błąd połączenia"), true);
      this.placeholder("Nie udało się wczytać danych. Użyj przycisku Odśwież.");
      return false;
    } finally {
      this.isLoading = false;
      this.$("refresh").disabled = this.importing;
    }
  }

  fillSelect(id, first, values) {
    const select = this.$(id);
    const current = select.value;
    select.replaceChildren(new Option(first, ""), ...values.map(v => new Option(v, v)));
    if (values.includes(current)) select.value = current;
  }
  renderFilters() {
    this.fillSelect("category", "Wszystkie", sortNames([...(this.data.categories || []), ...this.data.recipes.map(r => r.category)]));
    this.fillSelect("subcategory", "Wszystkie", sortNames([...(this.data.subcategories || []), ...this.data.recipes.map(r => r.subcategory)]));
    const date = this.data.imported_at;
    this.$("date").textContent = date ? "Import: " + new Date(date).toLocaleDateString("pl-PL") : "";
  }
  renderList() {
    const q = fold(this.$("search").value).trim();
    const cat = this.$("category").value;
    const sub = this.$("subcategory").value;
    const fav = this.$("favorite").checked;
    const rows = this.data.recipes.filter(r =>
      (!cat || r.category === cat) && (!sub || r.subcategory === sub) &&
      (!fav || r.fav === true) && (!q || fold([r.title, r.tags, r.category, r.subcategory].join(" ")).includes(q))
    ).sort((a,b) => collator.compare(a.title, b.title));
    this.$("count").textContent = rows.length + " / " + this.data.recipes.length;
    const list = this.$("list");
    list.replaceChildren();
    if (!rows.length) {
      list.append(make("div", "empty", this.data.recipes.length ? "Brak pasujących przepisów." : "Brak przepisów."));
      return;
    }
    for (const r of rows) {
      const b = make("button", "recipe-button");
      b.type = "button";
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", String(r.id === this.selected));
      b.append(make("span", "recipe-icon", this.data.formats?.[r.category]?.icon || "📖"));
      const copy = make("div","recipe-text");
      copy.append(make("div", "recipe-name", r.title));
      const meta = [r.category, r.subcategory].filter(Boolean).join(" · ");
      if (meta) copy.append(make("span", "recipe-meta", meta));
      b.append(copy);
      if (r.fav) b.append(make("span","favmark","★"));
      b.addEventListener("click", () => this.openRecipe(r.id, true));
      list.append(b);
    }
  }
  async openRecipe(id, reveal = true) {
    this.selected = id;
    this.showDetail = reveal;
    this.$("workspace").classList.toggle("detail-open", reveal);
    this.renderList();
    const token = ++this.detailToken;
    this.placeholder("Wczytywanie przepisu…");
    try {
      const recipe = await this.ws("detail", { recipe_id: id });
      if (token !== this.detailToken) return;
      this.renderRecipe(recipe);
      this.$("reader").scrollTop = 0;
      this.$("workspace").scrollTop = 0;
    } catch (error) {
      if (token === this.detailToken) this.placeholder("Nie udało się otworzyć przepisu. Odśwież listę.");
    }
  }
  renderRecipe(r) {
    const root = this.$("detail");
    root.replaceChildren();
    const hero = make("article", "hero");
    const eyebrow = make("div", "eyebrow");
    if (r.category) {
      const icon = this.data.formats?.[r.category]?.icon || "";
      eyebrow.append(make("span", "category-pill", [icon, r.category].filter(Boolean).join(" ")));
    }
    if (r.subcategory) eyebrow.append(make("span", "category-pill", r.subcategory));
    if (eyebrow.childElementCount) hero.append(eyebrow);
    hero.append(make("h2", "", r.title + (r.fav ? " ★" : "")));
    const facts = make("div", "facts");
    const addFact = (label, value) => {
      if (!value) return;
      const item = make("span","");
      item.append(make("strong","",label), document.createTextNode(value));
      facts.append(item);
    };
    addFact("Typ:", typeText(r.type));
    const units = { portions:"porcji", pieces:"szt.", servings:"porcji", persons:"osób" };
    if (r.servings) addFact("Ilość:", [r.servings, units[r.servingsUnit] || r.servingsUnit].filter(Boolean).join(" "));
    addFact("Przygotowanie:", timeText(r.prep || ""));
    addFact("Gotowanie:", timeText(r.cook || ""));
    if (facts.childElementCount) hero.append(facts);
    if (r.desc) hero.append(make("p","subtitle",r.desc));
    if (r.tags) hero.append(make("div","source","Tagi: " + r.tags));
    if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(r.photo || "")) {
      const photo = make("img","photo");
      photo.alt = r.title;
      photo.src = r.photo;
      photo.addEventListener("error", () => photo.remove());
      hero.append(photo);
    }
    root.append(hero);
    const grid = make("div","detail-grid");
    const ingredients = make("section","section");
    ingredients.append(make("h3","","Składniki"));
    let ilist = make("ul","ingredients");
    ingredients.append(ilist);
    for (const ing of r.ingredients || []) {
      if (ing.group) {
        if (ing.name) ingredients.append(make("h4","",ing.name));
        ilist = make("ul","ingredients");
        ingredients.append(ilist);
        continue;
      }
      const item = make("li","ingredient");
      const qty = [ing.qty,ing.unit].filter(Boolean).join(" ");
      if (qty) item.append(make("span","qty",qty));
      item.append(make("span","iname",ing.name));
      ilist.append(item);
    }
    if (!r.ingredients?.length) ingredients.append(make("p","empty","Brak zapisanych składników."));
    grid.append(ingredients);
    const steps = make("section","section");
    steps.append(make("h3","","Sposób przygotowania"));
    let n = 0;
    for (const s of r.steps || []) {
      if (s.group) {
        if (s.text) steps.append(make("h4","",s.text));
        continue;
      }
      const step = make("div","step");
      step.append(make("span","num",String(++n)));
      const body = make("div","");
      body.append(make("div","step-text",s.text));
      const params = make("div","params");
      for (const [label,val] of [["Czas",s.time],["Temperatura",s.temp],["Obroty",s.speed]]) {
        if (val) params.append(make("span","parameter",label + ": " + val));
      }
      if (s.reverse) params.append(make("span","parameter","Obroty wsteczne"));
      if (params.childElementCount) body.append(params);
      step.append(body);
      steps.append(step);
    }
    if (!r.steps?.length) steps.append(make("p","empty","Brak zapisanych etapów."));
    grid.append(steps);
    root.append(grid);
    if (r.notes) {
      const notes = make("section","section notes");
      notes.append(make("h3","","Uwagi"), make("div","notes-content",r.notes));
      root.append(notes);
    }
    if (r.source) {
      const source = make("div","source");
      source.append(document.createTextNode("Źródło: "));
      try {
        const url = new URL(r.source);
        if (!["http:","https:"].includes(url.protocol)) throw new Error();
        const link = make("a","",r.source);
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        source.append(link);
      } catch { source.append(document.createTextNode(r.source)); }
      root.append(source);
    }
  }
  toggleGitHubForm(open) {
    if (this.importing || !this._hass?.user?.is_admin) return;
    this.$("github-form").hidden = !open;
    this.$("github").setAttribute("aria-expanded", String(open));
    if (open) {
      if (!this.$("github-url").value && this.data.github_url) this.$("github-url").value = this.data.github_url;
      this.$("github-url").focus();
    }
  }
  setImporting(value) {
    this.importing = value;
    for (const id of ["import", "github", "github-submit", "github-url", "github-close"]) {
      this.$(id).disabled = value;
    }
    this.$("refresh").disabled = value || this.isLoading;
  }
  confirmImport(count) {
    const question = count === 0
      ? "Kopia jest pusta. Czy na pewno usunąć wszystkie przepisy z HA?"
      : "Zaimportować " + count + " przepisów? Kopia zastąpi całą dotychczasową listę w HA.";
    return window.confirm(question);
  }
  async finishImport(result) {
    this.selected = "";
    this.showDetail = false;
    this.detailToken++;
    this.$("workspace").classList.remove("detail-open");
    this.$("search").value = "";
    this.$("category").value = "";
    this.$("subcategory").value = "";
    this.$("favorite").checked = false;
    const loaded = await this.load();
    this.status("Zaimportowano " + result.count + " przepisów." + (loaded ? "" : " Użyj Odśwież, aby ponownie wczytać listę."), !loaded);
  }
  async importGitHub(url) {
    if (!this._hass?.user?.is_admin || this.importing) return;
    this.setImporting(true);
    let previewId = "";
    try {
      this.status("Pobieranie i sprawdzanie pliku z GitHuba…");
      const preview = await this.ws("github_preview", { url });
      previewId = preview.preview_id;
      if (!this.confirmImport(preview.count)) {
        await this.ws("github_cancel", { preview_id: previewId });
        previewId = "";
        this.status("Anulowano import. Dotychczasowe przepisy są bez zmian.");
        return;
      }
      this.status("Zapisywanie przepisów w HA…");
      const result = await this.ws("github_commit", { preview_id: previewId });
      previewId = "";
      this.$("github-url").value = preview.url;
      this.$("github-form").hidden = true;
      this.$("github").setAttribute("aria-expanded", "false");
      await this.finishImport(result);
    } catch (error) {
      if (previewId) {
        try { await this.ws("github_cancel", { preview_id: previewId }); } catch { /* expired */ }
      }
      this.status("Nie udało się zaimportować pliku z GitHuba: " + (error?.message || "błąd importu"), true);
    } finally {
      this.setImporting(false);
    }
  }
  async importBackup(file) {
    if (!this._hass?.user?.is_admin || this.importing) return;
    if (file.size > LIMIT) { this.status("Plik przekracza limit 40 MB.", true); return; }
    let raw, parsed;
    try {
      raw = await file.text();
      parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
      if (parsed.version !== 1 || !Array.isArray(parsed.recipes)) throw new Error();
    } catch { this.status("Wybierz poprawny plik kopii Przepisnika (JSON, wersja 1).", true); return; }
    const count = parsed.recipes.length;
    parsed = null;
    if (!this.confirmImport(count)) return;
    this.setImporting(true);
    let id = "";
    try {
      this.status("Rozpoczynanie importu…");
      id = (await this.ws("import_start")).upload_id;
      for (let pos = 0; pos < raw.length;) {
        let end = Math.min(raw.length, pos + 65535);
        if (end < raw.length && raw.charCodeAt(end - 1) >= 0xD800 && raw.charCodeAt(end - 1) <= 0xDBFF) end--;
        await this.ws("import_chunk", { upload_id: id, chunk: raw.slice(pos,end) });
        pos = end;
        this.status("Importowanie… " + Math.floor(100 * pos / raw.length) + "%");
      }
      this.status("Zapisywanie przepisów w HA…");
      const result = await this.ws("import_finish", { upload_id: id });
      id = "";
      await this.finishImport(result);
    } catch (error) {
      if (id) {
        try { await this.ws("import_cancel", { upload_id: id }); } catch { /* expired */ }
      }
      this.status("Nie udało się zaimportować kopii: " + (error?.message || "błąd importu"), true);
    } finally {
      this.setImporting(false);
    }
  }
}

if (!customElements.get("przepisnik-panel")) customElements.define("przepisnik-panel", PrzepisnikPanel);
