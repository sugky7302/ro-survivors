const copy = {
  title: ["Partida en la nube", "Cloud save", "雲端存檔", "Save na nuvem", "クラウドセーブ"],
  close: ["Cerrar", "Close", "關閉", "Fechar", "閉じる"],
  cancel: ["Cancelar", "Cancel", "取消", "Cancelar", "キャンセル"],
  email: ["Correo electrónico", "Email", "電子郵件", "E-mail", "メールアドレス"],
  code: ["Código de verificación", "Verification code", "驗證碼", "Código de verificação", "確認コード"],
  send: ["Enviar código", "Send code", "寄送驗證碼", "Enviar código", "コードを送信"],
  verify: ["Entrar", "Sign in", "登入", "Entrar", "ログイン"],
  changeEmail: ["Cambiar correo", "Change email", "更換信箱", "Alterar e-mail", "メールアドレスを変更"],
  signOut: ["Cerrar sesión", "Sign out", "登出", "Sair", "ログアウト"],
  loginHint: ["Usa el mismo correo en cada dispositivo.", "Use the same email on each device.", "請在每台裝置使用同一個信箱登入。", "Use o mesmo e-mail em cada dispositivo.", "各端末で同じメールアドレスを使ってください。"],
  sender: ["El correo llegará de {sender}.", "The verification email comes from {sender}.", "驗證信的寄件者會顯示為 {sender}。", "O e-mail chegará de {sender}.", "確認メールの差出人は {sender} です。"],
  sent: ["Código enviado a {email}.", "Code sent to {email}.", "驗證碼已寄到 {email}。", "Código enviado para {email}.", "{email} に確認コードを送信しました。"],
  refresh: ["Actualizar", "Refresh", "重新整理", "Atualizar", "更新"],
  noBackup: ["Aún no hay un respaldo en la nube.", "No cloud backup yet.", "目前沒有雲端備份。", "Ainda não há backup na nuvem.", "クラウドにバックアップはまだありません。"],
  latest: ["Respaldo en la nube · {date}", "Cloud backup · {date}", "雲端備份時間 · {date}", "Backup na nuvem · {date}", "クラウドバックアップ · {date}"],
  manual: ["Sube un respaldo antes de cambiar de dispositivo.", "Back up here before switching devices.", "換裝置前請先上傳最新進度。", "Faça um backup antes de trocar de dispositivo.", "端末を替える前にここでバックアップしてください。"],
  upload: ["Subir progreso", "Back up this device", "備份這台裝置", "Fazer backup deste dispositivo", "この端末をバックアップ"],
  restore: ["Restaurar respaldo", "Restore backup", "還原雲端備份", "Restaurar backup", "バックアップを復元"],
  replaceCloud: ["Reemplazar respaldo", "Replace cloud backup", "覆蓋雲端備份", "Substituir backup", "クラウドのバックアップを上書き"],
  restoreConfirm: ["Respaldar y restaurar", "Back up and restore", "備份並還原", "Fazer backup e restaurar", "バックアップして復元"],
  localPreview: ["Partida de este navegador", "Save on this device", "這台裝置的存檔", "Save deste dispositivo", "この端末のセーブ"],
  restoreWarning: ["Se descargará una copia antes de reemplazar la partida de este navegador.", "A copy will download before the save in this browser is replaced.", "確認後會先下載原有存檔，再以雲端備份取代這個瀏覽器的進度。", "Uma cópia será baixada antes de substituir o save deste navegador.", "このブラウザーのセーブを置き換える前にコピーをダウンロードします。"],
  download: ["Descargar copia anterior", "Download previous save", "下載還原前的存檔", "Baixar save anterior", "復元前のセーブをダウンロード"],
  busy: ["Conectando…", "Working…", "處理中…", "Processando…", "処理中…"],
  completeUpload: ["Respaldo en la nube guardado.", "Cloud backup saved.", "已儲存雲端備份。", "Backup salvo na nuvem.", "クラウドにバックアップしました。"],
  completeRestore: ["Partida restaurada en este navegador.", "Save restored in this browser.", "已在這個瀏覽器還原存檔。", "Save restaurado neste navegador.", "このブラウザーにセーブを復元しました。"],
  connection: ["No se pudo acceder a la nube. Inténtalo de nuevo.", "Could not access cloud saves. Try again.", "無法連線至雲端存檔。請再試一次。", "Falha ao acessar a nuvem. Tente novamente.", "クラウドに接続できませんでした。もう一度お試しください。"],
  emailError: ["No se pudo enviar el código. Revisa el correo o inténtalo más tarde.", "Could not send the code. Check the address or try again later.", "無法寄送驗證碼。請確認信箱或稍後再試。", "Falha ao enviar o código. Confira o e-mail ou tente mais tarde.", "コードを送信できませんでした。アドレスを確認するか、しばらくしてからお試しください。"],
  rateLimit: ["Demasiadas solicitudes. Inténtalo más tarde.", "Too many requests. Try again later.", "操作過於頻繁，請稍後再試。", "Muitas solicitações. Tente mais tarde.", "操作が多すぎます。しばらくしてからお試しください。"],
  challengeFailed: ["No se completó la verificación. Inténtalo de nuevo.", "Verification failed. Please try again.", "未完成人機驗證，請再試一次。", "A verificação falhou. Tente novamente.", "認証できませんでした。もう一度お試しください。"],
  assetsRejected: ["Progreso no válido. Se conservaron ambas partidas.", "Progress failed validation. Both saves were kept.", "進度未通過檢查，本機和雲端存檔均已保留。", "Progresso inválido. Ambos os saves foram mantidos.", "進行状況を確認できません。両方のセーブを保持しました。"],
  invalidCode: ["El código no es válido o ha caducado. Revísalo o pide otro.", "The code is invalid or expired. Check it or request another.", "驗證碼錯誤或已過期。請確認或重新索取。", "Código inválido ou expirado. Confira ou solicite outro.", "コードが無効か期限切れです。確認するか、再送信してください。"],
  uploadConflict: ["El respaldo cambió en otro dispositivo. Revisa la fecha antes de volver a subir.", "Another device updated the backup. Review the new date before backing up again.", "另一台裝置已更新備份。請確認最新時間，再重新上傳。", "Outro dispositivo atualizou o backup. Confira a data antes de enviar de novo.", "別の端末でバックアップが更新されました。日時を確認してからやり直してください。"],
  invalidSave: ["La partida no es compatible con esta versión.", "This save is incompatible with this version.", "這份存檔與目前版本不相容。", "O save é incompatível com esta versão.", "現在のバージョンではこのセーブを使用できません。"],
  emptyLocal: ["No hay progreso en este navegador para subir.", "There is no progress in this browser to back up.", "這個瀏覽器目前沒有可備份的進度。", "Não há progresso neste navegador para salvar.", "このブラウザーにはバックアップできる進捗がありません。"],
  localChanged: ["La partida local cambió. Revisa de nuevo el respaldo.", "The local save changed. Preview the backup again.", "本機進度已變更，請重新預覽備份。", "O save local mudou. Revise o backup novamente.", "ローカルセーブが変更されました。もう一度バックアップを確認してください。"],
  localWrite: ["No se pudo restaurar la partida en este navegador.", "Could not restore the save in this browser.", "無法在這個瀏覽器還原存檔。", "Falha ao restaurar o save neste navegador.", "このブラウザーにセーブを復元できませんでした。"],
};

const table = "ro_cloud_saves";
const metadata = "revision,updated_at";
const configUrl = new URL("./cloud-save-config.json", import.meta.url);

async function loadConfig() {
  try {
    const response = await fetch(configUrl);
    if (!response.ok) return null;
    const {supabaseUrl, publishableKey, emailSender, allowedOrigins} = await response.json();
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    if (allowedOrigins !== undefined && !local &&
        (!Array.isArray(allowedOrigins) || !allowedOrigins.includes(location.origin))) return null;
    const url = new URL(supabaseUrl);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return null;
    if (typeof publishableKey !== "string") return null;
    const key = publishableKey.startsWith("sb_publishable_")
      || /^[\w-]+\.[\w-]+\.[\w-]+$/.test(publishableKey)
      && JSON.parse(atob(publishableKey.split(".")[1].replaceAll("-", "+").replaceAll("_", "/"))).role === "anon";
    if (!key) return null;
    return {
      url: url.href.replace(/\/$/, ""), publishableKey, emailSender, sharedPassword,
      emailRedirectTo, emailSubject, friendsEnabled: friendsEnabled === true,
      saveProtection: settings.saveProtection === true,
      liveHandoff: settings.liveHandoff === true,
      turnstileSiteKey: settings.turnstileSiteKey,
      signupEmailSubject: settings.signupEmailSubject || emailSubject,
      resetEmailRedirectTo: settings.resetEmailRedirectTo || emailRedirectTo,
      resetEmailSubject: settings.resetEmailSubject || emailSubject,
    };
  } catch {
    return null;
  }
}

function check({data, error}) {
  if (error) throw error;
  return data;
}

async function writeBackup(client, owner, revision, save) {
  const rows = client.from(table);
  if (!revision) {
    const result = await rows.insert({owner_id: owner, save}).select(metadata).single();
    return result.error?.code === "23505" ? null : check(result);
  }
  return check(await rows.update({save}).eq("owner_id", owner).eq("revision", revision)
    .select(metadata).maybeSingle());
}

export async function installCloudSave({translate, canManage, readLocal, snapshot, validate, summarize, restore}) {
  const dialog = document.getElementById("cloud-save");
  if (!dialog) return;
  const config = await loadConfig();
  if (!config) return;

  document.body.classList.add("cloud-save-enabled");
  document.querySelector('#splash [data-sp-tab="guest"]').click();
  const openers = [document.getElementById("sp-cloud"), document.getElementById("save-cloud")];
  const title = dialog.querySelector("h2");
  const close = document.getElementById("cloud-save-close");
  const content = document.getElementById("cloud-save-content");
  const actions = document.getElementById("cloud-save-actions");
  const status = document.getElementById("cloud-save-status");
  const download = document.getElementById("cloud-save-download");
  let client, user, remote, preview, pendingEmail, backupLink, notice;
  let address = "";
  let accountView = "password";
  let playerId;
  let passwordProof;
  let recovery, verification;
  let retryUploadAt = 0;
  let busy = false;
  let dialogGeneration = 0;

  function label(key, values = {}) {
    return translate(...copy[key]).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  }

  function paragraph(key, values, parent = content) {
    const p = document.createElement("p");
    p.textContent = label(key, values);
    parent.append(p);
  }

  function action(key, onClick, {primary = false, parent = actions, form} = {}) {
    const button = document.createElement("button");
    button.type = form ? "submit" : "button";
    if (form) button.setAttribute("form", form.id);
    button.className = primary ? "ro-btn primary" : "ro-btn";
    button.textContent = label(key);
    button.disabled = busy;
    if (onClick) button.onclick = onClick;
    parent.append(button);
  }

  function render() {
    title.textContent = label("title");
    close.textContent = label("close");
    for (const button of openers) button.textContent = label("title");
    if (!dialog.open) return;
    const focus = dialog.contains(document.activeElement) && ![title, close].includes(document.activeElement);
    content.replaceChildren();
    actions.replaceChildren();
    download.replaceChildren();
    status.textContent = busy ? label("busy") : notice ? label(notice.key) : "";
    status.toggleAttribute("data-error", !busy && Boolean(notice?.error));

    if (!client) {
      action("refresh", () => run(connect));
    } else if (!user) {
      renderLogin();
    } else if (preview) {
      renderPreview();
    } else {
      renderAccount();
    }
    if (backupLink) {
      backupLink.textContent = label("download");
      download.append(backupLink);
    }
    if (focus || !dialog.contains(document.activeElement)) {
      (content.querySelector("input:enabled") ?? title).focus();
    }
  }

  function accountPanel() {
    if (dialog.open) return dialog;
    if (splashTab !== "guest") return splashPanels[splashTab];
  }

  function resetAccountView() {
    accountGeneration++;
    verification?.abort();
    historyRows = undefined;
    clearRecovery();
    preview = pendingEmail = backupLink = notice = undefined;
    accountView = user ? "account" : splashTab === "register" ? "register" : "password";
    address = "";
    content.replaceChildren();
    actions.replaceChildren();
    download.replaceChildren();
  }

  function selectSplashTab(value) {
    if (value === splashTab) return;
    splashTab = value;
    resetAccountView();
    for (const tab of tabs) {
      const key = tab.dataset.cloudTab;
      const selected = key === value;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      splashPanels[key].hidden = !selected;
    }
    // The title tabs and the in-game dialog use the same account form.
    if (value === "guest") {
      dialog.insertBefore(formBody, footer);
      footer.append(actions);
    } else {
      splashPanels[value].append(formBody, actions);
    }
    render();
    if (value !== "guest" && !client) void run(connect);
  }

  function finishSplashSignIn(generation) {
    if (splashTab !== "guest" && accountGeneration === generation) {
      selectSplashTab("guest");
      guestTab.focus({preventScroll: true});
    }
  }

  function showAccountView(view) {
    clearRecovery();
    accountView = view;
    pendingEmail = undefined;
    notice = undefined;
    render();
  }

  function formFor(id, submit) {
    const form = document.createElement("form");
    form.id = id;
    form.onsubmit = event => {
      event.preventDefault();
      if (!busy) submit(new FormData(form));
    };
    content.append(form);
    return form;
  }

  function field(form, key, attributes = {}) {
    const labelElement = document.createElement("label");
    const input = document.createElement("input");
    labelElement.textContent = label(key);
    input.name = key;
    input.required = true;
    input.disabled = busy;
    input.spellcheck = false;
    for (const [name, value] of Object.entries(attributes)) input.setAttribute(name, value);
    labelElement.append(input);
    form.append(labelElement);
    return input;
  }

  function emailField(form) {
    const input = field(form, "email", {type: "email", autocomplete: "username"});
    input.value = address;
    input.oninput = () => { address = input.value; };
  }

  function renderLogin() {
    const verifying = Boolean(pendingEmail);
    paragraph(verifying ? "sent" : "loginHint", {email: pendingEmail});
    if (typeof config.emailSender === "string" && config.emailSender) {
      paragraph("sender", {sender: config.emailSender});
    }
    const form = document.createElement("form");
    form.id = "cloud-save-login";
    const field = document.createElement("label");
    field.textContent = label(verifying ? "code" : "email");
    const input = document.createElement("input");
    input.required = true;
    input.disabled = busy;
    input.spellcheck = false;
    if (verifying) {
      input.inputMode = "numeric";
      input.autocomplete = "one-time-code";
      input.pattern = "[0-9]{6,10}";
      input.maxLength = 10;
    } else {
      input.type = "email";
      input.autocomplete = "email";
      input.value = address;
      input.oninput = () => { address = input.value; };
    }
    field.append(input);
    form.append(field);
    content.append(form);
    form.onsubmit = event => {
      event.preventDefault();
      if (!busy) {
        if (verifying) void run(() => verify(input.value), "invalidCode");
        else void run(sendCode, "emailError");
      }
    };
    if (verifying) {
      action("changeEmail", () => { pendingEmail = undefined; notice = undefined; render(); });
      action("send", () => run(sendCode, "emailError"));
    }
    action(verifying ? "verify" : "send", null, {primary: true, form});
  }

  function cloudDate(row) {
    return new Date(row.updated_at).toLocaleString(document.documentElement.lang);
  }

  function renderAccount() {
    const identity = document.createElement("p");
    identity.textContent = user.email;
    content.append(identity);
    if (remote) paragraph("latest", {date: cloudDate(remote)});
    if (remote === null) paragraph("noBackup");
    paragraph("manual");
    action("signOut", () => run(signOut));
    action("refresh", () => run(() => loadRemote(user.id)));
    if (remote) action("restore", () => run(previewRestore));
    if (remote !== undefined) action("upload", () => run(previewUpload, "invalidSave"), {primary: true});
  }

  function renderPreview() {
    if (preview.mode === "restore" || remote) paragraph("latest", {date: cloudDate(preview.row)});
    if (preview.mode === "upload") paragraph("localPreview");
    content.append(summarize(preview.save));
    if (preview.mode === "restore") paragraph("restoreWarning");
    action("cancel", () => { preview = undefined; render(); });
    action(preview.mode === "restore" ? "restoreConfirm" : remote ? "replaceCloud" : "upload",
      () => run(confirmPreview, preview.mode === "restore" ? "localWrite" : "connection"), {primary: true});
  }

  function result(key, error = false) {
    notice = {key, error};
  }

  function guardError(error) {
    if (error?.status === 429 || error?.code === "PT429") return "rateLimit";
    if (error?.code === "PT422") return "assetsRejected";
    if (error?.code === "weak_password") return "passwordRule";
    if (error?.code?.startsWith?.("captcha_")) return "challengeFailed";
  }

  async function captchaToken(action) {
    if (!config.turnstileSiteKey) return;
    const controller = verification = new AbortController();
    try {
      const {challenge} = await import("./cloud-challenge.js");
      return await challenge(config.turnstileSiteKey, action, status, controller.signal);
    } catch {
      controller.signal.throwIfAborted();
      throw Object.assign(new Error("Verification failed"), {code: "captcha_failed"});
    } finally {
      verification = undefined;
    }
  }

  async function run(work, fallback = "connection") {
    if (busy) return;
    busy = true;
    notice = undefined;
    render();
    try {
      await work();
    } catch (error) {
      if (error?.name !== "AbortError") result(guardError(error) ?? fallback, true);
    } finally {
      busy = false;
      render();
    }
  }

  function setUser(next) {
    if (user?.id !== next?.id) {
      play?.reset(next?.id);
      clearTimeout(urgentTimer);
      urgentTimer = undefined;
      urgentPending = false;
      lastUpload = retryUploadAt = 0;
      historyRows = undefined;
      friends?.reset();
      clearRecovery();
      authGeneration++;
      lastSync = 0;
      lastLocal = undefined;
      syncState = undefined;
      remote = undefined;
      preview = undefined;
      pendingEmail = undefined;
      notice = undefined;
      backupLink = undefined;
    }
    user = next;
    document.body.classList.toggle("cloud-player", Boolean(user));
    renderProfileName();
  }

  async function createAccountClient(auth) {
    const {createClient} = await import("./vendor/supabase-client.js");
    return createClient(config.url, config.publishableKey, {
      auth: {detectSessionInUrl: false, flowType: "pkce", ...auth},
      global: {fetch: (url, init) => {
        const timeout = AbortSignal.timeout(String(url).includes("/auth/v1/") ? 16000 : 10000);
        const signal = init?.signal && AbortSignal.any ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(url, {...init, signal});
      }},
    });
  }

  async function connect() {
    if (!client) {
      const {createClient} = await import("./vendor/supabase-client.js");
      const storageKey = `ro-survivors.cloud-auth.v1:${config.url}:${new URL(".", document.baseURI).pathname}`;
      client = createClient(config.url, config.publishableKey, {
        auth: {storageKey, detectSessionInUrl: false, flowType: "pkce"},
      });
      client.auth.onAuthStateChange((_, session) => {
        const changed = user?.id !== session?.user?.id;
        setUser(session?.user);
        if (changed && !busy) render();
      });
    }
    const {session} = check(await client.auth.getSession());
    setUser(session?.user);
    if (user) await onSignedIn();
  }

  async function onSignedIn() {
    const profile = loadPlayerId().catch(() => {});
    await synchronize(true);
    if (dialog.open) await profile;
  }

  async function loginWithPassword(email, password) {
    const generation = accountGeneration;
    const {session} = check(await client.auth.signInWithPassword({email, password}));
    if (!session?.user) throw new Error("Missing session");
    setUser(session.user);
    address = "";
    await onSignedIn();
    finishSplashSignIn(generation);
  }

  async function registerAccount(email, password) {
    const generation = accountGeneration;
    const {session} = check(await client.auth.signUp({email, password, options: {
      emailRedirectTo: config.emailRedirectTo, captchaToken: await captchaToken("signup"),
    }}));
    if (session?.user) {
      setUser(session.user);
      address = "";
      await onSignedIn();
      finishSplashSignIn(generation);
    } else if (accountPanel() && accountGeneration === generation && !user) {
      pendingEmail = email;
    }
  }

  async function sendCode() {
    const verifyPassword = accountView === "verifyPassword";
    const email = (pendingEmail ?? (verifyPassword ? user.email : address)).trim();
    const generation = accountGeneration;
    const owner = user?.id;
    const current = () => accountPanel() && accountGeneration === generation && user?.id === owner;
    const emailRedirectTo = accountView === "resetPassword" ? config.resetEmailRedirectTo : config.emailRedirectTo;
    if (accountView === "register") {
      check(await client.auth.resend({type: "signup", email, options: {emailRedirectTo, captchaToken: await captchaToken("resend")}}));
    } else if (verifyPassword || accountView === "resetPassword") {
      // Supabase issues a session when a code is verified. Keep recovery
      // separate from the game session, cloud sync and other browser tabs.
      if (!verifyPassword && !recovery) {
        const {auth} = await createAccountClient({
          storageKey: storageKey + ":recovery", persistSession: false, autoRefreshToken: false,
        });
        if (!current()) return auth.dispose();
        recovery = {auth};
      }
      const auth = verifyPassword ? client.auth : recovery.auth;
      check(await auth.signInWithOtp({email, options: {shouldCreateUser: false, emailRedirectTo, captchaToken: await captchaToken("otp")}}));
    } else {
      return;
    }
    if (current()) pendingEmail = email;
  }

  function clearRecovery() {
    if (!recovery) return;
    const {auth} = recovery;
    recovery = undefined;
    void auth.signOut({scope: "local"}).finally(() => auth.dispose());
  }

  async function verify(token) {
    const signedIn = check(await client.auth.verifyOtp({email: pendingEmail, token: token.trim(), type: "email"}));
    setUser(signedIn.session?.user);
    if (!user) throw new Error("Missing session");
    address = "";
    try {
      await loadRemote(user.id);
    } catch {
      result("connection", true);
    }
  }

  async function signOut() {
    check(await client.auth.signOut({scope: "local"}));
    setUser(undefined);
    address = "";
  }

  function readRemote(owner, fields = metadata) {
    return client.from(table).select(fields).eq("owner_id", owner).maybeSingle();
  }

  async function loadRemote(owner) {
    const row = check(await readRemote(owner));
    if (user?.id === owner) remote = row;
  }

  function readBase() {
    try {
      const saved = JSON.parse(localStorage.getItem(baseKey) ?? "null");
      return typeof saved?.owner === "string" && typeof saved.revision === "string"
        && /^[a-f0-9]{64}$/.test(saved.digest) ? saved : null;
    } catch {
      return null;
    }
  }

  function remember(owner, row, digest) {
    retryUploadAt = 0;
    const record = JSON.stringify({owner, revision: row.revision, digest});
    if (localStorage.getItem(baseKey) !== record) localStorage.setItem(baseKey, record);
    remote = row;
    syncState = {key: "synced"};
  }

  async function flushForHandoff() {
    if (busy || preview || historyRows || !user || !navigator.onLine) return false;
    const generation = authGeneration;
    if (syncPromise) await syncPromise;
    if (busy || generation !== authGeneration || !play.valid()) return false;
    checkpointRun();
    clearTimeout(urgentTimer);
    urgentTimer = undefined;
    urgentPending = false;
    // Flush pending data immediately, reusing the lease and revision when fresh.
    await synchronize(false, true);
    return generation === authGeneration && play.valid() && lastLocal &&
      sameProgress(lastLocal, readLocal()) && (!syncState || syncState.key === "synced");
  }

  function synchronize(force = false, important = false) {
    if (syncPromise) return syncPromise;
    if (!user) return;
    if (!navigator.onLine) {
      play?.offline();
      if (syncState?.key !== "syncOffline") {
        syncState = {key: "syncOffline"};
        render();
      }
      return;
    }

    const owner = user.id;
    const auth = authGeneration;
    const current = () => user?.id === owner && authGeneration === auth;
    let checked = false;
    const work = async () => {
      const entries = readLocal();
      const unchanged = lastLocal && sameProgress(entries, lastLocal);
      if (play && !force && !play.due()) {
        if (!play.valid() || unchanged || (!important && Date.now() - lastSync < 12000)) return;
      } else if (!play && !force && unchanged && Date.now() - lastSync < remoteInterval) return;
      checked = true;
      const previousState = syncState;
      syncState = {key: "syncBusy"};
      render();

      let row;
      if (play) {
        row = force || play.due() || remote === undefined ? await play.claim() : remote;
        if (!current()) return;
        if (row === undefined) {
          syncState = {key: "deviceLocked", error: true};
          return;
        }
        if (!force && unchanged && row?.revision === remote?.revision &&
            (previousState?.key === "synced" || previousState?.key === "syncConflict")) {
          syncState = previousState;
          return;
        }
      } else {
        row = check(await readRemote(owner));
      }
      if (!current()) return;
      lastLocal = entries;
      lastSync = Date.now();
      const local = snapshot(entries);
      const digest = await progressDigest(local.data);
      const base = readBase();
      if (!current()) return;

      let cloudSave, cloudDigest;
      if (row && base?.owner === owner && row.revision === base.revision) {
        cloudDigest = base.digest;
      } else if (row) {
        const full = check(await readRemote(owner, metadata + ",save"));
        if (!current()) return;
        if (full) {
          const {save, ...info} = full;
          row = info;
          cloudSave = validateForSync(save);
          if (!cloudSave) return;
          cloudDigest = await progressDigest(cloudSave.data);
        } else {
          row = null;
        }
      }

      if (!current() || !sameProgress(entries, readLocal())) {
        lastSync = 0;
        if (current()) queueImportant();
        return;
      }
      remote = row;
      const decision = reconcileProgress({owner, base, local: digest,
        cloud: row && {...row, digest: cloudDigest},
        // An explicit deletion of the last character on an already synced device
        // is progress too. A fresh browser can have only default-valued save keys.
        hasLocal: hasLocal(local) || Boolean(base?.owner === owner && entries.size)});
      if (decision === "conflict") {
        syncState = {key: "syncConflict", error: true};
        if (play && !canManage()) play.reload();
      } else if (decision === "adopt") {
        remember(owner, row, digest);
      } else if (decision === "upload") {
        if (!force && Date.now() < retryUploadAt) {
          lastLocal = undefined;
          syncState = previousState;
          return;
        }
        const valid = validateForSync(local);
        if (!valid) return;
        lastUpload = Date.now();
        const written = play ? await play.commit(row?.revision, valid) : await writeBackup(client, owner, row?.revision, valid);
        if (!current()) return;
        if (written) remember(owner, written, digest);
        else {
          lastSync = 0;
          remote = undefined;
          syncState = {key: "syncConflict", error: true};
        }
      } else if (decision === "restore") {
        if (!canRestore() || document.visibilityState !== "visible") {
          syncState = {key: "syncPending"};
          if (play && !canManage()) play.reload();
          return;
        }
        const mayApply = () => current() && canRestore() && document.visibilityState === "visible" && (!play || play.valid());
        const peers = navigator.locks ? (await navigator.locks.query()).held.filter(lock => lock.name === `${baseKey}:tab`) : [];
        if (!mayApply() || peers.length > 1) {
          syncState = {key: peers.length > 1 ? "syncTab" : "syncPending"};
          return;
        }
        if (!cloudSave) {
          const full = check(await readRemote(owner, metadata + ",save"));
          if (full?.revision !== row.revision || !mayApply()) {
            lastSync = 0;
            return;
          }
          cloudSave = validateForSync(full.save);
          if (!cloudSave) return;
        }
        await restore(cloudSave, entries, mayApply);
        if (current()) remember(owner, row, cloudDigest);
      } else {
        syncState = undefined;
      }
    };

    syncPromise = Promise.resolve().then(() => navigator.locks && !play
      ? navigator.locks.request(`${baseKey}:sync`, {ifAvailable: true}, lock => lock && work())
      : work()
    ).catch(error => {
      if (current()) {
        lastLocal = undefined;
        const key = guardError(error);
        if (key) retryUploadAt = Date.now() + 60000;
        else remote = undefined;
        syncState = {key: key ?? (navigator.onLine ? "connection" : "syncOffline"), error: true};
      }
    }).finally(() => {
      syncPromise = undefined;
      if (current() && checked) play?.ready(syncState?.key === "connection");
      if (checked) render();
      if (urgentPending && !busy) queueImportant();
    });
    return syncPromise;
  }

  function validateForSync(save) {
    try {
      return validate(save);
    } catch {
      syncState = {key: "invalidSave", error: true};
      return null;
    }
  }

  function queueImportant() {
    if (!user || !navigator.onLine || (play && (!play.valid() || play.transferring()))) return;
    urgentPending = true;
    if (busy || syncPromise || urgentTimer !== undefined) return;
    // Take the snapshot after the whole event (inventory, character, pets)
    // and coalesce rapid bursts without resetting the trailing deadline.
    urgentTimer = setTimeout(() => {
      urgentTimer = undefined;
      if (busy || syncPromise) return;
      urgentPending = false;
      if (!preview && !historyRows) void synchronize(false, true);
    }, Math.max(0, lastUpload + 2000 - Date.now()));
  }

  function scheduleSync(event) {
    if (!user || busy || play?.transferring()) return;
    if (play && document.hidden && !play.valid()) return;
    if (play && (preview || historyRows || (accountPanel() && accountView !== "account"))) {
      if (play.due() && !document.hidden && navigator.onLine) {
        void play.claim().then(() => play.ready()).catch(() => {});
      }
      return;
    }
    if (!preview && (!accountPanel() || accountView === "account")
        && (document.visibilityState === "visible" || event?.type === "visibilitychange")) {
      const returnedToMenu = syncState?.key === "syncPending" && canRestore();
      void synchronize(returnedToMenu || event?.type === "online" || event?.type === "visibilitychange");
    }
  }

  function previewUpload() {
    const save = snapshot(readLocal());
    if (!save) {
      result("emptyLocal", true);
      return;
    }
    preview = {mode: "upload", save: validate(save), owner: user.id, row: remote};
  }

  async function previewRestore() {
    const owner = user.id;
    const generation = dialogGeneration;
    const previous = readLocal();
    const row = check(await readRemote(owner, metadata + ",save"));
    if (!dialog.open || dialogGeneration !== generation || user?.id !== owner) return;
    if (!row) {
      remote = null;
      return;
    }
    const {save, ...latest} = row;
    remote = latest;
    try {
      preview = {mode: "restore", owner, row: latest, save: validate(save), previous};
    } catch {
      result("invalidSave", true);
    }
  }

  async function confirmPreview() {
    const selected = preview;
    if (user?.id !== selected.owner || !canManage()) return;
    preview = undefined;
    if (selected.mode === "restore") {
      const current = readLocal();
      if (current.size !== selected.previous.size ||
          [...current].some(([key, value]) => selected.previous.get(key) !== value)) {
        result("localChanged", true);
        return;
      }
      restore(selected.save, current, link => { backupLink = link; });
      result("completeRestore");
      return;
    }
    const row = await writeBackup(client, selected.owner, selected.row?.revision, selected.save);
    if (user?.id !== selected.owner) return;
    if (row) {
      remote = row;
      result("completeUpload");
    } else {
      remote = undefined;
      try {
        await loadRemote(selected.owner);
      } finally {
        if (user?.id === selected.owner) result("uploadConflict", true);
      }
    }
  }

  close.onclick = () => dialog.close();
  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.addEventListener("close", () => {
    dialogGeneration++;
    preview = undefined;
    pendingEmail = undefined;
    backupLink = undefined;
    address = "";
    notice = undefined;
  });
  for (const button of openers) {
    button.hidden = false;
    button.onkeydown = event => event.stopPropagation();
    button.onclick = () => {
      if (!canManage() || dialog.open) return;
      dialog.showModal();
      title.focus();
      render();
      void run(connect);
    };
  }
  window.addEventListener("ro-lang", render);
  render();
}
