package com.hatiliving.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.*;
import com.hatiliving.backend.repository.*;
import com.hatiliving.backend.security.AuthPrincipalCache;
import com.hatiliving.backend.security.HatiPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class TelegramInboundService {
    private static final Logger log = LoggerFactory.getLogger(TelegramInboundService.class);

    private final VisitService visitService;
    private final TelegramOutboxWorker worker;
    private final TelegramTemplateService templateService;
    private final UserRepository userRepo;
    private final TelegramSettingRepository settingRepo;
    private final TelegramInviteLinkRepository inviteRepo;
    private final TelegramOutboxRepository outboxRepo;
    private final RealtimeNotificationService realtimeNotif;
    private final AuthPrincipalCache authCache;
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final ReentrantLock pollLock = new ReentrantLock();

    public TelegramInboundService(VisitService visitService, TelegramOutboxWorker worker,
                                  TelegramTemplateService templateService, UserRepository userRepo,
                                  TelegramSettingRepository settingRepo, TelegramInviteLinkRepository inviteRepo,
                                  TelegramOutboxRepository outboxRepo, RealtimeNotificationService realtimeNotif,
                                  AuthPrincipalCache authCache, AppProperties props, ObjectMapper mapper) {
        this.visitService = visitService;
        this.worker = worker;
        this.templateService = templateService;
        this.userRepo = userRepo;
        this.settingRepo = settingRepo;
        this.inviteRepo = inviteRepo;
        this.outboxRepo = outboxRepo;
        this.realtimeNotif = realtimeNotif;
        this.authCache = authCache;
        this.props = props;
        this.mapper = mapper;
    }

    @Scheduled(fixedDelayString = "${app.telegram.inbound-poll-ms:2500}")
    public void pollInboundUpdates() {
        if (!worker.isPollingActive()) return;
        if (!pollLock.tryLock()) return;
        try {
            Long offset = settingRepo.findById(TelegramOutboxWorker.SETTING_KEY)
                    .map(TelegramSettingEntity::getLastUpdateId)
                    .orElse(null);
            JsonNode updates = worker.fetchUpdates(offset);
            if (updates == null || !updates.isArray() || updates.isEmpty()) return;

            long maxId = offset != null ? offset - 1 : -1L;
            for (JsonNode update : updates) {
                long uid = update.path("update_id").asLong(-1L);
                if (uid > maxId) maxId = uid;
                try {
                    processUpdate(update);
                } catch (Exception ex) {
                    log.warn("Failed processing Telegram update {}: {}", uid, ex.getMessage());
                }
            }
            if (maxId >= 0) {
                TelegramSettingEntity setting = settingRepo.findById(TelegramOutboxWorker.SETTING_KEY)
                        .orElseGet(TelegramSettingEntity::new);
                setting.setLastUpdateId(maxId + 1);
                settingRepo.save(setting);
            }
        } finally {
            pollLock.unlock();
        }
    }

    public void handleWebhookPayload(String payloadJson) {
        try {
            JsonNode root = mapper.readTree(payloadJson);
            processUpdate(root);
        } catch (Exception ex) {
            log.debug("Invalid Telegram webhook JSON: {}", ex.getMessage());
        }
    }

    @Transactional
    public Map<String, Object> createJoinLink(HatiPrincipal actor) {
        if (!actor.isAdmin() && !actor.isSaler()) {
            throw ApiException.forbidden("forbidden", "Chỉ Saler và Admin mới được tham gia nhóm Telegram nội bộ.");
        }
        String chatId = worker.resolveTargetChatId(null, props.getTelegram());
        if (chatId == null || !chatId.matches("^-[0-9]+$")) {
            throw ApiException.badRequest("missing_chat_id", "Admin chưa cấu hình nhóm Telegram nhận ticket.");
        }
        worker.ensureBotChatExists(chatId);

        // Revoke any old unused invite links for this user so each click produces a clean single-use link
        for (TelegramInviteLinkEntity old : inviteRepo.findByUserIdAndState(actor.userId(), "pending")) {
            if (old.getInviteLink() != null && old.getInviteLink().startsWith("https://")) {
                worker.revokeChatInviteLink(old.getChatId(), old.getInviteLink());
            }
            old.setState("revoked");
            inviteRepo.save(old);
        }

        OffsetDateTime expiresAt = OffsetDateTime.now().plusMinutes(15);
        String inviteUrl = worker.createChatInviteLink(chatId, actor.userCode(), expiresAt.toEpochSecond());

        TelegramInviteLinkEntity entity = new TelegramInviteLinkEntity();
        entity.setUserId(actor.userId());
        entity.setChatId(chatId);
        entity.setInviteLink(inviteUrl);
        entity.setState("pending");
        entity.setExpiresAt(expiresAt);
        inviteRepo.save(entity);

        return Map.of(
                "ok", true,
                "invite_link", inviteUrl,
                "expires_at", expiresAt.toString()
        );
    }

    @Transactional
    public Map<String, Object> unlinkTelegram(HatiPrincipal actor) {
        UserEntity user = userRepo.findById(actor.userId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tài khoản."));
        user.setTelegramUserId(null);
        user.setTelegramUsername(null);
        user.setTelegramLinkedAt(null);
        userRepo.save(user);
        authCache.evict(user.getId());

        for (TelegramInviteLinkEntity old : inviteRepo.findByUserIdAndState(actor.userId(), "pending")) {
            if (old.getInviteLink() != null && old.getInviteLink().startsWith("https://")) {
                worker.revokeChatInviteLink(old.getChatId(), old.getInviteLink());
            }
            old.setState("revoked");
            inviteRepo.save(old);
        }

        realtimeNotif.pushEventToUser(actor.userId(), "telegram_linked", Map.of("ok", true, "linked", false));
        return Map.of("ok", true, "linked", false);
    }

    @Transactional
    public void processUpdate(JsonNode update) {
        if (update == null || update.isMissingNode()) return;
        worker.captureGroupFromUpdate(update);

        if (update.hasNonNull("chat_join_request")) {
            handleChatJoinRequest(update.get("chat_join_request"));
        }
        if (update.hasNonNull("message_reaction")) {
            handleMessageReaction(update.get("message_reaction"));
        }
    }

    private void handleChatJoinRequest(JsonNode req) {
        String chatId = req.path("chat").path("id").asText("");
        long tgUserId = req.path("from").path("id").asLong(0L);
        String username = req.path("from").path("username").asText("");
        String inviteUrl = req.path("invite_link").path("invite_link").asText("");
        if (chatId.isBlank() || tgUserId <= 0 || inviteUrl.isBlank()) {
            return;
        }

        Optional<TelegramInviteLinkEntity> linkOpt = inviteRepo.findByInviteLink(inviteUrl);
        if (linkOpt.isEmpty()) {
            worker.declineChatJoinRequest(chatId, tgUserId);
            return;
        }
        TelegramInviteLinkEntity link = linkOpt.get();
        if (!"pending".equals(link.getState()) || link.getExpiresAt().isBefore(OffsetDateTime.now())) {
            if ("pending".equals(link.getState())) {
                link.setState("expired");
                inviteRepo.save(link);
            }
            worker.declineChatJoinRequest(chatId, tgUserId);
            return;
        }

        UserEntity user = userRepo.findById(link.getUserId()).orElse(null);
        if (user == null || !user.isActive() || user.getDeletedAt() != null
                || (!"saler".equals(user.getRole()) && !"admin".equals(user.getRole()))) {
            link.setState("revoked");
            inviteRepo.save(link);
            worker.declineChatJoinRequest(chatId, tgUserId);
            return;
        }

        Optional<UserEntity> existingOwner = userRepo.findByTelegramUserIdAndDeletedAtIsNull(tgUserId);
        if (existingOwner.isPresent() && !existingOwner.get().getId().equals(user.getId())) {
            link.setState("revoked");
            inviteRepo.save(link);
            worker.declineChatJoinRequest(chatId, tgUserId);
            realtimeNotif.pushEventToUser(user.getId(), "telegram_linked", Map.of(
                    "ok", false,
                    "linked", false,
                    "error", "telegram_already_linked",
                    "message", "Tài khoản Telegram này đã được liên kết với nhân viên khác."
            ));
            return;
        }

        user.setTelegramUserId(tgUserId);
        user.setTelegramUsername(username.isBlank() ? null : username);
        user.setTelegramLinkedAt(OffsetDateTime.now());
        userRepo.save(user);
        authCache.evict(user.getId());

        link.setState("used");
        link.setUsedTelegramUserId(tgUserId);
        link.setUsedAt(OffsetDateTime.now());
        inviteRepo.save(link);

        worker.approveChatJoinRequest(chatId, tgUserId);
        worker.revokeChatInviteLink(chatId, inviteUrl);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("ok", true);
        payload.put("linked", true);
        payload.put("telegram_username", user.getTelegramUsername() != null ? user.getTelegramUsername() : "");
        realtimeNotif.pushEventToUser(user.getId(), "telegram_linked", payload);
    }

    private void handleMessageReaction(JsonNode reaction) {
        String chatId = reaction.path("chat").path("id").asText("");
        String messageId = reaction.path("message_id").asText("");
        long tgUserId = reaction.path("user").path("id").asLong(0L);
        if (chatId.isBlank() || messageId.isBlank() || tgUserId <= 0) {
            return;
        }
        if (!hasAddedHeart(reaction.path("old_reaction"), reaction.path("new_reaction"))) {
            return;
        }

        Optional<TelegramOutboxEntity> outboxOpt = outboxRepo.findTopByChatIdAndMessageIdAndKindOrderByIdDesc(
                chatId, messageId, "visit_ticket"
        );
        if (outboxOpt.isEmpty() || outboxOpt.get().getVisitId() == null) {
            return;
        }

        Optional<UserEntity> userOpt = userRepo.findByTelegramUserIdAndDeletedAtIsNull(tgUserId);
        if (userOpt.isEmpty()) {
            // Only linked Telegram accounts are processed; ignore unlinked users cleanly
            return;
        }
        UserEntity user = userOpt.get();
        if (!user.isActive() || (!"saler".equals(user.getRole()) && !"admin".equals(user.getRole()))) {
            return;
        }

        try {
            visitService.claimVisitFromTelegram(user, outboxOpt.get().getVisitId());
        } catch (ApiException ex) {
            if ("already_claimed".equals(ex.getCode())) {
                String msg = ex.getMessage() != null ? ex.getMessage() : "Ticket vừa được Saler khác nhận trước đó.";
                String code = msg.startsWith("Ticket ") && msg.length() > 10 ? msg.split("\\s+")[1] : "";
                String rendered = templateService.render("visit_conflict", Map.of(
                        "visit_code", code,
                        "message", msg
                ));
                worker.sendReplyText(chatId, messageId, rendered);
            }
        }
    }

    private boolean hasAddedHeart(JsonNode oldReactions, JsonNode newReactions) {
        return containsHeart(newReactions) && !containsHeart(oldReactions);
    }

    private boolean containsHeart(JsonNode arr) {
        if (arr == null || !arr.isArray()) return false;
        for (JsonNode item : arr) {
            if ("emoji".equals(item.path("type").asText(""))) {
                String normalized = item.path("emoji").asText("").replace("\uFE0F", "");
                if ("\u2764".equals(normalized)) {
                    return true;
                }
            }
        }
        return false;
    }
}
