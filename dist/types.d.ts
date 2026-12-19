export type TicketType = {
    id: string;
    label: string;
    color?: string | null;
    price?: number | null;
    currency?: string | null;
};
export type ReservaAquiEnvironment = 'production' | 'sandbox';
export type InventoryStatusResponse = {
    label: string;
    status: 'available' | 'held' | string;
    created?: boolean;
};
export type ReservaAquiErrorCode = 'workspace_key_required' | 'invalid_workspace_key' | 'session_token_required' | 'invalid_or_expired_session_token' | 'session_token_event_mismatch' | 'session_token_workspace_mismatch';
export type ReservaAquiError = Error & {
    code?: ReservaAquiErrorCode | string;
    status?: number;
    payload?: unknown;
};
/** @deprecated Use ReservaAquiErrorCode instead. */
export type ReservaAquiApiErrorCode = ReservaAquiErrorCode;
/** @deprecated Use ReservaAquiError instead. */
export type ReservaAquiApiError = ReservaAquiError;
export type PricingRule = {
    /** Category key as exposed by the embed payload (`sections[].key` / `categories[].category_key`) */
    categoryKey: string;
    ticketTypes: TicketType[];
};
export type SectionSummary = {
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
    /** Current selected objects, described with their public labels and category. */
    selectedItems: MapObject[];
    /** Canonical token for the active session and its holds. */
    holdToken: string | null;
    expiresAt: string | null;
};
export type IncomingMessage = {
    type: 'reserva-aqui:set_selected_objects';
    labels: string[];
} | {
    type: 'reserva-aqui:hold_created';
    holdToken: string;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:release_hold';
} | {
    type: 'reserva-aqui:update_session';
    holdToken: string;
    expiresAt?: string | null;
} | {
    type: 'reserva-aqui:hold_token_expired';
    holdToken: string | null;
    expiresAt: string | null;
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
    items: MapObject[];
} | {
    type: 'reserva-aqui:object_clicked';
    objectType: string;
    object: MapObject;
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
    holdToken: string;
    expiresAt: string | null;
    items: MapObject[];
} | {
    type: 'reserva-aqui:hold_released';
    items: MapObject[];
} | {
    type: 'reserva-aqui:state';
    eventId: string;
    selectedItems: MapObject[];
    holdToken: string | null;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:session_created';
    holdToken: string;
    expiresAt: string;
} | {
    type: 'reserva-aqui:session_updated';
    holdToken: string | null;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:hold_token_expired';
    holdToken: string | null;
    expiresAt: string | null;
} | {
    type: 'reserva-aqui:error';
    action: string;
    message: string;
};
export type ReservaAquiConfig = {
    /** DOM element ID where the iframe will be injected */
    divId: string;
    /** Your public workspace key */
    workspaceKey: string;
    /** Public event ID used in X-ReservaAqui-Event-Id */
    event: string;
    /** Use the simplified public map presentation; defaults to false. */
    simplified?: boolean;
    /** Optional backend environment for hold-token creation */
    environment?: ReservaAquiEnvironment;
    /** Optional hold token supplied by the integrator */
    holdToken?: string;
    /** Expiration of the integrator-provided hold token, when known */
    holdTokenExpiresAt?: string | null;
    /** Multiprice rules: define ticket types per category key */
    pricing?: PricingRule[];
    /** iframe height (default: 600px) */
    height?: number | string;
    /** iframe width (default: 100%) */
    width?: number | string;
    /** `objects`: every bookable object still available, by label and category. */
    onReady?: (eventId: string, objects: MapObject[]) => void;
    onSelectionChanged?: (items: MapObject[]) => void;
    onObjectClicked?: (objectType: string, object: MapObject) => void;
    onCategoryChanged?: (categoryKey: string | null, categoryLabel: string | null) => void;
    onViewChanged?: (zoom: number, position: {
        x: number;
        y: number;
    }) => void;
    onHoldCreated?: (holdToken: string, expiresAt: string | null, items: MapObject[]) => void;
    onHoldReleased?: (items: MapObject[]) => void;
    onState?: (state: SessionState) => void;
    onHoldTokenCreated?: (holdToken: string, expiresAt: string) => void;
    onHoldTokenUpdated?: (holdToken: string | null, expiresAt: string | null) => void;
    /** Emitted once when the current token expires; destroy this chart and create a new instance without the expired token. */
    onHoldTokenExpired?: (holdToken: string | null, expiresAt: string | null) => void;
    onError?: (action: string, message: string) => void;
};
/** @deprecated Use ReservaAquiConfig instead. */
export type SeatingChartConfig = ReservaAquiConfig;
