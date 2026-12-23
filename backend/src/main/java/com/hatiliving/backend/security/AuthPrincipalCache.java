package com.hatiliving.backend.security;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Short-TTL in-memory cache for authenticated principals and /api/v1/auth/me payloads.
 * Eliminates repeated DB round-trips to remote PostgreSQL on every API request while
 * remaining safe via immediate explicit eviction on any account/profile/lock mutation.
 */
@Component
public class AuthPrincipalCache {
    private static final long TTL_MS = 20_000L;

    private record Entry<T>(T value, long expiresAtMs) {
        boolean isExpired(long now) {
            return now >= expiresAtMs;
        }
    }

    private final ConcurrentHashMap<UUID, Entry<HatiPrincipal>> principals = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Entry<Map<String, Object>>> mePayloads = new ConcurrentHashMap<>();

    public HatiPrincipal getPrincipal(UUID userId) {
        Entry<HatiPrincipal> entry = principals.get(userId);
        if (entry == null) return null;
        if (entry.isExpired(System.currentTimeMillis())) {
            principals.remove(userId, entry);
            return null;
        }
        return entry.value();
    }

    public void putPrincipal(UUID userId, HatiPrincipal principal) {
        principals.put(userId, new Entry<>(principal, System.currentTimeMillis() + TTL_MS));
    }

    public Map<String, Object> getMe(UUID userId) {
        Entry<Map<String, Object>> entry = mePayloads.get(userId);
        if (entry == null) return null;
        if (entry.isExpired(System.currentTimeMillis())) {
            mePayloads.remove(userId, entry);
            return null;
        }
        return entry.value();
    }

    public void putMe(UUID userId, Map<String, Object> payload) {
        mePayloads.put(userId, new Entry<>(payload, System.currentTimeMillis() + TTL_MS));
    }

    public void evict(UUID userId) {
        if (userId == null) return;
        principals.remove(userId);
        mePayloads.remove(userId);
    }

    public void evictAll() {
        principals.clear();
        mePayloads.clear();
    }
}
