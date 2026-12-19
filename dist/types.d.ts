export type TicketType = {
    id: string;
    label: string;
    color?: string | null;
    price?: number | null;
    currency?: string | null;
};
export type ReservaAquiEnvironment = 'production' | 'sandbox';
export type SessionTokenResponse = {
    session_token: string;
    expires_at: string;
};
export type InventoryStatusResponse = {
    label: string;
    status: 'available' | 'held' | string;
    created?: boolean;
};
export type ReservaAquiApiErrorCode = 'workspace_key_required' | 'invalid_workspace_key' | 'session_token_required' | 'invalid_or_expired_session_token' | 'session_token_event_mismatch' | 'session_token_workspace_mismatch';
export type ReservaAquiApiError = Error & {
    code?: ReservaAquiApiErrorCode | string;
    status?: number;
    payload?: unknown;
};
export type PricingRule = {
    /** Category key as exposed by the embed payload (`sections[].key` / `categories[].category_key`) */
    categoryKey: string;
    ticketTypes: TicketType[];
};
export type SectionSummary = {
    id: string | number;
    label: string;
    /** Category key defined in the Builder */
    key: string | null;
};
/** A bookable object of the map: seat, table seat, table or area (a camarote is an area). */
export type MapObject = {
    /** Label defined in the Builder — unique in the whole map */
    label: string;
    /** Key of the object's category, defined in the Builder */
    categoryKey: string | null;
    /** Label of the object's category, defined in the Builder */
    categoryLabel: string | null;
    /** Ticket type selected for this object, when multipricing is active. */
    ticketType?: TicketType | null;
};
export type SessionState = {
    eventId: string;
    selectedSeatIds: Array<string | number>;
    /** Since the session-token refactor, `holdId` mirrors the session token value. */
    holdId: number | string | null;
    /** Since the session-token refactor, `holdToken` mirrors the session token value. */
    holdToken: string | null;
    sessionToken: string | null;
    sessionExpiresAt: string | null;
    expiresAt: string | null;
};
export type IncomingMessage = {
    type: 'reserva-aqui:set_selected_seats';
    seatIds: Array<string | number>;
} | {
    type: 'reserva-aqui:hold_created';
    holdId: string;
    holdToken: string;
    sessionToken: string;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:release_hold';
} | {
    type: 'reserva-aqui:update_session';
    sessionToken: string;
    expiresAt?: string | null;
} | {
    type: 'reserva-aqui:request_state';
} | {
    type: 'reserva-aqui:set_pricing';
    pricing: PricingRule[];
};
export type OutgoingMessage = {
    type: 'reserva-aqui:ready';
    eventId: string;
    objects?: MapObject[];
    categories?: SectionSummary[];
} | {
    type: 'reserva-aqui:selection_changed';
    seatIds: Array<string | number>;
    items: MapObject[];
} | {
    type: 'reserva-aqui:object_clicked';
    objectId: number | string;
    objectType: string;
    label: string;
    categoryKey: string | null;
    categoryLabel: string | null;
} | {
    type: 'reserva-aqui:category_changed';
    categoryKey: string | null;
    categoryLabel?: string | null;
} | {
    type: 'reserva-aqui:view_changed';
    zoom: number;
    position: {
        x: number;
        y: number;
    };
} | {
    type: 'reserva-aqui:hold_created';
    holdId: number | string;
    holdToken: string | null;
    expiresAt: string | null;
    seatIds: Array<string | number>;
    items?: MapObject[];
} | {
    type: 'reserva-aqui:hold_released';
    seatIds?: Array<string | number>;
    items?: MapObject[];
} | {
    type: 'reserva-aqui:state';
    eventId: string;
    selectedSeatIds: Array<string | number>;
    holdId: number | string | null;
    holdToken: string | null;
    sessionToken?: string | null;
    sessionExpiresAt?: string | null;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:session_created';
    sessionToken: string;
    expiresAt: string;
} | {
    type: 'reserva-aqui:session_updated';
    sessionToken: string | null;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:error';
    action: string;
    message: string;
};
export type SeatingChartConfig = {
    /** DOM element ID where the iframe will be injected */
    divId: string;
    /** Your public workspace key */
    workspaceKey: string;
    /** Public event ID used in X-ReservaAqui-Event-Id */
    event: string;
    /** Use the simplified public map presentation; defaults to false. */
    simplified?: boolean;
    /** Optional backend environment for session creation */
    environment?: ReservaAquiEnvironment;
    /** Optional session token for authenticated holds */
    sessionToken?: string;
    /** Optional session expiration for SDK-managed refresh */
    sessionExpiresAt?: string | null;
    /** Milliseconds before expiration when the SDK should recreate the session */
    sessionRefreshBufferMs?: number;
    /** Multiprice rules: define ticket types per category key */
    pricing?: PricingRule[];
    /** iframe height (default: 600px) */
    height?: number | string;
    /** iframe width (default: 100%) */
    width?: number | string;
    /** `objects`: every bookable object still available, by label and category. */
    onReady?: (eventId: string, objects: MapObject[]) => void;
    /** `seatIds` are internal ids (use them with setSelectedSeats); `items` describe the selection. */
    onSelectionChanged?: (seatIds: Array<string | number>, items: MapObject[]) => void;
    onObjectClicked?: (objectId: number | string, objectType: string, object: MapObject) => void;
    onCategoryChanged?: (categoryKey: string | null, categoryLabel: string | null) => void;
    onViewChanged?: (zoom: number, position: {
        x: number;
        y: number;
    }) => void;
    /** Since the session-token refactor, `holdId` and `holdToken` both mirror `sessionToken`. */
    onHoldCreated?: (holdId: number | string, holdToken: string | null, expiresAt: string | null, seatIds: Array<string | number>, items: MapObject[]) => void;
    /** `seatIds` and `items` identify the places released from the hold. */
    onHoldReleased?: (seatIds: Array<string | number>, items: MapObject[]) => void;
    onState?: (state: SessionState) => void;
    onSessionCreated?: (sessionToken: string, expiresAt: string) => void;
    onSessionUpdated?: (sessionToken: string | null, expiresAt: string | null) => void;
    onError?: (action: string, message: string) => void;
};
