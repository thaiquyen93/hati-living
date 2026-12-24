package com.hatiliving.backend.service;

import java.util.UUID;

public final class TelegramEvents {
    private TelegramEvents() {}

    public record OutboxQueuedEvent(UUID visitId) {}

    public record VisitClaimedEvent(UUID visitId, String visitCode, String salerName, String salerCode, String channel) {}
}
