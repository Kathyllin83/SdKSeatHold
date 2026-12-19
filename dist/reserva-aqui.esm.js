const a = "https://engine.reservaqui.io";
class q {
  constructor(e) {
    this.iframe = null, this.messageHandler = null, this.iframeOrigin = "", this.categories = [], this.holdTokenRefreshTimer = null, this.config = e, this.holdToken = e.holdToken ?? null, this.holdTokenExpiresAt = e.holdTokenExpiresAt ?? null;
  }
  render() {
    const e = document.getElementById(this.config.divId);
    if (!e)
      throw new Error(`[ReservaAqui] Element #${this.config.divId} not found.`);
    const s = this.buildEmbedUrl();
    this.iframeOrigin = new URL(a).origin;
    const t = document.createElement("iframe");
    return t.src = s, t.style.width = this.resolveSize(this.config.width, "100%"), t.style.height = this.resolveSize(this.config.height, "600px"), t.style.border = "none", t.allow = "fullscreen", this.iframe = t, e.innerHTML = "", e.appendChild(t), this.messageHandler = (i) => {
      var o;
      i.origin !== this.iframeOrigin || i.source !== ((o = this.iframe) == null ? void 0 : o.contentWindow) || this.handleMessage(i.data);
    }, window.addEventListener("message", this.messageHandler), this;
  }
  destroy() {
    this.messageHandler && (window.removeEventListener("message", this.messageHandler), this.messageHandler = null), this.holdTokenRefreshTimer && (clearTimeout(this.holdTokenRefreshTimer), this.holdTokenRefreshTimer = null), this.iframe && (this.iframe.remove(), this.iframe = null);
  }
  setSelectedObjects(e) {
    this.send({ type: "reserva-aqui:set_selected_objects", labels: e });
  }
  holdCreated(e, s) {
    this.send({
      type: "reserva-aqui:hold_created",
      holdToken: e,
      expiresAt: s
    });
  }
  releaseHold() {
    this.send({ type: "reserva-aqui:release_hold" });
  }
  updateHoldToken(e, s) {
    const t = e !== this.holdToken;
    this.holdToken = e, s != null ? this.holdTokenExpiresAt = s : t && (this.holdTokenExpiresAt = null), this.scheduleHoldTokenRefresh(), this.send({ type: "reserva-aqui:update_session", holdToken: e, expiresAt: s });
  }
  requestState() {
    this.send({ type: "reserva-aqui:request_state" });
  }
  setPricing(e) {
    this.send({ type: "reserva-aqui:set_pricing", pricing: e });
  }
  async createHoldToken() {
    return this.requestHoldToken("created");
  }
  async refreshHoldToken() {
    return this.requestHoldToken("updated");
  }
  async requestHoldToken(e) {
    var o, r, n, h;
    const s = await fetch(`${this.getApiBaseUrl()}/api/session-tokens`, {
      method: "POST",
      credentials: "include",
      headers: this.buildHeaders(!1, void 0, !0)
    }), t = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError("createHoldToken", s.status, t);
    const i = { holdToken: t.session_token, expiresAt: t.expires_at };
    return this.holdToken = i.holdToken, this.holdTokenExpiresAt = i.expiresAt, this.scheduleHoldTokenRefresh(), this.syncIframeSession(i.holdToken, i.expiresAt), e === "created" ? (r = (o = this.config).onHoldTokenCreated) == null || r.call(o, i.holdToken, i.expiresAt) : (h = (n = this.config).onHoldTokenUpdated) == null || h.call(n, i.holdToken, i.expiresAt), i;
  }
  async ensureValidHoldToken() {
    return !this.holdToken || this.isHoldTokenNearExpiry() ? this.requestHoldToken(this.holdToken ? "updated" : "created") : {
      holdToken: this.holdToken,
      expiresAt: this.holdTokenExpiresAt ?? (/* @__PURE__ */ new Date(0)).toISOString()
    };
  }
  async getBuilder() {
    return await this.ensureValidHoldToken(), this.getProtectedJson("/api/render-map/builder");
  }
  async getInventory() {
    return await this.ensureValidHoldToken(), this.getProtectedJson("/api/render-map/inventory");
  }
  async holdByLabel(e) {
    return await this.ensureValidHoldToken(), this.postProtectedJson(`/api/${encodeURIComponent(e)}/hold`);
  }
  async releaseByLabel(e) {
    return await this.ensureValidHoldToken(), this.postProtectedJson(`/api/${encodeURIComponent(e)}/release`);
  }
  validateAndSetPricing(e, s) {
    const t = (s == null ? void 0 : s.map((i) => i.key).filter(Boolean)) ?? [];
    if (t.length > 0)
      for (const i of e)
        t.includes(i.categoryKey) || console.warn(`[ReservaAqui] Pricing category key "${i.categoryKey}" has no matching section key in the embed payload — it will have no effect.`);
    this.setPricing(e);
  }
  send(e) {
    var s;
    if (!((s = this.iframe) != null && s.contentWindow)) {
      console.warn("[ReservaAqui] iframe not ready yet.");
      return;
    }
    this.iframe.contentWindow.postMessage(e, this.iframeOrigin);
  }
  handleMessage(e) {
    var s, t, i, o, r, n, h, l, d, c, u, f, k, g, p, T, m, y, v, H, A, w, b;
    switch (e.type) {
      case "reserva-aqui:ready":
        this.categories = e.categories ?? [], this.config.pricing && this.config.pricing.length > 0 && this.validateAndSetPricing(this.config.pricing, e.categories), (t = (s = this.config).onReady) == null || t.call(s, e.eventId, e.objects ?? []);
        break;
      case "reserva-aqui:selection_changed":
        (o = (i = this.config).onSelectionChanged) == null || o.call(i, e.items ?? []);
        break;
      case "reserva-aqui:object_clicked":
        (n = (r = this.config).onObjectClicked) == null || n.call(r, e.objectType, e.object);
        break;
      case "reserva-aqui:category_changed":
        (d = (l = this.config).onCategoryChanged) == null || d.call(
          l,
          e.categoryKey,
          e.categoryLabel ?? ((h = this.categories.find((E) => E.key === e.categoryKey)) == null ? void 0 : h.label) ?? null
        );
        break;
      case "reserva-aqui:view_changed":
        (u = (c = this.config).onViewChanged) == null || u.call(c, e.zoom, e.position);
        break;
      case "reserva-aqui:hold_created":
        (k = (f = this.config).onHoldCreated) == null || k.call(f, e.holdToken, e.expiresAt, e.items);
        break;
      case "reserva-aqui:hold_released":
        (p = (g = this.config).onHoldReleased) == null || p.call(g, e.items);
        break;
      case "reserva-aqui:state":
        (m = (T = this.config).onState) == null || m.call(T, {
          eventId: e.eventId,
          selectedItems: e.selectedItems ?? [],
          holdToken: e.holdToken,
          expiresAt: e.expiresAt
        });
        break;
      case "reserva-aqui:session_created":
        this.holdToken = e.holdToken, this.holdTokenExpiresAt = e.expiresAt, this.scheduleHoldTokenRefresh(), (v = (y = this.config).onHoldTokenCreated) == null || v.call(y, e.holdToken, e.expiresAt);
        break;
      case "reserva-aqui:session_updated":
        this.holdToken = e.holdToken, this.holdTokenExpiresAt = e.expiresAt ?? null, this.scheduleHoldTokenRefresh(), (A = (H = this.config).onHoldTokenUpdated) == null || A.call(H, e.holdToken, e.expiresAt);
        break;
      case "reserva-aqui:error":
        (b = (w = this.config).onError) == null || b.call(w, e.action, e.message);
        break;
    }
  }
  buildEmbedUrl() {
    const e = a, s = new URLSearchParams({
      event_id: this.config.event,
      workspace_key: this.config.workspaceKey,
      ...this.holdToken ? { session_token: this.holdToken } : {},
      ...this.holdTokenExpiresAt ? { session_expires_at: this.holdTokenExpiresAt } : {},
      simplified: String(this.config.simplified ?? !1),
      // Asks the embed to talk with the `reserva-aqui:` message prefix.
      protocol: "reserva-aqui"
    });
    return `${e}/embed/render?${s.toString()}`;
  }
  getApiBaseUrl() {
    return a;
  }
  buildHeaders(e, s, t = !1) {
    const i = {
      "X-SeatHold-Event-Id": this.config.event,
      "X-SeatHold-Public-Key": this.config.workspaceKey
    };
    if (e) {
      const o = s ?? this.holdToken;
      if (!o)
        throw this.createApiError("missingHoldToken", 400, { code: "session_token_required" });
      i["X-SeatHold-Session-Token"] = o;
    }
    return t && this.config.environment && (i["X-SeatHold-Environment"] = this.config.environment), i;
  }
  async getProtectedJson(e) {
    const s = await fetch(`${this.getApiBaseUrl()}${e}`, {
      method: "GET",
      credentials: "include",
      headers: this.buildHeaders(!0)
    }), t = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError(e, s.status, t);
    return t;
  }
  async postProtectedJson(e) {
    const s = await fetch(`${this.getApiBaseUrl()}${e}`, {
      method: "POST",
      credentials: "include",
      headers: this.buildHeaders(!0)
    }), t = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError(e, s.status, t);
    return t;
  }
  async parseJson(e) {
    const s = await e.text();
    if (!s) return {};
    try {
      return JSON.parse(s);
    } catch {
      return { message: s };
    }
  }
  createApiError(e, s, t) {
    var n, h;
    const i = typeof t == "object" && t !== null && "code" in t ? String(t.code) : void 0, o = typeof t == "object" && t !== null && "message" in t ? String(t.message) : void 0, r = new Error(o ?? `ReservaAqui API request failed for ${e}`);
    return r.code = i, r.status = s, r.payload = t, (h = (n = this.config).onError) == null || h.call(n, e, r.message), r;
  }
  isHoldTokenNearExpiry() {
    if (!this.holdTokenExpiresAt) return !1;
    const e = this.config.holdTokenRefreshBufferMs ?? 3e4;
    return Date.parse(this.holdTokenExpiresAt) - Date.now() <= e;
  }
  scheduleHoldTokenRefresh() {
    if (this.holdTokenRefreshTimer && (clearTimeout(this.holdTokenRefreshTimer), this.holdTokenRefreshTimer = null), !this.holdTokenExpiresAt) return;
    const e = this.config.holdTokenRefreshBufferMs ?? 3e4, s = Date.parse(this.holdTokenExpiresAt) - Date.now() - e;
    s <= 0 || (this.holdTokenRefreshTimer = setTimeout(async () => {
      try {
        await this.requestHoldToken("updated");
      } catch {
      }
    }, s));
  }
  syncIframeSession(e, s) {
    this.send({ type: "reserva-aqui:update_session", holdToken: e, expiresAt: s });
  }
  resolveSize(e, s) {
    return e == null ? s : typeof e == "number" ? `${e}px` : e;
  }
}
export {
  a as RESERVA_AQUI_BASE_URL,
  q as SeatingChart
};
