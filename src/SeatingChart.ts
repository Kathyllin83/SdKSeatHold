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
  private readonly holdTokenByLabel = new Map<string, { holdToken: string; expiresAt: string | null }>();
  private holdTokenRefreshTimer: ReturnType<typeof setTimeout> | null = null;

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
    if (this.holdTokenRefreshTimer) {
      clearTimeout(this.holdTokenRefreshTimer);
      this.holdTokenRefreshTimer = null;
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
    const tokenChanged = holdToken !== this.holdToken;
    this.holdToken = holdToken;
    if (expiresAt != null) {
      this.holdTokenExpiresAt = expiresAt;
    } else if (tokenChanged) {
      this.holdTokenExpiresAt = null;
    }
    this.scheduleHoldTokenRefresh();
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
    this.scheduleHoldTokenRefresh();
    this.syncIframeSession(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    if (trigger === 'created') {
      this.config.onHoldTokenCreated?.(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    } else {
      this.config.onHoldTokenUpdated?.(holdTokenResponse.holdToken, holdTokenResponse.expiresAt);
    }
    return holdTokenResponse;
  }

  async ensureValidHoldToken(): Promise<HoldTokenResponse> {
    if (!this.holdToken || this.isHoldTokenNearExpiry()) {
      return this.requestHoldToken(this.holdToken ? 'updated' : 'created');
    }

    return {
      holdToken: this.holdToken,
      expiresAt: this.holdTokenExpiresAt ?? new Date(0).toISOString(),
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
    const { holdToken } = await this.ensureValidHoldToken();
    const response = await this.postProtectedJson<InventoryStatusResponse>(
      `/api/${encodeURIComponent(label)}/hold`,
      holdToken,
    );
    this.holdTokenByLabel.set(label, { holdToken, expiresAt: this.holdTokenExpiresAt });
    return response;
  }

  async releaseByLabel(label: string): Promise<InventoryStatusResponse> {
    const owner = this.holdTokenByLabel.get(label);
    const holdToken = owner?.holdToken ?? (await this.ensureValidHoldToken()).holdToken;
    const response = await this.postProtectedJson<InventoryStatusResponse>(
      `/api/${encodeURIComponent(label)}/release`,
      holdToken,
    );
    this.holdTokenByLabel.delete(label);
    return response;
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
        (data.items ?? []).forEach((item) => {
          if (item.label) {
            this.holdTokenByLabel.set(item.label, { holdToken: data.holdToken, expiresAt: data.expiresAt });
          }
        });
        this.config.onHoldCreated?.(data.holdToken, data.expiresAt, data.items);
        break;

      case 'reserva-aqui:hold_released':
        (data.items ?? []).forEach((item) => this.holdTokenByLabel.delete(item.label));
        this.config.onHoldReleased?.(data.items);
        break;

      case 'reserva-aqui:state':
        if (data.holdToken) {
          (data.selectedItems ?? []).forEach((item) => {
            if (item.label) {
              this.holdTokenByLabel.set(item.label, { holdToken: data.holdToken!, expiresAt: data.expiresAt });
            }
          });
        }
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
        this.scheduleHoldTokenRefresh();
        this.config.onHoldTokenCreated?.(data.holdToken, data.expiresAt);
        break;

      case 'reserva-aqui:session_updated':
        this.holdToken = data.holdToken;
        this.holdTokenExpiresAt = data.expiresAt ?? null;
        this.scheduleHoldTokenRefresh();
        this.config.onHoldTokenUpdated?.(data.holdToken, data.expiresAt);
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

  private async postProtectedJson<T>(path: string, holdToken?: string): Promise<T> {
    const response = await fetch(`${this.getApiBaseUrl()}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: this.buildHeaders(true, holdToken),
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
    return error;
  }

  private isHoldTokenNearExpiry(): boolean {
    if (!this.holdTokenExpiresAt) return false;
    const refreshBufferMs = this.config.holdTokenRefreshBufferMs ?? 30_000;
    return Date.parse(this.holdTokenExpiresAt) - Date.now() <= refreshBufferMs;
  }

  private scheduleHoldTokenRefresh(): void {
    if (this.holdTokenRefreshTimer) {
      clearTimeout(this.holdTokenRefreshTimer);
      this.holdTokenRefreshTimer = null;
    }
    if (!this.holdTokenExpiresAt) return;

    const refreshBufferMs = this.config.holdTokenRefreshBufferMs ?? 30_000;
    const delay = Date.parse(this.holdTokenExpiresAt) - Date.now() - refreshBufferMs;
    if (delay <= 0) return;

    this.holdTokenRefreshTimer = setTimeout(async () => {
      try {
        await this.requestHoldToken('updated');
      } catch {
        // Errors are already surfaced through onError.
      }
    }, delay);
  }

  private syncIframeSession(holdToken: string, expiresAt: string): void {
    this.send({ type: 'reserva-aqui:update_session', holdToken, expiresAt });
  }

  private resolveSize(value: number | string | undefined, fallback: string): string {
    if (value == null) return fallback;
    return typeof value === 'number' ? `${value}px` : value;
  }
}
