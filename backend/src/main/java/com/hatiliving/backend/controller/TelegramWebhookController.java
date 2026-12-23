package com.hatiliving.backend.controller;

import com.hatiliving.backend.config.AppProperties;
import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.TelegramInboundService;
import com.hatiliving.backend.service.TelegramOutboxWorker;
import com.hatiliving.backend.service.TelegramTemplateService;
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
    private final TelegramInboundService inboundService;
    private final TelegramTemplateService templateService;
    private final AppProperties props;

    public TelegramWebhookController(TelegramOutboxWorker worker, TelegramInboundService inboundService,
                                     TelegramTemplateService templateService, AppProperties props) {
        this.worker = worker;
        this.inboundService = inboundService;
        this.templateService = templateService;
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
        inboundService.handleWebhookPayload(body);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/join-link")
    public Map<String, Object> createJoinLink() {
        return inboundService.createJoinLink(AuthUtils.requireRoles("admin", "saler"));
    }

    @PostMapping("/unlink")
    public Map<String, Object> unlink() {
        return inboundService.unlinkTelegram(AuthUtils.requireRoles("admin", "saler"));
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        AuthUtils.requireRoles("admin");
        return worker.getStatus();
    }

    @PostMapping("/discover")
    public Map<String, Object> discover() {
        var admin = AuthUtils.requireRoles("admin");
        return worker.discoverGroups(admin.userId());
    }

    @PostMapping("/group")
    public Map<String, Object> selectGroup(@RequestBody Map<String, String> body) {
        var admin = AuthUtils.requireRoles("admin");
        return worker.selectGroup(admin.userId(), body.get("chat_id"), body.get("title"));
    }

    @PostMapping("/test")
    public Map<String, Object> test(@RequestBody(required = false) Map<String, String> body) {
        var admin = AuthUtils.requireRoles("admin");
        String chatId = body != null ? body.get("chat_id") : null;
        return worker.sendTestMessage(admin.userId(), chatId);
    }

    @GetMapping("/templates")
    public Map<String, Object> getTemplates() {
        AuthUtils.requireRoles("admin");
        return templateService.getConfigPayload();
    }

    @PutMapping("/templates")
    public Map<String, Object> saveTemplates(@RequestBody Map<String, String> body) {
        var admin = AuthUtils.requireRoles("admin");
        return templateService.saveTemplates(admin.userId(), body);
    }
}
