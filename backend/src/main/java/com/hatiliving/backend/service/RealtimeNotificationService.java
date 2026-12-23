package com.hatiliving.backend.service;

import com.hatiliving.backend.entity.NotificationEntity;
import com.hatiliving.backend.entity.UserEntity;
import com.hatiliving.backend.repository.NotificationRepository;
import com.hatiliving.backend.repository.UserRepository;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Persists notifications into hati_ops.notifications and pushes live SSE events
 * to connected browser sessions without requiring an external broker container.
 */
@Service
public class RealtimeNotificationService {
    private static final long EMITTER_TIMEOUT_MS = 55_000L; // fits cleanly within serverless proxy limits

    private final NotificationRepository notifRepo;
    private final UserRepository userRepo;
    private final ConcurrentHashMap<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    public RealtimeNotificationService(NotificationRepository notifRepo, UserRepository userRepo) {
        this.notifRepo = notifRepo;
        this.userRepo = userRepo;
    }

    public SseEmitter subscribe(UUID userId) {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeEmitter(userId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            long unread = notifRepo.countByUserIdAndReadFalse(userId);
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("unread", unread), MediaType.APPLICATION_JSON));
        } catch (Exception e) {
            removeEmitter(userId, emitter);
        }
        return emitter;
    }

    public void notifyAdmins(String eventKeyPrefix, String title, String body, String href, String kind) {
        List<UserEntity> admins = userRepo.findByRoleOrderByFullNameAsc("admin").stream()
                .filter(u -> u.isActive() && u.getDeletedAt() == null)
                .toList();
        for (UserEntity admin : admins) {
            notifyAndPush(admin.getId(), eventKeyPrefix + "_" + admin.getId(), title, body, href, kind);
        }
    }

    public void notifyAllActiveRoles(String eventKeyPrefix, UUID creatorId, String title,
                                     String staffBody, String ctvBody, String href, String kind) {
        List<UserEntity> users = userRepo.findByRoleInAndActiveTrueOrderByFullNameAsc(List.of("admin", "saler", "ctv"))
                .stream()
                .filter(u -> u.getDeletedAt() == null)
                .toList();
        for (UserEntity user : users) {
            boolean canSeeFull = !"ctv".equals(user.getRole()) || user.getId().equals(creatorId);
            String body = canSeeFull ? staffBody : ctvBody;
            notifyAndPush(user.getId(), eventKeyPrefix + "_" + user.getId(), title, body, href, kind);
        }
    }

    public void notifyAndPush(UUID userId, String eventKey, String title, String body, String href, String kind) {
        if (userId == null) return;
        if (notifRepo.existsByUserIdAndEventKey(userId, eventKey)) {
            return;
        }
        NotificationEntity notif = new NotificationEntity();
        notif.setUserId(userId);
        notif.setEventKey(eventKey);
        notif.setTitle(title);
        notif.setBody(body);
        notif.setHref(href);
        notif = notifRepo.save(notif);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("id", notif.getId());
        payload.put("title", notif.getTitle());
        payload.put("body", notif.getBody());
        payload.put("href", notif.getHref());
        payload.put("kind", kind != null ? kind : "info");
        payload.put("read", false);
        payload.put("created_at", notif.getCreatedAt() != null ? notif.getCreatedAt().toString() : null);
        if ("visit_ticket".equals(kind) && href != null && href.contains("ticket=")) {
            int idx = href.indexOf("ticket=");
            String raw = href.substring(idx + 7);
            int amp = raw.indexOf('&');
            if (amp >= 0) raw = raw.substring(0, amp);
            payload.put("visit_id", raw.trim());
            payload.put("visit_status", "pending_claim");
        }

        runAfterCommit(() -> dispatchToUser(userId, "notification", payload));
    }

    public void pushEventToUser(UUID userId, String eventName, Map<String, Object> payload) {
        if (userId == null) return;
        runAfterCommit(() -> dispatchRawEvent(userId, eventName, payload));
    }

    public void pushEventToAllConnected(String eventName, Map<String, Object> payload) {
        if (emittersByUser.isEmpty()) return;
        runAfterCommit(() -> {
            for (UUID uid : new ArrayList<>(emittersByUser.keySet())) {
                dispatchRawEvent(uid, eventName, payload);
            }
        });
    }

    private void dispatchRawEvent(UUID userId, String eventName, Map<String, Object> payload) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) return;
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event()
                        .name(eventName)
                        .data(payload, MediaType.APPLICATION_JSON));
            } catch (Exception e) {
                removeEmitter(userId, emitter);
            }
        }
    }

    @Scheduled(fixedDelay = 20_000L)
    public void sendHeartbeats() {
        if (emittersByUser.isEmpty()) return;
        for (var entry : emittersByUser.entrySet()) {
            UUID userId = entry.getKey();
            for (SseEmitter emitter : entry.getValue()) {
                try {
                    emitter.send(SseEmitter.event().comment("ping"));
                } catch (Exception e) {
                    removeEmitter(userId, emitter);
                }
            }
        }
    }

    private void dispatchToUser(UUID userId, String eventName, Map<String, Object> payload) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) return;
        long unread = notifRepo.countByUserIdAndReadFalse(userId);
        Map<String, Object> envelope = new LinkedHashMap<>(payload);
        envelope.put("unread", unread);
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event()
                        .id(String.valueOf(payload.get("id")))
                        .name(eventName)
                        .data(envelope, MediaType.APPLICATION_JSON));
            } catch (Exception e) {
                removeEmitter(userId, emitter);
            }
        }
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private void removeEmitter(UUID userId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByUser.remove(userId, list);
            }
        }
    }
}
