package com.hatiliving.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.entity.BotChatEntity;
import com.hatiliving.backend.entity.TelegramOutboxEntity;
import com.hatiliving.backend.repository.BotChatRepository;
import com.hatiliving.backend.repository.TelegramOutboxRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class TelegramOutboxWorker {
    private static final Logger log = LoggerFactory.getLogger(TelegramOutboxWorker.class);

    private final TelegramOutboxRepository outboxRepo;
    private final BotChatRepository chatRepo;
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final RestClient restClient;

    public TelegramOutboxWorker(TelegramOutboxRepository outboxRepo, BotChatRepository chatRepo,
                                AppProperties props, ObjectMapper mapper) {
        this.outboxRepo = outboxRepo;
        this.chatRepo = chatRepo;
        this.props = props;
        this.mapper = mapper;
        this.restClient = RestClient.create();
    }

    @Scheduled(fixedDelayString = "${app.telegram.worker-poll-ms:10000}")
    @Transactional
    public void drainOutbox() {
        AppProperties.Telegram tg = props.getTelegram();
        if (!tg.isEnabled() || tg.getBotToken() == null || tg.getBotToken().isBlank()) {
            return;
        }
        List<TelegramOutboxEntity> due = outboxRepo.findByStateInAndDueAtLessThanEqualOrderByIdAsc(
                List.of("pending"), OffsetDateTime.now(), PageRequest.of(0, 10)
        );
        for (TelegramOutboxEntity item : due) {
            deliverItem(item, tg);
        }
    }

    private void deliverItem(TelegramOutboxEntity item, AppProperties.Telegram tg) {
        String targetChat = (item.getChatId() != null && !item.getChatId().isBlank())
                ? item.getChatId() : tg.getChatId();
        if (targetChat == null || targetChat.isBlank()) {
            item.setState("failed");
            item.setLastReason("missing_chat_id");
            outboxRepo.save(item);
            return;
        }
        item.setState("sending");
        item.setAttempt(item.getAttempt() + 1);
        outboxRepo.save(item);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", targetChat);
        body.put("text", item.getNotice());
        body.put("disable_web_page_preview", true);

        if ("visit_ticket".equals(item.getKind()) && item.getVisitId() != null) {
            String link = props.getAppOrigin().replaceAll("/+$", "") + "/visits?ticket=" + item.getVisitId();
            body.put("reply_markup", Map.of(
                    "inline_keyboard", List.of(List.of(Map.of("text", "Mở HATI · Nhận dẫn khách", "url", link)))
            ));
        } else if ("deposit_notice".equals(item.getKind()) && item.getDepositId() != null) {
            String link = props.getAppOrigin().replaceAll("/+$", "") + "/finance/deposit?id=" + item.getDepositId();
            body.put("reply_markup", Map.of(
                    "inline_keyboard", List.of(List.of(Map.of("text", "Mở HATI · Chi tiết đặt cọc", "url", link)))
            ));
        }

        try {
            String response = restClient.post()
                    .uri("https://api.telegram.org/bot" + tg.getBotToken() + "/sendMessage")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode json = mapper.readTree(response);
            if (json.path("ok").asBoolean(false)) {
                item.setState("sent");
                item.setMessageId(json.path("result").path("message_id").asText(null));
                item.setLastReason(null);
            } else {
                scheduleRetryOrFail(item, json.path("description").asText("telegram_rejected"));
            }
        } catch (Exception ex) {
            log.warn("Telegram outbox {} delivery error: {}", item.getId(), ex.getMessage());
            scheduleRetryOrFail(item, "delivery_exception");
        }
        outboxRepo.save(item);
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

    @Transactional
    public void handleWebhookUpdate(String payloadJson) {
        try {
            JsonNode root = mapper.readTree(payloadJson);
            JsonNode member = root.path("my_chat_member");
            if (!member.isMissingNode()) {
                JsonNode chat = member.path("chat");
                String chatId = chat.path("id").asText("");
                if (chatId.matches("^-[0-9]+$")) {
                    BotChatEntity row = chatRepo.findById(chatId).orElseGet(BotChatEntity::new);
                    row.setChatId(chatId);
                    row.setTitle(chat.path("title").asText(""));
                    row.setChatType(chat.path("type").asText("group"));
                    row.setBotStatus(member.path("new_chat_member").path("status").asText("member"));
                    chatRepo.save(row);
                }
            }
        } catch (Exception ignored) {
        }
    }
}
