import type {
  IncomingMessage,
  InventoryStatusResponse,
  OutgoingMessage,
  PricingRule,
  ReservaAquiApiError,
  SeatingChartConfig,
  SectionSummary,
  HoldTokenResponse,
} from './types';

export const RESERVA_AQUI_BASE_URL = 'https://engine.reservaqui.io';

type SessionTokenApiResponse = { session_token: string; expires_at: string };

export class SeatingChart {
  private readonly config: SeatingChartConfig;
  private iframe: HTMLIFrameElement | null = null;
  private messageHandler: ((event: MessageEvent) => void) | null = null;
  private iframeOrigin: string = '';
  private categories: SectionSummary[] = [];
  private holdToken: string | null;
  private holdTokenExpiresAt: string | null;
  private sessionExpired = false;

  constructor(config: SeatingChartConfig) {
    this.config = config;
    this.holdToken = config.holdToken ?? null;
    this.holdTokenExpiresAt = config.holdTokenExpiresAt ?? null;
  }

  render(): this {
    const container = document.getElementById(this.config.divId);
    if (!container) {
      throw new Error(`[ReservaAqui] Element #${this.config.divId} not found.`);
    }

    const url = this.buildEmbedUrl();
    this.iframeOrigin = new URL(RESERVA_AQUI_BASE_URL).origin;

    const iframe = document.createElement('iframe');
    iframe.src = url;
    iframe.style.width = this.resolveSize(this.config.width, '100%');
    iframe.style.height = this.resolveSize(this.config.height, '600px');
    iframe.style.border = 'none';
    iframe.allow = 'fullscreen';
    this.iframe = iframe;

    container.innerHTML = '';
    container.appendChild(iframe);

    this.messageHandler = (event: MessageEvent<OutgoingMessage>) => {
      if (event.origin !== this.iframeOrigin || event.source !== this.iframe?.contentWindow) return;
      this.handleMessage(event.data);
    };
    window.addEventListener('message', this.messageHandler);

    return this;
  }

  destroy(): void {
    if (this.messageHandler) {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }
    if (this.iframe) {
      this.iframe.remove();
      this.iframe = null;
    }
  }

  setSelectedObjects(labels: string[]): void {
    this.send({ type: 'reserva-aqui:set_selected_objects', labels });
  }

  holdCreated(holdToken: string, expiresAt: string | null): void {
    this.send({
      type: 'reserva-aqui:hold_created',
      holdToken,
      expiresAt,
    });
  }

  releaseHold(): void {
    this.send({ type: 'reserva-aqui:release_hold' });
  }

  updateHoldToken(holdToken: string, expiresAt?: string | null): void {
    if (this.sessionExpired) {
      this.config.onError?.('updateHoldToken', 'The token expired. Destroy this chart and create a new SeatingChart instance.');
      return;
    }
    const tokenChanged = holdToken !== this.holdToken;
    this.holdToken = holdToken;
    if (expiresAt != null) {
      this.holdTokenExpiresAt = expiresAt;
    } else if (tokenChanged) {
      this.holdTokenExpiresAt = null;
    }
    this.send({ type: 'reserva-aqui:update_session', holdToken, expiresAt });
  }

  requestState(): void {
    this.send({ type: 'reserva-aqui:request_state' });
  }

  setPricing(pricing: PricingRule[]): void {
    this.send({ type: 'reserva-aqui:set_pricing', pricing });
  }

  async createHoldToken(): Promise<HoldTokenResponse> {
    return this.requestHoldToken('created');
  }

  async refreshHoldToken(): Promise<HoldTokenResponse> {
    return this.requestHoldToken('updated');
  }

  private async requestHoldToken(trigger: 'created' | 'updated'): Promise<HoldTokenResponse> {
    if (this.sessionExpired) {
      throw this.createApiError('createHoldToken', 401, {
        code: 'invalid_or_expired_session_token',
        message: 'The chart token expired. Destroy this chart and create a new SeatingChart instance.',
      });
    }
    const response = await fetch(`${this.getApiBaseUrl()}/api/session-tokens`, {
      method: 'POST',
      credentials: 'include',
      headers: this.buildHeaders(false, undefined, true),
    });
    const payload = await this.parseJson<SessionTokenApiResponse>(response);
    if (!response.ok) {
      throw this.createApiError('createHoldToken', response.status, payload);
    }

    const holdTokenResponse = { holdToken: payload.session_token, expiresAt: payload.expires_at };
    this.holdToken = holdTokenResponse.holdToken;
    this.holdTokenExpiresAt = holdTokenResponse.expiresAt;
    if (this.iframe) {
      this.syncIframeSession(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    }
    if (trigger === 'created') {
      this.config.onHoldTokenCreated?.(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    } else {
      this.config.onHoldTokenUpdated?.(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    }
    return holdTokenResponse;
  }

  async ensureValidHoldToken(): Promise<{ holdToken: string; expiresAt: string | null }> {
    if (!this.holdToken) {
      throw this.createApiError('missingHoldToken', 400, { code: 'session_token_required' });
    }
    if (this.isHoldTokenExpired()) {
      const expiredToken = this.holdToken;
      const expiresAt = this.holdTokenExpiresAt;
      this.notifySessionExpired(expiredToken, expiresAt, true);
      throw this.createApiError('expiredHoldToken', 401, {
        code: 'invalid_or_expired_session_token',
        message: 'The session token has expired. The integrator must provide a new token.',
      });
    }

    return {
      holdToken: this.holdToken,
      expiresAt: this.holdTokenExpiresAt,
    };
  }

  async getBuilder<T = unknown>(): Promise<T> {
    await this.ensureValidHoldToken();
    return this.getProtectedJson<T>('/api/render-map/builder');
  }

  async getInventory<T = unknown>(): Promise<T> {
    await this.ensureValidHoldToken();
    return this.getProtectedJson<T>('/api/render-map/inventory');
  }

  async holdByLabel(label: string): Promise<InventoryStatusResponse> {
    await this.ensureValidHoldToken();
    return this.postProtectedJson<InventoryStatusResponse>(`/api/${encodeURIComponent(label)}/hold`);
  }

  async releaseByLabel(label: string): Promise<InventoryStatusResponse> {
    await this.ensureValidHoldToken();
    return this.postProtectedJson<InventoryStatusResponse>(`/api/${encodeURIComponent(label)}/release`);
  }

  private validateAndSetPricing(pricing: PricingRule[], categories?: SectionSummary[]): void {
    const validKeys = categories?.map((category) => category.key).filter(Boolean) ?? [];
    if (validKeys.length > 0) {
      for (const rule of pricing) {
        if (!validKeys.includes(rule.categoryKey)) {
          console.warn(`[ReservaAqui] Pricing category key "${rule.categoryKey}" has no matching section key in the embed payload — it will have no effect.`);
        }
      }
    }
    this.setPricing(pricing);
  }

  private send(message: IncomingMessage): void {
    if (!this.iframe?.contentWindow) {
      console.warn('[ReservaAqui] iframe not ready yet.');
      return;
    }
    this.iframe.contentWindow.postMessage(message, this.iframeOrigin);
  }

  private handleMessage(data: OutgoingMessage): void {
    switch (data.type) {
      case 'reserva-aqui:ready':
        this.categories = data.categories ?? [];
        if (this.config.pricing && this.config.pricing.length > 0) {
          this.validateAndSetPricing(this.config.pricing, data.categories);
        }
        this.config.onReady?.(data.eventId, data.objects ?? []);
        break;

      case 'reserva-aqui:selection_changed':
        this.config.onSelectionChanged?.(data.items ?? []);
        break;

      case 'reserva-aqui:object_clicked':
        this.config.onObjectClicked?.(data.objectType, data.object);
        break;

      case 'reserva-aqui:category_changed':
        this.config.onCategoryChanged?.(
          data.categoryKey,
          data.categoryLabel ?? this.categories.find((category) => category.key === data.categoryKey)?.label ?? null,
        );
        break;

      case 'reserva-aqui:view_changed':
        this.config.onViewChanged?.(data.zoom, data.position);
        break;

      case 'reserva-aqui:hold_created':
        this.config.onHoldCreated?.(data.holdToken, data.expiresAt, data.items);
        break;

      case 'reserva-aqui:hold_released':
        this.config.onHoldReleased?.(data.items);
        break;

      case 'reserva-aqui:state':
        this.config.onState?.({
          eventId: data.eventId,
          selectedItems: data.selectedItems ?? [],
          holdToken: data.holdToken,
          expiresAt: data.expiresAt,
        });
        break;

      case 'reserva-aqui:session_created':
        this.holdToken = data.holdToken;
        this.holdTokenExpiresAt = data.expiresAt;
        this.sessionExpired = false;
        this.config.onHoldTokenCreated?.(data.holdToken, data.expiresAt);
        break;

      case 'reserva-aqui:session_updated':
        this.holdToken = data.holdToken;
        this.holdTokenExpiresAt = data.expiresAt ?? null;
        this.sessionExpired = false;
        this.config.onHoldTokenUpdated?.(data.holdToken, data.expiresAt);
        break;

      case 'reserva-aqui:hold_token_expired':
        this.notifySessionExpired(data.holdToken, data.expiresAt, false);
        break;

      case 'reserva-aqui:error':
        this.config.onError?.(data.action, data.message);
        break;
    }
  }

  private buildEmbedUrl(): string {
    const base = RESERVA_AQUI_BASE_URL;
    const params = new URLSearchParams({
      event_id: this.config.event,
      workspace_key: this.config.workspaceKey,
      ...(this.holdToken ? { session_token: this.holdToken } : {}),
      ...(this.holdTokenExpiresAt ? { session_expires_at: this.holdTokenExpiresAt } : {}),
      simplified: String(this.config.simplified ?? false),
      // Asks the embed to talk with the `reserva-aqui:` message prefix.
      protocol: 'reserva-aqui',
    });
    return `${base}/embed/render?${params.toString()}`;
  }

  private getApiBaseUrl(): string {
    return RESERVA_AQUI_BASE_URL;
  }

  private buildHeaders(includeHoldToken: boolean, holdToken?: string, includeEnvironment: boolean = false): HeadersInit {
    const headers: Record<string, string> = {
      'X-SeatHold-Event-Id': this.config.event,
      'X-SeatHold-Public-Key': this.config.workspaceKey,
    };

    if (includeHoldToken) {
      const resolvedHoldToken = holdToken ?? this.holdToken;
      if (!resolvedHoldToken) {
        throw this.createApiError('missingHoldToken', 400, { code: 'session_token_required' });
      }
      headers['X-SeatHold-Session-Token'] = resolvedHoldToken;
    }

    if (includeEnvironment && this.config.environment) {
      headers['X-SeatHold-Environment'] = this.config.environment;
    }

    return headers;
  }

  private async getProtectedJson<T>(path: string): Promise<T> {
    const response = await fetch(`${this.getApiBaseUrl()}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: this.buildHeaders(true),
    });
    const payload = await this.parseJson<T>(response);
    if (!response.ok) {
      throw this.createApiError(path, response.status, payload);
    }
    return payload;
  }

  private async postProtectedJson<T>(path: string): Promise<T> {
    const response = await fetch(`${this.getApiBaseUrl()}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: this.buildHeaders(true),
    });
    const payload = await this.parseJson<T>(response);
    if (!response.ok) {
      throw this.createApiError(path, response.status, payload);
    }
    return payload;
  }

  private async parseJson<T>(response: Response): Promise<T> {
    const text = await response.text();
    if (!text) return {} as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return { message: text } as T;
    }
  }

  private createApiError(action: string, status: number, payload: unknown): ReservaAquiApiError {
    const payloadCode = typeof payload === 'object' && payload !== null && 'code' in payload ? String(payload.code) : undefined;
    const payloadMessage = typeof payload === 'object' && payload !== null && 'message' in payload ? String(payload.message) : undefined;
    const error = new Error(payloadMessage ?? `ReservaAqui API request failed for ${action}`) as ReservaAquiApiError;
    error.code = payloadCode;
    error.status = status;
    error.payload = payload;
    this.config.onError?.(action, error.message);
    if (payloadCode === 'invalid_or_expired_session_token') {
      this.notifySessionExpired(this.holdToken, this.holdTokenExpiresAt, true);
    }
    return error;
  }

  private isHoldTokenExpired(): boolean {
    if (!this.holdTokenExpiresAt) return false;
    const expiresAt = Date.parse(this.holdTokenExpiresAt);
    return Number.isFinite(expiresAt) && expiresAt <= Date.now();
  }

  private notifySessionExpired(
    holdToken: string | null,
    expiresAt: string | null,
    notifyIframe: boolean,
  ): void {
    if (this.sessionExpired) return;
    this.sessionExpired = true;
    this.holdToken = null;
    this.holdTokenExpiresAt = null;
    if (notifyIframe) {
      this.send({ type: 'reserva-aqui:hold_token_expired', holdToken, expiresAt });
    }
    this.config.onHoldTokenExpired?.(holdToken, expiresAt);
  }

  private syncIframeSession(holdToken: string, expiresAt: string): void {
    this.send({ type: 'reserva-aqui:update_session', holdToken, expiresAt });
  }

  private resolveSize(value: number | string | undefined, fallback: string): string {
    if (value == null) return fallback;
    return typeof value === 'number' ? `${value}px` : value;
  }
}
