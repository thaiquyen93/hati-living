package com.hatiliving.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.BotChatEntity;
import com.hatiliving.backend.entity.TelegramOutboxEntity;
import com.hatiliving.backend.entity.TelegramSettingEntity;
import com.hatiliving.backend.repository.BotChatRepository;
import com.hatiliving.backend.repository.TelegramOutboxRepository;
import com.hatiliving.backend.repository.TelegramSettingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class TelegramOutboxWorker {
    private static final Logger log = LoggerFactory.getLogger(TelegramOutboxWorker.class);
    public static final String SETTING_KEY = "deposit_group";

    private final TelegramOutboxRepository outboxRepo;
    private final BotChatRepository chatRepo;
    private final TelegramSettingRepository settingRepo;
    private final TelegramTemplateService templateService;
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final RestClient restClient;
    private final TransactionTemplate tx;
    private final ReentrantLock drainLock = new ReentrantLock();
    private final AtomicBoolean pendingTrigger = new AtomicBoolean(false);

    public TelegramOutboxWorker(TelegramOutboxRepository outboxRepo, BotChatRepository chatRepo,
                                TelegramSettingRepository settingRepo, TelegramTemplateService templateService,
                                AppProperties props, ObjectMapper mapper, PlatformTransactionManager txManager) {
        this.outboxRepo = outboxRepo;
        this.chatRepo = chatRepo;
        this.settingRepo = settingRepo;
        this.templateService = templateService;
        this.props = props;
        this.mapper = mapper;
        this.restClient = RestClient.create();
        this.tx = new TransactionTemplate(txManager);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onOutboxQueued(TelegramEvents.OutboxQueuedEvent ignored) {
        triggerDrainAsync();
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onVisitClaimed(TelegramEvents.VisitClaimedEvent ev) {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled() || tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            return;
        }
        CompletableFuture.runAsync(() -> updateClaimedTicketMessage(ev, tg));
    }

    private void updateClaimedTicketMessage(TelegramEvents.VisitClaimedEvent ev, AppProperties.Telegram tg) {
        Optional<TelegramOutboxEntity> ticketOpt = outboxRepo.findTopByVisitIdAndKindOrderByIdDesc(ev.visitId(), "visit_ticket");
        if (ticketOpt.isEmpty()) return;
        TelegramOutboxEntity ticket = ticketOpt.get();
        if ("sending".equals(ticket.getState())) {
            try {
                Thread.sleep(500L);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            ticket = outboxRepo.findById(ticket.getId()).orElse(ticket);
        }

        String channelLabel = "telegram".equals(ev.channel()) ? "qua ❤️ Telegram" : "qua Website";
        String appended = templateService.render("visit_claimed_append", Map.of(
                "visit_code", ev.visitCode() != null ? ev.visitCode() : "",
                "saler_name", ev.salerName() != null ? ev.salerName() : "",
                "saler_code", ev.salerCode() != null ? ev.salerCode() : "",
                "channel_label", channelLabel
        ));
        String updatedText = mergeClaimedNotice(ticket.getNotice(), appended);

        if ("pending".equals(ticket.getState())) {
            final long id = ticket.getId();
            tx.executeWithoutResult(status -> outboxRepo.findById(id).ifPresent(row -> {
                row.setNotice(updatedText);
                outboxRepo.save(row);
            }));
            return;
        }
        if (ticket.getChatId() == null || ticket.getMessageId() == null || ticket.getMessageId().isBlank()) return;

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", ticket.getChatId());
        body.put("message_id", Long.parseLong(ticket.getMessageId()));
        body.put("text", updatedText);
        body.put("disable_web_page_preview", true);
        try {
            restClient.post()
                    .uri("https://api.telegram.org/bot" + tg.getBotToken().trim() + "/editMessageText")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            final long id = ticket.getId();
            tx.executeWithoutResult(status -> outboxRepo.findById(id).ifPresent(row -> {
                row.setNotice(updatedText);
                outboxRepo.save(row);
            }));
        } catch (Exception ex) {
            log.debug("Could not edit claimed Telegram message {}: {}", ticket.getMessageId(), ex.getMessage());
        }
    }

    public static String mergeClaimedNotice(String baseNotice, String claimedLine) {
        if (baseNotice == null || baseNotice.isBlank()) return claimedLine;
        List<String> kept = new ArrayList<>();
        for (String line : baseNotice.replace("\r\n", "\n").split("\n")) {
            String t = line.trim();
            if (t.isEmpty()) continue;
            if (t.startsWith("👉") || t.startsWith("📌 Trạng thái:") || t.startsWith("✅ ĐÃ NHẬN BỞI:")) {
                continue;
            }
            kept.add(t);
        }
        return String.join("\n", kept) + "\n\n" + claimedLine;
    }

    public void triggerDrainAsync() {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled() || tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            return;
        }
        pendingTrigger.set(true);
        CompletableFuture.runAsync(this::drainOutbox);
    }

    @Scheduled(fixedDelayString = "${app.telegram.worker-poll-ms:10000}")
    public void drainOutbox() {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled() || tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            return;
        }
        if (!drainLock.tryLock()) {
            pendingTrigger.set(true);
            return;
        }
        try {
            do {
                pendingTrigger.set(false);
                List<TelegramOutboxEntity> batch = claimBatch();
                for (TelegramOutboxEntity item : batch) {
                    deliverItem(item, tg);
                }
            } while (pendingTrigger.get());
        } finally {
            drainLock.unlock();
        }
    }

    private List<TelegramOutboxEntity> claimBatch() {
        List<TelegramOutboxEntity> claimed = tx.execute(status -> {
            List<TelegramOutboxEntity> due = outboxRepo.findByStateInAndDueAtLessThanEqualOrderByIdAsc(
                    List.of("pending"), OffsetDateTime.now(), PageRequest.of(0, 10)
            );
            for (TelegramOutboxEntity item : due) {
                item.setState("sending");
                item.setAttempt(item.getAttempt() + 1);
                outboxRepo.save(item);
            }
            return due;
        });
        return claimed != null ? claimed : List.of();
    }

    private void deliverItem(TelegramOutboxEntity item, AppProperties.Telegram tg) {
        String targetChat = resolveTargetChatId(item.getChatId(), tg);
        if (targetChat == null || targetChat.isBlank()) {
            tx.executeWithoutResult(status -> {
                item.setState("failed");
                item.setLastReason("missing_chat_id");
                outboxRepo.save(item);
            });
            return;
        }

        Map<String, Object> body = buildMessagePayload(targetChat, item.getNotice(), item.getKind(), item.getVisitId(), item.getDepositId());
        try {
            String response = restClient.post()
                    .uri("https://api.telegram.org/bot" + tg.getBotToken().trim() + "/sendMessage")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode json = mapper.readTree(response);
            tx.executeWithoutResult(status -> {
                if (json.path("ok").asBoolean(false)) {
                    item.setState("sent");
                    item.setChatId(targetChat);
                    item.setMessageId(json.path("result").path("message_id").asText(null));
                    item.setLastReason(null);
                } else {
                    scheduleRetryOrFail(item, json.path("description").asText("telegram_rejected"));
                }
                outboxRepo.save(item);
            });
        } catch (HttpClientErrorException ex) {
            String desc = extractTelegramError(ex.getResponseBodyAsString(), ex.getStatusText());
            log.warn("Telegram outbox {} rejected ({}): {}", item.getId(), ex.getStatusCode(), desc);
            tx.executeWithoutResult(status -> {
                scheduleRetryOrFail(item, desc);
                outboxRepo.save(item);
            });
        } catch (Exception ex) {
            log.warn("Telegram outbox {} delivery error: {}", item.getId(), ex.getMessage());
            tx.executeWithoutResult(status -> {
                scheduleRetryOrFail(item, "delivery_exception");
                outboxRepo.save(item);
            });
        }
    }

    private Map<String, Object> buildMessagePayload(String chatId, String text, String kind, UUID visitId, UUID depositId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", chatId);
        body.put("text", text);
        body.put("disable_web_page_preview", true);

        String origin = props.getAppOrigin() == null ? "" : props.getAppOrigin().trim().replaceAll("/+$", "");
        if (isPublicHttpUrl(origin)) {
            if ("visit_ticket".equals(kind) && visitId != null) {
                body.put("reply_markup", Map.of(
                        "inline_keyboard", List.of(List.of(Map.of("text", "Mở HATI · Nhận dẫn khách", "url", origin + "/visits?ticket=" + visitId)))
                ));
            } else if ("deposit_notice".equals(kind) && depositId != null) {
                body.put("reply_markup", Map.of(
                        "inline_keyboard", List.of(List.of(Map.of("text", "Mở HATI · Chi tiết đặt cọc", "url", origin + "/finance/deposit?id=" + depositId)))
                ));
            }
        }
        return body;
    }

    private boolean isPublicHttpUrl(String url) {
        try {
            URI uri = URI.create(url);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) return false;
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return false;
            String h = host.toLowerCase(Locale.ROOT);
            return !"localhost".equals(h) && !"127.0.0.1".equals(h) && !"0.0.0.0".equals(h) && !"::1".equals(h) && !"[::1]".equals(h);
        } catch (Exception e) {
            return false;
        }
    }

    public boolean isPollingActive() {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled() || tg.getBotToken() == null || tg.getBotToken().isBlank()) return false;
        String mode = tg.getInboundMode() == null ? "auto" : tg.getInboundMode().trim().toLowerCase(Locale.ROOT);
        if ("webhook".equals(mode)) return false;
        if ("polling".equals(mode)) return true;
        boolean hasSecret = tg.getWebhookSecret() != null && !tg.getWebhookSecret().isBlank();
        return !hasSecret || !isPublicHttpUrl(props.getAppOrigin() == null ? "" : props.getAppOrigin().trim());
    }

    public String resolveTargetChatId(String overrideChatId, AppProperties.Telegram tg) {
        if (overrideChatId != null && !overrideChatId.isBlank()) return overrideChatId.trim();
        Optional<TelegramSettingEntity> setting = settingRepo.findById(SETTING_KEY);
        if (setting.isPresent()) {
            TelegramSettingEntity s = setting.get();
            if (!"off".equals(s.getState()) && s.getChatId() != null && !s.getChatId().isBlank()) {
                return s.getChatId().trim();
            }
        }
        if (tg.getChatId() != null && !tg.getChatId().isBlank()) return tg.getChatId().trim();
        return chatRepo.findAllByOrderByLastSeenDesc().stream()
                .filter(c -> !"left".equals(c.getBotStatus()) && !"kicked".equals(c.getBotStatus()))
                .map(BotChatEntity::getChatId)
                .findFirst()
                .orElse(null);
    }

    @Transactional
    public void ensureBotChatExists(String chatId) {
        if (chatId == null || !chatId.matches("^-[0-9]+$")) return;
        if (chatRepo.existsById(chatId)) return;
        BotChatEntity chat = new BotChatEntity();
        chat.setChatId(chatId);
        chat.setTitle("Nhóm Telegram " + chatId);
        chat.setChatType(chatId.startsWith("-100") ? "supergroup" : "group");
        chat.setBotStatus("member");
        chatRepo.save(chat);
    }

    public String createChatInviteLink(String chatId, String name, long expireEpochSeconds) {
        String token = requireBotToken();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", chatId);
        if (name != null && !name.isBlank()) {
            body.put("name", name.length() > 32 ? name.substring(0, 32) : name);
        }
        body.put("expire_date", expireEpochSeconds);
        body.put("creates_join_request", true);
        try {
            String response = restClient.post()
                    .uri("https://api.telegram.org/bot" + token + "/createChatInviteLink")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode json = mapper.readTree(response);
            String link = json.path("result").path("invite_link").asText("");
            if (!json.path("ok").asBoolean(false) || link.isBlank()) {
                throw ApiException.badRequest("telegram_invite_failed",
                        json.path("description").asText("Bot chưa tạo được link mời nhóm. Hãy cấp quyền Admin (Invite Users via Link) cho bot."));
            }
            return link;
        } catch (HttpClientErrorException ex) {
            throw ApiException.badRequest("telegram_invite_failed",
                    extractTelegramError(ex.getResponseBodyAsString(), "Bot cần quyền Admin (Invite Users via Link) trong nhóm."));
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.badRequest("telegram_invite_failed", "Không thể kết nối Telegram để tạo link mời nhóm.");
        }
    }

    public void revokeChatInviteLink(String chatId, String inviteLink) {
        String token = props.getTelegram().getBotToken();
        if (token == null || token.isBlank() || chatId == null || inviteLink == null) return;
        try {
            restClient.post()
                    .uri("https://api.telegram.org/bot" + token.trim() + "/revokeChatInviteLink")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("chat_id", chatId, "invite_link", inviteLink))
                    .retrieve()
                    .body(String.class);
        } catch (Exception ignored) {
        }
    }

    public void approveChatJoinRequest(String chatId, long telegramUserId) {
        String token = props.getTelegram().getBotToken();
        if (token == null || token.isBlank()) return;
        try {
            restClient.post()
                    .uri("https://api.telegram.org/bot" + token.trim() + "/approveChatJoinRequest")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("chat_id", chatId, "user_id", telegramUserId))
                    .retrieve()
                    .body(String.class);
        } catch (Exception ex) {
            log.warn("approveChatJoinRequest failed for {} in {}: {}", telegramUserId, chatId, ex.getMessage());
        }
    }

    public void declineChatJoinRequest(String chatId, long telegramUserId) {
        String token = props.getTelegram().getBotToken();
        if (token == null || token.isBlank()) return;
        try {
            restClient.post()
                    .uri("https://api.telegram.org/bot" + token.trim() + "/declineChatJoinRequest")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("chat_id", chatId, "user_id", telegramUserId))
                    .retrieve()
                    .body(String.class);
        } catch (Exception ignored) {
        }
    }

    public void sendReplyText(String chatId, String replyToMessageId, String text) {
        String token = props.getTelegram().getBotToken();
        if (token == null || token.isBlank() || chatId == null || chatId.isBlank()) return;
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", chatId);
        body.put("text", text);
        body.put("disable_web_page_preview", true);
        if (replyToMessageId != null && replyToMessageId.matches("^[0-9]+$")) {
            body.put("reply_to_message_id", Long.parseLong(replyToMessageId));
            body.put("allow_sending_without_reply", true);
        }
        try {
            restClient.post()
                    .uri("https://api.telegram.org/bot" + token.trim() + "/sendMessage")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (Exception ex) {
            log.debug("sendReplyText failed: {}", ex.getMessage());
        }
    }

    public JsonNode fetchUpdates(Long offset) {
        String token = props.getTelegram().getBotToken();
        if (token == null || token.isBlank()) return null;
        Map<String, Object> body = new LinkedHashMap<>();
        if (offset != null) body.put("offset", offset);
        body.put("limit", 50);
        body.put("timeout", 0);
        body.put("allowed_updates", List.of("message", "edited_message", "channel_post", "my_chat_member", "chat_join_request", "message_reaction"));
        try {
            String response = restClient.post()
                    .uri("https://api.telegram.org/bot" + token.trim() + "/getUpdates")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode json = mapper.readTree(response);
            if (json.path("ok").asBoolean(false)) {
                return json.path("result");
            }
        } catch (HttpClientErrorException ex) {
            log.debug("Telegram getUpdates skipped: {}", extractTelegramError(ex.getResponseBodyAsString(), ex.getStatusText()));
        } catch (Exception ex) {
            log.debug("Telegram getUpdates error: {}", ex.getMessage());
        }
        return null;
    }

    private String requireBotToken() {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled()) {
            throw ApiException.badRequest("telegram_disabled", "Đang tắt tích hợp Telegram (HATI_TELEGRAM_ENABLED=false trong .env).");
        }
        if (tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            throw ApiException.badRequest("missing_bot_token", "Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env.");
        }
        return tg.getBotToken().trim();
    }

    private void scheduleRetryOrFail(TelegramOutboxEntity item, String reason) {
        item.setLastReason(reason);
        if (item.getAttempt() >= 4) {
            item.setState("failed");
        } else {
            item.setState("pending");
            item.setDueAt(OffsetDateTime.now().plusSeconds(30L * item.getAttempt()));
        }
    }

    private String extractTelegramError(String responseBody, String fallback) {
        try {
            JsonNode json = mapper.readTree(responseBody);
            String desc = json.path("description").asText("");
            if (!desc.isBlank()) return desc;
        } catch (Exception ignored) {
        }
        return fallback != null ? fallback : "telegram_error";
    }

    public Map<String, Object> getStatus() {
        AppProperties.Telegram tg = props.getTelegram();
        boolean hasToken = tg.getBotToken() != null && !tg.getBotToken().isBlank();
        String envChatId = tg.getChatId() == null ? "" : tg.getChatId().trim();
        String resolvedChatId = resolveTargetChatId(null, tg);
        TelegramSettingEntity setting = settingRepo.findById(SETTING_KEY).orElse(null);
        List<Map<String, Object>> chats = chatRepo.findAllByOrderByLastSeenDesc().stream()
                .map(c -> Map.<String, Object>of(
                        "chat_id", c.getChatId(),
                        "title", c.getTitle(),
                        "chat_type", c.getChatType(),
                        "bot_status", c.getBotStatus(),
                        "last_seen", c.getLastSeen() != null ? c.getLastSeen().toString() : ""
                )).toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("enabled", tg.isEnabled());
        res.put("has_token", hasToken);
        res.put("env_chat_id", envChatId);
        res.put("active_chat_id", resolvedChatId != null ? resolvedChatId : "");
        res.put("setting_state", setting != null ? setting.getState() : "off");
        res.put("setting_chat_id", setting != null && setting.getChatId() != null ? setting.getChatId() : "");
        res.put("inbound_mode", tg.getInboundMode() != null ? tg.getInboundMode() : "auto");
        res.put("polling_active", isPollingActive());
        res.put("chats", chats);
        res.put("pending_count", outboxRepo.countByState("pending"));
        res.put("failed_count", outboxRepo.countByState("failed"));
        return res;
    }

    @Transactional
    public Map<String, Object> discoverGroups(UUID adminId) {
        AppProperties.Telegram tg = props.getTelegram();
        if (tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            throw ApiException.badRequest("missing_bot_token", "Chưa cấu hình TELEGRAM_BOT_TOKEN trong file .env của backend.");
        }
        String token = tg.getBotToken().trim();
        String botUsername = "";
        try {
            String meBody = restClient.get()
                    .uri("https://api.telegram.org/bot" + token + "/getMe")
                    .retrieve()
                    .body(String.class);
            JsonNode meJson = mapper.readTree(meBody);
            if (!meJson.path("ok").asBoolean(false)) {
                throw ApiException.badRequest("telegram_error", meJson.path("description").asText("Token Telegram không hợp lệ."));
            }
            botUsername = meJson.path("result").path("username").asText("");
        } catch (HttpClientErrorException ex) {
            throw ApiException.badRequest("telegram_error", extractTelegramError(ex.getResponseBodyAsString(), "Token Telegram không hợp lệ."));
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.badRequest("telegram_error", "Không kết nối được tới Telegram Bot API.");
        }

        String note = "";
        int discovered = 0;
        try {
            String updBody = restClient.get()
                    .uri("https://api.telegram.org/bot" + token + "/getUpdates?limit=50")
                    .retrieve()
                    .body(String.class);
            JsonNode updJson = mapper.readTree(updBody);
            if (updJson.path("ok").asBoolean(false) && updJson.path("result").isArray()) {
                for (JsonNode update : updJson.path("result")) {
                    if (captureGroupFromUpdate(update)) discovered++;
                }
            }
        } catch (HttpClientErrorException ex) {
            String desc = extractTelegramError(ex.getResponseBodyAsString(), "");
            note = desc.toLowerCase(Locale.ROOT).contains("webhook")
                    ? "Bot đang bật webhook nên không gọi getUpdates trực tiếp; hiển thị các nhóm đã ghi nhận qua webhook."
                    : desc;
        } catch (Exception ignored) {
        }

        if ((props.getTelegram().getChatId() == null || props.getTelegram().getChatId().isBlank())
                && settingRepo.findById(SETTING_KEY).map(s -> s.getChatId() == null || s.getChatId().isBlank()).orElse(true)) {
            List<BotChatEntity> active = chatRepo.findAllByOrderByLastSeenDesc().stream()
                    .filter(c -> !"left".equals(c.getBotStatus()) && !"kicked".equals(c.getBotStatus()))
                    .toList();
            if (active.size() == 1) {
                saveGroupSetting(adminId, active.get(0).getChatId(), active.get(0).getTitle(), false);
            }
        }

        Map<String, Object> status = new LinkedHashMap<>(getStatus());
        status.put("bot_username", botUsername);
        status.put("discovered", discovered);
        if (!note.isBlank()) status.put("note", note);
        return status;
    }

    @Transactional
    public Map<String, Object> selectGroup(UUID adminId, String chatId, String title) {
        String clean = chatId == null ? "" : chatId.trim();
        if (!clean.matches("^-[0-9]+$")) {
            throw ApiException.badRequest("invalid_chat_id", "Chat ID nhóm Telegram phải bắt đầu bằng dấu '-' (ví dụ: -1001234567890).");
        }
        saveGroupSetting(adminId, clean, title, false);
        return getStatus();
    }

    @Transactional
    public Map<String, Object> sendTestMessage(UUID adminId, String chatIdOverride) {
        String token = requireBotToken();
        String target = resolveTargetChatId(chatIdOverride, props.getTelegram());
        if (target == null || target.isBlank()) {
            throw ApiException.badRequest("missing_chat_id", "Chưa có Chat ID nhóm Telegram. Hãy thêm bot vào nhóm rồi bấm Quét nhóm hoặc nhập Chat ID.");
        }
        if (!target.matches("^-[0-9]+$")) {
            throw ApiException.badRequest("invalid_chat_id", "Chat ID nhóm Telegram phải có dạng số âm (ví dụ -100...).");
        }

        String text = "✅ HATI LIVING đã kết nối thành công tới nhóm Telegram này.\nTicket báo dẫn phòng mới sẽ được gửi tự động tại đây.";
        Map<String, Object> payload = buildMessagePayload(target, text, "deposit_test", null, null);
        try {
            String response = restClient.post()
                    .uri("https://api.telegram.org/bot" + token + "/sendMessage")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class);
            JsonNode json = mapper.readTree(response);
            if (!json.path("ok").asBoolean(false)) {
                throw ApiException.badRequest("telegram_rejected", json.path("description").asText("Telegram từ chối tin nhắn."));
            }
            String chatTitle = json.path("result").path("chat").path("title").asText("");
            saveGroupSetting(adminId, target, chatTitle, true);
            Map<String, Object> res = new LinkedHashMap<>(getStatus());
            res.put("ok", true);
            res.put("message_id", json.path("result").path("message_id").asText(""));
            return res;
        } catch (HttpClientErrorException ex) {
            throw ApiException.badRequest("telegram_rejected", extractTelegramError(ex.getResponseBodyAsString(), ex.getStatusText()));
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.badRequest("telegram_error", "Không gửi được tin nhắn tới Telegram: " + ex.getMessage());
        }
    }

    private void saveGroupSetting(UUID adminId, String chatId, String title, boolean verified) {
        BotChatEntity chat = chatRepo.findById(chatId).orElseGet(BotChatEntity::new);
        chat.setChatId(chatId);
        if (title != null && !title.isBlank()) chat.setTitle(title.trim());
        else if (chat.getTitle() == null || chat.getTitle().isBlank()) chat.setTitle("Nhóm Telegram " + chatId);
        if (chat.getChatType() == null || chat.getChatType().isBlank()) {
            chat.setChatType(chatId.startsWith("-100") ? "supergroup" : "group");
        }
        chat.setBotStatus("member");
        chatRepo.save(chat);

        TelegramSettingEntity setting = settingRepo.findById(SETTING_KEY).orElseGet(TelegramSettingEntity::new);
        setting.setChatId(chatId);
        setting.setState(verified ? "verified" : "chosen");
        setting.setUpdatedBy(adminId);
        if (verified) {
            setting.setVerifiedBy(adminId);
            setting.setVerifiedAt(OffsetDateTime.now());
        }
        settingRepo.save(setting);
    }

    @Transactional
    public boolean captureGroupFromUpdate(JsonNode update) {
        boolean saved = false;
        JsonNode member = update.path("my_chat_member");
        if (!member.isMissingNode() && !member.isNull()) {
            JsonNode chat = member.path("chat");
            String status = member.path("new_chat_member").path("status").asText("member");
            saved |= upsertBotChat(chat, status, null);
        }
        for (String field : List.of("message", "edited_message", "channel_post")) {
            JsonNode msg = update.path(field);
            if (!msg.isMissingNode() && !msg.isNull()) {
                JsonNode chat = msg.path("chat");
                String migrated = msg.path("migrate_to_chat_id").asText("");
                saved |= upsertBotChat(chat, "member", migrated.isBlank() ? null : migrated);
            }
        }
        return saved;
    }

    private boolean upsertBotChat(JsonNode chat, String botStatus, String migratedToId) {
        if (chat == null || chat.isMissingNode()) return false;
        String chatId = chat.path("id").asText("");
        if (!chatId.matches("^-[0-9]+$")) return false;
        BotChatEntity row = chatRepo.findById(chatId).orElseGet(BotChatEntity::new);
        row.setChatId(chatId);
        String title = chat.path("title").asText("");
        if (!title.isBlank() || row.getTitle() == null) row.setTitle(title);
        String type = chat.path("type").asText("");
        if (!type.isBlank()) row.setChatType(type);
        if (botStatus != null && !botStatus.isBlank()) row.setBotStatus(botStatus);
        if (migratedToId != null && migratedToId.matches("^-[0-9]+$")) row.setMigratedToId(migratedToId);
        chatRepo.save(row);
        return true;
    }
}
