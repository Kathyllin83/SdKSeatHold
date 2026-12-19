import type { InventoryStatusResponse, PricingRule, ReservaAquiConfig } from './types';
export declare const RESERVA_AQUI_BASE_URL = "https://engine.reservaqui.io";
export declare class ReservaAqui {
    private readonly config;
    private iframe;
    private messageHandler;
    private iframeOrigin;
    private categories;
    private holdToken;
    private holdTokenExpiresAt;
    private sessionExpired;
    constructor(config: ReservaAquiConfig);
    render(): this;
    destroy(): void;
    setSelectedObjects(labels: string[]): void;
    holdCreated(holdToken: string, expiresAt: string | null): void;
    releaseHold(): void;
    updateHoldToken(holdToken: string, expiresAt?: string | null): void;
    requestState(): void;
    setPricing(pricing: PricingRule[]): void;
    ensureValidHoldToken(): Promise<{
        holdToken: string;
        expiresAt: string | null;
    }>;
    getBuilder<T = unknown>(): Promise<T>;
    getInventory<T = unknown>(): Promise<T>;
    holdByLabel(label: string): Promise<InventoryStatusResponse>;
    releaseByLabel(label: string): Promise<InventoryStatusResponse>;
    private validateAndSetPricing;
    private send;
    private handleMessage;
    private buildEmbedUrl;
    private getApiBaseUrl;
    private buildHeaders;
    private getProtectedJson;
    private postProtectedJson;
    private parseJson;
    private createApiError;
    private isHoldTokenExpired;
    private notifySessionExpired;
    private resolveSize;
}
/** @deprecated Use ReservaAqui instead. */
export { ReservaAqui as SeatingChart };
