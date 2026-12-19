const h = "https://engine.reservaqui.io";
class b {
  constructor(e) {
    this.iframe = null, this.messageHandler = null, this.iframeOrigin = "", this.categories = [], this.sessionExpired = !1, this.config = e, this.holdToken = e.holdToken ?? null, this.holdTokenExpiresAt = e.holdTokenExpiresAt ?? null;
  }
  render() {
    const e = document.getElementById(this.config.divId);
    if (!e)
      throw new Error(`[ReservaAqui] Element #${this.config.divId} not found.`);
    const s = this.buildEmbedUrl();
    this.iframeOrigin = new URL(h).origin;
    const i = document.createElement("iframe");
    return i.src = s, i.style.width = this.resolveSize(this.config.width, "100%"), i.style.height = this.resolveSize(this.config.height, "600px"), i.style.border = "none", i.allow = "fullscreen", this.iframe = i, e.innerHTML = "", e.appendChild(i), this.messageHandler = (t) => {
      var o;
      t.origin !== this.iframeOrigin || t.source !== ((o = this.iframe) == null ? void 0 : o.contentWindow) || this.handleMessage(t.data);
    }, window.addEventListener("message", this.messageHandler), this;
  }
  destroy() {
    this.messageHandler && (window.removeEventListener("message", this.messageHandler), this.messageHandler = null), this.iframe && (this.iframe.remove(), this.iframe = null);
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
    var t, o;
    if (this.sessionExpired) {
      (o = (t = this.config).onError) == null || o.call(t, "updateHoldToken", "The token expired. Destroy this chart and create a new SeatingChart instance.");
      return;
    }
    const i = e !== this.holdToken;
    this.holdToken = e, s != null ? this.holdTokenExpiresAt = s : i && (this.holdTokenExpiresAt = null), this.send({ type: "reserva-aqui:update_session", holdToken: e, expiresAt: s });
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
    var o, r, n, a;
    if (this.sessionExpired)
      throw this.createApiError("createHoldToken", 401, {
        code: "invalid_or_expired_session_token",
        message: "The chart token expired. Destroy this chart and create a new SeatingChart instance."
      });
    const s = await fetch(`${this.getApiBaseUrl()}/api/session-tokens`, {
      method: "POST",
      credentials: "include",
      headers: this.buildHeaders(!1, void 0, !0)
    }), i = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError("createHoldToken", s.status, i);
    const t = { holdToken: i.session_token, expiresAt: i.expires_at };
    return this.holdToken = t.holdToken, this.holdTokenExpiresAt = t.expiresAt, this.iframe && this.syncIframeSession(t.holdToken, t.expiresAt), e === "created" ? (r = (o = this.config).onHoldTokenCreated) == null || r.call(o, t.holdToken, t.expiresAt) : (a = (n = this.config).onHoldTokenUpdated) == null || a.call(n, t.holdToken, t.expiresAt), t;
  }
  async ensureValidHoldToken() {
    if (!this.holdToken)
      throw this.createApiError("missingHoldToken", 400, { code: "session_token_required" });
    if (this.isHoldTokenExpired()) {
      const e = this.holdToken, s = this.holdTokenExpiresAt;
      throw this.notifySessionExpired(e, s, !0), this.createApiError("expiredHoldToken", 401, {
        code: "invalid_or_expired_session_token",
        message: "The session token has expired. The integrator must provide a new token."
      });
    }
    return {
      holdToken: this.holdToken,
      expiresAt: this.holdTokenExpiresAt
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
    const i = (s == null ? void 0 : s.map((t) => t.key).filter(Boolean)) ?? [];
    if (i.length > 0)
      for (const t of e)
        i.includes(t.categoryKey) || console.warn(`[ReservaAqui] Pricing category key "${t.categoryKey}" has no matching section key in the embed payload — it will have no effect.`);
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
    var s, i, t, o, r, n, a, d, l, c, p, u, k, f, g, T, m, y, x, v, E, A, w;
    switch (e.type) {
      case "reserva-aqui:ready":
        this.categories = e.categories ?? [], this.config.pricing && this.config.pricing.length > 0 && this.validateAndSetPricing(this.config.pricing, e.categories), (i = (s = this.config).onReady) == null || i.call(s, e.eventId, e.objects ?? []);
        break;
      case "reserva-aqui:selection_changed":
        (o = (t = this.config).onSelectionChanged) == null || o.call(t, e.items ?? []);
        break;
      case "reserva-aqui:object_clicked":
        (n = (r = this.config).onObjectClicked) == null || n.call(r, e.objectType, e.object);
        break;
      case "reserva-aqui:category_changed":
        (l = (d = this.config).onCategoryChanged) == null || l.call(
          d,
          e.categoryKey,
          e.categoryLabel ?? ((a = this.categories.find((_) => _.key === e.categoryKey)) == null ? void 0 : a.label) ?? null
        );
        break;
      case "reserva-aqui:view_changed":
        (p = (c = this.config).onViewChanged) == null || p.call(c, e.zoom, e.position);
        break;
      case "reserva-aqui:hold_created":
        (k = (u = this.config).onHoldCreated) == null || k.call(u, e.holdToken, e.expiresAt, e.items);
        break;
      case "reserva-aqui:hold_released":
        (g = (f = this.config).onHoldReleased) == null || g.call(f, e.items);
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
        this.holdToken = e.holdToken, this.holdTokenExpiresAt = e.expiresAt, this.sessionExpired = !1, (x = (y = this.config).onHoldTokenCreated) == null || x.call(y, e.holdToken, e.expiresAt);
        break;
      case "reserva-aqui:session_updated":
        this.holdToken = e.holdToken, this.holdTokenExpiresAt = e.expiresAt ?? null, this.sessionExpired = !1, (E = (v = this.config).onHoldTokenUpdated) == null || E.call(v, e.holdToken, e.expiresAt);
        break;
      case "reserva-aqui:hold_token_expired":
        this.notifySessionExpired(e.holdToken, e.expiresAt, !1);
        break;
      case "reserva-aqui:error":
        (w = (A = this.config).onError) == null || w.call(A, e.action, e.message);
        break;
    }
  }
  buildEmbedUrl() {
    const e = h, s = new URLSearchParams({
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
    return h;
  }
  buildHeaders(e, s, i = !1) {
    const t = {
      "X-SeatHold-Event-Id": this.config.event,
      "X-SeatHold-Public-Key": this.config.workspaceKey
    };
    if (e) {
      const o = s ?? this.holdToken;
      if (!o)
        throw this.createApiError("missingHoldToken", 400, { code: "session_token_required" });
      t["X-SeatHold-Session-Token"] = o;
    }
    return i && this.config.environment && (t["X-SeatHold-Environment"] = this.config.environment), t;
  }
  async getProtectedJson(e) {
    const s = await fetch(`${this.getApiBaseUrl()}${e}`, {
      method: "GET",
      credentials: "include",
      headers: this.buildHeaders(!0)
    }), i = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError(e, s.status, i);
    return i;
  }
  async postProtectedJson(e) {
    const s = await fetch(`${this.getApiBaseUrl()}${e}`, {
      method: "POST",
      credentials: "include",
      headers: this.buildHeaders(!0)
    }), i = await this.parseJson(s);
    if (!s.ok)
      throw this.createApiError(e, s.status, i);
    return i;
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
  createApiError(e, s, i) {
    var n, a;
    const t = typeof i == "object" && i !== null && "code" in i ? String(i.code) : void 0, o = typeof i == "object" && i !== null && "message" in i ? String(i.message) : void 0, r = new Error(o ?? `ReservaAqui API request failed for ${e}`);
    return r.code = t, r.status = s, r.payload = i, (a = (n = this.config).onError) == null || a.call(n, e, r.message), t === "invalid_or_expired_session_token" && this.notifySessionExpired(this.holdToken, this.holdTokenExpiresAt, !0), r;
  }
  isHoldTokenExpired() {
    if (!this.holdTokenExpiresAt) return !1;
    const e = Date.parse(this.holdTokenExpiresAt);
    return Number.isFinite(e) && e <= Date.now();
  }
  notifySessionExpired(e, s, i) {
    var t, o;
    this.sessionExpired || (this.sessionExpired = !0, this.holdToken = null, this.holdTokenExpiresAt = null, i && this.send({ type: "reserva-aqui:hold_token_expired", holdToken: e, expiresAt: s }), (o = (t = this.config).onHoldTokenExpired) == null || o.call(t, e, s));
  }
  syncIframeSession(e, s) {
    this.send({ type: "reserva-aqui:update_session", holdToken: e, expiresAt: s });
  }
  resolveSize(e, s) {
    return e == null ? s : typeof e == "number" ? `${e}px` : e;
  }
}
export {
  h as RESERVA_AQUI_BASE_URL,
  b as SeatingChart
};
