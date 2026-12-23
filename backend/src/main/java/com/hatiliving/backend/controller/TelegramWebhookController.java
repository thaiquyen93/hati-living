package com.hatiliving.backend.controller;

import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.service.TelegramOutboxWorker;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/telegram")
public class TelegramWebhookController {
    private final TelegramOutboxWorker worker;
    private final AppProperties props;

    public TelegramWebhookController(TelegramOutboxWorker worker, AppProperties props) {
        this.worker = worker;
        this.props = props;
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Object>> webhook(
            @RequestHeader(value = "x-telegram-bot-api-secret-token", required = false) String headerSecret,
            @RequestBody String body) {
        String expected = props.getTelegram().getWebhookSecret();
        if (expected == null || expected.isBlank() || headerSecret == null
                || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), headerSecret.getBytes(StandardCharsets.UTF_8))) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("ok", false));
        }
        worker.handleWebhookUpdate(body);
        return ResponseEntity.ok(Map.of("ok", true));
    }
}
